"""API test setup: fake Firebase auth, in-memory storage, fixed clock, fake barcode lookup.

No Firebase credentials or network access are needed.
"""

from __future__ import annotations

from collections.abc import Iterator
from datetime import datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.dependencies import get_now, get_product_lookup, get_repositories, get_token_verifier
from app.main import create_app
from app.models.food import FoodCategory
from app.repositories.base import Repositories
from app.repositories.memory import build_memory_repositories
from app.security import AuthenticatedUser, InvalidTokenError
from app.services.product_lookup import ProductInfo, ProductNotFound
from tests.conftest import NOW, TODAY

USERS = {
    "token-alice": AuthenticatedUser(uid="user-alice", email="alice@example.com", name="Alice"),
    "token-bob": AuthenticatedUser(uid="user-bob", email="bob@example.com", name="Bob"),
}
ALICE = {"Authorization": "Bearer token-alice"}
BOB = {"Authorization": "Bearer token-bob"}


class FakeTokenVerifier:
    def verify(self, token: str) -> AuthenticatedUser:
        try:
            return USERS[token]
        except KeyError:
            raise InvalidTokenError("unknown token") from None


class FakeProductLookup:
    PRODUCTS = {
        "3017620422003": ProductInfo(
            barcode="3017620422003",
            name="Hazelnut spread",
            brand="Demo Brand",
            category=FoodCategory.CONDIMENTS,
            image_url="https://images.example.org/spread.jpg",
            quantity_text="400 g",
        )
    }

    def lookup(self, barcode: str) -> ProductInfo:
        try:
            return self.PRODUCTS[barcode]
        except KeyError:
            raise ProductNotFound() from None


class Clock:
    def __init__(self) -> None:
        self.now: datetime = NOW

    def advance(self, **kwargs: Any) -> None:
        self.now += timedelta(**kwargs)


@pytest.fixture
def repos() -> Repositories:
    return build_memory_repositories()


@pytest.fixture
def clock() -> Clock:
    return Clock()


@pytest.fixture
def client(repos: Repositories, clock: Clock) -> Iterator[TestClient]:
    app = create_app()
    app.dependency_overrides[get_token_verifier] = FakeTokenVerifier
    app.dependency_overrides[get_repositories] = lambda: repos
    app.dependency_overrides[get_now] = lambda: clock.now
    app.dependency_overrides[get_product_lookup] = FakeProductLookup
    with TestClient(app) as test_client:
        yield test_client


def iso(days: int) -> str:
    """Date string ``days`` from the fixed test TODAY."""
    return (TODAY + timedelta(days=days)).isoformat()


def add_food(client: TestClient, headers: dict[str, str], **fields: Any) -> dict[str, Any]:
    payload = {"name": "Milk", **fields}
    response = client.post("/api/foods", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()
