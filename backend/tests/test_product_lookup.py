"""Open Food Facts client, tested with a fake HTTP transport (no real network)."""

import httpx
import pytest

from app.models.food import FoodCategory
from app.services.product_lookup import (
    OpenFoodFactsClient,
    ProductLookupUnavailable,
    ProductNotFound,
    map_category,
    parse_product,
)

BARCODE = "3017620422003"


def make_client(handler) -> OpenFoodFactsClient:
    return OpenFoodFactsClient(
        base_url="https://off.test",
        timeout_seconds=1,
        user_agent="UseItUp-test",
        transport=httpx.MockTransport(handler),
    )


def test_successful_lookup_sends_user_agent_and_parses():
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["ua"] = request.headers["User-Agent"]
        return httpx.Response(
            200,
            json={
                "status": 1,
                "product": {
                    "product_name": "  Hazelnut spread ",
                    "brands": "Brand A, Brand B",
                    "quantity": "400 g",
                    "categories_tags": ["en:spreads", "en:sweet-spreads"],
                    "image_front_url": "https://images.openfoodfacts.org/x.jpg",
                },
            },
        )

    info = make_client(handler).lookup(BARCODE)
    assert seen["url"].startswith(f"https://off.test/api/v2/product/{BARCODE}.json")
    assert seen["ua"] == "UseItUp-test"
    assert info.name == "Hazelnut spread"
    assert info.brand == "Brand A"
    assert info.category is FoodCategory.CONDIMENTS
    assert info.quantity_text == "400 g"
    assert info.image_url == "https://images.openfoodfacts.org/x.jpg"


@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(404, json={"status": 0}),
        httpx.Response(200, json={"status": 0, "status_verbose": "product not found"}),
        httpx.Response(200, json={"status": 1}),
    ],
)
def test_not_found(response):
    with pytest.raises(ProductNotFound):
        make_client(lambda r: response).lookup(BARCODE)


@pytest.mark.parametrize(
    "response",
    [httpx.Response(500), httpx.Response(429), httpx.Response(200, text="<html>"), httpx.Response(200, json=[1])],
)
def test_upstream_problems_are_unavailable(response):
    with pytest.raises(ProductLookupUnavailable):
        make_client(lambda r: response).lookup(BARCODE)


def test_network_timeout_is_unavailable():
    def handler(request):
        raise httpx.ConnectTimeout("timeout", request=request)

    with pytest.raises(ProductLookupUnavailable):
        make_client(handler).lookup(BARCODE)


def test_parse_handles_missing_fields():
    info = parse_product(BARCODE, {"image_url": "http://insecure.example/x.jpg"})
    assert info.name is None
    assert info.brand is None
    assert info.category is None
    assert info.image_url is None  # only https images are accepted


def test_parse_falls_back_to_other_name_fields_and_truncates():
    assert parse_product(BARCODE, {"product_name": "", "generic_name": "Milk"}).name == "Milk"
    assert len(parse_product(BARCODE, {"product_name": "x" * 500}).name) == 120


@pytest.mark.parametrize(
    ("tags", "expected"),
    [
        (["en:plant-based-foods", "en:fruits", "en:fruit-juices"], FoodCategory.BEVERAGES),
        (["en:dairies", "en:yogurts"], FoodCategory.DAIRY),
        (["en:meats", "en:poultries"], FoodCategory.MEAT),
        (["en:fresh-vegetables"], FoodCategory.VEGETABLES),
        (["en:something-unknown"], None),
        (None, None),
    ],
)
def test_map_category(tags, expected):
    assert map_category(tags) is expected
