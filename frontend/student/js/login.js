// login.html

import { getToken, login, setToken } from "./api.js";
import { nextPage } from "./auth.js";
import { createPicture } from "./covers.js";
import { isEmail, renderHeader, showFieldErrors } from "./ui.js";

const form = document.getElementById("login-form");
const formError = document.getElementById("form-error");
const button = form.querySelector("button");

if (getToken()) location.replace(nextPage());

renderHeader(null);
document.getElementById("auth-picture").append(createPicture("hero"));
document.getElementById("switch-link").href = `register.html${location.search}`;

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    formError.textContent = "";

    const email = form.email.value.trim();
    const password = form.password.value;

    const errors = {};
    if (!isEmail(email)) errors.email = "Enter a valid email address";
    if (!password) errors.password = "Enter your password";
    if (!showFieldErrors(form, errors)) return;

    button.disabled = true;
    try {
        const data = await login(email, password);
        setToken(data.token);
        location.replace(nextPage());
    } catch (error) {
        formError.textContent = error.status === 401 ? "Wrong email or password" : error.message;
        button.disabled = false;
    }
});
