from pathlib import Path
import pandas as pd
import pytest
from sqlalchemy import select, func
from app.services.datasets import (
    read_frame,
    detect_mapping,
    register_dataset,
    generate_dataset,
)
from app.etl.pipeline import clean_frame, execute_etl
from app.models import ETLJob, FactSales, DimProduct, DimCustomer, DimStore
from app.warehouse.analytics import overview, olap
from app.schemas.requests import OLAPRequest


@pytest.mark.parametrize("extension", ["csv", "xlsx", "arff"])
def test_supported_ingestion_formats(tmp_path, extension):
    path = tmp_path / f"source.{extension}"
    if extension == "arff":
        path.write_text(
            "@relation test\n@attribute Milk {t}\n@attribute Bread {t}\n@data\nt,t\nt,?\n?,?\n"
        )
    else:
        frame = pd.DataFrame(
            {
                "InvoiceNo": ["1", "1", "2"],
                "StockCode": ["M", "B", "M"],
                "Description": ["Milk", "Bread", "Milk"],
                "Quantity": [1, 2, 1],
                "UnitPrice": [2, 3, 2],
            }
        )
        frame.to_csv(path, index=False) if extension == "csv" else frame.to_excel(
            path, index=False
        )
    frame = read_frame(path)
    assert len(frame) == 3
    assert detect_mapping(frame.columns)["transaction_id"] in frame.columns
    if extension == "arff":
        assert len(frame.attrs["all_transaction_ids"]) == 3


def test_arff_rejects_metadata_attributes(tmp_path):
    path = tmp_path / "unsafe.arff"
    path.write_text("@relation test\n@attribute transaction_id numeric\n@data\n1\n")
    with pytest.raises(ValueError, match="presence indicator"):
        read_frame(path)


def test_cleaning_duplicates_returns_invalid_and_missing():
    frame = pd.DataFrame(
        {
            "transaction_id": ["1", "1", "2", "C3", "4", "5", "6"],
            "product_name": [" Milk ", "Milk", "Bread", "Butter", "Oil", "Pasta", None],
            "quantity": ["1", "1", "-2", "1", "0", "invalid", "1"],
            "unit_price": ["2", "2", "2", "2", "2", "2", "2"],
        }
    )
    cleaned, stats, excluded = clean_frame(frame, detect_mapping(frame.columns))
    assert len(cleaned) == 1
    assert cleaned.iloc[0].product_name == "Milk"
    assert cleaned.iloc[0].sales_amount == 2
    assert stats["duplicate_records"] == 1
    assert stats["return_records"] == 1
    assert stats["cancelled_records"] == 1
    assert set(excluded.reason) == {"duplicate", "return", "cancelled", "invalid"}


def test_invalid_mapping_rejected():
    frame = pd.DataFrame({"x": [1], "y": ["Milk"]})
    with pytest.raises(ValueError, match="Map transaction_id"):
        clean_frame(frame, {})
    with pytest.raises(ValueError, match="unknown source"):
        clean_frame(frame, {"transaction_id": "missing", "product_name": "y"})


def test_warehouse_idempotence_and_dataset_isolation(db, tmp_path):
    path = tmp_path / "source.csv"
    pd.DataFrame(
        {"transaction_id": ["1", "1", "2"], "product_name": ["Milk", "Bread", "Milk"]}
    ).to_csv(path, index=False)
    first = register_dataset(db, path, "First", "Test fixture")
    second = register_dataset(db, path, "Second", "Test fixture")
    for dataset in (first, first, second):
        job = ETLJob(dataset_id=dataset.id, parameters={"mapping": dataset.mapping})
        db.add(job)
        db.commit()
        execute_etl(db, job.id)
    assert db.scalar(select(func.count()).select_from(FactSales)) == 6
    assert db.scalar(select(func.count()).select_from(DimProduct)) == 4
    assert db.scalar(select(func.count()).select_from(DimCustomer)) == 0
    assert db.scalar(select(func.count()).select_from(DimStore)) == 0
    result = overview(db, first.id)
    assert result["kpis"]["transactions"] == 2
    assert result["kpis"]["revenue"] is None
    assert result["kpis"]["customers"] is None
    assert result["kpis"]["average_order_value"] is None
    assert result["kpis"]["avg_basket_size"] == 1.5
    assert not result["monthly_sales"]
    assert not result["hourly"]


def test_synthetic_generation_reproducible_and_complete(db):
    first = generate_dataset(db, "Seeded A", 1000, 42)
    second = generate_dataset(db, "Seeded B", 1000, 42)
    assert first.checksum == second.checksum
    assert first.name == "Seeded A"
    assert first.synthetic and first.seed == 42
    frame = read_frame(first.file_path)
    assert frame.product_id.nunique() == 100
    assert frame.category.nunique() == 10
    assert frame.customer_id.nunique() == 1000
    assert frame.store_id.nunique() == 5
    assert pd.to_datetime(frame.transaction_date).dt.month.nunique() == 12
    Path(first.file_path).unlink()
    Path(second.file_path).unlink()


def test_olap_allowlist_rejects_sql_fragments(db):
    with pytest.raises(ValueError, match="Unknown OLAP dimension"):
        olap(
            db,
            OLAPRequest(
                dataset_id="anything", dimensions=["category; DROP TABLE datasets"]
            ),
        )
