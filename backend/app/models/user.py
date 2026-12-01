"""User profile stored at users/{uid}."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.utils.currency import DEFAULT_CURRENCY
from app.utils.dates import DEFAULT_TIMEZONE


class UserProfile(BaseModel):
    model_config = ConfigDict(frozen=True)

    uid: str
    email: str | None = None
    display_name: str | None = None
    timezone: str = DEFAULT_TIMEZONE
    currency: str = DEFAULT_CURRENCY
    created_at: datetime
    updated_at: datetime
