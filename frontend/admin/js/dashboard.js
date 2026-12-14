
// ==============================
// 1. IMPORTS
// ==============================

import { apiRequest } from "./api.js";
import { login, logout, getCurrentAdmin } from "./auth.js";


// ==============================
// 2. HTML ELEMENTS
// ==============================

const loginPage = document.getElementById("login-page");
const adminPage = document.getElementById("admin-page");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const loginButton = document.getElementById("login-button");

const refreshButton = document.getElementById("refresh-button");
const dashboardStatus = document.getElementById("dashboard-status");


// ==============================
// 3. LOGIN
// ==============================

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("email").value;
    const password = document.getElementById("password").value;

    loginError.textContent = "";

    loginButton.disabled = true;
    loginButton.textContent = "Signing in...";

    try {
        const user = await login(email, password);

        loginForm.reset();

        await showDashboard(user);

    } catch (error) {
        loginError.textContent = error.message;

    } finally {
        loginButton.disabled = false;
        loginButton.textContent = "Sign in";
    }
});


// ==============================
// 4. LOGOUT
// ==============================

document.getElementById("logout-button")
    .addEventListener("click", () => {
        logout();
        showLogin();
    });


// ==============================
// 5. PAGE SWITCHING
// ==============================

function showLogin() {
    adminPage.hidden = true;
    loginPage.hidden = false;
}

async function showDashboard(user) {
    loginPage.hidden = true;
    adminPage.hidden = false;

    document.getElementById("admin-name")
        .textContent = user.name;

    await loadDashboard();
}


// ==============================
// 6. LOAD DATA FROM BACKEND
// ==============================

async function loadDashboard() {
    refreshButton.disabled = true;

    dashboardStatus.textContent = "Loading workshops...";

    try {
        const user = await getCurrentAdmin();

        if (!user) {
            showLogin();
            return;
        }

        const data = await apiRequest("/workshops");

        const workshops = data.workshops;

        renderStatistics(workshops);
        renderOccupancy(workshops);
        renderTable(workshops);

        dashboardStatus.textContent = workshops.length
            ? "Data updated successfully."
            : "No workshops found.";

    } catch (error) {
        dashboardStatus.textContent =
            `Unable to load data: ${error.message}`;

        if (error.status === 401 || error.status === 403) {
            logout();
            showLogin();

            loginError.textContent =
                "Your session has expired. Please sign in.";
        }

    } finally {
        refreshButton.disabled = false;
    }
}


// ==============================
// 7. STATISTICS
// ==============================

function renderStatistics(workshops) {

    const totalWorkshops = workshops.length;

    const totalBookings = workshops.reduce(
        (sum, workshop) => sum + workshop.booked,
        0
    );

    const totalCapacity = workshops.reduce(
        (sum, workshop) => sum + workshop.capacity,
        0
    );

    const availableSeats = workshops.reduce(
        (sum, workshop) => sum + workshop.available,
        0
    );

    const occupancyRate = totalCapacity > 0
        ? Math.round(totalBookings / totalCapacity * 100)
        : 0;

    document.getElementById("total-workshops")
        .textContent = totalWorkshops;

    document.getElementById("total-bookings")
        .textContent = totalBookings;

    document.getElementById("available-seats")
        .textContent = availableSeats;

    document.getElementById("occupancy-rate")
        .textContent = `${occupancyRate}%`;
}


// ==============================
// 8. OCCUPANCY CHART
// ==============================

function renderOccupancy(workshops) {

    const container =
        document.getElementById("occupancy-list");

    container.replaceChildren();

    if (!workshops.length) {
        container.textContent = "No workshops yet.";
        return;
    }

    workshops.forEach(workshop => {

        const percentage = Math.round(
            workshop.booked / workshop.capacity * 100
        );

        const item = document.createElement("div");
        item.className = "occupancy-item";

        const label = document.createElement("div");
        label.className = "occupancy-label";

        const title = document.createElement("span");
        title.textContent = workshop.title;

        const value = document.createElement("span");

        value.textContent =
            `${workshop.booked}/${workshop.capacity} (${percentage}%)`;

        label.append(title, value);

        const bar = document.createElement("div");
        bar.className = "progress-bar";

        const fill = document.createElement("div");
        fill.className = "progress-fill";

        fill.style.width = `${percentage}%`;

        bar.appendChild(fill);

        item.append(label, bar);

        container.appendChild(item);
    });
}


// ==============================
// 9. WORKSHOPS TABLE
// ==============================

function renderTable(workshops) {

    const tbody =
        document.getElementById("workshops-table");

    tbody.replaceChildren();

    if (!workshops.length) {

        const row = tbody.insertRow();
        const cell = row.insertCell();

        cell.colSpan = 6;
        cell.textContent = "No workshops available.";

        return;
    }

    workshops.forEach(workshop => {

        const row = tbody.insertRow();

        const values = [
            workshop.title,
            workshop.location || "Not specified",
            new Date(workshop.starts_at).toLocaleString(),
            workshop.capacity,
            workshop.booked
        ];

        values.forEach(value => {
            const cell = row.insertCell();

            cell.textContent = value;
        });

        const statusCell = row.insertCell();

        const status = document.createElement("span");

        const isPast =
            new Date(workshop.starts_at) <= new Date();

        if (isPast) {
            status.className = "status";
            status.textContent = "Started";
        } else if (workshop.is_full) {
            status.className = "status full";
            status.textContent = "Full";
        } else {
            status.className = "status available";
            status.textContent = "Available";
        }

        statusCell.appendChild(status);
    });
}


// ==============================
// 10. REFRESH BUTTON
// ==============================

refreshButton.addEventListener("click", loadDashboard);


// ==============================
// 11. INITIALIZATION
// ==============================

async function init() {

    try {
        const user = await getCurrentAdmin();

        if (user) {
            await showDashboard(user);
        } else {
            showLogin();
        }

    } catch (error) {
        logout();
        showLogin();

        loginError.textContent = error.message;
    }
}

init();
