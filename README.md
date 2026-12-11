# BasketIQ

**Intelligent Market Basket Analysis and Product Recommendation System for Retail Stores Using WEKA**

A complete local-first DMDW mini project: a PostgreSQL retail star schema, traceable ETL, genuine Java WEKA association mining, and a responsive React analytics workspace. The application discovers product combinations, explains support/confidence/lift, compares Apriori with FP-Growth and turns observed associations into testable retail strategies.

## Start with Docker

Install Docker Engine/Desktop with Compose v2, then run from this directory:

```bash
docker compose up --build
```

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend | http://localhost:8000 |
| Interactive API documentation | http://localhost:8000/docs |
| OpenAPI JSON | http://localhost:8000/openapi.json |

The first startup builds the pinned Java engine, runs Alembic migrations and creates an explicitly **synthetic** 10,000-transaction demonstration. The separate worker then mines Apriori and FP-Growth. Allow the first ETL/mining jobs to finish; progress is available on their respective pages. Later starts reuse PostgreSQL and dataset volumes. No host Python, Java, Maven or Node installation is required for Compose.

Default credentials in Compose are for localhost-only development. To set your own, copy `.env.example` to `.env` and change `POSTGRES_PASSWORD` before the first database initialization. If a password contains URI-reserved characters, encode it when constructing a native `DATABASE_URL`. Existing database volumes retain their original password. All published ports bind to **127.0.0.1**; add authentication, per-user authorization and TLS before public/multi-user deployment.

## What works

- Twelve API-connected pages: Overview, Dataset Management, ETL Pipeline, Data Warehouse, Market Basket Analysis, Association Rules, Product Network, Algorithm Comparison, Product Recommendations, Retail Strategy, Reports and Settings.
- CSV, Excel (`xlsx`, `xls`), basket ARFF and transaction-line ARFF ingestion; automatic aliases for UCI Online Retail; preview and editable column mapping.
- Deterministic synthetic transactions: 100 products, 10 categories, 1,000 customers, 5 stores and 12 months, with six designed purchase relationships and a configurable seed.
- Validation, duplicates, cancellation/return separation, quality statistics, exclusion downloads and atomic, repeatable warehouse loading.
- PostgreSQL product/customer/store/date dimensions and one-row-per-line sales facts, foreign keys, indexes, dataset isolation and a frozen Alembic migration.
- Actual `weka.associations.Apriori` / `weka.associations.FPGrowth`, pinned to WEKA **3.8.6**, called from Java through a safe subprocess. JSON rule/itemset extraction, heap/time limits, native options, logs, raw output, ARFF download and validation against original baskets.
- Real transaction/sales/category/basket/store/weekend/hourly analytics, dataset/date/store/category/segment filters, and explicit unavailable values for missing business metadata.
- SQL OLAP roll-up, drill-down, slice, dice and pivot with allowlisted dimensions/measures and bound parameters; interactive schema and physical table previews.
- Searchable/sortable/paginated rules, mathematical detail drawers, metric distributions, interactive directed product graph, multi-item rule nodes, co-occurrence heatmap, single-product Sankey and PNG/SVG export.
- Paired benchmarks at 1,000 / 2,500 / 5,000 / 10,000 baskets, identical subsets, repeated executions, median timings and common/unique rule counts.
- Virtual shopping cart with complete-antecedent matching, documented ranking, deduplication and labelled popularity fallback.
- Bundling, cross-selling, layout, promotions, inventory hypotheses and a clearly labelled assumption-based revenue/gross-profit simulator.
- PDF reports with charts and optional raw WEKA output, multi-sheet Excel workbooks and CSV rules with provenance. Formula injection is escaped in spreadsheet exports.
- Light/dark themes, collapsible sidebar, responsive layouts, accessible dialogs/controls, loading/empty/error states and toast feedback.

## Architecture

```mermaid
flowchart LR
    A[Retail files] --> B[Extract & map]
    B --> C[Clean & normalize]
    C --> D[(PostgreSQL star schema)]
    D --> E[Transaction baskets]
    E --> F[Presence-only ARFF]
    F --> G[Java WEKA 3.8.6]
    G --> H[Apriori / FP-Growth]
    H --> I[Basket-validated rules]
    I --> J[FastAPI]
    D --> J
    J --> K[React analytics]
    I --> L[Recommendations & reports]
```

See [architecture](docs/architecture.md), [algorithms and metric semantics](docs/algorithms.md), [API guide](docs/api.md), [WEKA setup](docs/weka_setup.md), [academic report](docs/academic_report.md) and [implementation checklist](project.md).

## Technology

React + TypeScript + Vite; Tailwind CSS; shadcn-style Radix UI components; Lucide; Recharts; React Flow; TanStack Query; React Router; Axios. FastAPI; SQLAlchemy; Pydantic; Pandas; NumPy; Alembic; PostgreSQL 17; Python 3.13 (3.11+ compatible dependencies); WEKA 3.8.6; JDK 17/21; Maven; Docker Compose; Pytest; Vitest; Playwright; GitHub Actions. Frontend versions are pinned in `package.json` and `package-lock.json`; Python direct dependencies in `backend/requirements.txt`; Java dependencies in `weka-engine/pom.xml`.

## Native development

Prerequisites: Python 3.11–3.13, Node 24+, PostgreSQL 17, JDK 17+ and Maven 3.9.11.

```bash
python -m venv .venv
# Linux/macOS:
source .venv/bin/activate
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1

pip install -r backend/requirements.txt
cd frontend
npm ci
cd ..
mvn -B -f weka-engine/pom.xml package
```

Create a PostgreSQL database and role (use your own password):

```sql
CREATE ROLE basketiq LOGIN PASSWORD 'your-local-password';
CREATE DATABASE basketiq OWNER basketiq;
```

Copy `.env.example` to `.env`. Set `DATABASE_URL`, absolute `DATA_DIR`, `WEKA_JAR` and, if needed, `JAVA_BIN`. Then, in separate terminals with the virtual environment active:

```bash
# Terminal 1, from backend:
alembic upgrade head
uvicorn app.main:app --host 127.0.0.1 --port 8000

# Terminal 2, from backend:
python ../scripts/seed_database.py
python -m app.worker

# Terminal 3, from frontend:
npm run dev
```

The app requires the dedicated worker for queued ETL/mining/comparison jobs. `AUTO_SEED=true` provides the same first-run seeding as Compose; `seed_database.py` is idempotent and will not duplicate an existing synthetic dataset.

On Windows, optional `python scripts/bootstrap_tools.py` installs portable verification tools **inside ignored `.tools` only**. `python scripts/configure_local.py` writes an ignored local configuration if no `.env` exists. Initialize/start portable PostgreSQL using its `initdb` / `postgres` binaries; the managed sandbox used for this build required starting `postgres` directly because `pg_ctl` could not create a restricted token. This helper is optional; standard installed PostgreSQL or Docker is preferred for normal use.

## Dataset workflow

1. Upload a file or generate synthetic data in **Dataset Management**.
2. Inspect the preview/profile. In **ETL Pipeline**, review column mappings and date interpretation, then run ETL.
3. Inspect row counts, returns/cancellations and warehouse tables. Source fields absent from real data remain null.
4. In **Market Basket Analysis**, run one or both algorithms. Defaults are support 5%, confidence 70%, post-filter lift 1.0 and 100 final rules.
5. Explore rules/networks, build a recommendation cart, run a paired benchmark and export a report.

Canonical line-item fields:

```csv
transaction_id,transaction_date,customer_id,store_id,product_id,product_name,category,quantity,unit_price
T001,2026-01-01,C001,S001,P001,Milk,Dairy,2,45
T001,2026-01-01,C001,S001,P002,Bread,Bakery,1,40
```

Only transaction ID and product ID or product name are required. Discount, if supplied, is a fraction between 0 and 1; sales amount is `quantity × unit_price × (1-discount)`. Missing discount means no discount is supplied for the amount calculation; missing quantity or price means unavailable revenue. Exact duplicate canonical line records are removed. Product names are whitespace-normalized and stable within a product ID. Negative quantity returns and cancellation IDs matching `C` followed by digits are excluded from purchase mining and exported separately. Detection flag counts can overlap (for example a duplicate cancellation).

Fetch the official samples locally:

```bash
python scripts/fetch_samples.py          # WEKA supermarket
python scripts/fetch_samples.py --uci    # also UCI Online Retail workbook
```

The Docker image includes the supermarket sample. For optional UCI download inside Compose:

```bash
docker compose exec backend python scripts/fetch_samples.py --uci --data-dir /data
```

Upload UCI's original `Online Retail.xlsx` through the UI; InvoiceNo, StockCode, Description, InvoiceDate, Quantity, UnitPrice, CustomerID and Country are detected. Country maps to known customer location, not a fabricated store. The [UCI dataset](https://archive.ics.uci.edu/dataset/352/online+retail) is credited to Daqing Chen (2015), DOI [10.24432/C5BW33](https://doi.org/10.24432/C5BW33), CC BY 4.0. [WEKA supermarket source](https://github.com/Waikato/weka-3.8/blob/master/wekadocs/data/supermarket.arff) includes a non-product `total {low,high}` class which is explicitly excluded. Its missing business fields are not inferred from that class.

## Tests and measured findings

```bash
cd backend
pytest -q
# Set REQUIRE_WEKA=1 to fail instead of skip if the JAR is missing.
# Set TEST_DATABASE_URL to a separate disposable PostgreSQL database.

cd ../frontend
npm run build
npm test
npm run test:e2e   # requires running API, worker, frontend and a seeded dataset
```

**Never point `TEST_DATABASE_URL` at your application database.** Test setup recreates its schema. Without it, tests use isolated SQLite exclusively for unit/integration test execution; production always uses PostgreSQL. Windows E2E uses installed Chrome by default; use `npx playwright install chrome` if necessary. The browser tests cover all twelve pages, actual upload → ETL → WEKA → overview → cart → PDF workflow, rule drawer, OLAP, network, responsive layout and theme.

Executed during development: real PostgreSQL 17 migrations and ETL; both WEKA algorithms on a manually verified fixture, synthetic data, supermarket and the full UCI dataset; backend tests; frontend build/unit tests; browser E2E; dependency audits. Detailed evidence is in [verification](docs/verification.md). The synthetic benchmark repeats each setting three times; exact per-run timings, subset fingerprints and parameters are in [benchmark-results.json](docs/benchmark-results.json). These results are synthetic demonstrations and machine-specific, not universal speed claims.

## Reports and screenshots

Use **Reports** to select a completed mining run and export PDF, Excel or CSV. Reports include dataset provenance, synthesis label/seed, preprocessing, run ID, WEKA version, parameters and execution date. PDF adds itemsets, mathematical analysis, charts, actual comparisons and recommendations. Raw WEKA output is optional. ARFF and original model text can also be downloaded from each mining experiment.

To capture screenshots, open Overview or Product Network, wait for real data, select light/dark mode and use the browser screenshot facility. Development screenshots and generated report files belong in ignored `artifacts/`; no private uploads should be committed.

## Troubleshooting

| Symptom | Action |
|---|---|
| Jobs stay queued | Start `python -m app.worker` or inspect `docker compose logs worker` |
| WEKA JAR missing | Build `mvn package` in `weka-engine` or rebuild the backend image |
| Java timeout / heap error | Raise support, reduce product cap, or configure memory/timeout appropriately |
| No rules | Lower confidence/support or lift filters; inspect actual baskets and raw output |
| Revenue/customer/store unavailable | Supply actual source fields; the app does not fabricate them |
| Unsupported ARFF attribute | Remove unrelated metadata/class columns; official supermarket `total` is handled explicitly |
| Database auth failure after changing `.env` | Existing PostgreSQL volume retains old credentials; update the role password deliberately |
| Port in use | Stop the conflicting local service or change the localhost port mapping and Vite proxy |
| A job failed after worker restart | Inspect the stored error and rerun it; interrupted runs are not silently duplicated |
| Browser tests have no network rules | Seed and complete both initial mining runs first |

## Limits and deployment verification

Docker/Compose configuration is supplied, including image build and smoke-test CI, but Docker was unavailable in the implementation environment, so a local Compose build/start could not be executed. GitHub Actions has been configured, not run from this workspace. Public hosting and multi-user authentication are outside this localhost deliverable. JVM memory is not measured and is never presented as a benchmark result. Initial upload profiling/generation occur in the HTTP request; durable jobs handle the heavy ETL/mining/benchmark stages. Dashboard descriptive analytics use in-memory Pandas and should be moved to aggregate/materialized SQL views for much larger deployments. PDF narrative tables show the leading 100 rules / 30 itemsets; Excel/CSV provide full rule exports and Excel includes all itemsets.

The project demonstrates DMDW concepts end to end: dimensional modelling, ETL/data quality, OLAP operations, frequent itemsets, association rule metrics, reproducible experiments, interpretable recommendations and responsible business interpretation. WEKA is GPL-3.0 software; see [third-party notices](THIRD_PARTY_NOTICES.md).
