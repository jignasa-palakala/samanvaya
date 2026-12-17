#!/usr/bin/env python3
"""Validate a guest list CSV. Usage: python validate_guests.py [path/to/guest.csv]"""
import csv
import re
import sys
from pathlib import Path


# backend/lambda/validate_guests.py -> backend/data/guest.csv
DEFAULT_CSV = Path(__file__).resolve().parent.parent / "data" / "guest.csv"

# Adjust these to match your data. Comparisons ignore case.
VALID_RSVP = {"confirmed", "pending", "declined"}
VALID_AGE_GROUPS = {"infant", "child", "teen", "adult", "senior"}
VALID_WHEELCHAIR = {"true", "false"}

# Special requirements: blank, or tags such as "vegetarian;near_exit".
TAG_PATTERN = re.compile(r"[a-z][a-z0-9_-]*", re.IGNORECASE)
PLACEHOLDERS = {"na", "none", "null", "nil", "nan", "true", "false"}

REQUIRED_COLUMNS = ["guest_id", "name", "age_group", "wheelchair",
                    "rsvp_status", "special_requirements"]


def validate(path):
    """Return (number of guest rows, list of error messages)."""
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
            guest_id = values["guest_id"]
            where = f"Line {line} ({guest_id or 'no ID'})"

            if not guest_id:
                errors.append(f"{where}: missing guest_id")
            elif guest_id.upper() in seen_ids:
                errors.append(f"{where}: duplicate guest_id, first seen on "
                              f"line {seen_ids[guest_id.upper()]}")
            else:
                seen_ids[guest_id.upper()] = line

            if not values["name"]:
                errors.append(f"{where}: missing name")

            for column, allowed in (("rsvp_status", VALID_RSVP),
                                    ("age_group", VALID_AGE_GROUPS),
                                    ("wheelchair", VALID_WHEELCHAIR)):
                if values[column].lower() not in allowed:
                    errors.append(f"{where}: invalid {column} "
                                  f"'{values[column]}' (expected one of: "
                                  f"{', '.join(sorted(allowed))})")

            special = values["special_requirements"]
            if special:
                for tag in (t.strip() for t in special.split(";")):
                    if (not TAG_PATTERN.fullmatch(tag)
                            or tag.lower() in PLACEHOLDERS):
                        errors.append(f"{where}: invalid special_requirements "
                                      f"'{special}'")
                        break

    if count == 0:
        errors.append("No guest rows found")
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
        print(f"\nFAILED: {len(errors)} error(s) in {count} guest row(s)")
        return 1
    print(f"PASSED: {count} guest row(s) are valid")
    return 0


if __name__ == "__main__":
    sys.exit(main())