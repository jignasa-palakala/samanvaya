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
