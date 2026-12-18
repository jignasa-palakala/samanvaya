from fastapi import APIRouter, HTTPException

from app.models.schemas import FilesRequest, GuestsResponse, ValidateResponse
from app.services import validator
from app.services.seating_optimizer import read_csv

router = APIRouter()


@router.get("/guests", response_model=GuestsResponse)
def get_guests(guest_file: str = "guest.csv"):
    """Retrieve all guests."""
    try:
        guests = read_csv(validator.resolve_data_file(guest_file))
    except validator.DataError as e:
        raise HTTPException(404, str(e))
    return {"count": len(guests), "guests": guests}


@router.post("/validate", response_model=ValidateResponse)
def validate_data(request: FilesRequest):
    """Validate guest and venue data."""
    try:
        guest_path = validator.resolve_data_file(request.guest_file)
        venue_path = validator.resolve_data_file(request.venue_file)
    except validator.DataError as e:
        raise HTTPException(404, str(e))
    _, guest_errors = validator.validate_guest_file(guest_path)
    _, venue_errors = validator.validate_venue_file(venue_path)
    ok = not (guest_errors or venue_errors)
    return {"status": "success" if ok else "invalid",
            "guest_errors": guest_errors, "venue_errors": venue_errors}