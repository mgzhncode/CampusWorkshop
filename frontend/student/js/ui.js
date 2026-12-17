// Small helpers shared by all pages.

import { loginUrl, logout } from "./auth.js";

// Creates an element. Text is added as a text node and never as HTML,
// so a workshop title such as "<script>" is shown as plain text.
export function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
        if (key.includes("-") || key === "role") node.setAttribute(key, value);
        else node[key] = value;
    }
    node.append(...children.filter((child) => child !== null && child !== undefined));
    return node;
}


// HEADER

export function renderHeader(user) {
    const current = location.pathname.split("/").pop() || "index.html";

    const navLink = (href, text) => {
        const link = el("a", { href }, text);
        if (href === current) link.setAttribute("aria-current", "page");
        return link;
    };

    const account = user
        ? [
            el("span", { className: "user-name" }, user.name),
            el("button", { type: "button", className: "button secondary small", onclick: logout }, "Sign out")
        ]
        : [
            el("a", { href: loginUrl() }, "Sign in"),
            el("a", { href: "register.html", className: "button small" }, "Create account")
        ];

    document.getElementById("site-header").replaceChildren(
        el("a", { href: "index.html", className: "brand" },
            el("span", { className: "logo", "aria-hidden": "true" }, "CW"),
            "CampusWorkshop"),
        el("nav", { "aria-label": "Main" },
            navLink("index.html", "Workshops"),
            user ? navLink("bookings.html", "My Bookings") : null,
            // Only hides the link. The backend checks the role on every admin request.
            user?.role === "admin" ? el("a", { href: "../admin/" }, "Admin Portal") : null
        ),
        el("div", { className: "account" }, ...account)
    );
}


// LOADING, EMPTY AND ERROR STATES

export function showLoading(container) {
    container.setAttribute("aria-busy", "true");
    container.replaceChildren(el("p", { className: "state muted", role: "status" }, "Loading…"));
}

export function showState(container, title, text, action = null) {
    container.removeAttribute("aria-busy");
    container.replaceChildren(
        el("div", { className: "state" }, el("h2", {}, title), el("p", { className: "muted" }, text), action)
    );
}

export function showError(container, error, retry) {
    showState(container, "Something went wrong", error.message,
        el("button", { type: "button", className: "button", onclick: retry }, "Try again"));
}

export function showContent(container, ...children) {
    container.removeAttribute("aria-busy");
    container.replaceChildren(...children);
}


// FORMS

// errors: { email: "Enter your email", ... }. Returns true when there are none.
export function showFieldErrors(form, errors) {
    for (const input of form.querySelectorAll("input")) {
        const text = errors[input.id] || "";
        input.setAttribute("aria-invalid", String(Boolean(text)));
        document.getElementById(`${input.id}-error`).textContent = text;
    }
    form.querySelector("[aria-invalid='true']")?.focus();
    return Object.keys(errors).length === 0;
}

export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);


// DATES (the API sends UTC, the browser shows local time)

const format = (value, options) => new Intl.DateTimeFormat("en-GB", options).format(new Date(value));
const formatTime = (value) => format(value, { hour: "2-digit", minute: "2-digit" });

export const formatDate = (value) =>
    format(value, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export const formatHours = (item) => `${formatTime(item.starts_at)}–${formatTime(item.ends_at)}`;

export const hasStarted = (item) => new Date(item.starts_at) <= new Date();

export function dateBadge(value) {
    return el("div", { className: "date-badge", "aria-hidden": "true" },
        el("strong", {}, format(value, { day: "numeric" })),
        el("span", {}, format(value, { month: "short" }), el("br"), format(value, { weekday: "short" })));
}


// CONFIRMATION WINDOW. Resolves to true or false.

export function confirmCancel(title) {
    return new Promise((resolve) => {
        const dialog = el("dialog", { "aria-labelledby": "dialog-title" },
            el("h2", { id: "dialog-title" }, "Cancel this booking?"),
            el("p", {}, `Your place at “${title}” will become free for other students.`),
            el("form", { method: "dialog", className: "actions" },
                el("button", { value: "no", className: "button secondary" }, "Keep booking"),
                el("button", { value: "yes", className: "button danger" }, "Cancel booking")));

        dialog.addEventListener("close", () => {
            dialog.remove();
            resolve(dialog.returnValue === "yes");
        });
        document.body.append(dialog);
        dialog.showModal();
    });
}
