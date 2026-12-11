"""Fetch public academic datasets to ignored local storage. Never commit private data."""

import argparse
import hashlib
from pathlib import Path
import urllib.request
import zipfile

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--data-dir", type=Path, default=root / "datasets")
parser.add_argument(
    "--uci", action="store_true", help="Also fetch UCI Online Retail (about 23 MB)"
)
args = parser.parse_args()
target = args.data_dir / "raw"
target.mkdir(parents=True, exist_ok=True)
url = "https://raw.githubusercontent.com/Waikato/weka-3.8/master/wekadocs/data/supermarket.arff"
urllib.request.urlretrieve(url, target / "supermarket.arff")
print(
    "WEKA supermarket:",
    hashlib.sha256((target / "supermarket.arff").read_bytes()).hexdigest(),
)
print("Source:", url)
if args.uci:
    url = "https://archive.ics.uci.edu/static/public/352/online+retail.zip"
    archive = target / "online-retail.zip"
    urllib.request.urlretrieve(url, archive)
    with zipfile.ZipFile(archive) as bundle:
        # Copy the named workbook, never extract arbitrary archive paths.
        filename = next(
            name for name in bundle.namelist() if name.lower().endswith(".xlsx")
        )
        (target / "Online Retail.xlsx").write_bytes(bundle.read(filename))
    archive.unlink()
    print(
        "UCI:", hashlib.sha256((target / "Online Retail.xlsx").read_bytes()).hexdigest()
    )
    print(
        "Attribution: Chen, D. (2015). Online Retail. UCI. DOI: 10.24432/C5BW33. CC BY 4.0."
    )
