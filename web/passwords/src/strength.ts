import type { Mode } from "./form.ts";

const GUESSES_PER_SECOND = 1e12;

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const YEAR = 365.25 * DAY;
const AGE_OF_THE_UNIVERSE = 13.8e9 * YEAR;

const about = (value: number, unit: string) => {
    const rounded = Number(value.toPrecision(value < 10 ? 1 : 2));
    return `about ${rounded.toLocaleString("en")} ${unit}${rounded === 1 ? "" : "s"}`;
};

function formatDuration(seconds: number) {
    if (seconds < 1) return "less than a second";
    if (seconds < MINUTE) return about(seconds, "second");
    if (seconds < HOUR) return about(seconds / MINUTE, "minute");
    if (seconds < DAY) return about(seconds / HOUR, "hour");
    if (seconds < YEAR) return about(seconds / DAY, "day");
    const years = seconds / YEAR;
    if (years < 1e6) return about(years, "year");
    if (years < 1e9) return about(years / 1e6, "million year");
    if (seconds < AGE_OF_THE_UNIVERSE) return about(years / 1e9, "billion year");
    return "longer than the age of the universe";
}

export function describeStrength(mode: Mode, bits: number, uuidVersion: string) {
    const wholeBits = Math.floor(bits);

    if (mode === "uuid") {
        return uuidVersion === "7"
            ? {
                  title: `${wholeBits} random bits plus the time`,
                  explanation: "Newer ones sort after older ones. Anyone who sees one can read when it was made.",
              }
            : {
                  title: `${wholeBits} random bits`,
                  explanation: "Practically never the same twice. For something secret, use a key instead.",
              };
    }

    const level = bits < 45 ? "weak" : bits < 65 ? "fair" : bits < 90 ? "strong" : "very strong";
    const title = `${wholeBits} bits, ${level}`;

    if (mode === "pin") {
        return {
            title,
            explanation: "Only use a PIN where the number of attempts is limited, like on a phone or a bank card.",
        };
    }
    // on average, half of all possibilities have to be tried
    const seconds = 2 ** (bits - 1) / GUESSES_PER_SECOND;
    return {
        title,
        explanation: `At a trillion guesses per second, finding it takes ${formatDuration(seconds)}. Every square doubles that.`,
    };
}
