"""In-app expiration reminder stored at users/{uid}/notifications/{id}.

The id is deterministic: ``{food_id}_{kind}_{expiration_date}``. Creating the
same reminder twice therefore targets the same document, which prevents
duplicates. The message text is built when listing, from the current food.
"""

from __future__ import annotations

from datetime import date, datetime
from enum import StrEnum

from pydantic import BaseModel, ConfigDict


class NotificationKind(StrEnum):
    TODAY = "today"  # 0 days left
    TOMORROW = "tomorrow"  # 1 day left
    SOON = "soon"  # 2-3 days left


class Notification(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: str
    food_id: str
    kind: NotificationKind
    expiration_date: date
    read: bool = False
    created_at: datetime
    read_at: datetime | None = None
