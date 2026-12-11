from collections import Counter
import arff


def choose_products(baskets, maximum):
    counts = Counter(p for basket in baskets for p in basket)
    return sorted(counts, key=lambda p: (-counts[p], p))[:maximum]


def generate_arff(baskets, products, algorithm, sparse=False):
    """Absent is missing for Apriori; first nominal value f for sparse FP-Growth."""
    if algorithm not in ("apriori", "fpgrowth"):
        raise ValueError("Unknown algorithm")
    domain = ["t"] if algorithm == "apriori" else ["f", "t"]
    data = []
    for basket in baskets:
        if sparse and algorithm == "fpgrowth":
            data.append({i: "t" for i, p in enumerate(products) if p in basket})
        else:
            data.append(
                [
                    "t" if p in basket else (None if algorithm == "apriori" else "f")
                    for p in products
                ]
            )
    return arff.dumps(
        {
            "relation": "retail_market_basket",
            "attributes": [(p, domain) for p in products],
            "data": data,
        }
    )
