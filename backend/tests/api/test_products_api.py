from tests.api.conftest import ALICE


def test_lookup_found(client):
    response = client.get("/api/products/barcode/3017620422003", headers=ALICE)
    assert response.status_code == 200
    body = response.json()
    assert body["name"] == "Hazelnut spread"
    assert body["category"] == "condiments"
    assert body["source"] == "Open Food Facts"
    assert "expiration_date" not in body and "price" not in body


def test_lookup_not_found_allows_manual_entry(client):
    response = client.get("/api/products/barcode/0000000000000", headers=ALICE)
    assert response.status_code == 404
    error = response.json()["error"]
    assert error["code"] == "product_not_found"
    assert "manually" in error["message"]


def test_lookup_rejects_invalid_barcode(client):
    for code in ("abc123", "123", "1" * 20):
        assert client.get(f"/api/products/barcode/{code}", headers=ALICE).status_code == 422
