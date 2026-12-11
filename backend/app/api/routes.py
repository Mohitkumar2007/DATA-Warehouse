from datetime import date
from pathlib import Path
import json
from typing import Annotated
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, Response
from sqlalchemy import select, func, delete, text, inspect
from sqlalchemy.orm import Session
from app.core.database import get_db, engine
from app.core.config import settings
from app.models import (
    Dataset,
    ETLJob,
    DimProduct,
    DimCustomer,
    DimStore,
    DimDate,
    FactSales,
    MiningRun,
    AssociationRule,
    FrequentItemset,
    AlgorithmComparison,
    RecommendationHistory,
    SystemLog,
    uid,
)
from app.schemas.requests import (
    GenerateRequest,
    ETLRequest,
    MiningRequest,
    ComparisonRequest,
    CartRequest,
    SimulationRequest,
    OLAPRequest,
)
from app.services.datasets import register_dataset, generate_dataset, read_frame, FIELDS
from app.services.serialization import serialize
from app.warehouse.analytics import overview, olap
from app.recommendations.engine import latest_run, recommend
from app.reports.export import export_report

router = APIRouter(prefix="/api/v1")
DB = Annotated[Session, Depends(get_db)]


def require(db, model, identifier):
    obj = db.get(model, identifier)
    if obj is None:
        raise HTTPException(404, f"{model.__name__} not found")
    return obj


def require_dataset(db, identifier, ready=False):
    dataset = require(db, Dataset, identifier)
    if ready and dataset.status != "ready":
        raise HTTPException(409, "Run ETL successfully before analyzing this dataset")
    return dataset


def active_job(db, dataset_id):
    return any(
        db.scalar(
            select(model.id)
            .where(
                model.dataset_id == dataset_id, model.status.in_(["queued", "running"])
            )
            .limit(1)
        )
        for model in (ETLJob, MiningRun, AlgorithmComparison)
    )


def page_items(db, query, offset=0, limit=50):
    total = db.scalar(select(func.count()).select_from(query.order_by(None).subquery()))
    return {
        "items": [
            serialize(item) for item in db.scalars(query.offset(offset).limit(limit))
        ],
        "total": total,
        "offset": offset,
        "limit": limit,
    }


@router.get("/health")
def health(db: DB):
    db.execute(text("SELECT 1"))
    return {
        "status": "ok",
        "database": engine.dialect.name,
        "weka_jar_present": settings.weka_jar.is_file(),
        "weka_version": "3.8.6",
        "mode": "local single-user; add authentication before public deployment",
    }


@router.get("/datasets")
def datasets(
    db: DB,
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    search: str = "",
):
    query = select(Dataset).order_by(Dataset.created_at.desc())
    if search:
        query = query.where(Dataset.name.ilike(f"%{search}%"))
    return page_items(db, query, offset, limit)


@router.post("/datasets/upload", status_code=201)
async def upload(db: DB, file: UploadFile = File(...), name: str | None = Form(None)):
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in (".csv", ".xlsx", ".xls", ".arff"):
        raise HTTPException(415, "Upload CSV, Excel or basket ARFF")
    path = settings.data_dir / "raw" / f"{uid()}{suffix}"
    size = 0
    try:
        with path.open("wb") as target:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > settings.max_upload_mb * 1024 * 1024:
                    raise HTTPException(
                        413, f"Upload exceeds {settings.max_upload_mb} MB"
                    )
                target.write(chunk)
        dataset = register_dataset(
            db, path, name or Path(file.filename).stem, "User upload"
        )
        return serialize(dataset)
    except Exception:
        path.unlink(missing_ok=True)
        raise
    finally:
        await file.close()


@router.post("/datasets/generate", status_code=201)
def generate(request: GenerateRequest, db: DB):
    return serialize(generate_dataset(db, **request.model_dump()))


@router.post("/datasets/sample/{sample}", status_code=201)
def sample_dataset(sample: str, db: DB):
    if sample != "supermarket":
        raise HTTPException(404, "Sample not found")
    path = settings.data_dir / "raw" / "supermarket.arff"
    if not path.is_file():
        raise HTTPException(
            409,
            "Run scripts/fetch_samples.py to download the official WEKA supermarket sample",
        )
    return serialize(
        register_dataset(db, path, "WEKA supermarket", "WEKA official supermarket.arff")
    )


@router.get("/datasets/{identifier}")
def dataset_detail(identifier: str, db: DB):
    return serialize(require_dataset(db, identifier))


@router.get("/datasets/{identifier}/preview")
def dataset_preview(
    identifier: str,
    db: DB,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    dataset = require_dataset(db, identifier)
    frame = read_frame(dataset.file_path)
    return {
        "columns": list(frame.columns),
        "mapping": dataset.mapping,
        "target_fields": FIELDS,
        "items": json.loads(
            frame.iloc[offset : offset + limit].to_json(orient="records")
        ),
        "total": len(frame),
        "limit": limit,
        "offset": offset,
    }


@router.get("/datasets/{identifier}/profile")
def dataset_profile(identifier: str, db: DB):
    dataset = require_dataset(db, identifier)
    return {
        "profile": dataset.profile,
        "quality": dataset.quality,
        "available_fields": dataset.available_fields,
        "checksum": dataset.checksum,
        "source": dataset.source,
        "synthetic": dataset.synthetic,
    }


@router.get("/datasets/{identifier}/download")
def dataset_download(identifier: str, db: DB):
    dataset = require_dataset(db, identifier)
    return FileResponse(
        dataset.file_path,
        filename=f"basketiq-{identifier}{Path(dataset.file_path).suffix}",
    )


@router.get("/datasets/{identifier}/excluded")
def excluded_download(identifier: str, db: DB):
    require_dataset(db, identifier, True)
    path = settings.data_dir / "processed" / f"{identifier}-excluded.csv"
    if not path.is_file():
        raise HTTPException(404, "No ETL exclusion report")
    return FileResponse(path, filename="excluded-records.csv")


@router.delete("/datasets/{identifier}", status_code=204)
def dataset_delete(identifier: str, db: DB):
    dataset = require_dataset(db, identifier)
    if active_job(db, identifier):
        raise HTTPException(409, "Wait for active dataset jobs before deletion")
    arffs = list(
        db.scalars(
            select(MiningRun.arff_path).where(MiningRun.dataset_id == identifier)
        )
    )
    source = Path(dataset.file_path)
    # Fact FKs must be removed before dimension cascade is evaluated.
    db.execute(delete(FactSales).where(FactSales.dataset_id == identifier))
    db.delete(dataset)
    db.commit()
    candidates = [
        source,
        settings.data_dir / "processed" / f"{identifier}-excluded.csv",
    ] + [Path(p) for p in arffs if p]
    for path in candidates:
        if (
            path.resolve().is_relative_to(settings.data_dir.resolve())
            and path.name != "supermarket.arff"
        ):
            path.unlink(missing_ok=True)
    return Response(status_code=204)


@router.post("/etl/run", status_code=202)
def queue_etl(request: ETLRequest, db: DB):
    dataset = require_dataset(db, request.dataset_id)
    if active_job(db, dataset.id):
        raise HTTPException(409, "Another dataset job is active")
    job = ETLJob(
        dataset_id=dataset.id, parameters=request.model_dump(exclude={"dataset_id"})
    )
    db.add(job)
    db.commit()
    return serialize(job)


@router.get("/etl/jobs")
def etl_jobs(
    db: DB,
    dataset_id: str | None = None,
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
):
    query = select(ETLJob).order_by(ETLJob.created_at.desc())
    if dataset_id:
        require_dataset(db, dataset_id)
        query = query.where(ETLJob.dataset_id == dataset_id)
    return page_items(db, query, offset, limit)


@router.get("/etl/jobs/{identifier}")
def etl_job(identifier: str, db: DB):
    return serialize(require(db, ETLJob, identifier))


TABLES = {
    m.__tablename__: m
    for m in (
        Dataset,
        DimProduct,
        DimCustomer,
        DimStore,
        DimDate,
        FactSales,
        ETLJob,
        MiningRun,
        AssociationRule,
        FrequentItemset,
        AlgorithmComparison,
        RecommendationHistory,
        SystemLog,
    )
}


@router.get("/warehouse/schema")
def warehouse_schema():
    return {
        "grain": "One row per transaction line item",
        "tables": [
            {
                "name": name,
                "columns": [
                    {
                        "name": c.name,
                        "type": str(c.type),
                        "nullable": c.nullable,
                        "primary_key": c.primary_key,
                        "references": [f.target_fullname for f in c.foreign_keys],
                    }
                    for c in model.__table__.columns
                ],
            }
            for name, model in TABLES.items()
        ],
    }


@router.get("/warehouse/statistics")
def warehouse_statistics(db: DB, dataset_id: str):
    dataset = require_dataset(db, dataset_id)
    counts = {}
    for name, model in TABLES.items():
        query = select(func.count()).select_from(model)
        if hasattr(model, "dataset_id"):
            query = query.where(model.dataset_id == dataset_id)
        elif model is Dataset:
            query = query.where(model.id == dataset_id)
        elif model is DimDate:
            query = query.where(
                model.date_key.in_(
                    select(FactSales.date_key).where(FactSales.dataset_id == dataset_id)
                )
            )
        elif model is FrequentItemset:
            query = query.where(
                model.run_id.in_(
                    select(MiningRun.id).where(MiningRun.dataset_id == dataset_id)
                )
            )
        else:
            continue
        counts[name] = db.scalar(query)
    storage = (
        db.scalar(text("SELECT pg_database_size(current_database())"))
        if engine.dialect.name == "postgresql"
        else None
    )
    return {
        "counts": counts,
        "database_bytes": storage,
        "storage_scope": "Entire database, all datasets",
        "lineage": serialize(dataset),
    }


@router.get("/warehouse/tables/{name}")
def warehouse_table(
    name: str,
    db: DB,
    dataset_id: str,
    offset: int = Query(0, ge=0),
    limit: int = Query(25, ge=1, le=100),
):
    require_dataset(db, dataset_id)
    if name not in TABLES or name == "system_logs":
        raise HTTPException(400, "Table not available for dataset preview")
    model = TABLES[name]
    query = select(model)
    if hasattr(model, "dataset_id"):
        query = query.where(model.dataset_id == dataset_id)
    elif model is Dataset:
        query = query.where(model.id == dataset_id)
    elif model is DimDate:
        query = query.where(
            model.date_key.in_(
                select(FactSales.date_key).where(FactSales.dataset_id == dataset_id)
            )
        )
    elif model is FrequentItemset:
        query = query.where(
            model.run_id.in_(
                select(MiningRun.id).where(MiningRun.dataset_id == dataset_id)
            )
        )
    return page_items(db, query.order_by(*inspect(model).primary_key), offset, limit)


@router.post("/warehouse/olap")
def warehouse_olap(request: OLAPRequest, db: DB):
    require_dataset(db, request.dataset_id, True)
    return olap(db, request)


@router.get("/analytics/overview")
def analytics_overview(
    db: DB,
    dataset_id: str,
    date_from: date | None = None,
    date_to: date | None = None,
    store: str | None = None,
    category: str | None = None,
    segment: str | None = None,
):
    dataset = require_dataset(db, dataset_id, True)
    result = overview(
        db,
        dataset_id,
        date_from=date_from,
        date_to=date_to,
        store=store,
        category=category,
        segment=segment,
    )
    if not any((date_from, date_to, store, category, segment)):
        empty = len(dataset.quality.get("empty_basket_ids", []))
        n = result["kpis"]["transactions"]
        if empty:
            result["kpis"]["transactions"] += empty
            result["kpis"]["avg_basket_size"] *= n / (n + empty)
            result["basket_distribution"].insert(0, {"size": 0, "transactions": empty})
    return result


@router.get("/analytics/products")
def analytics_products(
    db: DB,
    dataset_id: str,
    search: str = "",
    offset: int = Query(0, ge=0),
    limit: int = Query(200, ge=1, le=1000),
):
    require_dataset(db, dataset_id, True)
    query = (
        select(
            DimProduct.product_id,
            DimProduct.product_name,
            DimProduct.category,
            DimProduct.unit_price,
            func.count(func.distinct(FactSales.transaction_id)).label("frequency"),
            func.sum(FactSales.sales_amount).label("revenue"),
        )
        .join(FactSales)
        .where(DimProduct.dataset_id == dataset_id)
    )
    if search:
        query = query.where(DimProduct.product_name.ilike(f"%{search}%"))
    query = query.group_by(DimProduct.product_key).order_by(
        func.count(func.distinct(FactSales.transaction_id)).desc()
    )
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    return {
        "items": [
            dict(r) for r in db.execute(query.offset(offset).limit(limit)).mappings()
        ],
        "total": total,
        "offset": offset,
        "limit": limit,
    }


@router.get("/analytics/{metric}")
def analytics_metric(metric: str, db: DB, dataset_id: str):
    if metric == "cooccurrence":
        require_dataset(db, dataset_id, True)
        from app.mining.engine import load_baskets
        from app.mining.metrics import BasketIndex
        from app.mining.arff import choose_products

        baskets = load_baskets(db, dataset_id)
        index = BasketIndex(baskets)
        products = choose_products(baskets, 12)
        return {
            "products": products,
            "matrix": [[index.count({a, b}) for b in products] for a in products],
            "total_transactions": len(baskets),
        }
    key = {
        "categories": "categories",
        "sales-trends": "monthly_sales",
        "basket-distribution": "basket_distribution",
    }.get(metric)
    if not key:
        raise HTTPException(404, "Unknown analytics endpoint")
    require_dataset(db, dataset_id, True)
    return {"items": overview(db, dataset_id)[key]}


@router.post("/mining/run", status_code=202)
def queue_mining(request: MiningRequest, db: DB):
    require_dataset(db, request.dataset_id, True)
    if db.scalar(
        select(ETLJob.id)
        .where(
            ETLJob.dataset_id == request.dataset_id,
            ETLJob.status.in_(["queued", "running"]),
        )
        .limit(1)
    ):
        raise HTTPException(409, "Wait for ETL before mining")
    algorithms = (
        ["apriori", "fpgrowth"] if request.algorithm == "both" else [request.algorithm]
    )
    runs = []
    for algorithm in algorithms:
        run = MiningRun(
            dataset_id=request.dataset_id,
            algorithm=algorithm,
            parameters=request.model_dump(exclude={"dataset_id", "algorithm"}),
        )
        db.add(run)
        db.flush()
        runs.append(run)
    db.commit()
    return {"runs": [serialize(r) for r in runs]}


@router.get("/mining/runs")
def mining_runs(
    db: DB,
    dataset_id: str | None = None,
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
):
    query = select(MiningRun).order_by(MiningRun.created_at.desc())
    if dataset_id:
        require_dataset(db, dataset_id)
        query = query.where(MiningRun.dataset_id == dataset_id)
    return page_items(db, query, offset, limit)


@router.get("/mining/runs/{identifier}")
def mining_run(identifier: str, db: DB):
    return serialize(require(db, MiningRun, identifier))


@router.get("/mining/runs/{identifier}/logs")
def mining_logs(identifier: str, db: DB):
    run = require(db, MiningRun, identifier)
    return {
        "status": run.status,
        "logs": run.logs,
        "error": run.error,
        "progress": run.progress,
    }


@router.get("/mining/runs/{identifier}/arff")
def mining_arff(identifier: str, db: DB, preview: bool = False):
    run = require(db, MiningRun, identifier)
    if not run.arff_path or not Path(run.arff_path).is_file():
        raise HTTPException(409, "ARFF has not been generated yet")
    if preview:
        with Path(run.arff_path).open(encoding="utf-8") as stream:
            from itertools import islice

            return {"content": "".join(islice(stream, 150)), "truncated": True}
    return FileResponse(
        run.arff_path,
        filename=f"basketiq-{identifier}-{run.algorithm}.arff",
        media_type="text/plain",
    )


@router.get("/mining/runs/{identifier}/weka-output")
def mining_output(identifier: str, db: DB):
    run = require(db, MiningRun, identifier)
    if run.status != "completed":
        raise HTTPException(409, "WEKA output is available after successful execution")
    return Response(
        run.raw_output,
        media_type="text/plain",
        headers={
            "Content-Disposition": f'attachment; filename="weka-{identifier}.txt"'
        },
    )


def rule_objects(db, dataset_id, run_id=None):
    if run_id:
        run = require(db, MiningRun, run_id)
        if run.dataset_id != dataset_id:
            raise HTTPException(400, "Mining run belongs to a different dataset")
    else:
        run = latest_run(db, dataset_id)
    return (
        list(
            db.scalars(select(AssociationRule).where(AssociationRule.run_id == run.id))
        )
        if run
        else []
    )


@router.get("/rules")
def rules(
    db: DB,
    dataset_id: str,
    run_id: str | None = None,
    min_support: float = Query(0, ge=0, le=1),
    min_confidence: float = Query(0, ge=0, le=1),
    min_lift: float = Query(0, ge=0),
    search: str = "",
    antecedent_product: str | None = None,
    consequent_product: str | None = None,
    category: str | None = None,
    sort: str = "lift",
    direction: str = "desc",
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=5000),
):
    require_dataset(db, dataset_id, True)
    if sort not in (
        "support",
        "confidence",
        "lift",
        "leverage",
        "transaction_count",
        "id",
        "conviction",
    ) or direction not in ("asc", "desc"):
        raise HTTPException(400, "Invalid rule sort")
    products = {
        p.product_id: p
        for p in db.scalars(
            select(DimProduct).where(DimProduct.dataset_id == dataset_id)
        )
    }
    result = []
    for rule in rule_objects(db, dataset_id, run_id):
        if (
            rule.support < min_support
            or rule.confidence < min_confidence
            or rule.lift < min_lift
        ):
            continue
        if (
            antecedent_product
            and antecedent_product not in rule.antecedent
            or consequent_product
            and consequent_product not in rule.consequent
        ):
            continue
        items = rule.antecedent + rule.consequent
        if category and not any(products[p].category == category for p in items):
            continue
        if (
            search
            and search.lower()
            not in " ".join(products[p].product_name for p in items).lower()
        ):
            continue
        result.append(serialize(rule))
    result.sort(
        key=lambda r: (r[sort] is not None, r[sort] or 0), reverse=direction == "desc"
    )
    return {
        "items": result[offset : offset + limit],
        "total": len(result),
        "offset": offset,
        "limit": limit,
    }


@router.get("/rules/network")
def network(
    db: DB,
    dataset_id: str,
    run_id: str | None = None,
    min_lift: float = Query(1, ge=0),
    min_confidence: float = Query(0.7, ge=0, le=1),
    limit: int = Query(60, ge=1, le=200),
):
    require_dataset(db, dataset_id, True)
    selected = sorted(
        (
            r
            for r in rule_objects(db, dataset_id, run_id)
            if r.lift >= min_lift and r.confidence >= min_confidence
        ),
        key=lambda r: -r.lift,
    )[:limit]
    nodes = {}
    edges = []
    for rule in selected:
        for pid in rule.antecedent + rule.consequent:
            nodes[pid] = {"id": pid, "kind": "product"}
        if len(rule.antecedent) == len(rule.consequent) == 1:
            edges.append(
                {
                    "id": rule.id,
                    "source": rule.antecedent[0],
                    "target": rule.consequent[0],
                    "rule": serialize(rule),
                }
            )
        else:
            rule_node = f"rule-{rule.id}"
            nodes[rule_node] = {
                "id": rule_node,
                "kind": "rule",
                "rule": serialize(rule),
            }
            for side, items in [
                ("antecedent", rule.antecedent),
                ("consequent", rule.consequent),
            ]:
                for pid in items:
                    edges.append(
                        {
                            "id": f"{rule.id}-{side}-{pid}",
                            "source": pid if side == "antecedent" else rule_node,
                            "target": rule_node if side == "antecedent" else pid,
                            "rule": serialize(rule),
                        }
                    )
    return {
        "nodes": list(nodes.values()),
        "edges": edges,
        "rules": [serialize(r) for r in selected],
        "semantics": "Grouped rule nodes preserve conjunctions; multiple edges are not independent pairwise associations.",
    }


@router.get("/rules/{identifier}")
def rule_details(identifier: str, db: DB):
    rule = require(db, AssociationRule, identifier)
    products = {
        p.product_id: p.product_name
        for p in db.scalars(
            select(DimProduct).where(DimProduct.dataset_id == rule.dataset_id)
        )
    }
    left = " + ".join(products[p] for p in rule.antecedent)
    right = " + ".join(products[p] for p in rule.consequent)
    return {
        **serialize(rule),
        "interpretation": f"Among baskets containing {left}, {rule.confidence:.1%} also contain {right}.",
        "expected_cooccurrence": rule.antecedent_count
        * rule.consequent_count
        / rule.total_transactions,
        "actual_cooccurrence": rule.transaction_count,
        "business_implication": f"Observed co-occurrence is {rule.lift:.2f} times the level expected under independence. Evaluate a joint display or bundle trial; association does not imply causation.",
        "formulas": {
            "support": "count(A ∪ B) / N",
            "confidence": "count(A ∪ B) / count(A)",
            "lift": "confidence / (count(B) / N)",
            "leverage": "support - support(A) × support(B)",
            "conviction": "(1 - support(B)) / (1 - confidence)",
        },
        "conviction_note": "Textbook formula shown. WEKA applies a finite-sample correction; its original value is retained in weka_metrics.",
    }


@router.get("/mining/runs/{identifier}/rules")
def run_rules(
    identifier: str,
    db: DB,
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=5000),
):
    run = require(db, MiningRun, identifier)
    return rules(
        db,
        run.dataset_id,
        run_id=identifier,
        min_support=0,
        min_confidence=0,
        min_lift=0,
        search="",
        antecedent_product=None,
        consequent_product=None,
        category=None,
        sort="lift",
        direction="desc",
        offset=offset,
        limit=limit,
    )


@router.get("/mining/runs/{identifier}/itemsets")
def run_itemsets(
    identifier: str,
    db: DB,
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
):
    require(db, MiningRun, identifier)
    return page_items(
        db,
        select(FrequentItemset)
        .where(FrequentItemset.run_id == identifier)
        .order_by(FrequentItemset.support.desc()),
        offset,
        limit,
    )


@router.post("/comparison/run", status_code=202)
def comparison_run(request: ComparisonRequest, db: DB):
    require_dataset(db, request.dataset_id, True)
    if db.scalar(
        select(ETLJob.id)
        .where(
            ETLJob.dataset_id == request.dataset_id,
            ETLJob.status.in_(["queued", "running"]),
        )
        .limit(1)
    ):
        raise HTTPException(409, "Wait for ETL before benchmarking")
    job = AlgorithmComparison(
        dataset_id=request.dataset_id,
        parameters=request.model_dump(exclude={"dataset_id"}),
    )
    db.add(job)
    db.commit()
    return serialize(job)


@router.get("/comparison")
def comparisons(db: DB, dataset_id: str):
    require_dataset(db, dataset_id)
    return page_items(
        db,
        select(AlgorithmComparison)
        .where(AlgorithmComparison.dataset_id == dataset_id)
        .order_by(AlgorithmComparison.created_at.desc()),
    )


@router.get("/comparison/{identifier}")
def comparison(identifier: str, db: DB):
    return serialize(require(db, AlgorithmComparison, identifier))


@router.post("/recommendations")
def recommendations(request: CartRequest, db: DB):
    require_dataset(db, request.dataset_id, True)
    return recommend(db, request)


@router.get("/strategy/{kind}")
def strategy(kind: str, db: DB, dataset_id: str, run_id: str | None = None):
    if kind not in ("bundles", "cross-selling", "layout", "promotions", "inventory"):
        raise HTTPException(404, "Unknown strategy")
    require_dataset(db, dataset_id, True)
    templates = {
        "bundles": "Test a bundle containing the full product combination.",
        "cross-selling": "Offer the complete consequent when the full antecedent is in the cart.",
        "layout": "Evaluate adjacent displays for these associated products.",
        "promotions": "Run a controlled promotion trial and measure incremental sales.",
        "inventory": "Monitor availability of these associated products together.",
    }
    result = [
        {**serialize(r), "suggestion": templates[kind]}
        for r in sorted(rule_objects(db, dataset_id, run_id), key=lambda r: -r.lift)
        if r.lift > 1
    ][:20]
    return {
        "items": result,
        "note": "Observational associations support hypotheses; they do not prove causal or financial outcomes.",
    }


@router.post("/strategy/revenue-simulation")
def simulation(request: SimulationRequest):
    accepted = request.eligible_transactions * request.acceptance_rate
    net_price = request.price * (1 - request.discount)
    unit_cost = request.price * (1 - request.gross_margin)
    return {
        "simulated": True,
        "label": "Assumption-based simulation; not a guaranteed financial outcome",
        "accepted_recommendations": accepted,
        "incremental_revenue": accepted * net_price,
        "incremental_gross_profit": accepted * (net_price - unit_cost),
        "unit_gross_profit": net_price - unit_cost,
        "assumptions": request.model_dump(),
        "limitations": "Assumes every accepted recommendation is incremental. Excludes cannibalization, campaign costs, tax and returns.",
    }


@router.get("/reports/export/{format}")
def report(
    format: str,
    db: DB,
    dataset_id: str,
    run_id: str | None = None,
    include_raw: bool = False,
):
    require_dataset(db, dataset_id, True)
    if format not in ("csv", "excel", "pdf"):
        raise HTTPException(400, "Choose csv, excel or pdf")
    content, mime = export_report(db, dataset_id, format, run_id, include_raw)
    extension = "xlsx" if format == "excel" else format
    return Response(
        content,
        media_type=mime,
        headers={
            "Content-Disposition": f'attachment; filename="basketiq-{dataset_id}.{extension}"'
        },
    )
