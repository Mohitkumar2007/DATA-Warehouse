"""Queue a durable paired benchmark through the API; poll and save measured evidence."""

import argparse
import json
from pathlib import Path
import time
import urllib.request

parser = argparse.ArgumentParser()
parser.add_argument("--dataset-id", required=True)
parser.add_argument("--api", default="http://127.0.0.1:8000/api/v1")
parser.add_argument("--repeats", type=int, default=3)
parser.add_argument("--output", default="docs/benchmark-results.json")
args = parser.parse_args()
request = urllib.request.Request(
    args.api + "/comparison/run",
    data=json.dumps({"dataset_id": args.dataset_id, "repeats": args.repeats}).encode(),
    headers={"Content-Type": "application/json"},
)
job = json.load(urllib.request.urlopen(request))
print("Benchmark job:", job["id"], flush=True)
while job["status"] in ("queued", "running"):
    time.sleep(2)
    job = json.load(urllib.request.urlopen(args.api + "/comparison/" + job["id"]))
    print(job["status"], str(job["progress"]) + "%", flush=True)
if job["status"] != "completed":
    raise SystemExit(job["error"])
Path(args.output).write_text(json.dumps(job, indent=2), encoding="utf-8")
print("Measured evidence saved to", args.output)
