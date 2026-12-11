import os
from pathlib import Path
import sys
import tempfile
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
# Tests use a separate, isolated database by default. Integration CI supplies a
# PostgreSQL URL here; never reset the application's DATABASE_URL database.
os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL",
    "sqlite:///"
    + str(Path(tempfile.gettempdir()) / "basketiq-tests.db").replace("\\", "/"),
)
os.environ["AUTO_SEED"] = "false"
from app.core.database import Base, engine, SessionLocal  # noqa: E402
import app.models  # noqa: E402, F401


@pytest.fixture(autouse=True)
def database():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield
    Base.metadata.drop_all(engine)


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


@pytest.fixture
def manual_baskets():
    # Exactly 100 nonempty baskets: Milk=40, Bread=50, intersection=32.
    return (
        [{"Milk", "Bread"} for _ in range(32)]
        + [{"Milk"} for _ in range(8)]
        + [{"Bread"} for _ in range(18)]
        + [{"Eggs"} for _ in range(42)]
    )
