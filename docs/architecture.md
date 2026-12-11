# BasketIQ architecture

```mermaid
flowchart TD
    CSV[CSV / Excel / ARFF / synthetic transactions] --> Ingest[Validated ingestion & column mapping]
    Ingest --> Raw[Immutable source file + SHA-256 lineage]
    Raw --> ETL[Persistent ETL job]
    ETL --> Clean[Validation, deduplication, normalization]
    Clean --> Excluded[Separate return / cancellation / rejection report]
    Clean --> Warehouse[(PostgreSQL star schema)]
    Warehouse --> OLAP[Allowlisted SQL OLAP]
    Warehouse --> Basket[Distinct product sets per transaction]
    Basket --> ARFF[Algorithm-specific presence-only ARFF]
    ARFF --> Java[Bounded Java subprocess / WEKA 3.8.6]
    Java --> Apriori[weka.associations.Apriori]
    Java --> FP[weka.associations.FPGrowth]
    Apriori --> JSON[Structured AssociationRules API + model itemsets]
    FP --> JSON
    JSON --> Validate[Validate counts and metrics against original baskets]
    Validate --> Runs[(Mining runs, rules, itemsets, logs)]
    Runs --> API[FastAPI REST API]
    OLAP --> API
    API --> React[React / TanStack Query / Recharts / React Flow]
    Runs --> Recommend[Full-antecedent recommendation engine]
    Recommend --> React
    Runs --> Reports[CSV / Excel / PDF evidence]
```

## Process boundaries

The API handles HTTP validation and persists queued jobs. A separate worker claims durable ETL, mining and comparison records. PostgreSQL `FOR UPDATE SKIP LOCKED` protects claims, and a session-level advisory lock permits one warehouse-writing worker. Queued jobs survive restarts. Interrupted running jobs are marked failed, with an explicit rerun action available through the same experiment controls. No in-memory job queue or FastAPI background task is required.

ETL fact replacement and dimension loading happen in one database transaction. Rerunning ETL invalidates the dataset's mining and comparison results, then replaces its facts. A failed transformation rolls the transaction back. Other datasets remain independent. Facts are line items; mining baskets deduplicate product identifiers. Shared dates use integer YYYYMMDD keys. Unknown customer/store/date foreign keys remain null.

Each mining execution writes a persistent downloadable ARFF and uses a unique temporary directory for subprocess input/JSON results. Java is invoked through a fixed argument array, bounded heap and timeout. Temporary artifacts are cleaned even after failures. WEKA is the only rule/itemset discovery engine; Python computes validation metrics and applies documented filters.

## Module map

| Location | Responsibility |
|---|---|
| `backend/app/api` | Validated REST routes and dataset/run ownership checks |
| `backend/app/services/datasets.py` | Extraction, profiling, aliases, deterministic generation |
| `backend/app/etl` | Cleaning, exclusions, dimensions and atomic fact loading |
| `backend/app/warehouse` | Fact queries, descriptive analytics, bound OLAP |
| `backend/app/mining` | Basket transformation, ARFF, real Java execution, validation |
| `backend/app/recommendations` | Full-antecedent matching, deduplication, ranked fallback |
| `backend/app/reports` | Provenance-rich downloadable evidence |
| `weka-engine/src` | Thin adapter over WEKA's actual Java models |
| `frontend/src/pages` | Twelve backend-connected application views |

## Local deployment

Compose starts PostgreSQL, a one-shot migration service, API, dedicated worker and an unprivileged Nginx frontend. All host-published ports bind to 127.0.0.1. The worker seeds the clearly marked 10,000-transaction demonstration on the first empty database. PostgreSQL and datasets use named volumes. Backend containers use a read-only root filesystem, writable data volume, non-root user and dropped capabilities. Authentication is deliberately required before any public or multi-user deployment.

## Performance scope

Facts are indexed by dataset/transaction and dimension keys; rules by dataset/run/lift. SQL aggregates power OLAP. Descriptive dashboard analytics use a filtered Pandas frame. This is a practical academic-scale implementation, not an out-of-core enterprise warehouse. Uploads are limited to 50 MB; Excel expanded contents to 500 MB; extracted datasets to two million line items. Heavy ETL/mining/comparison jobs are persisted and polled. Transfer progress and profiling state are shown during uploads; initial profiling itself runs in the upload request.
