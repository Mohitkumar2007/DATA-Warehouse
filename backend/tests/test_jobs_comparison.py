from statistics import median
from app.models import Dataset, ETLJob, AlgorithmComparison
from app.services.datasets import register_dataset
from app.etl.pipeline import execute_etl
from app.worker import work_once
from app.schemas.requests import ComparisonRequest
import pandas as pd


def test_persistent_worker_records_job_failure(db):
    dataset = Dataset(
        name="Broken fixture",
        source="Test fixture",
        file_path="nonexistent-file.csv",
        checksum="0" * 64,
    )
    db.add(dataset)
    db.commit()
    job = ETLJob(dataset_id=dataset.id, parameters={})
    db.add(job)
    db.commit()
    assert work_once()
    db.refresh(job)
    assert job.status == "failed"
    assert job.finished_at is not None
    assert "nonexistent" in job.error


def test_paired_benchmark_records_identical_inputs_and_medians(
    db, tmp_path, manual_baskets
):
    from app.core.config import settings
    import pytest

    if not settings.weka_jar.is_file():
        pytest.skip("Build WEKA JAR for integration test")
    path = tmp_path / "benchmark-fixture.csv"
    pd.DataFrame(
        [
            {"transaction_id": str(i), "product_id": p, "product_name": p}
            for i, basket in enumerate(manual_baskets)
            for p in basket
        ]
    ).to_csv(path, index=False)
    dataset = register_dataset(db, path, "Benchmark fixture", "Test fixture")
    etl = ETLJob(dataset_id=dataset.id, parameters={})
    db.add(etl)
    db.commit()
    execute_etl(db, etl.id)
    request = ComparisonRequest(
        dataset_id=dataset.id,
        sizes=[50, 100],
        repeats=2,
        min_support=0.1,
        min_confidence=0.5,
    )
    job = AlgorithmComparison(
        dataset_id=dataset.id, parameters=request.model_dump(exclude={"dataset_id"})
    )
    db.add(job)
    db.commit()
    assert work_once()
    db.refresh(job)
    assert job.status == "completed", job.error
    assert job.progress == 100
    for size in (50, 100):
        rows = [r for r in job.results["rows"] if r["size"] == size]
        assert {r["algorithm"] for r in rows} == {"apriori", "fpgrowth"}
        assert rows[0]["subset_sha256"] == rows[1]["subset_sha256"]
        for row in rows:
            assert row["runtime_ms"] == median(row["runtimes_ms"])
            assert row["repeats"] == 2
            assert row["memory_mb"] is None
