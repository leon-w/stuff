// The color code of IEC 60062:2016, and everything that can be derived from it.

export interface Color {
    name: string;
    digit?: number;
    /** The multiplier is 10 to the power of this. */
    exponent?: number;
    /** In percent, in both directions. */
    tolerance?: number;
    /** Temperature coefficient in millionths per degree. */
    drift?: number;
}

export const COLORS = [
    { name: "black", digit: 0, exponent: 0, drift: 250 },
    { name: "brown", digit: 1, exponent: 1, tolerance: 1, drift: 100 },
    { name: "red", digit: 2, exponent: 2, tolerance: 2, drift: 50 },
    { name: "orange", digit: 3, exponent: 3, tolerance: 0.05, drift: 15 },
    { name: "yellow", digit: 4, exponent: 4, tolerance: 0.02, drift: 25 },
    { name: "green", digit: 5, exponent: 5, tolerance: 0.5, drift: 20 },
    { name: "blue", digit: 6, exponent: 6, tolerance: 0.25, drift: 10 },
    { name: "violet", digit: 7, exponent: 7, tolerance: 0.1, drift: 5 },
    { name: "gray", digit: 8, exponent: 8, tolerance: 0.01, drift: 1 },
    { name: "white", digit: 9, exponent: 9 },
    { name: "gold", exponent: -1, tolerance: 5 },
    { name: "silver", exponent: -2, tolerance: 10 },
    { name: "pink", exponent: -3 },
] as const satisfies Color[];

export type ColorName = (typeof COLORS)[number]["name"];
export type Role = "digit" | "exponent" | "tolerance" | "drift";

const BY_NAME = new Map<string, Color>(COLORS.map(color => [color.name, color]));
const digitColor = (digit: number) => COLORS[digit].name;
const colorFor = (role: Role, value: number) =>
    COLORS.find((color: Color) => color[role] === value)?.name as ColorName | undefined;

/** What a color means in a role, or undefined if it is not used there. */
export const meaning = (role: Role, name: ColorName) => BY_NAME.get(name)![role];

/** The numbers of bands that exist. A single black band marks a link with zero ohms. */
export const BAND_COUNTS = [1, 3, 4, 5, 6] as const;

const ROLES: Record<number, Role[]> = {
    1: ["digit"],
    3: ["digit", "digit", "exponent"],
    4: ["digit", "digit", "exponent", "tolerance"],
    5: ["digit", "digit", "digit", "exponent", "tolerance"],
    6: ["digit", "digit", "digit", "exponent", "tolerance", "drift"],
};
export const getRoles = (count: number) => ROLES[count];
const digitCount = (count: number) => (count >= 5 ? 3 : 2);

export interface Reading {
    digits: number[];
    exponent: number;
    ohms: number;
    tolerance: number;
    drift?: number;
}

/** Removes the noise of binary fractions, such as 0.1 + 0.2 = 0.30000000000000004. */
const clean = (value: number) => Number(value.toPrecision(12));

export function read(colors: ColorName[]): Reading {
    if (colors.length === 1) return { digits: [0], exponent: 0, ohms: 0, tolerance: 0 };
    const roles = getRoles(colors.length);
    const find = (role: Role) => {
        const index = roles.indexOf(role);
        return index < 0 ? undefined : meaning(role, colors[index]);
    };
    const digits = colors.filter((_, i) => roles[i] === "digit").map(name => meaning("digit", name)!);
    const exponent = find("exponent")!;
    return {
        digits,
        exponent,
        ohms: Number(`${digits.join("")}e${exponent}`),
        tolerance: find("tolerance") ?? 20,
        drift: find("drift"),
    };
}

export const getRange = ({ ohms, tolerance }: Reading) =>
    [clean(ohms * (1 - tolerance / 100)), clean(ohms * (1 + tolerance / 100))] as const;

/** Finds digits and multiplier for a value, rounded if it has more digits than there are bands. */
function encode(ohms: number, count: number): { digits: number[]; exponent: number } | null {
    const [mantissa, power] = ohms.toExponential(count - 1).split("e");
    let digits = mantissa.replace(".", "");
    let exponent = Number(power) - (count - 1);
    if (exponent > 9) return null;
    if (exponent < -3) {
        // smaller than the smallest multiplier, so the number has to start with zeros
        digits = String(Math.round(clean(ohms * 1000))).padStart(count, "0");
        exponent = -3;
    }
    return Number(digits) === 0 ? null : { digits: [...digits].map(Number), exponent };
}

/** The colors for a value, or null if it is too large or too small. */
export function toColors(ohms: number, count: number, tolerance: number, drift = 100): ColorName[] | null {
    if (ohms === 0) return ["black"];
    const code = encode(ohms, digitCount(count));
    if (!code) return null;
    return getRoles(count).map((role, i) => {
        if (role === "digit") return digitColor(code.digits[i]);
        if (role === "exponent") return colorFor("exponent", code.exponent)!;
        return role === "tolerance" ? colorFor("tolerance", tolerance)! : colorFor("drift", drift)!;
    });
}

// Five and six bands are used for precise resistors, so a coarse tolerance does not fit there and vice versa.
const usualTolerance = (tolerance: number, count: number) =>
    count >= 5 ? (tolerance > 0 && tolerance < 5 ? tolerance : 1) : tolerance >= 5 && tolerance < 20 ? tolerance : 5;

/** Keeps the value (as well as possible) when the number of bands changes. */
export function changeCount(colors: ColorName[], count: number): ColorName[] {
    if (count === colors.length) return colors;
    if (count === 1) return ["black"];
    const { ohms, tolerance, drift } = read(colors);
    const converted = ohms > 0 && toColors(ohms, count, usualTolerance(tolerance, count), drift);
    return converted || toColors(4700, count, usualTolerance(5, count))!;
}

// ---------- standard values ----------

// These were defined before the formula below, and some of them deviate from it.
const E24 = [
    100, 110, 120, 130, 150, 160, 180, 200, 220, 240, 270, 300, 330, 360, 390, 430, 470, 510, 560, 620, 680, 750, 820,
    910,
];
// 920 is the one official exception
const E192 = Array.from({ length: 192 }, (_, i) => (i === 185 ? 920 : Math.round(100 * 10 ** (i / 192))));

/** The values of a series between 100 and 999. */
export function getSeries(size: number) {
    const all = size <= 24 ? E24 : E192;
    return all.filter((_, i) => i % (all.length / size) === 0);
}

// E3 is left out, it is only a part of E6 and hardly used
const SERIES = [6, 12, 24, 48, 96, 192].map(size => ({ size, values: new Set(getSeries(size)) }));

/** The digits as a number between 100 and 999, or 0 if they start with a zero. */
function getMantissa({ digits }: Reading) {
    return digits[0] === 0 ? 0 : Number(digits.join("").padEnd(3, "0"));
}

/** The smallest E series that contains this value, or undefined if it is not a standard value. */
export function findSeries(colors: ColorName[]) {
    const mantissa = getMantissa(read(colors));
    const largest = colors.length >= 5 ? 192 : 24;
    return SERIES.find(({ size, values }) => size <= largest && values.has(mantissa))?.size;
}

export function nearestStandard(colors: ColorName[]): ColorName[] | null {
    const reading = read(colors);
    if (reading.ohms === 0) return null;
    const decade = 10 ** Math.floor(Math.log10(reading.ohms));
    const values = [...E24, ...(colors.length >= 5 ? E192 : []), 1000].map(value => clean((value / 100) * decade));
    const distance = (value: number) => Math.abs(Math.log(value / reading.ohms));
    const nearest = values.reduce((a, b) => (distance(b) < distance(a) ? b : a));
    return toColors(nearest, colors.length, reading.tolerance, reading.drift);
}

// ---------- mistakes when reading ----------

// Colors that are often confused, the most common ones first.
const LOOKALIKES: [ColorName, ColorName][] = [
    ["red", "orange"],
    ["brown", "red"],
    ["blue", "violet"],
    ["gray", "white"],
    ["violet", "gray"],
    ["green", "blue"],
    ["black", "brown"],
    ["orange", "yellow"],
];

/** Finds a digit that turns this into a standard value when it is replaced with a similar color. */
export function findMisread(colors: ColorName[]) {
    const roles = getRoles(colors.length);
    for (const [a, b] of LOOKALIKES) {
        for (const [seen, actual] of [
            [a, b],
            [b, a],
        ]) {
            for (let band = roles.lastIndexOf("digit"); band >= 0; band--) {
                if (colors[band] !== seen) continue;
                const corrected = colors.with(band, actual);
                if (findSeries(corrected)) return { band, seen, actual, colors: corrected };
            }
        }
    }
    return null;
}

/** Whether such a resistor is likely to exist: a standard value, not extreme, and with a common tolerance. */
function isPlausible(colors: ColorName[]) {
    const { ohms, tolerance } = read(colors);
    return findSeries(colors) !== undefined && ohms >= 0.1 && ohms <= 100e6 && tolerance >= 0.1;
}

/** The colors from the other end, or null if that is unlikely to be the right direction. */
export function readOtherWay(colors: ColorName[]): ColorName[] | null {
    const reversed = colors.toReversed();
    const isDifferent = reversed.some((name, i) => name !== colors[i]);
    const isAllowed = reversed.every((name, i) => meaning(getRoles(colors.length)[i], name) !== undefined);
    return isDifferent && isAllowed && isPlausible(reversed) ? reversed : null;
}

// ---------- text ----------

const trim = (value: number) => String(Number(value.toPrecision(7)));

/** 4700 becomes 4.7 and kΩ. */
export function scale(ohms: number, reference = ohms) {
    const [factor, unit] =
        reference >= 1e9 ? [1e9, "GΩ"]
        : reference >= 1e6 ? [1e6, "MΩ"]
        : reference >= 1e3 ? [1e3, "kΩ"]
        : reference >= 0.1 || reference === 0 ? [1, "Ω"]
        : ([1e-3, "mΩ"] as const); // prettier-ignore
    return { number: trim(ohms / Number(factor)), unit: String(unit) };
}

export const formatOhms = (ohms: number) => Object.values(scale(ohms)).join("\u00a0");

/** Both ends in the same unit. */
export function formatRange(low: number, high: number) {
    const { unit } = scale(low);
    return `${scale(low).number} to ${scale(high, low).number}\u00a0${unit}`;
}

/** Without a prefix, in groups of three digits. The separator is a space, because commas and dots are ambiguous. */
export function formatPlain(value: number) {
    const [whole, fraction] = String(clean(value)).split(".");
    return whole.replace(/\B(?=(\d{3})+$)/g, "\u202f") + (fraction ? `.${fraction}` : "");
}

export function formatMultiplier(exponent: number) {
    const value = 10 ** exponent;
    const [factor, unit] = value >= 1e9 ? [1e9, "G"] : value >= 1e6 ? [1e6, "M"] : value >= 1e3 ? [1e3, "k"] : [1, ""];
    return `×${clean(value / Number(factor))}${unit}`;
}

// ---------- links ----------

export const toHash = (colors: ColorName[]) => `#${colors.join("-")}`;

export function fromHash(hash: string): ColorName[] | null {
    const names = hash.slice(1).split("-") as ColorName[];
    const roles = getRoles(names.length);
    if (!roles || !names.every((name, i) => BY_NAME.has(name) && meaning(roles[i], name) !== undefined)) return null;
    return names.length === 1 && names[0] !== "black" ? null : names;
}
