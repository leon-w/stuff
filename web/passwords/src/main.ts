import "@fontsource-variable/martian-mono/wdth.css";
import "@fontsource-variable/sofia-sans/wght.css";
import "./style.css";

import { createGenerator, form, getMode, input, number, restoreSettings, saveSettings } from "./form.ts";
import { cleanSymbols, DEFAULT_SYMBOLS } from "./generate.ts";
import { describeStrength } from "./strength.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const MAX_SQUARES = 128;
const CHARACTER_KINDS = ["password.lower", "password.upper", "password.digits", "password.symbols"];

let secrets: string[] = [];

/** Shows digits and symbols in their own color, so that they are easier to tell apart from letters. */
function renderSecret(secret: string) {
    const mode = getMode();
    const element = document.createElement("code");
    if (mode === "pin" || mode === "key") {
        element.textContent = secret;
        return element;
    }
    for (const run of secret.match(/\p{L}+|\p{N}+|[^\p{L}\p{N}]+/gu) ?? []) {
        const span = document.createElement("span");
        span.textContent = run;
        const isDigit = /\p{N}/u.test(run);
        if (!isDigit && !/\p{L}/u.test(run)) span.className = "symbol";
        else if (isDigit && mode !== "uuid") span.className = "digit";
        element.append(span);
        // passphrases should only wrap between words
        if (span.className === "symbol" && mode === "passphrase") element.append(document.createElement("wbr"));
    }
    return element;
}

function renderSecrets() {
    const list = $("secrets");
    list.replaceChildren(
        ...secrets.map(secret => {
            const item = document.createElement("li");
            item.append(renderSecret(secret));
            if (secrets.length > 1) {
                const button = document.createElement("button");
                button.type = "button";
                button.textContent = "Copy";
                button.addEventListener("click", () => copy(secret, button));
                item.append(button);
            }
            return item;
        })
    );
    list.className = `${getMode()} ${secrets.length > 1 ? "many" : "one"}`;
    list.style.setProperty("--characters", String(Math.max(...secrets.map(({ length }) => length))));
    list.scrollTop = 0;
}

function generate() {
    const generator = createGenerator();
    const isPossible = generator.next() !== "";
    secrets = isPossible ? Array.from({ length: number("count") }, generator.next) : [];
    renderSecrets();

    const { title, explanation } = describeStrength(getMode(), generator.bits, input("uuid.version").value);
    $("strength").textContent = isPossible ? title : "Nothing to choose from";
    $("explanation").textContent = isPossible ? explanation : "Type at least one symbol, or turn on another kind.";
    [...$("bits").children].forEach((square, i) => square.classList.toggle("on", i < Math.floor(generator.bits)));

    $<HTMLButtonElement>("copy").disabled = !isPossible;
    $("copy").textContent = secrets.length > 1 ? `Copy all ${secrets.length}` : "Copy";

    // Move the two layers of the print. This has nothing to do with what was generated.
    for (const layer of document.querySelectorAll<SVGElement>(".tint .layer")) {
        layer.style.translate = `${Math.random() * 90}px ${Math.random() * 90}px`;
    }
}

async function copy(value: string, button: HTMLElement) {
    try {
        await navigator.clipboard.writeText(value);
        flash(button, "Copied");
    } catch {
        // no permission: select everything, so that copying by hand is just one step
        setHidden(false);
        getSelection()?.selectAllChildren($("secrets"));
        flash(button, "Press Ctrl or ⌘ + C");
    }
}

function flash(button: HTMLElement, message: string) {
    const label = button.dataset.label ?? button.textContent!;
    button.dataset.label = label;
    button.textContent = message;
    $("status").textContent = message;
    setTimeout(() => {
        if (button.textContent === message) button.textContent = label;
        delete button.dataset.label;
        $("status").textContent = "";
    }, 1500);
}

function setHidden(hidden: boolean) {
    document.body.classList.toggle("is-hidden", hidden);
    $("secrets").inert = hidden;
    $("hidden-note").hidden = !hidden;
    $("hide").textContent = hidden ? "Show" : "Hide";
    $("hide").setAttribute("aria-pressed", String(hidden));
}

/** Updates everything in the form that depends on other inputs. */
function syncForm() {
    for (const section of document.querySelectorAll<HTMLElement>(".options")) {
        section.hidden = section.dataset.mode !== getMode();
    }
    for (const slider of document.querySelectorAll<HTMLInputElement>("input[data-for]")) {
        slider.value = String(number(slider.dataset.for!));
        const { value, min, max } = slider;
        slider.style.setProperty("--filled", String((Number(value) - Number(min)) / (Number(max) - Number(min))));
    }
    input("password.symbolSet").disabled = !input("password.symbols").checked;
    history.replaceState(null, "", `#${getMode()}`);
}

function applyHash() {
    const radio = form.querySelector<HTMLInputElement>(`input[name=mode][value="${CSS.escape(location.hash.slice(1))}"]`);
    if (radio) radio.checked = true;
}

function update() {
    syncForm();
    saveSettings();
    generate();
}

form.addEventListener("submit", event => event.preventDefault());

form.addEventListener("input", event => {
    const target = event.target as HTMLInputElement;
    if (target.dataset.for) input(target.dataset.for).value = target.value;
    // at least one kind of characters has to stay
    if (CHARACTER_KINDS.includes(target.name) && !CHARACTER_KINDS.some(name => input(name).checked)) {
        target.checked = true;
    }
    update();
});

// Clean up what was typed, but only once the user is done typing.
form.addEventListener("change", event => {
    const target = event.target as HTMLInputElement;
    if (target.type === "number") target.value = String(number(target.name));
    if (target.name === "password.symbolSet") {
        const wasEmpty = cleanSymbols(target.value) === "";
        target.value = cleanSymbols(target.value) || DEFAULT_SYMBOLS;
        if (wasEmpty) update();
    }
});

const changeCount = (change: number) => {
    input("count").value = String(number("count") + change);
    input("count").value = String(number("count"));
    generate();
};

$("fewer").addEventListener("click", () => changeCount(-1));
$("more").addEventListener("click", () => changeCount(1));
$("again").addEventListener("click", generate);
$("copy").addEventListener("click", () => copy(secrets.join("\n"), $("copy")));
$("hide").addEventListener("click", () => setHidden(!document.body.classList.contains("is-hidden")));

window.addEventListener("hashchange", () => {
    applyHash();
    update();
});

window.addEventListener("keydown", event => {
    const isTyping = event.target instanceof HTMLInputElement && ["text", "number"].includes(event.target.type);
    if (isTyping || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "n") generate();
    if (event.key === "c") $("copy").click();
    if (event.key === "h") $("hide").click();
});

$("bits").append(...Array.from({ length: MAX_SQUARES }, () => document.createElement("i")));
restoreSettings();
applyHash();
update();
