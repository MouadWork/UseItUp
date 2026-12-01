from __future__ import annotations

from fastapi import APIRouter

from app.dependencies import Context
from app.schemas.notification import NotificationListOut, NotificationOut
from app.services import notification_service

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.get("", response_model=NotificationListOut, summary="List my expiration reminders")
def list_notifications(ctx: Context) -> NotificationListOut:
    foods = ctx.repos.foods.list(ctx.uid)
    by_id = {f.id: f for f in foods}
    current = notification_service.sync_notifications(
        ctx.repos.notifications, ctx.uid, foods, ctx.today, ctx.now
    )
    return NotificationListOut(
        items=[NotificationOut.build(n, by_id.get(n.food_id)) for n in current],
        unread_count=sum(not n.read for n in current),
    )


@router.patch("/{notification_id}/read", response_model=NotificationOut, summary="Mark a reminder as read")
def mark_notification_read(ctx: Context, notification_id: str) -> NotificationOut:
    notification = notification_service.mark_read(
        ctx.repos.notifications, ctx.uid, notification_id, ctx.now
    )
    return NotificationOut.build(notification, ctx.repos.foods.get(ctx.uid, notification.food_id))
