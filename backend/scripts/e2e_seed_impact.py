"""Seed past consumed/wasted items for an E2E test user (run from backend/).

Usage: python seed_impact.py <uid> <today YYYY-MM-DD>
Only touches users/<uid>/foods for the given temporary test account.
"""
import os
import sys
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal

sys.path.insert(0, os.getcwd())
from app.firebase import get_firestore_client  # noqa: E402
from app.models.food import Food, FoodStatus  # noqa: E402
from app.repositories.firestore import build_firestore_repositories  # noqa: E402

uid, today = sys.argv[1], date.fromisoformat(sys.argv[2])
repos = build_firestore_repositories(get_firestore_client())


def at(days_ago: int) -> datetime:
    # 12:00 UTC is the same calendar day in Africa/Casablanca
    return datetime.combine(today - timedelta(days=days_ago), time(12, 0), tzinfo=UTC)


def d(offset: int) -> date:
    return today + timedelta(days=offset)


ITEMS = [
    # name,      status,   when, exp,    price
    ("Yogurt",  "consumed", 1, d(1),   "2.49"),   # in time, priced    -> week
    ("Bread",   "wasted",   1, d(1),   "1.20"),   # wasted, priced     -> week
    ("Herbs",   "consumed", 3, d(-3),  None),     # on the date, no price (unvalued) -> week
    ("Milk",    "consumed", 5, d(-6),  "1.10"),   # eaten late: not counted -> week
    ("Rice",    "consumed", 2, None,   "3.00"),   # no date: not counted -> week
    ("Chicken", "consumed", 12, d(-10), "7.80"),  # in time, priced -> month only
    ("Lettuce", "wasted",   20, d(-19), None),    # wasted, no price -> month only
    ("Pasta",   "active",   0, d(30),  "1.20"),   # still in the kitchen
]

for name, status, ago, exp, price in ITEMS:
    created = at(ago + 3)
    finished = at(ago)
    food = Food(
        id=repos.foods.new_id(uid),
        name=name,
        expiration_date=exp,
        price=Decimal(price) if price else None,
        status=FoodStatus(status),
        consumed_at=finished if status == "consumed" else None,
        wasted_at=finished if status == "wasted" else None,
        created_at=created,
        updated_at=finished if status != "active" else created,
    )
    repos.foods.save(uid, food)
print(f"seeded {len(ITEMS)} items")
