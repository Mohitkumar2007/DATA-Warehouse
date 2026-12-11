from io import BytesIO
import os
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, func
from app.main import app
from app.models import FactSales, MiningRun
from app.worker import work_once
from app.core.config import settings


def test_validation_and_error_contract():
    with TestClient(app) as client:
        assert client.get("/api/v1/health").json()["status"] == "ok"
        bad = client.post("/api/v1/datasets/generate", json={"transactions": 1})
        assert bad.status_code == 422
        assert bad.json()["error"]["code"] == "validation_error"
        response = client.post(
            "/api/v1/datasets/upload", files={"file": ("bad.exe", b"nope")}
        )
        assert response.status_code == 415
        invalid_excel = client.post(
            "/api/v1/datasets/upload",
            files={"file": ("corrupt.xlsx", b"PK\x03\x04not-a-valid-archive")},
        )
        assert invalid_excel.status_code == 422
        assert invalid_excel.json()["error"]["code"] == "validation_error"
        assert client.get("/api/v1/datasets/nonexistent").status_code == 404
        assert (
            client.post(
                "/api/v1/strategy/revenue-simulation",
                json={
                    "price": 100,
                    "gross_margin": 0.3,
                    "acceptance_rate": 0.1,
                    "eligible_transactions": 1000,
                    "discount": 0.05,
                },
            ).json()["incremental_gross_profit"]
            == 2500
        )


def test_upload_etl_weka_recommend_export_end_to_end(db, manual_baskets):
    if not settings.weka_jar.is_file():
        if os.environ.get("REQUIRE_WEKA") == "1":
            pytest.fail("Build WEKA before running integration tests")
        pytest.skip("WEKA JAR not built")
    records = [
        {
            "transaction_id": str(i + 1),
            "product_id": p,
            "product_name": p,
            "quantity": 1,
            "unit_price": 2,
            "category": "Food",
            "transaction_date": "2026-01-01",
        }
        for i, basket in enumerate(manual_baskets)
        for p in sorted(basket)
    ]
    content = pd.DataFrame(records).to_csv(index=False).encode()
    with TestClient(app) as client:
        uploaded = client.post(
            "/api/v1/datasets/upload",
            files={"file": ("../../source.csv", content, "text/csv")},
        )
        assert uploaded.status_code == 201, uploaded.text
        dataset = uploaded.json()
        identifier = dataset["id"]
        assert client.get(f"/api/v1/datasets/{identifier}/preview").json()["items"]
        assert (
            client.get(f"/api/v1/datasets/{identifier}/profile").json()["profile"][
                "records"
            ]
            == 132
        )
        job = client.post("/api/v1/etl/run", json={"dataset_id": identifier})
        assert job.status_code == 202
        assert work_once()
        completed = client.get("/api/v1/etl/jobs/" + job.json()["id"]).json()
        assert completed["status"] == "completed", completed
        result = client.get(
            "/api/v1/analytics/overview", params={"dataset_id": identifier}
        )
        assert result.status_code == 200, result.text
        assert result.json()["kpis"]["transactions"] == 100
        assert result.json()["kpis"]["revenue"] == 264
        assert (
            client.get(
                "/api/v1/warehouse/statistics", params={"dataset_id": identifier}
            ).json()["counts"]["fact_sales"]
            == 132
        )
        assert (
            client.get(
                "/api/v1/warehouse/tables/fact_sales",
                params={"dataset_id": identifier, "limit": 5},
            ).json()["total"]
            == 132
        )
        assert (
            client.get(
                "/api/v1/warehouse/tables/datasets;DROP",
                params={"dataset_id": identifier},
            ).status_code
            == 400
        )
        for operation in ("roll-up", "drill-down", "slice", "dice", "pivot"):
            response = client.post(
                "/api/v1/warehouse/olap",
                json={
                    "dataset_id": identifier,
                    "operation": operation,
                    "dimensions": ["category", "month"]
                    if operation == "pivot"
                    else ["category"],
                    "measure": "transactions",
                },
            )
            assert response.status_code == 200, response.text
        mined = client.post(
            "/api/v1/mining/run",
            json={
                "dataset_id": identifier,
                "algorithm": "both",
                "min_support": 0.1,
                "min_confidence": 0.5,
                "min_lift": 0,
            },
        )
        assert mined.status_code == 202
        assert client.delete("/api/v1/datasets/" + identifier).status_code == 409
        run_ids = []
        for _ in range(2):
            assert work_once()
        for run in mined.json()["runs"]:
            run_id = run["id"]
            run_ids.append(run_id)
            persisted = client.get("/api/v1/mining/runs/" + run_id).json()
            assert persisted["status"] == "completed", persisted.get("error")
            rules = client.get(f"/api/v1/mining/runs/{run_id}/rules").json()["items"]
            rule = next(
                r
                for r in rules
                if r["antecedent"] == ["Milk"] and r["consequent"] == ["Bread"]
            )
            assert rule["lift"] == pytest.approx(1.6)
            assert rule["support"] == pytest.approx(0.32)
            assert (
                client.get(f"/api/v1/rules/{rule['id']}").json()["actual_cooccurrence"]
                == 32
            )
            assert client.get(f"/api/v1/mining/runs/{run_id}/arff").status_code == 200
            assert (
                client.get(f"/api/v1/mining/runs/{run_id}/weka-output").status_code
                == 200
            )
            assert client.get(f"/api/v1/mining/runs/{run_id}/itemsets").json()["items"]
        response = client.post(
            "/api/v1/recommendations",
            json={"dataset_id": identifier, "products": ["Milk"], "run_id": run_ids[0]},
        )
        assert response.status_code == 200, response.text
        assert response.json()["recommendations"][0]["product_id"] == "Bread"
        assert response.json()["recommendations"][0]["type"] == "association"
        fallback = client.post(
            "/api/v1/recommendations",
            json={"dataset_id": identifier, "products": ["Eggs"]},
        ).json()
        assert fallback["recommendations"][0]["type"] == "popularity"
        graph = client.get(
            "/api/v1/rules/network",
            params={"dataset_id": identifier, "min_confidence": 0.5},
        ).json()
        assert graph["edges"]
        for format, signature in [
            ("csv", b"\xef\xbb\xbf"),
            ("excel", b"PK"),
            ("pdf", b"%PDF"),
        ]:
            export = client.get(
                "/api/v1/reports/export/" + format,
                params={
                    "dataset_id": identifier,
                    "run_id": run_ids[0],
                    "include_raw": True,
                },
            )
            assert export.status_code == 200, export.text[:300]
            assert export.content.startswith(signature)
            if format == "excel":
                assert (
                    "Association rules"
                    in pd.ExcelFile(BytesIO(export.content)).sheet_names
                )
        assert client.delete("/api/v1/datasets/" + identifier).status_code == 204
        db.expire_all()
        assert db.scalar(select(func.count()).select_from(FactSales)) == 0
        assert db.scalar(select(func.count()).select_from(MiningRun)) == 0


def test_arff_empty_baskets_preserved_and_unavailable_metrics(db):
    with TestClient(app) as client:
        source = b"@relation test\n@attribute Milk {t}\n@attribute Bread {t}\n@data\nt,t\nt,?\n?,?\n"
        dataset = client.post(
            "/api/v1/datasets/upload", files={"file": ("baskets.arff", source)}
        ).json()
        client.post("/api/v1/etl/run", json={"dataset_id": dataset["id"]})
        work_once()
        result = client.get(
            "/api/v1/analytics/overview", params={"dataset_id": dataset["id"]}
        ).json()
        assert result["kpis"]["transactions"] == 3
        assert result["kpis"]["avg_basket_size"] == 1
        assert result["kpis"]["revenue"] is None
        assert result["kpis"]["customers"] is None
        assert result["kpis"]["stores"] is None
        assert client.delete("/api/v1/datasets/" + dataset["id"]).status_code == 204
