from __future__ import annotations

from dataclasses import asdict

from pydantic import BaseModel

from app.models.food import FoodCategory
from app.services.product_lookup import ProductInfo


class ProductOut(BaseModel):
    """Pre-fill data for the Add Food form. Expiration date and price are never included."""

    barcode: str
    name: str | None
    brand: str | None
    category: FoodCategory | None
    image_url: str | None
    quantity_text: str | None
    source: str = "Open Food Facts"

    @classmethod
    def build(cls, info: ProductInfo) -> ProductOut:
        return cls(**asdict(info))
