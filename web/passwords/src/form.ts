import {
    cleanSymbols,
    keyGenerator,
    passphraseGenerator,
    passwordGenerator,
    pinGenerator,
    uuidGenerator,
    type Generator,
    type KeyFormat,
} from "./generate.ts";

// The form in index.html holds all the settings and their defaults.
export const form = document.querySelector("form")!;

export const input = (name: string) => form.elements.namedItem(name) as HTMLInputElement;

const isOn = (name: string) => input(name).checked;
const text = (name: string) => input(name).value; // for radio buttons, this is the value of the selected one

/** The value of a number input, forced into the range that it allows. */
export function number(name: string) {
    const { value, min, max } = input(name);
    return Math.min(Number(max), Math.max(Number(min), Math.round(Number(value)) || 0));
}

export type Mode = "password" | "passphrase" | "pin" | "key" | "uuid";
export const getMode = () => text("mode") as Mode;

export function createGenerator(): Generator {
    switch (getMode()) {
        case "password":
            return passwordGenerator({
                length: number("password.length"),
                lower: isOn("password.lower"),
                upper: isOn("password.upper"),
                digits: isOn("password.digits"),
                symbols: isOn("password.symbols"),
                symbolSet: cleanSymbols(text("password.symbolSet")),
                noLookalikes: isOn("password.noLookalikes"),
            });
        case "passphrase":
            return passphraseGenerator({
                words: number("passphrase.words"),
                separator: text("passphrase.separator"),
                capitalize: isOn("passphrase.capitalize"),
                number: isOn("passphrase.number"),
            });
        case "pin":
            return pinGenerator({ length: number("pin.length") });
        case "key":
            return keyGenerator({ bytes: Number(text("key.bytes")), format: text("key.format") as KeyFormat });
        case "uuid":
            return uuidGenerator({
                version: text("uuid.version") === "7" ? 7 : 4,
                hyphens: isOn("uuid.hyphens"),
                uppercase: isOn("uuid.uppercase"),
            });
    }
}

const STORAGE_KEY = "password-generator";

const storedInputs = () =>
    [...form.elements].filter(
        (element): element is HTMLInputElement =>
            element instanceof HTMLInputElement && element.name !== "" && element.name !== "count"
    );

/** Stores the settings, and only those. Nothing that was generated is ever saved. */
export function saveSettings() {
    const settings: Record<string, string | boolean> = {};
    for (const { name, type, checked, value } of storedInputs()) {
        if (type === "checkbox") settings[name] = checked;
        else if (type !== "radio" || checked) settings[name] = value;
    }
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
        // storage can be turned off, everything else still works
    }
}

export function restoreSettings() {
    try {
        const settings = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
        for (const element of storedInputs()) {
            const setting = settings[element.name];
            if (element.type === "checkbox" && typeof setting === "boolean") element.checked = setting;
            else if (element.type === "radio" && element.value === setting) element.checked = true;
            else if (["number", "text"].includes(element.type) && typeof setting === "string") element.value = setting;
        }
    } catch {
        // broken data, keep the defaults
    }
}
