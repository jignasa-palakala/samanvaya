"""Request and response models for the API."""
import os
from typing import Literal

from pydantic import BaseModel, Field, field_validator

# Lambda can set SEATING_TIME_LIMIT lower than the gateway timeout.
DEFAULT_TIME_LIMIT = float(os.environ.get("SEATING_TIME_LIMIT", "60"))

RsvpStatus = Literal["confirmed", "pending", "declined"]


class FilesRequest(BaseModel):
    guest_file: str = "guests.csv"
    venue_file: str = "venue_tables.csv"


class SeatingRequest(FilesRequest):
    # Extra pairs that must not share a table, e.g. [["G001", "G025"]].
    separate: list[list[str]] = []
    time_limit_seconds: float = Field(DEFAULT_TIME_LIMIT, gt=0, le=300)

    @field_validator("separate")
    @classmethod
    def pairs_only(cls, pairs):
        if any(len(p) != 2 for p in pairs):
            raise ValueError("each separation must be a pair of guest IDs")
        return pairs


class RsvpRequest(SeatingRequest):
    guest_id: str
    rsvp_status: RsvpStatus

    @field_validator("rsvp_status", mode="before")
    @classmethod
    def lowercase(cls, value):
        return value.strip().lower() if isinstance(value, str) else value


class Assignment(BaseModel):
    guest_id: str
    table_id: str


class Validation(BaseModel):
    capacity: bool
    accessibility: bool
    draught: bool
    separation: bool


class Guest(BaseModel):
    guest_id: str
    name: str = ""
    family_id: str = ""
    age_group: str = ""
    wheelchair: str = ""
    rsvp_status: str = ""
    preferred_group: str = ""
    special_requirements: str = ""
    avoid_guest_ids: str = ""
    table_preference: str = ""
    priority: str = ""
    existing_table_id: str = ""


class GuestsResponse(BaseModel):
    status: str = "success"
    count: int
    guests: list[Guest]


class ValidateResponse(BaseModel):
    status: str
    guest_errors: list[str]
    venue_errors: list[str]


class SeatingResponse(BaseModel):
    status: str = "success"
    assignments: list[Assignment]
    validation: Validation
    summary: dict


class Move(BaseModel):
    guest_id: str
    from_table: str
    to_table: str


class RsvpResponse(SeatingResponse):
    guest_id: str
    rsvp_status: str
    moved: list[Move]