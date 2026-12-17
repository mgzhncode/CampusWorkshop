
// ==============================
// 1. IMPORTS
// ==============================

import { apiRequest } from "./api.js";
import { login, logout, getCurrentAdmin } from "./auth.js";
import { setupWorkshopCreation } from "./workshops.js";
import { setupParticipants } from "./participants.js";
import { setupBookings } from "./bookings.js";
import {
    renderBookingAnalytics,
    renderPopularWorkshop
} from "./analytics.js";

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

// Navigation elements

const overviewSection = document.getElementById("overview-section");
const workshopsSection = document.getElementById("workshops-section");

const navOverview = document.getElementById("nav-overview");
const navWorkshops = document.getElementById("nav-workshops");

const breadcrumb = document.getElementById("breadcrumb");
const participantsSection =
    document.getElementById("participants-section");

const navParticipants =
    document.getElementById("nav-participants");
const bookingsSection =
    document.getElementById("bookings-section");

const navBookings =
    document.getElementById("nav-bookings");

// Search and filter elements

const searchInput =
    document.getElementById("workshop-search");

const filterSelect =
    document.getElementById("workshop-filter");

const resetFiltersButton =
    document.getElementById("reset-filters");

const workshopCount =
    document.getElementById("workshop-count");

let allWorkshops = [];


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

    const modal =
        document.getElementById("workshop-modal");

    if (modal.open) {

        modal.close();
    }

    participants.reset();

    bookings.reset();
}

async function showDashboard(user) {
    loginPage.hidden = true;
    adminPage.hidden = false;

    document.getElementById("admin-name")
        .textContent = user.name;

    showSection("overview");

    await loadDashboard();
}


// ==============================
// 6. LOAD DATA FROM BACKEND
// ==============================
async function loadDashboard() {

    refreshButton.disabled = true;

    dashboardStatus.textContent = "Loading workshops...";

    const feedback =
        document.getElementById("workshop-feedback");

    feedback.textContent = "Loading workshops...";

    try {

        const user = await getCurrentAdmin();

        if (!user) {
            showLogin();
            return false;
        }

        const data = await apiRequest("/workshops");

        const workshops = data.workshops;
        allWorkshops = workshops;

        renderStatistics(workshops);
        renderOccupancy(workshops);
        renderTable(workshops);

        applyFilters();

        renderPopularWorkshop(workshops);

        await renderBookingAnalytics();

        const message = workshops.length
            ? "Data updated successfully."
            : "No workshops found.";

        dashboardStatus.textContent = message;
        feedback.textContent = message;

        return true;

    } catch (error) {

        const message =
            `Unable to load data: ${error.message}`;

        dashboardStatus.textContent = message;
        feedback.textContent = message;

        if (error.status === 401 || error.status === 403) {

            logout();
            showLogin();

            loginError.textContent =
                "Your session has expired. Please sign in.";
        }

        return false;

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

function renderTable(workshops, tableId = "workshops-table") {

    const tbody = document.getElementById(tableId);

    const isManagement = tableId === "management-table";

    tbody.replaceChildren();

    if (!workshops.length) {

        const row = tbody.insertRow();
        const cell = row.insertCell();

        cell.colSpan = isManagement ? 8 : 7;
        cell.textContent = "No workshops available.";

        return;
    }

    workshops.forEach(workshop => {

        const row = tbody.insertRow();

        const values = [
            workshop.title,
            workshop.location || "Not specified",
            new Date(workshop.starts_at).toLocaleString(),
            new Date(workshop.ends_at).toLocaleString(),
            workshop.capacity,
            workshop.booked
        ];

        values.forEach(value => {
            const cell = row.insertCell();
            cell.textContent = value;
        });


        // STATUS

        const statusCell = row.insertCell();

        const status = document.createElement("span");

        const now = new Date();
        const isCompleted = new Date(workshop.ends_at) <= now;
        const isStarted = new Date(workshop.starts_at) <= now;

        if (isCompleted) {
            status.className = "status";
            status.textContent = "Completed";

        } else if (isStarted) {

            status.className = "status";
            status.textContent = "In progress";

        } else if (workshop.is_full) {

            status.className = "status full";
            status.textContent = "Full";

        } else {

            status.className = "status available";
            status.textContent = "Available";
        }

        statusCell.appendChild(status);


        // ADMIN ACTIONS

        if (isManagement) {

            const actionsCell = row.insertCell();

            const actions = document.createElement("div");
            actions.className = "table-actions";


            // EDIT BUTTON

            const editButton = document.createElement("button");

            editButton.type = "button";
            editButton.className = "action-button edit-button";
            editButton.textContent = "Edit";

            editButton.dataset.action = "edit";
            editButton.dataset.id = workshop.id;


            // DELETE BUTTON

            const deleteButton = document.createElement("button");

            deleteButton.type = "button";
            deleteButton.className = "action-button delete-button";
            deleteButton.textContent = "Delete";

            deleteButton.dataset.action = "delete";
            deleteButton.dataset.id = workshop.id;
            deleteButton.dataset.title = workshop.title;


            actions.append(editButton, deleteButton);

            actionsCell.appendChild(actions);
        }
    });
}



// ==============================
// 10. REFRESH BUTTON
// ==============================

refreshButton.addEventListener("click", loadDashboard);


// ==============================
// 11. NAVIGATION
// ==============================


function showSection(section) {

    overviewSection.hidden =
        section !== "overview";

    workshopsSection.hidden =
        section !== "workshops";

    participantsSection.hidden =
        section !== "participants";

    bookingsSection.hidden =
        section !== "bookings";


    navOverview.classList.toggle(
        "active",
        section === "overview"
    );

    navWorkshops.classList.toggle(
        "active",
        section === "workshops"
    );

    navParticipants.classList.toggle(
        "active",
        section === "participants"
    );

    navBookings.classList.toggle(
        "active",
        section === "bookings"
    );


    const sectionNames = {

        overview: "Overview",

        workshops: "Workshops",

        participants: "Participants",

        bookings: "Bookings"
    };

    breadcrumb.textContent =
        `Workspace / ${sectionNames[section]}`;
}



navOverview.addEventListener("click", async () => {

    showSection("overview");

    if (!refreshButton.disabled) {
        await loadDashboard();
    }
});


navWorkshops.addEventListener("click", async () => {

    showSection("workshops");

    if (!refreshButton.disabled) {
        await loadDashboard();
    }
});
navParticipants.addEventListener("click", () => {

    showSection("participants");

    participants.open();
});
navBookings.addEventListener("click", () => {

    showSection("bookings");

    bookings.open();
});


// ==============================
// 12. INITIALIZATION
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


// ==============================
// SEARCH AND FILTERING
// ==============================

function applyFilters() {

    const query = searchInput.value
        .trim()
        .toLowerCase();

    const selectedStatus = filterSelect.value;

    const now = new Date();

    const filteredWorkshops = allWorkshops.filter(workshop => {

        // SEARCH

        const searchableText = [
            workshop.title,
            workshop.description || "",
            workshop.location || ""
        ].join(" ").toLowerCase();

        const matchesSearch =
            searchableText.includes(query);


        // WORKSHOP STATUS

        const isCompleted = new Date(workshop.ends_at) <= now;
        const isStarted = new Date(workshop.starts_at) <= now;

        let status;

        if (isCompleted) {
            status = "completed";

        } else if (isStarted) {

            status = "started";

        } else if (workshop.is_full) {

            status = "full";

        } else {

            status = "available";
        }


        // FILTER

        const matchesStatus =
            selectedStatus === "all" ||
            selectedStatus === status;


        // FINAL RESULT

        return matchesSearch && matchesStatus;
    });


    // RENDER FILTERED TABLE

    renderTable(filteredWorkshops, "management-table");


    // UPDATE WORKSHOP COUNT

    workshopCount.textContent =
        `Showing ${filteredWorkshops.length} of ${allWorkshops.length} workshops`;
}


// SEARCH EVENT

searchInput.addEventListener("input", applyFilters);


// FILTER EVENT

filterSelect.addEventListener("change", applyFilters);


// RESET FILTERS

resetFiltersButton.addEventListener("click", () => {

    searchInput.value = "";

    filterSelect.value = "all";

    applyFilters();
});


setupWorkshopCreation(loadDashboard);

const participants = setupParticipants(loadDashboard);

const bookings = setupBookings(loadDashboard);


// ==============================
// SESSION EXPIRATION
// ==============================

window.addEventListener("admin-session-expired", () => {

    logout();

    showLogin();

    loginError.textContent =
        "Your session has expired. Please sign in again.";
});

init();