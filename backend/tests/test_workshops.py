from datetime import timedelta

from tests.conftest import BASE, auth, iso


def body(**kw):
    d = {"title": "X", "starts_at": iso(BASE), "ends_at": iso(BASE + timedelta(hours=1)), "capacity": 5}
    d.update(kw)
    return d


def test_admin_creates_workshop(client, admin_token):
    r = client.post("/api/workshops", headers=auth(admin_token), json=body(title="Docker", location="Lab 3"))
    assert r.status_code == 201
    w = r.json()["workshop"]
    assert w["title"] == "Docker" and w["capacity"] == 5
    assert w["booked"] == 0 and w["available"] == 5 and w["is_full"] is False
    assert w["starts_at"] and w["ends_at"]


def test_only_admin_can_create_edit_delete(client, register_student, make_workshop):
    t = register_student(1)
    w = make_workshop()
    assert client.post("/api/workshops", json=body()).status_code == 401
    assert client.post("/api/workshops", headers=auth(t), json=body()).status_code == 403
    assert client.put(f"/api/workshops/{w['id']}", headers=auth(t), json={"title": "Y"}).status_code == 403
    assert client.delete(f"/api/workshops/{w['id']}", headers=auth(t)).status_code == 403


def test_role_in_request_body_is_ignored(client):
    r = client.post(
        "/api/auth/register",
        json={"name": "Hacker", "email": "h@campus.edu", "password": "secret1234", "role": "admin"},
    )
    assert r.status_code == 201 and r.json()["user"]["role"] == "student"


def test_invalid_input_rejected(client, admin_token):
    h = auth(admin_token)
    assert client.post("/api/workshops", headers=h, json=body(capacity=0)).status_code == 422
    assert client.post("/api/workshops", headers=h, json=body(capacity="5")).status_code == 422
    assert client.post("/api/workshops", headers=h, json=body(title="   ")).status_code == 422
    assert client.post("/api/workshops", headers=h, json=body(starts_at="not a date")).status_code == 422
    # end must be strictly after start
    r = client.post("/api/workshops", headers=h, json=body(ends_at=iso(BASE)))
    assert r.status_code == 422 and "ends_at" in r.json()["error"]
    r = client.post("/api/workshops", headers=h, json=body(ends_at=iso(BASE - timedelta(hours=1))))
    assert r.status_code == 422
    missing = client.post("/api/workshops", headers=h, json={"title": "no times", "capacity": 3})
    assert missing.status_code == 422


def test_update_delete_and_404(client, admin_token, make_workshop):
    h = auth(admin_token)
    w = make_workshop(capacity=5)
    r = client.put(f"/api/workshops/{w['id']}", headers=h, json={"title": "Renamed", "capacity": 8})
    assert r.status_code == 200 and r.json()["workshop"]["title"] == "Renamed"
    assert r.json()["workshop"]["capacity"] == 8
    assert client.put(f"/api/workshops/{w['id']}", headers=h, json={}).status_code == 400
    assert client.put(f"/api/workshops/{w['id']}", headers=h, json={"title": None}).status_code == 422
    assert client.put(f"/api/workshops/{w['id']}", headers=h, json={"ends_at": iso(BASE)}).status_code == 422
    assert client.delete(f"/api/workshops/{w['id']}", headers=h).status_code == 204
    assert client.get(f"/api/workshops/{w['id']}").status_code == 404
    assert client.delete(f"/api/workshops/{w['id']}", headers=h).status_code == 404
    assert client.get("/api/workshops/abc").status_code == 422
    assert client.get("/api/workshops/0").status_code == 422


def test_cannot_lower_capacity_below_booked(client, admin_token, register_student, make_workshop):
    w = make_workshop(capacity=3)
    for n in (1, 2):
        client.post(f"/api/workshops/{w['id']}/book", headers=auth(register_student(n)))
    r = client.put(f"/api/workshops/{w['id']}", headers=auth(admin_token), json={"capacity": 1})
    assert r.status_code == 409
    assert client.put(f"/api/workshops/{w['id']}", headers=auth(admin_token), json={"capacity": 2}).status_code == 200


def test_changing_time_cannot_create_overlap_for_participants(client, admin_token, register_student, make_workshop):
    a = make_workshop(start=BASE, hours=2, title="A")
    b = make_workshop(start=BASE + timedelta(hours=2), hours=2, title="B")  # adjacent to A
    t = register_student(1)
    assert client.post(f"/api/workshops/{a['id']}/book", headers=auth(t)).status_code == 201
    assert client.post(f"/api/workshops/{b['id']}/book", headers=auth(t)).status_code == 201
    # moving B earlier by 1h would overlap A for the registered student
    r = client.put(
        f"/api/workshops/{b['id']}",
        headers=auth(admin_token),
        json={"starts_at": iso(BASE + timedelta(hours=1)), "ends_at": iso(BASE + timedelta(hours=3))},
    )
    assert r.status_code == 409 and "overlaps" in r.json()["error"]


def test_participants_admin_only_and_delete_cascades(client, admin_token, register_student, make_workshop):
    w = make_workshop(capacity=3)
    t1, t2 = register_student(1), register_student(2)
    client.post(f"/api/workshops/{w['id']}/book", headers=auth(t1))
    client.post(f"/api/workshops/{w['id']}/book", headers=auth(t2))
    p = client.get(f"/api/workshops/{w['id']}/participants", headers=auth(admin_token))
    assert p.status_code == 200 and len(p.json()["participants"]) == 2
    assert client.get(f"/api/workshops/{w['id']}/participants", headers=auth(t1)).status_code == 403
    client.delete(f"/api/workshops/{w['id']}", headers=auth(admin_token))
    assert client.get("/api/bookings/me", headers=auth(t1)).json()["bookings"] == []


def test_list_filters_and_search(client, register_student, make_workshop):
    full = make_workshop(capacity=1, title="Python basics")
    make_workshop(capacity=5, title="Design", start=BASE + timedelta(days=1))
    client.post(f"/api/workshops/{full['id']}/book", headers=auth(register_student(1)))
    assert len(client.get("/api/workshops").json()["workshops"]) == 2
    assert [w["title"] for w in client.get("/api/workshops?available=true").json()["workshops"]] == ["Design"]
    assert [w["title"] for w in client.get("/api/workshops?q=pyth").json()["workshops"]] == ["Python basics"]
    assert client.get("/api/workshops?q=100%25").json()["workshops"] == []  # % is escaped, not a wildcard
    assert len(client.get("/api/workshops?upcoming=true").json()["workshops"]) == 2
