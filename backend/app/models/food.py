"""Domain model for a food item as stored in Firestore.

Only three statuses are *stored*: active, consumed and wasted.
"Expired" is never stored because it depends on today's date; it is derived
at read time by the priority engine (see ``DisplayStatus``).
"""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum

from pydantic import BaseModel, ConfigDict


class FoodCategory(StrEnum):
    FRUITS = "fruits"
    VEGETABLES = "vegetables"
    DAIRY = "dairy"
    MEAT = "meat"
    FISH = "fish"
    EGGS = "eggs"
    BAKERY = "bakery"
    GRAINS = "grains"
    CANNED = "canned"
    FROZEN = "frozen"
    SNACKS = "snacks"
    BEVERAGES = "beverages"
    CONDIMENTS = "condiments"
    PREPARED = "prepared"
    OTHER = "other"


class FoodUnit(StrEnum):
    PIECE = "piece"
    GRAM = "g"
    KILOGRAM = "kg"
    MILLILITER = "ml"
    LITER = "l"
    PACK = "pack"


class DateType(StrEnum):
    USE_BY = "use_by"  # safety date: do not eat after it
    BEST_BEFORE = "best_before"  # quality date


class FoodStatus(StrEnum):
    """Status persisted in Firestore."""

    ACTIVE = "active"
    CONSUMED = "consumed"
    WASTED = "wasted"


class DisplayStatus(StrEnum):
    """Status shown to users: stored status plus the derived ``expired``."""

    ACTIVE = "active"
    EXPIRED = "expired"
    CONSUMED = "consumed"
    WASTED = "wasted"


class Food(BaseModel):
    """A food item belonging to one user (users/{uid}/foods/{id})."""

    model_config = ConfigDict(frozen=True)

    id: str
    name: str
    category: FoodCategory = FoodCategory.OTHER
    quantity: float = 1
    unit: FoodUnit = FoodUnit.PIECE
    purchase_date: date | None = None
    expiration_date: date | None = None
    date_type: DateType = DateType.USE_BY
    # Total price paid for this item, in the user's profile currency.
    price: Decimal | None = None
    barcode: str | None = None
    image_url: str | None = None
    status: FoodStatus = FoodStatus.ACTIVE
    consumed_at: datetime | None = None
    wasted_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
