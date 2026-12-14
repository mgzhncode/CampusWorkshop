import { apiRequest } from "./api.js";

export async function login(email, password) {
    const data = await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({
            email,
            password
        })
    });

    if (data.user.role !== "admin") {
        throw new Error("Access denied. Admins only.");
    }

    sessionStorage.setItem("token", data.token);

    return data.user;
}

export async function getCurrentAdmin() {
    const token = sessionStorage.getItem("token");

    if (!token) {
        return null;
    }

    const data = await apiRequest("/auth/me");

    if (data.user.role !== "admin") {
        logout();
        return null;
    }

    return data.user;
}

export function logout() {
    sessionStorage.removeItem("token");
}