import argparse
import json
import sqlite3
import uuid
from pathlib import Path
from typing import Any

from psycopg.types.json import Jsonb

from app.database import get_connection
from app.repositories.layouts import LayoutRepository


def _upgrade_payload(payload: dict[str, Any]) -> dict[str, Any]:
    upgraded = dict(payload)
    metadata = dict(upgraded.get("metadata") or {})
    coordinate_space = metadata.get("coordinateSpace")
    if not coordinate_space:
        if metadata.get("scale") == "world-coordinates":
            metadata["coordinateSpace"] = "venue-units"
        else:
            metadata["coordinateSpace"] = "legacy-unverified"
            metadata["legacyCoordinateReview"] = True
    if metadata.get("coordinateSpace") in {"canvas-pixels", "legacy-unverified"}:
        metadata["legacyCoordinateReview"] = True
    metadata.setdefault("layoutVersion", 1)
    upgraded["metadata"] = metadata
    return upgraded


def _read_sqlite_layouts(database_path: Path) -> list[dict[str, Any]]:
    if not database_path.is_file():
        raise FileNotFoundError(f"SQLite database not found: {database_path}")
    with sqlite3.connect(f"file:{database_path.resolve().as_posix()}?mode=ro", uri=True) as source:
        tables = {
            row[0]
            for row in source.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table'"
            )
        }
        if "venue_layouts" not in tables:
            raise RuntimeError("The SQLite database has no venue_layouts table.")
        source.row_factory = sqlite3.Row
        rows = source.execute(
            "SELECT id, event_id, payload, created_at, updated_at FROM venue_layouts"
        ).fetchall()
    return [
        {
            "id": row["id"],
            "event_id": row["event_id"],
            "payload": _upgrade_payload(json.loads(row["payload"])),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }
        for row in rows
    ]


def _backup_sqlite(database_path: Path, backup_path: Path) -> None:
    if backup_path.exists():
        raise FileExistsError(f"Refusing to overwrite existing backup: {backup_path}")
    backup_path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(f"file:{database_path.resolve().as_posix()}?mode=ro", uri=True) as source:
        with sqlite3.connect(backup_path) as backup:
            source.backup(backup)


def migrate(database_path: Path, backup_path: Path) -> tuple[int, int]:
    records = _read_sqlite_layouts(database_path)
    for record in records:
        try:
            uuid.UUID(str(record["id"]))
            uuid.UUID(str(record["event_id"]))
        except (ValueError, TypeError, AttributeError) as error:
            raise RuntimeError(
                "Migration stopped: a layout or event ID is not a UUID."
            ) from error
    with get_connection() as connection:
        connection.execute("SELECT 1")
    _backup_sqlite(database_path, backup_path)
    LayoutRepository.initialize_schema()
    event_ids = [str(record["event_id"]) for record in records]

    with get_connection() as connection:
        if event_ids:
            existing_events = {
                row["id"]
                for row in connection.execute(
                    "SELECT id::text AS id FROM events WHERE id::text = ANY(%s)",
                    (event_ids,),
                ).fetchall()
            }
            missing_events = sorted(set(event_ids) - existing_events)
            if missing_events:
                raise RuntimeError(
                    "Migration stopped: SQLite layouts reference event IDs that are not "
                    "present in PostgreSQL. Resolve ownership/event mapping before retrying."
                )

        inserted = 0
        unchanged = 0
        for record in records:
            existing = connection.execute(
                """
                SELECT payload
                FROM venue_layouts
                WHERE event_id::text = %s
                """,
                (str(record["event_id"]),),
            ).fetchone()
            if existing is not None:
                if existing["payload"] != record["payload"]:
                    raise RuntimeError(
                        "Migration stopped: a PostgreSQL layout already exists with "
                        "different content. Reconcile it before retrying."
                    )
                unchanged += 1
                continue
            connection.execute(
                """
                INSERT INTO venue_layouts (id, event_id, payload, created_at, updated_at)
                VALUES (%s, %s, %s, %s::timestamptz, %s::timestamptz)
                """,
                (
                    record["id"],
                    record["event_id"],
                    Jsonb(record["payload"]),
                    record["created_at"],
                    record["updated_at"],
                ),
            )
            inserted += 1
    return inserted, unchanged


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Back up SQLite and copy venue layouts to the PostgreSQL event database."
    )
    parser.add_argument("--sqlite-path", required=True, type=Path)
    parser.add_argument("--backup-path", required=True, type=Path)
    args = parser.parse_args()
    inserted, unchanged = migrate(args.sqlite_path, args.backup_path)
    print(f"Copied {inserted} layouts; verified {unchanged} already-matching layouts.")
    print("The SQLite source was retained. Verify PostgreSQL layouts before retiring it.")


if __name__ == "__main__":
    main()
