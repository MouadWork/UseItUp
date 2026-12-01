"""Profile / settings for the signed-in user.

Registration, login and logout happen in the frontend with Firebase
Authentication; the backend only verifies the resulting ID token
(see app/dependencies.py).
"""

from __future__ import annotations

from fastapi import APIRouter

from app.dependencies import Context
from app.schemas.user import ProfileOut, ProfileUpdate
from app.services import user_service

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("/me", response_model=ProfileOut, summary="Get my profile (created on first call)")
def get_me(ctx: Context) -> ProfileOut:
    return ProfileOut.from_profile(ctx.profile)


@router.patch("/me", response_model=ProfileOut, summary="Update my name, time zone or currency")
def update_me(ctx: Context, payload: ProfileUpdate) -> ProfileOut:
    profile = user_service.update_profile(ctx.repos.users, ctx.profile, payload, ctx.now)
    return ProfileOut.from_profile(profile)
