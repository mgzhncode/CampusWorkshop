# Campus Workshop Booking — Backend

Express + SQLite (better-sqlite3) + JWT.

## Run
```bash
npm install
npm run seed     # admin@campus.edu / admin123, student@campus.edu / student123 + sample workshops
npm start        # http://localhost:3000  (env: PORT, JWT_SECRET, DB_FILE)
npm test
```

## API (all JSON, auth = `Authorization: Bearer <token>`)

| Method | Path | Access | Notes |
|---|---|---|---|
| POST | /api/auth/register | public | `{name,email,password}` -> `{user,token}` (role = student) |
| POST | /api/auth/login | public | `{email,password}` |
| GET | /api/auth/me | user | |
| GET | /api/workshops | public | `?q=&upcoming=true&available=true`; each item has `booked`, `available`, `is_full` |
| GET | /api/workshops/:id | public | |
| POST | /api/workshops | admin | `{title,description?,location?,starts_at(ISO),capacity}` |
| PUT | /api/workshops/:id | admin | partial update; 409 if capacity < booked |
| DELETE | /api/workshops/:id | admin | 204; bookings cascade |
| GET | /api/workshops/:id/participants | admin | confirmed participants |
| POST | /api/workshops/:id/book | user | 201 / 409 (full, duplicate, already started) |
| GET | /api/bookings/me | user | `?status=confirmed\|cancelled` |
| DELETE | /api/bookings/:id | owner/admin | soft cancel, frees the seat |
| GET | /api/bookings | admin | all bookings |

Errors: `{ "error": "message" }` with 400 / 401 / 403 / 404 / 409 / 413 / 500.

## Overbooking & duplicates
- Capacity check + insert run inside one `BEGIN IMMEDIATE` transaction.
- Partial unique index `uq_active_booking(user_id, workshop_id) WHERE status='confirmed'` enforces no duplicates at DB level; cancelled bookings don't block re-booking.

## Rate limiting
- `POST /api/auth/login`: 10 failed attempts per IP per 15 min -> 429 (successful logins don't count).
- `POST /api/auth/register`: 20 per IP per hour -> 429.
- Behind a reverse proxy set `TRUST_PROXY=true`, otherwise all users share the proxy's IP.
