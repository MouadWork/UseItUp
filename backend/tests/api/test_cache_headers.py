"""API responses must never be cached (they pass through Firebase Hosting's CDN)."""

from tests.api.conftest import ALICE, add_food


def test_public_endpoints_are_no_store(client):
    for path in ("/api/health", "/api/currencies"):
        assert client.get(path).headers["Cache-Control"] == "no-store"


def test_authenticated_responses_are_no_store(client):
    food = add_food(client, ALICE)
    for path in ("/api/users/me", "/api/foods", f"/api/foods/{food['id']}", "/api/dashboard/summary", "/api/notifications"):
        response = client.get(path, headers=ALICE)
        assert response.status_code == 200
        assert response.headers["Cache-Control"] == "no-store", path


def test_error_responses_are_no_store(client):
    assert client.get("/api/foods").headers["Cache-Control"] == "no-store"  # 401
    assert client.get("/api/foods/missing", headers=ALICE).headers["Cache-Control"] == "no-store"  # 404
    assert client.post("/api/foods", json={}, headers=ALICE).headers["Cache-Control"] == "no-store"  # 422


def test_unexpected_500_is_no_store(repos):
    from fastapi.testclient import TestClient

    from app.dependencies import get_repositories, get_token_verifier
    from app.main import create_app
    from tests.api.conftest import FakeTokenVerifier

    class Broken:
        def get(self, uid):
            raise RuntimeError("boom")

    app = create_app()
    app.dependency_overrides[get_token_verifier] = FakeTokenVerifier
    app.dependency_overrides[get_repositories] = lambda: type(repos)(users=Broken(), foods=repos.foods, notifications=repos.notifications)
    with TestClient(app, raise_server_exceptions=False) as c:
        response = c.get("/api/foods", headers=ALICE)
    assert response.status_code == 500
    assert response.headers["Cache-Control"] == "no-store"


def test_missing_cloud_identity_is_a_clean_503(client):
    from google.auth.exceptions import DefaultCredentialsError

    from app.dependencies import get_token_verifier

    class NoIdentity:
        def verify(self, token):
            raise DefaultCredentialsError("no ADC available")

    client.app.dependency_overrides[get_token_verifier] = NoIdentity
    response = client.get("/api/foods", headers=ALICE)
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "firebase_not_configured"
    assert response.headers["Cache-Control"] == "no-store"


def test_non_api_paths_are_untouched(client):
    response = client.get("/docs")
    assert "Cache-Control" not in response.headers or response.headers["Cache-Control"] != "no-store"
