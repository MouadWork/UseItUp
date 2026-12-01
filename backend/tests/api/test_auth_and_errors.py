import pytest

from app.dependencies import get_token_verifier
from app.firebase import FirebaseNotConfigured
from tests.api.conftest import ALICE

PROTECTED = [
    ("get", "/api/users/me"),
    ("get", "/api/foods"),
    ("post", "/api/foods"),
    ("get", "/api/foods/x"),
    ("patch", "/api/foods/x"),
    ("delete", "/api/foods/x"),
    ("post", "/api/foods/x/consume"),
    ("post", "/api/foods/x/waste"),
    ("get", "/api/dashboard/summary"),
    ("get", "/api/dashboard/impact"),
    ("get", "/api/notifications"),
    ("patch", "/api/notifications/x/read"),
    ("get", "/api/products/barcode/3017620422003"),
]


@pytest.mark.parametrize(("method", "path"), PROTECTED)
def test_protected_endpoints_require_token(client, method, path):
    response = client.request(method, path)
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "unauthorized"
    assert response.headers["WWW-Authenticate"] == "Bearer"


@pytest.mark.parametrize(
    "header",
    ["Bearer not-a-real-token", "Basic dXNlcjpwYXNz", "Bearer", "token-alice"],
)
def test_invalid_tokens_rejected(client, header):
    response = client.get("/api/foods", headers={"Authorization": header})
    assert response.status_code == 401


def test_valid_token_accepted(client):
    assert client.get("/api/foods", headers=ALICE).status_code == 200


def test_public_endpoints(client):
    assert client.get("/api/health").json() == {"status": "ok"}
    codes = {c["code"] for c in client.get("/api/currencies").json()}
    assert {"USD", "EUR", "GBP", "MAD"} <= codes


def test_firebase_not_configured_returns_503(client):
    class Unconfigured:
        def verify(self, token):
            raise FirebaseNotConfigured("no credentials")

    client.app.dependency_overrides[get_token_verifier] = Unconfigured
    response = client.get("/api/foods", headers=ALICE)
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "firebase_not_configured"
    assert "credentials" not in response.json()["error"]["message"]


def test_validation_error_format(client):
    response = client.post("/api/foods", json={"name": "", "quantity": -1}, headers=ALICE)
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    fields = {d["field"] for d in error["details"]}
    assert {"name", "quantity"} <= fields


def test_unknown_route_uses_error_format(client):
    response = client.get("/api/nope", headers=ALICE)
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_unexpected_errors_are_hidden(repos):
    from fastapi.testclient import TestClient

    from app.dependencies import get_repositories
    from app.main import create_app
    from tests.api.conftest import FakeTokenVerifier

    class Broken:
        def get(self, uid):
            raise RuntimeError("database exploded: secret details")

    app = create_app()
    app.dependency_overrides[get_token_verifier] = FakeTokenVerifier
    app.dependency_overrides[get_repositories] = lambda: type(repos)(
        users=Broken(), foods=repos.foods, notifications=repos.notifications
    )
    with TestClient(app, raise_server_exceptions=False) as c:
        response = c.get("/api/foods", headers=ALICE)
    assert response.status_code == 500
    assert response.json()["error"]["code"] == "internal_error"
    assert "secret" not in response.text
