from __future__ import annotations

from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from itertools import count
from typing import Any

import pytest

from app.models.food import Food

TODAY = date(2026, 3, 10)
NOW = datetime(2026, 3, 10, 12, 0, tzinfo=UTC)

_ids = count(1)


def make_food(
    *,
    days: int | None = 5,
    price: str | None = None,
    **overrides: Any,
) -> Food:
    """Build a Food; ``days`` sets the expiration date relative to TODAY."""
    data: dict[str, Any] = {
        "id": f"food-{next(_ids)}",
        "name": "Milk",
        "expiration_date": None if days is None else TODAY + timedelta(days=days),
        "price": None if price is None else Decimal(price),
        "created_at": NOW - timedelta(days=2),
        "updated_at": NOW - timedelta(days=2),
    }
    data.update(overrides)
    return Food(**data)


@pytest.fixture
def food_factory() -> Callable[..., Food]:
    return make_food
