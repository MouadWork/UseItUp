"""User profile operations. A profile is created automatically on first use."""

from __future__ import annotations

from datetime import datetime

from app.models.user import UserProfile
from app.repositories.base import UserRepository
from app.schemas.user import ProfileUpdate
from app.security import AuthenticatedUser
from app.utils.currency import DEFAULT_CURRENCY
from app.utils.dates import DEFAULT_TIMEZONE


def get_or_create_profile(repo: UserRepository, user: AuthenticatedUser, now: datetime) -> UserProfile:
    profile = repo.get(user.uid)
    if profile is not None:
        return profile
    profile = UserProfile(
        uid=user.uid,
        email=user.email,
        display_name=user.name,
        timezone=DEFAULT_TIMEZONE,
        currency=DEFAULT_CURRENCY,
        created_at=now,
        updated_at=now,
    )
    repo.save(profile)
    return profile


def update_profile(
    repo: UserRepository, profile: UserProfile, payload: ProfileUpdate, now: datetime
) -> UserProfile:
    """Changing currency only relabels amounts: existing prices are NOT converted."""
    changes = payload.model_dump(include=payload.model_fields_set)
    updated = profile.model_copy(update={**changes, "updated_at": now})
    repo.save(updated)
    return updated
