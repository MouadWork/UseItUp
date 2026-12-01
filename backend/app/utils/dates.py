"""Time-zone aware date helpers.

"Days remaining" must be computed against the *user's* local calendar date,
not the server's, otherwise items flip priority at the wrong moment.
"""

from __future__ import annotations

from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

DEFAULT_TIMEZONE = "UTC"


def is_valid_timezone(name: object) -> bool:
    if not isinstance(name, str) or not name.strip():
        return False
    try:
        ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError, OSError):
        return False
    return True


def get_zone(name: str | None) -> ZoneInfo:
    """Return the IANA zone for ``name``, falling back to UTC if invalid/missing."""
    if name and is_valid_timezone(name):
        return ZoneInfo(name)
    return ZoneInfo(DEFAULT_TIMEZONE)


def utc_now() -> datetime:
    return datetime.now(UTC)


def today_in(zone: ZoneInfo, now: datetime | None = None) -> date:
    """The current calendar date in ``zone``."""
    return local_date(now or utc_now(), zone)


def local_date(moment: datetime, zone: ZoneInfo) -> date:
    """Calendar date of ``moment`` in ``zone``. Naive datetimes are treated as UTC."""
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=UTC)
    return moment.astimezone(zone).date()
