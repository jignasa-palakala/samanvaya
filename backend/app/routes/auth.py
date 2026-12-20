import logging
import secrets
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse

from app.models.auth import AuthUser
from app.schemas.auth import (
    AuthResponse,
    ForgotPasswordRequest,
    GoogleAuthorizationResponse,
    LoginRequest,
    MessageResponse,
    ResetPasswordRequest,
    SignupRequest,
    UserResponse,
)
from app.services.auth_service import (
    AuthError,
    AuthService,
    frontend_url,
    google_authorization_url,
    is_debug,
    oauth_configuration,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/auth", tags=["authentication"])
SESSION_COOKIE = "samanvaya_session"
OAUTH_STATE_COOKIE = "samanvaya_oauth_state"


def get_auth_service() -> AuthService:
    return AuthService()


def _set_session_cookie(
    response: Response, user: AuthUser, remember_me: bool = False
) -> None:
    token = AuthService.issue_token(user.id, remember_me=remember_me)
    response.set_cookie(
        key=SESSION_COOKIE,
        value=token,
        max_age=60 * 60 * 24 * (30 if remember_me else 1) if remember_me else None,
        httponly=True,
        secure=True,
        samesite="none",
        path="/",
    )


def _user_response(user: AuthUser) -> UserResponse:
    return UserResponse(id=user.id, name=user.name, email=user.email, phone=user.phone)


def _raise_auth_error(error: AuthError) -> None:
    raise HTTPException(status_code=error.status_code, detail=error.detail) from error


def get_current_user(
    request: Request,
    auth_service: AuthService = Depends(get_auth_service),
) -> AuthUser:
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        raise HTTPException(status_code=401, detail="Please sign in to continue.")
    try:
        return auth_service.get_user(AuthService.user_id_from_token(token))
    except AuthError as error:
        _raise_auth_error(error)


@router.post("/signup", response_model=AuthResponse, status_code=201)
def signup(
    payload: SignupRequest,
    response: Response,
    auth_service: AuthService = Depends(get_auth_service),
) -> AuthResponse:
    try:
        AuthService.ensure_token_configuration()
        user = auth_service.create_user(
            name=payload.name,
            email=payload.email,
            phone=payload.phone,
            password=payload.password,
        )
        _set_session_cookie(response, user)
        return AuthResponse(user=_user_response(user))
    except AuthError as error:
        _raise_auth_error(error)


@router.post("/login", response_model=AuthResponse)
def login(
    payload: LoginRequest,
    response: Response,
    auth_service: AuthService = Depends(get_auth_service),
) -> AuthResponse:
    try:
        AuthService.ensure_token_configuration()
        user = auth_service.authenticate(payload.email, payload.password)
        _set_session_cookie(response, user, remember_me=payload.remember_me)
        return AuthResponse(user=_user_response(user))
    except AuthError as error:
        _raise_auth_error(error)


@router.get("/me", response_model=UserResponse)
def me(user: AuthUser = Depends(get_current_user)) -> UserResponse:
    return _user_response(user)


@router.post("/forgot-password", response_model=MessageResponse)
def forgot_password(
    payload: ForgotPasswordRequest,
    auth_service: AuthService = Depends(get_auth_service),
) -> MessageResponse:
    token = auth_service.create_password_reset(payload.email)
    if token is not None and not is_debug():
        raise HTTPException(
            status_code=503,
            detail=(
                "Password reset email delivery is not configured. "
                "Contact the site administrator."
            ),
        )
    reset_url = (
        f"{frontend_url()}/reset-password?{urlencode({'token': token})}"
        if token is not None
        else None
    )
    return MessageResponse(
        message=(
            "If an account exists for that email, password reset instructions "
            "are on their way."
        ),
        reset_url=reset_url,
    )


@router.post("/reset-password", response_model=MessageResponse)
def reset_password(
    payload: ResetPasswordRequest,
    auth_service: AuthService = Depends(get_auth_service),
) -> MessageResponse:
    try:
        auth_service.reset_password(payload.token, payload.password)
    except AuthError as error:
        _raise_auth_error(error)
    return MessageResponse(message="Your password has been updated. You can now sign in.")


@router.post("/logout", response_model=MessageResponse)
def logout(response: Response) -> MessageResponse:
    response.delete_cookie(
        key=SESSION_COOKIE,
        httponly=True,
        secure=True,
        samesite="none",
        path="/",
    )
    return MessageResponse(message="You have been signed out.")


@router.get("/google", response_model=GoogleAuthorizationResponse)
def google_login(response: Response) -> GoogleAuthorizationResponse:
    configuration = oauth_configuration()
    if configuration is None:
        raise HTTPException(
            status_code=503,
            detail=(
                "Google sign-in is not configured. Set GOOGLE_CLIENT_ID, "
                "GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI on the backend."
            ),
        )
    client_id, _, redirect_uri = configuration
    state = secrets.token_urlsafe(32)
    response.set_cookie(
        key=OAUTH_STATE_COOKIE,
        value=state,
        max_age=600,
        httponly=True,
        secure=not is_debug(),
        # The frontend and API are on different sites in production, and a Lax
        # cookie set from a cross-site fetch response is rejected by browsers.
        samesite="lax" if is_debug() else "none",
        path="/api/auth/google/callback",
    )
    return GoogleAuthorizationResponse(
        authorization_url=google_authorization_url(client_id, redirect_uri, state)
    )


@router.get("/google/callback")
async def google_callback(
    request: Request,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    auth_service: AuthService = Depends(get_auth_service),
) -> RedirectResponse:
    def callback_redirect(error_code: str | None = None) -> RedirectResponse:
        query = urlencode({"error": error_code}) if error_code else ""
        url = f"{frontend_url()}/auth/callback"
        return RedirectResponse(f"{url}?{query}" if query else url, status_code=303)

    expected_state = request.cookies.get(OAUTH_STATE_COOKIE)
    if not state or not expected_state or not secrets.compare_digest(state, expected_state):
        result = callback_redirect("invalid_state")
        result.delete_cookie(OAUTH_STATE_COOKIE, path="/api/auth/google/callback")
        return result
    if error or not code:
        result = callback_redirect("google_cancelled")
        result.delete_cookie(OAUTH_STATE_COOKIE, path="/api/auth/google/callback")
        return result

    configuration = oauth_configuration()
    if configuration is None:
        result = callback_redirect("google_not_configured")
        result.delete_cookie(OAUTH_STATE_COOKIE, path="/api/auth/google/callback")
        return result

    client_id, client_secret, redirect_uri = configuration
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            token_response = await client.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "code": code,
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "redirect_uri": redirect_uri,
                    "grant_type": "authorization_code",
                },
            )
            token_response.raise_for_status()
            access_token = token_response.json().get("access_token")
            if not isinstance(access_token, str) or not access_token:
                raise ValueError("Google did not return an access token.")
            profile_response = await client.get(
                "https://openidconnect.googleapis.com/v1/userinfo",
                headers={"Authorization": f"Bearer {access_token}"},
            )
            profile_response.raise_for_status()
            profile = profile_response.json()
    except (httpx.HTTPError, ValueError):
        logger.exception("Google OAuth exchange failed.")
        result = callback_redirect("google_sign_in_failed")
        result.delete_cookie(OAUTH_STATE_COOKIE, path="/api/auth/google/callback")
        return result

    email = profile.get("email")
    name = profile.get("name")
    google_sub = profile.get("sub")
    if (
        profile.get("email_verified") is not True
        or not isinstance(email, str)
        or not isinstance(name, str)
        or not isinstance(google_sub, str)
    ):
        result = callback_redirect("google_profile_incomplete")
        result.delete_cookie(OAUTH_STATE_COOKIE, path="/api/auth/google/callback")
        return result

    try:
        AuthService.ensure_token_configuration()
        user = auth_service.create_or_link_google_user(
            email=email.strip().lower(),
            name=name.strip(),
            google_sub=google_sub,
        )
        result = callback_redirect()
        _set_session_cookie(result, user, remember_me=True)
        result.delete_cookie(OAUTH_STATE_COOKIE, path="/api/auth/google/callback")
        return result
    except AuthError:
        logger.exception("Could not create or link the Google user.")
        result = callback_redirect("google_sign_in_failed")
        result.delete_cookie(OAUTH_STATE_COOKIE, path="/api/auth/google/callback")
        return result