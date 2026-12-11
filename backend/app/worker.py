"""Durable job consumer. PostgreSQL advisory lock enforces one warehouse writer.

Queued work survives restarts. Work interrupted by process termination is marked
failed on restart, avoiding silent duplicate results. Failed jobs can be rerun.
"""

import logging
import signal
import time
from sqlalchemy import select, text
from app.core.database import SessionLocal, engine
from app.core.config import settings
from app.models import Dataset, ETLJob, MiningRun, AlgorithmComparison, SystemLog, now
from app.etl.pipeline import execute_etl
from app.mining.engine import execute_mining
from app.services.comparison import execute_comparison

logger = logging.getLogger("basketiq.worker")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
running = True


def stop(*_):
    global running
    running = False


def work_once():
    for model, handler in [
        (ETLJob, execute_etl),
        (MiningRun, execute_mining),
        (AlgorithmComparison, execute_comparison),
    ]:
        with SessionLocal() as db:
            job = db.scalar(
                select(model)
                .where(model.status == "queued")
                .order_by(model.created_at)
                .with_for_update(skip_locked=True)
                .limit(1)
            )
            if job is None:
                continue
            job.status, job.started_at, job.progress = "running", now(), 5
            identifier = job.id
            db.commit()
            try:
                handler(db, identifier)
            except Exception as exc:
                db.rollback()
                job = db.get(model, identifier)
                if job:
                    job.status, job.error, job.finished_at = (
                        "failed",
                        str(exc)[:10000],
                        now(),
                    )
                    db.add(
                        SystemLog(
                            level="ERROR",
                            event="job_failed",
                            details={"job_id": identifier, "error": str(exc)[:1000]},
                        )
                    )
                    db.commit()
                logger.exception("Job %s failed", identifier)
            return True
    return False


def main():
    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    # Hold a dedicated connection for the life of the single-worker lease.
    with engine.connect() as lease:
        if engine.dialect.name == "postgresql" and not lease.scalar(
            text("SELECT pg_try_advisory_lock(784921)")
        ):
            raise RuntimeError(
                "Another BasketIQ worker already owns the warehouse writer lock"
            )
        with SessionLocal() as db:
            for model in (ETLJob, MiningRun, AlgorithmComparison):
                for job in db.scalars(select(model).where(model.status == "running")):
                    job.status, job.error, job.finished_at = (
                        "failed",
                        "Worker was interrupted. Rerun this job.",
                        now(),
                    )
            db.commit()
            if settings.auto_seed and not db.scalar(select(Dataset.id).limit(1)):
                from app.services.datasets import generate_dataset
                from app.schemas.requests import MiningParameters

                dataset = generate_dataset(db)
                etl = ETLJob(
                    dataset_id=dataset.id, parameters={"mapping": dataset.mapping}
                )
                db.add(etl)
                db.commit()
                execute_etl(db, etl.id)
                for algorithm in ("apriori", "fpgrowth"):
                    db.add(
                        MiningRun(
                            dataset_id=dataset.id,
                            algorithm=algorithm,
                            parameters=MiningParameters().model_dump(),
                        )
                    )
                db.commit()
        logger.info("Worker ready")
        while running:
            if not work_once():
                time.sleep(1)


if __name__ == "__main__":
    main()
