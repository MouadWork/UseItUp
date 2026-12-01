from tests.api.conftest import ALICE, add_food, iso


def get_notes(client):
    return client.get("/api/notifications", headers=ALICE).json()


def test_reminders_for_today_tomorrow_and_soon_only(client):
    add_food(client, ALICE, name="Today", expiration_date=iso(0))
    add_food(client, ALICE, name="Tomorrow", expiration_date=iso(1), date_type="best_before")
    add_food(client, ALICE, name="Soon", expiration_date=iso(3))
    add_food(client, ALICE, name="Later", expiration_date=iso(4))
    add_food(client, ALICE, name="Expired", expiration_date=iso(-1))
    add_food(client, ALICE, name="No date")

    notes = get_notes(client)
    assert notes["unread_count"] == 3
    by_kind = {n["kind"]: n["message"] for n in notes["items"]}
    assert by_kind == {
        "today": "Today reaches its use-by date today.",
        "tomorrow": "Tomorrow reaches its best-before date tomorrow.",
        "soon": f"Soon reaches its use-by date within 3 days ({iso(3)}).",
    }


def test_no_duplicates_on_repeated_requests(client):
    add_food(client, ALICE, expiration_date=iso(1))
    first = get_notes(client)
    second = get_notes(client)
    client.get("/api/dashboard/summary", headers=ALICE)
    third = get_notes(client)
    assert len(first["items"]) == len(second["items"]) == len(third["items"]) == 1


def test_new_reminder_as_date_approaches(client, clock):
    food = add_food(client, ALICE, expiration_date=iso(2))
    assert [n["kind"] for n in get_notes(client)["items"]] == ["soon"]

    clock.advance(days=1)
    kinds = sorted(n["kind"] for n in get_notes(client)["items"])
    assert kinds == ["soon", "tomorrow"]

    clock.advance(days=1)
    kinds = sorted(n["kind"] for n in get_notes(client)["items"])
    assert kinds == ["soon", "today", "tomorrow"]
    assert all(n["food_id"] == food["id"] for n in get_notes(client)["items"])


def test_mark_read_and_unread_count(client):
    add_food(client, ALICE, expiration_date=iso(0))
    add_food(client, ALICE, expiration_date=iso(1))
    notes = get_notes(client)
    assert notes["unread_count"] == 2

    target = notes["items"][0]["id"]
    response = client.patch(f"/api/notifications/{target}/read", headers=ALICE)
    assert response.status_code == 200
    assert response.json()["read"] is True
    assert response.json()["read_at"] is not None

    # Idempotent
    assert client.patch(f"/api/notifications/{target}/read", headers=ALICE).status_code == 200

    after = get_notes(client)
    assert after["unread_count"] == 1
    assert after["items"][0]["read"] is False  # unread listed first
    assert client.get("/api/dashboard/summary", headers=ALICE).json()["unread_notifications"] == 1


def test_read_state_survives_resync(client):
    add_food(client, ALICE, expiration_date=iso(1))
    nid = get_notes(client)["items"][0]["id"]
    client.patch(f"/api/notifications/{nid}/read", headers=ALICE)
    assert get_notes(client)["items"][0]["read"] is True


def test_reminder_removed_when_item_consumed_deleted_or_redated(client):
    eaten = add_food(client, ALICE, name="eaten", expiration_date=iso(0))
    deleted = add_food(client, ALICE, name="deleted", expiration_date=iso(0))
    redated = add_food(client, ALICE, name="redated", expiration_date=iso(0))
    assert get_notes(client)["unread_count"] == 3

    client.post(f"/api/foods/{eaten['id']}/consume", headers=ALICE)
    client.delete(f"/api/foods/{deleted['id']}", headers=ALICE)
    client.patch(f"/api/foods/{redated['id']}", json={"expiration_date": iso(20)}, headers=ALICE)

    assert get_notes(client) == {"items": [], "unread_count": 0}


def test_unknown_notification_is_404(client):
    response = client.patch("/api/notifications/nope/read", headers=ALICE)
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "notification_not_found"
