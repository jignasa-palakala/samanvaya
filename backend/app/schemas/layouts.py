from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class LayoutWrite(BaseModel):
    venue: dict[str, Any] = Field(default_factory=dict)
    objects: list[dict[str, Any]] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)


class LayoutGenerationRequest(BaseModel):
    venue_name: str = Field(min_length=1, max_length=160)
    length: float = Field(gt=0, le=100000)
    width: float = Field(gt=0, le=100000)
    unit: str = Field(pattern=r"^(feet|metres)$")
    venue_type: str = Field(default="Indoor")
    guest_count: int = Field(ge=1, le=50000)
    seating_style: str = Field(default="Round")
    table_capacity: int = Field(ge=1, le=100)
    stage_position: str = Field(default="North")
    dance_floor: bool = True
    buffet: bool = True
    entrance_location: str = Field(default="South")
    exit_location: str = Field(default="North")
    accessibility_requirements: str = Field(default="", max_length=2000)
    instructions: str = Field(default="", max_length=4000)


class LayoutObject(BaseModel):
    id: str
    type: str
    name: str
    category: str
    x: float
    y: float
    width: float
    height: float
    rotation: float = 0
    fill: str = "#F8F5EF"
    accent: str = "#C6A46A"
    locked: bool = False
    capacity: int | None = None
    chair_count: int | None = None
    chair_arrangement: str | None = None
    accessibility: bool = False
    label: str | None = None
    unit: str = "metres"
    parent_id: str | None = None


class GeneratedLayoutResponse(BaseModel):
    event_id: str
    venue: dict[str, Any]
    objects: list[LayoutObject]
    metadata: dict[str, Any]


class LayoutResponse(LayoutWrite):
    model_config = ConfigDict(from_attributes=True)

    event_id: str
    created_at: datetime
    updated_at: datetime
