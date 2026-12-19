from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.models.auth import AuthUser
from app.routes.auth import get_current_user
from app.schemas.events import EventResponse, EventWrite
from app.services.events import EventService

router = APIRouter(prefix="/api/events", tags=["events"])
CurrentUser = Annotated[AuthUser, Depends(get_current_user)]


def get_event_service() -> EventService:
    return EventService()


EventServiceDependency = Annotated[EventService, Depends(get_event_service)]


@router.post("", response_model=EventResponse, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventWrite,
    user: CurrentUser,
    event_service: EventServiceDependency,
) -> EventResponse:
    return event_service.create(user.id, payload)


@router.get("", response_model=list[EventResponse])
def list_events(
    user: CurrentUser,
    event_service: EventServiceDependency,
) -> list[EventResponse]:
    return event_service.list_for_organiser(user.id)


@router.get("/{event_id}", response_model=EventResponse)
def get_event(
    event_id: UUID,
    user: CurrentUser,
    event_service: EventServiceDependency,
) -> EventResponse:
    event = event_service.get(user.id, str(event_id))
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found.")
    return event


@router.put("/{event_id}", response_model=EventResponse)
def update_event(
    event_id: UUID,
    payload: EventWrite,
    user: CurrentUser,
    event_service: EventServiceDependency,
) -> EventResponse:
    event = event_service.update(user.id, str(event_id), payload)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found.")
    return event


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(
    event_id: UUID,
    user: CurrentUser,
    event_service: EventServiceDependency,
) -> Response:
    if not event_service.delete(user.id, str(event_id)):
        raise HTTPException(status_code=404, detail="Event not found.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)