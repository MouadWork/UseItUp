"""Lazy Firebase Admin initialisation.

Firebase is only initialised the first time it is actually needed, so the API
(and the whole test suite) can start without any credentials.

Credentials, in order:
1. FIREBASE_CREDENTIALS_PATH set: use that service-account key file
   (local development).
2. Running on Google Cloud Run and no key file configured: use Application
   Default Credentials, i.e. the Cloud Run service's own identity. No key file
   exists in the cloud at all.
3. Otherwise: not configured (the API answers 503 until it is).
"""

from __future__ import annotations

import os
import threading
from pathlib import Path

import firebase_admin
from firebase_admin import credentials, firestore

from app.config import get_settings


class FirebaseNotConfigured(RuntimeError):
    """Raised when Firebase credentials are missing or invalid."""


_lock = threading.Lock()


def running_on_cloud_run() -> bool:
    """Cloud Run sets K_SERVICE (the service name) in every container."""
    return bool(os.environ.get("K_SERVICE"))


def get_firebase_app() -> firebase_admin.App:
    with _lock:
        try:
            return firebase_admin.get_app()
        except ValueError:
            pass  # not initialised yet

        settings = get_settings()
        options = {"projectId": settings.firebase_project_id} if settings.firebase_project_id else None
        path = settings.firebase_credentials_path

        if path:
            if not Path(path).is_file():
                raise FirebaseNotConfigured(f"Firebase credentials file not found: {path}")
            return firebase_admin.initialize_app(credentials.Certificate(path), options)

        if running_on_cloud_run():
            if not settings.firebase_project_id:
                raise FirebaseNotConfigured("FIREBASE_PROJECT_ID must be set on Cloud Run.")
            # The service's own identity (Application Default Credentials).
            return firebase_admin.initialize_app(credentials.ApplicationDefault(), options)

        raise FirebaseNotConfigured(
            "FIREBASE_CREDENTIALS_PATH is not set. See backend/.env.example."
        )


def get_firestore_client():
    return firestore.client(app=get_firebase_app())
