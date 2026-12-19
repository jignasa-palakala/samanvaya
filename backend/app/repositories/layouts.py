import json
import uuid
from datetime import datetime, timezone

from psycopg.types.json import Jsonb

from app.database import get_connection
from app.schemas.layouts import LayoutResponse, LayoutWrite


class LayoutRepository:
    def __init__(self):
        self.initialize_schema()

    @staticmethod
    def initialize_schema() -> None:
        with get_connection() as connection:
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS venue_layouts (
                    id UUID PRIMARY KEY,
                    event_id UUID NOT NULL UNIQUE
                        REFERENCES events(id) ON DELETE CASCADE,
                    payload JSONB NOT NULL,
                    created_at TIMESTAMPTZ NOT NULL,
                    updated_at TIMESTAMPTZ NOT NULL
                )
                """
            )

    @staticmethod
    def _to_layout(row: dict) -> LayoutResponse:
        payload = row["payload"]
        if isinstance(payload, str):
            payload = json.loads(payload)
        payload.update({
            "event_id": str(row["event_id"]),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        })
        return LayoutResponse.model_validate(payload)

    def get(self, event_id: str) -> LayoutResponse | None:
        with get_connection() as connection:
            row = connection.execute(
                "SELECT * FROM venue_layouts WHERE event_id = %s", (event_id,)
            ).fetchone()
        return self._to_layout(row) if row is not None else None

    def save(self, event_id: str, layout: LayoutWrite) -> LayoutResponse:
        timestamp = datetime.now(timezone.utc)
        payload = layout.model_dump(mode="json")
        with get_connection() as connection:
            connection.execute(
                """
                INSERT INTO venue_layouts (
                    id, event_id, payload, created_at, updated_at
                ) VALUES (%s, %s, %s, %s, %s)
                ON CONFLICT (event_id) DO UPDATE
                SET payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at
                """,
                (
                    str(uuid.uuid4()),
                    event_id,
                    Jsonb(payload),
                    timestamp,
                    timestamp,
                ),
            )
        saved = self.get(event_id)
        if saved is None:
            raise RuntimeError("Layout save completed but the saved layout could not be read.")
        return saved
