import hashlib
import logging
import os
import secrets
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Iterator
from urllib.parse import urlencode

import jwt
from pwdlib import PasswordHash

from app.models.auth import AuthUser

logger = logging.getLogger(__name__)
password_hasher = PasswordHash.recommended()
development_jwt_secret = secrets.token_urlsafe(48)


class AuthError(Exception):
    def __init__(self, status_code: int, detail: str):
        self.status_code = status_code
        self.detail = detail
        super().__init__(detail)


def is_debug() -> bool:
    return os.getenv("DEBUG", "true").strip().lower() in {"1", "true", "yes"}


def frontend_url() -> str:
    return os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")


def oauth_configuration() -> tuple[str, str, str] | None:
    client_id = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    client_secret = os.getenv("GOOGLE_CLIENT_SECRET", "").strip()
    redirect_uri = os.getenv("GOOGLE_REDIRECT_URI", "").strip()
    if not client_id or not client_secret or not redirect_uri:
        return None
    return client_id, client_secret, redirect_uri


def google_authorization_url(client_id: str, redirect_uri: str, state: str) -> str:
    query = urlencode(
        {
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "prompt": "select_account",
        }
    )
    return f"https://accounts.google.com/o/oauth2/v2/auth?{query}"


class AuthService:
    def __init__(self, database_path: str | None = None):
        default_path = Path(__file__).resolve().parents[2] / "data" / "auth.sqlite3"
        self.database_path = Path(
            database_path or os.getenv("AUTH_DATABASE_PATH", str(default_path))
        )
        self.database_path.parent.mkdir(parents=True, exist_ok=True)
        self._initialize_database()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.database_path, timeout=10)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        return connection

    @contextmanager
    def _connection(self) -> Iterator[sqlite3.Connection]:
        connection = self._connect()
        try:
            with connection:
                yield connection
        finally:
            connection.close()

    def _initialize_database(self) -> None:
        with self._connection() as connection:
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS auth_users (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    email TEXT NOT NULL UNIQUE,
                    phone TEXT,
                    password_hash TEXT,
                    google_sub TEXT UNIQUE,
                    created_at TEXT NOT NULL
                )
                """
            )
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS password_reset_tokens (
                    token_hash TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
                    expires_at TEXT NOT NULL
                )
                """
            )

    @staticmethod
    def _user_from_row(row: sqlite3.Row) -> AuthUser:
        return AuthUser(
            id=row["id"],
            name=row["name"],
            email=row["email"],
            phone=row["phone"],
            google_sub=row["google_sub"],
        )

    @staticmethod
    def _jwt_secret() -> str:
        configured_secret = os.getenv("JWT_SECRET", "").strip()
        if configured_secret:
            if len(configured_secret) < 32:
                raise AuthError(
                    500, "JWT_SECRET must contain at least 32 characters."
                )
            return configured_secret
        if is_debug():
            logger.warning(
                "JWT_SECRET is unset; using a temporary development secret. "
                "Set JWT_SECRET to keep sessions valid across restarts."
            )
            return development_jwt_secret
        raise AuthError(
            500,
            "Authentication is not configured. Set JWT_SECRET or enable DEBUG "
            "for local development only.",
        )

    @classmethod
    def ensure_token_configuration(cls) -> None:
        cls._jwt_secret()

    @classmethod
    def issue_token(cls, user_id: str, remember_me: bool = False) -> str:
        now = datetime.now(timezone.utc)
        lifetime = timedelta(days=30 if remember_me else 1)
        return jwt.encode(
            {
                "sub": user_id,
                "iat": now,
                "exp": now + lifetime,
                "iss": "samanvaya",
            },
            cls._jwt_secret(),
            algorithm="HS256",
        )

    @classmethod
    def user_id_from_token(cls, token: str) -> str:
        try:
            payload = jwt.decode(
                token,
                cls._jwt_secret(),
                algorithms=["HS256"],
                issuer="samanvaya",
                options={"require": ["sub", "exp", "iat", "iss"]},
            )
            return str(payload["sub"])
        except (jwt.InvalidTokenError, KeyError) as error:
            raise AuthError(401, "Your session has expired. Please sign in again.") from error

    def create_user(
        self, name: str, email: str, phone: str | None, password: str
    ) -> AuthUser:
        user = AuthUser(id=str(uuid.uuid4()), name=name, email=email, phone=phone)
        try:
            with self._connection() as connection:
                connection.execute(
                    """
                    INSERT INTO auth_users
                        (id, name, email, phone, password_hash, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        user.id,
                        user.name,
                        user.email,
                        user.phone,
                        password_hasher.hash(password),
                        datetime.now(timezone.utc).isoformat(),
                    ),
                )
        except sqlite3.IntegrityError as error:
            raise AuthError(409, "An account with this email already exists.") from error
        return user

    def authenticate(self, email: str, password: str) -> AuthUser:
        with self._connection() as connection:
            row = connection.execute(
                "SELECT * FROM auth_users WHERE email = ?", (email,)
            ).fetchone()
        if row is None or row["password_hash"] is None:
            raise AuthError(401, "Email or password is incorrect.")
        if not password_hasher.verify(password, row["password_hash"]):
            raise AuthError(401, "Email or password is incorrect.")
        return self._user_from_row(row)

    def get_user(self, user_id: str) -> AuthUser:
        with self._connection() as connection:
            row = connection.execute(
                "SELECT * FROM auth_users WHERE id = ?", (user_id,)
            ).fetchone()
        if row is None:
            raise AuthError(401, "Your session has expired. Please sign in again.")
        return self._user_from_row(row)

    def create_password_reset(self, email: str) -> str | None:
        with self._connection() as connection:
            row = connection.execute(
                "SELECT id FROM auth_users WHERE email = ?", (email,)
            ).fetchone()
            if row is None:
                return None
            token = secrets.token_urlsafe(32)
            token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
            expires_at = (datetime.now(timezone.utc) + timedelta(minutes=30)).isoformat()
            connection.execute(
                "DELETE FROM password_reset_tokens WHERE user_id = ?", (row["id"],)
            )
            connection.execute(
                """
                INSERT INTO password_reset_tokens (token_hash, user_id, expires_at)
                VALUES (?, ?, ?)
                """,
                (token_hash, row["id"], expires_at),
            )
            return token

    def reset_password(self, token: str, password: str) -> None:
        token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
        now = datetime.now(timezone.utc).isoformat()
        with self._connection() as connection:
            row = connection.execute(
                """
                SELECT user_id FROM password_reset_tokens
                WHERE token_hash = ? AND expires_at > ?
                """,
                (token_hash, now),
            ).fetchone()
            if row is None:
                raise AuthError(400, "This password reset link is invalid or expired.")
            connection.execute(
                "UPDATE auth_users SET password_hash = ? WHERE id = ?",
                (password_hasher.hash(password), row["user_id"]),
            )
            connection.execute(
                "DELETE FROM password_reset_tokens WHERE user_id = ?", (row["user_id"],)
            )

    def create_or_link_google_user(
        self, email: str, name: str, google_sub: str
    ) -> AuthUser:
        with self._connection() as connection:
            row = connection.execute(
                "SELECT * FROM auth_users WHERE google_sub = ?", (google_sub,)
            ).fetchone()
            if row is not None:
                return self._user_from_row(row)

            row = connection.execute(
                "SELECT * FROM auth_users WHERE email = ?", (email,)
            ).fetchone()
            if row is not None:
                connection.execute(
                    "UPDATE auth_users SET google_sub = ? WHERE id = ?",
                    (google_sub, row["id"]),
                )
                row = connection.execute(
                    "SELECT * FROM auth_users WHERE id = ?", (row["id"],)
                ).fetchone()
                return self._user_from_row(row)

            user = AuthUser(
                id=str(uuid.uuid4()), name=name, email=email, phone=None, google_sub=google_sub
            )
            connection.execute(
                """
                INSERT INTO auth_users (id, name, email, google_sub, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    user.id,
                    user.name,
                    user.email,
                    google_sub,
                    datetime.now(timezone.utc).isoformat(),
                ),
            )
            return user
