import uuid

from app.schemas.layouts import LayoutGenerationRequest, LayoutObject


class LayoutGenerationService:
    def _object(
        self,
        object_type: str,
        name: str,
        category: str,
        x: float,
        y: float,
        width: float,
        height: float,
        *,
        fill: str = "#F8F5EF",
        accent: str = "#C6A46A",
        capacity: int | None = None,
        chair_count: int | None = None,
        chair_arrangement: str | None = None,
        label: str | None = None,
        parent_id: str | None = None,
    ) -> LayoutObject:
        return LayoutObject(
            id=f"{object_type}-{uuid.uuid4()}",
            type=object_type,
            name=name,
            category=category,
            x=round(max(0, x), 3),
            y=round(max(0, y), 3),
            width=width,
            height=height,
            rotation=0,
            fill=fill,
            accent=accent,
            capacity=capacity,
            chair_count=chair_count,
            chair_arrangement=chair_arrangement,
            label=label,
            parent_id=parent_id,
        )

    @staticmethod
    def _overlaps(a: tuple[float, float, float, float], b: tuple[float, float, float, float], clearance: float = 0.8) -> bool:
        ax, ay, aw, ah = a
        bx, by, bw, bh = b
        return ax < bx + bw + clearance and ax + aw + clearance > bx and ay < by + bh + clearance and ay + ah + clearance > by

    def generate(self, event_id: str, request: LayoutGenerationRequest) -> dict:
        unit = request.unit
        metres_width = request.length if unit == "metres" else request.length * 0.3048
        metres_height = request.width if unit == "metres" else request.width * 0.3048
        margin = 1.5
        aisle = 1.5
        objects: list[LayoutObject] = []

        instructions = request.instructions.lower()
        stage_position = request.stage_position.lower()
        if "south" in instructions:
            stage_position = "south"
        elif "east" in instructions:
            stage_position = "east"
        elif "west" in instructions:
            stage_position = "west"

        stage_width = min(8.0, metres_width * 0.28)
        stage_height = 4.0
        if stage_position in {"south", "bottom"}:
            stage_x, stage_y = (metres_width - stage_width) / 2, metres_height - stage_height - margin
        elif stage_position in {"east", "right"}:
            stage_x, stage_y = metres_width - stage_width - margin, (metres_height - stage_height) / 2
        elif stage_position in {"west", "left"}:
            stage_x, stage_y = margin, (metres_height - stage_height) / 2
        else:
            stage_x, stage_y = (metres_width - stage_width) / 2, margin

        stage = self._object(
            "stage_platform", "Wedding Stage", "Stage",
            stage_x, stage_y, stage_width, stage_height,
            fill="#E8DDCE", accent="#C6A46A",
        )
        objects.append(stage)

        dance_width = min(6.0, metres_width * 0.22)
        dance_height = dance_width
        dance_x = (metres_width - dance_width) / 2
        dance_y = (metres_height - dance_height) / 2
        if request.dance_floor:
            objects.append(self._object(
                "dance_floor", "Central Dance Floor", "Venue",
                dance_x, dance_y, dance_width, dance_height,
                fill="#F1E7D5", accent="#C6A46A",
            ))

        if request.buffet:
            buffet_x = metres_width - 3.0 - margin
            buffet_y = max(margin, metres_height - 1.0 - margin)
            objects.append(self._object(
                "buffet", "Buffet Counter", "Food & service",
                buffet_x, buffet_y, 3.0, 1.0,
                fill="#DDD0BD", accent="#A79583",
            ))

        entrance_x = margin
        entrance_y = metres_height - 0.3 - margin
        if "north" in request.entrance_location.lower():
            entrance_x = (metres_width - 1.5) / 2
            entrance_y = margin
        elif "south" in request.entrance_location.lower():
            entrance_x = (metres_width - 1.5) / 2
            entrance_y = metres_height - 0.3 - margin
        elif "east" in request.entrance_location.lower():
            entrance_x = metres_width - 1.5 - margin
            entrance_y = (metres_height - 0.3) / 2
        elif "west" in request.entrance_location.lower():
            entrance_x = margin
            entrance_y = (metres_height - 0.3) / 2
        objects.append(self._object("entrance", "Main Entrance", "Venue", entrance_x, entrance_y, 1.5, 0.3, fill="#A79583", accent="#44362F"))

        exit_location = request.exit_location.lower()
        if "north" in exit_location:
            exit_x, exit_y = (metres_width - 1.5) / 2, margin
        elif "south" in exit_location:
            exit_x, exit_y = metres_width - 1.5 - margin, metres_height - 0.3 - margin
        elif "east" in exit_location:
            exit_x, exit_y = metres_width - 1.5 - margin, (metres_height - 0.3) / 2
        else:
            exit_x, exit_y = margin, (metres_height - 0.3) / 2
        objects.append(self._object("exit", "Exit", "Venue", exit_x, exit_y, 1.5, 0.3, fill="#A79583", accent="#44362F"))

        reserved = [(float(o.x), float(o.y), float(o.width), float(o.height)) for o in objects]

        table_capacity = max(1, request.table_capacity)
        required_tables = (request.guest_count + table_capacity - 1) // table_capacity
        table_width = table_height = 1.8
        table_type = "round_table"
        if request.seating_style.lower() in {"long", "mixed"}:
            table_width, table_height = 2.4, 1.0
            table_type = "rect_table"

        chair_footprint = 0.55
        table_pitch_x = table_width + 2 * chair_footprint + aisle
        table_pitch_y = table_height + 2 * chair_footprint + aisle
        candidates: list[tuple[float, float]] = []
        y = margin
        while y + table_height <= metres_height - margin:
            x = margin
            while x + table_width <= metres_width - margin:
                candidates.append((x, y))
                x += table_pitch_x
            y += table_pitch_y

        placed = 0
        warnings: list[str] = []
        for x, y in candidates:
            if placed >= required_tables:
                break
            candidate = (x, y, table_width, table_height)
            if any(self._overlaps(candidate, zone, 0.8) for zone in reserved):
                continue
            chair_count = min(table_capacity, 12)
            table = self._object(
                table_type,
                f"{'Round' if table_type == 'round_table' else 'Rectangular'} Dining Table {placed + 1}",
                "Dining",
                x, y, table_width, table_height,
                capacity=table_capacity,
                chair_count=chair_count,
                chair_arrangement="around" if table_type == "round_table" else "paired",
                label=f"T{placed + 1}",
            )
            objects.append(table)
            reserved.append(candidate)
            placed += 1

        estimated_capacity = placed * table_capacity
        feasible = placed >= required_tables
        if not feasible:
            warnings.append(
                f"The requested layout seats approximately {estimated_capacity} of {request.guest_count} guests "
                "with the current venue, stage, dance-floor and walkway clearance."
            )
            warnings.append("Increase venue dimensions, reduce the dance floor or stage, or use larger-capacity tables.")

        return {
            "event_id": event_id,
            "venue": {
                "name": request.venue_name,
                "length": metres_width if request.unit == "metres" else request.length,
                "width": metres_height if request.unit == "metres" else request.width,
                "unit": request.unit,
                "venueType": request.venue_type,
            },
            "generation": {
                "method": "algorithmic",
                "guest_count": request.guest_count,
                "required_tables": required_tables,
                "estimated_capacity": estimated_capacity,
                "feasible": feasible,
                "warnings": warnings,
            },
            "objects": [
                {
                    **object.model_dump(mode="json", exclude_none=True),
                    "unit": request.unit,
                    **(
                        {
                            "x": round(object.x * 3.28084, 3),
                            "y": round(object.y * 3.28084, 3),
                            "width": round(object.width * 3.28084, 3),
                            "height": round(object.height * 3.28084, 3),
                        }
                        if request.unit == "feet"
                        else {}
                    ),
                }
                for object in objects
            ],
            "metadata": {
                "generator": "deterministic-geometry",
                "aiProvider": "none",
                "guestCount": request.guest_count,
                "seatingStyle": request.seating_style,
                "tableCapacity": table_capacity,
                "scale": "world-coordinates",
            },
        }
