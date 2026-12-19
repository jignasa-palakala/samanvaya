from fastapi import APIRouter, HTTPException

from app.models.schemas import SeatingRequest, SeatingResponse
from app.services import seating_optimizer
from app.services.validator import DataError

router = APIRouter()


@router.post("/generate-seating", response_model=SeatingResponse)
def generate_seating(request: SeatingRequest):
    """Generate a seating arrangement."""
    try:
        plan, flags, summary = seating_optimizer.generate_seating(
            request.guest_file, request.venue_file,
            request.separate, request.time_limit_seconds)
    except DataError as e:
        raise HTTPException(422, str(e))
    except ValueError as e:
        raise HTTPException(409, str(e))
    return {"assignments": [{"guest_id": g, "table_id": t}
                            for g, t in sorted(plan.items())],
            "validation": flags, "summary": summary}