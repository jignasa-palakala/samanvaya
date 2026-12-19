import json
import os
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

from app.schemas.layouts import LayoutResponse, LayoutWrite


class LayoutRepository:
    def __init__(self, database_path: str | None = None):
        default_path = Path(__file__).resolve().parents[2] / "data" / "auth.sqlite3"
        self.database_path = Path(database_path or os.getenv("AUTH_DATABASE_PATH", str(default_path)))
        self.database_path.parent.mkdir(parents=True, exist_ok=True)
        self._initialize_database()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.database_path, timeout=10)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        return connection

    @contextmanager
    def _connection(self) -> Iterator[sqlite3.Connection]:
        connection = self._connect()
        try:
            with connection:
                yield connection
        finally:
            connection.close()

    def _initialize_database(self) -> None:
        with self._connection() as connection:
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS venue_layouts (
                    id TEXT PRIMARY KEY,
                    event_id TEXT NOT NULL UNIQUE
                        REFERENCES events(id) ON DELETE CASCADE,
                    payload TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )

    @staticmethod
    def _to_layout(row: sqlite3.Row) -> LayoutResponse:
        payload = json.loads(row["payload"])
        payload.update({
            "event_id": row["event_id"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        })
        return LayoutResponse.model_validate(payload)

    def get(self, event_id: str) -> LayoutResponse | None:
        with self._connection() as connection:
            row = connection.execute(
                "SELECT * FROM venue_layouts WHERE event_id = ?", (event_id,)
            ).fetchone()
        return self._to_layout(row) if row is not None else None

    def save(self, event_id: str, layout: LayoutWrite) -> LayoutResponse:
        timestamp = datetime.now(timezone.utc)
        payload = layout.model_dump(mode="json")
        with self._connection() as connection:
            existing = connection.execute(
                "SELECT id, created_at FROM venue_layouts WHERE event_id = ?", (event_id,)
            ).fetchone()
            if existing is None:
                connection.execute(
                    """
                    INSERT INTO venue_layouts (
                        id, event_id, payload, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?)
                    """,
                    (
                        str(uuid.uuid4()),
                        event_id,
                        json.dumps(payload, separators=(",", ":"), ensure_ascii=True),
                        timestamp.isoformat(),
                        timestamp.isoformat(),
                    ),
                )
            else:
                connection.execute(
                    """
                    UPDATE venue_layouts
                    SET payload = ?, updated_at = ?
                    WHERE event_id = ?
                    """,
                    (
                        json.dumps(payload, separators=(",", ":"), ensure_ascii=True),
                        timestamp.isoformat(),
                        event_id,
                    ),
                )
        return self.get(event_id)
