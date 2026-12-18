from urllib.parse import parse_qs, urlparse

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routes.auth import get_auth_service
from app.services.auth_service import AuthService


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("JWT_SECRET", "test-secret-value-that-is-at-least-32-chars")
    monkeypatch.setenv("DEBUG", "true")
    monkeypatch.setenv("AUTH_DATABASE_PATH", str(tmp_path / "auth.sqlite3"))
    service = AuthService(str(tmp_path / "auth.sqlite3"))
    app.dependency_overrides[get_auth_service] = lambda: service
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.pop(get_auth_service, None)


def signup(client: TestClient, email: str = "planner@example.com") -> dict:
    return client.post(
        "/api/auth/signup",
        json={
            "name": "Avery Planner",
            "email": email,
            "phone": "+1 555 123 4567",
            "password": "PlanTogether123!",
            "terms_accepted": True,
        },
    )


def test_signup_sets_httponly_cookie_and_me_returns_safe_profile(client):
    response = signup(client, "  AVERY@example.com ")

    assert response.status_code == 201
    assert response.json()["user"]["email"] == "avery@example.com"
    assert "password" not in response.json()
    assert "password_hash" not in response.json()
    assert "httponly" in response.headers["set-cookie"].lower()
    assert client.get("/api/auth/me").json()["name"] == "Avery Planner"


def test_signup_requires_consent_and_reasonable_password(client):
    missing_consent = client.post(
        "/api/auth/signup",
        json={
            "name": "Avery Planner",
            "email": "avery@example.com",
            "password": "PlanTogether123!",
            "terms_accepted": False,
        },
    )
    weak_password = client.post(
        "/api/auth/signup",
        json={
            "name": "Avery Planner",
            "email": "avery@example.com",
            "password": "password",
            "terms_accepted": True,
        },
    )

    assert missing_consent.status_code == 422
    assert weak_password.status_code == 422


def test_local_signup_and_login_work_without_env_file(client, monkeypatch):
    monkeypatch.delenv("DEBUG", raising=False)
    monkeypatch.delenv("JWT_SECRET", raising=False)
    assert signup(client).status_code == 201
    client.post("/api/auth/logout")
    response = client.post(
        "/api/auth/login",
        json={
            "email": "planner@example.com",
            "password": "PlanTogether123!",
            "remember_me": False,
        },
    )
    assert response.status_code == 200


def test_missing_production_secret_does_not_create_orphan_account(client, monkeypatch):
    monkeypatch.setenv("DEBUG", "false")
    monkeypatch.delenv("JWT_SECRET", raising=False)
    assert signup(client).status_code == 500

    monkeypatch.setenv("DEBUG", "true")
    assert signup(client).status_code == 201


def test_login_remember_me_and_logout(client):
    assert signup(client).status_code == 201
    client.post("/api/auth/logout")

    response = client.post(
        "/api/auth/login",
        json={
            "email": "planner@example.com",
            "password": "PlanTogether123!",
            "remember_me": True,
        },
    )
    assert response.status_code == 200
    assert "max-age=2592000" in response.headers["set-cookie"].lower()
    assert client.get("/api/auth/me").status_code == 200

    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/auth/me").status_code == 401


def test_password_reset_token_is_one_time_and_updates_password(client):
    assert signup(client).status_code == 201
    client.post("/api/auth/logout")
    reset_response = client.post(
        "/api/auth/forgot-password",
        json={"email": "planner@example.com"},
    )
    reset_url = reset_response.json()["reset_url"]
    token = parse_qs(urlparse(reset_url).query)["token"][0]

    updated = client.post(
        "/api/auth/reset-password",
        json={"token": token, "password": "AnewPlanForUs123!"},
    )
    assert updated.status_code == 200
    assert client.post(
        "/api/auth/reset-password",
        json={"token": token, "password": "AnotherPlanForUs123!"},
    ).status_code == 400
    assert client.post(
        "/api/auth/login",
        json={
            "email": "planner@example.com",
            "password": "PlanTogether123!",
            "remember_me": False,
        },
    ).status_code == 401
    assert client.post(
        "/api/auth/login",
        json={
            "email": "planner@example.com",
            "password": "AnewPlanForUs123!",
            "remember_me": False,
        },
    ).status_code == 200


def test_google_oauth_requires_credentials_and_protects_state(client, monkeypatch):
    monkeypatch.delenv("GOOGLE_CLIENT_ID", raising=False)
    monkeypatch.delenv("GOOGLE_CLIENT_SECRET", raising=False)
    monkeypatch.delenv("GOOGLE_REDIRECT_URI", raising=False)
    assert client.get("/api/auth/google").status_code == 503

    monkeypatch.setenv("GOOGLE_CLIENT_ID", "client-id")
    monkeypatch.setenv("GOOGLE_CLIENT_SECRET", "client-secret")
    monkeypatch.setenv(
        "GOOGLE_REDIRECT_URI", "http://localhost:8000/api/auth/google/callback"
    )
    start = client.get("/api/auth/google")
    assert start.status_code == 200
    assert "accounts.google.com" in start.json()["authorization_url"]
    callback = client.get(
        "/api/auth/google/callback?code=unused&state=not-the-issued-state",
        follow_redirects=False,
    )
    assert callback.status_code == 303
    assert "invalid_state" in callback.headers["location"]


def test_google_oauth_callback_creates_and_signs_in_organiser(client, monkeypatch):
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "client-id")
    monkeypatch.setenv("GOOGLE_CLIENT_SECRET", "client-secret")
    monkeypatch.setenv(
        "GOOGLE_REDIRECT_URI", "http://localhost:8000/api/auth/google/callback"
    )

    class OAuthResponse:
        def __init__(self, content):
            self.content = content

        def raise_for_status(self):
            return None

        def json(self):
            return self.content

    class GoogleClient:
        def __init__(self, timeout):
            self.timeout = timeout

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc_value, traceback):
            return None

        async def post(self, url, data):
            assert url == "https://oauth2.googleapis.com/token"
            assert data["client_id"] == "client-id"
            return OAuthResponse({"access_token": "google-access-token"})

        async def get(self, url, headers):
            assert url == "https://openidconnect.googleapis.com/v1/userinfo"
            assert headers["Authorization"] == "Bearer google-access-token"
            return OAuthResponse(
                {
                    "sub": "google-user-123",
                    "email": "google.organiser@example.com",
                    "email_verified": True,
                    "name": "Google Organiser",
                }
            )

    monkeypatch.setattr("app.routes.auth.httpx.AsyncClient", GoogleClient)
    start = client.get("/api/auth/google")
    state = parse_qs(urlparse(start.json()["authorization_url"]).query)["state"][0]
    callback = client.get(
        f"/api/auth/google/callback?code=google-code&state={state}",
        follow_redirects=False,
    )

    assert callback.status_code == 303
    assert callback.headers["location"] == "http://localhost:5173/auth/callback"
    profile = client.get("/api/auth/me")
    assert profile.status_code == 200
    assert profile.json()["name"] == "Google Organiser"
    assert profile.json()["email"] == "google.organiser@example.com"
    assert profile.json()["phone"] is None
