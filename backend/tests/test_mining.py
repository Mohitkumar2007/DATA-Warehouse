import arff
import pytest
from app.mining.arff import generate_arff
from app.mining.metrics import calculate_metrics, BasketIndex
from app.mining.engine import run_weka
from app.schemas.requests import MiningParameters
from app.core.config import settings


def test_manually_verified_metrics():
    result = calculate_metrics(40, 50, 32, 100)
    for key, value in {
        "support": 0.32,
        "confidence": 0.8,
        "lift": 1.6,
        "leverage": 0.12,
        "conviction": 2.5,
    }.items():
        assert result[key] == pytest.approx(value)
    assert calculate_metrics(40, 40, 40, 100)["conviction_infinite"]
    assert calculate_metrics(100, 100, 100, 100)["conviction"] is None
    with pytest.raises(ValueError):
        calculate_metrics(0, 2, 0, 100)


@pytest.mark.parametrize(
    "algorithm,sparse", [("apriori", False), ("fpgrowth", False), ("fpgrowth", True)]
)
def test_arff_preserves_baskets(algorithm, sparse):
    products = ["Milk", "Bob's bread", "a,b", "back\\slash", "牛乳"]
    baskets = [set(products[:2]), set(), {products[2], products[3], products[4]}]
    document = arff.loads(generate_arff(baskets, products, algorithm, sparse))
    restored = []
    for row in document["data"]:
        restored.append({products[i] for i, value in enumerate(row) if value == "t"})
    assert restored == baskets
    assert [name for name, _ in document["attributes"]] == products


@pytest.mark.parametrize("algorithm", ["apriori", "fpgrowth"])
def test_real_weka_agrees_with_manual_metrics(algorithm, manual_baskets):
    if not settings.weka_jar.is_file():
        if __import__("os").environ.get("REQUIRE_WEKA") == "1":
            pytest.fail("Real WEKA JAR required but not built")
        pytest.skip("Build WEKA JAR to run Java integration test")
    result = run_weka(
        manual_baskets,
        algorithm,
        MiningParameters(min_support=0.1, min_confidence=0.5, min_lift=0).model_dump(),
    )
    assert result["weka_version"] == "3.8.6"
    rule = next(
        r
        for r in result["rules"]
        if r["antecedent"] == ["Milk"] and r["consequent"] == ["Bread"]
    )
    assert rule["support"] == pytest.approx(0.32)
    assert rule["confidence"] == pytest.approx(0.8)
    assert rule["lift"] == pytest.approx(1.6)
    assert rule["leverage"] == pytest.approx(0.12)
    assert rule["conviction"] == pytest.approx(2.5)
    assert rule["union_count"] == 32
    assert result["itemsets"]


def test_metric_mismatch_is_rejected(manual_baskets):
    with pytest.raises(ValueError, match="support mismatch"):
        BasketIndex(manual_baskets).validate(
            {
                "antecedent": ["Milk"],
                "consequent": ["Bread"],
                "antecedent_count": 40,
                "consequent_count": 50,
                "union_count": 31,
                "total_transactions": 100,
            }
        )


@pytest.mark.parametrize("algorithm", ["apriori", "fpgrowth"])
def test_empty_baskets_and_product_cap_preserve_support_denominator(algorithm):
    if not settings.weka_jar.is_file():
        pytest.skip("Build WEKA JAR for native presence encoding test")
    baskets = (
        [{"Milk", "Bread"} for _ in range(32)]
        + [{"Milk"} for _ in range(8)]
        + [{"Bread"} for _ in range(18)]
        + [{"Rare"} for _ in range(10)]
        + [set() for _ in range(32)]
    )
    parameters = MiningParameters(
        min_support=0.1, min_confidence=0.5, min_lift=0, max_products=2
    ).model_dump()
    result = run_weka(baskets, algorithm, parameters)
    assert result["excluded_products"] == 1
    assert result["transaction_count"] == 100
    rule = next(
        r
        for r in result["rules"]
        if r["antecedent"] == ["Milk"] and r["consequent"] == ["Bread"]
    )
    assert rule["support"] == pytest.approx(0.32)
    assert rule["lift"] == pytest.approx(1.6)
