import dayjs, { type Dayjs } from "dayjs";
import { create } from "zustand";
import { persist } from "zustand/middleware";

import { FORMATS, REPEATS, resolve, type Format, type Schedule } from "./time";

/** bg: time that is left, used: time that is over, ink: everything on top */
export const COLORS = {
    tomato: { bg: "#F5512E", used: "#F99782", ink: "#260702" },
    marigold: { bg: "#FAB423", used: "#FCD27B", ink: "#2B1B00" },
    sky: { bg: "#7EC6F3", used: "#B2DDF8", ink: "#04233A" },
    pink: { bg: "#F7A8C6", used: "#FACBDD", ink: "#3D0A22" },
    moss: { bg: "#1B6B45", used: "#14523A", ink: "#E4FAD2" },
    cobalt: { bg: "#2B45D4", used: "#2036A8", ink: "#EAEEFF" },
    lime: { bg: "#C6D93B", used: "#DDE889", ink: "#1D2400" },
    plum: { bg: "#5B2340", used: "#431630", ink: "#FFD9E4" },
    bone: { bg: "#EAE3D2", used: "#F6F3EB", ink: "#221E14" },
} as const;

export type Color = keyof typeof COLORS;

export type Countdown = Schedule & {
    id: string;
    label: string;
    format: Format;
    color: Color;
    chime: boolean;
};

type State = {
    countdowns: Countdown[];
    save: (countdown: Countdown) => void;
    remove: (id: string) => void;
};

export const useCountdowns = create<State>()(
    persist(
        set => ({
            countdowns: [],
            save: countdown =>
                set(({ countdowns }) => ({
                    countdowns: countdowns.some(({ id }) => id === countdown.id)
                        ? countdowns.map(other => (other.id === countdown.id ? countdown : other))
                        : [...countdowns, countdown],
                })),
            remove: id => set(({ countdowns }) => ({ countdowns: countdowns.filter(other => other.id !== id) })),
        }),
        { name: "countdown-app", version: 1 }
    )
);

// keep other open tabs in sync
window.addEventListener("storage", event => {
    if (event.key === "countdown-app") useCountdowns.persist.rehydrate();
});

export const newId = () => crypto.getRandomValues(new Uint32Array(2)).reduce((id, n) => id + n.toString(36), "c");

/** Next up first, followed by the ones that are over, most recent first. */
export function sortCountdowns(countdowns: Countdown[], now: Dayjs) {
    const order = { now: 0, before: 1, after: 2 };
    return countdowns
        .map(countdown => ({ countdown, ...resolve(countdown, now) }))
        .sort(
            (a, b) =>
                order[a.phase] - order[b.phase] ||
                (a.phase === "after" ? b.target.diff(a.target) : a.target.diff(b.target))
        )
        .map(({ countdown }) => countdown);
}

export function nextColor(countdowns: Countdown[]): Color {
    const uses = (color: Color) => countdowns.filter(other => other.color === color).length;
    return (Object.keys(COLORS) as Color[]).reduce((best, color) => (uses(color) < uses(best) ? color : best));
}

/** Ready-made countdowns, for the empty page and as shortcuts in the editor. */
export function getSuggestions(now: Dayjs): Omit<Countdown, "id">[] {
    const defaults = { repeat: "never", format: "clock", chime: false } as const;
    const today = now.startOf("day");
    const saturday = today.add((6 - today.day() + 7) % 7 || 7, "day");
    const timer = (minutes: number) => ({
        ...defaults,
        date: now.add(minutes, "minute").toISOString(),
        start: now.valueOf(),
        chime: true,
    });

    return [
        { ...timer(10), label: "10 minutes", color: "tomato" },
        { ...timer(60), label: "One hour", color: "pink" },
        {
            ...defaults,
            label: "The weekend",
            date: saturday.format("YYYY-MM-DD"),
            start: saturday.subtract(5, "day").valueOf(),
            repeat: "week",
            color: "marigold",
        },
        {
            ...defaults,
            label: "New Year",
            date: `${now.year() + 1}-01-01`,
            start: now.startOf("year").valueOf(),
            repeat: "year",
            color: "sky",
        },
    ];
}

const toBase64Url = (text: string) =>
    btoa(String.fromCharCode(...new TextEncoder().encode(text)))
        .replaceAll("+", "-")
        .replaceAll("/", "_")
        .replaceAll("=", "");

const fromBase64Url = (text: string) =>
    new TextDecoder().decode(Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0)));

export function encodeCountdown({ id: _, ...countdown }: Countdown) {
    return toBase64Url(JSON.stringify(countdown));
}

/** Reads a countdown from a shared link. Links can contain anything, so every field is checked. */
export function decodeCountdown(text: string): Countdown | null {
    try {
        const { label, date, start, repeat, format, color, chime } = JSON.parse(fromBase64Url(text));
        const valid =
            typeof label === "string" &&
            typeof date === "string" &&
            /^\d{4}-\d\d-\d\d(T[\d:.]+Z)?$/.test(date) &&
            dayjs(date).isValid() &&
            Number.isFinite(start) &&
            Object.hasOwn(REPEATS, repeat) &&
            Object.hasOwn(FORMATS, format) &&
            Object.hasOwn(COLORS, color);
        if (!valid) return null;
        return { id: "shared", label: label.slice(0, 200), date, start, repeat, format, color, chime: chime === true };
    } catch {
        return null;
    }
}
