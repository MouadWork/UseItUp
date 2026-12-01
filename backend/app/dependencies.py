"""FastAPI dependencies shared by all routers.

Each one can be swapped in tests with ``app.dependency_overrides``:
the tests replace the Firebase token verifier, Firestore, the clock and the
Open Food Facts client with fakes, so no credentials or network are needed.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from functools import lru_cache
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import get_settings
from app.errors import AuthError
from app.firebase import get_firestore_client
from app.models.user import UserProfile
from app.repositories.base import Repositories
from app.repositories.firestore import build_firestore_repositories
from app.security import AuthenticatedUser, FirebaseTokenVerifier, InvalidTokenError, TokenVerifier
from app.services.product_lookup import OpenFoodFactsClient, ProductLookup
from app.services.user_service import get_or_create_profile
from app.utils.dates import get_zone, today_in, utc_now

_bearer = HTTPBearer(auto_error=False, description="Firebase ID token")


# --- Swappable building blocks -----------------------------------------------------


def get_token_verifier() -> TokenVerifier:
    return FirebaseTokenVerifier()


@lru_cache
def _firestore_repositories() -> Repositories:
    return build_firestore_repositories(get_firestore_client())


def get_repositories() -> Repositories:
    return _firestore_repositories()


def get_now() -> datetime:
    return utc_now()


def get_product_lookup() -> ProductLookup:
    settings = get_settings()
    return OpenFoodFactsClient(
        base_url=settings.open_food_facts_url,
        timeout_seconds=settings.open_food_facts_timeout_seconds,
        user_agent=settings.http_user_agent,
    )


# --- Authentication -------------------------------------------------------------------


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    verifier: Annotated[TokenVerifier, Depends(get_token_verifier)],
) -> AuthenticatedUser:
    if credentials is None or not credentials.credentials:
        raise AuthError("Missing sign-in token. Send 'Authorization: Bearer <Firebase ID token>'.")
    try:
        return verifier.verify(credentials.credentials)
    except InvalidTokenError as exc:
        raise AuthError("Your session is invalid or has expired. Please sign in again.") from exc


CurrentUser = Annotated[AuthenticatedUser, Depends(get_current_user)]


# --- Per-request context -------------------------------------------------------------


@dataclass(frozen=True)
class RequestContext:
    """Everything a route needs: who is calling, their data and "now"."""

    user: AuthenticatedUser
    profile: UserProfile
    repos: Repositories
    now: datetime
    zone: ZoneInfo
    today: date  # today's date in the user's time zone

    @property
    def uid(self) -> str:
        return self.user.uid


def get_context(
    user: CurrentUser,
    repos: Annotated[Repositories, Depends(get_repositories)],
    now: Annotated[datetime, Depends(get_now)],
) -> RequestContext:
    profile = get_or_create_profile(repos.users, user, now)
    zone = get_zone(profile.timezone)
    return RequestContext(user, profile, repos, now, zone, today_in(zone, now))


Context = Annotated[RequestContext, Depends(get_context)]
