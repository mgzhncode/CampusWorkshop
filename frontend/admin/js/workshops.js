
// ==============================
// 1. IMPORTS
// ==============================

import { apiRequest } from "./api.js";


// ==============================
// 2. WORKSHOP MANAGEMENT
// ==============================

export function setupWorkshopCreation(onSuccess) {

    const modal = document.getElementById("workshop-modal");
    const form = document.getElementById("workshop-form");

    const modalTitle = document.getElementById("modal-title");
    const modalDescription = document.getElementById("modal-description");

    const errorMessage = document.getElementById("workshop-error");
    const feedback = document.getElementById("workshop-feedback");

    const createButton = document.getElementById("create-workshop-button");
    const closeButton = document.getElementById("close-modal");
    const cancelButton = document.getElementById("cancel-workshop");
    const saveButton = document.getElementById("save-workshop");

    const table = document.getElementById("management-table");

    const titleInput = document.getElementById("workshop-title");
    const descriptionInput = document.getElementById("workshop-description");
    const locationInput = document.getElementById("workshop-location");
    const dateInput = document.getElementById("workshop-date");
    const endDateInput = document.getElementById("workshop-end-date");
    const capacityInput = document.getElementById("workshop-capacity");

    let editingId = null;
    let originalDateValue = null;
    let originalStartDate = null;
    let originalEndValue = null;
    let originalEndDate = null;

    let busy = false;


    // ==============================
    // 3. DATE CONVERSION
    // ==============================

    function toLocalDateTime(value) {

        const date = new Date(value);

        const offset = date.getTimezoneOffset() * 60000;

        return new Date(date.getTime() - offset)
            .toISOString()
            .slice(0, 16);
    }


    // ==============================
    // 4. OPEN CREATE FORM
    // ==============================

    createButton.addEventListener("click", () => {

        if (busy || modal.open) return;

        editingId = null;
        originalDateValue = null;
        originalStartDate = null;
        originalEndValue = null;
        originalEndDate = null;

        form.reset();

        errorMessage.textContent = "";

        modalTitle.textContent = "Create workshop";

        modalDescription.textContent =
            "Add a new workshop to the campus catalog.";

        saveButton.textContent = "Create workshop";

        modal.showModal();
    });


    // ==============================
    // 5. OPEN EDIT FORM
    // ==============================

    async function openEditForm(id) {

        if (busy || modal.open) return;

        busy = true;

        feedback.textContent = "Loading workshop...";

        try {

            const data = await apiRequest(`/workshops/${id}`);

            const workshop = data.workshop;

            editingId = workshop.id;

            form.reset();

            errorMessage.textContent = "";

            modalTitle.textContent = "Edit workshop";

            modalDescription.textContent =
                "Update workshop information.";

            saveButton.textContent = "Save changes";


            // FILL EXISTING VALUES

            titleInput.value = workshop.title;

            descriptionInput.value = workshop.description || "";

            locationInput.value = workshop.location || "";

            dateInput.value =
                toLocalDateTime(workshop.starts_at);

            originalDateValue = dateInput.value;

            originalStartDate = workshop.starts_at;

            endDateInput.value = toLocalDateTime(workshop.ends_at);
            originalEndValue = endDateInput.value;
            originalEndDate = workshop.ends_at;

            capacityInput.value = workshop.capacity;

            capacityInput.min =
                Math.max(1, workshop.booked);

            feedback.textContent = "";

            modal.showModal();

        } catch (error) {

            feedback.textContent =
                `Unable to load workshop: ${error.message}`;

        } finally {

            busy = false;
        }
    }


    // ==============================
    // 6. CLOSE MODAL
    // ==============================

    closeButton.addEventListener("click", () => {

        if (!busy) modal.close();
    });

    cancelButton.addEventListener("click", () => {

        if (!busy) modal.close();
    });

    modal.addEventListener("cancel", event => {

        if (busy) event.preventDefault();
    });

    modal.addEventListener("close", () => {

        capacityInput.min = "1";
    });


    // ==============================
    // 7. SAVE WORKSHOP
    // ==============================

    form.addEventListener("submit", async event => {

        event.preventDefault();

        if (busy) return;

        busy = true;

        const isEditing = editingId !== null;

        errorMessage.textContent = "";

        saveButton.disabled = true;
        closeButton.disabled = true;
        cancelButton.disabled = true;

        saveButton.textContent = "Saving...";

        try {

            const title = titleInput.value.trim();

            const description =
                descriptionInput.value.trim();

            const location =
                locationInput.value.trim();

            const capacity = Number(capacityInput.value);

            const dateChanged = dateInput.value !== originalDateValue;
            const endChanged = endDateInput.value !== originalEndValue;

            // Preserve the original server timestamp when an edit does not change
            // its datetime-local field (including seconds and timezone).
            const startDate = new Date(isEditing && !dateChanged
                ? originalStartDate : dateInput.value);
            const endDate = new Date(isEditing && !endChanged
                ? originalEndDate : endDateInput.value);


            // VALIDATION

            if (!title) {

                throw new Error(
                    "Workshop title is required."
                );
            }

            if (!Number.isInteger(capacity) || capacity < 1 || capacity > 10000) {

                throw new Error(
                    "Capacity must be between 1 and 10000."
                );
            }

            if (Number.isNaN(startDate.getTime())) {

                throw new Error(
                    "Enter a valid start date."
                );
            }

            if (Number.isNaN(endDate.getTime())) {
                throw new Error("Enter a valid end date.");
            }

            if (endDate <= startDate) {
                throw new Error("End date and time must be after the start date and time.");
            }

            if ((!isEditing || dateChanged) &&
                startDate <= new Date()) {

                throw new Error(
                    "Start date must be in the future."
                );
            }


            // PREPARE DATA

            const workshop = {
                title,
                description,
                location,
                capacity
            };

            // POST requires both dates. PUT is partial: omit unchanged dates
            // so ordinary title/capacity edits do not reschedule a workshop.
            if (!isEditing || dateChanged) {
                workshop.starts_at = startDate.toISOString();
            }

            if (!isEditing || endChanged) {
                workshop.ends_at = endDate.toISOString();
            }


            // SELECT HTTP METHOD AND ENDPOINT

            const endpoint = isEditing
                ? `/workshops/${editingId}`
                : "/workshops";

            const method = isEditing
                ? "PUT"
                : "POST";


            // SEND REQUEST

            await apiRequest(endpoint, {

                method: method,

                body: JSON.stringify(workshop)
            });


            // SUCCESS

            modal.close();

            form.reset();

            const updated = await onSuccess();

            const message = isEditing
                ? "Workshop updated successfully."
                : "Workshop created successfully.";

            feedback.textContent = updated === false
                ? `${message} Data refresh failed.`
                : message;

        } catch (error) {

            if (error.status === 401) {
                return;
            }

            if (modal.open) {

                errorMessage.textContent = error.message;

            } else {

                feedback.textContent =
                    `Workshop saved, but refresh failed: ${error.message}`;
            }

        } finally {
            busy = false;

            saveButton.disabled = false;
            closeButton.disabled = false;
            cancelButton.disabled = false;

            saveButton.textContent = isEditing
                ? "Save changes"
                : "Create workshop";
        }
    });


    // ==============================
    // 8. DELETE WORKSHOP
    // ==============================

    async function deleteWorkshop(id, title) {

        if (busy || modal.open) return;

        const confirmed = window.confirm(
            `Delete "${title}"?\n\n` +
            "All associated bookings will also be deleted.\n" +
            "This action cannot be undone."
        );

        if (!confirmed) return;

        busy = true;

        feedback.textContent = "Deleting workshop...";

        let deleted = false;

        try {

            await apiRequest(`/workshops/${id}`, {

                method: "DELETE"
            });

            deleted = true;

            const updated = await onSuccess();

            feedback.textContent = updated === false
                ? "Workshop deleted, but data refresh failed."
                : "Workshop deleted successfully.";

        } catch (error) {

            feedback.textContent = deleted
                ? "Workshop deleted, but data refresh failed."
                : `Unable to delete workshop: ${error.message}`;

        } finally {

            busy = false;
        }
    }


    // ==============================
    // 9. TABLE EVENTS
    // ==============================

    table.addEventListener("click", async event => {

        const button = event.target.closest(
            "button[data-action]"
        );

        if (!button || busy || modal.open) return;

        const id = button.dataset.id;

        const action = button.dataset.action;

        if (action === "edit") {

            await openEditForm(id);

        } else if (action === "delete") {

            await deleteWorkshop(
                id,
                button.dataset.title
            );
        }
    });
}
