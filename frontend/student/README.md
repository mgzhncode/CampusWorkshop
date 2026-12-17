# CampusWorkshop: Student Interface

HTML, CSS and vanilla JavaScript (ES modules, Fetch API, async/await).

## Run

Start the backend on port 8000 (see the main README), then in a second terminal, from the project folder:

    python -m http.server 5500 --bind 127.0.0.1 --directory frontend

or, without Python:

    npx --yes http-server frontend -p 5500 -a 127.0.0.1 -c-1

Open http://127.0.0.1:5500/student/

## Files

| File | Responsibility |
|---|---|
| index.html, js/catalog.js | Catalog, search, filters |
| workshop.html, js/workshop.js | Details, booking, cancellation |
| bookings.html, js/bookings.js | My Bookings: upcoming, past, cancelled |
| login.html, js/login.js | Sign in |
| register.html, js/register.js | Registration |
| js/api.js | All HTTP requests, token storage, error messages |
| js/auth.js | Current user, sign out, return after sign in |
| js/ui.js | Header, page states, dates, confirmation window |
| js/covers.js | Picture for each workshop |
| img/, img/photos/ | Drawings and optional photos |
| fonts/ | Unbounded and Onest (SIL Open Font License) |
| css/student.css | Styles, responsive layout |

## AI-use statement

The first version of this folder was written with the help of Claude (Anthropic).
