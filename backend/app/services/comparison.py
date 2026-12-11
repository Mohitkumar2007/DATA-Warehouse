import hashlib
import json
from statistics import median
import numpy as np
from app.models import AlgorithmComparison, now
from app.mining.engine import load_baskets, run_weka


def execute_comparison(db, comparison_id):
    job = db.get(AlgorithmComparison, comparison_id)
    baskets = load_baskets(db, job.dataset_id)
    order = np.random.default_rng(42).permutation(len(baskets))
    sizes = sorted(set(min(s, len(baskets)) for s in job.parameters["sizes"]))
    rows = []
    completed = 0
    denominator = len(sizes) * 2 * job.parameters["repeats"]
    for size in sizes:
        subset = [baskets[int(i)] for i in order[:size]]
        fingerprint = hashlib.sha256(
            json.dumps([sorted(b) for b in subset]).encode()
        ).hexdigest()
        identities = {}
        for algorithm in ("apriori", "fpgrowth"):
            results = []
            for repeat in range(job.parameters["repeats"]):
                result = run_weka(subset, algorithm, job.parameters)
                results.append(result)
                completed += 1
                job.progress = round(100 * completed / denominator)
                db.commit()
            result = results[-1]
            identities[algorithm] = {
                (tuple(r["antecedent"]), tuple(r["consequent"]))
                for r in result["rules"]
            }

            def avg(field):
                return (
                    sum(r[field] for r in result["rules"]) / len(result["rules"])
                    if result["rules"]
                    else None
                )

            rows.append(
                {
                    "size": size,
                    "algorithm": algorithm,
                    "repeats": len(results),
                    "runtime_ms": median(r["runtime_ms"] for r in results),
                    "process_runtime_ms": median(
                        r["process_runtime_ms"] for r in results
                    ),
                    "runtimes_ms": [r["runtime_ms"] for r in results],
                    "rules": len(result["rules"]),
                    "itemsets": len(result["itemsets"]),
                    "average_support": avg("support"),
                    "average_confidence": avg("confidence"),
                    "average_lift": avg("lift"),
                    "subset_sha256": fingerprint,
                    "support_distribution": [r["support"] for r in result["rules"]],
                    "confidence_distribution": [
                        r["confidence"] for r in result["rules"]
                    ],
                    "lift_distribution": [r["lift"] for r in result["rules"]],
                    "memory_mb": None,
                    "weka_version": result["weka_version"],
                }
            )
        common = len(identities["apriori"] & identities["fpgrowth"])
        for row in rows[-2:]:
            row.update(
                common_rules=common,
                unique_rules=len(identities[row["algorithm"]]) - common,
            )
        job.results = {
            "rows": list(rows),
            "note": "Same seeded transaction subsets and confidence/support thresholds. Native candidate caps, FP-Growth item limits and search behavior may change the returned rules. Median algorithm runtime excludes JVM startup; process runtime includes startup. Memory is not measured.",
        }
        db.commit()
    job.status, job.progress, job.finished_at = "completed", 100, now()
    db.commit()
