import re
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, field_validator


def normalize_email(value: str) -> str:
    email = value.strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise ValueError("Enter a valid email address.")
    return email


def validate_password(value: str) -> str:
    if len(value) < 10:
        raise ValueError("Use at least 10 characters.")
    categories = (
        any(character.islower() for character in value),
        any(character.isupper() for character in value),
        any(character.isdigit() for character in value),
        any(not character.isalnum() for character in value),
    )
    if sum(categories) < 3:
        raise ValueError(
            "Use at least three of these: lowercase, uppercase, number, symbol."
        )
    if len(value.encode("utf-8")) > 1024:
        raise ValueError("Password is too long.")
    return value


class SignupRequest(BaseModel):
    name: Annotated[str, Field(min_length=2, max_length=120)]
    email: str
    phone: Annotated[str | None, Field(max_length=32)] = None
    password: str
    terms_accepted: bool

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        name = " ".join(value.split())
        if len(name) < 2:
            raise ValueError("Enter your full name.")
        return name

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        return normalize_email(value)

    @field_validator("phone")
    @classmethod
    def clean_phone(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        phone = value.strip()
        if not re.fullmatch(r"[+()\d.\-\s]{7,32}", phone):
            raise ValueError("Enter a valid phone number.")
        return phone

    @field_validator("password")
    @classmethod
    def strong_password(cls, value: str) -> str:
        return validate_password(value)

    @field_validator("terms_accepted")
    @classmethod
    def require_consent(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Accept the terms and privacy policy to continue.")
        return value


class LoginRequest(BaseModel):
    email: str
    password: Annotated[str, Field(min_length=1, max_length=1024)]
    remember_me: bool = False

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        return normalize_email(value)


class ForgotPasswordRequest(BaseModel):
    email: str

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        return normalize_email(value)


class ResetPasswordRequest(BaseModel):
    token: Annotated[str, Field(min_length=32, max_length=256)]
    password: str

    @field_validator("password")
    @classmethod
    def strong_password(cls, value: str) -> str:
        return validate_password(value)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    email: str
    phone: str | None


class AuthResponse(BaseModel):
    user: UserResponse


class MessageResponse(BaseModel):
    message: str
    reset_url: str | None = None


class GoogleAuthorizationResponse(BaseModel):
    authorization_url: str
