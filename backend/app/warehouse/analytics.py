import json
import pandas as pd
from sqlalchemy import select, func, String
from app.models import (
    FactSales,
    DimProduct,
    DimCustomer,
    DimStore,
    DimDate,
    AssociationRule,
)


def fact_query(dataset_id):
    return (
        select(
            FactSales.transaction_id,
            FactSales.quantity,
            FactSales.unit_price,
            FactSales.sales_amount,
            FactSales.transaction_timestamp,
            DimProduct.product_id,
            DimProduct.product_name,
            DimProduct.category,
            DimCustomer.customer_id,
            DimCustomer.age_group,
            DimStore.store_id,
            DimStore.store_name,
            DimStore.city,
            DimStore.region,
            DimDate.full_date,
            DimDate.year,
            DimDate.quarter,
            DimDate.month,
            DimDate.day_of_week,
            DimDate.is_weekend,
        )
        .select_from(FactSales)
        .join(DimProduct, FactSales.product_key == DimProduct.product_key)
        .outerjoin(DimCustomer, FactSales.customer_key == DimCustomer.customer_key)
        .outerjoin(DimStore, FactSales.store_key == DimStore.store_key)
        .outerjoin(DimDate, FactSales.date_key == DimDate.date_key)
        .where(FactSales.dataset_id == dataset_id)
    )


def frame_for(
    db,
    dataset_id,
    date_from=None,
    date_to=None,
    store=None,
    category=None,
    segment=None,
):
    query = fact_query(dataset_id)
    for column, value, op in [
        (DimDate.full_date, date_from, "ge"),
        (DimDate.full_date, date_to, "le"),
        (DimStore.store_id, store, "eq"),
        (DimProduct.category, category, "eq"),
        (DimCustomer.age_group, segment, "eq"),
    ]:
        if value:
            query = query.where(
                {"ge": column.__ge__, "le": column.__le__, "eq": column.__eq__}[op](
                    value
                )
            )
    frame = pd.DataFrame(
        db.execute(query).mappings().all(), columns=list(query.selected_columns.keys())
    )
    for field in ("quantity", "unit_price", "sales_amount"):
        frame[field] = pd.to_numeric(frame[field], errors="coerce")
    return frame


def records(frame):
    return json.loads(frame.to_json(orient="records", date_format="iso"))


def aggregate(frame, group, measure="sales_amount", name="value", unique=False):
    if (
        frame.empty
        or frame[group].notna().sum() == 0
        or frame[measure].notna().sum() == 0
    ):
        return []
    groups = frame.groupby(group, dropna=True)[measure]
    values = groups.nunique() if unique else groups.sum(min_count=1)
    return records(values.reset_index(name=name))


def overview(db, dataset_id, **filters):
    frame = frame_for(db, dataset_id, **filters)
    transactions = int(frame.transaction_id.nunique())
    baskets = frame.groupby("transaction_id").product_id.nunique()
    priced = frame.sales_amount.dropna()
    revenue = float(priced.sum()) if len(priced) else None
    priced_orders = frame.loc[frame.sales_amount.notna(), "transaction_id"].nunique()
    total_rules = db.scalar(
        select(func.count())
        .select_from(AssociationRule)
        .where(AssociationRule.dataset_id == dataset_id)
    )
    monthly = []
    daily = []
    if frame.full_date.notna().any():
        frame["period"] = pd.to_datetime(frame.full_date).dt.strftime("%b %Y")
        frame["month_order"] = pd.to_datetime(frame.full_date).dt.strftime("%Y-%m")
        for key, group in frame.dropna(subset=["month_order"]).groupby(
            "month_order", sort=True
        ):
            monthly.append(
                {
                    "period": group.period.iloc[0],
                    "value": float(group.sales_amount.sum())
                    if group.sales_amount.notna().any()
                    else None,
                    "transactions": int(group.transaction_id.nunique()),
                }
            )
        daily = aggregate(frame, "full_date", "transaction_id", "transactions", True)
    top = (
        frame.groupby(["product_id", "product_name"], dropna=False)
        .agg(
            frequency=("transaction_id", "nunique"),
            revenue=("sales_amount", lambda s: s.sum(min_count=1)),
        )
        .reset_index()
        .sort_values("frequency", ascending=False)
        .head(10)
    )
    distribution = records(
        baskets.value_counts()
        .sort_index()
        .rename_axis("size")
        .reset_index(name="transactions")
    )
    weekday = aggregate(frame, "is_weekend", "transaction_id", "transactions", True)
    hourly = []
    if frame.transaction_timestamp.notna().any():
        frame["hour"] = pd.to_datetime(frame.transaction_timestamp).dt.hour
        hourly = records(
            frame.groupby(["day_of_week", "hour"])
            .transaction_id.nunique()
            .reset_index(name="transactions")
        )
    return {
        "kpis": {
            "transactions": transactions,
            "products": int(frame.product_id.nunique()),
            "revenue": revenue,
            "avg_basket_size": float(baskets.mean()) if len(baskets) else 0,
            "customers": int(frame.customer_id.nunique())
            if frame.customer_id.notna().any()
            else None,
            "stores": int(frame.store_id.nunique())
            if frame.store_id.notna().any()
            else None,
            "average_order_value": revenue / priced_orders
            if revenue is not None and priced_orders
            else None,
            "rules": total_rules,
        },
        "monthly_sales": monthly,
        "daily_transactions": daily,
        "top_products": records(top),
        "top_revenue": records(
            frame.groupby("product_name")
            .sales_amount.sum(min_count=1)
            .dropna()
            .nlargest(10)
            .reset_index(name="revenue")
        ),
        "categories": aggregate(frame, "category"),
        "basket_distribution": distribution,
        "stores": aggregate(frame, "store_id", "transaction_id", "transactions", True),
        "weekday_weekend": weekday,
        "hourly": hourly,
        "pricing_coverage": len(priced) / len(frame) if len(frame) else None,
        "filters": {
            "stores": records(
                frame[["store_id", "store_name"]]
                .dropna(subset=["store_id"])
                .drop_duplicates()
            ),
            "categories": sorted(frame.category.dropna().unique().tolist()),
            "segments": sorted(frame.age_group.dropna().unique().tolist()),
        },
    }


DIMENSIONS = {
    "year": DimDate.year,
    "quarter": DimDate.quarter,
    "month": DimDate.month,
    "day": DimDate.full_date,
    "category": DimProduct.category,
    "subcategory": DimProduct.subcategory,
    "product": DimProduct.product_name,
    "region": DimStore.region,
    "city": DimStore.city,
    "store": DimStore.store_id,
    "customer": DimCustomer.customer_id,
    "segment": DimCustomer.age_group,
}


def olap(db, request):
    if any(name not in DIMENSIONS for name in request.dimensions) or any(
        name not in DIMENSIONS for name in request.filters
    ):
        raise ValueError("Unknown OLAP dimension")
    dimensions = [DIMENSIONS[name].label(name) for name in request.dimensions]
    measure = {
        "sales_amount": FactSales.sales_amount,
        "quantity": FactSales.quantity,
        "transactions": FactSales.transaction_id,
    }[request.measure]
    value = (
        func.count(func.distinct(measure))
        if request.measure == "transactions"
        else {"sum": func.sum, "avg": func.avg, "count": func.count}[
            request.aggregation
        ](measure)
    )
    query = (
        select(*dimensions, value.label("value"))
        .select_from(FactSales)
        .join(DimProduct, FactSales.product_key == DimProduct.product_key)
        .outerjoin(DimDate, FactSales.date_key == DimDate.date_key)
        .outerjoin(DimStore, FactSales.store_key == DimStore.store_key)
        .outerjoin(DimCustomer, FactSales.customer_key == DimCustomer.customer_key)
        .where(FactSales.dataset_id == request.dataset_id)
    )
    for name, values in request.filters.items():
        # SQLAlchemy binds every value; field expressions come only from DIMENSIONS.
        query = query.where(DIMENSIONS[name].cast(String).in_(values))
    query = query.group_by(*dimensions).order_by(*dimensions).limit(request.limit)
    rows = [dict(row) for row in db.execute(query).mappings()]
    result = {
        "operation": request.operation,
        "dimensions": request.dimensions,
        "measure": request.measure,
        "aggregation": "distinct count"
        if request.measure == "transactions"
        else request.aggregation,
        "rows": rows,
        "sql_template": str(query.compile(compile_kwargs={"literal_binds": False})),
    }
    if request.operation == "pivot":
        if len(dimensions) != 2:
            raise ValueError("Pivot requires exactly two dimensions")
        matrix = {}
        for row in rows:
            matrix.setdefault(str(row[request.dimensions[0]]), {})[
                str(row[request.dimensions[1]])
            ] = row["value"]
        result["pivot"] = matrix
    return result
