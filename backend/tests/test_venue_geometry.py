from uuid import uuid4

import pytest
from pydantic import ValidationError
from fastapi.testclient import TestClient

from app.main import app
from app.models.auth import AuthUser
from app.routes.auth import get_current_user
from app.routes.events import get_event_service
from app.schemas.layouts import LayoutGenerationRequest, VenueDesignRequirements
from app.services.layouts import LayoutGenerationService
from app.services import venue_ai
from app.services.venue_ai import (
    LocalRequirementsProvider,
    OpenAIRequirementsProvider,
    VenueRequirementsInterpreter,
)
from app.services.venue_geometry import validate_layout_geometry


class EventLookup:
    def __init__(self, event_id: str | None):
        self.event_id = event_id

    def get(self, organiser_id: str, event_id: str):
        return object() if event_id == self.event_id else None


def generation_request(**overrides) -> LayoutGenerationRequest:
    payload = {
        "venue_name": "Garden Hall",
        "length": 60,
        "width": 40,
        "unit": "feet",
        "venue_type": "Indoor",
        "guest_count": 12,
        "seating_style": "Round",
        "table_capacity": 6,
        "stage_position": "North",
        "dance_floor": False,
        "buffet": False,
        "entrance_location": "South",
        "exit_location": "North",
        "accessibility_requirements": "",
        "instructions": "",
    }
    return LayoutGenerationRequest(**{**payload, **overrides})


def test_generation_uses_metres_internally_and_preserves_feet_output():
    result = LayoutGenerationService().generate("event-1", generation_request())

    assert result["venue"]["length"] == 60
    assert result["metadata"]["canonicalUnit"] == "metres"
    assert result["metadata"]["coordinateSpace"] == "venue-units"
    assert all(item["unit"] == "feet" for item in result["objects"])
    table = next(item for item in result["objects"] if item["type"] == "round_table")
    assert table["width"] == pytest.approx(1.8 / 0.3048, abs=0.01)
    assert table["chair_count"] == 6


def test_feet_and_metres_inputs_generate_equivalent_physical_objects():
    feet = LayoutGenerationService().generate(
        "event-1",
        generation_request(dance_floor=False, buffet=False),
    )
    metres_request = generation_request(
        length=60 * 0.3048,
        width=40 * 0.3048,
        unit="metres",
        dance_floor=False,
        buffet=False,
    )
    metres = LayoutGenerationService().generate("event-1", metres_request)
    feet_table = next(item for item in feet["objects"] if item["type"] == "round_table")
    metres_table = next(item for item in metres["objects"] if item["type"] == "round_table")

    assert feet_table["x"] * 0.3048 == pytest.approx(metres_table["x"], abs=0.002)
    assert feet_table["y"] * 0.3048 == pytest.approx(metres_table["y"], abs=0.002)
    assert feet_table["width"] * 0.3048 == pytest.approx(metres_table["width"], abs=0.002)


def test_generation_reports_real_capacity_and_feasibility():
    result = LayoutGenerationService().generate(
        "event-1",
        generation_request(
            length=120,
            width=90,
            guest_count=250,
            table_capacity=10,
            dance_floor=True,
            buffet=True,
            accessibility_requirements="Wide accessible aisle.",
        ),
    )

    assert result["generation"]["feasible"] is True
    assert result["generation"]["estimated_capacity"] == 250
    assert result["generation"]["placed_tables"] == 25
    assert result["generation"]["method"] == "algorithmic_fallback"
    assert any(item["category"] == "Decor" and item["type"] == "planter" for item in result["objects"])
    assert any(item["category"] == "Decor" and item["type"] == "arch" for item in result["objects"])


def test_generated_tables_are_distributed_around_the_room_center():
    result = LayoutGenerationService().generate(
        "event-1",
        generation_request(
            length=120,
            width=90,
            guest_count=250,
            table_capacity=10,
            dance_floor=True,
            buffet=True,
        ),
    )
    tables = [item for item in result["objects"] if item["category"] == "Dining"]
    average_x = sum(item["x"] + item["width"] / 2 for item in tables) / len(tables)

    assert len(tables) == 25
    assert average_x == pytest.approx(60, abs=12)


def test_generation_explains_when_requested_guest_count_does_not_fit():
    result = LayoutGenerationService().generate(
        "event-1",
        generation_request(
            length=20,
            width=10,
            unit="metres",
            guest_count=203,
            table_capacity=10,
            dance_floor=True,
            buffet=True,
        ),
    )

    assert result["generation"]["feasible"] is False
    assert result["generation"]["estimated_capacity"] < 203
    assert any(
        "Insufficient capacity" in warning and "203 guests" in warning
        for warning in result["generation"]["warnings"]
    )


def test_mixed_seating_generates_round_and_rectangular_tables():
    result = LayoutGenerationService().generate(
        "event-1",
        generation_request(
            length=120,
            width=90,
            guest_count=20,
            table_capacity=10,
            seating_style="Mixed",
            dance_floor=False,
            buffet=False,
        ),
    )

    table_types = {
        item["type"]
        for item in result["objects"]
        if item["category"] == "Dining"
    }
    assert table_types == {"round_table", "rect_table"}


def test_generation_places_requested_mandap_when_space_is_available():
    result = LayoutGenerationService().generate(
        "event-1",
        generation_request(
            length=120,
            width=90,
            mandap=True,
            dance_floor=False,
            buffet=False,
        ),
    )

    assert any(item["type"] == "mandap" for item in result["objects"])
    assert result["metadata"]["mandapIncluded"] is True


def test_validator_detects_collisions_between_chair_footprints():
    result = validate_layout_geometry({
        "venue": {"length": 20, "width": 12, "unit": "metres"},
        "objects": [
            {
                "id": "table-1", "type": "round_table", "name": "Table 1",
                "category": "Dining", "x": 2, "y": 2, "width": 1.8, "height": 1.8,
                "chair_count": 8, "chair_arrangement": "around", "capacity": 8,
            },
            {
                "id": "table-2", "type": "round_table", "name": "Table 2",
                "category": "Dining", "x": 4.8, "y": 2, "width": 1.8, "height": 1.8,
                "chair_count": 8, "chair_arrangement": "around", "capacity": 8,
            },
        ],
    })

    assert any(item["title"] == "Furniture footprint collision" for item in result["warnings"])


def test_validator_detects_overlapping_chairs_at_one_table():
    result = validate_layout_geometry({
        "venue": {"length": 20, "width": 12, "unit": "metres"},
        "objects": [{
            "id": "table-1", "type": "round_table", "name": "Table 1",
            "category": "Dining", "x": 2, "y": 2, "width": 1.8, "height": 1.8,
            "chair_count": 16, "chair_arrangement": "around", "capacity": 16,
        }],
    })

    assert any(item["title"] == "Chairs overlap" for item in result["warnings"])
    assert result["estimated_capacity"] == 0


def test_validator_reports_blocked_entrance_to_exit_route():
    result = validate_layout_geometry({
        "venue": {"length": 10, "width": 10, "unit": "metres"},
        "objects": [
            {"type": "entrance", "x": 4.25, "y": 0, "width": 1.5, "height": 0.3},
            {"type": "exit", "x": 4.25, "y": 9.7, "width": 1.5, "height": 0.3},
            {"type": "partition", "name": "Partition", "x": 0, "y": 4, "width": 10, "height": 2},
        ],
    })

    assert any(item["title"] == "Accessible route blocked" for item in result["warnings"])
    assert result["feasible"] is False


def test_missing_openai_key_uses_local_interpretation(monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("VENUE_AI_PROVIDER", raising=False)
    request = generation_request(instructions="Please make it elegant.")
    interpreted = VenueRequirementsInterpreter(api_key="").interpret(request)

    assert interpreted.method == "local+geometry"
    assert interpreted.provider == "local"
    assert interpreted.model is None
    assert interpreted.values.style_summary == "Elegant"


def test_local_interpreter_applies_supported_natural_language_preferences():
    interpreted = LocalRequirementsProvider().interpret(generation_request(
        instructions=(
            "Elegant garden reception with long tables, stage at the south, "
            "entrance on the east, no mandap, a dance floor, and a 1.5 metre accessible aisle."
        ),
    ))

    assert interpreted.seating_style == "Long"
    assert interpreted.stage_position == "South"
    assert interpreted.entrance_location == "East"
    assert interpreted.mandap is False
    assert interpreted.dance_floor is True
    assert interpreted.accessibility_requirements
    assert "elegant" in interpreted.style_summary.lower()
    assert "include dance floor" in interpreted.arrangement_notes


def test_openai_opt_in_falls_back_to_local_interpretation(monkeypatch):
    class FailedProvider:
        def __init__(self, api_key, model):
            pass

        def interpret(self, request):
            raise ValueError("provider response could not be parsed")

    monkeypatch.setenv("VENUE_AI_PROVIDER", "openai")
    monkeypatch.setattr(venue_ai, "OpenAIRequirementsProvider", FailedProvider)

    result = VenueRequirementsInterpreter(
        api_key="test-key",
        model="test-model",
    ).interpret(generation_request(instructions="Use long tables."))

    assert result.method == "local+geometry"
    assert result.provider == "local"
    assert result.values.seating_style == "Long"
    assert result.warning == "OpenAI interpretation failed; local interpretation was used instead."


def test_provider_failure_uses_explicit_fallback():
    class FailedProvider:
        def interpret(self, request):
            raise ValueError("provider response could not be parsed")

    interpreted = VenueRequirementsInterpreter(
        provider=FailedProvider(),
        api_key="test-key",
    ).interpret(generation_request(instructions="Move the stage south."))

    assert interpreted.method == "algorithmic_fallback"
    assert interpreted.warning == "AI interpretation failed; form selections were used instead."


def test_structured_provider_result_is_marked_as_llm_geometry():
    class StubProvider:
        def interpret(self, request):
            return VenueDesignRequirements(
                seating_style="Long",
                stage_position="South",
                mandap=False,
                dance_floor=False,
                buffet=True,
                entrance_location="East",
                exit_location="West",
                accessibility_requirements="Keep a 1.5 metre aisle.",
                style_summary="Modern garden reception",
                arrangement_notes="Keep tables in two rows.",
            )

    interpreted = VenueRequirementsInterpreter(
        provider=StubProvider(),
        api_key="test-key",
    ).interpret(generation_request(instructions="Use long tables and move the stage south."))

    assert interpreted.method == "llm+geometry"
    assert interpreted.provider == "openai"
    assert interpreted.values.stage_position == "South"


def test_openai_provider_uses_responses_structured_outputs():
    expected = VenueDesignRequirements(
        seating_style="Round",
        stage_position="North",
        mandap=None,
        dance_floor=True,
        buffet=True,
        entrance_location="South",
        exit_location="North",
        accessibility_requirements="",
        style_summary="Classic",
        arrangement_notes="",
    )

    class Responses:
        def parse(self, **kwargs):
            self.kwargs = kwargs
            return type("ParsedResponse", (), {"output_parsed": expected})()

    class Client:
        responses = Responses()

    client = Client()
    parsed = OpenAIRequirementsProvider("test-key", "test-model", client).interpret(
        generation_request(instructions="A classic wedding.")
    )

    assert parsed == expected
    assert client.responses.kwargs["model"] == "test-model"
    assert client.responses.kwargs["text_format"] is VenueDesignRequirements
    assert client.responses.kwargs["store"] is False


def test_malformed_structured_requirements_are_rejected():
    with pytest.raises(ValidationError):
        VenueDesignRequirements(
            seating_style="Round",
            stage_position="Northeast",
            mandap=None,
            dance_floor=True,
            buffet=True,
            entrance_location="South",
            exit_location="North",
            accessibility_requirements="",
            style_summary="",
            arrangement_notes="",
        )


def test_generation_route_requires_event_ownership_and_returns_metadata():
    event_id = str(uuid4())
    previous_overrides = dict(app.dependency_overrides)
    app.dependency_overrides[get_current_user] = lambda: AuthUser(
        id="organiser-id",
        name="Organizer",
        email="organiser@example.test",
        phone=None,
    )
    app.dependency_overrides[get_event_service] = lambda: EventLookup(event_id)
    try:
        with TestClient(app) as client:
            response = client.post(
                f"/api/events/{event_id}/venue/generate-layout",
                json=generation_request().model_dump(mode="json"),
            )
            generated_layout = response.json()
            validation = client.post(
                f"/api/events/{event_id}/venue/validate",
                json={
                    "venue": generated_layout["venue"],
                    "objects": generated_layout["objects"],
                    "metadata": {
                        "accessibilityRequirements": "Keep a 4 foot accessible aisle.",
                    },
                },
            )
            denied = client.post(
                f"/api/events/{uuid4()}/venue/generate-layout",
                json=generation_request().model_dump(mode="json"),
            )
    finally:
        app.dependency_overrides.clear()
        app.dependency_overrides.update(previous_overrides)

    assert response.status_code == 200
    assert response.json()["generation"]["method"] == "algorithmic_fallback"
    assert response.json()["metadata"]["canonicalUnit"] == "metres"
    assert validation.status_code == 200
    assert "warnings" in validation.json()
    assert denied.status_code == 404
