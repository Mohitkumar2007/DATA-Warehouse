# Verification record

Verification date: 11–12 December 2026 local time (Asia/Calcutta). Tests crossed local midnight; benchmark timestamps in evidence retain their actual offsets.

## Executed

| Check | Observed result |
|---|---|
| Maven Java wrapper | Built executable shaded WEKA 3.8.6 JAR; both actual algorithms executed |
| PostgreSQL | 17.6, localhost; initial Alembic migration applied; frozen migration tested upgrade → downgrade → upgrade → downgrade on disposable database |
| Backend test suite | 30 passed with real PostgreSQL and `REQUIRE_WEKA=1`; 87% statement coverage |
| Frontend | Strict TypeScript build including unused-symbol checks; Vite production build passed |
| Frontend unit tests | 3 passed |
| Browser E2E | 3 passed: twelve pages, actual full workflow, OLAP, table switching, rule drawer, graph PNG/SVG, dark/mobile layout |
| Python lint/format | Ruff checks passed |
| Dependency audits | `pip-audit`: no known vulnerabilities in the installed environment; `npm audit`: zero reported vulnerabilities |
| Synthetic ETL | 10,000 baskets; 100 products; 10 categories; 1,000 customers; 5 stores; 12 months |
| Official WEKA supermarket | 4,627 baskets; 122 observed products; total class excluded; both algorithms completed with 50 final rules each under the recorded settings |
| Full UCI workbook | 541,909 input rows; 526,050 cleaned purchase lines; 20,726 baskets; both algorithms completed with 100 final rules each under recorded settings |
| Benchmark | Four requested sizes × two algorithms × three repetitions; same input fingerprints; median native and process timings retained |
| Exports | Actual CSV, Excel and PDF signatures/content verified; Excel worksheets parsed; raw WEKA output and ARFF downloads verified |

The Python test stack emits one upstream deprecation warning recommending future `httpx2` migration in Starlette's test client. Runtime API and tests pass; the current pinned httpx client remains supported through that compatibility path.

## Reproduction

```powershell
# Build Java first. Native commands shown for the verified Windows workspace.
$env:REQUIRE_WEKA='1'
$env:TEST_DATABASE_URL='postgresql+psycopg://YOUR_TEST_ROLE:YOUR_TEST_PASSWORD@127.0.0.1:5432/basketiq_test'
Set-Location backend
python -m pytest -q --cov=app --cov-report=term-missing

Set-Location ../frontend
npm run build
npm test
npm run test:e2e
```

Use a separate disposable test database. The test fixture drops/recreates its schema. API/worker/frontend and seeded completed mining runs must be running for browser tests. The browser test seeds local storage to the synthetic dataset, creates an explicitly named academic fixture, verifies it becomes the active dataset and removes it after completion.

Run `python scripts/capture_evidence.py` to refresh public/demo mining evidence from the running application. Run `scripts/benchmark.py --dataset-id <actual UUID>` to create new repeated benchmark measurements. Runtime differences are expected across hardware, JVM warmup and host activity.

## Not executed in this environment

Docker was not installed, so `docker compose up --build` could not be verified against a local Docker daemon. Compose YAML and CI configuration were parsed, and the individual PostgreSQL, API, worker, WEKA and frontend components ran natively. GitHub Actions contains real PostgreSQL/WEKA/backend/frontend/E2E checks and a container build/start smoke job; it has not been pushed or executed by a remote runner here. Public deployment/authentication and reliably measured JVM memory are not claimed.

The current app is intended for localhost single-user use. Data-heavy analytics use in-memory frames; initial file profiling/generation is synchronous. PDF narrative sections limit displayed rules/itemsets while Excel/CSV carry complete exports. These practical limits are documented rather than represented as completed enterprise-scale features.
