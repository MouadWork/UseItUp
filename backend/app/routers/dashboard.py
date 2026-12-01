from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter

from app.dependencies import Context
from app.models.food import FoodStatus
from app.schemas.dashboard import (
    DailyImpactOut,
    DashboardSummaryOut,
    ImpactOut,
    ImpactPeriod,
    InventorySummaryOut,
    PeriodTotalsOut,
    SavingsOut,
)
from app.schemas.food import FoodOut
from app.services import analytics_service as analytics
from app.services import notification_service
from app.services.priority_service import (
    PriorityLevel,
    RankedFood,
    assess,
    eat_first,
    needs_decision,
    rank_active_foods,
)

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])

SECTION_LIMIT = 5


@router.get("/summary", response_model=DashboardSummaryOut, summary="Home dashboard data")
def dashboard_summary(ctx: Context) -> DashboardSummaryOut:
    foods = ctx.repos.foods.list(ctx.uid)
    notifications = notification_service.sync_notifications(
        ctx.repos.notifications, ctx.uid, foods, ctx.today, ctx.now
    )
    ranked = rank_active_foods(foods, ctx.today)
    coming_up = [r for r in ranked if r.assessment.priority is PriorityLevel.NORMAL]
    recent = sorted(
        (f for f in foods if f.status == FoodStatus.ACTIVE), key=lambda f: f.created_at, reverse=True
    )

    def out(items: list[RankedFood]) -> list[FoodOut]:
        return [FoodOut.from_ranked(r) for r in items[:SECTION_LIMIT]]

    return DashboardSummaryOut(
        display_name=ctx.profile.display_name,
        today=ctx.today,
        timezone=ctx.profile.timezone,
        summary=InventorySummaryOut.build(analytics.summarize_inventory(foods, ctx.today)),
        eat_first=out(eat_first(foods, ctx.today)),
        needs_decision=out(needs_decision(foods, ctx.today)),
        coming_up=out(coming_up),
        recently_added=out([RankedFood(f, assess(f, ctx.today)) for f in recent]),
        savings=SavingsOut.build(analytics.estimate_savings(foods, ctx.zone, ctx.profile.currency)),
        unread_notifications=sum(not n.read for n in notifications),
    )


@router.get("/impact", response_model=ImpactOut, summary="Impact statistics and chart data")
def dashboard_impact(ctx: Context, period: ImpactPeriod = ImpactPeriod.WEEK) -> ImpactOut:
    foods = ctx.repos.foods.list(ctx.uid)
    currency = ctx.profile.currency
    days = analytics.PERIOD_DAYS[period.value]
    timeline = analytics.build_daily_timeline(foods, ctx.zone, ctx.today, days, currency)
    return ImpactOut(
        period=period,
        start=ctx.today - timedelta(days=days - 1),
        end=ctx.today,
        currency=currency,
        timeline=[DailyImpactOut.build(d) for d in timeline],
        period_totals=PeriodTotalsOut.build(analytics.total_timeline(timeline)),
        all_time=SavingsOut.build(analytics.estimate_savings(foods, ctx.zone, currency)),
        summary=InventorySummaryOut.build(analytics.summarize_inventory(foods, ctx.today)),
    )
