"""Real Firebase smoke test for the UseItUp backend.

Checks, against the REAL Firebase project configured in backend/.env:
  1. Firebase Admin SDK initialises with the service-account key.
  2. Firestore write / read / delete through the production repository code.
  3. Firestore security rules deny direct client access.
  4. Real Firebase ID tokens are verified by the API; bad tokens get 401.
  5. The demo flow works end to end through the real API + Firestore.
  6. User A cannot read User B's data.

Temporary users (smoke-*@example.com) and all of their data are deleted at
the end, even if a check fails. Secrets and tokens are never printed.

Run from the backend folder:
    .venv\\Scripts\\python scripts\\firebase_smoke_test.py
The Web API key is read from FIREBASE_WEB_API_KEY or ../frontend/.env.
"""

from __future__ import annotations

import os
import secrets
import sys
import warnings
from datetime import timedelta
from pathlib import Path
from typing import Any

import httpx

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))
os.chdir(BACKEND_DIR)  # so pydantic-settings finds backend/.env
warnings.filterwarnings("ignore", message="Using `httpx` with `starlette.testclient`")

from fastapi.testclient import TestClient  # noqa: E402
from firebase_admin import auth  # noqa: E402

from app.config import get_settings  # noqa: E402
from app.firebase import get_firebase_app, get_firestore_client  # noqa: E402
from app.main import create_app  # noqa: E402
from app.models.food import Food  # noqa: E402
from app.repositories.firestore import build_firestore_repositories  # noqa: E402
from app.utils.dates import utc_now  # noqa: E402

IDENTITY_URL = "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword"
FIRESTORE_REST = "https://firestore.googleapis.com/v1/projects/{project}/databases/(default)/documents"

results: list[tuple[str, bool, str]] = []


def check(label: str, passed: bool, info: str = "") -> bool:
    results.append((label, bool(passed), info))
    print(f"[{'PASS' if passed else 'FAIL'}] {label}{(' - ' + info) if info else ''}")
    return bool(passed)


def web_api_key() -> str:
    key = os.environ.get("FIREBASE_WEB_API_KEY", "")
    env_file = BACKEND_DIR.parent / "frontend" / ".env"
    if not key and env_file.is_file():
        for line in env_file.read_text(encoding="utf-8-sig").splitlines():
            if line.strip().startswith("VITE_FIREBASE_API_KEY="):
                key = line.split("=", 1)[1].strip().strip('"').strip("'")
    if not key:
        sys.exit("Web API key not found (FIREBASE_WEB_API_KEY or frontend/.env).")
    return key


class TempUser:
    """A throwaway Firebase Auth user that signs in with a real password."""

    def __init__(self, label: str, api_key: str) -> None:
        self.email = f"smoke-{label}-{secrets.token_hex(4)}@example.com"
        password = secrets.token_urlsafe(24)
        self.uid = auth.create_user(email=self.email, password=password, display_name=f"Smoke {label}").uid
        response = httpx.post(
            IDENTITY_URL,
            params={"key": api_key},
            json={"email": self.email, "password": password, "returnSecureToken": True},
            timeout=15,
        )
        if response.status_code != 200:
            reason = response.json().get("error", {}).get("message", response.status_code)
            raise RuntimeError(f"Sign-in failed ({reason}). Is Email/Password sign-in enabled?")
        self.token = response.json()["idToken"]

    @property
    def headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.token}"}


def cleanup(db: Any, users: list[TempUser], extra_uids: list[str]) -> None:
    for uid in [u.uid for u in users] + extra_uids:
        try:
            db.recursive_delete(db.collection("users").document(uid))
        except Exception as exc:  # noqa: BLE001
            print(f"  cleanup: Firestore data for a temp user not deleted ({type(exc).__name__})")
    for user in users:
        try:
            auth.delete_user(user.uid)
        except Exception as exc:  # noqa: BLE001
            print(f"  cleanup: temp auth user not deleted ({type(exc).__name__})")
    leftover = [uid for uid in [u.uid for u in users] + extra_uids
                if db.collection("users").document(uid).get().exists
                or list(db.collection("users").document(uid).collection("foods").limit(1).stream())]
    check("cleanup removed all temporary data and users", not leftover)


def main() -> int:
    settings = get_settings()
    api_key = web_api_key()
    project = settings.firebase_project_id
    print(f"Project: {project}\n")

    # 1. Admin SDK -----------------------------------------------------------------
    app = get_firebase_app()
    check("Admin SDK initialised", app.project_id == project, f"project_id={app.project_id}")
    db = get_firestore_client()
    repos = build_firestore_repositories(db)

    users: list[TempUser] = []
    repo_uid = f"smoke-repo-{secrets.token_hex(4)}"
    try:
        # 2. Firestore through the production repository ----------------------------
        now = utc_now()
        food = Food(id=repos.foods.new_id(repo_uid), name="Smoke milk", created_at=now, updated_at=now,
                    expiration_date=now.date() + timedelta(days=2), price="1.99")
        repos.foods.save(repo_uid, food)
        loaded = repos.foods.get(repo_uid, food.id)
        check("Firestore write + read via repository", loaded == food)
        raw = db.collection("users").document(repo_uid).collection("foods").document(food.id).get().to_dict()
        check("stored document format (date string, number price, timestamp)",
              isinstance(raw["expiration_date"], str) and raw["price"] == 1.99
              and hasattr(raw["created_at"], "tzinfo"))
        check("Firestore delete via repository",
              repos.foods.delete(repo_uid, food.id) and repos.foods.get(repo_uid, food.id) is None)

        # 3. Security rules: direct client access is denied ---------------------------
        alice = TempUser("alice", api_key)
        bob = TempUser("bob", api_key)
        users += [alice, bob]
        check("real sign-in returned Firebase ID tokens", bool(alice.token and bob.token), "(tokens not shown)")

        url = f"{FIRESTORE_REST.format(project=project)}/users/{alice.uid}"
        anon = httpx.get(url, params={"key": api_key}, timeout=15)
        signed = httpx.get(url, params={"key": api_key}, headers=alice.headers, timeout=15)
        check("rules deny unauthenticated direct Firestore read", anon.status_code == 403, f"HTTP {anon.status_code}")
        check("rules deny signed-in direct Firestore read (even own data)",
              signed.status_code == 403, f"HTTP {signed.status_code}")

        # 4-6. Real API: real token verification + real Firestore --------------------
        with TestClient(create_app()) as client:
            r = client.get("/api/foods", headers={"Authorization": "Bearer not-a-real-token"})
            check("API rejects a fake token", r.status_code == 401, f"HTTP {r.status_code}")
            tampered = alice.token[:-4] + ("AAAA" if not alice.token.endswith("AAAA") else "BBBB")
            r = client.get("/api/foods", headers={"Authorization": f"Bearer {tampered}"})
            check("API rejects a tampered token", r.status_code == 401, f"HTTP {r.status_code}")

            me = client.get("/api/users/me", headers=alice.headers)
            check("API verifies real token and creates profile",
                  me.status_code == 200 and me.json()["uid"] == alice.uid and me.json()["currency"]["code"] == "USD",
                  f"HTTP {me.status_code}")

            today = client.get("/api/dashboard/summary", headers=alice.headers).json()["today"]

            def iso(days: int) -> str:
                from datetime import date
                return (date.fromisoformat(today) + timedelta(days=days)).isoformat()

            yogurt = client.post("/api/foods", headers=alice.headers,
                                 json={"name": "Yogurt", "price": "2.49", "expiration_date": iso(1)})
            client.post("/api/foods", headers=alice.headers, json={"name": "Pasta", "expiration_date": iso(30)})
            check("create food", yogurt.status_code == 201, f"HTTP {yogurt.status_code}")
            yogurt_id = yogurt.json()["id"]

            summary = client.get("/api/dashboard/summary", headers=alice.headers).json()
            check("Eat First shows the urgent item",
                  [f["name"] for f in summary["eat_first"]] == ["Yogurt"])
            notes = client.get("/api/notifications", headers=alice.headers).json()
            check("reminder created", notes["unread_count"] == 1 and notes["items"][0]["kind"] == "tomorrow")
            again = client.get("/api/notifications", headers=alice.headers).json()
            check("no duplicate reminder on refresh", len(again["items"]) == 1)
            read = client.patch(f"/api/notifications/{notes['items'][0]['id']}/read", headers=alice.headers)
            check("mark reminder read", read.status_code == 200 and read.json()["read"] is True)

            consumed = client.post(f"/api/foods/{yogurt_id}/consume", headers=alice.headers)
            check("consume food", consumed.status_code == 200 and consumed.json()["status"] == "consumed")
            savings = client.get("/api/dashboard/summary", headers=alice.headers).json()["savings"]
            check("savings updated", savings["saved_value"] == 2.49 and savings["is_estimate"] is True,
                  f"saved={savings['saved_value']} {savings['currency']}")
            impact = client.get("/api/dashboard/impact", headers=alice.headers).json()
            check("impact timeline updated", impact["period_totals"]["consumed_count"] == 1)

            # Isolation with two real accounts
            bob_get = client.get(f"/api/foods/{yogurt_id}", headers=bob.headers)
            bob_del = client.delete(f"/api/foods/{yogurt_id}", headers=bob.headers)
            bob_list = client.get("/api/foods", headers=bob.headers).json()
            check("Bob cannot read or delete Alice's item",
                  bob_get.status_code == 404 and bob_del.status_code == 404 and bob_list["total"] == 0)
            check("Alice's item still intact",
                  client.get(f"/api/foods/{yogurt_id}", headers=alice.headers).status_code == 200)
    except Exception as exc:  # noqa: BLE001
        message = str(exc).replace(api_key, "<redacted>")
        for user in users:
            message = message.replace(user.token, "<redacted>")
        check("smoke test ran without errors", False, f"{type(exc).__name__}: {message[:300]}")
    finally:
        cleanup(db, users, [repo_uid])

    failed = [label for label, passed, _ in results if not passed]
    print(f"\n{len(results) - len(failed)}/{len(results)} checks passed.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
