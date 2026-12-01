from __future__ import annotations

from dataclasses import asdict
from datetime import date
from enum import StrEnum

from pydantic import BaseModel

from app.schemas.food import FoodOut
from app.services.analytics_service import (
    DailyImpact,
    InventorySummary,
    PeriodTotals,
    SavingsEstimate,
)

SAVINGS_NOTE = (
    "Estimate based only on prices you entered. An item counts as saved when it was "
    "eaten on or before its date. No currency conversion is applied."
)


class ImpactPeriod(StrEnum):
    WEEK = "week"
    MONTH = "month"


class InventorySummaryOut(BaseModel):
    active_count: int
    expired_count: int
    approaching_count: int
    unknown_date_count: int
    consumed_count: int
    wasted_count: int
    waste_rate: float | None

    @classmethod
    def build(cls, summary: InventorySummary) -> InventorySummaryOut:
        return cls(**asdict(summary))


class SavingsOut(BaseModel):
    currency: str
    saved_value: float
    saved_count: int
    unvalued_saved_count: int
    consumed_late_count: int
    consumed_undated_count: int
    wasted_value: float
    wasted_count: int
    unvalued_wasted_count: int
    is_estimate: bool
    note: str = SAVINGS_NOTE

    @classmethod
    def build(cls, s: SavingsEstimate) -> SavingsOut:
        data = asdict(s)
        data["saved_value"] = float(s.saved_value)
        data["wasted_value"] = float(s.wasted_value)
        return cls(**data)


class DashboardSummaryOut(BaseModel):
    display_name: str | None
    today: date
    timezone: str
    summary: InventorySummaryOut
    eat_first: list[FoodOut]  # 0-3 days left, most urgent first
    needs_decision: list[FoodOut]  # past their date: discard / mark wasted
    coming_up: list[FoodOut]  # 4-7 days left
    recently_added: list[FoodOut]
    savings: SavingsOut
    unread_notifications: int


class DailyImpactOut(BaseModel):
    day: date
    consumed_count: int
    wasted_count: int
    saved_value: float
    wasted_value: float

    @classmethod
    def build(cls, d: DailyImpact) -> DailyImpactOut:
        return cls(
            day=d.day,
            consumed_count=d.consumed_count,
            wasted_count=d.wasted_count,
            saved_value=float(d.saved_value),
            wasted_value=float(d.wasted_value),
        )


class PeriodTotalsOut(BaseModel):
    consumed_count: int
    wasted_count: int
    saved_value: float
    wasted_value: float

    @classmethod
    def build(cls, t: PeriodTotals) -> PeriodTotalsOut:
        return cls(
            consumed_count=t.consumed_count,
            wasted_count=t.wasted_count,
            saved_value=float(t.saved_value),
            wasted_value=float(t.wasted_value),
        )


class ImpactOut(BaseModel):
    period: ImpactPeriod
    start: date
    end: date
    currency: str
    timeline: list[DailyImpactOut]
    period_totals: PeriodTotalsOut
    all_time: SavingsOut
    summary: InventorySummaryOut
