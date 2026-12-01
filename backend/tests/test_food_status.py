from datetime import datetime

import pytest

from app.models.food import FoodStatus
from app.services.food_service import InvalidStatusTransition, mark_consumed, mark_wasted
from tests.conftest import NOW, make_food


def test_active_to_consumed():
    food = make_food()
    result = mark_consumed(food, NOW)
    assert result.status is FoodStatus.CONSUMED
    assert result.consumed_at == NOW
    assert result.updated_at == NOW
    assert result.wasted_at is None
    assert food.status is FoodStatus.ACTIVE  # original is not mutated


def test_active_to_wasted():
    result = mark_wasted(make_food(), NOW)
    assert result.status is FoodStatus.WASTED
    assert result.wasted_at == NOW
    assert result.consumed_at is None


def test_expired_item_can_still_be_marked_consumed():
    assert mark_consumed(make_food(days=-3), NOW).status is FoodStatus.CONSUMED


@pytest.mark.parametrize("action", [mark_consumed, mark_wasted])
@pytest.mark.parametrize(
    "final",
    [
        {"status": FoodStatus.CONSUMED, "consumed_at": NOW},
        {"status": FoodStatus.WASTED, "wasted_at": NOW},
    ],
)
def test_final_states_cannot_transition(action, final):
    with pytest.raises(InvalidStatusTransition):
        action(make_food(**final), NOW)


def test_naive_timestamp_rejected():
    with pytest.raises(ValueError):
        mark_consumed(make_food(), datetime(2026, 3, 10, 12, 0))
