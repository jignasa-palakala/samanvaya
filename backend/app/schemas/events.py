from datetime import date, datetime, time
from enum import StrEnum
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, Field, model_validator


class EventType(StrEnum):
    WEDDING = "Wedding"
    RECEPTION = "Reception"
    ENGAGEMENT = "Engagement"
    SANGEET = "Sangeet"
    MEHENDI = "Mehendi"
    HALDI = "Haldi"
    OTHER = "Other"


class VenueSetting(StrEnum):
    INDOOR = "Indoor"
    OUTDOOR = "Outdoor"


class SeatingPreference(StrEnum):
    ROUND = "Round"
    LONG = "Long"
    MIXED = "Mixed"
    UNDECIDED = "Undecided"


class EventWrite(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    event_type: EventType
    host_names: str = Field(min_length=2, max_length=200)
    description: str = Field(default="", max_length=1200)
    event_date: date
    start_time: time
    end_time: time
    timezone: str = Field(default="Asia/Kolkata", min_length=1, max_length=100)
    venue_name: str = Field(min_length=2, max_length=160)
    venue_address: str = Field(min_length=3, max_length=500)
    venue_setting: VenueSetting
    venue_length: float = Field(gt=0, le=100000)
    venue_width: float = Field(gt=0, le=100000)
    venue_unit: str = Field(pattern=r"^(feet|metres)$")
    venue_capacity: int = Field(ge=1, le=100000)
    expected_guest_count: int = Field(ge=1, le=50000)
    seating_preference: SeatingPreference = SeatingPreference.UNDECIDED
    preferred_table_capacity: int = Field(default=10, ge=1, le=100)
    dining_requirements: str = Field(default="", max_length=1200)
    accessibility_requirements: str = Field(default="", max_length=1200)
    vip_seating_requirements: str = Field(default="", max_length=1200)
    family_considerations: str = Field(default="", max_length=1200)
    additional_notes: str = Field(default="", max_length=2000)

    @model_validator(mode="after")
    def validate_date_time_and_capacity(self):
        try:
            event_tz = ZoneInfo(self.timezone)
        except ZoneInfoNotFoundError as error:
            raise ValueError("Choose a valid timezone.") from error

        today = datetime.now(event_tz).date()
        if self.event_date < today:
            raise ValueError("Event date cannot be in the past.")
        if self.end_time <= self.start_time:
            raise ValueError("End time must be later than start time.")
        if self.expected_guest_count > self.venue_capacity:
            raise ValueError("Expected guests cannot exceed venue capacity.")
        return self


class EventResponse(EventWrite):
    model_config = ConfigDict(from_attributes=True)

    id: str
    organiser_id: str
    created_at: datetime
    updated_at: datetime