# Campus Workshop Booking

CSS 225 Web Programming Fundamentals — final project, topic 22. Students browse workshops, book places and manage
their bookings; administrators create workshops and manage participants.

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, vanilla JavaScript (ES modules), Fetch API, async/await |
| Backend | Python 3.11+, FastAPI, Pydantic v2 (routers / schemas / models / services) |
| Database | PostgreSQL 16, SQLAlchemy 2.x, Alembic migrations |
| Security | JWT (HS256), Argon2id password hashing, role and ownership checks on the backend |

```
backend/    FastAPI app (app/), Alembic migrations (alembic/), tests (tests/)
frontend/   student pages (frontend/student), admin panel (frontend/admin)
docs/       ER diagram
```

## Business rules (topic 22)

- Workshops have a **start time and an end time** (`ends_at` must be after `starts_at`) and a **capacity**.
- A student **cannot register twice** for the same workshop, **cannot register for a full workshop** and **cannot register
  for a workshop that overlaps another active booking** of theirs. Time ranges are half-open: a workshop that starts
  exactly when another one ends is allowed (back-to-back).
- Cancelling frees the seat immediately and removes the booking from overlap checks; the row is kept as history
  (`status = cancelled`) and the student may book the workshop again.
- Registration is rejected after the workshop has started.
- Admins cannot set the capacity below the number of confirmed registrations, and cannot move a workshop to a time that
  would overlap another booking of one of its participants.
- Admins see the participant list of every workshop and can cancel any booking. Students can only cancel their own.

## Setup

Requirements: Python 3.11+, PostgreSQL 16 (or Docker), a modern browser.

### 1. Database

With Docker (creates both the app database and the separate `workshops_test` database):

```bash
cp backend/.env.example backend/.env      # then edit: DB password + JWT_SECRET
POSTGRES_PASSWORD=<same password as in backend/.env> docker compose up -d db
```

Without Docker — create the user and two databases in your local PostgreSQL:

```bash
psql -U postgres -c "CREATE USER workshop WITH PASSWORD '<password>';"
psql -U postgres -c "CREATE DATABASE workshops OWNER workshop;"
psql -U postgres -c "CREATE DATABASE workshops_test OWNER workshop;"
```

### 2. Backend

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env                       # if not done yet; fill in DATABASE_URL, TEST_DATABASE_URL, JWT_SECRET
alembic upgrade head                       # create tables
python -m app.seed                         # demonstration data
uvicorn app.main:app --port 8000
```

Interactive API docs: <http://localhost:8000/docs>.
Demo accounts (local only): `admin@campus.edu / admin123`, `student@campus.edu / student123`,
`student2@campus.edu / student123`.

Generate a JWT secret with `python -c "import secrets; print(secrets.token_urlsafe(48))"`.
Real secrets live only in `backend/.env`, which is git-ignored.

### 3. Frontend

```bash
python3 -m http.server 5500 --bind 127.0.0.1 --directory frontend
```

Open <http://127.0.0.1:5500/student/> for the student pages and <http://127.0.0.1:5500/admin/> for the admin panel.
The API address is `API_URL` in `frontend/student/js/api.js` and `frontend/admin/js/api.js`
(default `http://localhost:8000/api`). If you serve the frontend from another origin, add it to `CORS_ORIGINS` in `.env`.

## Tests

The tests use a **separate PostgreSQL database** (`TEST_DATABASE_URL`; the name must end with `_test`, otherwise the
run is refused). The schema is built with the real Alembic migrations, and every test starts from empty tables.

```bash
cd backend
pytest -v
```

31 tests cover: registration, login, protected requests without/with a bad token, Argon2 storage, admin-only and
ownership checks, validation, duplicate / full / overlapping / adjacent / started-workshop bookings, cancellation and
re-booking, capacity and time changes, DB constraints, rate limiting, and **real concurrent transactions** (12 users
racing for 3 seats, one user racing for two overlapping workshops, 6 simultaneous duplicate requests).

## API

All JSON. Authentication: `Authorization: Bearer <token>`. Errors: `{"error": "message"}` (400, 401, 403, 404, 409,
422, 429, 500 — no stack traces are exposed).

| Method | Path | Access | Notes |
|---|---|---|---|
| POST | `/api/auth/register` | public | `{name, email, password}` (password ≥ 8) → `{user, token}`; role is always `student` |
| POST | `/api/auth/login` | public | `{email, password}` |
| GET | `/api/auth/me` | user | |
| GET | `/api/workshops` | public | `?q=&upcoming=true&available=true`; items include `booked`, `available`, `is_full` |
| GET | `/api/workshops/{id}` | public | |
| POST | `/api/workshops` | admin | `{title, description?, location?, starts_at, ends_at, capacity}` |
| PUT | `/api/workshops/{id}` | admin | partial update; 409 if capacity < booked or new time overlaps a participant's booking |
| DELETE | `/api/workshops/{id}` | admin | 204; registrations are deleted by FK cascade |
| GET | `/api/workshops/{id}/participants` | admin | confirmed participants |
| POST | `/api/workshops/{id}/book` | user | 201, or 409: full / duplicate / overlap / already started |
| GET | `/api/bookings/me` | user | `?status=confirmed\|cancelled` |
| DELETE | `/api/bookings/{id}` | owner or admin | cancel (soft); 403 for someone else's booking |
| GET | `/api/bookings` | admin | all bookings |

Rate limits (per IP, in memory): 10 failed logins / 15 min, 20 registrations / hour → 429. Behind a reverse proxy run
uvicorn with `--proxy-headers`.

## Database and ER diagram

![ER diagram](docs/erd.png)

Mermaid source: [`docs/erd.mmd`](docs/erd.mmd). Migration: [`backend/alembic/versions/0001_initial_schema.py`](backend/alembic/versions/0001_initial_schema.py)
(`alembic upgrade head` / `alembic downgrade base`; after model changes run `alembic revision --autogenerate -m "..."`).

Guarantees enforced **in the database**, not only in Python:

- `UNIQUE (user_id, workshop_id) WHERE status = 'confirmed'` — partial unique index, no duplicate active registrations.
- `CHECK (capacity > 0)` and `CHECK (ends_at > starts_at)`; `CHECK` on `role` and `status`; unique e-mail.
- Foreign keys with `ON DELETE CASCADE` for registrations.

### Concurrency (why overbooking is impossible)

`registration_service.book` runs in one transaction: it locks the **user** row, then the **workshop** row
(`SELECT ... FOR UPDATE`, always in this order, so no deadlocks), and only then checks started / duplicate / capacity /
overlap and inserts. Two students racing for the last seat are serialised by the workshop lock; one student racing to
book two overlapping workshops is serialised by the user lock. The partial unique index is the last line of defence.

## Security notes

- Passwords: Argon2id only; hashes are never returned by the API.
- JWT is verified on every protected request; the **role is read from the database**, never from the token or request body
  (a `role` field in the registration body is ignored).
- Ownership: students can cancel only their own bookings; admin endpoints return 403 for students.
- Frontend renders server data with `textContent` (no `innerHTML`), so workshop titles cannot inject HTML.
- No real secrets in Git: `.env` is ignored, `.env.example` contains placeholders.

## Manual test checklist

1. Register a student (via `/docs` or the API), log in, check `GET /api/auth/me`.
2. Admin panel: log in as admin, create / edit / delete a workshop (with start and end time), reload the page and restart
   the backend — data persists.
3. Book as `student@campus.edu`: success; repeat → duplicate rejected; book `Public Speaking 101` after
   `Figma for Beginners` → overlap rejected; book `Figma for Beginners` after `Intro to Git & GitHub` → allowed (adjacent).
4. Book `Intro to Docker` (capacity 2) with 3 different users → third is rejected as full.
5. Cancel as the student, then as admin; the seat becomes available again; the participants list updates.
6. Try to cancel another student's booking → 403.

## Contribution table

| Member | Responsibility | Main contributions |
|---|---|---|
| Maga | Backend & booking system | FastAPI API, PostgreSQL schema and migrations, booking / overlap / capacity logic, tests, README, ER diagram |
| nelmix51 | Admin panel (frontend) | Admin login, dashboard, workshop CRUD, participants and bookings pages, analytics, dark mode |
| Askar | Student interface (frontend) | Workshop catalog with search and filters, workshop details, booking and cancellation, My Bookings, login and registration, responsive design, role-based admin link |
| _TODO: name_ | _TODO_ | _TODO_ |

## AI assistance statement

_Draft — the team must review and correct this before submission._ The FastAPI/PostgreSQL backend, migrations, automated
tests and this README were written with the help of Claude (Anthropic). The code was reviewed, run and tested by the
backend author, who can explain it. _TODO: each member adds the AI assistance they used (frontend, slides, etc.)._

Student interface: the code, styles and drawings were written with the help of Claude (Anthropic), which also ran browser
checks. Askar chose the design direction and the photo, tested the pages manually, and found and requested fixes: the seat
map looked like seat selection, and the admin link was visible to students.

No secrets or personal data were shared with AI services.
