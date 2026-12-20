import math
import re
import uuid
from collections import deque
from typing import Any

from app.schemas.layouts import LayoutGenerationRequest, LayoutObject, VenueDesignRequirements
from app.services.venue_ai import InterpretedRequirements

FEET_TO_METRES = 0.3048
CHAIR_FOOTPRINT_METRES = 0.55
CHAIR_GAP_METRES = 0.05
CHAIR_ENVELOPE_METRES = CHAIR_FOOTPRINT_METRES + CHAIR_GAP_METRES
ACCESSIBLE_CLEARANCE_METRES = 0.6


def _metres(value: float, unit: str) -> float:
    return value * FEET_TO_METRES if unit == "feet" else value


def _from_metres(value: float, unit: str) -> float:
    return value / FEET_TO_METRES if unit == "feet" else value


MAX_ACCESSIBLE_WIDTH_METRES = 3.0


def _accessible_width(requirements: str) -> float:
    """Aisle width from text such as 'aisles at least 1.5 m wide'.

    Only a measurement that sits next to an aisle/path/route/clearance word is
    used, so distances like 'table within 20 m of the entrance' are ignored.
    The result is capped so one odd number cannot remove every table.
    """
    default = 2 * ACCESSIBLE_CLEARANCE_METRES
    number = r"(\d+(?:\.\d+)?)\s*(metres?|meters?|m|feet|foot|ft)\b"
    word = r"(?:aisles?|paths?|pathways?|routes?|clearance|corridors?|walkways?)"
    match = (
        re.search(rf"{word}\W+(?:\w+\W+){{0,4}}?{number}", requirements, flags=re.IGNORECASE)
        or re.search(rf"{number}\s+(?:wide\s+)?{word}", requirements, flags=re.IGNORECASE)
    )
    if not match:
        return default
    requested = float(match.group(1))
    if match.group(2).lower() in {"feet", "foot", "ft"}:
        requested *= FEET_TO_METRES
    return min(MAX_ACCESSIBLE_WIDTH_METRES, max(default, requested))


def _is_round_table(object_type: str | None) -> bool:
    return bool(object_type and object_type.startswith("round_table"))


def _is_table(object_type: str | None) -> bool:
    return _is_round_table(object_type) or bool(
        object_type and (object_type.startswith("rect_table") or object_type == "banquet_table")
    )


def _chair_count(item: dict[str, Any]) -> int:
    count = item.get("chair_count", item.get("chairCount"))
    if count is None:
        count = 10 if _is_round_table(item.get("type")) else 8
    return min(16, max(0, int(count)))


def _bounds(item: dict[str, Any], venue_unit: str, include_chairs: bool = True) -> tuple[float, float, float, float]:
    unit = item.get("unit") or venue_unit
    x = _metres(float(item.get("x", 0)), unit)
    y = _metres(float(item.get("y", 0)), unit)
    width = _metres(float(item.get("width", 0)), unit)
    height = _metres(float(item.get("height", 0)), unit)
    padding_x = 0.0
    padding_y = 0.0
    object_type = item.get("type")
    chair_count = _chair_count(item)
    chair_arrangement = item.get(
        "chair_arrangement",
        item.get("chairArrangement", "around"),
    )
    if (
        include_chairs
        and _is_table(object_type)
        and chair_count > 0
        and chair_arrangement != "none"
    ):
        if chair_arrangement == "paired":
            padding_y = CHAIR_ENVELOPE_METRES
        else:
            padding_x = CHAIR_ENVELOPE_METRES
            padding_y = CHAIR_ENVELOPE_METRES
    footprint_width = width + 2 * padding_x
    footprint_height = height + 2 * padding_y
    rotation = math.radians(float(item.get("rotation", 0)))
    rotated_width = abs(footprint_width * math.cos(rotation)) + abs(footprint_height * math.sin(rotation))
    rotated_height = abs(footprint_width * math.sin(rotation)) + abs(footprint_height * math.cos(rotation))
    center_x = x + width / 2
    center_y = y + height / 2
    return (
        center_x - rotated_width / 2,
        center_y - rotated_height / 2,
        rotated_width,
        rotated_height,
    )


def _overlaps(
    first: tuple[float, float, float, float],
    second: tuple[float, float, float, float],
    clearance: float = 0,
) -> bool:
    ax, ay, aw, ah = first
    bx, by, bw, bh = second
    return (
        ax < bx + bw + clearance
        and ax + aw + clearance > bx
        and ay < by + bh + clearance
        and ay + ah + clearance > by
    )


def _chair_centers(item: dict[str, Any], venue_unit: str) -> list[tuple[float, float]]:
    object_type = item.get("type")
    if not _is_table(object_type):
        return []
    count = _chair_count(item)
    arrangement = item.get("chair_arrangement", item.get("chairArrangement", "around"))
    if count == 0 or arrangement == "none":
        return []

    unit = item.get("unit") or venue_unit
    x = _metres(float(item.get("x", 0)), unit)
    y = _metres(float(item.get("y", 0)), unit)
    width = _metres(float(item.get("width", 0)), unit)
    height = _metres(float(item.get("height", 0)), unit)
    chair_radius = CHAIR_FOOTPRINT_METRES / 2
    gap = CHAIR_GAP_METRES
    centers = []
    if _is_round_table(object_type):
        radius = min(width, height) / 2 + chair_radius + gap
        centers = [
            (
                x + width / 2 + math.cos(index * 2 * math.pi / count) * radius,
                y + height / 2 + math.sin(index * 2 * math.pi / count) * radius,
            )
            for index in range(count)
        ]
    elif arrangement == "paired":
        side_count = math.ceil(count / 2)
        inset = chair_radius + gap
        for index in range(count):
            side = 0 if index < side_count else 1
            side_index = index if side == 0 else index - side_count
            chair_x = width / 2 if side_count == 1 else (
                inset + side_index * (width - 2 * inset) / max(1, side_count - 1)
            )
            chair_y = -inset if side == 0 else height + inset
            centers.append((x + chair_x, y + chair_y))
    else:
        for index in range(count):
            side = index % 4
            side_index = index // 4
            side_count = math.ceil((count - side) / 4)
            fraction = (side_index + 1) / (side_count + 1)
            if side == 0:
                centers.append((x + width * fraction, y - chair_radius - gap))
            elif side == 1:
                centers.append((x + width + chair_radius + gap, y + height * fraction))
            elif side == 2:
                centers.append((x + width * (1 - fraction), y + height + chair_radius + gap))
            else:
                centers.append((x - chair_radius - gap, y + height * (1 - fraction)))
    return centers


def _accessible_route_exists(
    venue_width: float,
    venue_height: float,
    objects: list[dict[str, Any]],
    venue_unit: str,
    accessible_width: float,
) -> bool | None:
    entrance = next((obj for obj in objects if obj.get("type") == "entrance"), None)
    exit_object = next((obj for obj in objects if obj.get("type") == "exit"), None)
    if entrance is None or exit_object is None:
        return None

    cell_size = 0.5
    columns = max(1, math.ceil(venue_width / cell_size))
    rows = max(1, math.ceil(venue_height / cell_size))
    if columns * rows > 250_000:
        return None
    blocked = bytearray(columns * rows)
    for item in objects:
        if item.get("type") in {"entrance", "exit", "walkway", "arch"}:
            continue
        x, y, width, height = _bounds(item, venue_unit)
        clearance = accessible_width / 2
        x -= clearance
        y -= clearance
        right = x + width + 2 * clearance
        bottom = y + height + 2 * clearance
        start_col = max(0, math.floor(x / cell_size))
        end_col = min(columns - 1, math.floor(right / cell_size))
        start_row = max(0, math.floor(y / cell_size))
        end_row = min(rows - 1, math.floor(bottom / cell_size))
        for row in range(start_row, end_row + 1):
            offset = row * columns
            for column in range(start_col, end_col + 1):
                blocked[offset + column] = 1

    def center(item: dict[str, Any]) -> tuple[float, float]:
        x, y, width, height = _bounds(item, venue_unit, include_chairs=False)
        return x + width / 2, y + height / 2

    def nearest_open(point: tuple[float, float]) -> int | None:
        px, py = point
        origin_col = min(columns - 1, max(0, int(px / cell_size)))
        origin_row = min(rows - 1, max(0, int(py / cell_size)))
        for radius in range(0, 5):
            for row in range(max(0, origin_row - radius), min(rows, origin_row + radius + 1)):
                for column in range(max(0, origin_col - radius), min(columns, origin_col + radius + 1)):
                    if abs(row - origin_row) + abs(column - origin_col) > radius:
                        continue
                    index = row * columns + column
                    if not blocked[index]:
                        return index
        return None

    start = nearest_open(center(entrance))
    target = nearest_open(center(exit_object))
    if start is None or target is None:
        return False
    visited = bytearray(columns * rows)
    visited[start] = 1
    queue = deque([start])
    while queue:
        index = queue.popleft()
        if index == target:
            return True
        row, column = divmod(index, columns)
        neighbours = []
        if column > 0:
            neighbours.append(index - 1)
        if column + 1 < columns:
            neighbours.append(index + 1)
        if row > 0:
            neighbours.append(index - columns)
        if row + 1 < rows:
            neighbours.append(index + columns)
        for neighbour in neighbours:
            if not blocked[neighbour] and not visited[neighbour]:
                visited[neighbour] = 1
                queue.append(neighbour)
    return False


def validate_layout_geometry(layout: dict[str, Any]) -> dict[str, Any]:
    venue = layout.get("venue", {})
    venue_unit = venue.get("unit", "metres")
    try:
        venue_width = _metres(float(venue.get("length", 0)), venue_unit)
        venue_height = _metres(float(venue.get("width", 0)), venue_unit)
    except (TypeError, ValueError):
        return {
            "feasible": False,
            "estimated_capacity": 0,
            "warnings": [{
                "level": "error",
                "title": "Invalid venue dimensions",
                "detail": "Venue dimensions must be positive numbers in feet or metres.",
            }],
        }
    if venue_width <= 0 or venue_height <= 0:
        return {
            "feasible": False,
            "estimated_capacity": 0,
            "warnings": [{
                "level": "error",
                "title": "Invalid venue dimensions",
                "detail": "Venue dimensions must be positive numbers in feet or metres.",
            }],
        }

    objects = layout.get("objects", [])
    accessibility_requirements = (
        layout.get("accessibility_requirements")
        or layout.get("metadata", {}).get("accessibilityRequirements", "")
    )
    accessible_width = _accessible_width(accessibility_requirements)
    warnings: list[dict[str, str]] = []
    bounds = []
    invalid_seating = set()
    for object_index, item in enumerate(objects):
        item_bounds = _bounds(item, venue_unit)
        bounds.append(item_bounds)
        x, y, width, height = item_bounds
        if x < 0 or y < 0 or x + width > venue_width or y + height > venue_height:
            warnings.append({
                "level": "error",
                "title": "Object outside venue",
                "detail": f"{item.get('name', 'Object')} or its chair footprint extends beyond the venue boundary.",
            })
        centers = _chair_centers(item, venue_unit)
        chairs_overlap = False
        for first_index, (first_x, first_y) in enumerate(centers):
            for second_x, second_y in centers[first_index + 1:]:
                if math.hypot(first_x - second_x, first_y - second_y) < CHAIR_FOOTPRINT_METRES:
                    chairs_overlap = True
                    break
            if chairs_overlap:
                break
        if chairs_overlap:
            invalid_seating.add(object_index)
            warnings.append({
                "level": "error",
                "title": "Chairs overlap",
                "detail": f"{item.get('name', 'Table')} has chair footprints that overlap.",
            })

    for index, first in enumerate(objects):
        for second_index in range(index + 1, len(objects)):
            second = objects[second_index]
            if _overlaps(bounds[index], bounds[second_index]):
                warnings.append({
                    "level": "error",
                    "title": "Furniture footprint collision",
                    "detail": (
                        f"{first.get('name', 'Object')} collides with "
                        f"{second.get('name', 'another object')}, including chair footprints."
                    ),
                })

    for portal_type, title in (("entrance", "Entrance not placed"), ("exit", "Exit not placed")):
        if not any(item.get("type") == portal_type for item in objects):
            warnings.append({
                "level": "warning",
                "title": title,
                "detail": f"Add a clear {portal_type}.",
            })

    route = _accessible_route_exists(
        venue_width,
        venue_height,
        objects,
        venue_unit,
        accessible_width,
    )
    if route is False:
        warnings.append({
            "level": "error",
            "title": "Accessible route blocked",
            "detail": (
                f"No continuous {accessible_width:g} metre clear route was found "
                "between the entrance and exit."
            ),
        })
    elif route is None and any(item.get("type") == "entrance" for item in objects) and any(
        item.get("type") == "exit" for item in objects
    ):
        warnings.append({
            "level": "warning",
            "title": "Accessible route not verified",
            "detail": "The venue is too large for the route check to complete safely.",
        })

    capacity = sum(
        min(
            max(0, int(item.get("capacity", _chair_count(item)) or 0)),
            _chair_count(item),
        )
        for index, item in enumerate(objects)
        if item.get("category") == "Dining" and index not in invalid_seating
    )
    return {
        "feasible": not any(item["level"] == "error" for item in warnings),
        "estimated_capacity": capacity,
        "warnings": warnings,
    }


class VenueGeometryEngine:
    @staticmethod
    def _object(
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
        accessibility: bool = False,
    ) -> LayoutObject:
        return LayoutObject(
            id=f"{object_type}-{uuid.uuid4()}",
            type=object_type,
            name=name,
            category=category,
            x=round(x, 3),
            y=round(y, 3),
            width=round(width, 3),
            height=round(height, 3),
            fill=fill,
            accent=accent,
            capacity=capacity,
            chair_count=chair_count,
            chair_arrangement=chair_arrangement,
            label=label,
            accessibility=accessibility,
            unit="metres",
        )

    @staticmethod
    def _door(
        location: str, venue_width: float, venue_height: float, name: str, object_type: str
    ) -> LayoutObject:
        door_width, door_height = 1.5, 0.3
        if location in {"North", "South"}:
            x = max(0, (venue_width - door_width) / 2)
            y = 0 if location == "North" else max(0, venue_height - door_height)
        else:
            door_width, door_height = 0.3, 1.5
            x = 0 if location == "West" else max(0, venue_width - door_width)
            y = max(0, (venue_height - door_height) / 2)
        return VenueGeometryEngine._object(
            object_type,
            name,
            "Venue",
            x,
            y,
            min(door_width, venue_width),
            min(door_height, venue_height),
            fill="#A79583",
            accent="#44362F",
        )

    def generate(
        self,
        event_id: str,
        request: LayoutGenerationRequest,
        interpretation: InterpretedRequirements,
    ) -> dict[str, Any]:
        width = _metres(request.length, request.unit)
        height = _metres(request.width, request.unit)
        requirements: VenueDesignRequirements = interpretation.values
        seating_style = requirements.seating_style or request.seating_style
        stage_position = requirements.stage_position or request.stage_position
        mandap_enabled = request.mandap if requirements.mandap is None else requirements.mandap
        dance_floor_enabled = request.dance_floor if requirements.dance_floor is None else requirements.dance_floor
        buffet_enabled = request.buffet if requirements.buffet is None else requirements.buffet
        entrance_location = requirements.entrance_location or request.entrance_location
        exit_location = requirements.exit_location or request.exit_location
        access_requirements = "; ".join(dict.fromkeys(
            value.strip()
            for value in (request.accessibility_requirements, requirements.accessibility_requirements)
            if value and value.strip()
        ))
        accessible_width = _accessible_width(access_requirements)

        margin = 1.5
        stage_width = min(8.0, max(0.5, width * 0.28))
        stage_height = min(4.0, max(0.5, height * 0.2))
        stage_x = max(margin, (width - stage_width) / 2)
        stage_y = max(margin, (height - stage_height - margin) if stage_position == "South" else margin)
        if stage_position == "East":
            stage_x = max(margin, width - stage_width - margin)
            stage_y = max(margin, (height - stage_height) / 2)
        elif stage_position == "West":
            stage_x = margin
            stage_y = max(margin, (height - stage_height) / 2)

        objects = [
            self._object(
                "stage_platform", "Wedding Stage", "Stage", stage_x, stage_y,
                min(stage_width, max(0.1, width - stage_x)),
                min(stage_height, max(0.1, height - stage_y)),
                fill="#E8DDCE",
            )
        ]
        placement_errors = []

        if dance_floor_enabled:
            dance_size = min(6.0, max(0.5, min(width, height) * 0.22))
            objects.append(self._object(
                "dance_floor", "Central Dance Floor", "Venue",
                max(0, (width - dance_size) / 2),
                max(0, (height - dance_size) / 2),
                min(dance_size, width),
                min(dance_size, height),
                fill="#F1E7D5",
            ))

        if buffet_enabled and width > 1 and height > 1:
            buffet_width = min(3.0, width)
            buffet_height = min(1.0, height)
            objects.append(self._object(
                "buffet", "Buffet Counter", "Food & service",
                max(0, width - buffet_width - margin),
                max(0, height - buffet_height - margin),
                buffet_width,
                buffet_height,
                fill="#DDD0BD",
                accent="#A79583",
            ))

        objects.append(self._door(entrance_location, width, height, "Main Entrance", "entrance"))
        objects.append(self._door(exit_location, width, height, "Exit", "exit"))

        if mandap_enabled:
            mandap_size = min(6.0, max(0.5, min(width, height) * 0.25), width, height)
            stage_object = objects[0]
            stage_right = stage_object.x + stage_object.width
            stage_bottom = stage_object.y + stage_object.height
            center_x = width / 2 - mandap_size / 2
            center_y = height / 2 - mandap_size / 2
            candidates = [
                (center_x, stage_bottom + 1.0),
                (center_x, stage_object.y - mandap_size - 1.0),
                (stage_object.x - mandap_size - 1.0, center_y),
                (stage_right + 1.0, center_y),
                (margin, margin),
                (max(0, width - mandap_size - margin), margin),
                (margin, max(0, height - mandap_size - margin)),
                (max(0, width - mandap_size - margin), max(0, height - mandap_size - margin)),
            ]
            placement = next(
                (
                    (x, y)
                    for x, y in candidates
                    if x >= 0
                    and y >= 0
                    and x + mandap_size <= width
                    and y + mandap_size <= height
                    and not any(
                        _overlaps(
                            (x, y, mandap_size, mandap_size),
                            _bounds(item.model_dump(mode="json"), "metres", include_chairs=False),
                            clearance=0.8,
                        )
                        for item in objects
                    )
                ),
                None,
            )
            if placement is None:
                placement_errors.append("The requested mandap could not fit without colliding with other venue zones.")
            else:
                objects.append(self._object(
                    "mandap", "Wedding Mandap", "Venue",
                    placement[0], placement[1], mandap_size, mandap_size,
                    fill="#F3EBDD",
                ))

        effective_capacity = min(request.table_capacity, 12)
        required_tables = math.ceil(request.guest_count / effective_capacity)
        is_round = seating_style == "Round"
        round_width = round_height = 1.8
        chairs_per_side = math.ceil(effective_capacity / 2)
        rect_width = max(
            2.4,
            (chairs_per_side - 1) * (CHAIR_FOOTPRINT_METRES + CHAIR_GAP_METRES)
            + 2 * (CHAIR_FOOTPRINT_METRES / 2 + CHAIR_GAP_METRES),
        )
        rect_height = 1.0
        use_round_tables = seating_style in {"Round", "Mixed"}
        if seating_style == "Round":
            table_width, table_height = round_width, round_height
        elif seating_style == "Long":
            table_width, table_height = rect_width, rect_height
        else:
            table_width = max(round_width, rect_width)
            table_height = max(round_height, rect_height)
        chair_count = effective_capacity
        pitch_x = table_width + 2 * CHAIR_ENVELOPE_METRES + accessible_width
        pitch_y = table_height + 2 * CHAIR_ENVELOPE_METRES + accessible_width
        checked = 0
        candidate_positions = []
        for y in _frange(margin, max(margin, height - margin - table_height), pitch_y):
            for x in _frange(margin, max(margin, width - margin - table_width), pitch_x):
                checked += 1
                if checked > 50_000:
                    break
                candidate_positions.append((x, y))
            if checked > 50_000:
                break

        north_south_route = entrance_location in {"North", "South"} and exit_location in {"North", "South"}
        east_west_route = entrance_location in {"East", "West"} and exit_location in {"East", "West"}

        def candidate_priority(position: tuple[float, float]) -> tuple[bool, float, float]:
            center_x = position[0] + table_width / 2
            center_y = position[1] + table_height / 2
            protects_route = (
                north_south_route
                and abs(center_x - width / 2) <= table_width / 2 + CHAIR_ENVELOPE_METRES + accessible_width / 2
            ) or (
                east_west_route
                and abs(center_y - height / 2) <= table_height / 2 + CHAIR_ENVELOPE_METRES + accessible_width / 2
            )
            distance = (center_x - width / 2) ** 2 + (center_y - height / 2) ** 2
            angle = math.atan2(center_y - height / 2, center_x - width / 2)
            return protects_route, distance, angle

        candidate_positions.sort(key=candidate_priority)
        placed = 0
        reserved = [
            _bounds(item.model_dump(mode="json"), "metres", include_chairs=False)
            for item in objects
        ]
        route_is_open = _accessible_route_exists(
            width,
            height,
            [item.model_dump(mode="json") for item in objects],
            "metres",
            accessible_width,
        )
        route_checks = 0
        for x, y in candidate_positions:
            if placed >= required_tables:
                break
            is_round = seating_style == "Round" or (
                seating_style == "Mixed" and placed % 2 == 0
            )
            current_width = round_width if is_round else rect_width
            current_height = round_height if is_round else rect_height
            table_type = "round_table" if is_round else "rect_table"
            candidate = self._object(
                table_type,
                f"{'Round' if is_round else 'Rectangular'} Dining Table {placed + 1}",
                "Dining",
                x,
                y,
                current_width,
                current_height,
                capacity=effective_capacity,
                chair_count=chair_count,
                chair_arrangement="around" if is_round else "paired",
                label=f"T{placed + 1}",
            )
            candidate_bounds = _bounds(candidate.model_dump(mode="json"), "metres")
            if any(_overlaps(candidate_bounds, zone, clearance=0.8) for zone in reserved):
                continue
            if route_is_open is True and route_checks < 128:
                route_checks += 1
                if not _accessible_route_exists(
                    width,
                    height,
                    [item.model_dump(mode="json") for item in objects]
                    + [candidate.model_dump(mode="json")],
                    "metres",
                    accessible_width,
                ):
                    continue
            objects.append(candidate)
            reserved.append(_bounds(candidate.model_dump(mode="json"), "metres"))
            placed += 1

        # Flag the tables nearest the entrance as wheelchair-accessible so the
        # seating planner always has somewhere to seat guests who need one.
        entrance_point = {
            "North": (width / 2, 0.0),
            "South": (width / 2, height),
            "East": (width, height / 2),
        }.get(entrance_location, (0.0, height / 2))
        dining_tables = [item for item in objects if item.category == "Dining"]
        dining_tables.sort(
            key=lambda t: (t.x + t.width / 2 - entrance_point[0]) ** 2
            + (t.y + t.height / 2 - entrance_point[1]) ** 2
        )
        for table in dining_tables[: max(2, math.ceil(len(dining_tables) * 0.25))]:
            table.accessibility = True

        stage = objects[0]
        stage_center_y = stage.y + stage.height / 2
        planter_size = 0.8
        decor_positions = [
            (stage.x - 1.2, stage_center_y - planter_size / 2),
            (stage.x + stage.width + 0.4, stage_center_y - planter_size / 2),
            (margin, margin),
            (width - margin - planter_size, margin),
            (margin, height - margin - planter_size),
            (width - margin - planter_size, height - margin - planter_size),
        ]
        for index, (x, y) in enumerate(decor_positions):
            if x < 0 or y < 0 or x + planter_size > width or y + planter_size > height:
                continue
            planter = self._object(
                "planter",
                f"Floral Planter {index + 1}",
                "Decor",
                x,
                y,
                planter_size,
                planter_size,
                fill="#A7AD98",
                accent="#64705D",
            )
            planter_bounds = _bounds(planter.model_dump(mode="json"), "metres")
            if any(
                _overlaps(
                    planter_bounds,
                    _bounds(item.model_dump(mode="json"), "metres"),
                    clearance=0.2,
                )
                for item in objects
            ):
                continue
            if route_is_open is True and not _accessible_route_exists(
                width,
                height,
                [item.model_dump(mode="json") for item in objects]
                + [planter.model_dump(mode="json")],
                "metres",
                accessible_width,
            ):
                continue
            objects.append(planter)

        arch_width, arch_height = 3.0, 1.0
        arch_rotation = 0
        if entrance_location == "North":
            arch_x, arch_y = width / 2 - arch_width / 2, 1.0
        elif entrance_location == "South":
            arch_x, arch_y = width / 2 - arch_width / 2, height - 2.0
        elif entrance_location == "East":
            arch_x, arch_y = width - 2.5, height / 2 - arch_height / 2
            arch_rotation = 90
        else:
            arch_x, arch_y = 1.5, height / 2 - arch_height / 2
            arch_rotation = 90
        arch = self._object(
            "arch",
            "Floral Entrance Arch",
            "Decor",
            arch_x,
            arch_y,
            arch_width,
            arch_height,
            fill="#F2DDE1",
            accent="#A7AD98",
        )
        arch.rotation = arch_rotation
        arch_bounds = _bounds(arch.model_dump(mode="json"), "metres")
        if (
            arch_bounds[0] >= 0
            and arch_bounds[1] >= 0
            and arch_bounds[0] + arch_bounds[2] <= width
            and arch_bounds[1] + arch_bounds[3] <= height
            and not any(
                _overlaps(
                    arch_bounds,
                    _bounds(item.model_dump(mode="json"), "metres"),
                    clearance=0.2,
                )
                for item in objects
            )):
            objects.append(arch)

        estimated_capacity = placed * effective_capacity
        feasible = placed >= required_tables and not placement_errors
        warning_details = list(placement_errors)
        if request.table_capacity > effective_capacity:
            warning_details.append(
                "Table capacity was limited to 12 seats so every counted seat has a corresponding chair."
            )
        if interpretation.warning:
            warning_details.append(interpretation.warning)
        if access_requirements:
            warning_details.append(
                f"The {accessible_width:g} metre accessible route was checked; confirm any additional local requirements."
            )

        layout_objects = [item.model_dump(mode="json", exclude_none=True) for item in objects]
        geometry = validate_layout_geometry({
            "venue": {"length": width, "width": height, "unit": "metres"},
            "objects": layout_objects,
            "accessibility_requirements": access_requirements,
        })
        for issue in geometry["warnings"]:
            warning_details.append(issue["detail"])
        estimated_capacity = geometry["estimated_capacity"]
        if estimated_capacity < request.guest_count:
            warning_details.append(
                f"Insufficient capacity: the generated layout seats {estimated_capacity} "
                f"of {request.guest_count} guests. Enlarge the venue, reduce the guest "
                "count, or adjust the requested venue zones."
            )
        feasible = feasible and geometry["feasible"] and estimated_capacity >= request.guest_count

        for item in layout_objects:
            for key in ("x", "y", "width", "height"):
                item[key] = round(_from_metres(item[key], request.unit), 3)
            item["unit"] = request.unit

        return {
            "event_id": event_id,
            "venue": {
                "name": request.venue_name,
                "length": request.length,
                "width": request.width,
                "unit": request.unit,
                "venueType": request.venue_type,
            },
            "generation": {
                "method": interpretation.method,
                "guest_count": request.guest_count,
                "required_tables": required_tables,
                "placed_tables": placed,
                "estimated_capacity": estimated_capacity,
                "feasible": feasible,
                "warnings": list(dict.fromkeys(warning_details)),
                "style_summary": requirements.style_summary,
                "arrangement_notes": requirements.arrangement_notes,
            },
            "objects": layout_objects,
            "metadata": {
                "generator": "deterministic-geometry",
                "aiProvider": interpretation.provider,
                "aiModel": interpretation.model,
                "canonicalUnit": "metres",
                "coordinateSpace": "venue-units",
                "layoutVersion": 2,
                "accessibilityRequirements": access_requirements,
                "guestCount": request.guest_count,
                "seatingStyle": seating_style,
                "tableCapacity": effective_capacity,
                "mandapIncluded": any(item.type == "mandap" for item in objects),
            },
        }


def _frange(start: float, stop: float, step: float):
    value = start
    while value <= stop + 1e-8:
        yield round(value, 3)
        value += step