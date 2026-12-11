# BasketIQ — Academic Mini-Project Report

**Title:** Intelligent Market Basket Analysis and Product Recommendation System for Retail Stores Using WEKA<br>
**Subject:** Data Mining and Data Warehousing (DMDW)<br>
**Implementation:** React/TypeScript, FastAPI, PostgreSQL and genuine WEKA 3.8.6<br>
**Experimental status:** Measured local executions; synthetic and public-source results are distinguished.

## Abstract

Retail transaction records contain useful information about products purchased together. BasketIQ integrates a dimensional data warehouse with association rule mining to make such patterns reproducible, interpretable and useful for retail experimentation. The system ingests CSV, Excel and ARFF data, validates and transforms transaction lines, loads a PostgreSQL star schema, creates presence-only baskets and executes Java WEKA Apriori and FP-Growth. Structured rules are checked against the original baskets before storage. A twelve-page analytics application supports descriptive analysis, OLAP, experiment configuration, rule interpretation, product networks, algorithm benchmarking, cart recommendations and report generation. A seeded synthetic dataset and two public datasets were processed. A manually verified 100-basket fixture confirms mathematical correctness. Business strategies are presented as observational hypotheses, with financial estimates explicitly labelled as simulations.

## 1. Introduction

Modern retail systems record line-item purchases but do not automatically explain relationships between products. A warehouse makes transactions consistent across product, customer, store and time dimensions. Association mining then identifies combinations whose observed co-occurrence can guide cross-selling, merchandising and inventory experiments. BasketIQ demonstrates both parts of this DMDW workflow in an executable academic application.

The project deliberately uses actual WEKA algorithms. A Python-only implementation renamed as WEKA would not establish interoperability with the required mining platform or provide genuine WEKA verification artifacts. BasketIQ builds a pinned Java dependency, runs its native models and retains the original output.

## 2. Problem statement

Given heterogeneous retail transaction data, construct a reproducible system that identifies frequent product sets and association rules, validates their metrics, compares two unsupervised algorithms on equivalent input and explains practical implications without fabricating missing business information or claiming causal revenue improvements.

## 3. Objectives

1. Ingest and profile common retail file formats with editable column mappings.
2. Clean transaction lines, separate returns/cancellations and maintain source lineage.
3. Implement an isolated PostgreSQL star schema and safe SQL OLAP.
4. Generate correct algorithm-specific ARFF product-presence matrices.
5. Execute WEKA Apriori and FP-Growth and validate their rule supports.
6. Compare measured runtime, itemsets and rules on identical transaction subsets.
7. Generate full-antecedent, explainable cart recommendations.
8. Provide an interactive dashboard and provenance-rich academic reports.

## 4. Literature overview

Agrawal and Srikant describe Apriori's use of the downward-closure property: a frequent itemset can have only frequent subsets. This permits candidate pruning during level-wise search. Han, Pei and Yin introduce frequent-pattern growth, which compresses transactions into a prefix tree and mines conditional patterns without the same breadth-first candidate generation. WEKA provides implementations of both approaches and a common association-rule API. The UCI Online Retail dataset provides a public transaction source for testing ingestion and missing-field behavior. These works motivate algorithm selection and data interpretation; BasketIQ's performance claims come only from its own measured executions, not transferred figures from literature.

## 5. Existing system

A basic retail spreadsheet can show totals and product rankings, while a standalone mining tool can produce associations from a prepared matrix. These separate workflows require manual cleaning, lose lineage and often fail to connect rule metrics to business interpretation. They can also confuse product absence rules with positive purchase associations or infer unavailable revenue/customer data. BasketIQ integrates preparation, warehousing, mining, interpretation and verification artifacts in one application.

## 6. Proposed system

The proposed system uses five processes: PostgreSQL, a one-shot migration service, FastAPI, a dedicated persistent-job worker and a React frontend served by unprivileged Nginx in Docker. Local native development uses the same API/worker/database boundaries. Each dataset owns its operational records, facts and non-date dimensions. A durable worker executes ETL, mining and benchmarking. Every successful rule is derived from WEKA and validated against source baskets. The dashboard consumes actual backend endpoints.

## 7. Hardware and software requirements

Suggested development hardware is a modern 64-bit multicore computer with 8 GB RAM and sufficient free space for Docker images, PostgreSQL, Java dependencies and uploaded datasets. This is a planning recommendation, not a measured minimum. The worker container is bounded; larger uploads may require an increased container allowance. Java's default heap cap is 1 GB.

The verification environment was Windows x64, Python 3.13.15, Node 26.13.0, PostgreSQL 17.6, Azul OpenJDK 21.0.6 and Maven 3.9.11. Exact environment identity is recorded in `mining-verification.json`. Docker was not installed in that environment, so container startup remains unverified locally. The repository's Docker configuration uses Python 3.13, Node 24 and a Java 17 runtime after a Java 21 build. Application dependency versions are pinned in their manifests.

## 8. System architecture

```text
Raw CSV / Excel / ARFF / seeded synthetic records
    → extraction and profiling
    → canonical column mapping
    → cleaning and exclusion reports
    → PostgreSQL dimensional warehouse
    → transaction-level unique product baskets
    → Apriori unary / FP-Growth binary sparse ARFF
    → real Java WEKA models
    → structured rules and native itemsets
    → original-basket metric validation
    → persisted run results
    → FastAPI analytics / recommendations / reports
    → responsive React dashboard
```

The source file SHA-256, synthesis seed when applicable, mappings, ETL statistics, algorithm parameters, native options, version and execution date establish lineage. See `architecture.md` for the full process diagram.

## 9. Star schema

The fact grain is one transaction line item. `fact_sales` contains dataset ID, transaction ID, product/customer/store/date foreign keys, quantity, source price, discount and computed sales amount. Product, customer and store dimensions are unique within a dataset. Date rows use natural YYYYMMDD keys and can be shared safely. Missing dimensions are represented by null foreign keys rather than invented customers, stores or dates.

```mermaid
erDiagram
    datasets ||--o{ fact_sales : isolates
    dim_product ||--o{ fact_sales : product_key
    dim_customer o|--o{ fact_sales : customer_key
    dim_store o|--o{ fact_sales : store_key
    dim_date o|--o{ fact_sales : date_key
    datasets ||--o{ etl_jobs : prepares
    datasets ||--o{ mining_runs : analyzes
    mining_runs ||--o{ association_rules : discovers
    mining_runs ||--o{ frequent_itemsets : exposes
    datasets ||--o{ algorithm_comparisons : benchmarks
    datasets ||--o{ recommendation_history : records
```

Operational tables track datasets, ETL jobs, mining runs, rules, itemsets, algorithm comparisons, recommendation history and system events. Foreign keys, compound uniqueness constraints and query indexes are installed by a frozen Alembic migration. `database/schema.sql` is a reviewable generated DDL snapshot. `database/olap_queries.sql` documents roll-up, drill-down, slice, dice and pivot patterns.

## 10. ETL methodology

Extraction validates supported extensions, size limits, Excel expanded content and ARFF schema. CSV/Excel source fields can be mapped explicitly. UCI column aliases detect invoice, product, quantity, price, timestamp, customer and location fields. Presence ARFF is expanded into product line records, retaining the original basket identifiers and empty baskets.

Transformation normalizes whitespace and categorical display values, stabilizes names within each product ID, parses dates, validates numeric values and removes duplicate canonical lines. Missing metadata remains null. Negative quantity returns and cancellation identifiers beginning with C followed by digits are excluded from positive purchase mining. Excluded records retain a reason and can be downloaded. Detection flag counts can overlap; they should not be summed as mutually exclusive source partitions.

For known quantity and price, sales amount is `quantity × unit_price × (1-discount)`, with absent discount treated as no supplied discount for this calculation. Absent quantity or price leaves revenue unavailable. Loading populates dimensions and facts in an atomic transaction. Rerunning replaces the selected dataset's warehouse records and invalidates its earlier mining/comparison results, avoiding duplicate facts. Failed loading rolls back.

The official supermarket file includes a `total {low,high}` class and trailing comments. The adapter explicitly removes that non-product class and never treats it as price or product presence. Transaction-line ARFF with canonical identifier/name fields is also supported. Unknown metadata in generic presence ARFF is rejected rather than mined accidentally.

## 11. Apriori implementation

WEKA's `weka.associations.Apriori` performs candidate generation and pruning. BasketIQ supplies `{t}` nominal attributes, with `t` for a purchased product and `?` for absence. Unrelated identifiers are excluded. The native minimum confidence, support lower bound, delta and candidate budget are configured explicitly. Upper support remains 1.0 because reducing it to minimum support would incorrectly prune stronger rules. The native iterative search can stop at its candidate budget before reaching the lowest requested support. Lift, side lengths and final ranking are post-processing controls and are labelled accordingly.

## 12. FP-Growth implementation

WEKA's `weka.associations.FPGrowth` receives `{f,t}` attributes with positive index 2. Sparse rows store purchased `t` values; omitted attributes default to `f`. The model uses all-rules-at-support mode and receives native support/confidence thresholds and an itemset length cap. Its search behavior differs from Apriori, so equal requested thresholds do not guarantee equal coverage on every dataset. Both native models expose itemsets through small Java subclasses, and both expose rules through WEKA's structured rule API.

## 13. Mathematical metrics

For antecedent A and consequent B, let `N` be all baskets, `a=count(A)`, `b=count(B)` and `u=count(A∪B)`.

```text
Support    = u / N
Confidence = u / a
Lift       = (u/a) / (b/N)
Leverage   = u/N - (a/N)(b/N)
Conviction = (1-b/N) / (1-u/a)
```

Counts and WEKA confidence/lift/leverage are checked against original transaction baskets. Support and confidence are stored as proportions and formatted as percentages. Infinite conviction is represented without invalid JSON numeric values, using an explicit infinite flag. When confidence and consequent support are both one, conviction is undefined. WEKA's finite-sample conviction is preserved separately from the textbook formula used by the application.

The manually verified fixture contains 100 baskets, Milk in 40, Bread in 50 and both in 32. Both real Java algorithms confirm Milk → Bread support 0.32, confidence 0.80, lift 1.60, leverage 0.12 and textbook conviction 2.50.

## 14. Application implementation

FastAPI validates requests with Pydantic and persists jobs/results through SQLAlchemy. A dedicated worker claims jobs with database row locks. PostgreSQL advisory locking prevents multiple warehouse-writing workers. Queued work survives restarts; interrupted running jobs fail explicitly. Java subprocess arguments are arrays, never user-generated shell text. Temporary directories are cleaned after execution or timeout. Limits bound Java heap and execution duration.

React, TypeScript, Vite and Tailwind implement the interface. Radix/shadcn-style components provide buttons/dialogs; TanStack Query handles API state and polling; React Router separates twelve pages; Recharts displays measured aggregates and rule metrics; React Flow implements the schema and product network. Query keys include dataset, resource path and filters, preventing stale results across experiments/tables. Dataset switching resets page-specific experiment controls. Uploaded datasets are selected only after their list entry is available, avoiding a selection race when multiple datasets exist.

The rule explorer provides thresholds, product/category/run filters, sorting and pagination. A details drawer explains formulas and observed versus expected co-occurrence. Network rule nodes preserve multi-product conjunctions; individual outgoing edges do not imply independent pairwise rules. Co-occurrence heatmaps count observed baskets, and Sankey views explicitly restrict themselves to single-product rules.

Cart recommendations require the complete antecedent, exclude existing cart products and deduplicate consequences. Score is `confidence × ln(1+lift) × sqrt(support)`. Multi-consequent confidence refers to the full consequent set. A clearly labelled transaction-popularity fallback handles unmatched carts. All recommendations are persisted in history.

## 15. Experimental design and measured results

### 15.1 Dataset verification

| Dataset | Source / status | Source or extracted lines | Purchase baskets | Products | Measured result |
|---|---|---:|---:|---:|---|
| Retail universe | Synthetic, seed 42 | 58,577 | 10,000 | 100 | 12 validated rules per algorithm at default settings |
| WEKA supermarket | Official public ARFF | 85,762 extracted product lines | 4,627 | 122 observed | Both algorithms completed; 50 final rules each with support .20, confidence .70 and 30-product cap |
| UCI Online Retail | Original public workbook | 541,909 source rows | 20,726 after cleaning | 3,941 observed | 526,050 cleaned lines; both algorithms completed with 100 final rules each at support .01, confidence .50 and 50-product cap |

The synthetic dataset contains 10 categories, 1,000 customers, 5 stores and all 12 months. Its source SHA-256 is `58a7f7984eed59e6ffe6d672c1d012124e2fec974bc0354036a07166e840472e`. The supermarket source SHA-256 is `c45f18f90f27f9b2306671f4f0ec28341edcff78136b32b202cdc7b46ce1f9f8`; the UCI workbook SHA-256 is `43465a06f2ccf7c8b5bd2892bc7defb52f97487934fe93b16ae4c3936424676d`.

UCI cleaning detected 5,270 duplicate flags, 9,288 cancellations, 1,336 other negative-quantity returns, two other rejected records and 136,534 source missing cells. Some flags overlap. Missing UCI stores and categories remain unavailable. `dataset-verification.json` records the initial ETL snapshot; `mining-verification.json` records the latest verified ETL/run snapshots. Repeat executions can have different durations without changing cleaned basket counts.

### 15.2 Paired synthetic benchmark

Both algorithms used the same seed-42 transaction permutation, default support .05, confidence .70, minimum lift 1.0, 100 final-rule cap and 100 input-product cap. Every size was executed **three times per algorithm** in separate Java subprocesses. The table shows median native algorithm runtime, excluding JVM startup.

| Baskets | Apriori median ms | FP-Growth median ms | Rules, each | Itemsets, each | Common rules |
|---:|---:|---:|---:|---:|---:|
| 1,000 | 74.98 | 49.11 | 12 | 28 | 12 |
| 2,500 | 109.90 | 42.90 | 12 | 18 | 12 |
| 5,000 | 171.85 | 56.12 | 12 | 18 | 12 |
| 10,000 | 318.47 | 132.54 | 12 | 18 | 12 |

FP-Growth had lower median native runtime in these particular synthetic experiments. This does not establish universal superiority. Small-run timings fluctuate with initialization, JIT and host activity, and need not be monotonic at every size. Full subprocess medians, individual timings, input SHA-256s, version and parameters are preserved in `benchmark-results.json`. JVM memory was not measured and is not reported as a measured metric. Search/candidate/itemset limits can affect comparisons on other inputs.

### 15.3 Example measured association

On the 10,000 synthetic baskets, the actual mined rule **Pasta → Pasta Sauce** has support **14.96%**, confidence **73.95%** and lift **4.145**. The reverse rule has the same joint support/lift but confidence **83.86%**, demonstrating that confidence is directional. These figures come from the persisted native run and original-basket validation. They reflect designed synthetic relationships and are not evidence of real-store behavior.

### 15.4 Automated validation

The final PostgreSQL-backed backend suite covers ingestion, mapping, duplicates/returns, unavailable fields, idempotent dimensions/facts, dataset isolation, ARFF round trips, native Apriori/FP-Growth, manual metrics, safe timeout cleanup, durable failures, paired benchmark medians, recommendations, API workflows and PDF/Excel/CSV exports. Frontend tests check unavailable-value formatting, keyboard rule selection and pagination. Browser tests exercise all twelve pages and an actual upload-through-report flow, plus rule details, SQL OLAP, changing warehouse tables, graph PNG/SVG exports, dark theme and mobile overflow. See `verification.md` for exact final test counts and coverage.

## 16. Business applications

Positive associations suggest bundle experiments, cross-selling prompts, adjacent product displays, promotion trials and coordinated stock monitoring. BasketIQ retains the full supporting rule and its eligible basket count so a user can inspect the evidence. The revenue simulator accepts price, margin, acceptance rate, eligible transactions and discount. It estimates revenue and gross profit under those assumptions, not proven incremental outcomes. Cannibalization, campaign cost, tax, returns and customer response uncertainty are outside that simple calculation.

## 17. Limitations

- Association is observational. Lift and confidence do not establish causation or guaranteed financial improvement.
- Designed synthetic correlations are demonstrations and must remain labelled in dashboards/reports.
- Native candidate limits, product selection and FP-Growth itemset bounds constrain rule coverage.
- Missing customer/store/date/price/category fields remain unavailable; analyses requiring them cannot be reconstructed reliably.
- Initial file profiling and synthetic generation are request-bound; ETL/mining/benchmark stages use durable jobs.
- Dashboard descriptive analysis uses in-memory Pandas. Very large workloads require chunked ETL, preaggregates or materialized SQL views.
- JVM memory is unmeasured; raw timings are host-specific and do not generalize to other hardware.
- PDF narrative sections present leading rules/itemsets; complete rules/itemsets are available in spreadsheet exports.
- Public/multi-user deployment requires authentication, authorization and TLS. This delivery binds services locally.
- Docker Compose and GitHub Actions are configured, but were not executed by a Docker daemon or remote CI runner in the implementation environment.

## 18. Future enhancements

Future work can introduce authenticated multi-user dataset ownership, chunked upload/profiling, SQL materialized aggregates, incremental warehouse ingestion, richer return/refund analytics, sequence/time-aware mining, statistically controlled rule validation, experiment feedback and measured JVM resource profiling. Any financial impact study should use controlled interventions rather than infer outcomes from co-occurrence alone.

## 19. Conclusion

BasketIQ implements a complete academic path from retail source records to dimensional analysis, real WEKA mining, validated association rules and explainable recommendations. Measured results establish that the two required algorithms execute on synthetic and public datasets and that the reference metrics agree with manually calculated values. The system combines reproducibility, business interpretability and explicit limits without substituting fabricated metrics for algorithm output.

## 20. References

1. Agrawal, R., and Srikant, R. (1994). *Fast Algorithms for Mining Association Rules*. Proceedings of the 20th VLDB Conference, pp. 487–499. [Original paper](https://www.vldb.org/conf/1994/P487.PDF).
2. Han, J., Pei, J., and Yin, Y. (2000). *Mining Frequent Patterns without Candidate Generation*. Proceedings of ACM SIGMOD, pp. 1–12. [DOI: 10.1145/342009.335372](https://doi.org/10.1145/342009.335372).
3. University of Waikato. *WEKA 3.8 source and Java API*. [Source](https://github.com/Waikato/weka-3.8), [Apriori](https://weka.sourceforge.io/doc.stable-3-8/weka/associations/Apriori.html), [FP-Growth](https://weka.sourceforge.io/doc.stable-3-8/weka/associations/FPGrowth.html), [AssociationRule](https://weka.sourceforge.io/doc.stable-3-8/weka/associations/AssociationRule.html).
4. Chen, D. (2015). *Online Retail* [Dataset]. UCI Machine Learning Repository. [DOI: 10.24432/C5BW33](https://doi.org/10.24432/C5BW33). CC BY 4.0.
5. PostgreSQL Global Development Group. *PostgreSQL documentation*. [Official documentation](https://www.postgresql.org/docs/17/).

No paper's performance figures have been copied as BasketIQ findings. All numerical project findings above are linked to execution evidence in this repository.
