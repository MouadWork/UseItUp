"""How the backend chooses Firebase credentials (no real Firebase calls)."""

from __future__ import annotations

import pytest

from app import firebase as fb
from app.config import Settings


@pytest.fixture
def fake_admin(monkeypatch):
    """Record initialize_app calls instead of talking to Firebase."""
    calls: dict = {}

    def get_app():
        raise ValueError("not initialised")

    def initialize_app(cred, options=None):
        calls["cred"], calls["options"] = cred, options
        return "app"

    monkeypatch.setattr(fb.firebase_admin, "get_app", get_app)
    monkeypatch.setattr(fb.firebase_admin, "initialize_app", initialize_app)
    monkeypatch.setattr(fb.credentials, "Certificate", lambda path: ("certificate", path))
    monkeypatch.setattr(fb.credentials, "ApplicationDefault", lambda: ("application-default",))
    monkeypatch.delenv("K_SERVICE", raising=False)
    return calls


def use_settings(monkeypatch, **values):
    settings = Settings(_env_file=None, **values)
    monkeypatch.setattr(fb, "get_settings", lambda: settings)


def test_local_key_file_is_used_when_configured(fake_admin, monkeypatch, tmp_path):
    key = tmp_path / "key.json"
    key.write_text("{}")
    use_settings(monkeypatch, firebase_credentials_path=str(key), firebase_project_id="demo-project")
    assert fb.get_firebase_app() == "app"
    assert fake_admin["cred"] == ("certificate", str(key))
    assert fake_admin["options"] == {"projectId": "demo-project"}


def test_key_file_wins_even_on_cloud_run(fake_admin, monkeypatch, tmp_path):
    key = tmp_path / "key.json"
    key.write_text("{}")
    monkeypatch.setenv("K_SERVICE", "useitup-api")
    use_settings(monkeypatch, firebase_credentials_path=str(key), firebase_project_id="demo-project")
    fb.get_firebase_app()
    assert fake_admin["cred"][0] == "certificate"


def test_missing_key_file_is_an_error(fake_admin, monkeypatch, tmp_path):
    use_settings(monkeypatch, firebase_credentials_path=str(tmp_path / "missing.json"))
    with pytest.raises(fb.FirebaseNotConfigured, match="not found"):
        fb.get_firebase_app()


def test_cloud_run_uses_application_default_credentials_without_a_key(fake_admin, monkeypatch):
    monkeypatch.setenv("K_SERVICE", "useitup-api")
    use_settings(monkeypatch, firebase_credentials_path=None, firebase_project_id="demo-project")
    assert fb.get_firebase_app() == "app"
    assert fake_admin["cred"] == ("application-default",)
    assert fake_admin["options"] == {"projectId": "demo-project"}


def test_cloud_run_requires_the_project_id(fake_admin, monkeypatch):
    monkeypatch.setenv("K_SERVICE", "useitup-api")
    use_settings(monkeypatch, firebase_credentials_path=None, firebase_project_id=None)
    with pytest.raises(fb.FirebaseNotConfigured, match="FIREBASE_PROJECT_ID"):
        fb.get_firebase_app()
    assert fake_admin == {}


def test_local_without_key_is_not_configured(fake_admin, monkeypatch):
    use_settings(monkeypatch, firebase_credentials_path=None, firebase_project_id="demo-project")
    with pytest.raises(fb.FirebaseNotConfigured, match="FIREBASE_CREDENTIALS_PATH"):
        fb.get_firebase_app()
    assert fake_admin == {}  # never falls back to ambient credentials outside Cloud Run


def test_existing_app_is_reused(monkeypatch):
    monkeypatch.setattr(fb.firebase_admin, "get_app", lambda: "existing")
    assert fb.get_firebase_app() == "existing"


def test_running_on_cloud_run_detection(monkeypatch):
    monkeypatch.delenv("K_SERVICE", raising=False)
    assert fb.running_on_cloud_run() is False
    monkeypatch.setenv("K_SERVICE", "useitup-api")
    assert fb.running_on_cloud_run() is True
