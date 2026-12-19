from app.repositories.events import EventRepository
from app.schemas.events import EventResponse, EventWrite


class EventService:
    def __init__(self, repository: EventRepository | None = None):
        self.repository = repository or EventRepository()

    def create(self, organiser_id: str, event: EventWrite) -> EventResponse:
        return self.repository.create(organiser_id, event)

    def list_for_organiser(self, organiser_id: str) -> list[EventResponse]:
        return self.repository.list_for_organiser(organiser_id)

    def get(self, organiser_id: str, event_id: str) -> EventResponse | None:
        return self.repository.get(organiser_id, event_id)

    def update(
        self, organiser_id: str, event_id: str, event: EventWrite
    ) -> EventResponse | None:
        return self.repository.update(organiser_id, event_id, event)

    def delete(self, organiser_id: str, event_id: str) -> bool:
        return self.repository.delete(organiser_id, event_id)