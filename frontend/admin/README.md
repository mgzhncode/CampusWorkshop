
# CampusWorkshop — Admin Panel

## 1. Overview

CampusWorkshop Admin Panel is a web interface for managing university workshops, participants and bookings.

The administrator can create, edit and delete workshops, view registered students, cancel bookings and monitor workshop statistics.

## 2. Technologies

Frontend:

- HTML5
- CSS3
- Vanilla JavaScript
- Fetch API
- Async/await
- JavaScript ES Modules
- Session Storage
- Local Storage
- SVG icons

Current backend integration:

- Python 3.11+, FastAPI and Pydantic v2
- PostgreSQL, SQLAlchemy and Alembic
- JWT authentication and Argon2id password hashing

## 3. Main Features

### Authentication

- Administrator login
- Role-based access
- Logout
- Session expiration handling
- Invalid token handling

### Dashboard

- Total workshops
- Active bookings
- Available seats
- Occupancy rate
- Booking analytics
- Cancellation rate
- Most popular workshop

### Workshop Management

- Create workshops with start/end time and capacity
- View workshops
- Update workshops
- Delete workshops
- Search by title, description and location
- Filter workshops by status
- Input validation

### Participants Management

- Select a workshop
- View registered participants
- View student names and emails
- View registration dates
- Cancel registrations
- Monitor available seats

### Bookings Management

- View all bookings
- View confirmed and cancelled bookings
- Search bookings
- Filter bookings by status
- Cancel active bookings

### User Interface

- Light and dark modes
- Saved theme preferences
- Responsive design
- SVG navigation icons
- Loading, empty, success and error messages

## 4. Project Structure

    frontend/admin/
    |-- index.html
    |-- README.md
    |-- css/
    |   |-- admin.css
    |-- js/
        |-- api.js
        |-- auth.js
        |-- dashboard.js
        |-- workshops.js
        |-- participants.js
        |-- bookings.js
        |-- analytics.js
        |-- theme.js

## 5. File Responsibilities

| File | Responsibility |
|---|---|
| index.html | HTML structure and forms |
| admin.css | Styling and responsive design |
| api.js | HTTP requests and error handling |
| auth.js | Login, logout and authentication |
| dashboard.js | Navigation and statistics |
| workshops.js | Workshop CRUD operations |
| participants.js | Participant management |
| bookings.js | Booking management |
| analytics.js | Dashboard analytics |
| theme.js | Light and dark modes |

## 6. Installation and Setup

Follow the database setup instructions in the root [README](../../README.md). Configure
`backend/.env` from `backend/.env.example` before running migrations. Never commit the real .env.

With the database already running, start the backend from the project root in Windows PowerShell:

    cd backend
    python -m venv .venv
    .\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
    .\.venv\Scripts\python.exe -m alembic upgrade head
    .\.venv\Scripts\python.exe -m app.seed
    .\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000

Skip seeding if using a shared database with the team's existing test data.

In another terminal from the project root, serve the frontend:

    python -m http.server 5500 --bind 127.0.0.1 --directory frontend

Open http://127.0.0.1:5500/admin/ (API: http://localhost:8000/api).
The API documentation is at http://localhost:8000/docs. Seeded demo accounts are
for local development only. If using a different frontend origin, set CORS_ORIGINS in backend/.env.

## 7. API Integration

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/auth/login | Login |
| GET | /api/auth/me | Current user |
| GET | /api/workshops | Get workshops |
| GET | /api/workshops/:id | Get workshop details |
| POST | /api/workshops | Create workshop (starts_at, ends_at, capacity) |
| PUT | /api/workshops/:id | Update workshop |
| DELETE | /api/workshops/:id | Delete workshop |
| GET | /api/workshops/:id/participants | Get participants |
| GET | /api/bookings | Get all bookings |
| DELETE | /api/bookings/:id | Cancel booking |

Protected requests include a JWT in the Authorization header.

## 8. Security

The admin panel checks the user role during authentication.

The backend verifies JWT tokens and administrator permissions.

Invalid or expired sessions return the user to the login page.

User-provided text is displayed using textContent instead of innerHTML.

Forms validate required fields before sending requests.

## 9. Testing

Manual test checklist (run with the final merged backend):

- Administrator authentication
- Student access rejection
- Invalid JWT handling
- Workshop CRUD with start and end timestamps
- Reject end time at or before start time
- Reject conflicting reschedule (HTTP 409); display backend error
- Search and filtering
- Participant management
- Booking cancellation
- Dashboard statistics
- Dark mode
- Responsive design
- Backend connection errors
- Data persistence after page reload
- Data persistence after backend restart

To run the existing backend automated tests:

    cd backend
    .\.venv\Scripts\python.exe -m pytest -v

## 10. Individual Contribution

Contributor: Nelmix
GitHub: nelmix51
Branches: nelmix51/admin-panel and nelmix51/admin-design

Responsibilities:

- Admin panel development
- Frontend and backend API integration
- Authentication interface
- Workshop management
- Participant management
- Booking management
- Dashboard analytics
- Responsive design
- Error handling
- Manual testing
- Admin panel documentation


## 11. Integration Notes

The admin panel calls the FastAPI API on port 8000. Both workshop timestamps are sent as timezone-aware ISO strings on creation. Edits send changed timestamps only.

The backend enforces capacity, duplicate bookings and overlap checks; the UI displays API validation and conflict errors without replacing server-side rules. Run the full manual checklist against the final PostgreSQL-backed application before submission.

