"""UseItUp API entry point.

Run locally from the backend folder:
    .venv\\Scripts\\python -m uvicorn app.main:app --reload
Interactive docs: http://127.0.0.1:8000/docs
"""

from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.errors import register_exception_handlers
from app.routers import dashboard, foods, meta, notifications, products, users


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        description="Food inventory, Eat First priorities, expiration reminders and impact analytics.",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )
    register_exception_handlers(app)

    @app.middleware("http")
    async def no_store_api_responses(request: Request, call_next):
        # API responses contain private, per-user data. In production they pass
        # through Firebase Hosting's CDN (the /api/** rewrite), so tell every
        # cache explicitly never to store them.
        response = await call_next(request)
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    for module in (meta, users, foods, dashboard, notifications, products):
        app.include_router(module.router)
    return app


app = create_app()
