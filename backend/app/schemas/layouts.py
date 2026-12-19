from datetime import datetime
from typing import Any, Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, Field

VenueUnit = Literal["feet", "metres"]
CompassPoint = Literal["North", "South", "East", "West"]
SeatingStyle = Literal["Round", "Long", "Mixed"]


class LayoutWrite(BaseModel):
    venue: dict[str, Any] = Field(default_factory=dict)
    objects: list[dict[str, Any]] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)


class LayoutGenerationRequest(BaseModel):
    venue_name: str = Field(min_length=1, max_length=160)
    length: float = Field(gt=0, le=100000)
    width: float = Field(gt=0, le=100000)
    unit: VenueUnit
    venue_type: Literal["Indoor", "Outdoor", "Mixed"] = "Indoor"
    guest_count: int = Field(ge=1, le=50000)
    seating_style: SeatingStyle = "Round"
    table_capacity: int = Field(ge=1, le=100)
    stage_position: CompassPoint = "North"
    mandap: bool = False
    dance_floor: bool = True
    buffet: bool = True
    entrance_location: CompassPoint = "South"
    exit_location: CompassPoint = "North"
    accessibility_requirements: str = Field(default="", max_length=2000)
    instructions: str = Field(default="", max_length=4000)


class VenueDesignRequirements(BaseModel):
    seating_style: SeatingStyle | None
    stage_position: CompassPoint | None
    mandap: bool | None
    dance_floor: bool | None
    buffet: bool | None
    entrance_location: CompassPoint | None
    exit_location: CompassPoint | None
    accessibility_requirements: str = Field(max_length=2000)
    style_summary: str = Field(max_length=160)
    arrangement_notes: str = Field(max_length=800)


class LayoutObject(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="ignore")

    id: str
    type: str
    name: str
    category: str
    x: float = Field(allow_inf_nan=False)
    y: float = Field(allow_inf_nan=False)
    width: float = Field(gt=0, allow_inf_nan=False)
    height: float = Field(gt=0, allow_inf_nan=False)
    rotation: float = Field(default=0, allow_inf_nan=False)
    fill: str = "#F8F5EF"
    accent: str = "#C6A46A"
    locked: bool = False
    capacity: int | None = Field(default=None, ge=0, le=100)
    chair_count: int | None = Field(
        default=None,
        ge=0,
        le=16,
        validation_alias=AliasChoices("chair_count", "chairCount"),
    )
    chair_arrangement: str | None = Field(
        default=None,
        validation_alias=AliasChoices("chair_arrangement", "chairArrangement"),
    )
    accessibility: bool = False
    label: str | None = None
    unit: VenueUnit | None = None
    parent_id: str | None = None


class LayoutValidationVenue(BaseModel):
    length: float = Field(gt=0, le=100000, allow_inf_nan=False)
    width: float = Field(gt=0, le=100000, allow_inf_nan=False)
    unit: VenueUnit


class LayoutValidationRequest(BaseModel):
    venue: LayoutValidationVenue
    objects: list[LayoutObject] = Field(default_factory=list)
    accessibility_requirements: str = Field(default="", max_length=2000)
    metadata: dict[str, Any] = Field(default_factory=dict)


class GeneratedLayoutResponse(BaseModel):
    event_id: str
    venue: dict[str, Any]
    objects: list[LayoutObject]
    metadata: dict[str, Any]
    generation: dict[str, Any]


class LayoutResponse(LayoutWrite):
    model_config = ConfigDict(from_attributes=True)

    event_id: str
    created_at: datetime
    updated_at: datetime
