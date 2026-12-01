"""Food lifecycle rules.

Phase 2a: pure status-transition rules.
Phase 2b adds repository-backed CRUD operations on top of these.

Allowed transitions:  active -> consumed,  active -> wasted.
Consumed and wasted are final.
"""

from __future__ import annotations

from datetime import datetime

from app.models.food import Food, FoodStatus


class InvalidStatusTransition(ValueError):
    """Raised when a consume/waste action is not allowed for the item's status."""


def _require_aware(now: datetime) -> None:
    if now.tzinfo is None:
        raise ValueError("Timestamps must be timezone-aware.")


def _ensure_active(food: Food, action: str) -> None:
    if food.status != FoodStatus.ACTIVE:
        raise InvalidStatusTransition(
            f"Cannot mark '{food.name}' as {action}: it is already {food.status.value}."
        )


def mark_consumed(food: Food, now: datetime) -> Food:
    """Mark an active item as consumed.

    Allowed even after the date has passed (the user decides about a
    best-before item), but such items never count towards savings.
    """
    _require_aware(now)
    _ensure_active(food, "consumed")
    return food.model_copy(
        update={"status": FoodStatus.CONSUMED, "consumed_at": now, "updated_at": now}
    )


def mark_wasted(food: Food, now: datetime) -> Food:
    _require_aware(now)
    _ensure_active(food, "wasted")
    return food.model_copy(update={"status": FoodStatus.WASTED, "wasted_at": now, "updated_at": now})
