"""Lazy Firebase Admin initialisation.

Firebase is only initialised the first time it is actually needed, so the API
(and the whole test suite) can start without any credentials.
"""

from __future__ import annotations

import threading
from pathlib import Path

import firebase_admin
from firebase_admin import credentials, firestore

from app.config import get_settings


class FirebaseNotConfigured(RuntimeError):
    """Raised when Firebase credentials are missing or invalid."""


_lock = threading.Lock()


def get_firebase_app() -> firebase_admin.App:
    with _lock:
        try:
            return firebase_admin.get_app()
        except ValueError:
            pass  # not initialised yet

        settings = get_settings()
        path = settings.firebase_credentials_path
        if not path:
            raise FirebaseNotConfigured(
                "FIREBASE_CREDENTIALS_PATH is not set. See backend/.env.example."
            )
        if not Path(path).is_file():
            raise FirebaseNotConfigured(f"Firebase credentials file not found: {path}")

        options = {"projectId": settings.firebase_project_id} if settings.firebase_project_id else None
        return firebase_admin.initialize_app(credentials.Certificate(path), options)


def get_firestore_client():
    return firestore.client(app=get_firebase_app())
