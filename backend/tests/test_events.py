from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routes.auth import get_auth_service
from app.routes.events import get_event_service
from app.services.auth_service import AuthService
from app.services.events import EventService


def event_payload(event_date: date, **overrides) -> dict:
    payload = {
        "name": "The Garden Wedding",
        "event_type": "Wedding",
        "host_names": "Avery and Jordan",
        "description": "A day together with our favourite people.",
        "event_date": event_date.isoformat(),
        "start_time": "16:00",
        "end_time": "23:00",
        "timezone": "Asia/Kolkata",
        "venue_name": "Rosewood Estate",
        "venue_address": "12 Garden Lane, Jaipur",
        "venue_setting": "Outdoor",
        "venue_length": 120,
        "venue_width": 90,
        "venue_unit": "feet",
        "venue_capacity": 250,
        "expected_guest_count": 180,
        "seating_preference": "Mixed",
        "preferred_table_capacity": 10,
        "dining_requirements": "Vegetarian and vegan options",
        "accessibility_requirements": "",
        "vip_seating_requirements": "Front-row seats for grandparents",
        "family_considerations": "",
        "additional_notes": "",
    }
    return {**payload, **overrides}


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("JWT_SECRET", "test-secret-value-that-is-at-least-32-chars")
    monkeypatch.setenv("DEBUG", "true")
    database_path = str(tmp_path / "events.sqlite3")
    monkeypatch.setenv("AUTH_DATABASE_PATH", database_path)
    auth_service = AuthService(database_path)
    event_service = EventService()
    app.dependency_overrides[get_auth_service] = lambda: auth_service
    app.dependency_overrides[get_event_service] = lambda: event_service
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.pop(get_auth_service, None)
    app.dependency_overrides.pop(get_event_service, None)


def future_date(days: int) -> date:
    return datetime.now(ZoneInfo("Asia/Kolkata")).date() + timedelta(days=days)


def create_organiser(client: TestClient, email: str) -> None:
    response = client.post(
        "/api/auth/signup",
        json={
            "name": email.split("@")[0].title(),
            "email": email,
            "password": "PlanTogether123!",
            "terms_accepted": True,
        },
    )
    assert response.status_code == 201


def test_events_require_authentication_and_persist(client):
    assert client.get("/api/events").status_code == 401
    create_organiser(client, "first@example.com")

    created = client.post("/api/events", json=event_payload(future_date(40)))
    assert created.status_code == 201
    event = created.json()
    assert event["name"] == "The Garden Wedding"
    assert event["organiser_id"]

    persistent_service = EventService()
    assert persistent_service.get(event["organiser_id"], event["id"]).name == event["name"]


def test_events_are_date_sorted_and_organiser_scoped(client):
    create_organiser(client, "first@example.com")
    later = client.post(
        "/api/events",
        json=event_payload(future_date(90), name="Later celebration"),
    ).json()
    sooner = client.post(
        "/api/events",
        json=event_payload(future_date(20), name="Sooner celebration"),
    ).json()
    assert [event["id"] for event in client.get("/api/events").json()] == [
        sooner["id"],
        later["id"],
    ]

    client.post("/api/auth/logout")
    create_organiser(client, "second@example.com")
    assert client.get("/api/events").json() == []
    assert client.get(f"/api/events/{later['id']}").status_code == 404
    assert client.put(
        f"/api/events/{later['id']}",
        json=event_payload(future_date(80)),
    ).status_code == 404
    assert client.delete(f"/api/events/{later['id']}").status_code == 404


def test_event_update_delete_and_validation(client):
    create_organiser(client, "organiser@example.com")
    created = client.post("/api/events", json=event_payload(future_date(60)))
    event_id = created.json()["id"]

    updated = client.put(
        f"/api/events/{event_id}",
        json=event_payload(future_date(30), name="Avery and Jordan's reception"),
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Avery and Jordan's reception"
    assert client.post(
        "/api/events",
        json=event_payload(future_date(-1), name="A past celebration"),
    ).status_code == 422
    assert client.delete(f"/api/events/{event_id}").status_code == 204
    assert client.get(f"/api/events/{event_id}").status_code == 404


def test_layout_save_load_is_event_scoped(client):
    create_organiser(client, "layout@example.com")
    created = client.post("/api/events", json=event_payload(future_date(50)))
    event_id = created.json()["id"]

    layout_payload = {
        "venue": {"name": "Rosewood Estate", "length": 120, "width": 90, "unit": "feet"},
        "objects": [{
            "id": "round-table-1",
            "type": "round_table",
            "name": "Round dining table",
            "category": "Dining",
            "x": 300,
            "y": 240,
            "width": 100,
            "height": 100,
            "rotation": 0,
            "fill": "#F8F5EF",
            "accent": "#C6A46A",
            "capacity": 10,
        }],
        "metadata": {"snapToGrid": True, "zoom": 0.9},
    }

    saved = client.put(f"/api/events/{event_id}/layout", json=layout_payload)
    assert saved.status_code == 200
    assert saved.json()["event_id"] == event_id
    assert saved.json()["objects"][0]["capacity"] == 10

    loaded = client.get(f"/api/events/{event_id}/layout")
    assert loaded.status_code == 200
    assert loaded.json()["objects"] == layout_payload["objects"]

    client.post("/api/auth/logout")
    create_organiser(client, "other-layout@example.com")
    assert client.get(f"/api/events/{event_id}/layout").status_code == 404


def test_layout_generation_validation_and_venue_alias(client):
    create_organiser(client, "generated-layout@example.com")
    created = client.post("/api/events", json=event_payload(future_date(55)))
    event_id = created.json()["id"]

    generated = client.post(
        f"/api/events/{event_id}/venue/generate-layout",
        json={
            "venue_name": "Rosewood Estate",
            "length": 120,
            "width": 90,
            "unit": "feet",
            "venue_type": "Outdoor",
            "guest_count": 250,
            "seating_style": "Round",
            "table_capacity": 10,
            "stage_position": "North",
            "dance_floor": True,
            "buffet": True,
            "entrance_location": "South",
            "exit_location": "North",
            "accessibility_requirements": "Wide accessible aisle",
            "instructions": "Luxury Indian wedding reception",
        },
    )
    assert generated.status_code == 200
    layout = generated.json()
    assert layout["event_id"] == event_id
    assert layout["metadata"]["generator"] == "deterministic-geometry"
    assert any(item["type"] == "stage_platform" for item in layout["objects"])
    assert any(item["type"] == "dance_floor" for item in layout["objects"])
    assert any(item["type"] == "round_table" for item in layout["objects"])

    validation = client.post(
        f"/api/events/{event_id}/venue/validate",
        json={"venue": layout["venue"], "objects": layout["objects"]},
    )
    assert validation.status_code == 200
    assert "warnings" in validation.json()

    venue = client.get(f"/api/events/{event_id}/venue")
    assert venue.status_code == 200
    assert venue.json()["name"] == "Rosewood Estate"


def test_layout_generation_respects_seating_capacity_and_reserved_zones(client):
    create_organiser(client, "arranged-layout@example.com")
    created = client.post("/api/events", json=event_payload(future_date(55)))
    event_id = created.json()["id"]

    generated = client.post(
        f"/api/events/{event_id}/venue/generate-layout",
        json={
            "venue_name": "Rosewood Estate",
            "length": 120,
            "width": 90,
            "unit": "feet",
            "venue_type": "Indoor",
            "guest_count": 250,
            "seating_style": "Round",
            "table_capacity": 10,
            "stage_position": "North",
            "dance_floor": True,
            "buffet": True,
            "entrance_location": "South",
            "exit_location": "North",
            "accessibility_requirements": "Keep a 4 foot aisle",
            "instructions": "Arrange round tables around the central dance floor",
        },
    )
    assert generated.status_code == 200
    layout = generated.json()
    tables = [item for item in layout["objects"] if item["type"] in {"round_table", "rect_table"}]
    assert sum(item["capacity"] for item in tables) >= 250

    reserved_types = {"stage_platform", "dance_floor", "buffet", "entrance", "exit", "walkway"}
    reserved = [item for item in layout["objects"] if item["type"] in reserved_types]
    for table in tables:
        for zone in reserved:
            overlap = (
                table["x"] < zone["x"] + zone["width"]
                and table["x"] + table["width"] > zone["x"]
                and table["y"] < zone["y"] + zone["height"]
                and table["y"] + table["height"] > zone["y"]
            )
            assert overlap is False


def test_layout_generation_reports_infeasible_capacity(client):
    create_organiser(client, "infeasible-layout@example.com")
    created = client.post("/api/events", json=event_payload(future_date(60)))
    event_id = created.json()["id"]

    generated = client.post(
        f"/api/events/{event_id}/venue/generate-layout",
        json={
            "venue_name": "Small Hall",
            "length": 20,
            "width": 10,
            "unit": "metres",
            "venue_type": "Indoor",
            "guest_count": 500,
            "seating_style": "Round",
            "table_capacity": 10,
            "stage_position": "North",
            "dance_floor": True,
            "buffet": True,
            "entrance_location": "South",
            "exit_location": "North",
            "accessibility_requirements": "Wide aisle",
            "instructions": "Keep the layout spacious",
        },
    )
    assert generated.status_code == 200
    layout = generated.json()
    assert layout["generation"]["feasible"] is False
    assert layout["generation"]["estimated_capacity"] < 500
    assert layout["generation"]["warnings"]
