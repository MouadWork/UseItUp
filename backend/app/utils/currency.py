"""Supported display currencies.

UseItUp does NOT convert between currencies. A user's prices are entered in
their profile currency and all estimates are reported in that same currency.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal


@dataclass(frozen=True)
class Currency:
    code: str  # ISO 4217
    name: str
    symbol: str
    decimals: int = 2


DEFAULT_CURRENCY = "USD"

_CURRENCIES: tuple[Currency, ...] = (
    Currency("USD", "US Dollar", "$"),
    Currency("EUR", "Euro", "€"),
    Currency("GBP", "British Pound", "£"),
    Currency("MAD", "Moroccan Dirham", "DH"),
    Currency("CAD", "Canadian Dollar", "CA$"),
    Currency("AUD", "Australian Dollar", "A$"),
    Currency("NZD", "New Zealand Dollar", "NZ$"),
    Currency("CHF", "Swiss Franc", "CHF"),
    Currency("SEK", "Swedish Krona", "kr"),
    Currency("NOK", "Norwegian Krone", "kr"),
    Currency("JPY", "Japanese Yen", "¥", 0),
    Currency("CNY", "Chinese Yuan", "CN¥"),
    Currency("KRW", "South Korean Won", "₩", 0),
    Currency("INR", "Indian Rupee", "₹"),
    Currency("PKR", "Pakistani Rupee", "Rs"),
    Currency("IDR", "Indonesian Rupiah", "Rp"),
    Currency("PHP", "Philippine Peso", "₱"),
    Currency("SGD", "Singapore Dollar", "S$"),
    Currency("TRY", "Turkish Lira", "₺"),
    Currency("AED", "UAE Dirham", "AED"),
    Currency("SAR", "Saudi Riyal", "SAR"),
    Currency("EGP", "Egyptian Pound", "E£"),
    Currency("DZD", "Algerian Dinar", "DA"),
    Currency("TND", "Tunisian Dinar", "DT", 3),
    Currency("NGN", "Nigerian Naira", "₦"),
    Currency("KES", "Kenyan Shilling", "KSh"),
    Currency("ZAR", "South African Rand", "R"),
    Currency("BRL", "Brazilian Real", "R$"),
    Currency("MXN", "Mexican Peso", "MX$"),
)

SUPPORTED_CURRENCIES: dict[str, Currency] = {c.code: c for c in _CURRENCIES}


def is_supported_currency(code: object) -> bool:
    return isinstance(code, str) and code.upper() in SUPPORTED_CURRENCIES


def get_currency(code: str) -> Currency:
    try:
        return SUPPORTED_CURRENCIES[code.upper()]
    except KeyError:
        raise ValueError(f"Unsupported currency: {code!r}") from None


def quantize_money(amount: Decimal, code: str) -> Decimal:
    """Round ``amount`` to the currency's minor unit (e.g. 2 for USD, 0 for JPY)."""
    exponent = Decimal(1).scaleb(-get_currency(code).decimals)
    return amount.quantize(exponent, rounding=ROUND_HALF_UP)
