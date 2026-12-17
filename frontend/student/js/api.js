// All HTTP requests to the backend go through this file.

const API_URL = "http://localhost:3000/api";

// A separate key, so student and admin sessions do not overwrite each other.
const TOKEN_KEY = "campusworkshop-student-token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);


// Express sends { error: "text" }.
// FastAPI sends { detail: "text" } or { detail: [{ msg: "text" }] }.
function readErrorMessage(data, status) {
    if (typeof data?.error === "string") return data.error;
    if (typeof data?.detail === "string") return data.detail;
    if (Array.isArray(data?.detail)) {
        return data.detail.map((item) => item.msg).join(". ");
    }
    return `Request failed (${status})`;
}


async function request(path, { method = "GET", body } = {}) {
    const headers = {};
    const token = getToken();

    if (body) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;

    let response;
    try {
        response = await fetch(API_URL + path, {
            method,
            headers,
            body: body ? JSON.stringify(body) : undefined
        });
    } catch {
        // fetch() only throws when there is no answer at all.
        throw new Error("Cannot reach the server. Check that it is running and try again.");
    }

    // Some answers (204) have no body, so a failed parse is not always an error.
    const data = await response.json().catch(() => null);

    if (!response.ok) {
        const error = new Error(readErrorMessage(data, response.status));
        error.status = response.status;
        throw error;
    }
    return data;
}


// AUTH

export const login = (email, password) =>
    request("/auth/login", { method: "POST", body: { email, password } });

export const register = (name, email, password) =>
    request("/auth/register", { method: "POST", body: { name, email, password } });

export const getMe = async () => (await request("/auth/me")).user;


// WORKSHOPS

export async function getWorkshops({ q, upcoming, available }) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (upcoming) params.set("upcoming", "true");
    if (available) params.set("available", "true");
    return (await request(`/workshops?${params}`)).workshops;
}

export const getWorkshop = async (id) =>
    (await request(`/workshops/${encodeURIComponent(id)}`)).workshop;


// BOOKINGS

export const bookWorkshop = (workshopId) =>
    request(`/workshops/${encodeURIComponent(workshopId)}/book`, { method: "POST" });

export const getMyBookings = async () => (await request("/bookings/me")).bookings;

export const cancelBooking = (bookingId) =>
    request(`/bookings/${encodeURIComponent(bookingId)}`, { method: "DELETE" });
