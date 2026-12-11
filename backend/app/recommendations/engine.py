import math
from sqlalchemy import select, func
from app.models import (
    AssociationRule,
    MiningRun,
    DimProduct,
    FactSales,
    RecommendationHistory,
)


def latest_run(db, dataset_id):
    return db.scalar(
        select(MiningRun)
        .where(MiningRun.dataset_id == dataset_id, MiningRun.status == "completed")
        .order_by(MiningRun.finished_at.desc())
        .limit(1)
    )


def rank_recommendations(rules, cart, limit=8):
    """Score = confidence × ln(1+lift) × sqrt(support); full antecedents only."""
    selected = set(cart)
    candidates = {}
    for rule in rules:
        if not set(rule["antecedent"]).issubset(selected):
            continue
        for product in set(rule["consequent"]) - selected:
            score = (
                rule["confidence"]
                * math.log1p(rule["lift"])
                * math.sqrt(rule["support"])
            )
            recommendation = {
                "product_id": product,
                "score": score,
                "type": "association",
                "rule_id": rule["id"],
                "antecedent": rule["antecedent"],
                "consequent": rule["consequent"],
                "confidence": rule["confidence"],
                "support": rule["support"],
                "lift": rule["lift"],
                "explanation": "The complete antecedent is in your basket. Confidence refers to the complete consequent set.",
            }
            if product not in candidates or score > candidates[product]["score"]:
                candidates[product] = recommendation
    return sorted(candidates.values(), key=lambda r: (-r["score"], r["product_id"]))[
        :limit
    ]


def recommend(db, request):
    from app.services.serialization import serialize

    run = (
        db.get(MiningRun, request.run_id)
        if request.run_id
        else latest_run(db, request.dataset_id)
    )
    if run and (run.dataset_id != request.dataset_id or run.status != "completed"):
        raise ValueError("Choose a completed mining run belonging to this dataset")
    rules = (
        [
            serialize(r)
            for r in db.scalars(
                select(AssociationRule).where(AssociationRule.run_id == run.id)
            )
        ]
        if run
        else []
    )
    results = rank_recommendations(rules, request.products, request.limit)
    products = {
        p.product_id: p.product_name
        for p in db.scalars(
            select(DimProduct).where(DimProduct.dataset_id == request.dataset_id)
        )
    }
    if set(request.products) - products.keys():
        raise ValueError("Cart contains unknown products for this dataset")
    if not results:
        popular = db.execute(
            select(
                DimProduct.product_id,
                func.count(func.distinct(FactSales.transaction_id)).label("frequency"),
            )
            .join(FactSales)
            .where(
                FactSales.dataset_id == request.dataset_id,
                DimProduct.product_id.not_in(request.products),
            )
            .group_by(DimProduct.product_id)
            .order_by(func.count(func.distinct(FactSales.transaction_id)).desc())
            .limit(request.limit)
        ).all()
        results = [
            {
                "product_id": p,
                "type": "popularity",
                "frequency": n,
                "explanation": "No complete association rule matched. Ranked by observed transaction frequency.",
            }
            for p, n in popular
        ]
    for i, result in enumerate(results):
        result.update(product_name=products[result["product_id"]], rank=i + 1)
    db.add(
        RecommendationHistory(
            dataset_id=request.dataset_id,
            cart=request.products,
            recommendations=results,
        )
    )
    db.commit()
    return {
        "run_id": run.id if run else None,
        "ranking_formula": "confidence × ln(1 + lift) × sqrt(support)",
        "recommendations": results,
    }
