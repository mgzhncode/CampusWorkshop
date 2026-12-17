
// ==============================
// 1. API CONFIGURATION
// ==============================

const API_URL = "http://localhost:8000/api";


// ==============================
// 2. API REQUEST
// ==============================

export async function apiRequest(endpoint, options = {}) {

    const token = sessionStorage.getItem("token");

    const headers = {
        "Content-Type": "application/json",
        ...options.headers
    };

    if (token) {

        headers.Authorization = `Bearer ${token}`;
    }

    let response;

    // NETWORK ERROR HANDLING

    try {

        response = await fetch(`${API_URL}${endpoint}`, {
            ...options,
            headers
        });

    } catch (error) {

        throw new Error(
            "Unable to connect to the server. Please try again."
        );
    }


    // READ RESPONSE

    const text = await response.text();

    let data = null;

    let validJson = true;

    if (text) {

        try {

            data = JSON.parse(text);

        } catch {

            validJson = false;
        }
    }


    // HANDLE HTTP ERRORS

    if (!response.ok) {

        const error = new Error(
            (typeof data?.error === "string" && data.error) ||
            (typeof data?.detail === "string" && data.detail) ||
            `Request failed (${response.status})`
        );

        error.status = response.status;


        // EXPIRED OR INVALID SESSION

        if (
            response.status === 401 &&
            endpoint !== "/auth/login" &&
            endpoint !== "/auth/register" &&
            sessionStorage.getItem("token") === token
        ) {

            window.dispatchEvent(
                new Event("admin-session-expired")
            );
        }

        throw error;
    }


    // INVALID SERVER RESPONSE

    if (!validJson) {

        throw new Error(
            "Invalid response received from the server."
        );
    }

    return data;
}
