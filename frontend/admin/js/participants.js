
// ==============================
// 1. IMPORTS
// ==============================

import { apiRequest } from "./api.js";


// ==============================
// 2. INITIALIZATION
// ==============================

export function setupParticipants(onChange) {

    const select = document.getElementById(
        "participant-workshop-select"
    );

    const table = document.getElementById(
        "participants-table"
    );

    const feedback = document.getElementById(
        "participants-feedback"
    );

    const refreshButton = document.getElementById(
        "refresh-participants"
    );

    const capacityElement = document.getElementById(
        "participant-capacity"
    );

    const bookedElement = document.getElementById(
        "participant-booked"
    );

    const availableElement = document.getElementById(
        "participant-available"
    );

    let busy = false;
    let requestVersion = 0;


    // ==============================
    // 3. CLEAR DATA
    // ==============================

    function clearDetails() {

        table.replaceChildren();

        capacityElement.textContent = "—";
        bookedElement.textContent = "—";
        availableElement.textContent = "—";
    }

    function reset() {

        requestVersion++;

        busy = false;

        select.replaceChildren();

        clearDetails();

        feedback.textContent = "";

        select.disabled = false;
        refreshButton.disabled = false;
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

        select.disabled = true;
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

                select.disabled = false;
                refreshButton.disabled = false;
            }
        }
    }


    // ==============================
    // 5. LOAD WORKSHOPS
    // ==============================

    async function open() {

        await runRequest(async isCurrent => {

            const previousId = select.value;

            feedback.textContent =
                "Loading workshops...";

            clearDetails();

            const data = await apiRequest("/workshops");

            if (!isCurrent()) return;

            const workshops = data.workshops;

            select.replaceChildren();

            if (!workshops.length) {

                const option =
                    document.createElement("option");

                option.value = "";
                option.textContent = "No workshops";

                select.appendChild(option);

                feedback.textContent =
                    "No workshops available.";

                return;
            }

            workshops.forEach(workshop => {

                const option =
                    document.createElement("option");

                option.value = workshop.id;

                option.textContent = workshop.title;

                select.appendChild(option);
            });


            // Keep the previously selected workshop

            const exists = workshops.some(
                workshop =>
                    String(workshop.id) === previousId
            );

            if (exists) {

                select.value = previousId;
            }

            await loadDetails(select.value, isCurrent);
        });
    }


    // ==============================
    // 6. LOAD PARTICIPANTS
    // ==============================

    async function loadDetails(id, isCurrent) {

        clearDetails();

        if (!id) {

            feedback.textContent =
                "Please select a workshop.";

            return;
        }

        feedback.textContent =
            "Loading participants...";

        const [workshopData, participantData] =
            await Promise.all([

                apiRequest(`/workshops/${id}`),

                apiRequest(
                    `/workshops/${id}/participants`
                )
            ]);

        if (!isCurrent()) return;

        const workshop = workshopData.workshop;

        const participants =
            participantData.participants;


        // UPDATE STATISTICS

        capacityElement.textContent =
            workshop.capacity;

        bookedElement.textContent =
            workshop.booked;

        availableElement.textContent =
            workshop.available;


        // RENDER TABLE

        renderParticipants(participants);

        feedback.textContent = participants.length
            ? `${participants.length} registered participant(s).`
            : "No participants registered yet.";
    }


    // ==============================
    // 7. RENDER PARTICIPANTS
    // ==============================

    function formatDate(value) {

        if (!value) return "—";

        const normalized =
            /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
                ? value.replace(" ", "T") + "Z"
                : value;

        const date = new Date(normalized);

        return Number.isNaN(date.getTime())
            ? value
            : date.toLocaleString();
    }
    function renderParticipants(participants) {

        table.replaceChildren();

        if (!participants.length) {

            const row = table.insertRow();

            const cell = row.insertCell();

            cell.colSpan = 6;

            cell.textContent =
                "No registered participants.";

            return;
        }

        participants.forEach((participant, index) => {

            const row = table.insertRow();

            const values = [
                index + 1,
                participant.name,
                participant.email,
                formatDate(participant.booked_at)
            ];  

            values.forEach(value => {

                const cell = row.insertCell();

                cell.textContent = value;
            });


            // STATUS

            const statusCell = row.insertCell();

            const status = document.createElement("span");

            status.className = "status available";

            status.textContent = "Confirmed";

            statusCell.appendChild(status);


            // CANCEL BUTTON

            const actionsCell = row.insertCell();

            const cancelButton =
                document.createElement("button");

            cancelButton.type = "button";

            cancelButton.className =
                "action-button delete-button";

            cancelButton.textContent =
                "Cancel booking";

            cancelButton.dataset.bookingId =
                participant.booking_id;

            cancelButton.dataset.name =
                participant.name;

            actionsCell.appendChild(cancelButton);
        });
    }


    // ==============================
    // 8. CANCEL REGISTRATION
    // ==============================

    async function cancelRegistration(id, name) {

        if (busy) return;

        const confirmed = window.confirm(
            `Cancel registration for "${name}"?\n\n` +
            "The reserved seat will become available."
        );

        if (!confirmed) return;

        await runRequest(async isCurrent => {

            feedback.textContent =
                "Cancelling registration...";

            await apiRequest(`/bookings/${id}`, {

                method: "DELETE"
            });

            if (!isCurrent()) return;

            try {

                const updated = await onChange();

                if (!isCurrent()) return;

                await loadDetails(
                    select.value,
                    isCurrent
                );

                if (!isCurrent()) return;

                feedback.textContent = updated === false
                    ? "Registration cancelled. Dashboard refresh failed."
                    : "Registration cancelled successfully.";

            } catch (error) {

                if (isCurrent()) {

                    feedback.textContent =
                        "Registration cancelled, but refresh failed.";
                }
            }
        });
    }


    // ==============================
    // 9. EVENTS
    // ==============================

    select.addEventListener("change", () => {

        runRequest(isCurrent =>
            loadDetails(select.value, isCurrent)
        );
    });

    refreshButton.addEventListener("click", open);

    table.addEventListener("click", event => {

        const button = event.target.closest(
            "button[data-booking-id]"
        );

        if (!button || busy) return;

        cancelRegistration(
            button.dataset.bookingId,
            button.dataset.name
        );
    });


    // ==============================
    // 10. PUBLIC FUNCTIONS
    // ==============================

    return { open, reset };
}
