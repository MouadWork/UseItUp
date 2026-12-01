"""Food inventory operations and lifecycle rules.

Allowed status transitions:  active -> consumed,  active -> wasted.
Consumed and wasted are final.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime

from app.errors import ConflictError, InvalidDataError, NotFoundError
from app.models.food import DisplayStatus, Food, FoodCategory, FoodStatus
from app.repositories.base import FoodRepository
from app.schemas.food import FoodCreate, FoodUpdate
from app.services.priority_service import PriorityLevel, RankedFood, assess, rank_active_foods


class InvalidStatusTransition(ConflictError):
    code = "invalid_status_transition"


class FoodNotFound(NotFoundError):
    code = "food_not_found"

    def __init__(self) -> None:
        # Same message whether the item doesn't exist or belongs to someone
        # else, so the API never reveals other users' item ids.
        super().__init__("Food item not found.")


# --- Pure lifecycle rules ------------------------------------------------------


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


# --- Listing / searching ---------------------------------------------------------


@dataclass(frozen=True)
class FoodFilters:
    q: str | None = None
    category: FoodCategory | None = None
    status: DisplayStatus | None = None
    priority: PriorityLevel | None = None


def _matches(item: RankedFood, filters: FoodFilters) -> bool:
    food, assessment = item.food, item.assessment
    if filters.q:
        needle = filters.q.strip().casefold()
        if needle not in food.name.casefold() and needle != (food.barcode or ""):
            return False
    if filters.category and food.category != filters.category:
        return False
    if filters.status and assessment.status != filters.status:
        return False
    if filters.priority and assessment.priority != filters.priority:
        return False
    return True


def _finished_at(food: Food) -> datetime:
    return food.consumed_at or food.wasted_at or food.updated_at


def sort_for_display(foods: list[Food], today: date) -> list[RankedFood]:
    """Active items by urgency, then consumed/wasted items, most recent first."""
    finished = [RankedFood(f, assess(f, today)) for f in foods if f.status != FoodStatus.ACTIVE]
    finished.sort(key=lambda r: _finished_at(r.food), reverse=True)
    return rank_active_foods(foods, today) + finished


def list_foods(repo: FoodRepository, uid: str, today: date, filters: FoodFilters) -> list[RankedFood]:
    return [r for r in sort_for_display(repo.list(uid), today) if _matches(r, filters)]


# --- CRUD and actions ----------------------------------------------------------------


def get_food(repo: FoodRepository, uid: str, food_id: str) -> Food:
    food = repo.get(uid, food_id)
    if food is None:
        raise FoodNotFound()
    return food


def create_food(repo: FoodRepository, uid: str, payload: FoodCreate, now: datetime) -> Food:
    food = Food(
        id=repo.new_id(uid),
        **payload.model_dump(),
        status=FoodStatus.ACTIVE,
        created_at=now,
        updated_at=now,
    )
    repo.save(uid, food)
    return food


def update_food(
    repo: FoodRepository, uid: str, food_id: str, payload: FoodUpdate, now: datetime
) -> Food:
    food = get_food(repo, uid, food_id)
    updated = food.model_copy(update={**payload.changes(), "updated_at": now})
    if (
        updated.purchase_date
        and updated.expiration_date
        and updated.expiration_date < updated.purchase_date
    ):
        raise InvalidDataError("Expiration date cannot be before the purchase date.")
    repo.save(uid, updated)
    return updated


def delete_food(repo: FoodRepository, uid: str, food_id: str) -> None:
    if not repo.delete(uid, food_id):
        raise FoodNotFound()


def consume_food(repo: FoodRepository, uid: str, food_id: str, now: datetime) -> Food:
    food = mark_consumed(get_food(repo, uid, food_id), now)
    repo.save(uid, food)
    return food


def waste_food(repo: FoodRepository, uid: str, food_id: str, now: datetime) -> Food:
    food = mark_wasted(get_food(repo, uid, food_id), now)
    repo.save(uid, food)
    return food
