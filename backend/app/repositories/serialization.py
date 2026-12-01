"""Convert domain models to and from Firestore documents.

Storage conventions:
* Calendar dates (purchase/expiration) -> "YYYY-MM-DD" strings
* Moments (created_at, consumed_at, ...) -> timezone-aware datetimes (Firestore Timestamps)
* Money -> number; read back through str() into Decimal to keep exact cents
* Enums -> their string values
* The document id is not stored inside the document
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Any

from app.models.food import Food
from app.models.notification import Notification
from app.models.user import UserProfile


def _date(value: date | None) -> str | None:
    return value.isoformat() if value else None


def food_to_dict(food: Food) -> dict[str, Any]:
    return {
        "name": food.name,
        "category": food.category.value,
        "quantity": food.quantity,
        "unit": food.unit.value,
        "purchase_date": _date(food.purchase_date),
        "expiration_date": _date(food.expiration_date),
        "date_type": food.date_type.value,
        "price": float(food.price) if food.price is not None else None,
        "barcode": food.barcode,
        "image_url": food.image_url,
        "status": food.status.value,
        "consumed_at": food.consumed_at,
        "wasted_at": food.wasted_at,
        "created_at": food.created_at,
        "updated_at": food.updated_at,
    }


def food_from_dict(food_id: str, data: dict[str, Any]) -> Food:
    values = dict(data)
    price = values.get("price")
    values["price"] = None if price is None else Decimal(str(price))
    return Food(id=food_id, **values)


def notification_to_dict(notification: Notification) -> dict[str, Any]:
    return {
        "food_id": notification.food_id,
        "kind": notification.kind.value,
        "expiration_date": _date(notification.expiration_date),
        "read": notification.read,
        "created_at": notification.created_at,
        "read_at": notification.read_at,
    }


def notification_from_dict(notification_id: str, data: dict[str, Any]) -> Notification:
    return Notification(id=notification_id, **data)


def profile_to_dict(profile: UserProfile) -> dict[str, Any]:
    return profile.model_dump(exclude={"uid"})


def profile_from_dict(uid: str, data: dict[str, Any]) -> UserProfile:
    return UserProfile(uid=uid, **data)
