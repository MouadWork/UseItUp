"""Eat First priority engine.

Pure functions (no I/O, no Firebase) so every rule is easy to test.

Priority rules (days = expiration_date - today, in the user's time zone):

    no expiration date -> unknown   (never invent a priority)
    days < 0           -> expired
    days 0..1          -> critical
    days 2..3          -> high
    days 4..7          -> normal
    days > 7           -> low

Safety principles:
* Expired food is never placed in "Eat First" and is never recommended.
* Use-by (safety) and best-before (quality) dates get different wording.
* Wording never claims an item is "safe" just because its date has not passed.
* Dates are never extended automatically.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date
from enum import StrEnum

from app.models.food import DateType, DisplayStatus, Food, FoodStatus


class PriorityLevel(StrEnum):
    EXPIRED = "expired"
    CRITICAL = "critical"
    HIGH = "high"
    NORMAL = "normal"
    LOW = "low"
    UNKNOWN = "unknown"


# Lower rank = more urgent.
PRIORITY_RANK: dict[PriorityLevel, int] = {
    PriorityLevel.EXPIRED: 0,
    PriorityLevel.CRITICAL: 1,
    PriorityLevel.HIGH: 2,
    PriorityLevel.NORMAL: 3,
    PriorityLevel.LOW: 4,
    PriorityLevel.UNKNOWN: 5,
}

# Levels that appear in the "Eat First" list. EXPIRED is deliberately excluded.
EAT_FIRST_LEVELS = frozenset({PriorityLevel.CRITICAL, PriorityLevel.HIGH})

CAUTION_USE_BY_EXPIRED = (
    "The use-by date has passed. Do not eat this item. Discard it safely."
)
CAUTION_BEST_BEFORE_EXPIRED = (
    "The best-before date has passed. UseItUp does not recommend eating it. "
    "Quality may have declined; if in any doubt, throw it out."
)
CAUTION_USE_BY_SOON = (
    "Use-by dates are about safety: eat it by the end of the date shown, "
    "follow the storage instructions, and never eat it after that date."
)

_DATE_LABEL = {DateType.USE_BY: "use-by", DateType.BEST_BEFORE: "best-before"}
_UNKNOWN_SORT_DAYS = 10**6


@dataclass(frozen=True)
class PriorityAssessment:
    status: DisplayStatus
    days_remaining: int | None
    priority: PriorityLevel | None  # None for consumed / wasted items
    reason: str
    caution: str | None = None


@dataclass(frozen=True)
class RankedFood:
    food: Food
    assessment: PriorityAssessment


def days_remaining(expiration_date: date | None, today: date) -> int | None:
    """Whole days until the expiration date (0 = today, negative = past)."""
    if expiration_date is None:
        return None
    return (expiration_date - today).days


def classify(days: int | None) -> PriorityLevel:
    if days is None:
        return PriorityLevel.UNKNOWN
    if days < 0:
        return PriorityLevel.EXPIRED
    if days <= 1:
        return PriorityLevel.CRITICAL
    if days <= 3:
        return PriorityLevel.HIGH
    if days <= 7:
        return PriorityLevel.NORMAL
    return PriorityLevel.LOW


def _days(n: int) -> str:
    return "1 day" if n == 1 else f"{n} days"


def _reason(level: PriorityLevel, days: int | None, food: Food) -> str:
    if level is PriorityLevel.UNKNOWN or days is None:
        return (
            "No expiration date recorded, so it can't be ranked. "
            "Check the packaging and add the date."
        )
    label = _DATE_LABEL[food.date_type]
    if level is PriorityLevel.EXPIRED:
        return f"The {label} date passed {_days(-days)} ago ({food.expiration_date.isoformat()})."
    if level is PriorityLevel.CRITICAL:
        return f"The {label} date is today." if days == 0 else f"The {label} date is tomorrow."
    if level is PriorityLevel.HIGH:
        return f"The {label} date is in {days} days. Plan to eat it soon."
    if level is PriorityLevel.NORMAL:
        return f"The {label} date is in {days} days. Plan to use it this week."
    return f"The {label} date is in {days} days. No rush."


def _caution(level: PriorityLevel, food: Food) -> str | None:
    if level is PriorityLevel.EXPIRED:
        if food.date_type == DateType.USE_BY:
            return CAUTION_USE_BY_EXPIRED
        return CAUTION_BEST_BEFORE_EXPIRED
    if level in EAT_FIRST_LEVELS and food.date_type == DateType.USE_BY:
        return CAUTION_USE_BY_SOON
    return None


def assess(food: Food, today: date) -> PriorityAssessment:
    """Compute status, days remaining, priority, reason and caution for one item."""
    days = days_remaining(food.expiration_date, today)

    if food.status == FoodStatus.CONSUMED:
        return PriorityAssessment(DisplayStatus.CONSUMED, days, None, "Marked as consumed.")
    if food.status == FoodStatus.WASTED:
        return PriorityAssessment(DisplayStatus.WASTED, days, None, "Marked as wasted.")

    level = classify(days)
    status = DisplayStatus.EXPIRED if level is PriorityLevel.EXPIRED else DisplayStatus.ACTIVE
    return PriorityAssessment(status, days, level, _reason(level, days, food), _caution(level, food))


def _sort_key(item: RankedFood) -> tuple:
    a = item.assessment
    assert a.priority is not None
    return (
        PRIORITY_RANK[a.priority],
        a.days_remaining if a.days_remaining is not None else _UNKNOWN_SORT_DAYS,
        0 if item.food.date_type == DateType.USE_BY else 1,  # safety dates first on ties
        item.food.name.casefold(),
        item.food.id,
    )


def rank_active_foods(foods: Iterable[Food], today: date) -> list[RankedFood]:
    """All active items, most urgent first (expired, critical, ..., unknown)."""
    ranked = [RankedFood(f, assess(f, today)) for f in foods if f.status == FoodStatus.ACTIVE]
    return sorted(ranked, key=_sort_key)


def eat_first(foods: Iterable[Food], today: date, limit: int | None = None) -> list[RankedFood]:
    """Items to eat soon (critical/high). Expired items are never included."""
    items = [r for r in rank_active_foods(foods, today) if r.assessment.priority in EAT_FIRST_LEVELS]
    return items if limit is None else items[:limit]


def needs_decision(foods: Iterable[Food], today: date) -> list[RankedFood]:
    """Active items past their date: the user should discard them and mark as wasted."""
    return [
        r for r in rank_active_foods(foods, today) if r.assessment.priority is PriorityLevel.EXPIRED
    ]
