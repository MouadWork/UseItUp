from tests.api.conftest import ALICE


def test_profile_created_on_first_call_with_defaults(client, repos):
    assert repos.users.get("user-alice") is None
    body = client.get("/api/users/me", headers=ALICE).json()
    assert body["uid"] == "user-alice"
    assert body["email"] == "alice@example.com"
    assert body["display_name"] == "Alice"
    assert body["timezone"] == "UTC"
    assert body["currency"]["code"] == "USD"
    assert body["currency"]["symbol"] == "$"
    assert repos.users.get("user-alice") is not None


def test_update_profile(client):
    response = client.patch(
        "/api/users/me",
        json={"display_name": "Ali", "timezone": "Africa/Casablanca", "currency": "eur"},
        headers=ALICE,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["display_name"] == "Ali"
    assert body["timezone"] == "Africa/Casablanca"
    assert body["currency"]["symbol"] == "€"
    assert client.get("/api/users/me", headers=ALICE).json()["currency"]["code"] == "EUR"


def test_invalid_profile_updates(client):
    for payload in ({"currency": "XYZ"}, {"timezone": "Nowhere/City"}, {}, {"uid": "user-bob"}):
        assert client.patch("/api/users/me", json=payload, headers=ALICE).status_code == 422
