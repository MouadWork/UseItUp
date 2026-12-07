"""Application errors and a single, consistent JSON error format.

Every error response looks like:

    {"error": {"code": "not_found", "message": "Food item not found.", "details": [...]}}
"""

from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from google.auth.exceptions import DefaultCredentialsError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.firebase import FirebaseNotConfigured

logger = logging.getLogger("useitup")


class AppError(Exception):
    status_code = 400
    code = "bad_request"

    def __init__(self, message: str, *, code: str | None = None) -> None:
        super().__init__(message)
        self.message = message
        if code:
            self.code = code


class AuthError(AppError):
    status_code = 401
    code = "unauthorized"


class NotFoundError(AppError):
    status_code = 404
    code = "not_found"


class ConflictError(AppError):
    status_code = 409
    code = "conflict"


class InvalidDataError(AppError):
    status_code = 422
    code = "validation_error"


class ServiceUnavailableError(AppError):
    status_code = 503
    code = "service_unavailable"


def error_response(
    status_code: int, code: str, message: str, details: list[dict[str, Any]] | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    body: dict[str, Any] = {"code": code, "message": message}
    if details:
        body["details"] = details
    # Errors are never cacheable either (this also covers 500s, which are
    # produced outside the app's no-store middleware).
    return JSONResponse({"error": body}, status_code=status_code, headers={"Cache-Control": "no-store", **(headers or {})})


_HTTP_CODES = {401: "unauthorized", 403: "forbidden", 404: "not_found", 405: "method_not_allowed"}


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(_: Request, exc: AppError) -> JSONResponse:
        headers = {"WWW-Authenticate": "Bearer"} if exc.status_code == 401 else None
        return error_response(exc.status_code, exc.code, exc.message, headers=headers)

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        details = []
        for err in exc.errors():
            loc = [str(part) for part in err.get("loc", ()) if part not in ("body", "query", "path")]
            message = str(err.get("msg", "Invalid value")).removeprefix("Value error, ")
            details.append({"field": ".".join(loc) or None, "message": message})
        return error_response(422, "validation_error", "Some fields are invalid.", details)

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        code = _HTTP_CODES.get(exc.status_code, "http_error")
        return error_response(exc.status_code, code, str(exc.detail), headers=exc.headers)

    @app.exception_handler(FirebaseNotConfigured)
    async def _firebase_missing(_: Request, exc: FirebaseNotConfigured) -> JSONResponse:
        logger.error("Firebase is not configured: %s", exc)
        return error_response(
            503, "firebase_not_configured", "The server is not connected to Firebase yet."
        )

    @app.exception_handler(DefaultCredentialsError)
    async def _no_google_identity(_: Request, exc: DefaultCredentialsError) -> JSONResponse:
        # Cloud Run's service identity (Application Default Credentials) is unavailable.
        logger.error("Application Default Credentials unavailable: %s", exc)
        return error_response(
            503, "firebase_not_configured", "The server is not connected to Firebase yet."
        )

    @app.exception_handler(Exception)
    async def _unexpected(_: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unexpected error", exc_info=exc)
        return error_response(500, "internal_error", "Something went wrong. Please try again.")
