import json
import sqlite3
from pathlib import Path

import pytest

from app.repositories import layouts as layouts_repository
from app.schemas.layouts import LayoutWrite
from scripts.migrate_venue_layouts import _backup_sqlite, _read_sqlite_layouts, _upgrade_payload


def create_layout_database(path: Path, payload: dict) -> None:
    with sqlite3.connect(path) as connection:
        connection.executescript(
            """
            CREATE TABLE events (id TEXT PRIMARY KEY);
            CREATE TABLE venue_layouts (
                id TEXT PRIMARY KEY,
                event_id TEXT NOT NULL,
                payload TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """
        )
        connection.execute("INSERT INTO events (id) VALUES (?)", ("event-id",))
        connection.execute(
            """
            INSERT INTO venue_layouts (id, event_id, payload, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            ("layout-id", "event-id", json.dumps(payload), "2026-01-01T00:00:00+00:00", "2026-01-01T00:00:00+00:00"),
        )


def test_legacy_coordinate_payload_is_preserved_and_flagged(tmp_path):
    source = tmp_path / "source.sqlite3"
    payload = {
        "venue": {"name": "Hall", "length": 120, "width": 90, "unit": "feet"},
        "objects": [{"x": 300, "y": 240, "width": 100, "height": 100}],
        "metadata": {"zoom": 0.9},
    }
    create_layout_database(source, payload)

    record = _read_sqlite_layouts(source)[0]

    assert record["payload"]["objects"] == payload["objects"]
    assert record["payload"]["metadata"]["coordinateSpace"] == "legacy-unverified"
    assert record["payload"]["metadata"]["legacyCoordinateReview"] is True
    assert record["payload"]["metadata"]["layoutVersion"] == 1


def test_world_coordinate_payload_is_versioned_without_rescaling():
    payload = {
        "objects": [{"x": 12, "y": 8, "width": 3, "height": 2}],
        "metadata": {"scale": "world-coordinates"},
    }

    upgraded = _upgrade_payload(payload)

    assert upgraded["objects"] == payload["objects"]
    assert upgraded["metadata"]["coordinateSpace"] == "venue-units"
    assert upgraded["metadata"]["layoutVersion"] == 1
    assert "legacyCoordinateReview" not in upgraded["metadata"]


def test_backup_keeps_sqlite_source_and_refuses_overwrite(tmp_path):
    source = tmp_path / "source.sqlite3"
    backup = tmp_path / "source.backup.sqlite3"
    create_layout_database(source, {"objects": [], "venue": {}, "metadata": {}})

    _backup_sqlite(source, backup)

    with sqlite3.connect(source) as source_connection:
        assert source_connection.execute("SELECT COUNT(*) FROM venue_layouts").fetchone()[0] == 1
    with sqlite3.connect(backup) as backup_connection:
        assert backup_connection.execute("SELECT COUNT(*) FROM venue_layouts").fetchone()[0] == 1
    with pytest.raises(FileExistsError):
        _backup_sqlite(source, backup)


def test_postgres_layout_repository_round_trips_units_and_metadata(monkeypatch):
    class Result:
        def __init__(self, row):
            self.row = row

        def fetchone(self):
            return self.row

    class MemoryPostgres:
        def __init__(self):
            self.row = None

        def execute(self, query, params=()):
            if query.lstrip().startswith("INSERT INTO venue_layouts"):
                payload = params[2].obj
                if self.row is None:
                    self.row = {
                        "id": params[0],
                        "event_id": params[1],
                        "payload": payload,
                        "created_at": params[3],
                        "updated_at": params[4],
                    }
                else:
                    self.row["payload"] = payload
                    self.row["updated_at"] = params[4]
            elif query.lstrip().startswith("SELECT * FROM venue_layouts"):
                return Result(self.row)
            return Result(None)

    connection = MemoryPostgres()

    class ConnectionContext:
        def __enter__(self):
            return connection

        def __exit__(self, exc_type, exc_value, traceback):
            return False

    monkeypatch.setattr(layouts_repository, "get_connection", ConnectionContext)
    repository = layouts_repository.LayoutRepository()
    payload = LayoutWrite(
        venue={"name": "Hall", "length": 120, "width": 90, "unit": "feet"},
        objects=[{
            "id": "table-1", "type": "round_table", "name": "Table 1",
            "category": "Dining", "x": 12, "y": 15, "width": 6, "height": 6,
            "unit": "feet",
        }],
        metadata={"layoutVersion": 2, "coordinateSpace": "venue-units"},
    )

    saved = repository.save("00000000-0000-0000-0000-000000000001", payload)
    loaded = repository.get("00000000-0000-0000-0000-000000000001")

    assert loaded is not None
    assert saved.venue == loaded.venue == payload.venue
    assert loaded.objects == payload.objects
    assert loaded.metadata["layoutVersion"] == 2
    assert loaded.objects[0]["unit"] == "feet"
