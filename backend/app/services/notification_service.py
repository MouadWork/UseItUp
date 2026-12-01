"""In-app expiration reminders.

There is no background scheduler in the MVP. Reminders are synchronised
whenever the user opens the dashboard or the notification list:

* An active item with 0 / 1 / 2-3 days left gets a "today" / "tomorrow" /
  "soon" reminder.
* The reminder id is ``{food_id}_{kind}_{expiration_date}``, so the same
  reminder is never created twice.
* Reminders whose item was deleted, consumed, wasted, or whose expiration
  date was edited are removed (a new date can produce new reminders).
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import date, datetime

from app.errors import NotFoundError
from app.models.food import DateType, Food, FoodStatus
from app.models.notification import Notification, NotificationKind
from app.repositories.base import NotificationRepository
from app.services.priority_service import days_remaining

_KIND_ORDER = {NotificationKind.TODAY: 0, NotificationKind.TOMORROW: 1, NotificationKind.SOON: 2}


class NotificationNotFound(NotFoundError):
    code = "notification_not_found"

    def __init__(self) -> None:
        super().__init__("Notification not found.")


def reminder_kind(days: int | None) -> NotificationKind | None:
    if days is None or days < 0:
        return None
    if days == 0:
        return NotificationKind.TODAY
    if days == 1:
        return NotificationKind.TOMORROW
    if days <= 3:
        return NotificationKind.SOON
    return None


def notification_id(food_id: str, kind: NotificationKind, expiration_date: date) -> str:
    return f"{food_id}_{kind.value}_{expiration_date.isoformat()}"


@dataclass
class NotificationPlan:
    to_create: list[Notification] = field(default_factory=list)
    to_delete: list[str] = field(default_factory=list)


def plan_notifications(
    foods: Iterable[Food], existing: Iterable[Notification], today: date, now: datetime
) -> NotificationPlan:
    """Pure function: decide which reminders to create and which are obsolete."""
    active = {f.id: f for f in foods if f.status == FoodStatus.ACTIVE}
    existing = list(existing)
    existing_ids = {n.id for n in existing}
    plan = NotificationPlan()

    for n in existing:
        food = active.get(n.food_id)
        if food is None or food.expiration_date != n.expiration_date:
            plan.to_delete.append(n.id)

    for food in active.values():
        kind = reminder_kind(days_remaining(food.expiration_date, today))
        if kind is None or food.expiration_date is None:
            continue
        nid = notification_id(food.id, kind, food.expiration_date)
        if nid not in existing_ids:
            plan.to_create.append(
                Notification(
                    id=nid,
                    food_id=food.id,
                    kind=kind,
                    expiration_date=food.expiration_date,
                    created_at=now,
                )
            )
    return plan


def sort_notifications(items: Iterable[Notification]) -> list[Notification]:
    """Unread first, then newest first, then most urgent kind."""
    return sorted(
        items,
        key=lambda n: (n.read, -n.created_at.timestamp(), _KIND_ORDER[n.kind], n.id),
    )


def sync_notifications(
    repo: NotificationRepository, uid: str, foods: list[Food], today: date, now: datetime
) -> list[Notification]:
    existing = repo.list(uid)
    plan = plan_notifications(foods, existing, today, now)
    for nid in plan.to_delete:
        repo.delete(uid, nid)
    for notification in plan.to_create:
        repo.add_if_absent(uid, notification)
    deleted = set(plan.to_delete)
    current = [n for n in existing if n.id not in deleted] + plan.to_create
    return sort_notifications(current)


def mark_read(repo: NotificationRepository, uid: str, notification_id_: str, now: datetime) -> Notification:
    notification = repo.get(uid, notification_id_)
    if notification is None:
        raise NotificationNotFound()
    if notification.read:
        return notification
    updated = notification.model_copy(update={"read": True, "read_at": now})
    repo.save(uid, updated)
    return updated


def message_for(notification: Notification, food: Food | None) -> str:
    name = food.name if food else "An item"
    label = "use-by" if food is None or food.date_type == DateType.USE_BY else "best-before"
    if notification.kind is NotificationKind.TODAY:
        return f"{name} reaches its {label} date today."
    if notification.kind is NotificationKind.TOMORROW:
        return f"{name} reaches its {label} date tomorrow."
    return (
        f"{name} reaches its {label} date within 3 days "
        f"({notification.expiration_date.isoformat()})."
    )
