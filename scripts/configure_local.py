"""Write ignored local configuration for the workspace-local verification tools."""

from pathlib import Path

root = Path(__file__).resolve().parents[1]
jdk = next((root / ".tools" / "jdk").glob("*"))
path = root / ".env"
if path.exists():
    raise SystemExit(".env already exists; preserve your current configuration")
path.write_text(
    f"""DATABASE_URL=postgresql+psycopg://basketiq@127.0.0.1:5432/basketiq
DATA_DIR={root.as_posix()}/datasets
WEKA_JAR={root.as_posix()}/weka-engine/target/basketiq-weka.jar
JAVA_BIN={jdk.as_posix()}/bin/java.exe
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
AUTO_SEED=true
""",
    encoding="utf-8",
)
print("Created ignored .env for localhost-only development")
