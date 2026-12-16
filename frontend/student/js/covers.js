// Chooses a picture for a workshop from the words in its title.

import { el } from "./ui.js";

const topics = [
    ["servers", /docker|cloud|server|linux|devops/i],
    ["code", /\bgit|code|coding|program|python|java|web|react|data/i],
    ["design", /figma|design|\bui\b|\bux\b|photo|draw/i],
    ["speaking", /speak|pitch|present|career|english|language/i]
];

function getTopic(title) {
    const found = topics.find(([, words]) => words.test(title));
    return found ? found[0] : "general";
}

// Tries the photo first. If there is no such file, shows the drawing.
export function createPicture(name) {
    const image = el("img", { alt: "" });
    image.addEventListener("error", () => { image.src = `img/${name}.svg`; }, { once: true });
    image.src = `img/photos/${name}.jpg`;
    return image;
}

export const createCover = (title) => createPicture(getTopic(title));
