import argparse
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from app.core.database import SessionLocal
from app.services.datasets import generate_dataset

parser = argparse.ArgumentParser()
parser.add_argument("--seed", type=int, default=42)
parser.add_argument("--transactions", type=int, default=10000)
args = parser.parse_args()
if not 100 <= args.transactions <= 100000:
    parser.error("transactions must be 100–100,000")
with SessionLocal() as db:
    dataset = generate_dataset(db, transactions=args.transactions, seed=args.seed)
    print(
        f"SYNTHETIC DATASET {dataset.id}: {dataset.file_path}. Run ETL from the application."
    )
