from app.recommendations.engine import rank_recommendations
from app.reports.export import safe_cell


def rule(identifier, left, right, confidence=0.8, lift=1.6, support=0.32):
    return {
        "id": identifier,
        "antecedent": left,
        "consequent": right,
        "confidence": confidence,
        "lift": lift,
        "support": support,
    }


def test_complete_antecedent_required_and_cart_products_excluded():
    rules = [
        rule("1", ["Milk", "Bread"], ["Butter"]),
        rule("2", ["Milk"], ["Milk", "Eggs"]),
    ]
    results = rank_recommendations(rules, ["Milk"])
    assert [r["product_id"] for r in results] == ["Eggs"]
    assert len(rank_recommendations(rules, ["Milk", "Bread"])) == 2


def test_recommendations_deduplicate_and_rank_by_documented_score():
    rules = [
        rule("weak", ["Milk"], ["Bread"], confidence=0.5),
        rule("strong", ["Milk"], ["Bread"], confidence=0.9),
        rule("other", ["Milk"], ["Butter"], confidence=0.7),
    ]
    results = rank_recommendations(rules, ["Milk"])
    assert len(results) == 2
    assert results[0]["rule_id"] == "strong"
    assert results[0]["score"] > results[1]["score"]


def test_spreadsheet_formula_injection_is_escaped():
    assert safe_cell("=SUM(A1)") == "'=SUM(A1)"
    assert safe_cell("@command") == "'@command"
    assert safe_cell("Milk") == "Milk"
    assert safe_cell(-1) == -1
