import os
from typing import Any, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.models.schemas import DEFAULT_TIME_LIMIT, SeatingRequest, SeatingResponse
from app.services import seating_optimizer
from app.services.validator import VALID_RSVP, DataError, validate_guest_records

router = APIRouter()
lambda_router = APIRouter()

MAX_MESSAGES = 50  # keep the response readable when there are many problems
# Must stay below the Lambda timeout (120 s) after solver overhead.
MAX_TIME_LIMIT = float(os.getenv("SEATING_MAX_TIME_LIMIT", "100"))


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


class SeatingLambdaRequest(BaseModel):
    action: str
    event_id: str
    guests: Optional[list[dict[str, Any]]] = None
    tables: Optional[list[dict[str, Any]]] = None
    rsvp_update: Optional[dict[str, Any]] = None
    assignments: Optional[list[dict[str, Any]]] = None
    time_limit_seconds: Optional[float] = None


def _limit(messages: list[str]) -> list[str]:
    if len(messages) <= MAX_MESSAGES:
        return messages
    extra = len(messages) - MAX_MESSAGES
    return messages[:MAX_MESSAGES] + [f"…and {extra} more."]


def _validate_guests(payload: SeatingLambdaRequest) -> dict:
    errors, warnings = validate_guest_records(payload.guests or [])
    count = len(payload.guests or [])
    if errors:
        message = f"Found {len(errors)} problem(s) in {count} guest record(s)."
    else:
        message = f"All {count} guest records passed validation."
        if warnings:
            message += f" {len(warnings)} warning(s) to review."
    return {
        "ok": not errors,
        "action": payload.action,
        "message": message,
        "errors": _limit(errors),
        "warnings": _limit(warnings),
    }


def _update_rsvp(payload: SeatingLambdaRequest) -> dict:
    update = payload.rsvp_update or {}
    guest_id = str(update.get("guest_id") or "").strip()
    status = str(update.get("rsvp_status") or "").strip().lower()
    if status not in VALID_RSVP:
        raise HTTPException(
            422, f"Invalid RSVP status '{status}'. Use: {', '.join(sorted(VALID_RSVP))}.")
    guests = payload.guests or []
    if not any(str(g.get("guest_id")) == guest_id for g in guests):
        raise HTTPException(404, f"Guest {guest_id} was not found.")
    updated = [{**g, "rsvp_status": status} if str(g.get("guest_id")) == guest_id else g
               for g in guests]
    return {"ok": True, "action": payload.action,
            "message": f"RSVP for {guest_id} set to {status}.", "guests": updated}


def _generate_seating(payload: SeatingLambdaRequest) -> dict:
    limit = min(max(payload.time_limit_seconds or DEFAULT_TIME_LIMIT, 1), MAX_TIME_LIMIT)
    previous = {str(a.get("guest_id")): str(a.get("table_id"))
                for a in payload.assignments or []
                if a.get("guest_id") and a.get("table_id")} or None
    try:
        plan, seated, flags, summary = seating_optimizer.plan_from_records(
            payload.guests or [], payload.tables or [], previous, limit)
    except ValueError as error:
        return {"ok": False, "action": payload.action,
                "message": "Could not create a seating plan.", "errors": [str(error)]}
    declined = len(payload.guests or []) - len(seated)
    warnings = summary.get("warnings", [])
    message = f"Seated {len(seated)} guests at {len(set(plan.values()))} tables."
    if warnings:
        message += f" {len(warnings)} guest(s) could not get the table they need; see warnings."
    return {
        "ok": True,
        "action": payload.action,
        "message": message,
        "warnings": _limit(warnings),
        "assignments": [{"guest_id": g, "table_id": t} for g, t in sorted(plan.items())],
        "validation": flags,
        "summary": {**summary, "declined_guests": declined},
    }


def _validate_seating(payload: SeatingLambdaRequest) -> dict:
    try:
        flags, problems = seating_optimizer.check_records(
            payload.guests or [], payload.tables or [], payload.assignments or [])
    except ValueError as error:
        return {"ok": False, "action": payload.action,
                "message": "Could not check the seating plan.", "errors": [str(error)]}
    return {
        "ok": not problems,
        "action": payload.action,
        "message": "Seating plan passes every rule." if not problems
                   else f"Found {len(problems)} problem(s) in the seating plan.",
        "errors": _limit(problems),
        "validation": flags,
    }


ACTIONS = {
    "validate_guests": _validate_guests,
    "update_rsvp": _update_rsvp,
    "generate_seating": _generate_seating,
    "validate_seating": _validate_seating,
}


@lambda_router.post("/api/seating/lambda")
def run_seating_lambda(payload: SeatingLambdaRequest):
    handler = ACTIONS.get(payload.action)
    if handler is None:
        raise HTTPException(501, f"Action '{payload.action}' is not available yet.")
    return handler(payload)