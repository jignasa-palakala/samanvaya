import hashlib
import logging
import os
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import jwt
from psycopg.errors import UniqueViolation
from pwdlib import PasswordHash

from app.database import get_connection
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
    """Authentication logic backed by PostgreSQL (DATABASE_URL).

    Tables are created with schema.sql, not at runtime.
    """

    @staticmethod
    def _user_from_row(row: dict) -> AuthUser:
        return AuthUser(
            id=str(row["id"]),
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
            with get_connection() as connection:
                connection.execute(
                    """
                    INSERT INTO auth_users (id, name, email, phone, password_hash)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (
                        user.id,
                        user.name,
                        user.email,
                        user.phone,
                        password_hasher.hash(password),
                    ),
                )
        except UniqueViolation as error:
            raise AuthError(409, "An account with this email already exists.") from error
        return user

    def authenticate(self, email: str, password: str) -> AuthUser:
        with get_connection() as connection:
            row = connection.execute(
                "SELECT * FROM auth_users WHERE email = %s", (email.strip(),)
            ).fetchone()
        if row is None or row["password_hash"] is None:
            raise AuthError(401, "Email or password is incorrect.")
        if not password_hasher.verify(password, row["password_hash"]):
            raise AuthError(401, "Email or password is incorrect.")
        return self._user_from_row(row)

    def get_user(self, user_id: str) -> AuthUser:
        expired = AuthError(401, "Your session has expired. Please sign in again.")
        try:
            uuid.UUID(user_id)
        except ValueError as error:
            raise expired from error
        with get_connection() as connection:
            row = connection.execute(
                "SELECT * FROM auth_users WHERE id = %s", (user_id,)
            ).fetchone()
        if row is None:
            raise expired
        return self._user_from_row(row)

    def create_password_reset(self, email: str) -> str | None:
        with get_connection() as connection:
            row = connection.execute(
                "SELECT id FROM auth_users WHERE email = %s", (email.strip(),)
            ).fetchone()
            if row is None:
                return None
            token = secrets.token_urlsafe(32)
            token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
            connection.execute(
                "DELETE FROM password_reset_tokens WHERE user_id = %s", (row["id"],)
            )
            connection.execute(
                """
                INSERT INTO password_reset_tokens (token_hash, user_id, expires_at)
                VALUES (%s, %s, now() + interval '30 minutes')
                """,
                (token_hash, row["id"]),
            )
            return token

    def reset_password(self, token: str, password: str) -> None:
        token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
        with get_connection() as connection:
            # Consume the token atomically so it can only be used once.
            row = connection.execute(
                """
                DELETE FROM password_reset_tokens
                WHERE token_hash = %s AND expires_at > now()
                RETURNING user_id
                """,
                (token_hash,),
            ).fetchone()
            if row is None:
                raise AuthError(400, "This password reset link is invalid or expired.")
            connection.execute(
                "UPDATE auth_users SET password_hash = %s WHERE id = %s",
                (password_hasher.hash(password), row["user_id"]),
            )
            connection.execute(
                "DELETE FROM password_reset_tokens WHERE user_id = %s", (row["user_id"],)
            )

    def create_or_link_google_user(
        self, email: str, name: str, google_sub: str
    ) -> AuthUser:
        with get_connection() as connection:
            row = connection.execute(
                "SELECT * FROM auth_users WHERE google_sub = %s", (google_sub,)
            ).fetchone()
            if row is not None:
                return self._user_from_row(row)

            row = connection.execute(
                "UPDATE auth_users SET google_sub = %s WHERE email = %s RETURNING *",
                (google_sub, email),
            ).fetchone()
            if row is not None:
                return self._user_from_row(row)

            user = AuthUser(
                id=str(uuid.uuid4()), name=name, email=email, phone=None, google_sub=google_sub
            )
            connection.execute(
                """
                INSERT INTO auth_users (id, name, email, google_sub)
                VALUES (%s, %s, %s, %s)
                """,
                (user.id, user.name, user.email, google_sub),
            )
            return user