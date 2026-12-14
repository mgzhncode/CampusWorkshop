const API_URL = "http://localhost:3000/api";

export async function apiRequest(endpoint, options = {}) {
    const token = sessionStorage.getItem("token");

    const headers = {
        "Content-Type": "application/json",
        ...options.headers
    };

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers
    });

    const data = response.status === 204
        ? null
        : await response.json();

    if (!response.ok) {
        const error = new Error(data?.error || "Request failed");
        error.status = response.status;
        throw error;
    }

    return data;
}