# Local development

Samanvaya's development authentication service stores organiser accounts in a
local SQLite database at `backend/data/auth.sqlite3`. Passwords are hashed with
Argon2; browser sessions use HttpOnly JWT cookies. This local setup is not AWS
Cognito and is intended for development.

## Backend

From the repository root in PowerShell:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Set `JWT_SECRET` in `backend\.env` to a persistent random secret:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Paste the printed value into `.env`, then start the API:

```powershell
uvicorn app.main:app --reload
```

The API is available at `http://localhost:8000`; interactive API documentation
is at `http://localhost:8000/docs`.

## Frontend

In another terminal from the repository root:

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173` (or `http://127.0.0.1:5173`). The API client
defaults to the same hostname on port 8000, avoiding cookie host mismatches.
`VITE_API_BASE_URL` can override that public API address; it is not a secret.
Browser authentication is sent using an HttpOnly cookie; JWTs are not stored
in local storage.
When no backend `.env` is present, the API defaults to local development mode
and uses a temporary random signing key. Set `JWT_SECRET` to keep browser
sessions valid across backend restarts. In production, explicitly set
`DEBUG=false` and provide a persistent secret of at least 32 characters.

## Events

The authenticated homepage includes the event gallery and invitation-style
event creation flow. Event data is stored in the same SQLite file selected by
`AUTH_DATABASE_PATH` (by default, `backend/data/auth.sqlite3`); the backend
creates the `events` table and organiser/date index on startup. Each row has a
UUID, an organiser foreign key, event date, JSON event details, and creation
and update timestamps. Deleting an organiser cascades to their events.

The organiser-scoped API is:

- `GET /api/events` and `POST /api/events`
- `GET /api/events/{event_id}`, `PUT /api/events/{event_id}`, and
  `DELETE /api/events/{event_id}`

Requests use the existing HttpOnly authentication cookie. Event lists are
ordered by date and events owned by another organiser are not accessible.
Event data is local development persistence, not AWS Cognito or DynamoDB.

## Google OAuth (optional)

In Google Cloud Console, create an OAuth 2.0 Client ID for a Web application.
Add `http://localhost:8000/api/auth/google/callback` as an authorised redirect
URI. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `backend\.env`, and
set `GOOGLE_REDIRECT_URI` to that exact redirect URI. Never put the client
secret in a `VITE_` variable. If these values are missing, Google sign-in shows
the backend configuration error instead of pretending to authenticate.

Password reset links are returned only in development mode (`DEBUG=true`) so
the complete flow can be exercised without an email provider. In production,
configure a trusted email delivery service before enabling password reset;
the endpoint returns a clear configuration error rather than silently claiming
an email was sent. For deployment, use HTTPS, a persistent random `JWT_SECRET`,
an appropriate durable database, and a production email provider.

## Tests

From the repository root:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest
```

Frontend type-check and production build:

```powershell
cd frontend
npm run build
```