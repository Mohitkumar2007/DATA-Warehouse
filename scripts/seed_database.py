from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from sqlalchemy import select
from app.core.database import SessionLocal
from app.models import Dataset, ETLJob, MiningRun
from app.services.datasets import generate_dataset
from app.etl.pipeline import execute_etl
from app.schemas.requests import MiningParameters

with SessionLocal() as db:
    dataset = db.scalar(select(Dataset).where(Dataset.synthetic.is_(True)).limit(1))
    if dataset:
        print(
            f"Synthetic dataset already exists: {dataset.id}; no duplicate seed created"
        )
    else:
        dataset = generate_dataset(db)
        job = ETLJob(dataset_id=dataset.id, parameters={"mapping": dataset.mapping})
        db.add(job)
        db.commit()
        execute_etl(db, job.id)
        for algorithm in ("apriori", "fpgrowth"):
            db.add(
                MiningRun(
                    dataset_id=dataset.id,
                    algorithm=algorithm,
                    parameters=MiningParameters().model_dump(),
                )
            )
        db.commit()
        print(f"Seeded {dataset.id}. Start the dedicated worker to mine queued runs.")
