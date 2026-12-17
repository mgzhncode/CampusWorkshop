// index.html: the workshop catalog with search and filters.

import { getMyBookings, getWorkshops } from "./api.js";
import { getCurrentUser } from "./auth.js";
import { createCover, createPicture } from "./covers.js";
import {
    dateBadge, el, formatDate, formatHours, hasStarted,
    renderHeader, showContent, showError, showLoading, showState
} from "./ui.js";

const WEEK = 7 * 24 * 60 * 60 * 1000;

const form = document.getElementById("filters");
const search = document.getElementById("search");
const period = document.getElementById("period");
const available = document.getElementById("available");
const count = document.getElementById("count");
const list = document.getElementById("workshops");

let bookedIds = new Set();   // workshops the student has already booked
let lastRequest = 0;


function createCard(workshop) {
    let badge;
    if (bookedIds.has(workshop.id)) badge = el("span", { className: "badge booked" }, "Booked");
    else if (hasStarted(workshop)) badge = el("span", { className: "badge" }, "Finished");
    else if (workshop.is_full) badge = el("span", { className: "badge full" }, "Full");
    else badge = el("span", { className: "badge free" }, `${workshop.available} of ${workshop.capacity} free`);

    return el("article", { className: "card workshop-card" },
        el("div", { className: "cover" }, createCover(workshop.title), dateBadge(workshop.starts_at)),
        el("div", { className: "card-body" },
            el("h2", {}, el("a", { href: `workshop.html?id=${workshop.id}` }, workshop.title)),
            el("p", { className: "muted" },
                el("span", { className: "visually-hidden" }, `${formatDate(workshop.starts_at)}, `),
                [formatHours(workshop), workshop.location].filter(Boolean).join(", ")),
            workshop.description ? el("p", { className: "clamp" }, workshop.description) : null,
            badge));
}


// The nearest workshop that still has free places is shown at the top of the page.
async function showNextWorkshop() {
    const [next] = await getWorkshops({ upcoming: true, available: true });
    if (!next) return;

    document.getElementById("next-workshop").replaceChildren(
        el("a", { href: `workshop.html?id=${next.id}`, className: "next" },
            dateBadge(next.starts_at),
            el("span", {}, "Next with free places", el("strong", {}, next.title))));
}


async function loadWorkshops() {
    // While the student types, an older answer can arrive after a newer one.
    // Only the answer to the latest request is shown.
    const requestNumber = ++lastRequest;
    const q = search.value.trim();

    count.textContent = "";
    showLoading(list);

    try {
        let workshops = await getWorkshops({
            q,
            upcoming: period.value !== "all",
            available: available.checked
        });
        if (requestNumber !== lastRequest) return;

        if (period.value === "week") {
            const limit = Date.now() + WEEK;
            workshops = workshops.filter((item) => new Date(item.starts_at) <= limit);
        }

        if (workshops.length > 0) {
            count.textContent = `${workshops.length} ${workshops.length === 1 ? "workshop" : "workshops"}`;
            showContent(list, ...workshops.map(createCard));
        } else if (q || available.checked || period.value !== "upcoming") {
            showState(list, "No workshops found", "Try another search or clear the filters.",
                el("button", { type: "button", className: "button secondary", onclick: clearFilters }, "Clear filters"));
        } else {
            showState(list, "No upcoming workshops", "New workshops will appear here.");
        }
    } catch (error) {
        if (requestNumber === lastRequest) showError(list, error, start);
    }
}


// Filters are kept in the address, so they survive reload and the Back button.
function saveFilters() {
    const params = new URLSearchParams();
    if (search.value.trim()) params.set("q", search.value.trim());
    if (period.value !== "upcoming") params.set("period", period.value);
    if (available.checked) params.set("available", "true");
    history.replaceState(null, "", params.size ? `?${params}` : location.pathname);
}

function readFilters() {
    const params = new URLSearchParams(location.search);
    search.value = params.get("q") || "";
    period.value = ["week", "all"].includes(params.get("period")) ? params.get("period") : "upcoming";
    available.checked = params.get("available") === "true";
}

function applyFilters() {
    saveFilters();
    loadWorkshops();
}

function clearFilters() {
    form.reset();
    applyFilters();
    search.focus();
}


async function start() {
    showLoading(list);
    try {
        const user = await getCurrentUser();
        renderHeader(user);
        if (user) {
            const bookings = await getMyBookings();
            bookedIds = new Set(
                bookings.filter((item) => item.status === "confirmed").map((item) => item.workshop_id)
            );
        }
        await Promise.all([loadWorkshops(), showNextWorkshop()]);
    } catch (error) {
        showError(list, error, start);
    }
}


// Wait until the student stops typing for 300 ms before sending a request.
let typingTimer;
search.addEventListener("input", () => {
    clearTimeout(typingTimer);
    typingTimer = setTimeout(applyFilters, 300);
});
period.addEventListener("change", applyFilters);
available.addEventListener("change", applyFilters);
form.addEventListener("submit", (event) => {
    event.preventDefault();
    clearTimeout(typingTimer);
    applyFilters();
});

renderHeader(null);
document.getElementById("hero-picture").append(createPicture("hero"));
readFilters();
start();
