"""Request validation for food items.

``extra="forbid"`` rejects unknown fields, so clients can never set
server-controlled fields such as ``status``, ``consumed_at`` or an owner id.
Status changes go through the dedicated consume / waste endpoints.
"""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models.food import DateType, DisplayStatus, FoodCategory, FoodUnit
from app.services.priority_service import PriorityLevel, RankedFood

NAME_MAX_LENGTH = 120
MAX_QUANTITY = 100_000
MAX_PRICE = Decimal("1000000")
BARCODE_PATTERN = r"^\d{6,14}$"  # UPC-E .. GTIN-14
IMAGE_URL_MAX_LENGTH = 500

# Fields that may be omitted in an update but never explicitly cleared.
NON_NULLABLE_UPDATE_FIELDS = ("name", "category", "quantity", "unit", "date_type")


def _blank_to_none(value: Any) -> Any:
    if isinstance(value, str) and not value.strip():
        return None
    return value


def _check_image_url(value: str | None) -> str | None:
    if value is not None and not value.startswith("https://"):
        raise ValueError("Image URL must start with https://")
    return value


def _check_dates(purchase: date | None, expiration: date | None) -> None:
    if purchase and expiration and expiration < purchase:
        raise ValueError("Expiration date cannot be before the purchase date.")


class _FoodInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    @field_validator("barcode", "image_url", mode="before", check_fields=False)
    @classmethod
    def _empty_strings_are_none(cls, value: Any) -> Any:
        return _blank_to_none(value)

    @field_validator("image_url", check_fields=False)
    @classmethod
    def _image_url_https(cls, value: str | None) -> str | None:
        return _check_image_url(value)


class FoodCreate(_FoodInput):
    name: str = Field(min_length=1, max_length=NAME_MAX_LENGTH)
    category: FoodCategory = FoodCategory.OTHER
    quantity: float = Field(default=1, gt=0, le=MAX_QUANTITY)
    unit: FoodUnit = FoodUnit.PIECE
    purchase_date: date | None = None
    expiration_date: date | None = None
    date_type: DateType = DateType.USE_BY
    price: Decimal | None = Field(default=None, ge=0, le=MAX_PRICE, decimal_places=3)
    barcode: str | None = Field(default=None, pattern=BARCODE_PATTERN)
    image_url: str | None = Field(default=None, max_length=IMAGE_URL_MAX_LENGTH)

    @model_validator(mode="after")
    def _dates_consistent(self) -> FoodCreate:
        _check_dates(self.purchase_date, self.expiration_date)
        return self


class FoodUpdate(_FoodInput):
    """Partial update. Only fields present in the request are changed.

    The full purchase/expiration consistency check against the stored item
    happens in the service layer, which knows the existing values.
    """

    name: str | None = Field(default=None, min_length=1, max_length=NAME_MAX_LENGTH)
    category: FoodCategory | None = None
    quantity: float | None = Field(default=None, gt=0, le=MAX_QUANTITY)
    unit: FoodUnit | None = None
    purchase_date: date | None = None
    expiration_date: date | None = None
    date_type: DateType | None = None
    price: Decimal | None = Field(default=None, ge=0, le=MAX_PRICE, decimal_places=3)
    barcode: str | None = Field(default=None, pattern=BARCODE_PATTERN)
    image_url: str | None = Field(default=None, max_length=IMAGE_URL_MAX_LENGTH)

    @model_validator(mode="after")
    def _validate_update(self) -> FoodUpdate:
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")
        for field in NON_NULLABLE_UPDATE_FIELDS:
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"'{field}' cannot be empty.")
        _check_dates(self.purchase_date, self.expiration_date)
        return self

    def changes(self) -> dict[str, Any]:
        """Only the fields the client actually sent (explicit nulls included)."""
        return self.model_dump(include=self.model_fields_set)


# --- Responses -------------------------------------------------------------------


class FoodOut(BaseModel):
    """A food item plus its priority assessment, as returned by the API.

    ``status`` here is the display status: active, expired, consumed or wasted.
    Money is calculated with Decimal in Python and sent as a JSON number.
    """

    id: str
    name: str
    category: FoodCategory
    quantity: float
    unit: FoodUnit
    purchase_date: date | None
    expiration_date: date | None
    date_type: DateType
    price: float | None
    barcode: str | None
    image_url: str | None
    status: DisplayStatus
    days_remaining: int | None
    priority: PriorityLevel | None
    reason: str
    caution: str | None
    consumed_at: datetime | None
    wasted_at: datetime | None
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_ranked(cls, item: RankedFood) -> FoodOut:
        food, a = item.food, item.assessment
        return cls(
            **food.model_dump(exclude={"price", "status"}),
            price=float(food.price) if food.price is not None else None,
            status=a.status,
            days_remaining=a.days_remaining,
            priority=a.priority,
            reason=a.reason,
            caution=a.caution,
        )


class FoodListOut(BaseModel):
    items: list[FoodOut]
    total: int
