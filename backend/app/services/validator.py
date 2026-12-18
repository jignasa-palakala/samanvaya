"""Check guest and venue CSV files, and find them safely inside backend/data."""
import csv
import os
import re
from pathlib import Path

# On AWS Lambda this is set to /tmp/data, the only writable folder.
DATA_DIR = Path(os.environ.get("SEATING_DATA_DIR")
                or Path(__file__).resolve().parents[2] / "data")


class DataError(ValueError):
    """A data file is missing or invalid."""


def resolve_data_file(name):
    """Files must live directly in backend/data; paths like ../x are refused."""
    if not name or Path(name).name != name:
        raise DataError(f"Invalid file name: {name!r}")
    path = DATA_DIR / name
    if not path.is_file():
        raise DataError(f"File not found in data folder: {name}")
    return path


def check_files(guest_file, venue_file):
    """Return the two paths, or raise DataError listing every problem."""
    guest_path, venue_path = resolve_data_file(guest_file), resolve_data_file(venue_file)
    _, guest_errors = validate_guest_file(guest_path)
    _, venue_errors = validate_venue_file(venue_path)
    if guest_errors or venue_errors:
        raise DataError("\n".join(
            [f"{guest_file}: {e}" for e in guest_errors]
            + [f"{venue_file}: {e}" for e in venue_errors]))
    return guest_path, venue_path


# Guest rules. Comparisons ignore case.
VALID_RSVP = {"confirmed", "pending", "declined"}
VALID_AGE_GROUPS = {"infant", "child", "teen", "adult", "senior"}
VALID_WHEELCHAIR = {"true", "false"}

# Special requirements: blank, or tags such as "vegetarian;near_exit".
TAG_PATTERN = re.compile(r"[a-z][a-z0-9_-]*", re.IGNORECASE)
PLACEHOLDERS = {"na", "none", "null", "nil", "nan", "true", "false"}

GUEST_REQUIRED_COLUMNS = ["guest_id", "name", "age_group", "wheelchair",
                    "rsvp_status", "special_requirements"]


def validate_guest_file(path):
    """Return (number of guest rows, list of error messages)."""
    errors = []
    seen_ids = {}
    count = 0

    with open(path, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        reader.fieldnames = [c.strip() for c in reader.fieldnames or []]
        missing = [c for c in GUEST_REQUIRED_COLUMNS if c not in reader.fieldnames]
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


# Venue rules. Comparisons ignore case.
VALID_STATUS = {"available", "reserved", "unavailable"}
VALID_BOOLEAN = {"true", "false"}

BOOLEAN_COLUMNS = ["wheelchair_accessible", "draught_zone", "near_stage"]
VENUE_REQUIRED_COLUMNS = ["table_id", "capacity", "table_status", *BOOLEAN_COLUMNS]


def validate_venue_file(path):
    """Return (number of table rows, list of error messages)."""
    errors = []
    seen_ids = {}
    count = 0

    with open(path, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        reader.fieldnames = [c.strip() for c in reader.fieldnames or []]
        missing = [c for c in VENUE_REQUIRED_COLUMNS if c not in reader.fieldnames]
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