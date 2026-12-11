"""Download workspace-local verification tools; no system installation or PATH changes."""

from pathlib import Path
import concurrent.futures
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1] / ".tools"
TOOLS = {
    "jdk": "https://cdn.azul.com/zulu/bin/zulu21.40.17-ca-jdk21.0.6-win_x64.zip",
    "maven": "https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/3.9.11/apache-maven-3.9.11-bin.zip",
    "postgres": "https://get.enterprisedb.com/postgresql/postgresql-17.6-1-windows-x64-binaries.zip",
}


def download(entry):
    name, url = entry
    target = ROOT / name
    if target.exists():
        return f"{name}: already present"
    archive = ROOT / f"{name}.zip"
    urllib.request.urlretrieve(url, archive)
    with zipfile.ZipFile(archive) as bundle:
        bundle.extractall(target)
    archive.unlink()
    return f"{name}: extracted to {target}"


if __name__ == "__main__":
    ROOT.mkdir(exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        for result in pool.map(download, TOOLS.items()):
            print(result, flush=True)
