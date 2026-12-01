from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Query, Response, status

from app.dependencies import Context
from app.models.food import DisplayStatus, FoodCategory
from app.schemas.food import FoodCreate, FoodListOut, FoodOut, FoodUpdate
from app.services import food_service
from app.services.priority_service import PriorityLevel, RankedFood, assess

router = APIRouter(prefix="/api/foods", tags=["foods"])


def _out(ctx: Context, food) -> FoodOut:
    return FoodOut.from_ranked(RankedFood(food, assess(food, ctx.today)))


@router.get("", response_model=FoodListOut, summary="List, search and filter my food items")
def list_foods(
    ctx: Context,
    q: Annotated[str | None, Query(max_length=120, description="Search by name or barcode")] = None,
    category: FoodCategory | None = None,
    status_: Annotated[DisplayStatus | None, Query(alias="status")] = None,
    priority: PriorityLevel | None = None,
) -> FoodListOut:
    filters = food_service.FoodFilters(q=q, category=category, status=status_, priority=priority)
    items = [FoodOut.from_ranked(r) for r in food_service.list_foods(ctx.repos.foods, ctx.uid, ctx.today, filters)]
    return FoodListOut(items=items, total=len(items))


@router.post("", response_model=FoodOut, status_code=status.HTTP_201_CREATED, summary="Add a food item")
def create_food(ctx: Context, payload: FoodCreate) -> FoodOut:
    return _out(ctx, food_service.create_food(ctx.repos.foods, ctx.uid, payload, ctx.now))


@router.get("/{food_id}", response_model=FoodOut, summary="Get one food item")
def get_food(ctx: Context, food_id: str) -> FoodOut:
    return _out(ctx, food_service.get_food(ctx.repos.foods, ctx.uid, food_id))


@router.patch("/{food_id}", response_model=FoodOut, summary="Edit a food item")
def update_food(ctx: Context, food_id: str, payload: FoodUpdate) -> FoodOut:
    return _out(ctx, food_service.update_food(ctx.repos.foods, ctx.uid, food_id, payload, ctx.now))


@router.delete("/{food_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete a food item")
def delete_food(ctx: Context, food_id: str) -> Response:
    food_service.delete_food(ctx.repos.foods, ctx.uid, food_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{food_id}/consume", response_model=FoodOut, summary="Mark a food item as consumed")
def consume_food(ctx: Context, food_id: str) -> FoodOut:
    return _out(ctx, food_service.consume_food(ctx.repos.foods, ctx.uid, food_id, ctx.now))


@router.post("/{food_id}/waste", response_model=FoodOut, summary="Mark a food item as wasted")
def waste_food(ctx: Context, food_id: str) -> FoodOut:
    return _out(ctx, food_service.waste_food(ctx.repos.foods, ctx.uid, food_id, ctx.now))
