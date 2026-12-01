"""Public endpoints that need no sign-in."""

from __future__ import annotations

from dataclasses import asdict

from fastapi import APIRouter

from app.schemas.user import CurrencyOut
from app.utils.currency import SUPPORTED_CURRENCIES

router = APIRouter(prefix="/api", tags=["meta"])


@router.get("/health", summary="Health check")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/currencies", response_model=list[CurrencyOut], summary="Supported currencies")
def currencies() -> list[CurrencyOut]:
    return [CurrencyOut(**asdict(c)) for c in SUPPORTED_CURRENCIES.values()]
