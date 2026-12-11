from datetime import datetime, timezone
from uuid import uuid4
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from app.core.database import Base


def uid():
    return str(uuid4())


def now():
    return datetime.now(timezone.utc)


class Dataset(Base):
    __tablename__ = "datasets"
    id = Column(String(36), primary_key=True, default=uid)
    name = Column(String(200), nullable=False)
    source = Column(String(100), nullable=False)
    synthetic = Column(Boolean, default=False, nullable=False)
    seed = Column(Integer)
    filename = Column(String(255))
    file_path = Column(Text, nullable=False)
    checksum = Column(String(64), nullable=False)
    status = Column(String(30), default="uploaded", nullable=False)
    columns = Column(JSON, default=list)
    mapping = Column(JSON, default=dict)
    profile = Column(JSON, default=dict)
    quality = Column(JSON, default=dict)
    available_fields = Column(JSON, default=list)
    created_at = Column(DateTime(timezone=True), default=now)


class ETLJob(Base):
    __tablename__ = "etl_jobs"
    id = Column(String(36), primary_key=True, default=uid)
    dataset_id = Column(
        String(36),
        ForeignKey("datasets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status = Column(String(30), default="queued", nullable=False, index=True)
    progress = Column(Integer, default=0)
    parameters = Column(JSON, default=dict)
    statistics = Column(JSON, default=dict)
    error = Column(Text)
    created_at = Column(DateTime(timezone=True), default=now)
    started_at = Column(DateTime(timezone=True))
    finished_at = Column(DateTime(timezone=True))


class DimProduct(Base):
    __tablename__ = "dim_product"
    product_key = Column(Integer, primary_key=True)
    dataset_id = Column(
        String(36),
        ForeignKey("datasets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    product_id = Column(String(200), nullable=False)
    product_name = Column(String(500), nullable=False)
    category = Column(String(200))
    subcategory = Column(String(200))
    unit_price = Column(Float)
    __table_args__ = (UniqueConstraint("dataset_id", "product_id"),)


class DimCustomer(Base):
    __tablename__ = "dim_customer"
    customer_key = Column(Integer, primary_key=True)
    dataset_id = Column(
        String(36),
        ForeignKey("datasets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    customer_id = Column(String(200), nullable=False)
    customer_name = Column(String(300))
    age_group = Column(String(100))
    location = Column(String(200))
    __table_args__ = (UniqueConstraint("dataset_id", "customer_id"),)


class DimStore(Base):
    __tablename__ = "dim_store"
    store_key = Column(Integer, primary_key=True)
    dataset_id = Column(
        String(36),
        ForeignKey("datasets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    store_id = Column(String(200), nullable=False)
    store_name = Column(String(300))
    city = Column(String(200))
    region = Column(String(200))
    __table_args__ = (UniqueConstraint("dataset_id", "store_id"),)


class DimDate(Base):
    __tablename__ = "dim_date"
    date_key = Column(Integer, primary_key=True)
    full_date = Column(Date, nullable=False, unique=True)
    day = Column(Integer)
    month = Column(Integer)
    month_name = Column(String(20))
    quarter = Column(Integer)
    year = Column(Integer)
    day_of_week = Column(Integer)
    is_weekend = Column(Boolean)


class FactSales(Base):
    __tablename__ = "fact_sales"
    sales_key = Column(Integer, primary_key=True)
    dataset_id = Column(
        String(36),
        ForeignKey("datasets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    transaction_id = Column(String(200), nullable=False)
    product_key = Column(
        Integer, ForeignKey("dim_product.product_key"), nullable=False, index=True
    )
    customer_key = Column(Integer, ForeignKey("dim_customer.customer_key"), index=True)
    store_key = Column(Integer, ForeignKey("dim_store.store_key"), index=True)
    date_key = Column(Integer, ForeignKey("dim_date.date_key"), index=True)
    transaction_timestamp = Column(DateTime)
    quantity = Column(Float)
    unit_price = Column(Float)
    discount = Column(Float)
    sales_amount = Column(Float)
    __table_args__ = (
        Index("ix_fact_dataset_transaction", "dataset_id", "transaction_id"),
    )


class MiningRun(Base):
    __tablename__ = "mining_runs"
    id = Column(String(36), primary_key=True, default=uid)
    dataset_id = Column(
        String(36),
        ForeignKey("datasets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    algorithm = Column(String(20), nullable=False)
    status = Column(String(30), default="queued", nullable=False, index=True)
    progress = Column(Integer, default=0)
    parameters = Column(JSON, default=dict)
    statistics = Column(JSON, default=dict)
    weka_version = Column(String(30))
    runtime_ms = Column(Float)
    raw_output = Column(Text)
    logs = Column(Text, default="Queued for dedicated WEKA worker.")
    error = Column(Text)
    arff_path = Column(Text)
    created_at = Column(DateTime(timezone=True), default=now)
    started_at = Column(DateTime(timezone=True))
    finished_at = Column(DateTime(timezone=True))


class AssociationRule(Base):
    __tablename__ = "association_rules"
    id = Column(String(36), primary_key=True, default=uid)
    dataset_id = Column(
        String(36),
        ForeignKey("datasets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    run_id = Column(
        String(36),
        ForeignKey("mining_runs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    algorithm = Column(String(20), nullable=False)
    antecedent = Column(JSON, nullable=False)
    consequent = Column(JSON, nullable=False)
    support = Column(Float, nullable=False)
    confidence = Column(Float, nullable=False)
    lift = Column(Float, nullable=False, index=True)
    leverage = Column(Float, nullable=False)
    conviction = Column(Float)
    conviction_infinite = Column(Boolean, default=False)
    transaction_count = Column(Integer, nullable=False)
    antecedent_count = Column(Integer, nullable=False)
    consequent_count = Column(Integer, nullable=False)
    total_transactions = Column(Integer, nullable=False)
    weka_metrics = Column(JSON, default=dict)


class FrequentItemset(Base):
    __tablename__ = "frequent_itemsets"
    id = Column(String(36), primary_key=True, default=uid)
    run_id = Column(
        String(36),
        ForeignKey("mining_runs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    items = Column(JSON, nullable=False)
    count = Column(Integer, nullable=False)
    support = Column(Float, nullable=False)


class AlgorithmComparison(Base):
    __tablename__ = "algorithm_comparisons"
    id = Column(String(36), primary_key=True, default=uid)
    dataset_id = Column(
        String(36),
        ForeignKey("datasets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status = Column(String(30), default="queued", index=True)
    progress = Column(Integer, default=0)
    parameters = Column(JSON, default=dict)
    results = Column(JSON, default=dict)
    error = Column(Text)
    created_at = Column(DateTime(timezone=True), default=now)
    started_at = Column(DateTime(timezone=True))
    finished_at = Column(DateTime(timezone=True))


class RecommendationHistory(Base):
    __tablename__ = "recommendation_history"
    id = Column(String(36), primary_key=True, default=uid)
    dataset_id = Column(
        String(36),
        ForeignKey("datasets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    cart = Column(JSON)
    recommendations = Column(JSON)
    created_at = Column(DateTime(timezone=True), default=now)


class SystemLog(Base):
    __tablename__ = "system_logs"
    id = Column(Integer, primary_key=True)
    level = Column(String(20))
    event = Column(String(100))
    details = Column(JSON)
    created_at = Column(DateTime(timezone=True), default=now, index=True)
