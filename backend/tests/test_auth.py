from sqlalchemy import select

from app.database import SessionLocal
from app.models import User
from app.ratelimit import login_limiter, register_limiter
from tests.conftest import auth


def test_registration_succeeds_and_hides_password(client):
    r = client.post(
        "/api/auth/register", json={"name": "Aida", "email": "Aida@Campus.edu", "password": "secret1234"}
    )
    assert r.status_code == 201
    body = r.json()
    assert body["user"]["email"] == "aida@campus.edu"  # normalised
    assert body["user"]["role"] == "student"
    assert "password" not in str(body) and body["token"]


def test_password_is_stored_as_argon2_hash(client):
    client.post("/api/auth/register", json={"name": "Aida", "email": "a@campus.edu", "password": "secret1234"})
    with SessionLocal() as db:
        h = db.scalar(select(User.password_hash).where(User.email == "a@campus.edu"))
    assert h.startswith("$argon2id$") and "secret1234" not in h


def test_registration_validation_and_duplicate_email(client):
    bad = client.post("/api/auth/register", json={"name": "a", "email": "nope", "password": "1"})
    assert bad.status_code == 422 and "error" in bad.json()
    ok = {"name": "Aida", "email": "a@campus.edu", "password": "secret1234"}
    assert client.post("/api/auth/register", json=ok).status_code == 201
    assert client.post("/api/auth/register", json=ok).status_code == 409


def test_login_succeeds_and_me_works(client, register_student):
    register_student(1)
    r = client.post("/api/auth/login", json={"email": "s1@campus.edu", "password": "secret1234"})
    assert r.status_code == 200
    me = client.get("/api/auth/me", headers=auth(r.json()["token"]))
    assert me.status_code == 200 and me.json()["user"]["email"] == "s1@campus.edu"


def test_login_rejects_wrong_password_and_unknown_user(client, register_student):
    register_student(1)
    assert client.post("/api/auth/login", json={"email": "s1@campus.edu", "password": "wrong"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "x@campus.edu", "password": "secret1234"}).status_code == 401


def test_protected_request_rejected_without_valid_auth(client):
    assert client.get("/api/bookings/me").status_code == 401
    assert client.get("/api/auth/me", headers=auth("garbage")).status_code == 401
    assert client.post("/api/workshops/1/book").status_code == 401


def test_error_shape_malformed_json_and_unknown_route(client):
    r = client.post("/api/auth/login", content="{bad", headers={"Content-Type": "application/json"})
    assert r.status_code == 422 and r.json() == {"error": "Malformed JSON body"}
    assert client.get("/api/nope").status_code == 404


def test_login_rate_limit_counts_only_failures(client, register_student):
    register_student(1)
    login_limiter.enabled = True
    login_limiter.max_events = 3
    try:
        good = {"email": "s1@campus.edu", "password": "secret1234"}
        for _ in range(5):
            assert client.post("/api/auth/login", json=good).status_code == 200
        bad = {"email": "s1@campus.edu", "password": "bad"}
        assert [client.post("/api/auth/login", json=bad).status_code for _ in range(3)] == [401, 401, 401]
        r = client.post("/api/auth/login", json=bad)
        assert r.status_code == 429 and "Too many" in r.json()["error"]
    finally:
        login_limiter.max_events = 10
        login_limiter.enabled = False


def test_register_rate_limit(client):
    register_limiter.enabled = True
    register_limiter.max_events = 2
    try:
        codes = [
            client.post(
                "/api/auth/register", json={"name": "Name", "email": f"n{i}@campus.edu", "password": "secret1234"}
            ).status_code
            for i in range(3)
        ]
        assert codes == [201, 201, 429]
    finally:
        register_limiter.max_events = 20
        register_limiter.enabled = False
