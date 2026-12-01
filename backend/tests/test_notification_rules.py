"""Pure reminder rules (no API)."""

import pytest

from app.models.food import FoodStatus
from app.models.notification import Notification, NotificationKind
from app.services.notification_service import (
    notification_id,
    plan_notifications,
    reminder_kind,
    sort_notifications,
)
from tests.conftest import NOW, TODAY, make_food


@pytest.mark.parametrize(
    ("days", "kind"),
    [
        (None, None),
        (-1, None),
        (0, NotificationKind.TODAY),
        (1, NotificationKind.TOMORROW),
        (2, NotificationKind.SOON),
        (3, NotificationKind.SOON),
        (4, None),
    ],
)
def test_reminder_kind(days, kind):
    assert reminder_kind(days) is kind


def test_plan_creates_once_and_skips_existing():
    food = make_food(id="f1", days=1)
    plan = plan_notifications([food], [], TODAY, NOW)
    assert [n.id for n in plan.to_create] == [f"f1_tomorrow_{food.expiration_date}"]

    again = plan_notifications([food], plan.to_create, TODAY, NOW)
    assert again.to_create == [] and again.to_delete == []


def test_plan_deletes_obsolete():
    food = make_food(id="f1", days=1)
    stale_date = Notification(
        id=notification_id("f1", NotificationKind.TODAY, TODAY), food_id="f1",
        kind=NotificationKind.TODAY, expiration_date=TODAY, created_at=NOW,
    )
    orphan = Notification(
        id="gone_today_x", food_id="gone", kind=NotificationKind.TODAY,
        expiration_date=TODAY, created_at=NOW,
    )
    plan = plan_notifications([food], [stale_date, orphan], TODAY, NOW)
    assert sorted(plan.to_delete) == sorted([stale_date.id, orphan.id])


def test_plan_ignores_finished_items():
    food = make_food(days=0, status=FoodStatus.CONSUMED, consumed_at=NOW)
    assert plan_notifications([food], [], TODAY, NOW).to_create == []


def test_sort_unread_first():
    read = Notification(id="a", food_id="f", kind=NotificationKind.TODAY,
                        expiration_date=TODAY, created_at=NOW, read=True)
    unread = Notification(id="b", food_id="f", kind=NotificationKind.SOON,
                          expiration_date=TODAY, created_at=NOW)
    assert [n.id for n in sort_notifications([read, unread])] == ["b", "a"]
