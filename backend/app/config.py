"""Application settings, read from environment variables or backend/.env."""

from __future__ import annotations

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "UseItUp API"
    environment: str = "development"

    # Comma-separated list of frontend origins allowed to call the API.
    cors_origins: str = "http://localhost:5173,https://localhost:5173"

    # Path to the Firebase service-account JSON file. Never commit this file.
    firebase_credentials_path: str | None = None
    firebase_project_id: str | None = None

    open_food_facts_url: str = "https://world.openfoodfacts.org"
    open_food_facts_timeout_seconds: float = 6.0
    # Open Food Facts asks API clients to identify themselves.
    http_user_agent: str = "UseItUp/0.1 (GenHacks 2026 student project)"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
