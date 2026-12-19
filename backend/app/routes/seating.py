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
import importlib.util
from pathlib import Path
from typing import Any, Optional
from fastapi import APIRouter
from pydantic import BaseModel

lambda_router = APIRouter()

class SeatingLambdaRequest(BaseModel):
    action: str
    event_id: str
    guests: Optional[list[dict[str, Any]]] = None
    tables: Optional[list[dict[str, Any]]] = None
    rsvp_update: Optional[dict[str, Any]] = None
    assignments: Optional[list[dict[str, Any]]] = None

@lambda_router.post("/api/seating/lambda")
def run_seating_lambda(payload: SeatingLambdaRequest):
    path = Path(__file__).resolve().parents[2] / "lambda" / "lambda_function.py"
    spec = importlib.util.spec_from_file_location("lambda_fn", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.lambda_handler(payload.model_dump(), None)