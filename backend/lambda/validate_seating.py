#!/usr/bin/env python3
"""Validate venue tables. Usage: python validate_seating.py [path/to/venue_tables.csv]"""
import csv
import sys
from pathlib import Path

# backend/lambda/validate_seating.py -> backend/data/venue_tables.csv
DEFAULT_CSV = Path(__file__).resolve().parent.parent / "data" / "venue_tables.csv"

# Adjust these to match your data. Comparisons ignore case.
VALID_STATUS = {"available", "reserved", "unavailable"}
VALID_BOOLEAN = {"true", "false"}

BOOLEAN_COLUMNS = ["wheelchair_accessible", "draught_zone", "near_stage"]
REQUIRED_COLUMNS = ["table_id", "capacity", "table_status", *BOOLEAN_COLUMNS]


def validate(path):
    """Return (number of table rows, list of error messages)."""
    errors = []
    seen_ids = {}
    count = 0

    with open(path, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        reader.fieldnames = [c.strip() for c in reader.fieldnames or []]
        missing = [c for c in REQUIRED_COLUMNS if c not in reader.fieldnames]
        if missing:
            return 0, [f"Missing columns: {', '.join(missing)}"]

        for row in reader:
            count += 1
            line = reader.line_num

            if None in row or None in row.values():
                errors.append(f"Line {line}: wrong number of fields")
                continue

            values = {k: v.strip() for k, v in row.items()}
            table_id = values["table_id"]
            where = f"Line {line} ({table_id or 'no ID'})"

            if not table_id:
                errors.append(f"{where}: missing table_id")
            elif table_id.upper() in seen_ids:
                errors.append(f"{where}: duplicate table_id, first seen on "
                              f"line {seen_ids[table_id.upper()]}")
            else:
                seen_ids[table_id.upper()] = line

            try:
                positive = int(values["capacity"]) > 0
            except ValueError:
                positive = False
            if not positive:
                errors.append(f"{where}: capacity must be a positive whole "
                              f"number, got '{values['capacity']}'")

            if values["table_status"].lower() not in VALID_STATUS:
                errors.append(f"{where}: invalid table_status "
                              f"'{values['table_status']}' (expected one of: "
                              f"{', '.join(sorted(VALID_STATUS))})")

            for column in BOOLEAN_COLUMNS:
                if values[column].lower() not in VALID_BOOLEAN:
                    errors.append(f"{where}: invalid {column} "
                                  f"'{values[column]}' (expected TRUE or FALSE)")

    if count == 0:
        errors.append("No table rows found")
    return count, errors


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_CSV
    try:
        count, errors = validate(path)
    except (OSError, UnicodeDecodeError, csv.Error) as e:
        print(f"Could not read {path}: {e}", file=sys.stderr)
        return 2

    for error in errors:
        print(error)
    if errors:
        print(f"\nFAILED: {len(errors)} error(s) in {count} table row(s)")
        return 1
    print(f"PASSED: {count} table row(s) are valid")
    return 0


if __name__ == "__main__":
    sys.exit(main())