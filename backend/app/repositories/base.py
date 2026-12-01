"""Data-access interfaces.

Every method takes the owner's ``uid`` explicitly, and the uid always comes
from the verified Firebase token, never from the request body or URL.
Data lives under users/{uid}/..., so one user's queries can never reach
another user's documents.

Two implementations exist:
* ``memory.py``    - in-memory, used by the tests (no credentials needed)
* ``firestore.py`` - Firebase Firestore, used in production
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol

from app.models.food import Food
from app.models.notification import Notification
from app.models.user import UserProfile


class UserRepository(Protocol):
    def get(self, uid: str) -> UserProfile | None: ...
    def save(self, profile: UserProfile) -> None: ...


class FoodRepository(Protocol):
    def new_id(self, uid: str) -> str: ...
    def list(self, uid: str) -> list[Food]: ...
    def get(self, uid: str, food_id: str) -> Food | None: ...
    def save(self, uid: str, food: Food) -> None: ...
    def delete(self, uid: str, food_id: str) -> bool: ...


class NotificationRepository(Protocol):
    def list(self, uid: str) -> list[Notification]: ...
    def get(self, uid: str, notification_id: str) -> Notification | None: ...
    def add_if_absent(self, uid: str, notification: Notification) -> bool: ...
    def save(self, uid: str, notification: Notification) -> None: ...
    def delete(self, uid: str, notification_id: str) -> None: ...


@dataclass(frozen=True)
class Repositories:
    users: UserRepository
    foods: FoodRepository
    notifications: NotificationRepository
