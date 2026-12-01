"""Request validation for the user profile / settings."""

from __future__ import annotations

from dataclasses import asdict
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models.user import UserProfile
from app.utils.currency import get_currency, is_supported_currency
from app.utils.dates import is_valid_timezone


class ProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    display_name: str | None = Field(default=None, min_length=1, max_length=80)
    timezone: str | None = Field(default=None, max_length=64)
    currency: str | None = Field(default=None, min_length=3, max_length=3)

    @field_validator("timezone")
    @classmethod
    def _valid_timezone(cls, value: str | None) -> str | None:
        if value is not None and not is_valid_timezone(value):
            raise ValueError("Unknown time zone. Use an IANA name such as 'Africa/Casablanca'.")
        return value

    @field_validator("currency", mode="before")
    @classmethod
    def _normalize_currency(cls, value: Any) -> Any:
        return value.strip().upper() if isinstance(value, str) else value

    @field_validator("currency")
    @classmethod
    def _supported_currency(cls, value: str | None) -> str | None:
        if value is not None and not is_supported_currency(value):
            raise ValueError("Unsupported currency code.")
        return value

    @model_validator(mode="after")
    def _validate_update(self) -> ProfileUpdate:
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")
        for field in self.model_fields_set:
            if getattr(self, field) is None:
                raise ValueError(f"'{field}' cannot be empty.")
        return self


# --- Responses -------------------------------------------------------------------

CURRENCY_CHANGE_NOTE = (
    "Changing currency does not convert existing prices. "
    "Amounts you already entered are simply shown in the new currency."
)


class CurrencyOut(BaseModel):
    code: str
    name: str
    symbol: str
    decimals: int


class ProfileOut(BaseModel):
    uid: str
    email: str | None
    display_name: str | None
    timezone: str
    currency: CurrencyOut
    currency_note: str = CURRENCY_CHANGE_NOTE
    created_at: datetime

    @classmethod
    def from_profile(cls, profile: UserProfile) -> ProfileOut:
        return cls(
            uid=profile.uid,
            email=profile.email,
            display_name=profile.display_name,
            timezone=profile.timezone,
            currency=CurrencyOut(**asdict(get_currency(profile.currency))),
            created_at=profile.created_at,
        )
