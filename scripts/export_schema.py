"""Export the schema from SQLAlchemy models; no database mutations."""

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from sqlalchemy.schema import CreateTable, CreateIndex
from sqlalchemy.dialects import postgresql
from app.core.database import Base
import app.models  # noqa: F401

dialect = postgresql.dialect()
statements = [
    "-- BasketIQ PostgreSQL star schema. Apply migrations with Alembic.\n-- Generated with scripts/export_schema.py; not a substitute for alembic upgrade head."
]
for table in Base.metadata.sorted_tables:
    statements.append(str(CreateTable(table).compile(dialect=dialect)).strip() + ";")
    statements.extend(
        str(CreateIndex(index).compile(dialect=dialect)).strip() + ";"
        for index in sorted(table.indexes, key=lambda i: i.name)
    )
(Path(__file__).resolve().parents[1] / "database" / "schema.sql").write_text(
    "\n\n".join(statements) + "\n", encoding="utf-8"
)
print("Exported database/schema.sql")
