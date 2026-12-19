from fastapi import APIRouter, HTTPException

from app.models.schemas import RsvpRequest, RsvpResponse
from app.services import rsvp_service
from app.services.validator import DataError

router = APIRouter()


@router.put("/update-rsvp", response_model=RsvpResponse)
def update_rsvp(request: RsvpRequest):
    """Update an RSVP and re-optimize, moving as few guests as possible."""
    try:
        plan, flags, summary, moved = rsvp_service.update_and_reseat(
            request.guest_file, request.venue_file, request.guest_id,
            request.rsvp_status, request.separate, request.time_limit_seconds)
    except rsvp_service.GuestNotFound as e:
        raise HTTPException(404, str(e))
    except DataError as e:
        raise HTTPException(422, str(e))
    except ValueError as e:
        raise HTTPException(409, str(e))
    return {"assignments": [{"guest_id": g, "table_id": t}
                            for g, t in sorted(plan.items())],
            "validation": flags, "summary": summary,
            "guest_id": request.guest_id,
            "rsvp_status": request.rsvp_status, "moved": moved}