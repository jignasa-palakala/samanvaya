from app.database import get_connection
from app.schemas.events import EventResponse, EventWrite

# Column names come from the EventWrite model itself, so the table and the
# schema cannot drift apart. These are trusted names, never user input.
FIELDS = tuple(EventWrite.model_fields)


class EventRepository:
    """Stores events in PostgreSQL (DATABASE_URL). Table: see schema.sql."""

    @staticmethod
    def _to_event(row: dict) -> EventResponse:
        data = dict(row)
        data["id"] = str(data["id"])
        data["organiser_id"] = str(data["organiser_id"])
        return EventResponse.model_validate(data)

    @staticmethod
    def _values(event: EventWrite) -> dict:
        # mode="json" turns dates, times and enums into plain strings,
        # which PostgreSQL casts to the column types.
        return event.model_dump(mode="json")

    def create(self, organiser_id: str, event: EventWrite) -> EventResponse:
        columns = ", ".join(FIELDS)
        placeholders = ", ".join(f"%({name})s" for name in FIELDS)
        params = {**self._values(event), "organiser_id": organiser_id}
        with get_connection() as connection:
            row = connection.execute(
                f"""
                INSERT INTO events (organiser_id, {columns})
                VALUES (%(organiser_id)s, {placeholders})
                RETURNING *
                """,
                params,
            ).fetchone()
        return self._to_event(row)

    def list_for_organiser(self, organiser_id: str) -> list[EventResponse]:
        with get_connection() as connection:
            rows = connection.execute(
                """
                SELECT * FROM events
                WHERE organiser_id = %s
                ORDER BY event_date ASC, created_at ASC
                """,
                (organiser_id,),
            ).fetchall()
        return [self._to_event(row) for row in rows]

    def get(self, organiser_id: str, event_id: str) -> EventResponse | None:
        with get_connection() as connection:
            row = connection.execute(
                "SELECT * FROM events WHERE id = %s AND organiser_id = %s",
                (event_id, organiser_id),
            ).fetchone()
        return self._to_event(row) if row is not None else None

    def update(
        self, organiser_id: str, event_id: str, event: EventWrite
    ) -> EventResponse | None:
        assignments = ", ".join(f"{name} = %({name})s" for name in FIELDS)
        params = {
            **self._values(event),
            "event_id": event_id,
            "organiser_id": organiser_id,
        }
        with get_connection() as connection:
            row = connection.execute(
                f"""
                UPDATE events
                SET {assignments}, updated_at = now()
                WHERE id = %(event_id)s AND organiser_id = %(organiser_id)s
                RETURNING *
                """,
                params,
            ).fetchone()
        return self._to_event(row) if row is not None else None

    def delete(self, organiser_id: str, event_id: str) -> bool:
        with get_connection() as connection:
            result = connection.execute(
                "DELETE FROM events WHERE id = %s AND organiser_id = %s",
                (event_id, organiser_id),
            )
        return result.rowcount > 0