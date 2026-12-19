from typing import Any

from app.schemas.layouts import LayoutGenerationRequest
from app.services.venue_ai import VenueRequirementsInterpreter
from app.services.venue_geometry import VenueGeometryEngine, validate_layout_geometry


class LayoutGenerationService:
    def __init__(
        self,
        interpreter: VenueRequirementsInterpreter | None = None,
        geometry: VenueGeometryEngine | None = None,
    ):
        self.interpreter = interpreter or VenueRequirementsInterpreter()
        self.geometry = geometry or VenueGeometryEngine()

    def generate(self, event_id: str, request: LayoutGenerationRequest) -> dict[str, Any]:
        interpretation = self.interpreter.interpret(request)
        return self.geometry.generate(event_id, request, interpretation)

    @staticmethod
    def validate(layout: dict[str, Any]) -> dict[str, Any]:
        return validate_layout_geometry(layout)
