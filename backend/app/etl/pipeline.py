import calendar
from datetime import datetime
import time
import numpy as np
import pandas as pd
from sqlalchemy import delete
from app.models import (
    Dataset,
    DimProduct,
    DimCustomer,
    DimStore,
    DimDate,
    FactSales,
    ETLJob,
    MiningRun,
    AlgorithmComparison,
    now,
)
from app.services.datasets import FIELDS, read_frame


def clean_frame(frame, mapping, day_first=False):
    if "transaction_id" not in mapping or not (
        {"product_name", "product_id"} & mapping.keys()
    ):
        raise ValueError(
            "Map transaction_id and at least one of product_id or product_name"
        )
    if any(source not in frame.columns for source in mapping.values()):
        raise ValueError("Mapping contains an unknown source column")
    if len(set(mapping.values())) != len(mapping.values()):
        raise ValueError("Each source column may be mapped only once")
    data = pd.DataFrame(
        {
            target: frame[source]
            for target, source in mapping.items()
            if target in FIELDS
        }
    )
    for field in FIELDS:
        if field not in data:
            data[field] = None
    for field in set(FIELDS) - {
        "transaction_date",
        "quantity",
        "unit_price",
        "discount",
    }:
        data[field] = (
            data[field]
            .astype("string")
            .str.strip()
            .str.replace(r"\s+", " ", regex=True)
            .replace("", pd.NA)
        )
    data["product_id"] = data["product_id"].fillna(data["product_name"].str.casefold())
    data["product_name"] = data["product_name"].fillna(data["product_id"])
    # A stable display name for each source product ID, without inventing product identities.
    name_map = (
        data.dropna(subset=["product_id", "product_name"])
        .drop_duplicates("product_id")
        .set_index("product_id")["product_name"]
        .to_dict()
    )
    data["product_name"] = data["product_id"].map(name_map)
    if "category" in mapping:
        categories = {
            str(v).casefold(): str(v)
            for v in reversed(data["category"].dropna().tolist())
        }
        data["category"] = data["category"].str.casefold().map(categories)
    for field in ("quantity", "unit_price", "discount"):
        data[field] = pd.to_numeric(data[field], errors="coerce").replace(
            [np.inf, -np.inf], np.nan
        )
    raw_date = data["transaction_date"].copy()
    data["transaction_date"] = pd.to_datetime(
        raw_date, errors="coerce", format="mixed", dayfirst=day_first, utc=True
    ).dt.tz_localize(None)
    cancelled = data["transaction_id"].str.upper().str.match(r"^C\d", na=False)
    returned = data["quantity"].lt(0).fillna(False)
    invalid = data["transaction_id"].isna() | data["product_id"].isna()
    for field in ("quantity", "unit_price", "discount"):
        if field in mapping:
            original = frame[mapping[field]]
            invalid |= original.notna() & data[field].isna()
    invalid |= (
        data["quantity"].eq(0)
        | data["unit_price"].lt(0)
        | data["discount"].lt(0)
        | data["discount"].gt(1)
    )
    duplicates = data.duplicated()
    keep = ~(invalid | cancelled | returned | duplicates)
    cleaned = data[keep].copy()
    cleaned["sales_amount"] = (
        cleaned["quantity"]
        * cleaned["unit_price"]
        * (1 - cleaned["discount"].fillna(0))
    )
    stats = {
        "original_records": len(frame),
        "cleaned_records": len(cleaned),
        "duplicate_records": int(duplicates.sum()),
        "missing_values": int(frame.isna().sum().sum()),
        "rejected_records": int((invalid & ~cancelled & ~returned & ~duplicates).sum()),
        "cancelled_records": int(cancelled.sum()),
        "return_records": int((returned & ~cancelled).sum()),
        "invalid_dates": int(
            (raw_date.notna() & data["transaction_date"].isna()).sum()
        ),
        "unique_transactions": int(cleaned["transaction_id"].nunique()),
        "unique_products": int(cleaned["product_id"].nunique()),
        "missing_by_column": {c: int(frame[c].isna().sum()) for c in frame},
    }
    rejected = data[~keep].copy()
    rejected["reason"] = np.select(
        [cancelled[~keep], returned[~keep], duplicates[~keep]],
        ["cancelled", "return", "duplicate"],
        default="invalid",
    )
    return cleaned, stats, rejected


def native(value):
    if pd.isna(value):
        return None
    if isinstance(value, pd.Timestamp):
        return value.to_pydatetime()
    if isinstance(value, np.generic):
        return value.item()
    return value


def execute_etl(db, job_id):
    started = time.perf_counter()
    job = db.get(ETLJob, job_id)
    dataset = db.get(Dataset, job.dataset_id)
    frame = read_frame(dataset.file_path)
    mapping = job.parameters.get("mapping") or dataset.mapping
    cleaned, stats, rejected = clean_frame(
        frame, mapping, job.parameters.get("day_first", False)
    )
    if cleaned.empty:
        raise ValueError("No valid transaction lines remain after preprocessing")
    all_ids = set(frame.attrs.get("all_transaction_ids", []))
    stats["empty_basket_ids"] = sorted(all_ids - set(cleaned["transaction_id"]))
    stats["unique_transactions"] += len(stats["empty_basket_ids"])
    # Replacing facts atomically gives idempotent reruns. Mining/comparison lineage is invalidated.
    for model in (
        MiningRun,
        AlgorithmComparison,
        FactSales,
        DimProduct,
        DimCustomer,
        DimStore,
    ):
        db.execute(delete(model).where(model.dataset_id == dataset.id))
    product_keys, customer_keys, store_keys = {}, {}, {}
    for row in cleaned.drop_duplicates("product_id").to_dict("records"):
        product = DimProduct(
            dataset_id=dataset.id,
            **{
                k: native(row[k])
                for k in (
                    "product_id",
                    "product_name",
                    "category",
                    "subcategory",
                    "unit_price",
                )
            },
        )
        db.add(product)
        db.flush()
        product_keys[row["product_id"]] = product.product_key
    for model, source, fields, keys, key_name in [
        (
            DimCustomer,
            "customer_id",
            ["customer_id", "customer_name", "age_group", "location"],
            customer_keys,
            "customer_key",
        ),
        (
            DimStore,
            "store_id",
            ["store_id", "store_name", "city", "region"],
            store_keys,
            "store_key",
        ),
    ]:
        for row in (
            cleaned.dropna(subset=[source]).drop_duplicates(source).to_dict("records")
        ):
            obj = model(dataset_id=dataset.id, **{k: native(row[k]) for k in fields})
            db.add(obj)
            db.flush()
            keys[row[source]] = getattr(obj, key_name)
    for date in sorted(set(cleaned["transaction_date"].dropna().dt.date)):
        key = int(date.strftime("%Y%m%d"))
        if db.get(DimDate, key) is None:
            db.add(
                DimDate(
                    date_key=key,
                    full_date=date,
                    day=date.day,
                    month=date.month,
                    month_name=calendar.month_name[date.month],
                    quarter=(date.month - 1) // 3 + 1,
                    year=date.year,
                    day_of_week=date.weekday(),
                    is_weekend=date.weekday() >= 5,
                )
            )
    db.flush()
    facts = []
    # Hourly analytics are available only when the source contains explicit non-midnight times.
    has_time = bool(
        cleaned["transaction_date"].dropna().dt.time.ne(datetime.min.time()).any()
    )
    for row in cleaned.to_dict("records"):
        timestamp = native(row["transaction_date"])
        facts.append(
            {
                "dataset_id": dataset.id,
                "transaction_id": str(row["transaction_id"]),
                "product_key": product_keys[row["product_id"]],
                "customer_key": customer_keys.get(row["customer_id"]),
                "store_key": store_keys.get(row["store_id"]),
                "date_key": int(timestamp.strftime("%Y%m%d")) if timestamp else None,
                "transaction_timestamp": timestamp if has_time else None,
                **{
                    k: native(row[k])
                    for k in ("quantity", "unit_price", "discount", "sales_amount")
                },
            }
        )
    for offset in range(0, len(facts), 5000):
        db.bulk_insert_mappings(FactSales, facts[offset : offset + 5000])
    from app.core.config import settings

    rejected.to_csv(
        settings.data_dir / "processed" / f"{dataset.id}-excluded.csv", index=False
    )
    stats["duration_seconds"] = round(time.perf_counter() - started, 3)
    stats["has_timestamps"] = has_time
    dataset.mapping = mapping
    dataset.available_fields = [c for c in FIELDS if cleaned[c].notna().any()]
    dataset.quality = stats
    dataset.status = "ready"
    job.statistics, job.status, job.progress, job.finished_at = (
        stats,
        "completed",
        100,
        now(),
    )
    db.commit()
    return stats
