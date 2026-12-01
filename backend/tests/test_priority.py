from datetime import date

import pytest

from app.models.food import DateType, DisplayStatus, FoodStatus
from app.services.priority_service import (
    CAUTION_BEST_BEFORE_EXPIRED,
    CAUTION_USE_BY_EXPIRED,
    CAUTION_USE_BY_SOON,
    PriorityLevel,
    assess,
    classify,
    days_remaining,
    eat_first,
    needs_decision,
    rank_active_foods,
)
from tests.conftest import NOW, TODAY, make_food


# 1. Days remaining -----------------------------------------------------------

@pytest.mark.parametrize(
    ("expiration", "expected"),
    [
        (date(2026, 3, 10), 0),
        (date(2026, 3, 11), 1),
        (date(2026, 3, 17), 7),
        (date(2026, 3, 9), -1),
        (date(2026, 4, 1), 22),  # crosses a month boundary
        (date(2025, 3, 10), -365),
    ],
)
def test_days_remaining(expiration, expected):
    assert days_remaining(expiration, TODAY) == expected


def test_days_remaining_handles_leap_day():
    assert days_remaining(date(2028, 3, 1), date(2028, 2, 28)) == 2


def test_days_remaining_none_when_no_date():
    assert days_remaining(None, TODAY) is None


# 2. Expired detection ----------------------------------------------------------

def test_past_date_is_expired():
    result = assess(make_food(days=-1), TODAY)
    assert result.priority is PriorityLevel.EXPIRED
    assert result.status is DisplayStatus.EXPIRED


def test_expiring_today_is_not_expired():
    result = assess(make_food(days=0), TODAY)
    assert result.priority is PriorityLevel.CRITICAL
    assert result.status is DisplayStatus.ACTIVE


# 3. Priority level assignment ---------------------------------------------------

@pytest.mark.parametrize(
    ("days", "level"),
    [
        (-30, PriorityLevel.EXPIRED),
        (-1, PriorityLevel.EXPIRED),
        (0, PriorityLevel.CRITICAL),
        (1, PriorityLevel.CRITICAL),
        (2, PriorityLevel.HIGH),
        (3, PriorityLevel.HIGH),
        (4, PriorityLevel.NORMAL),
        (7, PriorityLevel.NORMAL),
        (8, PriorityLevel.LOW),
        (365, PriorityLevel.LOW),
        (None, PriorityLevel.UNKNOWN),
    ],
)
def test_classify_boundaries(days, level):
    assert classify(days) is level


def test_reasons_are_specific():
    assert assess(make_food(days=0), TODAY).reason == "The use-by date is today."
    assert assess(make_food(days=1), TODAY).reason == "The use-by date is tomorrow."
    bb = make_food(days=-3, date_type=DateType.BEST_BEFORE)
    assert assess(bb, TODAY).reason == "The best-before date passed 3 days ago (2026-03-07)."
    assert "1 day ago" in assess(make_food(days=-1), TODAY).reason


# Safety wording ------------------------------------------------------------------

def test_use_by_and_best_before_expired_have_different_cautions():
    use_by = assess(make_food(days=-1, date_type=DateType.USE_BY), TODAY)
    best_before = assess(make_food(days=-1, date_type=DateType.BEST_BEFORE), TODAY)
    assert use_by.caution == CAUTION_USE_BY_EXPIRED
    assert best_before.caution == CAUTION_BEST_BEFORE_EXPIRED


def test_use_by_soon_has_safety_caution_best_before_does_not():
    assert assess(make_food(days=1, date_type=DateType.USE_BY), TODAY).caution == CAUTION_USE_BY_SOON
    assert assess(make_food(days=1, date_type=DateType.BEST_BEFORE), TODAY).caution is None


@pytest.mark.parametrize("days", [-5, -1, 0, 1, 2, 3, 5, 10, None])
@pytest.mark.parametrize("date_type", list(DateType))
def test_wording_never_claims_food_is_safe(days, date_type):
    result = assess(make_food(days=days, date_type=date_type), TODAY)
    text = f"{result.reason} {result.caution or ''}".lower()
    assert "safe to eat" not in text
    assert "is safe" not in text


def test_expiration_date_is_never_modified():
    food = make_food(days=-2)
    assess(food, TODAY)
    rank_active_foods([food], TODAY)
    assert food.expiration_date == date(2026, 3, 8)


# 4. Sorting ------------------------------------------------------------------------

def test_rank_orders_by_urgency():
    foods = [
        make_food(name="Rice", days=None),
        make_food(name="Pasta", days=30),
        make_food(name="Yogurt", days=2),
        make_food(name="Old cheese", days=-1),
        make_food(name="Chicken", days=0),
        make_food(name="Carrots", days=5),
    ]
    names = [r.food.name for r in rank_active_foods(foods, TODAY)]
    assert names == ["Old cheese", "Chicken", "Yogurt", "Carrots", "Pasta", "Rice"]


def test_rank_ties_use_by_before_best_before_then_name():
    foods = [
        make_food(name="B bread", days=1, date_type=DateType.BEST_BEFORE),
        make_food(name="Z fish", days=1, date_type=DateType.USE_BY),
        make_food(name="A ham", days=1, date_type=DateType.USE_BY),
    ]
    names = [r.food.name for r in rank_active_foods(foods, TODAY)]
    assert names == ["A ham", "Z fish", "B bread"]


def test_most_overdue_first_within_expired():
    foods = [make_food(name="a", days=-1), make_food(name="b", days=-10)]
    assert [r.food.name for r in rank_active_foods(foods, TODAY)] == ["b", "a"]


def test_rank_excludes_consumed_and_wasted():
    foods = [
        make_food(name="eaten", days=0, status=FoodStatus.CONSUMED, consumed_at=NOW),
        make_food(name="binned", days=0, status=FoodStatus.WASTED, wasted_at=NOW),
        make_food(name="active", days=0),
    ]
    assert [r.food.name for r in rank_active_foods(foods, TODAY)] == ["active"]


def test_eat_first_contains_only_critical_and_high_never_expired():
    foods = [
        make_food(name="expired", days=-1),
        make_food(name="today", days=0),
        make_food(name="three", days=3),
        make_food(name="four", days=4),
        make_food(name="unknown", days=None),
    ]
    assert [r.food.name for r in eat_first(foods, TODAY)] == ["today", "three"]
    assert [r.food.name for r in needs_decision(foods, TODAY)] == ["expired"]


def test_eat_first_limit():
    foods = [make_food(days=d) for d in (0, 1, 2, 3)]
    assert len(eat_first(foods, TODAY, limit=2)) == 2


# 5. Missing expiration dates ---------------------------------------------------------

def test_missing_date_is_unknown_not_fabricated():
    result = assess(make_food(days=None), TODAY)
    assert result.priority is PriorityLevel.UNKNOWN
    assert result.days_remaining is None
    assert result.status is DisplayStatus.ACTIVE
    assert "No expiration date" in result.reason


def test_consumed_item_has_no_priority():
    result = assess(make_food(days=0, status=FoodStatus.CONSUMED, consumed_at=NOW), TODAY)
    assert result.priority is None
    assert result.status is DisplayStatus.CONSUMED
