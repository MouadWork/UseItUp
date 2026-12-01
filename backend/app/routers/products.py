from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Path

from app.dependencies import CurrentUser, get_product_lookup
from app.schemas.product import ProductOut
from app.services.product_lookup import ProductLookup

router = APIRouter(prefix="/api/products", tags=["products"])


@router.get(
    "/barcode/{barcode}",
    response_model=ProductOut,
    summary="Look up a barcode in Open Food Facts",
    responses={404: {"description": "Product not found"}, 503: {"description": "Lookup unavailable"}},
)
def lookup_barcode(
    _user: CurrentUser,  # signed-in users only, so the API is not an open proxy
    barcode: Annotated[str, Path(pattern=r"^\d{6,14}$", description="EAN/UPC digits")],
    lookup: Annotated[ProductLookup, Depends(get_product_lookup)],
) -> ProductOut:
    return ProductOut.build(lookup.lookup(barcode))
