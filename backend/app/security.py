"""Firebase ID token verification.

The frontend signs in with Firebase Authentication and sends the resulting
ID token as ``Authorization: Bearer <token>``. The backend verifies it with
the Firebase Admin SDK; the verified ``uid`` is the ONLY source of identity
used to locate user data.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol

from app.errors import ServiceUnavailableError
from app.firebase import get_firebase_app


@dataclass(frozen=True)
class AuthenticatedUser:
    uid: str
    email: str | None = None
    name: str | None = None


class InvalidTokenError(Exception):
    """The token is missing, malformed, expired, revoked or for another project."""


class TokenVerifier(Protocol):
    def verify(self, token: str) -> AuthenticatedUser: ...


class FirebaseTokenVerifier:
    def verify(self, token: str) -> AuthenticatedUser:
        from firebase_admin import auth

        app = get_firebase_app()
        try:
            claims = auth.verify_id_token(token, app=app, clock_skew_seconds=10)
        except auth.CertificateFetchError as exc:
            raise ServiceUnavailableError(
                "Could not reach Firebase to verify your session. Please try again."
            ) from exc
        except (auth.InvalidIdTokenError, auth.UserDisabledError, ValueError) as exc:
            raise InvalidTokenError(str(exc)) from exc

        return AuthenticatedUser(uid=claims["uid"], email=claims.get("email"), name=claims.get("name"))
