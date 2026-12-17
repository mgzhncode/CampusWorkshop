
// ==============================
// 1. IMPORTS
// ==============================

import { apiRequest } from "./api.js";


// ==============================
// 2. INITIALIZATION
// ==============================

export function setupBookings(onChange) {

    const table = document.getElementById("bookings-table");

    const feedback =
        document.getElementById("bookings-feedback");

    const refreshButton =
        document.getElementById("refresh-bookings");

    const searchInput =
        document.getElementById("booking-search");

    const filterSelect =
        document.getElementById("booking-filter");

    const resetButton =
        document.getElementById("reset-booking-filters");

    const bookingCount =
        document.getElementById("booking-count");

    let allBookings = [];

    let busy = false;

    let requestVersion = 0;


    // ==============================
    // 3. RESET DATA
    // ==============================

    function reset() {

        requestVersion++;

        busy = false;

        allBookings = [];

        table.replaceChildren();

        feedback.textContent = "";

        bookingCount.textContent = "";

        searchInput.value = "";

        filterSelect.value = "all";

        refreshButton.disabled = false;

        document.getElementById("booking-total")
            .textContent = "—";

        document.getElementById("booking-confirmed")
            .textContent = "—";

        document.getElementById("booking-cancelled")
            .textContent = "—";
    }


    // ==============================
    // 4. REQUEST HANDLING
    // ==============================

    async function runRequest(task) {

        if (busy) return;

        busy = true;

        const version = ++requestVersion;

        const isCurrent = () =>
            version === requestVersion;

        refreshButton.disabled = true;

        try {

            await task(isCurrent);

        } catch (error) {

            if (isCurrent()) {

                feedback.textContent =
                    `Request failed: ${error.message}`;
            }

        } finally {

            if (isCurrent()) {

                busy = false;

                refreshButton.disabled = false;
            }
        }
    }


    // ==============================
    // 5. LOAD BOOKINGS
    // ==============================

    async function loadBookings(isCurrent) {

        const data = await apiRequest("/bookings");

        if (!isCurrent()) return;

        allBookings = data.bookings;

        renderStatistics();

        applyFilters();

        feedback.textContent = allBookings.length
            ? "Data updated successfully."
            : "No bookings yet.";
    }


    async function open() {

        await runRequest(async isCurrent => {

            feedback.textContent =
                "Loading bookings...";

            await loadBookings(isCurrent);
        });
    }


    // ==============================
    // 6. STATISTICS
    // ==============================

    function renderStatistics() {

        const total = allBookings.length;

        const confirmed = allBookings.filter(
            booking => booking.status === "confirmed"
        ).length;

        const cancelled = allBookings.filter(
            booking => booking.status === "cancelled"
        ).length;

        document.getElementById("booking-total")
            .textContent = total;

        document.getElementById("booking-confirmed")
            .textContent = confirmed;

        document.getElementById("booking-cancelled")
            .textContent = cancelled;
    }


    // ==============================
    // 7. DATE FORMATTING
    // ==============================

    function formatDate(value) {

        if (!value) return "—";

        // FastAPI returns timezone-aware ISO timestamps; accept legacy UTC strings too.

        const normalized =
            /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
                ? value.replace(" ", "T") + "Z"
                : value;

        const date = new Date(normalized);

        return Number.isNaN(date.getTime())
            ? value
            : date.toLocaleString();
    }


    // ==============================
    // 8. RENDER TABLE
    // ==============================

    function renderTable(bookings) {

        table.replaceChildren();

        if (!bookings.length) {

            const row = table.insertRow();

            const cell = row.insertCell();

            cell.colSpan = 7;

            cell.textContent = "No bookings found.";

            return;
        }

        bookings.forEach(booking => {

            const row = table.insertRow();

            const values = [

                `#${booking.id}`,

                booking.name,

                booking.email,

                booking.title,

                formatDate(booking.created_at)
            ];

            values.forEach(value => {

                const cell = row.insertCell();

                cell.textContent = value;
            });


            // STATUS

            const statusCell = row.insertCell();

            const status = document.createElement("span");

            const isConfirmed =
                booking.status === "confirmed";

            status.className = isConfirmed
                ? "status available"
                : "status cancelled";

            status.textContent = isConfirmed
                ? "Confirmed"
                : "Cancelled";

            statusCell.appendChild(status);


            // ACTIONS

            const actionsCell = row.insertCell();

            if (isConfirmed) {

                const cancelButton =
                    document.createElement("button");

                cancelButton.type = "button";

                cancelButton.className =
                    "action-button delete-button";

                cancelButton.textContent =
                    "Cancel booking";

                cancelButton.dataset.bookingId =
                    booking.id;

                actionsCell.appendChild(cancelButton);

            } else {

                actionsCell.textContent = "—";
            }
        });
    }


    // ==============================
    // 9. SEARCH AND FILTERING
    // ==============================

    function applyFilters() {

        const query = searchInput.value
            .trim()
            .toLowerCase();

        const selectedStatus = filterSelect.value;

        const filteredBookings = allBookings.filter(booking => {

            const searchableText = [

                booking.id,

                booking.name,

                booking.email,

                booking.title

            ].join(" ").toLowerCase();

            const matchesSearch =
                searchableText.includes(query);

            const matchesStatus =
                selectedStatus === "all" ||
                selectedStatus === booking.status;

            return matchesSearch && matchesStatus;
        });

        renderTable(filteredBookings);

        bookingCount.textContent =
            `Showing ${filteredBookings.length} of ${allBookings.length} bookings`;
    }


    // ==============================
    // 10. CANCEL BOOKING
    // ==============================

    async function cancelBooking(id) {

        if (busy) return;

        const confirmed = window.confirm(
            `Cancel booking #${id}?\n\n` +
            "The reserved seat will become available."
        );

        if (!confirmed) return;

        await runRequest(async isCurrent => {

            feedback.textContent =
                "Cancelling booking...";

            await apiRequest(`/bookings/${id}`, {

                method: "DELETE"
            });

            if (!isCurrent()) return;

            // The cancellation succeeded.
            // Reload statistics and reservation history.

            try {

                const updated = await onChange();

                if (!isCurrent()) return;

                await loadBookings(isCurrent);

                if (!isCurrent()) return;

                feedback.textContent = updated === false
                    ? "Booking cancelled. Dashboard refresh failed."
                    : "Booking cancelled successfully.";

            } catch (error) {

                if (isCurrent()) {

                    feedback.textContent =
                        "Booking cancelled, but data refresh failed. Refresh the page.";
                }
            }
        });
    }


    // ==============================
    // 11. EVENT LISTENERS
    // ==============================

    refreshButton.addEventListener("click", open);

    searchInput.addEventListener("input", applyFilters);

    filterSelect.addEventListener("change", applyFilters);

    resetButton.addEventListener("click", () => {

        searchInput.value = "";

        filterSelect.value = "all";

        applyFilters();
    });

    table.addEventListener("click", event => {

        const button = event.target.closest(
            "button[data-booking-id]"
        );

        if (!button || busy) return;

        cancelBooking(button.dataset.bookingId);
    });


    // ==============================
    // 12. PUBLIC FUNCTIONS
    // ==============================

    return { open, reset };
}
