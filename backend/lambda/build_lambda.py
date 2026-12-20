#!/usr/bin/env python3
"""Build backend/lambda.zip for AWS Lambda (Python 3.12, x86_64).

Run from anywhere:  python backend/lambda/build_lambda.py
Linux wheels are downloaded even on Windows, because Lambda runs Linux.
"""
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
BACKEND = HERE.parent
BUILD = BACKEND / "build"
ZIP = BACKEND / "lambda.zip"


def main():
    shutil.rmtree(BUILD, ignore_errors=True)
    BUILD.mkdir()

    subprocess.run(
        [sys.executable, "-m", "pip", "install", "--target", str(BUILD),
         "--only-binary=:all:", "--python-version", "3.12",
         "--implementation", "cp", "--upgrade",
         "--platform", "manylinux2014_x86_64",
         "--platform", "manylinux_2_27_x86_64",
         "--platform", "manylinux_2_28_x86_64",
         "-r", str(HERE / "requirements-lambda.txt")],
        check=True)

    # Trim anything Lambda does not need, to stay under the 250 MB limit.
    # Keep *.dist-info: openai (and others) read their own package metadata at
    # import time and fail with PackageNotFoundError without it.
    for pattern in ("__pycache__", "tests", "test"):
        for path in BUILD.rglob(pattern):
            if path.is_dir():
                shutil.rmtree(path, ignore_errors=True)
    for path in BUILD.rglob("*.pyi"):
        path.unlink()

    shutil.copytree(BACKEND / "app", BUILD / "app",
                    ignore=shutil.ignore_patterns("__pycache__"))
    shutil.copy(HERE / "lambda_function.py", BUILD / "lambda_function.py")
    data = BACKEND / "data"
    (BUILD / "data").mkdir()
    for name in ("guests.csv", "venue_tables.csv", "seating_plan.csv"):
        if (data / name).exists():
            shutil.copy(data / name, BUILD / "data" / name)

    ZIP.unlink(missing_ok=True)
    with zipfile.ZipFile(ZIP, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for path in sorted(BUILD.rglob("*")):
            if path.is_file():
                z.write(path, path.relative_to(BUILD).as_posix())

    unzipped = sum(p.stat().st_size for p in BUILD.rglob("*") if p.is_file())
    print(f"\nBuilt {ZIP}")
    print(f"  zipped:   {ZIP.stat().st_size / 1e6:.0f} MB (direct upload limit 50 MB)")
    print(f"  unzipped: {unzipped / 1e6:.0f} MB (Lambda limit 262 MB)")
    if ZIP.stat().st_size > 50 * 1024 * 1024:
        print("  Too big for direct upload: upload the zip to S3 and deploy from there.")


if __name__ == "__main__":
    main()