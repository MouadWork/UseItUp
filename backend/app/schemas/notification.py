from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel

from app.models.food import Food
from app.models.notification import Notification, NotificationKind
from app.services.notification_service import message_for


class NotificationOut(BaseModel):
    id: str
    food_id: str
    kind: NotificationKind
    message: str
    expiration_date: date
    read: bool
    created_at: datetime
    read_at: datetime | None

    @classmethod
    def build(cls, notification: Notification, food: Food | None) -> NotificationOut:
        return cls(
            **notification.model_dump(),
            message=message_for(notification, food),
        )


class NotificationListOut(BaseModel):
    items: list[NotificationOut]
    unread_count: int
