import { pick, randomBytes, randomInt } from "./random.ts";
import { WORDS } from "./words.ts";

/** bits: how many yes/no decisions an attacker has to guess, even when they know all the settings */
export type Generator = { next: () => string; bits: number };

export const LETTERS = "abcdefghijklmnopqrstuvwxyz";
export const DIGITS = "0123456789";
export const DEFAULT_SYMBOLS = "!#$%&*+-=?@^_";
const LOOKALIKES = "Il1|O0o";

export type PasswordOptions = {
    length: number;
    lower: boolean;
    upper: boolean;
    digits: boolean;
    symbols: boolean;
    symbolSet: string;
    noLookalikes: boolean;
};

/** Every distinct character that is not a letter, a digit or a space. */
export const cleanSymbols = (text: string) => [...new Set(text.match(/[^\s\p{L}\p{N}\p{C}\p{M}]/gu) ?? [])].join("");

export function passwordGenerator(options: PasswordOptions): Generator {
    const groups = [
        options.lower ? LETTERS : "",
        options.upper ? LETTERS.toUpperCase() : "",
        options.digits ? DIGITS : "",
        options.symbols ? cleanSymbols(options.symbolSet) : "",
    ]
        .map(group => [...group].filter(char => !options.noLookalikes || !LOOKALIKES.includes(char)))
        .filter(group => group.length > 0);
    if (groups.length === 0) return { next: () => "", bits: 0 };

    const alphabet = groups.flat();
    const length = Math.max(options.length, groups.length);

    return {
        // Many sites want at least one character of every kind. Placing those on purpose would make some passwords
        // more likely than others, so instead the whole password is drawn again until it has all of them.
        next: () => {
            for (;;) {
                const chars = Array.from({ length }, () => pick(alphabet));
                if (groups.every(group => chars.some(char => group.includes(char)))) return chars.join("");
            }
        },
        bits: length * Math.log2(alphabet.length) + Math.log2(shareWithAllGroups(groups, alphabet.length, length)),
    };
}

/** The share of all possible passwords that contain every group, by the inclusion-exclusion principle. */
function shareWithAllGroups(groups: string[][], alphabetSize: number, length: number) {
    let share = 0;
    for (let missing = 0; missing < 2 ** groups.length; missing++) {
        const left = groups.filter((_, i) => !(missing & (1 << i))).flat().length;
        const sign = groups.filter((_, i) => missing & (1 << i)).length % 2 === 0 ? 1 : -1;
        share += sign * (left / alphabetSize) ** length;
    }
    return share;
}

export type PassphraseOptions = { words: number; separator: string; capitalize: boolean; number: boolean };

export function passphraseGenerator({ words, separator, capitalize, number }: PassphraseOptions): Generator {
    return {
        next: () => {
            const parts = Array.from({ length: words }, () => {
                const word = pick(WORDS);
                return capitalize ? word[0].toUpperCase() + word.slice(1) : word;
            });
            if (number) parts[randomInt(words)] += pick(DIGITS);
            return parts.join(separator);
        },
        bits: words * Math.log2(WORDS.length) + (number ? Math.log2(words * DIGITS.length) : 0),
    };
}

export function pinGenerator({ length }: { length: number }): Generator {
    return {
        next: () => Array.from({ length }, () => pick(DIGITS)).join(""),
        bits: length * Math.log2(DIGITS.length),
    };
}

export type KeyFormat = "hex" | "base64" | "base64url";

export function keyGenerator({ bytes, format }: { bytes: number; format: KeyFormat }): Generator {
    return {
        next: () => {
            const data = randomBytes(bytes);
            if (format === "hex") return toHex(data);
            const base64 = btoa(String.fromCharCode(...data));
            return format === "base64" ? base64 : base64.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
        },
        bits: bytes * 8,
    };
}

export type UuidOptions = { version: 4 | 7; uppercase: boolean; hyphens: boolean };

const toHex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");

/** UUIDs as defined in RFC 9562. */
export function uuidGenerator({ version, uppercase, hyphens }: UuidOptions, now = Date.now()): Generator {
    // Version 7 UUIDs from the same millisecond stay in order because of a counter. It starts at a random
    // number in the lower half of its 12 bits, which leaves enough space to count up.
    let counter = randomInt(2048);

    return {
        next: () => {
            const bytes = randomBytes(16);
            if (version === 7) {
                for (let i = 0; i < 6; i++) bytes[i] = Math.floor(now / 2 ** (8 * (5 - i))) % 256;
                bytes[6] = counter >> 8;
                bytes[7] = counter & 0xff;
                if (++counter === 4096) {
                    counter = 0;
                    now++;
                }
            }
            bytes[6] = (version << 4) | (bytes[6] & 0x0f);
            bytes[8] = 0x80 | (bytes[8] & 0x3f);

            let text = toHex(bytes);
            if (hyphens) text = text.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
            return uppercase ? text.toUpperCase() : text;
        },
        bits: version === 4 ? 122 : 62,
    };
}
