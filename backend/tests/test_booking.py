from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from sqlalchemy.exc import IntegrityError

from app.database import SessionLocal
from app.errors import AppError
from app.models import Registration, User, Workshop
from app.security import hash_password
from app.services import registration_service
from tests.conftest import BASE, auth, iso


def book(client, token, wid):
    return client.post(f"/api/workshops/{wid}/book", headers=auth(token))


def test_booking_updates_availability_and_appears_in_my_bookings(client, register_student, make_workshop):
    t = register_student(1)
    w = make_workshop(capacity=2)
    r = book(client, t, w["id"])
    assert r.status_code == 201
    assert r.json()["workshop"]["available"] == 1 and r.json()["workshop"]["booked"] == 1
    mine = client.get("/api/bookings/me", headers=auth(t)).json()["bookings"]
    assert len(mine) == 1 and mine[0]["status"] == "confirmed" and mine[0]["ends_at"]
    assert client.get("/api/bookings/me?status=bogus", headers=auth(t)).status_code == 422


def test_duplicate_booking_rejected(client, register_student, make_workshop):
    t = register_student(1)
    w = make_workshop(capacity=5)
    assert book(client, t, w["id"]).status_code == 201
    r = book(client, t, w["id"])
    assert r.status_code == 409 and "already" in r.json()["error"]


def test_full_workshop_rejected(client, register_student, make_workshop):
    w = make_workshop(capacity=1)
    assert book(client, register_student(1), w["id"]).status_code == 201
    r = book(client, register_student(2), w["id"])
    assert r.status_code == 409 and "full" in r.json()["error"]


def test_overlapping_booking_rejected(client, register_student, make_workshop):
    t = register_student(1)
    a = make_workshop(start=BASE, hours=2, title="A")
    overlapping = make_workshop(start=BASE + timedelta(hours=1), hours=2, title="B")
    inside = make_workshop(start=BASE + timedelta(minutes=30), hours=1, title="C")
    assert book(client, t, a["id"]).status_code == 201
    r = book(client, t, overlapping["id"])
    assert r.status_code == 409 and "overlaps" in r.json()["error"] and "A" in r.json()["error"]
    assert book(client, t, inside["id"]).status_code == 409
    # failed attempts must not take a seat
    assert client.get(f"/api/workshops/{overlapping['id']}").json()["workshop"]["booked"] == 0


def test_adjacent_workshops_are_allowed(client, register_student, make_workshop):
    t = register_student(1)
    a = make_workshop(start=BASE, hours=2, title="A")
    b = make_workshop(start=BASE + timedelta(hours=2), hours=1, title="B")  # starts exactly when A ends
    before = make_workshop(start=BASE - timedelta(hours=1), hours=1, title="Z")  # ends exactly when A starts
    assert book(client, t, a["id"]).status_code == 201
    assert book(client, t, b["id"]).status_code == 201
    assert book(client, t, before["id"]).status_code == 201


def test_cancelled_booking_does_not_block_overlap_or_seat(client, register_student, make_workshop):
    t = register_student(1)
    a = make_workshop(start=BASE, hours=2, title="A", capacity=1)
    b = make_workshop(start=BASE + timedelta(hours=1), hours=2, title="B")
    bk = book(client, t, a["id"]).json()["booking"]
    assert book(client, t, b["id"]).status_code == 409
    assert client.delete(f"/api/bookings/{bk['id']}", headers=auth(t)).status_code == 200
    assert book(client, t, b["id"]).status_code == 201  # no longer overlaps an ACTIVE booking
    assert book(client, register_student(2), a["id"]).status_code == 201  # seat was freed


def test_cancel_rules_and_rebooking(client, admin_token, register_student, make_workshop):
    a, b = register_student(1), register_student(2)
    w = make_workshop(capacity=2)
    bid = book(client, a, w["id"]).json()["booking"]["id"]
    # someone else's booking cannot be cancelled
    r = client.delete(f"/api/bookings/{bid}", headers=auth(b))
    assert r.status_code == 403
    assert client.get("/api/bookings/me", headers=auth(a)).json()["bookings"][0]["status"] == "confirmed"
    assert client.delete(f"/api/bookings/{bid}", headers=auth(a)).status_code == 200
    assert client.delete(f"/api/bookings/{bid}", headers=auth(a)).status_code == 409  # double cancel
    assert client.delete("/api/bookings/99999", headers=auth(a)).status_code == 404
    assert book(client, a, w["id"]).status_code == 201  # re-book after own cancellation
    # admin may cancel anyone's booking
    new_id = client.get("/api/bookings/me?status=confirmed", headers=auth(a)).json()["bookings"][0]["id"]
    assert client.delete(f"/api/bookings/{new_id}", headers=auth(admin_token)).status_code == 200


def test_unknown_and_started_workshop(client, register_student, make_workshop):
    from datetime import datetime, timezone

    t = register_student(1)
    assert book(client, t, 99999).status_code == 404
    w = make_workshop()
    with SessionLocal() as db:  # simulate a workshop that already began (bypasses API validation)
        ws = db.get(Workshop, w["id"])
        ws.starts_at = datetime.now(timezone.utc) - timedelta(hours=1)
        ws.ends_at = datetime.now(timezone.utc) + timedelta(hours=1)
        db.commit()
    r = book(client, t, w["id"])
    assert r.status_code == 409 and "started" in r.json()["error"]


def test_admin_booking_list_requires_admin(client, admin_token, register_student, make_workshop):
    t = register_student(1)
    w = make_workshop()
    book(client, t, w["id"])
    assert client.get("/api/bookings", headers=auth(t)).status_code == 403
    rows = client.get("/api/bookings", headers=auth(admin_token)).json()["bookings"]
    assert len(rows) == 1 and rows[0]["email"] == "s1@campus.edu" and rows[0]["title"] == "WS"


# ---------- database-level guarantees ----------

def test_db_constraints_block_bad_rows_even_without_app_checks(register_student, make_workshop):
    register_student(1)
    w = make_workshop(capacity=5)
    with SessionLocal() as db:
        uid = db.query(User.id).filter(User.email == "s1@campus.edu").scalar()
        db.add(Registration(user_id=uid, workshop_id=w["id"]))
        db.commit()
        db.add(Registration(user_id=uid, workshop_id=w["id"]))  # duplicate active registration
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
        db.add(Workshop(title="bad", starts_at=BASE, ends_at=BASE, capacity=1))  # end == start
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
        db.add(Workshop(title="bad", starts_at=BASE, ends_at=BASE + timedelta(hours=1), capacity=0))
        with pytest.raises(IntegrityError):
            db.commit()


# ---------- concurrency (real parallel transactions on PostgreSQL) ----------

def _try_book(user_id, workshop_id):
    with SessionLocal() as db:
        try:
            registration_service.book(db, user_id, workshop_id)
            return "ok"
        except AppError as e:
            return e.status


def _make_users(n):
    with SessionLocal() as db:
        users = [User(name=f"U{i}", email=f"u{i}@campus.edu", password_hash=hash_password("x" * 8)) for i in range(n)]
        db.add_all(users)
        db.commit()
        return [u.id for u in users]


def test_concurrent_bookings_never_exceed_capacity(make_workshop):
    w = make_workshop(capacity=3)
    ids = _make_users(12)
    with ThreadPoolExecutor(max_workers=12) as pool:
        results = list(pool.map(lambda uid: _try_book(uid, w["id"]), ids))
    assert results.count("ok") == 3
    assert results.count(409) == 9
    with SessionLocal() as db:
        assert db.query(Registration).filter_by(workshop_id=w["id"], status="confirmed").count() == 3


def test_concurrent_overlapping_bookings_by_one_user_allow_only_one(make_workshop):
    a = make_workshop(start=BASE, hours=2, title="A")
    b = make_workshop(start=BASE + timedelta(hours=1), hours=2, title="B")
    (uid,) = _make_users(1)
    for _ in range(5):  # repeat to give a race a chance to show up
        with SessionLocal() as db:
            db.query(Registration).delete()
            db.commit()
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda wid: _try_book(uid, wid), [a["id"], b["id"]]))
        assert sorted(map(str, results)) == ["409", "ok"], results


def test_concurrent_duplicate_requests_create_one_booking(make_workshop):
    w = make_workshop(capacity=5)
    (uid,) = _make_users(1)
    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(lambda _: _try_book(uid, w["id"]), range(6)))
    assert results.count("ok") == 1 and results.count(409) == 5
