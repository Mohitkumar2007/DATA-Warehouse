import json
import os
from pathlib import Path
import subprocess
import tempfile
import time
from sqlalchemy import select
from app.core.config import settings
from app.models import (
    Dataset,
    FactSales,
    DimProduct,
    MiningRun,
    AssociationRule,
    FrequentItemset,
    now,
)
from app.mining.arff import generate_arff, choose_products
from app.mining.metrics import BasketIndex


def load_baskets(db, dataset_id):
    rows = db.execute(
        select(FactSales.transaction_id, DimProduct.product_id)
        .join(DimProduct)
        .where(FactSales.dataset_id == dataset_id)
        .order_by(FactSales.transaction_id, DimProduct.product_id)
    ).all()
    grouped = {}
    for tid, pid in rows:
        grouped.setdefault(tid, set()).add(pid)
    dataset = db.get(Dataset, dataset_id)
    for tid in dataset.quality.get("empty_basket_ids", []):
        grouped.setdefault(tid, set())
    return [grouped[k] for k in sorted(grouped)]


def run_weka(baskets, algorithm, parameters, arff_destination=None):
    jar = settings.weka_jar.resolve()
    if not jar.is_file():
        raise RuntimeError(
            f"WEKA engine not built: {jar}. Run mvn package in weka-engine."
        )
    products = choose_products(baskets, parameters["max_products"])
    if len(products) < 2 or not baskets:
        raise ValueError("Mining requires at least two products and one transaction")
    content = generate_arff(
        baskets, products, algorithm, sparse=algorithm == "fpgrowth"
    )
    if arff_destination:
        Path(arff_destination).write_text(content, encoding="utf-8")
    with tempfile.TemporaryDirectory(prefix="basketiq-weka-") as directory:
        input_path, output_path = (
            Path(directory) / "baskets.arff",
            Path(directory) / "result.json",
        )
        input_path.write_text(content, encoding="utf-8")
        candidate_limit = min(parameters["max_rules"] * 20, 50000)
        args = [
            settings.java_bin,
            f"-Xmx{settings.weka_memory_mb}m",
            "-Djava.awt.headless=true",
            "-Dweka.packageManager.loadPackages=false",
            "-jar",
            str(jar),
            algorithm,
            str(input_path),
            str(output_path),
            str(parameters["min_support"]),
            str(parameters["min_confidence"]),
            str(candidate_limit),
            str(parameters["delta"]),
            str(parameters["max_antecedent"] + parameters["max_consequent"]),
        ]
        start = time.perf_counter()
        try:
            completed = subprocess.run(
                args,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=settings.weka_timeout_seconds,
                shell=False,
                env={**os.environ, "WEKA_HOME": str(Path(directory) / "weka-home")},
            )
        except subprocess.TimeoutExpired as exc:
            raise RuntimeError(
                f"WEKA exceeded {settings.weka_timeout_seconds}s timeout; raise support or reduce products"
            ) from exc
        if completed.returncode != 0 or not output_path.is_file():
            raise RuntimeError(
                f"WEKA execution failed ({completed.returncode}): {completed.stderr[-6000:]}"
            )
        result = json.loads(output_path.read_text(encoding="utf-8"))
        result["process_runtime_ms"] = (time.perf_counter() - start) * 1000
        result["stderr"] = completed.stderr
        result["candidate_limit"] = candidate_limit
    index = BasketIndex(baskets)
    validated = []
    for rule in result["rules"]:
        metrics = index.validate(rule)
        if (
            metrics["support"] + 1e-9 < parameters["min_support"]
            or metrics["confidence"] + 1e-9 < parameters["min_confidence"]
            or metrics["lift"] < parameters["min_lift"]
        ):
            continue
        if (
            len(rule["antecedent"]) > parameters["max_antecedent"]
            or len(rule["consequent"]) > parameters["max_consequent"]
        ):
            continue
        validated.append({**rule, **metrics})
    validated.sort(
        key=lambda r: (
            -r[parameters["ranking_metric"]],
            -r["confidence"],
            r["antecedent"],
            r["consequent"],
        )
    )
    result["candidate_rule_count"] = len(result["rules"])
    result["rules"] = validated[: parameters["max_rules"]]
    result["passing_rule_count"] = len(validated)
    result["excluded_products"] = len(index.postings) - len(products)
    return result


def execute_mining(db, run_id):
    run = db.get(MiningRun, run_id)
    baskets = load_baskets(db, run.dataset_id)
    destination = settings.data_dir / "arff" / f"{run.id}.arff"
    run.arff_path = str(destination.resolve())
    run.logs = "Warehouse baskets loaded. Executing real Java WEKA; validating original basket supports."
    run.progress = 20
    db.commit()
    result = run_weka(baskets, run.algorithm, run.parameters, destination)
    for rule in result["rules"]:
        db.add(
            AssociationRule(
                dataset_id=run.dataset_id,
                run_id=run.id,
                algorithm=run.algorithm,
                **{
                    key: rule[key]
                    for key in (
                        "antecedent",
                        "consequent",
                        "support",
                        "confidence",
                        "lift",
                        "leverage",
                        "conviction",
                        "conviction_infinite",
                        "antecedent_count",
                        "consequent_count",
                        "total_transactions",
                    )
                },
                transaction_count=rule["union_count"],
                weka_metrics=rule["metrics"],
            )
        )
    basket_index = BasketIndex(baskets)
    for itemset in result["itemsets"]:
        if basket_index.count(itemset["items"]) != itemset["count"]:
            raise ValueError("WEKA itemset count does not match original baskets")
        db.add(FrequentItemset(run_id=run.id, **itemset))
    run.weka_version, run.runtime_ms, run.raw_output = (
        result["weka_version"],
        result["runtime_ms"],
        result["raw_output"],
    )
    run.statistics = {
        k: result[k]
        for k in (
            "transaction_count",
            "item_count",
            "process_runtime_ms",
            "candidate_rule_count",
            "passing_rule_count",
            "excluded_products",
            "native_options",
            "candidate_limit",
        )
    }
    run.statistics.update(
        rule_count=len(result["rules"]),
        itemset_count=len(result["itemsets"]),
        metrics_validated=True,
    )
    run.logs += f"\nWEKA {run.weka_version}: {len(result['rules'])} rules, {len(result['itemsets'])} itemsets. All rule metrics validated.\n{result['stderr']}"
    run.status, run.progress, run.finished_at = "completed", 100, now()
    db.commit()
    return run
