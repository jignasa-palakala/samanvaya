from dataclasses import dataclass


@dataclass(frozen=True)
class AuthUser:
    id: str
    name: str
    email: str
    phone: str | None
    google_sub: str | None = None
