from tests.api.conftest import ALICE, add_food, iso


def test_create_food_defaults_and_priority(client):
    body = add_food(client, ALICE, name="Chicken", expiration_date=iso(1))
    assert body["date_type"] == "use_by"  # default
    assert body["category"] == "other"
    assert body["quantity"] == 1
    assert body["status"] == "active"
    assert body["days_remaining"] == 1
    assert body["priority"] == "critical"
    assert body["reason"] == "The use-by date is tomorrow."
    assert body["caution"]
    assert body["id"]


def test_create_full_item_and_get(client):
    created = add_food(
        client,
        ALICE,
        name="Greek yogurt",
        category="dairy",
        quantity=4,
        unit="pack",
        purchase_date=iso(-2),
        expiration_date=iso(10),
        date_type="best_before",
        price="3.99",
        barcode="3017620422003",
        image_url="https://images.example.org/y.jpg",
    )
    fetched = client.get(f"/api/foods/{created['id']}", headers=ALICE).json()
    assert fetched == created
    assert fetched["price"] == 3.99
    assert fetched["priority"] == "low"


def test_missing_expiration_is_unknown(client):
    body = add_food(client, ALICE, name="Rice")
    assert body["priority"] == "unknown"
    assert body["days_remaining"] is None


def test_list_sorted_by_urgency_then_finished(client):
    add_food(client, ALICE, name="Pasta", expiration_date=iso(30))
    add_food(client, ALICE, name="Rice")
    add_food(client, ALICE, name="Old ham", expiration_date=iso(-2))
    add_food(client, ALICE, name="Fish", expiration_date=iso(0))
    eaten = add_food(client, ALICE, name="Apple", expiration_date=iso(3))
    client.post(f"/api/foods/{eaten['id']}/consume", headers=ALICE)

    body = client.get("/api/foods", headers=ALICE).json()
    assert body["total"] == 5
    assert [i["name"] for i in body["items"]] == ["Old ham", "Fish", "Pasta", "Rice", "Apple"]


def test_search_and_filters(client):
    add_food(client, ALICE, name="Whole milk", category="dairy", expiration_date=iso(2))
    add_food(client, ALICE, name="Cheddar", category="dairy", expiration_date=iso(-1), barcode="12345678")
    add_food(client, ALICE, name="Carrots", category="vegetables", expiration_date=iso(6))

    def names(params):
        return [i["name"] for i in client.get("/api/foods", params=params, headers=ALICE).json()["items"]]

    assert names({"q": "MILK"}) == ["Whole milk"]
    assert names({"q": "12345678"}) == ["Cheddar"]
    assert names({"category": "dairy"}) == ["Cheddar", "Whole milk"]
    assert names({"status": "expired"}) == ["Cheddar"]
    assert names({"status": "active"}) == ["Whole milk", "Carrots"]
    assert names({"priority": "normal"}) == ["Carrots"]
    assert names({"category": "dairy", "status": "active"}) == ["Whole milk"]


def test_invalid_filter_values_rejected(client):
    assert client.get("/api/foods", params={"status": "rotten"}, headers=ALICE).status_code == 422
    assert client.get("/api/foods", params={"category": "x"}, headers=ALICE).status_code == 422


def test_patch_updates_only_sent_fields(client, clock):
    food = add_food(client, ALICE, name="Bread", price="2.50", expiration_date=iso(5))
    clock.advance(hours=1)
    response = client.patch(
        f"/api/foods/{food['id']}", json={"name": "Sourdough", "price": None}, headers=ALICE
    )
    assert response.status_code == 200
    body = response.json()
    assert body["name"] == "Sourdough"
    assert body["price"] is None
    assert body["expiration_date"] == iso(5)
    assert body["updated_at"] != food["updated_at"]


def test_patch_rejects_dates_inconsistent_with_stored_item(client):
    food = add_food(client, ALICE, purchase_date=iso(0), expiration_date=iso(5))
    response = client.patch(f"/api/foods/{food['id']}", json={"expiration_date": iso(-3)}, headers=ALICE)
    assert response.status_code == 422
    assert "before the purchase date" in response.json()["error"]["message"]


def test_patch_cannot_change_status_or_be_empty(client):
    food = add_food(client, ALICE)
    for payload in ({"status": "consumed"}, {}, {"name": None}):
        assert client.patch(f"/api/foods/{food['id']}", json=payload, headers=ALICE).status_code == 422


def test_delete(client):
    food = add_food(client, ALICE)
    assert client.delete(f"/api/foods/{food['id']}", headers=ALICE).status_code == 204
    assert client.get(f"/api/foods/{food['id']}", headers=ALICE).status_code == 404
    assert client.delete(f"/api/foods/{food['id']}", headers=ALICE).status_code == 404


def test_consume_and_waste_transitions(client):
    a = add_food(client, ALICE, name="A", expiration_date=iso(2))
    b = add_food(client, ALICE, name="B", expiration_date=iso(2))

    consumed = client.post(f"/api/foods/{a['id']}/consume", headers=ALICE).json()
    assert consumed["status"] == "consumed"
    assert consumed["priority"] is None
    assert consumed["consumed_at"] is not None

    wasted = client.post(f"/api/foods/{b['id']}/waste", headers=ALICE).json()
    assert wasted["status"] == "wasted"

    again = client.post(f"/api/foods/{a['id']}/waste", headers=ALICE)
    assert again.status_code == 409
    assert again.json()["error"]["code"] == "invalid_status_transition"
    assert client.post(f"/api/foods/{b['id']}/consume", headers=ALICE).status_code == 409


def test_expired_item_can_be_consumed_but_shows_caution_first(client):
    food = add_food(client, ALICE, expiration_date=iso(-1))
    assert food["status"] == "expired"
    assert "Do not eat" in food["caution"]
    assert client.post(f"/api/foods/{food['id']}/consume", headers=ALICE).status_code == 200


def test_unknown_food_is_404(client):
    response = client.get("/api/foods/does-not-exist", headers=ALICE)
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "food_not_found"
