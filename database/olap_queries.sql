-- Documentation examples. Application OLAP uses SQLAlchemy allowlists and bindings.
-- Substitute :dataset_id with a bound parameter in a database client.

-- Roll-up: annual revenue.
SELECT d.year, SUM(f.sales_amount) AS revenue
FROM fact_sales f JOIN dim_date d USING (date_key)
WHERE f.dataset_id = :dataset_id GROUP BY d.year ORDER BY d.year;

-- Drill-down: year → quarter → month.
SELECT d.year, d.quarter, d.month, SUM(f.sales_amount) AS revenue
FROM fact_sales f JOIN dim_date d USING (date_key)
WHERE f.dataset_id = :dataset_id
GROUP BY d.year, d.quarter, d.month ORDER BY d.year, d.quarter, d.month;

-- Slice: dairy product sales, retaining source currency.
SELECT p.product_name, SUM(f.sales_amount) AS revenue
FROM fact_sales f JOIN dim_product p USING (product_key)
WHERE f.dataset_id = :dataset_id AND p.category = :category
GROUP BY p.product_name;

-- Dice: bound region/category sets and date range.
SELECT s.region, p.category, SUM(f.sales_amount) AS revenue
FROM fact_sales f JOIN dim_product p USING (product_key)
JOIN dim_store s USING (store_key) JOIN dim_date d USING (date_key)
WHERE f.dataset_id = :dataset_id AND s.region = :region
AND p.category = :category AND d.full_date BETWEEN :date_from AND :date_to
GROUP BY s.region, p.category;

-- Pivot source: category × month; API returns rows and a pivot matrix.
SELECT p.category, d.month, SUM(f.sales_amount) AS revenue
FROM fact_sales f JOIN dim_product p USING (product_key)
JOIN dim_date d USING (date_key) WHERE f.dataset_id = :dataset_id
GROUP BY p.category, d.month ORDER BY p.category, d.month;
