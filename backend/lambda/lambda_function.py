"""AWS Lambda entry point: runs the FastAPI app behind API Gateway or a Function URL.

Lambda can only write to /tmp, and /tmp is wiped between cold starts, so the CSV
files live in S3 when DATA_BUCKET is set. Without a bucket the files bundled in
the zip are copied to /tmp (changes then last only while the container is warm).
"""
import os
import shutil
import time
from pathlib import Path

os.environ.setdefault("SEATING_DATA_DIR", "/tmp/data")  # before importing app

from mangum import Mangum  # noqa: E402

from app.main import app  # noqa: E402

DATA_DIR = Path(os.environ["SEATING_DATA_DIR"])
BUNDLED_DIR = Path(__file__).resolve().parent / "data"
BUCKET = os.environ.get("DATA_BUCKET")
PREFIX = os.environ.get("DATA_PREFIX", "data/")

_asgi_handler = Mangum(app, lifespan="off")
_client = None


def _s3():
    global _client
    if _client is None:
        import boto3  # included in the Lambda runtime
        _client = boto3.client("s3")
    return _client


def sync_down():
    """Make DATA_DIR match S3 (or the bundled files) before handling a request."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not BUCKET:
        if BUNDLED_DIR.is_dir():
            for f in BUNDLED_DIR.glob("*.csv"):
                if not (DATA_DIR / f.name).exists():
                    shutil.copy(f, DATA_DIR / f.name)
        return
    paginator = _s3().get_paginator("list_objects_v2")
    for page in paginator.paginate(Bucket=BUCKET, Prefix=PREFIX):
        for item in page.get("Contents", []):
            name = item["Key"][len(PREFIX):]
            if name.endswith(".csv") and "/" not in name:
                _s3().download_file(BUCKET, item["Key"], str(DATA_DIR / name))


def sync_up(since):
    """Upload CSV files changed after `since` (an RSVP update rewrites two)."""
    if not BUCKET:
        return
    for f in DATA_DIR.glob("*.csv"):
        if f.stat().st_mtime >= since:
            _s3().upload_file(str(f), BUCKET, PREFIX + f.name)


def lambda_handler(event, context):
    sync_down()
    started = time.time() - 1  # one second of slack for coarse file times
    response = _asgi_handler(event, context)
    if response.get("statusCode", 500) < 300:
        sync_up(started)
    return response