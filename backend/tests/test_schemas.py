from datetime import date
from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.models.food import DateType, FoodCategory, FoodUnit
from app.schemas.food import FoodCreate, FoodUpdate
from app.schemas.user import ProfileUpdate

# 8. Invalid input handling ---------------------------------------------------------


def test_minimal_food_gets_sensible_defaults():
    food = FoodCreate(name="  Bananas  ")
    assert food.name == "Bananas"
    assert food.category is FoodCategory.OTHER
    assert food.quantity == 1
    assert food.unit is FoodUnit.PIECE
    assert food.date_type is DateType.USE_BY
    assert food.expiration_date is None


@pytest.mark.parametrize(
    "payload",
    [
        {"name": ""},
        {"name": "   "},
        {"name": "x" * 121},
        {"name": "Milk", "quantity": 0},
        {"name": "Milk", "quantity": -2},
        {"name": "Milk", "quantity": 1e9},
        {"name": "Milk", "price": -1},
        {"name": "Milk", "price": "1.2345"},
        {"name": "Milk", "category": "spaceship"},
        {"name": "Milk", "unit": "bucket"},
        {"name": "Milk", "date_type": "eat_whenever"},
        {"name": "Milk", "expiration_date": "not-a-date"},
        {"name": "Milk", "barcode": "12ab5678"},
        {"name": "Milk", "barcode": "123"},
        {"name": "Milk", "image_url": "http://insecure.example/img.png"},
        {"name": "Milk", "status": "consumed"},  # server-controlled field
        {"name": "Milk", "user_id": "someone-else"},  # unknown field
        {"name": "Milk", "purchase_date": "2026-03-10", "expiration_date": "2026-03-01"},
    ],
)
def test_invalid_food_rejected(payload):
    with pytest.raises(ValidationError):
        FoodCreate(**payload)


def test_valid_full_food():
    food = FoodCreate(
        name="Greek yogurt",
        category="dairy",
        quantity=4,
        unit="pack",
        purchase_date="2026-03-08",
        expiration_date="2026-03-14",
        date_type="use_by",
        price="3.99",
        barcode=" 3017620422003 ",
        image_url="https://images.openfoodfacts.org/x.jpg",
    )
    assert food.price == Decimal("3.99")
    assert food.barcode == "3017620422003"
    assert food.expiration_date == date(2026, 3, 14)


def test_blank_optional_strings_become_none():
    food = FoodCreate(name="Milk", barcode="", image_url="  ")
    assert food.barcode is None
    assert food.image_url is None


def test_update_only_sent_fields_and_allows_clearing_optional():
    update = FoodUpdate(expiration_date=None, price="2.5")
    assert update.changes() == {"expiration_date": None, "price": Decimal("2.5")}


@pytest.mark.parametrize("payload", [{}, {"name": None}, {"quantity": None}, {"status": "wasted"}])
def test_invalid_update_rejected(payload):
    with pytest.raises(ValidationError):
        FoodUpdate(**payload)


# Profile ------------------------------------------------------------------------------


def test_profile_currency_normalized():
    assert ProfileUpdate(currency=" mad ").currency == "MAD"


@pytest.mark.parametrize(
    "payload",
    [{}, {"currency": "XYZ"}, {"currency": None}, {"timezone": "Mars/Olympus"}, {"display_name": ""}],
)
def test_invalid_profile_rejected(payload):
    with pytest.raises(ValidationError):
        ProfileUpdate(**payload)


def test_valid_profile():
    p = ProfileUpdate(display_name="Sam", timezone="Africa/Casablanca", currency="usd")
    assert (p.timezone, p.currency) == ("Africa/Casablanca", "USD")
