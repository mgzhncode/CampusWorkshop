// workshop.html?id=1: workshop details, booking and cancellation.

import { bookWorkshop, cancelBooking, getMyBookings, getWorkshop } from "./api.js";
import { getCurrentUser, goToLogin, loginUrl } from "./auth.js";
import { createCover } from "./covers.js";
import {
    confirmCancel, el, formatDate, formatHours, hasStarted,
    renderHeader, showContent, showError, showLoading, showState
} from "./ui.js";

const container = document.getElementById("workshop");
const id = new URLSearchParams(location.search).get("id");


// Decides what the student can do with this workshop now.
function createAction(workshop, user, booking) {
    if (hasStarted(workshop)) {
        return el("p", { className: "muted" }, "This workshop has already started.");
    }
    if (booking) {
        return el("div", { className: "actions" },
            el("span", { className: "badge booked" }, "You have a place"),
            el("button", {
                type: "button", className: "button danger",
                onclick: (event) => handleCancel(event.target, booking, workshop)
            }, "Cancel booking"));
    }
    if (workshop.is_full) {
        return el("button", { type: "button", className: "button", disabled: true }, "Workshop is full");
    }
    if (!user) {
        return el("a", { href: loginUrl(), className: "button" }, "Sign in to book");
    }
    return el("button", {
        type: "button", className: "button",
        onclick: (event) => handleBook(event.target)
    }, "Book a place");
}


// One square for every seat: taken, free, and the student's own seat.
function createSeats(workshop, booking) {
    if (workshop.capacity > 100) return null;   // too many to draw

    const seats = [];
    for (let i = 0; i < workshop.capacity; i++) {
        let type = i < workshop.booked ? "taken" : "free";
        if (booking && i === workshop.booked - 1) type = "mine";
        seats.push(el("span", { className: `seat ${type}` }));
    }

    const legend = (type, text) =>
        el("span", {}, el("span", { className: `seat ${type}` }), text);

    // The same numbers are in the "Free places" row, so screen readers skip the picture.
    return el("div", { className: "seats", "aria-hidden": "true" },
        el("div", { className: "seat-map" }, ...seats),
        el("div", { className: "seat-legend muted" },
            legend("free", "Free"), legend("taken", "Taken"), booking ? legend("mine", "You") : null));
}


function render(workshop, user, booking, message) {
    document.title = `${workshop.title} | CampusWorkshop`;

    const row = (name, value) => el("div", {}, el("dt", {}, name), el("dd", {}, value));

    showContent(container,
        el("article", { className: "card details" },
            el("div", { className: "cover" }, createCover(workshop.title)),
            el("h1", {}, workshop.title),
            el("dl", {},
                row("Date", formatDate(workshop.starts_at)),
                row("Time", formatHours(workshop)),
                row("Place", workshop.location || "To be announced"),
                row("Free places", `${workshop.available} of ${workshop.capacity}`)),
            el("p", { className: "description" }, workshop.description || "No description yet."),
            createSeats(workshop, booking),
            el("p", {
                id: "message", role: "status",
                className: `message ${message?.type || ""}`
            }, message?.text || ""),
            createAction(workshop, user, booking)));
}


// Always loads fresh data, so the number of free places is correct.
async function load(message = null) {
    try {
        const user = await getCurrentUser();
        renderHeader(user);

        const [workshop, bookings] = await Promise.all([
            getWorkshop(id),
            user ? getMyBookings() : []
        ]);
        const booking = bookings.find(
            (item) => item.workshop_id === workshop.id && item.status === "confirmed"
        );
        render(workshop, user, booking, message);
    } catch (error) {
        if ([400, 404, 422].includes(error.status)) showNotFound();
        else showError(container, error, start);
    }
}


async function handleBook(button) {
    button.disabled = true;   // protects from a double click
    button.textContent = "Booking…";
    try {
        await bookWorkshop(id);
        await load({ type: "success", text: "Your place is booked." });
    } catch (error) {
        await handleActionError(error);
    }
}

async function handleCancel(button, booking, workshop) {
    if (!(await confirmCancel(workshop.title))) return;

    button.disabled = true;
    button.textContent = "Cancelling…";
    try {
        await cancelBooking(booking.id);
        await load({ type: "success", text: "Your booking is cancelled." });
    } catch (error) {
        await handleActionError(error);
    }
}

// For example 409: someone took the last place while this page was open.
async function handleActionError(error) {
    if (error.status === 401) goToLogin();
    else await load({ type: "error", text: error.message });
}


function showNotFound() {
    showState(container, "Workshop not found", "It may have been deleted.",
        el("a", { href: "index.html", className: "button" }, "All workshops"));
}

function start() {
    showLoading(container);
    load();
}

renderHeader(null);
if (id) start();
else showNotFound();
