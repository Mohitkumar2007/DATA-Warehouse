# BasketIQ implementation plan

Build a local-first academic analytics application backed by a PostgreSQL star schema and genuine WEKA 3.8.6 Java association mining. Never substitute generated rules or invented business metadata.

## Progress

- [x] Inspect existing workspace (empty); check available runtimes.
- [x] Phase 1: repository, React/Vite, FastAPI, PostgreSQL and Compose configuration.
- [x] Phase 2: ingestion, mapping, deterministic synthetic data, idempotent ETL, star schema.
- [x] Phase 3: pinned Java WEKA engine, structured JSON, presence-only ARFF.
- [x] Phase 4: association metrics validated against original baskets.
- [x] Phase 5: REST API, persistent database jobs and dedicated worker.
- [x] Phase 6: twelve functional dashboard pages and interactive charts/networks.
- [x] Phase 7: rule recommendations, retail strategies and simulation.
- [x] Phase 8: repeated paired benchmarks and CSV/Excel/PDF reports.
- [x] Phase 9: migrations, real WEKA runs, backend/frontend/E2E checks and documentation.
- [ ] Docker daemon execution and remote CI run (unavailable in the local environment; explicitly documented).

## Decisions and verification notes

- Workspace was empty. Python 3.13 and Node are installed. Java, Maven and Docker were not found on PATH; use workspace-local tools for verification if available, and document Docker verification limits.
- PostgreSQL is the production warehouse. SQLite may be used only for isolated unit tests.
- Jobs are persisted in the database and consumed by a separate worker; APIs do not depend on process-local background tasks.
- Native WEKA confidence and support settings are distinct from post-processing lift, rule-side length and ranking filters.
- Both algorithms use identical baskets. Missing real-world metadata remains null.
- Experimental results will be recorded only after actual executions.

## Completed verification

- PostgreSQL 17.6 running locally; frozen Alembic migration applied and reversible migration cycle tested separately.
- Both real WEKA algorithms validated on the manual 100-basket fixture, seeded 10,000 baskets, official supermarket ARFF and full UCI Online Retail workbook.
- Full UCI extraction: 541,909 source rows → 526,050 cleaned lines / 20,726 baskets; missing store/category metadata remains unavailable.
- Benchmark: 1,000 / 2,500 / 5,000 / 10,000 transaction subsets, two algorithms, three repetitions each; actual evidence in docs/benchmark-results.json.
- Backend: 30 PostgreSQL-backed tests passed; 87% statement coverage. Frontend: production build and three unit tests passed. Browser: three E2E tests passed including graph exports, responsive/dark layout and complete upload-through-report workflow.
- Dependency audits reported no known installed Python or frontend vulnerabilities after patch upgrades.
- Browser regression tests caught and fixed a multi-dataset upload selection race and now assert the uploaded fixture is actually active before ETL.
- API resource path is part of TanStack Query keys, preventing stale table/experiment results when selecting a different resource.

See docs/verification.md and README.md for reproduction commands, measured findings and explicit deployment/scale limits. No public deployment, remote messaging or secret/private-dataset commit was performed.
