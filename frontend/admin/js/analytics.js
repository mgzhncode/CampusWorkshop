
// ==============================
// 1. IMPORTS
// ==============================

import { apiRequest } from "./api.js";


// ==============================
// 2. BOOKING ANALYTICS
// ==============================

export async function renderBookingAnalytics() {

    const feedback =
        document.getElementById("analytics-feedback");

    const chart =
        document.getElementById("booking-chart");

    const token = sessionStorage.getItem("token");

    feedback.textContent = "Loading analytics...";

    const metricIds = [
        "analytics-total",
        "analytics-confirmed",
        "analytics-cancelled",
        "cancellation-rate"
    ];

    metricIds.forEach(id => {
        document.getElementById(id).textContent = "—";
    });

    chart.style.setProperty("--confirmed-share", "0%");
    chart.classList.add("empty");


    try {

        const data = await apiRequest("/bookings");

        if (sessionStorage.getItem("token") !== token) {
            return;
        }

        const bookings = data.bookings;

        const total = bookings.length;

        const confirmed = bookings.filter(
            booking => booking.status === "confirmed"
        ).length;

        const cancelled = bookings.filter(
            booking => booking.status === "cancelled"
        ).length;


        // CALCULATE PERCENTAGES

        const confirmedShare = total > 0
            ? confirmed / total * 100
            : 0;

        const cancellationRate = total > 0
            ? cancelled / total * 100
            : 0;


        // UPDATE VALUES

        document.getElementById("analytics-total")
            .textContent = total;

        document.getElementById("analytics-confirmed")
            .textContent = confirmed;

        document.getElementById("analytics-cancelled")
            .textContent = cancelled;

        document.getElementById("cancellation-rate")
            .textContent = total > 0
                ? `${cancellationRate.toFixed(1)}%`
                : "—";


        // UPDATE CHART

        chart.style.setProperty(
            "--confirmed-share",
            `${confirmedShare}%`
        );

        chart.classList.toggle("empty", total === 0);

        feedback.textContent = total > 0
            ? ""
            : "No booking data yet.";

    } catch (error) {

        if (sessionStorage.getItem("token") !== token) {
            return;
        }

        feedback.textContent =
            `Unable to load analytics: ${error.message}`;
    }
}


// ==============================
// 3. MOST POPULAR WORKSHOP
// ==============================

export function renderPopularWorkshop(workshops) {

    const title =
        document.getElementById("popular-title");

    const bookings =
        document.getElementById("popular-bookings");

    const progress =
        document.getElementById("popular-progress");

    const occupancy =
        document.getElementById("popular-occupancy");


    // NO BOOKINGS

    if (!workshops.length ||
        !workshops.some(workshop => workshop.booked > 0)) {

        title.textContent = "No popular workshop yet";

        bookings.textContent = "No active registrations";

        progress.style.width = "0%";

        occupancy.textContent = "—";

        return;
    }


    // FIND MOST POPULAR WORKSHOP

    const popular = workshops.reduce(
        (best, current) =>
            current.booked > best.booked
                ? current
                : best
    );


    // CALCULATE OCCUPANCY

    const percentage = popular.capacity > 0
        ? Math.round(popular.booked / popular.capacity * 100)
        : 0;


    // UPDATE INTERFACE

    title.textContent = popular.title;

    bookings.textContent =
        `${popular.booked} confirmed registrations`;

    progress.style.width =
        `${Math.min(100, percentage)}%`;

    occupancy.textContent =
        `${percentage}% of capacity occupied`;
}
