"""In-memory repositories for tests and local experiments.

Data is stored as serialized dictionaries (exactly what Firestore would
store), keyed by uid first, mirroring the users/{uid}/... structure.
"""

from __future__ import annotations

import copy
import uuid
from collections import defaultdict
from typing import Any

from app.models.food import Food
from app.models.notification import Notification
from app.models.user import UserProfile
from app.repositories.base import Repositories
from app.repositories.serialization import (
    food_from_dict,
    food_to_dict,
    notification_from_dict,
    notification_to_dict,
    profile_from_dict,
    profile_to_dict,
)

Store = defaultdict[str, dict[str, dict[str, Any]]]


def _store() -> Store:
    return defaultdict(dict)


class InMemoryUserRepository:
    def __init__(self) -> None:
        self._docs: dict[str, dict[str, Any]] = {}

    def get(self, uid: str) -> UserProfile | None:
        data = self._docs.get(uid)
        return profile_from_dict(uid, copy.deepcopy(data)) if data else None

    def save(self, profile: UserProfile) -> None:
        self._docs[profile.uid] = copy.deepcopy(profile_to_dict(profile))


class InMemoryFoodRepository:
    def __init__(self) -> None:
        self._docs: Store = _store()

    def new_id(self, uid: str) -> str:
        return uuid.uuid4().hex

    def list(self, uid: str) -> list[Food]:
        return [food_from_dict(fid, copy.deepcopy(d)) for fid, d in self._docs[uid].items()]

    def get(self, uid: str, food_id: str) -> Food | None:
        data = self._docs[uid].get(food_id)
        return food_from_dict(food_id, copy.deepcopy(data)) if data else None

    def save(self, uid: str, food: Food) -> None:
        self._docs[uid][food.id] = copy.deepcopy(food_to_dict(food))

    def delete(self, uid: str, food_id: str) -> bool:
        return self._docs[uid].pop(food_id, None) is not None


class InMemoryNotificationRepository:
    def __init__(self) -> None:
        self._docs: Store = _store()

    def list(self, uid: str) -> list[Notification]:
        return [notification_from_dict(nid, copy.deepcopy(d)) for nid, d in self._docs[uid].items()]

    def get(self, uid: str, notification_id: str) -> Notification | None:
        data = self._docs[uid].get(notification_id)
        return notification_from_dict(notification_id, copy.deepcopy(data)) if data else None

    def add_if_absent(self, uid: str, notification: Notification) -> bool:
        if notification.id in self._docs[uid]:
            return False
        self.save(uid, notification)
        return True

    def save(self, uid: str, notification: Notification) -> None:
        self._docs[uid][notification.id] = copy.deepcopy(notification_to_dict(notification))

    def delete(self, uid: str, notification_id: str) -> None:
        self._docs[uid].pop(notification_id, None)


def build_memory_repositories() -> Repositories:
    return Repositories(
        users=InMemoryUserRepository(),
        foods=InMemoryFoodRepository(),
        notifications=InMemoryNotificationRepository(),
    )
