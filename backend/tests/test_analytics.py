from datetime import UTC, datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest

from app.models.food import FoodStatus
from app.services.analytics_service import (
    build_daily_timeline,
    consumed_in_time,
    estimate_savings,
    summarize_inventory,
)
from tests.conftest import NOW, TODAY, make_food

UTC_ZONE = ZoneInfo("UTC")


def consumed(days: int | None, price: str | None = None, at: datetime = NOW, **kw):
    return make_food(days=days, price=price, status=FoodStatus.CONSUMED, consumed_at=at, **kw)


def wasted(price: str | None = None, at: datetime = NOW, **kw):
    return make_food(price=price, status=FoodStatus.WASTED, wasted_at=at, **kw)


# 7. Savings ---------------------------------------------------------------------

def test_consumed_before_expiry_with_price_is_saved():
    result = estimate_savings([consumed(days=2, price="3.50")], UTC_ZONE, "USD")
    assert result.saved_value == Decimal("3.50")
    assert result.saved_count == 1
    assert result.is_estimate is True
    assert result.currency == "USD"


def test_consumed_on_expiration_day_counts():
    assert estimate_savings([consumed(days=0, price="2")], UTC_ZONE, "USD").saved_value == Decimal("2.00")


def test_consumed_after_expiry_is_not_saved():
    result = estimate_savings([consumed(days=-1, price="5")], UTC_ZONE, "USD")
    assert result.saved_value == Decimal("0.00")
    assert result.saved_count == 0
    assert result.consumed_late_count == 1


def test_missing_price_is_never_invented():
    result = estimate_savings([consumed(days=3)], UTC_ZONE, "USD")
    assert result.saved_value == Decimal("0.00")
    assert result.saved_count == 1
    assert result.unvalued_saved_count == 1


def test_consumed_without_expiration_date_is_not_counted():
    result = estimate_savings([consumed(days=None, price="4")], UTC_ZONE, "USD")
    assert result.saved_value == Decimal("0.00")
    assert result.saved_count == 0
    assert result.consumed_undated_count == 1


def test_active_items_are_never_counted_as_savings():
    result = estimate_savings([make_food(days=5, price="10")], UTC_ZONE, "USD")
    assert result.saved_value == Decimal("0.00")
    assert result.saved_count == 0


def test_wasted_value_and_unvalued_waste():
    result = estimate_savings([wasted(price="1.25"), wasted()], UTC_ZONE, "EUR")
    assert result.wasted_value == Decimal("1.25")
    assert result.wasted_count == 2
    assert result.unvalued_wasted_count == 1


def test_decimal_precision_no_float_errors():
    foods = [consumed(days=1, price="0.1"), consumed(days=1, price="0.2")]
    assert estimate_savings(foods, UTC_ZONE, "USD").saved_value == Decimal("0.30")


def test_zero_decimal_currency_is_rounded():
    foods = [consumed(days=1, price="150.6")]
    assert estimate_savings(foods, UTC_ZONE, "JPY").saved_value == Decimal("151")


def test_savings_use_users_local_date():
    # Expires 2026-03-10. Eaten at 02:00 UTC on 03-11 = 22:00 on 03-10 in New York.
    food = consumed(days=0, price="6", at=datetime(2026, 3, 11, 2, 0, tzinfo=UTC))
    assert consumed_in_time(food, ZoneInfo("America/New_York")) is True
    assert consumed_in_time(food, UTC_ZONE) is False


def test_unsupported_currency_raises():
    with pytest.raises(ValueError):
        estimate_savings([], UTC_ZONE, "XYZ")


# Inventory summary ----------------------------------------------------------------

def test_inventory_summary_counts():
    foods = [
        make_food(days=-1),  # expired
        make_food(days=0),  # approaching
        make_food(days=3),  # approaching
        make_food(days=10),  # active
        make_food(days=None),  # unknown
        consumed(days=1),
        consumed(days=1),
        consumed(days=1),
        wasted(),
    ]
    s = summarize_inventory(foods, TODAY)
    assert s.active_count == 4
    assert s.expired_count == 1
    assert s.approaching_count == 2
    assert s.unknown_date_count == 1
    assert s.consumed_count == 3
    assert s.wasted_count == 1
    assert s.waste_rate == 0.25


def test_waste_rate_none_without_history():
    assert summarize_inventory([make_food()], TODAY).waste_rate is None


# Timeline -------------------------------------------------------------------------

def test_daily_timeline_buckets():
    yesterday = NOW - timedelta(days=1)
    foods = [
        consumed(days=1, price="2", at=NOW),
        consumed(days=-5, price="9", at=NOW),  # late: counted as consumed, not saved
        wasted(price="4", at=yesterday),
        consumed(days=1, price="1", at=NOW - timedelta(days=30)),  # outside the window
    ]
    timeline = build_daily_timeline(foods, UTC_ZONE, TODAY, 7, "USD")
    assert len(timeline) == 7
    assert timeline[0].day == TODAY - timedelta(days=6)
    assert timeline[-1].day == TODAY
    assert timeline[-1].consumed_count == 2
    assert timeline[-1].saved_value == Decimal("2.00")
    assert timeline[-2].wasted_count == 1
    assert timeline[-2].wasted_value == Decimal("4.00")
    assert sum(d.consumed_count for d in timeline) == 2


def test_timeline_rejects_invalid_days():
    with pytest.raises(ValueError):
        build_daily_timeline([], UTC_ZONE, TODAY, 0, "USD")
