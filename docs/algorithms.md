# Algorithms and metric semantics

## Real WEKA execution

Maven pins `nz.ac.waikato.cms.weka:weka-stable:3.8.6`. `WekaRunner.java` uses `weka.associations.Apriori`, `weka.associations.FPGrowth`, `weka.core.Instances`, `weka.core.converters.ConverterUtils.DataSource` and the `AssociationRulesProducer`/`AssociationRule` APIs. Small subclasses expose protected native itemsets. There is no Python Apriori/FP-Growth implementation, fabricated rule generator or text-output substitution. JSON extraction is sufficient for both pinned algorithms, so a textual fallback parser is unnecessary. Original WEKA text remains downloadable for audit.

## Basket encoding

Mining attributes are dataset product IDs, not customer IDs, transaction IDs, dates or category metadata. Display labels are resolved from `dim_product`. Product IDs prevent two different products with the same display name from being silently merged. If source IDs are absent, normalized casefolded product names form the identifiers.

Apriori uses one nominal value `{t}` and missing `?` for absent products. FP-Growth uses `{f,t}` with positive index **2**, and sparse rows store only `t` entries; an omitted sparse attribute has its first nominal value `f`. Do not use sparse unary `{t}` rows: absent default values would become presence. Empty ARFF baskets remain part of the denominator. Attribute escaping uses liac-arff and is tested for commas, apostrophes, backslashes and Unicode.

The official supermarket ARFF's `total {low,high}` class is explicitly excluded; it is not a product, numeric price or revenue value. Trailing WEKA `%` comments are parsed without stripping percent signs inside quoted names. Other non-product attributes in basket ARFF files are rejected with an explanatory validation error. Canonical transaction-line ARFF files are also supported.

## Configuration boundaries

| UI/API setting | WEKA vs post-processing |
|---|---|
| Minimum support (default .05) | Native lower support bound in both algorithms |
| Minimum confidence (default .70) | Native confidence metric threshold in both |
| Delta (default .05) | Native support-reduction delta; FP-Growth all-support mode does not iterate |
| Minimum lift (default 1) | Basket-validated post-processing filter |
| Maximum antecedent/consequent lengths | Post-processing; FP-Growth also receives their sum as a native itemset length cap |
| Ranking metric | Post-processing confidence/lift/support/leverage |
| Maximum final rules (default 100) | Post-processing output cap; Apriori native candidate budget is min(20×cap, 50,000) |
| Maximum products (default 100) | Input preprocessing; selects most frequent products and records excluded count |

Apriori's upper support bound remains 1.0. Setting it equal to minimum support would incorrectly remove rules with higher support. Apriori's native search reduces support until its candidate count or requested lower bound is reached. FP-Growth uses `findAllRulesForSupportLevel=true`. These search differences, candidate budgets and itemset length bounds can affect rule coverage; output counts are not guarantees of all mathematically possible rules.

## Formula definitions

Let `N` be the number of baskets, `a=count(A)`, `b=count(B)`, `u=count(A∪B)`.

| Metric | Formula |
|---|---|
| Support | `u/N` |
| Confidence | `u/a` |
| Lift | `(u/a)/(b/N)` |
| Leverage | `u/N - (a/N)(b/N)` |
| Conviction | `(1-b/N)/(1-u/a)` |

Support/confidence are stored as proportions and displayed as percentages. Zero antecedent/consequent denominators are invalid. Perfect confidence with consequent support below one gives infinite conviction; JSON stores null plus `conviction_infinite=true`. When both consequent support and confidence equal one, conviction is undefined (null, infinite flag false).

The pinned WEKA implementation uses a finite-sample correction for conviction. BasketIQ preserves WEKA's original metric separately in `weka_metrics` and displays the textbook formula above. Counts, confidence, lift and leverage are checked against original baskets with absolute tolerance 1e-8. A mismatch fails the run instead of silently displaying inconsistent findings.

The deterministic 100-basket fixture has Milk in 40 baskets, Bread in 50 and both in 32. Milk → Bread gives support .32, confidence .80, lift 1.60, leverage .12 and textbook conviction 2.50. Both Java algorithms and the backend pass this verification.

## Recommendation ranking

Only rules whose **entire antecedent** is in the cart activate. Products already in the cart are excluded. The highest-scoring supporting rule is retained for each consequent product:

`score = confidence × ln(1 + lift) × sqrt(support)`

This combines conditional likelihood, independence-adjusted association strength and observed prevalence. For multi-item consequents, confidence refers to the full consequent set, not the isolated recommended item. If no association matches, distinct-transaction frequency provides a clearly labelled popularity fallback.

## Benchmarks

Transaction indices are deterministically shuffled with seed 42. Both algorithms use the same prefix of that order for each requested size. Every result records the subset SHA-256. Oversized requests clamp to actual available transaction count; duplicate resulting sizes are removed. Each setting repeats 1–5 times (default 3). Median Java algorithm runtime and median complete subprocess runtime are separately reported; the latter includes JVM startup. Memory is shown as not measured. No classification accuracy, precision, recall or F1 is used.

Primary references: [WEKA Apriori API](https://weka.sourceforge.io/doc.stable-3-8/weka/associations/Apriori.html), [WEKA FPGrowth API](https://weka.sourceforge.io/doc.stable-3-8/weka/associations/FPGrowth.html), [WEKA source](https://github.com/Waikato/weka-3.8), [Apriori paper](https://www.vldb.org/conf/1994/P487.PDF).
