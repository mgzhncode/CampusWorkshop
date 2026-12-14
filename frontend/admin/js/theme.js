
// ==============================
// 1. HTML ELEMENTS
// ==============================

const root = document.documentElement;

const themeToggle =
    document.getElementById("theme-toggle");

const themeIcon =
    document.getElementById("theme-icon");

const themeLabel =
    document.getElementById("theme-label");


// ==============================
// 2. APPLY THEME
// ==============================

function applyTheme(theme) {

    root.dataset.theme = theme;

    const isDark = theme === "dark";

    themeIcon.textContent =
        isDark ? "☀" : "☾";

    themeLabel.textContent =
        isDark ? "Light mode" : "Dark mode";

    themeToggle.setAttribute(
        "aria-pressed",
        String(isDark)
    );
}


// ==============================
// 3. TOGGLE THEME
// ==============================

themeToggle.addEventListener("click", () => {

    const currentTheme = root.dataset.theme;

    const newTheme = currentTheme === "dark"
        ? "light"
        : "dark";

    applyTheme(newTheme);

    localStorage.setItem(
        "campusworkshop-admin-theme",
        newTheme
    );
});


// ==============================
// 4. INITIALIZATION
// ==============================

const savedTheme = localStorage.getItem(
    "campusworkshop-admin-theme"
);

applyTheme(
    savedTheme === "dark" ? "dark" : "light"
);
