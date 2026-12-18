import json
import os
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

from app.schemas.events import EventResponse, EventWrite


class EventRepository:
    def __init__(self, database_path: str | None = None):
        default_path = Path(__file__).resolve().parents[2] / "data" / "auth.sqlite3"
        self.database_path = Path(
            database_path or os.getenv("AUTH_DATABASE_PATH", str(default_path))
        )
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
                CREATE TABLE IF NOT EXISTS events (
                    id TEXT PRIMARY KEY,
                    organiser_id TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
                    event_date TEXT NOT NULL,
                    payload TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            connection.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_events_organiser_date
                ON events (organiser_id, event_date, created_at)
                """
            )

    @staticmethod
    def _to_event(row: sqlite3.Row) -> EventResponse:
        payload = json.loads(row["payload"])
        payload.update(
            {
                "id": row["id"],
                "organiser_id": row["organiser_id"],
                "created_at": row["created_at"],
                "updated_at": row["updated_at"],
            }
        )
        return EventResponse.model_validate(payload)

    def create(self, organiser_id: str, event: EventWrite) -> EventResponse:
        event_id = str(uuid.uuid4())
        timestamp = datetime.now(timezone.utc)
        payload = event.model_dump(mode="json")
        with self._connection() as connection:
            connection.execute(
                """
                INSERT INTO events (
                    id, organiser_id, event_date, payload, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    event_id,
                    organiser_id,
                    event.event_date.isoformat(),
                    json.dumps(payload, separators=(",", ":"), ensure_ascii=True),
                    timestamp.isoformat(),
                    timestamp.isoformat(),
                ),
            )
        return self.get(organiser_id, event_id)

    def list_for_organiser(self, organiser_id: str) -> list[EventResponse]:
        with self._connection() as connection:
            rows = connection.execute(
                """
                SELECT * FROM events
                WHERE organiser_id = ?
                ORDER BY event_date ASC, created_at ASC
                """,
                (organiser_id,),
            ).fetchall()
        return [self._to_event(row) for row in rows]

    def get(self, organiser_id: str, event_id: str) -> EventResponse | None:
        with self._connection() as connection:
            row = connection.execute(
                "SELECT * FROM events WHERE id = ? AND organiser_id = ?",
                (event_id, organiser_id),
            ).fetchone()
        return self._to_event(row) if row is not None else None

    def update(
        self, organiser_id: str, event_id: str, event: EventWrite
    ) -> EventResponse | None:
        timestamp = datetime.now(timezone.utc).isoformat()
        payload = event.model_dump(mode="json")
        with self._connection() as connection:
            result = connection.execute(
                """
                UPDATE events
                SET event_date = ?, payload = ?, updated_at = ?
                WHERE id = ? AND organiser_id = ?
                """,
                (
                    event.event_date.isoformat(),
                    json.dumps(payload, separators=(",", ":"), ensure_ascii=True),
                    timestamp,
                    event_id,
                    organiser_id,
                ),
            )
            if result.rowcount == 0:
                return None
        return self.get(organiser_id, event_id)

    def delete(self, organiser_id: str, event_id: str) -> bool:
        with self._connection() as connection:
            result = connection.execute(
                "DELETE FROM events WHERE id = ? AND organiser_id = ?",
                (event_id, organiser_id),
            )
        return result.rowcount > 0