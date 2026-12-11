import math


def calculate_metrics(antecedent_count, consequent_count, union_count, total):
    if total <= 0 or antecedent_count <= 0 or consequent_count <= 0:
        raise ValueError("Rule supports and total transactions must be positive")
    support = union_count / total
    confidence = union_count / antecedent_count
    consequent_support = consequent_count / total
    conviction = (
        (1 - consequent_support) / (1 - confidence)
        if confidence < 1
        else (math.inf if consequent_support < 1 else None)
    )
    return {
        "support": support,
        "confidence": confidence,
        "lift": confidence / consequent_support,
        "leverage": support - (antecedent_count / total) * consequent_support,
        "conviction": conviction
        if conviction is None or math.isfinite(conviction)
        else None,
        "conviction_infinite": conviction == math.inf,
    }


class BasketIndex:
    def __init__(self, baskets):
        self.total = len(baskets)
        self.postings = {}
        for i, basket in enumerate(baskets):
            for product in basket:
                self.postings.setdefault(product, set()).add(i)

    def count(self, products):
        sets = [self.postings.get(p, set()) for p in products]
        return len(set.intersection(*sets)) if sets else self.total

    def validate(self, rule):
        a, b = set(rule["antecedent"]), set(rule["consequent"])
        counts = (self.count(a), self.count(b), self.count(a | b), self.total)
        for field, count in zip(
            (
                "antecedent_count",
                "consequent_count",
                "union_count",
                "total_transactions",
            ),
            counts,
        ):
            if rule[field] != count:
                raise ValueError(
                    f"WEKA support mismatch in {field}: engine={rule[field]}, basket={count}"
                )
        metrics = calculate_metrics(*counts)
        # WEKA uses a finite-sample correction for conviction. Retain its value in
        # weka_metrics; the UI reports the textbook definition requested for this project.
        for name, value in rule.get("metrics", {}).items():
            key = name.lower()
            if (
                key in ("confidence", "lift", "leverage")
                and value is not None
                and not math.isclose(value, metrics[key], abs_tol=1e-8)
            ):
                raise ValueError(f"WEKA {name} failed basket-level validation")
        return metrics
