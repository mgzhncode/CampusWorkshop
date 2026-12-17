// register.html

import { getToken, register, setToken } from "./api.js";
import { nextPage } from "./auth.js";
import { createPicture } from "./covers.js";
import { isEmail, renderHeader, showFieldErrors } from "./ui.js";

const form = document.getElementById("register-form");
const formError = document.getElementById("form-error");
const button = form.querySelector("button");

if (getToken()) location.replace(nextPage());

renderHeader(null);
document.getElementById("auth-picture").append(createPicture("hero"));
document.getElementById("switch-link").href = `login.html${location.search}`;

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    formError.textContent = "";

    // form.name is the form's own property, so inputs are read from form.elements.
    const { name, email, password, confirm } = form.elements;

    // These checks help the student. The backend checks everything again.
    const errors = {};
    if (name.value.trim().length < 2) errors.name = "Enter at least 2 characters";
    if (!isEmail(email.value.trim())) errors.email = "Enter a valid email address";
    if (password.value.length < 6) errors.password = "Use at least 6 characters";
    if (confirm.value !== password.value) errors.confirm = "Passwords do not match";
    if (!showFieldErrors(form, errors)) return;

    button.disabled = true;
    try {
        const data = await register(name.value.trim(), email.value.trim(), password.value);
        setToken(data.token);
        location.replace(nextPage());
    } catch (error) {
        formError.textContent = error.message;
        button.disabled = false;
    }
});
