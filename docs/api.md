# API guide

Base URL: `http://localhost:8000/api/v1`. Interactive request schemas, bounds and responses: `http://localhost:8000/docs`. OpenAPI is at `/openapi.json`.

This local single-user API does not provide public-user authentication. Host-published ports bind to localhost. Add identity and object-level authorization before exposing services to other users.

## Response conventions

Collections return `items`, `total`, `offset`, `limit`. Datasets, jobs and mining executions use UUID identifiers. Known errors use `{"error":{"code":"...","message":"..."}}`, with HTTP 404 for unknown objects, 409 for incompatible processing state and 422 for invalid settings. Request IDs are returned in `X-Request-ID`. Per-client local rate limit is 600 requests/minute; 429 responses include `Retry-After`. Request logs never include uploaded data or credentials.

## Routes

| Method | Path | Behavior |
|---|---|---|
| GET | `/health` | Database connectivity, pinned WEKA version and JAR presence |
| GET/POST | `/datasets`, `/datasets/upload` | Paginated search; multipart file/name upload |
| POST | `/datasets/generate` | Deterministic synthetic generation, configurable seed/count |
| POST | `/datasets/sample/supermarket` | Load official sample installed by build/download helper |
| GET/DELETE | `/datasets/{id}` | Metadata / cascade deletion, blocked while jobs are active |
| GET | `/datasets/{id}/preview`, `/profile`, `/download`, `/excluded` | Preview, quality, original file, ETL exclusion CSV |
| POST | `/etl/run` | Queue durable ETL with dataset_id, canonical-to-source mapping and day_first |
| GET | `/etl/jobs`, `/etl/jobs/{id}` | Poll execution progress/error/statistics |
| GET | `/warehouse/schema`, `/statistics`, `/tables/{name}` | Schema, dataset table counts, safe paginated previews |
| POST | `/warehouse/olap` | Bound dimensional aggregates/pivot; no free-form SQL |
| GET | `/analytics/overview` | All KPI/charts with date/store/category/segment filters |
| GET | `/analytics/products`, `/categories`, `/sales-trends`, `/basket-distribution`, `/cooccurrence` | Catalog, aggregates and measured product pair counts |
| POST | `/mining/run` | Queue Apriori, FP-Growth or both on a ready dataset |
| GET | `/mining/runs`, `/mining/runs/{id}` | Paginated experiment history and persisted run detail |
| GET | `/mining/runs/{id}/logs`, `/arff`, `/rules`, `/itemsets`, `/weka-output` | Academic evidence; `arff?preview=true` gives first 150 lines |
| GET | `/rules` | Filters, product search, sorting, pagination; latest completed run by default |
| GET | `/rules/network` | Product nodes, true directed rule edges, grouped multi-product rule nodes |
| GET | `/rules/{id}` | Interpretation, full metrics, observed/expected co-occurrence and formulas |
| POST/GET | `/comparison/run`, `/comparison`, `/comparison/{id}` | Durable paired benchmark, history and progress/results |
| POST | `/recommendations` | Dataset/run-scoped full-antecedent recommendation cart |
| GET | `/strategy/bundles`, `/cross-selling`, `/layout`, `/promotions`, `/inventory` | Retail hypotheses from actual rules |
| POST | `/strategy/revenue-simulation` | Labelled deterministic financial assumption calculator |
| GET | `/reports/export/csv`, `/excel`, `/pdf` | Provenance-rich attachments, optional `run_id` and `include_raw` |

## Example experiment

```json
{
  "dataset_id": "use-a-real-dataset-uuid",
  "algorithm": "both",
  "min_support": 0.05,
  "min_confidence": 0.70,
  "min_lift": 1.0,
  "max_rules": 100,
  "max_antecedent": 3,
  "max_consequent": 2,
  "delta": 0.05,
  "ranking_metric": "lift",
  "max_products": 100
}
```

The POST returns 202 and queued run records. Poll `/mining/runs/{id}` until `completed` or `failed`. Stored support/confidence remain proportions. Infinite conviction is represented by `conviction=null` and `conviction_infinite=true`; undefined conviction uses null with a false flag. Actual model options, Java runtime and metric validation status are included in `statistics`.

## OLAP example

```json
{
  "dataset_id": "use-a-real-dataset-uuid",
  "operation": "dice",
  "dimensions": ["category", "month"],
  "measure": "sales_amount",
  "aggregation": "sum",
  "filters": {"year": ["2025"], "category": ["Dairy", "Bakery"]},
  "limit": 100
}
```

Dimensions are explicitly selected group levels. Roll-up selects a parent level; drill-down adds a child level; slice/dice add bound dimension filters. Pivot requires two grouping dimensions and returns both grouped rows and a row/column matrix. Supported levels: year, quarter, month, day; category, subcategory, product; region, city, store; customer, segment. Measures are source sales amount, source quantity or distinct transactions. Distinct transaction count overrides numeric sum/avg. Missing source measure values remain null, except count operations which genuinely count non-null values.

Reports reject a run belonging to another dataset. Recommendation carts reject unknown products. Network grouped rule nodes preserve conjunctions and should never be flattened into independent pairwise rules. Financial simulation accepts fractional gross_margin/acceptance_rate/discount in [0,1]; it assumes accepted suggestions are incremental and excludes cannibalization, tax, campaign costs and returns.
