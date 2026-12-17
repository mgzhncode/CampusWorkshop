// Who is signed in, and where to go before and after signing in.

import { clearToken, getMe, getToken } from "./api.js";

// Returns the user, or null for a guest.
export async function getCurrentUser() {
    if (!getToken()) return null;

    try {
        return await getMe();
    } catch (error) {
        if (error.status === 401) {
            clearToken();   // the token is expired or invalid
            return null;
        }
        throw error;
    }
}

export function logout() {
    clearToken();
    location.href = "index.html";
}

// Remember the current page, so the student returns to it after signing in.
export function loginUrl() {
    const page = location.pathname.split("/").pop() || "index.html";
    return `login.html?next=${encodeURIComponent(page + location.search)}`;
}

export function goToLogin() {
    clearToken();
    location.replace(loginUrl());
}

// Only our own pages are allowed. Otherwise a link such as
// login.html?next=https://evil.com could send the student to another site.
export function nextPage() {
    const next = new URLSearchParams(location.search).get("next") || "";
    return /^(index|workshop|bookings)\.html(\?[^#]*)?$/.test(next) ? next : "index.html";
}
