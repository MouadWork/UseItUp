"""Firestore repositories (production).

Structure:
    users/{uid}
    users/{uid}/foods/{food_id}
    users/{uid}/notifications/{notification_id}
"""

from __future__ import annotations

from typing import Any

from google.api_core.exceptions import AlreadyExists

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


class _FirestoreBase:
    def __init__(self, db: Any) -> None:
        self._db = db

    def _user(self, uid: str):
        return self._db.collection("users").document(uid)


class FirestoreUserRepository(_FirestoreBase):
    def get(self, uid: str) -> UserProfile | None:
        snapshot = self._user(uid).get()
        return profile_from_dict(uid, snapshot.to_dict()) if snapshot.exists else None

    def save(self, profile: UserProfile) -> None:
        self._user(profile.uid).set(profile_to_dict(profile))


class FirestoreFoodRepository(_FirestoreBase):
    def _foods(self, uid: str):
        return self._user(uid).collection("foods")

    def new_id(self, uid: str) -> str:
        return self._foods(uid).document().id

    def list(self, uid: str) -> list[Food]:
        return [food_from_dict(s.id, s.to_dict()) for s in self._foods(uid).stream()]

    def get(self, uid: str, food_id: str) -> Food | None:
        snapshot = self._foods(uid).document(food_id).get()
        return food_from_dict(snapshot.id, snapshot.to_dict()) if snapshot.exists else None

    def save(self, uid: str, food: Food) -> None:
        self._foods(uid).document(food.id).set(food_to_dict(food))

    def delete(self, uid: str, food_id: str) -> bool:
        ref = self._foods(uid).document(food_id)
        if not ref.get().exists:
            return False
        ref.delete()
        return True


class FirestoreNotificationRepository(_FirestoreBase):
    def _notifications(self, uid: str):
        return self._user(uid).collection("notifications")

    def list(self, uid: str) -> list[Notification]:
        return [notification_from_dict(s.id, s.to_dict()) for s in self._notifications(uid).stream()]

    def get(self, uid: str, notification_id: str) -> Notification | None:
        snapshot = self._notifications(uid).document(notification_id).get()
        return notification_from_dict(snapshot.id, snapshot.to_dict()) if snapshot.exists else None

    def add_if_absent(self, uid: str, notification: Notification) -> bool:
        try:
            # create() fails if the document exists: duplicate-safe even under races.
            self._notifications(uid).document(notification.id).create(
                notification_to_dict(notification)
            )
        except AlreadyExists:
            return False
        return True

    def save(self, uid: str, notification: Notification) -> None:
        self._notifications(uid).document(notification.id).set(notification_to_dict(notification))

    def delete(self, uid: str, notification_id: str) -> None:
        self._notifications(uid).document(notification_id).delete()


def build_firestore_repositories(db: Any) -> Repositories:
    return Repositories(
        users=FirestoreUserRepository(db),
        foods=FirestoreFoodRepository(db),
        notifications=FirestoreNotificationRepository(db),
    )
