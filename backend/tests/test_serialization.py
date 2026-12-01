"""Firestore document format (shared by the in-memory and Firestore repositories)."""

from decimal import Decimal

from app.models.food import DateType, FoodCategory, FoodStatus
from app.repositories.serialization import food_from_dict, food_to_dict
from tests.conftest import NOW, make_food


def test_food_round_trip():
    food = make_food(
        days=3, price="3.99", category=FoodCategory.DAIRY, date_type=DateType.BEST_BEFORE,
        status=FoodStatus.CONSUMED, consumed_at=NOW, barcode="12345678",
    )
    doc = food_to_dict(food)
    assert "id" not in doc
    assert doc["expiration_date"] == "2026-03-13"
    assert doc["price"] == 3.99
    assert doc["category"] == "dairy"
    assert doc["consumed_at"] == NOW  # stored as a timestamp

    restored = food_from_dict(food.id, doc)
    assert restored == food
    assert restored.price == Decimal("3.99")


def test_missing_optional_values():
    food = make_food(days=None)
    doc = food_to_dict(food)
    assert doc["expiration_date"] is None and doc["price"] is None
    assert food_from_dict(food.id, doc) == food
