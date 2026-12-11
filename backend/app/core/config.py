from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file="../.env", extra="ignore")
    database_url: str = "postgresql+psycopg://basketiq:change-this-local-password@127.0.0.1:5432/basketiq"
    data_dir: Path = Path("../datasets")
    weka_jar: Path = Path("../weka-engine/target/basketiq-weka.jar")
    java_bin: str = "java"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    weka_timeout_seconds: int = 300
    weka_memory_mb: int = 1024
    max_upload_mb: int = 50
    auto_seed: bool = False


settings = Settings()
for folder in ("raw", "processed", "synthetic", "arff"):
    (settings.data_dir / folder).mkdir(parents=True, exist_ok=True)
