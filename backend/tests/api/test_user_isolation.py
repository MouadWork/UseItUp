"""User A (Alice) must never be able to read or change User B's (Bob's) data, or vice versa."""

import pytest

from tests.api.conftest import ALICE, BOB, add_food, iso


@pytest.fixture
def alice_food(client):
    return add_food(client, ALICE, name="Alice's salmon", price="12.00", expiration_date=iso(1))


def test_lists_are_separate(client, alice_food):
    add_food(client, BOB, name="Bob's eggs")
    alice_names = [i["name"] for i in client.get("/api/foods", headers=ALICE).json()["items"]]
    bob_names = [i["name"] for i in client.get("/api/foods", headers=BOB).json()["items"]]
    assert alice_names == ["Alice's salmon"]
    assert bob_names == ["Bob's eggs"]


def test_search_does_not_leak(client, alice_food):
    assert client.get("/api/foods", params={"q": "salmon"}, headers=BOB).json()["total"] == 0


@pytest.mark.parametrize(
    ("method", "suffix", "body"),
    [
        ("get", "", None),
        ("patch", "", {"name": "Hacked"}),
        ("delete", "", None),
        ("post", "/consume", None),
        ("post", "/waste", None),
    ],
)
def test_bob_cannot_touch_alices_item(client, alice_food, method, suffix, body):
    url = f"/api/foods/{alice_food['id']}{suffix}"
    response = client.request(method, url, json=body, headers=BOB)

    # 404 (not 403): Bob cannot even learn that the id exists.
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "food_not_found"

    # Alice's item is completely unchanged.
    assert client.get(f"/api/foods/{alice_food['id']}", headers=ALICE).json() == alice_food


def test_owner_cannot_be_set_from_request(client):
    response = client.post("/api/foods", json={"name": "Milk", "user_id": "user-alice"}, headers=BOB)
    assert response.status_code == 422


def test_storage_is_partitioned_by_verified_uid(client, repos, alice_food):
    assert [f.id for f in repos.foods.list("user-alice")] == [alice_food["id"]]
    assert repos.foods.list("user-bob") == []
    assert repos.foods.get("user-bob", alice_food["id"]) is None


def test_notifications_are_private(client, alice_food):
    alice_notes = client.get("/api/notifications", headers=ALICE).json()
    assert alice_notes["unread_count"] == 1
    note_id = alice_notes["items"][0]["id"]

    bob_notes = client.get("/api/notifications", headers=BOB).json()
    assert bob_notes == {"items": [], "unread_count": 0}

    response = client.patch(f"/api/notifications/{note_id}/read", headers=BOB)
    assert response.status_code == 404
    assert client.get("/api/notifications", headers=ALICE).json()["items"][0]["read"] is False


def test_dashboards_and_savings_are_private(client, alice_food):
    client.post(f"/api/foods/{alice_food['id']}/consume", headers=ALICE)

    alice = client.get("/api/dashboard/summary", headers=ALICE).json()
    bob = client.get("/api/dashboard/summary", headers=BOB).json()
    assert alice["savings"]["saved_value"] == 12.0
    assert bob["savings"]["saved_value"] == 0.0
    assert bob["summary"]["consumed_count"] == 0
    assert client.get("/api/dashboard/impact", headers=BOB).json()["period_totals"]["consumed_count"] == 0


def test_profiles_are_separate(client):
    client.patch("/api/users/me", json={"currency": "MAD"}, headers=ALICE)
    assert client.get("/api/users/me", headers=ALICE).json()["currency"]["code"] == "MAD"
    bob = client.get("/api/users/me", headers=BOB).json()
    assert bob["uid"] == "user-bob"
    assert bob["currency"]["code"] == "USD"
