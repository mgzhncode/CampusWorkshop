// bookings.html: the student's own bookings.

import { cancelBooking, getMyBookings } from "./api.js";
import { getCurrentUser, goToLogin } from "./auth.js";
import { createCover } from "./covers.js";
import {
    confirmCancel, dateBadge, el, formatDate, formatHours, hasStarted,
    renderHeader, showContent, showError, showLoading, showState
} from "./ui.js";

const list = document.getElementById("bookings");
const tabs = document.getElementById("tabs");
const message = document.getElementById("message");

let bookings = [];
let activeTab = "upcoming";

const filters = {
    upcoming: (item) => item.status === "confirmed" && !hasStarted(item),
    past: (item) => item.status === "confirmed" && hasStarted(item),
    cancelled: (item) => item.status === "cancelled"
};

const emptyText = {
    upcoming: ["No upcoming bookings", "Choose a workshop and book your place."],
    past: ["No past workshops", "Workshops you booked will appear here after they start."],
    cancelled: ["No cancelled bookings", "Bookings you cancel will appear here."]
};


function setMessage(text, type = "") {
    message.textContent = text;
    message.className = `message ${type}`;
}


function createRow(booking) {
    const cancelButton = filters.upcoming(booking)
        ? el("button", {
            type: "button", className: "button secondary small",
            "aria-label": `Cancel booking: ${booking.title}`,
            onclick: (event) => handleCancel(event.target, booking)
        }, "Cancel")
        : null;

    return el("article", { className: "card booking" },
        el("div", { className: "cover" }, createCover(booking.title), dateBadge(booking.starts_at)),
        el("div", { className: "card-body" },
            el("h2", {}, el("a", { href: `workshop.html?id=${booking.workshop_id}` }, booking.title)),
            el("p", { className: "muted" },
                [formatDate(booking.starts_at), formatHours(booking), booking.location].filter(Boolean).join(", "))),
        cancelButton);
}


function render() {
    for (const button of tabs.children) {
        button.setAttribute("aria-pressed", String(button.dataset.tab === activeTab));
    }

    const visible = bookings.filter(filters[activeTab]);
    if (visible.length > 0) {
        showContent(list, ...visible.map(createRow));
    } else {
        showState(list, ...emptyText[activeTab],
            el("a", { href: "index.html", className: "button" }, "Browse workshops"));
    }
}


async function handleCancel(button, booking) {
    if (!(await confirmCancel(booking.title))) return;

    button.disabled = true;
    try {
        await cancelBooking(booking.id);
        setMessage(`Booking for “${booking.title}” is cancelled.`, "success");
    } catch (error) {
        if (error.status === 401) return goToLogin();
        setMessage(error.message, "error");
    }
    await load();   // show what is really saved in the database
}


async function load() {
    try {
        const user = await getCurrentUser();
        if (!user) return goToLogin();   // this page is for signed-in students only

        renderHeader(user);
        bookings = await getMyBookings();
        render();
    } catch (error) {
        showError(list, error, start);
    }
}

function start() {
    showLoading(list);
    load();
}


tabs.addEventListener("click", (event) => {
    const tab = event.target.dataset.tab;
    if (!tab || list.hasAttribute("aria-busy")) return;
    activeTab = tab;
    setMessage("");
    render();
});

renderHeader(null);
start();
