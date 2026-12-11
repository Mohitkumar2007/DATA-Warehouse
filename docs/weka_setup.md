# WEKA setup and verification

Install JDK 17 or 21 and Maven 3.9.11, then from the repository root:

```bash
mvn -B -f weka-engine/pom.xml package
```

This produces `weka-engine/target/basketiq-weka.jar`, a shaded executable JAR containing pinned WEKA 3.8.6, its required Bounce dependency and Gson JSON serialization. Unrelated GUI/linear-algebra/native numerical dependencies are excluded: association mining does not use them. Version identity is read from `weka.core.Version.VERSION` during each run.

Set `WEKA_JAR` to that absolute path and `JAVA_BIN` to the Java executable (or `java` on PATH). Backend settings load `../.env` when launched in `backend`. Default limits are a 1,024 MB Java heap and 300-second timeout. Failed builds do not fall back to Python mining.

```bash
cd backend
REQUIRE_WEKA=1 pytest tests/test_mining.py -q
```

On PowerShell use `$env:REQUIRE_WEKA='1'` before running pytest. CI requires the real JAR and fails instead of skipping these tests.

The wrapper accepts only fixed positional values generated from validated settings:

```text
java -Xmx1024m -Djava.awt.headless=true -jar basketiq-weka.jar \
  apriori baskets.arff result.json 0.05 0.70 2000 0.05 5
```

Arguments are algorithm, input ARFF path, JSON result path, minimum support, confidence, native candidate budget, reduction delta and FP-Growth maximum itemset length. The Python integration always uses an argument array and `shell=False`. Input data never becomes shell source.

Run a UI experiment, then download its ARFF and raw WEKA output. The original model text, WEKA options, version, transaction/product counts, algorithm-only runtime and full subprocess duration are stored with that run. Raw model text uses stable product IDs; resolve them through the dataset's product table. The full rule details panel includes original WEKA metrics and validated textbook metrics.

For portable Windows verification only, `python scripts/bootstrap_tools.py` downloads workspace-local Azul JDK, Maven and PostgreSQL binaries into ignored `.tools`. It does not modify system installation or PATH. Docker builds its own Java engine and requires no host Java/Maven installation.
