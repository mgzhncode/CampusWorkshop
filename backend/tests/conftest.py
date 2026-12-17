"""Tests run against a SEPARATE PostgreSQL database (TEST_DATABASE_URL, name must end with _test).

The schema is created with the real Alembic migrations, so the migrations are tested too.
"""
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[1]
_env = dotenv_values(ROOT / ".env")

TEST_DB_URL = os.environ.get("TEST_DATABASE_URL") or _env.get("TEST_DATABASE_URL")
if not TEST_DB_URL:
    raise RuntimeError("TEST_DATABASE_URL is not set (see backend/.env.example)")
if not TEST_DB_URL.rsplit("/", 1)[-1].split("?")[0].endswith("_test"):
    raise RuntimeError("Refusing to run tests: the test database name must end with '_test'")

# Must happen BEFORE the app is imported: the app itself will then point to the test DB.
os.environ["DATABASE_URL"] = TEST_DB_URL
os.environ.setdefault("JWT_SECRET", "test-secret-that-is-at-least-32-bytes-long")
os.environ["RATE_LIMIT_ENABLED"] = "false"

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.database import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import User  # noqa: E402
from app.ratelimit import login_limiter, register_limiter  # noqa: E402
from app.security import hash_password  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _schema():
    cfg = Config(str(ROOT / "alembic.ini"))
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")
    yield
    engine.dispose()


@pytest.fixture(autouse=True)
def _clean_db():
    with engine.begin() as conn:
        conn.execute(text("TRUNCATE registrations, workshops, users RESTART IDENTITY CASCADE"))
    login_limiter.reset()
    register_limiter.reset()
    login_limiter.enabled = register_limiter.enabled = False
    yield


@pytest.fixture()
def client():
    return TestClient(app)


@pytest.fixture()
def admin_token(client):
    with SessionLocal() as db:
        db.add(User(name="Admin", email="admin@campus.edu", password_hash=hash_password("admin12345"), role="admin"))
        db.commit()
    r = client.post("/api/auth/login", json={"email": "admin@campus.edu", "password": "admin12345"})
    assert r.status_code == 200
    return r.json()["token"]


def auth(token):
    return {"Authorization": f"Bearer {token}"}


_counter = iter(range(1, 10_000))


@pytest.fixture()
def register_student(client):
    def _make(n=None):
        n = n or next(_counter)
        r = client.post(
            "/api/auth/register",
            json={"name": f"Student {n}", "email": f"s{n}@campus.edu", "password": "secret1234"},
        )
        assert r.status_code == 201, r.text
        return r.json()["token"]

    return _make


def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat()


# A fixed future "base hour" so tests can build adjacent/overlapping workshops precisely.
BASE = (datetime.now(timezone.utc) + timedelta(days=5)).replace(minute=0, second=0, microsecond=0)


@pytest.fixture()
def make_workshop(client, admin_token):
    def _make(capacity=2, start=BASE, hours=2, title="WS"):
        r = client.post(
            "/api/workshops",
            headers=auth(admin_token),
            json={
                "title": title,
                "starts_at": iso(start),
                "ends_at": iso(start + timedelta(hours=hours)),
                "capacity": capacity,
            },
        )
        assert r.status_code == 201, r.text
        return r.json()["workshop"]

    return _make
