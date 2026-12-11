# BasketIQ WEKA adapter

Build with `mvn -B package` using JDK 17+ and Maven 3.9.11. See [setup](../docs/weka_setup.md) and [algorithm semantics](../docs/algorithms.md).

The Java adapter executes the real WEKA 3.8.6 Apriori and FPGrowth implementations. `AssociationRulesProducer` exposes structured rules; subclasses expose native itemsets. Gson emits finite JSON, retaining null for nonfinite original metrics. Python validates returned counts against the exact baskets sent to Java. The runner rejects non-presence rule items.

WEKA is GPL-3.0 software. Preserve its license notices when distributing the bundled engine.
