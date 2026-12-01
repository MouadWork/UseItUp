"""Barcode lookup via the Open Food Facts API.

Open Food Facts provides product name, brand, categories and images.
It never provides expiration dates or prices: the user always enters those.
If a product is not found, or the service is unavailable, the user can
still enter everything manually.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Protocol

import httpx

from app.errors import NotFoundError, ServiceUnavailableError
from app.models.food import FoodCategory
from app.schemas.food import NAME_MAX_LENGTH

_FIELDS = "code,product_name,product_name_en,generic_name,brands,quantity,categories_tags,image_front_url,image_url"

# Checked in order: the first matching tag wins (e.g. fruit juice -> beverages, not fruits).
_CATEGORY_TAGS: list[tuple[FoodCategory, set[str]]] = [
    (FoodCategory.BEVERAGES, {"en:beverages", "en:drinks", "en:waters", "en:juices", "en:fruit-juices", "en:sodas"}),
    (FoodCategory.FROZEN, {"en:frozen-foods"}),
    (FoodCategory.CANNED, {"en:canned-foods"}),
    (FoodCategory.PREPARED, {"en:meals", "en:prepared-meals", "en:pizzas", "en:sandwiches"}),
    (FoodCategory.DAIRY, {"en:dairies", "en:milks", "en:cheeses", "en:yogurts", "en:butters", "en:creams"}),
    (FoodCategory.EGGS, {"en:eggs"}),
    (FoodCategory.FISH, {"en:fishes", "en:seafood", "en:fish-and-seafood"}),
    (FoodCategory.MEAT, {"en:meats", "en:poultries", "en:sausages", "en:hams", "en:prepared-meats"}),
    (FoodCategory.BAKERY, {"en:breads", "en:pastries", "en:viennoiseries", "en:cakes"}),
    (FoodCategory.SNACKS, {"en:snacks", "en:sweet-snacks", "en:salty-snacks", "en:biscuits", "en:chocolates", "en:confectioneries"}),
    (FoodCategory.GRAINS, {"en:cereals-and-potatoes", "en:pastas", "en:rices", "en:breakfast-cereals", "en:cereals-and-their-products"}),
    (FoodCategory.CONDIMENTS, {"en:condiments", "en:sauces", "en:spreads", "en:spices"}),
    (FoodCategory.FRUITS, {"en:fruits", "en:fresh-fruits"}),
    (FoodCategory.VEGETABLES, {"en:vegetables", "en:fresh-vegetables", "en:legumes"}),
]


@dataclass(frozen=True)
class ProductInfo:
    barcode: str
    name: str | None
    brand: str | None
    category: FoodCategory | None
    image_url: str | None
    quantity_text: str | None  # e.g. "500 g" as printed on the pack


class ProductNotFound(NotFoundError):
    code = "product_not_found"

    def __init__(self) -> None:
        super().__init__("Product not found in Open Food Facts. You can enter it manually.")


class ProductLookupUnavailable(ServiceUnavailableError):
    code = "product_lookup_unavailable"

    def __init__(self) -> None:
        super().__init__("Product lookup is temporarily unavailable. You can enter it manually.")


class ProductLookup(Protocol):
    def lookup(self, barcode: str) -> ProductInfo: ...


def _text(value: Any) -> str | None:
    return value.strip() if isinstance(value, str) and value.strip() else None


def map_category(tags: Any) -> FoodCategory | None:
    if not isinstance(tags, list):
        return None
    tag_set = {t for t in tags if isinstance(t, str)}
    for category, known in _CATEGORY_TAGS:
        if tag_set & known:
            return category
    return None


def parse_product(barcode: str, product: dict[str, Any]) -> ProductInfo:
    name = _text(product.get("product_name")) or _text(product.get("product_name_en")) or _text(
        product.get("generic_name")
    )
    brands = _text(product.get("brands"))
    image = _text(product.get("image_front_url")) or _text(product.get("image_url"))
    return ProductInfo(
        barcode=barcode,
        name=name[:NAME_MAX_LENGTH] if name else None,
        brand=brands.split(",")[0].strip() if brands else None,
        category=map_category(product.get("categories_tags")),
        image_url=image if image and image.startswith("https://") else None,
        quantity_text=_text(product.get("quantity")),
    )


class OpenFoodFactsClient:
    def __init__(
        self,
        base_url: str,
        timeout_seconds: float,
        user_agent: str,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._timeout = timeout_seconds
        self._headers = {"User-Agent": user_agent, "Accept": "application/json"}
        self._transport = transport

    def lookup(self, barcode: str) -> ProductInfo:
        url = f"{self._base_url}/api/v2/product/{barcode}.json"
        try:
            with httpx.Client(
                timeout=self._timeout, headers=self._headers, transport=self._transport
            ) as client:
                response = client.get(url, params={"fields": _FIELDS})
        except httpx.HTTPError as exc:
            raise ProductLookupUnavailable() from exc

        if response.status_code == 404:
            raise ProductNotFound()
        if response.status_code >= 400:
            raise ProductLookupUnavailable()
        try:
            payload = response.json()
        except ValueError as exc:
            raise ProductLookupUnavailable() from exc

        if not isinstance(payload, dict):
            raise ProductLookupUnavailable()
        product = payload.get("product")
        if payload.get("status") != 1 or not isinstance(product, dict):
            raise ProductNotFound()
        return parse_product(barcode, product)
