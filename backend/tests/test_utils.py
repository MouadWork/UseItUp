from datetime import UTC, date, datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest

from app.utils.currency import (
    DEFAULT_CURRENCY,
    SUPPORTED_CURRENCIES,
    get_currency,
    is_supported_currency,
    quantize_money,
)
from app.utils.dates import get_zone, is_valid_timezone, local_date, today_in


def test_default_currency_is_usd():
    assert DEFAULT_CURRENCY == "USD"
    assert get_currency("usd").symbol == "$"


@pytest.mark.parametrize(("code", "symbol"), [("EUR", "€"), ("GBP", "£"), ("MAD", "DH"), ("JPY", "¥")])
def test_required_currencies_supported(code, symbol):
    assert is_supported_currency(code)
    assert SUPPORTED_CURRENCIES[code].symbol == symbol


def test_unsupported_currency():
    assert not is_supported_currency("XYZ")
    assert not is_supported_currency(None)
    with pytest.raises(ValueError):
        get_currency("XYZ")


def test_quantize_by_minor_unit():
    assert quantize_money(Decimal("1.005"), "USD") == Decimal("1.01")
    assert quantize_money(Decimal("99.5"), "JPY") == Decimal("100")
    assert quantize_money(Decimal("1.2345"), "TND") == Decimal("1.235")


@pytest.mark.parametrize("name", ["UTC", "Africa/Casablanca", "America/New_York"])
def test_valid_timezones(name):
    assert is_valid_timezone(name)


@pytest.mark.parametrize("name", ["", "   ", "Mars/Olympus", "../etc/passwd", None, 42])
def test_invalid_timezones(name):
    assert not is_valid_timezone(name)
    assert get_zone(name if isinstance(name, str) else None) == ZoneInfo("UTC")


def test_today_in_zone_differs_across_date_line():
    now = datetime(2026, 3, 10, 23, 30, tzinfo=UTC)
    assert today_in(ZoneInfo("UTC"), now) == date(2026, 3, 10)
    assert today_in(ZoneInfo("Asia/Tokyo"), now) == date(2026, 3, 11)


def test_naive_datetime_treated_as_utc():
    assert local_date(datetime(2026, 3, 10, 23, 30), ZoneInfo("Asia/Tokyo")) == date(2026, 3, 11)
