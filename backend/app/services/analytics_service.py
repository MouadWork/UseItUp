"""Inventory statistics and savings estimates. Pure functions.

Savings rules (transparent and conservative):
* An item counts as *saved* only if it was marked consumed ON OR BEFORE its
  expiration date (compared in the user's local time zone).
* Its value counts only if the user entered a purchase price. Missing prices
  are never estimated: those items are reported as "unvalued".
* Items without an expiration date, or consumed after it, are not counted.
* Simply adding an item to the inventory never counts as a saving.
* Wasted value = price of items marked wasted (when a price exists).
* All amounts are estimates in the user's profile currency (no conversion).
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from app.models.food import Food, FoodStatus
from app.services.priority_service import EAT_FIRST_LEVELS, PriorityLevel, assess
from app.utils.currency import quantize_money
from app.utils.dates import local_date

ZERO = Decimal("0")

PERIOD_DAYS: dict[str, int] = {"week": 7, "month": 30}


def consumed_in_time(food: Food, zone: ZoneInfo) -> bool:
    return (
        food.status == FoodStatus.CONSUMED
        and food.consumed_at is not None
        and food.expiration_date is not None
        and local_date(food.consumed_at, zone) <= food.expiration_date
    )


@dataclass(frozen=True)
class SavingsEstimate:
    currency: str
    saved_value: Decimal
    saved_count: int  # consumed in time (with or without a price)
    unvalued_saved_count: int  # consumed in time but no price entered
    consumed_late_count: int  # consumed after the date: not counted
    consumed_undated_count: int  # consumed, no expiration date: not counted
    wasted_value: Decimal
    wasted_count: int
    unvalued_wasted_count: int
    is_estimate: bool = True


def estimate_savings(foods: Iterable[Food], zone: ZoneInfo, currency: str) -> SavingsEstimate:
    saved_value = wasted_value = ZERO
    saved = unvalued_saved = late = undated = wasted = unvalued_wasted = 0

    for food in foods:
        if food.status == FoodStatus.CONSUMED:
            if food.expiration_date is None or food.consumed_at is None:
                undated += 1
            elif consumed_in_time(food, zone):
                saved += 1
                if food.price is None:
                    unvalued_saved += 1
                else:
                    saved_value += food.price
            else:
                late += 1
        elif food.status == FoodStatus.WASTED:
            wasted += 1
            if food.price is None:
                unvalued_wasted += 1
            else:
                wasted_value += food.price

    return SavingsEstimate(
        currency=currency,
        saved_value=quantize_money(saved_value, currency),
        saved_count=saved,
        unvalued_saved_count=unvalued_saved,
        consumed_late_count=late,
        consumed_undated_count=undated,
        wasted_value=quantize_money(wasted_value, currency),
        wasted_count=wasted,
        unvalued_wasted_count=unvalued_wasted,
    )


@dataclass(frozen=True)
class InventorySummary:
    active_count: int  # active and not past date
    expired_count: int  # active but past date: needs a decision
    approaching_count: int  # expires within 0-3 days (critical + high)
    unknown_date_count: int
    consumed_count: int
    wasted_count: int
    waste_rate: float | None  # wasted / (consumed + wasted); None if no history


def summarize_inventory(foods: Iterable[Food], today: date) -> InventorySummary:
    active = expired = approaching = unknown = consumed = wasted = 0
    for food in foods:
        if food.status == FoodStatus.CONSUMED:
            consumed += 1
            continue
        if food.status == FoodStatus.WASTED:
            wasted += 1
            continue
        priority = assess(food, today).priority
        if priority is PriorityLevel.EXPIRED:
            expired += 1
            continue
        active += 1
        if priority in EAT_FIRST_LEVELS:
            approaching += 1
        elif priority is PriorityLevel.UNKNOWN:
            unknown += 1

    finished = consumed + wasted
    return InventorySummary(
        active_count=active,
        expired_count=expired,
        approaching_count=approaching,
        unknown_date_count=unknown,
        consumed_count=consumed,
        wasted_count=wasted,
        waste_rate=round(wasted / finished, 4) if finished else None,
    )


@dataclass(frozen=True)
class DailyImpact:
    day: date
    consumed_count: int
    wasted_count: int
    saved_value: Decimal
    wasted_value: Decimal


def build_daily_timeline(
    foods: Iterable[Food], zone: ZoneInfo, today: date, days: int, currency: str
) -> list[DailyImpact]:
    """One bucket per local calendar day, for the ``days`` days ending today."""
    if days < 1:
        raise ValueError("days must be at least 1")
    start = today - timedelta(days=days - 1)
    buckets = {
        start + timedelta(days=i): {"consumed": 0, "wasted": 0, "saved": ZERO, "lost": ZERO}
        for i in range(days)
    }

    for food in foods:
        if food.status == FoodStatus.CONSUMED and food.consumed_at is not None:
            bucket = buckets.get(local_date(food.consumed_at, zone))
            if bucket is not None:
                bucket["consumed"] += 1
                if food.price is not None and consumed_in_time(food, zone):
                    bucket["saved"] += food.price
        elif food.status == FoodStatus.WASTED and food.wasted_at is not None:
            bucket = buckets.get(local_date(food.wasted_at, zone))
            if bucket is not None:
                bucket["wasted"] += 1
                if food.price is not None:
                    bucket["lost"] += food.price

    return [
        DailyImpact(
            day=day,
            consumed_count=b["consumed"],
            wasted_count=b["wasted"],
            saved_value=quantize_money(b["saved"], currency),
            wasted_value=quantize_money(b["lost"], currency),
        )
        for day, b in buckets.items()
    ]


@dataclass(frozen=True)
class PeriodTotals:
    consumed_count: int
    wasted_count: int
    saved_value: Decimal
    wasted_value: Decimal


def total_timeline(timeline: Iterable[DailyImpact]) -> PeriodTotals:
    days = list(timeline)
    return PeriodTotals(
        consumed_count=sum(d.consumed_count for d in days),
        wasted_count=sum(d.wasted_count for d in days),
        saved_value=sum((d.saved_value for d in days), ZERO),
        wasted_value=sum((d.wasted_value for d in days), ZERO),
    )
