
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

- Node.js
- Express.js
- SQLite
- JWT Authentication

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

- Create workshops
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

Requirements:

- Node.js 22 LTS
- npm
- Python 3
- Modern web browser

Open the project root directory.

Install backend dependencies:

    npm install

For a local demonstration database:

    npm run seed

Start the backend:

    npm start

Open a second terminal and start the frontend server:

    python -m http.server 5500 --bind 127.0.0.1 --directory frontend

Open the admin panel:

    http://127.0.0.1:5500/admin/

Backend API:

    http://localhost:3000/api

The demo accounts are intended for local testing only.

## 7. API Integration

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/auth/login | Login |
| GET | /api/auth/me | Current user |
| GET | /api/workshops | Get workshops |
| GET | /api/workshops/:id | Get workshop details |
| POST | /api/workshops | Create workshop |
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

Manual testing covers:

- Administrator authentication
- Student access rejection
- Invalid JWT handling
- Workshop CRUD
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

    npm test

## 10. Individual Contribution

Contributor: Nelmix
GitHub: nelmix51
Branch: nelmix51/admin-panel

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

The admin panel currently uses the existing Express and SQLite API.

Workshop end time and time-overlap validation require backend support and are pending team integration.

