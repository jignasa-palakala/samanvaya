from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from app.models.auth import AuthUser
from app.repositories.layouts import LayoutRepository
from app.routes.auth import get_current_user
from app.routes.events import get_event_service
from app.services.events import EventService
from app.schemas.layouts import (
    LayoutGenerationRequest,
    LayoutResponse,
    LayoutWrite,
)
from app.services.layouts import LayoutGenerationService

router = APIRouter(prefix="/api/events", tags=["venue-layouts"])
CurrentUser = Annotated[AuthUser, Depends(get_current_user)]


def verify_event_owner(event_id: UUID, user: AuthUser, event_service: EventService) -> str:
    event = event_service.get(user.id, str(event_id))
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found.")
    return str(event_id)


@router.get("/{event_id}/layout", response_model=LayoutResponse)
def get_layout(
    event_id: UUID,
    user: CurrentUser,
    event_service: Annotated[EventService, Depends(get_event_service)],
) -> LayoutResponse:
    verify_event_owner(event_id, user, event_service)
    layout = LayoutRepository().get(str(event_id))
    if layout is None:
        raise HTTPException(status_code=404, detail="Saved layout not found.")
    return layout


@router.get("/{event_id}/venue")
def get_venue(
    event_id: UUID,
    user: CurrentUser,
    event_service: Annotated[EventService, Depends(get_event_service)],
) -> dict:
    event = verify_event_owner(event_id, user, event_service)
    layout = LayoutRepository().get(str(event_id))
    if layout is not None:
        return layout.venue
    wedding_event = event_service.get(user.id, str(event_id))
    return {
        "name": wedding_event.venue_name,
        "length": wedding_event.venue_length,
        "width": wedding_event.venue_width,
        "unit": wedding_event.venue_unit,
        "venueType": wedding_event.venue_setting,
    }


@router.put("/{event_id}/venue")
def save_venue(
    event_id: UUID,
    payload: dict,
    user: CurrentUser,
    event_service: Annotated[EventService, Depends(get_event_service)],
) -> dict:
    verify_event_owner(event_id, user, event_service)
    repository = LayoutRepository()
    existing = repository.get(str(event_id))
    layout_payload = LayoutWrite(
        venue=payload,
        objects=existing.objects if existing is not None else [],
        metadata={"source": "venue-config", **(existing.metadata if existing is not None else {})},
    )
    saved = LayoutRepository().save(str(event_id), layout_payload)
    return saved.venue


@router.put("/{event_id}/layout", response_model=LayoutResponse)
def save_layout(
    event_id: UUID,
    payload: LayoutWrite,
    user: CurrentUser,
    event_service: Annotated[EventService, Depends(get_event_service)],
) -> LayoutResponse:
    verify_event_owner(event_id, user, event_service)
    return LayoutRepository().save(str(event_id), payload)


@router.post("/{event_id}/venue/generate-layout")
def generate_layout(
    event_id: UUID,
    payload: LayoutGenerationRequest,
    user: CurrentUser,
    event_service: Annotated[EventService, Depends(get_event_service)],
) -> dict:
    verify_event_owner(event_id, user, event_service)
    return LayoutGenerationService().generate(str(event_id), payload)


@router.post("/{event_id}/venue/validate")
def validate_layout(
    event_id: UUID,
    payload: dict,
    user: CurrentUser,
    event_service: Annotated[EventService, Depends(get_event_service)],
) -> dict:
    verify_event_owner(event_id, user, event_service)
    objects = payload.get("objects", [])
    venue = payload.get("venue", {})
    width = float(venue.get("length", 0))
    height = float(venue.get("width", 0))
    warnings = []
    for item in objects:
        if (item.get("x", 0) < 0 or item.get("y", 0) < 0
                or item.get("x", 0) + item.get("width", 0) > width
                or item.get("y", 0) + item.get("height", 0) > height):
            warnings.append({"level": "error", "title": "Object outside venue", "detail": item.get("name", "Object") + " is outside the venue boundary."})
    for index, first in enumerate(objects):
        for second in objects[index + 1:]:
            if first.get("type") == "walkway" or second.get("type") == "walkway":
                continue
            overlap = (first.get("x", 0) < second.get("x", 0) + second.get("width", 0)
                       and first.get("x", 0) + first.get("width", 0) > second.get("x", 0)
                       and first.get("y", 0) < second.get("y", 0) + second.get("height", 0)
                       and first.get("y", 0) + first.get("height", 0) > second.get("y", 0))
            if overlap:
                warnings.append({"level": "warning", "title": "Furniture overlap", "detail": first.get("name", "Object") + " overlaps " + second.get("name", "another object") + "."})
    if not any(item.get("type") == "entrance" for item in objects):
        warnings.append({"level": "warning", "title": "Entrance not placed", "detail": "Add a clear main entrance."})
    if not any(item.get("type") == "exit" for item in objects):
        warnings.append({"level": "warning", "title": "Exit not placed", "detail": "Add a clear exit."})
    if not warnings:
        warnings.append({"level": "warning", "title": "Layout looks clear", "detail": "No major boundary or overlap issues were detected."})
    return {"event_id": str(event_id), "warnings": warnings}
