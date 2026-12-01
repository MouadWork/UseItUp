from tests.api.conftest import ALICE, add_food, iso


def test_empty_dashboard(client):
    body = client.get("/api/dashboard/summary", headers=ALICE).json()
    assert body["display_name"] == "Alice"
    assert body["eat_first"] == []
    assert body["summary"]["active_count"] == 0
    assert body["summary"]["waste_rate"] is None
    assert body["savings"]["saved_value"] == 0.0
    assert body["savings"]["is_estimate"] is True
    assert body["savings"]["currency"] == "USD"
    assert body["unread_notifications"] == 0


def test_dashboard_sections(client):
    add_food(client, ALICE, name="Expired", expiration_date=iso(-1))
    add_food(client, ALICE, name="Today", expiration_date=iso(0))
    add_food(client, ALICE, name="Three", expiration_date=iso(3))
    add_food(client, ALICE, name="Six", expiration_date=iso(6))
    add_food(client, ALICE, name="Far", expiration_date=iso(40))

    body = client.get("/api/dashboard/summary", headers=ALICE).json()
    assert [f["name"] for f in body["eat_first"]] == ["Today", "Three"]
    assert [f["name"] for f in body["needs_decision"]] == ["Expired"]
    assert [f["name"] for f in body["coming_up"]] == ["Six"]
    assert len(body["recently_added"]) == 5
    assert body["summary"]["approaching_count"] == 2
    assert body["summary"]["expired_count"] == 1
    assert body["unread_notifications"] == 2


def test_demo_flow_consume_updates_savings(client):
    """Spec demo: add food -> Eat First -> reminder -> consume -> impact updates."""
    yogurt = add_food(client, ALICE, name="Yogurt", price="2.49", expiration_date=iso(1))
    add_food(client, ALICE, name="Bread", price="1.20", expiration_date=iso(2))
    unpriced = add_food(client, ALICE, name="Herbs", expiration_date=iso(1))

    before = client.get("/api/dashboard/summary", headers=ALICE).json()
    assert before["eat_first"][0]["name"] in {"Herbs", "Yogurt"}
    assert before["unread_notifications"] == 3

    client.post(f"/api/foods/{yogurt['id']}/consume", headers=ALICE)
    client.post(f"/api/foods/{unpriced['id']}/consume", headers=ALICE)

    after = client.get("/api/dashboard/summary", headers=ALICE).json()
    assert after["savings"]["saved_value"] == 2.49
    assert after["savings"]["saved_count"] == 2
    assert after["savings"]["unvalued_saved_count"] == 1
    assert after["summary"]["consumed_count"] == 2
    assert [f["name"] for f in after["eat_first"]] == ["Bread"]

    impact = client.get("/api/dashboard/impact", headers=ALICE).json()
    assert impact["period_totals"] == {
        "consumed_count": 2,
        "wasted_count": 0,
        "saved_value": 2.49,
        "wasted_value": 0.0,
    }
    assert impact["timeline"][-1]["saved_value"] == 2.49


def test_impact_periods(client):
    week = client.get("/api/dashboard/impact", params={"period": "week"}, headers=ALICE).json()
    month = client.get("/api/dashboard/impact", params={"period": "month"}, headers=ALICE).json()
    assert len(week["timeline"]) == 7
    assert len(month["timeline"]) == 30
    assert week["start"] == iso(-6) and week["end"] == iso(0)
    assert month["all_time"]["note"]
    bad = client.get("/api/dashboard/impact", params={"period": "year"}, headers=ALICE)
    assert bad.status_code == 422


def test_wasted_and_late_items_not_counted_as_saved(client, clock):
    late = add_food(client, ALICE, name="Late", price="5", expiration_date=iso(0))
    binned = add_food(client, ALICE, name="Binned", price="3", expiration_date=iso(2))
    client.post(f"/api/foods/{binned['id']}/waste", headers=ALICE)
    clock.advance(days=2)
    client.post(f"/api/foods/{late['id']}/consume", headers=ALICE)

    savings = client.get("/api/dashboard/summary", headers=ALICE).json()["savings"]
    assert savings["saved_value"] == 0.0
    assert savings["consumed_late_count"] == 1
    assert savings["wasted_value"] == 3.0
    assert savings["wasted_count"] == 1


def test_currency_change_relabels_without_converting(client):
    food = add_food(client, ALICE, price="10.00", expiration_date=iso(1))
    client.post(f"/api/foods/{food['id']}/consume", headers=ALICE)
    profile = client.patch("/api/users/me", json={"currency": "MAD"}, headers=ALICE).json()
    assert profile["currency"] == {"code": "MAD", "name": "Moroccan Dirham", "symbol": "DH", "decimals": 2}
    assert "does not convert" in profile["currency_note"]

    savings = client.get("/api/dashboard/summary", headers=ALICE).json()["savings"]
    assert savings["currency"] == "MAD"
    assert savings["saved_value"] == 10.0  # same number, new label


def test_user_timezone_determines_today(client, clock):
    # 20:00 UTC on 03-10 is already 05:00 on 03-11 in Tokyo.
    clock.advance(hours=8)
    client.patch("/api/users/me", json={"timezone": "Asia/Tokyo"}, headers=ALICE)
    food = add_food(client, ALICE, expiration_date=iso(1))
    assert food["days_remaining"] == 0
    assert client.get("/api/dashboard/summary", headers=ALICE).json()["today"] == iso(1)
