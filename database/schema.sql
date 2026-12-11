-- BasketIQ PostgreSQL star schema. Apply migrations with Alembic.
-- Generated with scripts/export_schema.py; not a substitute for alembic upgrade head.

CREATE TABLE datasets (
	id VARCHAR(36) NOT NULL,
	name VARCHAR(200) NOT NULL,
	source VARCHAR(100) NOT NULL,
	synthetic BOOLEAN NOT NULL,
	seed INTEGER,
	filename VARCHAR(255),
	file_path TEXT NOT NULL,
	checksum VARCHAR(64) NOT NULL,
	status VARCHAR(30) NOT NULL,
	columns JSON,
	mapping JSON,
	profile JSON,
	quality JSON,
	available_fields JSON,
	created_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id)
);

CREATE TABLE dim_date (
	date_key SERIAL NOT NULL,
	full_date DATE NOT NULL,
	day INTEGER,
	month INTEGER,
	month_name VARCHAR(20),
	quarter INTEGER,
	year INTEGER,
	day_of_week INTEGER,
	is_weekend BOOLEAN,
	PRIMARY KEY (date_key),
	UNIQUE (full_date)
);

CREATE TABLE system_logs (
	id SERIAL NOT NULL,
	level VARCHAR(20),
	event VARCHAR(100),
	details JSON,
	created_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id)
);

CREATE INDEX ix_system_logs_created_at ON system_logs (created_at);

CREATE TABLE algorithm_comparisons (
	id VARCHAR(36) NOT NULL,
	dataset_id VARCHAR(36) NOT NULL,
	status VARCHAR(30),
	progress INTEGER,
	parameters JSON,
	results JSON,
	error TEXT,
	created_at TIMESTAMP WITH TIME ZONE,
	started_at TIMESTAMP WITH TIME ZONE,
	finished_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id),
	FOREIGN KEY(dataset_id) REFERENCES datasets (id) ON DELETE CASCADE
);

CREATE INDEX ix_algorithm_comparisons_dataset_id ON algorithm_comparisons (dataset_id);

CREATE INDEX ix_algorithm_comparisons_status ON algorithm_comparisons (status);

CREATE TABLE dim_customer (
	customer_key SERIAL NOT NULL,
	dataset_id VARCHAR(36) NOT NULL,
	customer_id VARCHAR(200) NOT NULL,
	customer_name VARCHAR(300),
	age_group VARCHAR(100),
	location VARCHAR(200),
	PRIMARY KEY (customer_key),
	UNIQUE (dataset_id, customer_id),
	FOREIGN KEY(dataset_id) REFERENCES datasets (id) ON DELETE CASCADE
);

CREATE INDEX ix_dim_customer_dataset_id ON dim_customer (dataset_id);

CREATE TABLE dim_product (
	product_key SERIAL NOT NULL,
	dataset_id VARCHAR(36) NOT NULL,
	product_id VARCHAR(200) NOT NULL,
	product_name VARCHAR(500) NOT NULL,
	category VARCHAR(200),
	subcategory VARCHAR(200),
	unit_price FLOAT,
	PRIMARY KEY (product_key),
	UNIQUE (dataset_id, product_id),
	FOREIGN KEY(dataset_id) REFERENCES datasets (id) ON DELETE CASCADE
);

CREATE INDEX ix_dim_product_dataset_id ON dim_product (dataset_id);

CREATE TABLE dim_store (
	store_key SERIAL NOT NULL,
	dataset_id VARCHAR(36) NOT NULL,
	store_id VARCHAR(200) NOT NULL,
	store_name VARCHAR(300),
	city VARCHAR(200),
	region VARCHAR(200),
	PRIMARY KEY (store_key),
	UNIQUE (dataset_id, store_id),
	FOREIGN KEY(dataset_id) REFERENCES datasets (id) ON DELETE CASCADE
);

CREATE INDEX ix_dim_store_dataset_id ON dim_store (dataset_id);

CREATE TABLE etl_jobs (
	id VARCHAR(36) NOT NULL,
	dataset_id VARCHAR(36) NOT NULL,
	status VARCHAR(30) NOT NULL,
	progress INTEGER,
	parameters JSON,
	statistics JSON,
	error TEXT,
	created_at TIMESTAMP WITH TIME ZONE,
	started_at TIMESTAMP WITH TIME ZONE,
	finished_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id),
	FOREIGN KEY(dataset_id) REFERENCES datasets (id) ON DELETE CASCADE
);

CREATE INDEX ix_etl_jobs_dataset_id ON etl_jobs (dataset_id);

CREATE INDEX ix_etl_jobs_status ON etl_jobs (status);

CREATE TABLE mining_runs (
	id VARCHAR(36) NOT NULL,
	dataset_id VARCHAR(36) NOT NULL,
	algorithm VARCHAR(20) NOT NULL,
	status VARCHAR(30) NOT NULL,
	progress INTEGER,
	parameters JSON,
	statistics JSON,
	weka_version VARCHAR(30),
	runtime_ms FLOAT,
	raw_output TEXT,
	logs TEXT,
	error TEXT,
	arff_path TEXT,
	created_at TIMESTAMP WITH TIME ZONE,
	started_at TIMESTAMP WITH TIME ZONE,
	finished_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id),
	FOREIGN KEY(dataset_id) REFERENCES datasets (id) ON DELETE CASCADE
);

CREATE INDEX ix_mining_runs_dataset_id ON mining_runs (dataset_id);

CREATE INDEX ix_mining_runs_status ON mining_runs (status);

CREATE TABLE recommendation_history (
	id VARCHAR(36) NOT NULL,
	dataset_id VARCHAR(36) NOT NULL,
	cart JSON,
	recommendations JSON,
	created_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id),
	FOREIGN KEY(dataset_id) REFERENCES datasets (id) ON DELETE CASCADE
);

CREATE INDEX ix_recommendation_history_dataset_id ON recommendation_history (dataset_id);

CREATE TABLE association_rules (
	id VARCHAR(36) NOT NULL,
	dataset_id VARCHAR(36) NOT NULL,
	run_id VARCHAR(36) NOT NULL,
	algorithm VARCHAR(20) NOT NULL,
	antecedent JSON NOT NULL,
	consequent JSON NOT NULL,
	support FLOAT NOT NULL,
	confidence FLOAT NOT NULL,
	lift FLOAT NOT NULL,
	leverage FLOAT NOT NULL,
	conviction FLOAT,
	conviction_infinite BOOLEAN,
	transaction_count INTEGER NOT NULL,
	antecedent_count INTEGER NOT NULL,
	consequent_count INTEGER NOT NULL,
	total_transactions INTEGER NOT NULL,
	weka_metrics JSON,
	PRIMARY KEY (id),
	FOREIGN KEY(dataset_id) REFERENCES datasets (id) ON DELETE CASCADE,
	FOREIGN KEY(run_id) REFERENCES mining_runs (id) ON DELETE CASCADE
);

CREATE INDEX ix_association_rules_dataset_id ON association_rules (dataset_id);

CREATE INDEX ix_association_rules_lift ON association_rules (lift);

CREATE INDEX ix_association_rules_run_id ON association_rules (run_id);

CREATE TABLE fact_sales (
	sales_key SERIAL NOT NULL,
	dataset_id VARCHAR(36) NOT NULL,
	transaction_id VARCHAR(200) NOT NULL,
	product_key INTEGER NOT NULL,
	customer_key INTEGER,
	store_key INTEGER,
	date_key INTEGER,
	transaction_timestamp TIMESTAMP WITHOUT TIME ZONE,
	quantity FLOAT,
	unit_price FLOAT,
	discount FLOAT,
	sales_amount FLOAT,
	PRIMARY KEY (sales_key),
	FOREIGN KEY(dataset_id) REFERENCES datasets (id) ON DELETE CASCADE,
	FOREIGN KEY(product_key) REFERENCES dim_product (product_key),
	FOREIGN KEY(customer_key) REFERENCES dim_customer (customer_key),
	FOREIGN KEY(store_key) REFERENCES dim_store (store_key),
	FOREIGN KEY(date_key) REFERENCES dim_date (date_key)
);

CREATE INDEX ix_fact_dataset_transaction ON fact_sales (dataset_id, transaction_id);

CREATE INDEX ix_fact_sales_customer_key ON fact_sales (customer_key);

CREATE INDEX ix_fact_sales_dataset_id ON fact_sales (dataset_id);

CREATE INDEX ix_fact_sales_date_key ON fact_sales (date_key);

CREATE INDEX ix_fact_sales_product_key ON fact_sales (product_key);

CREATE INDEX ix_fact_sales_store_key ON fact_sales (store_key);

CREATE TABLE frequent_itemsets (
	id VARCHAR(36) NOT NULL,
	run_id VARCHAR(36) NOT NULL,
	items JSON NOT NULL,
	count INTEGER NOT NULL,
	support FLOAT NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(run_id) REFERENCES mining_runs (id) ON DELETE CASCADE
);

CREATE INDEX ix_frequent_itemsets_run_id ON frequent_itemsets (run_id);
