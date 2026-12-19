from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from app.models.auth import AuthUser
from app.repositories.layouts import LayoutRepository
from app.routes.auth import get_current_user
from app.routes.events import get_event_service
from app.services.events import EventService
from app.schemas.layouts import (
    GeneratedLayoutResponse,
    LayoutGenerationRequest,
    LayoutResponse,
    LayoutValidationRequest,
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


@router.post(
    "/{event_id}/venue/generate-layout",
    response_model=GeneratedLayoutResponse,
)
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
    payload: LayoutValidationRequest,
    user: CurrentUser,
    event_service: Annotated[EventService, Depends(get_event_service)],
) -> dict:
    verify_event_owner(event_id, user, event_service)
    result = LayoutGenerationService.validate(payload.model_dump(mode="json"))
    return {"event_id": str(event_id), **result}
