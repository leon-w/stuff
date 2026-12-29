import dayjs, { type Dayjs } from "dayjs";

export const REPEATS = { never: "Never", week: "Weekly", month: "Monthly", year: "Yearly" } as const;
export const FORMATS = {
    clock: "Days and time",
    calendar: "Years and months",
    weeks: "Weeks",
    days: "Days",
    sleeps: "Sleeps",
} as const;

export type Repeat = keyof typeof REPEATS;
export type Format = keyof typeof FORMATS;

export type Schedule = {
    /** "YYYY-MM-DD" for all-day dates (in local time), otherwise an ISO timestamp */
    date: string;
    /** when the countdown started, in ms. Repeating countdowns use the previous occurrence instead */
    start: number;
    repeat: Repeat;
};

/**
 * before: counting down
 * now:    the moment has come (lasts the whole day for all-day dates, a minute otherwise)
 * after:  counting up from the date
 */
export type Phase = "before" | "now" | "after";

export type Occurrence = {
    phase: Phase;
    target: Dayjs;
    /** the time span that is shown on the timeline */
    from: Dayjs;
    to: Dayjs;
    /** how much of that span is over, 0 to 1 */
    progress: number;
};

export const isAllDay = (date: string) => date.length === 10;

/** Finds the occurrence that is relevant right now. */
export function resolve({ date, start, repeat }: Schedule, now: Dayjs): Occurrence {
    const base = dayjs(date);
    const endOfMoment = (target: Dayjs) => (isAllDay(date) ? target.add(1, "day") : target.add(1, "minute"));

    let target = base;
    let from = dayjs(start);

    if (repeat !== "never") {
        // always add to the base date, so that e.g. the 31st does not drift to the 28th
        let n = Math.max(0, now.diff(base, repeat) - 1);
        while (!endOfMoment(base.add(n, repeat)).isAfter(now)) n++;
        target = base.add(n, repeat);
        from = base.add(n - 1, repeat);
    }

    if (now.isBefore(target)) {
        const progress = (now.valueOf() - from.valueOf()) / (target.valueOf() - from.valueOf());
        return { phase: "before", target, from, to: target, progress: Math.min(1, Math.max(0, progress)) };
    }
    if (now.isBefore(endOfMoment(target))) {
        return { phase: "now", target, from: from.isBefore(target) ? from : target, to: target, progress: 1 };
    }
    return { phase: "after", target, from: target, to: now, progress: 1 };
}

const UNITS = ["year", "month", "week", "day", "hour", "minute", "second"] as const;
type Unit = (typeof UNITS)[number];

export type Part = { unit: Unit | "sleep"; value: number; text: string };

function split(from: Dayjs, to: Dayjs, units: Unit[]): Part[] {
    let cursor = from;
    const parts = units.map(unit => {
        const value = Math.max(0, to.diff(cursor, unit));
        cursor = cursor.add(value, unit);
        return { unit, value };
    });

    const firstUsed = parts.findIndex(part => part.value > 0);
    return parts.slice(firstUsed === -1 ? -1 : firstUsed).map(({ unit, value }, i) => ({
        unit,
        value,
        text: i > 0 && ["hour", "minute", "second"].includes(unit) ? String(value).padStart(2, "0") : String(value),
    }));
}

/** Splits the time between now and the target into the units of the given format. */
export function getParts(format: Format, { target }: Occurrence, now: Dayjs): Part[] {
    const [from, to] = now.isBefore(target) ? [now, target] : [target, now];

    if (format === "sleeps") {
        const sleeps = to.startOf("day").diff(from.startOf("day"), "day");
        if (sleeps > 0) return [{ unit: "sleep", value: sleeps, text: String(sleeps) }];
    }
    if (format === "calendar") return split(from, to, ["year", "month", "day", "hour", "minute", "second"]);

    // the coarse formats would only show a zero on the last day, so they switch to the clock
    if (to.diff(from, "day") > 0) {
        if (format === "days") return split(from, to, ["day"]);
        if (format === "weeks") return split(from, to, ["week", "day"]);
    }
    return split(from, to, ["day", "hour", "minute", "second"]);
}

export const unitLabel = ({ unit, value }: Part) => (value === 1 ? unit : `${unit}s`);

const SHORT_UNITS = { year: "y", month: "mo", week: "w", day: "d", hour: "h", minute: "min", second: "s", sleep: "sleeps" };
export const shortUnitLabel = ({ unit }: Part) => SHORT_UNITS[unit];

export function formatDate(date: Dayjs, withTime: boolean) {
    const options: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" };
    if (!date.isSame(dayjs(), "year")) options.year = "numeric";
    if (withTime) Object.assign(options, { hour: "2-digit", minute: "2-digit" });
    return date.toDate().toLocaleString(undefined, options);
}

type Step = [count: number, unit: "second" | "minute" | "hour" | "day" | "week" | "month" | "year"];

const SCALES: { minor: Step; major: Step; label: Intl.DateTimeFormatOptions }[] = [
    { minor: [10, "second"], major: [1, "minute"], label: { hour: "2-digit", minute: "2-digit" } },
    { minor: [1, "minute"], major: [10, "minute"], label: { hour: "2-digit", minute: "2-digit" } },
    { minor: [5, "minute"], major: [1, "hour"], label: { hour: "2-digit", minute: "2-digit" } },
    { minor: [1, "hour"], major: [6, "hour"], label: { hour: "2-digit", minute: "2-digit" } },
    { minor: [6, "hour"], major: [1, "day"], label: { weekday: "short", day: "numeric" } },
    { minor: [1, "day"], major: [1, "week"], label: { day: "numeric", month: "short" } },
    { minor: [1, "week"], major: [1, "month"], label: { month: "short" } },
    { minor: [1, "month"], major: [1, "year"], label: { year: "numeric" } },
    { minor: [1, "year"], major: [10, "year"], label: { year: "numeric" } },
    { minor: [10, "year"], major: [100, "year"], label: { year: "numeric" } },
];
const MAX_TICKS = 100;

export type Tick = { position: number; label?: string };

/** Creates the marks of the timeline, at a scale that fits its length. */
export function getTicks(from: Dayjs, to: Dayjs): Tick[] {
    const length = to.valueOf() - from.valueOf();
    if (length <= 0) return [];

    const scale =
        SCALES.find(({ minor: [count, unit] }) => to.diff(from, unit) / count <= MAX_TICKS) ?? SCALES[SCALES.length - 1];

    const marks = ([count, unit]: Step) => {
        let first = from.startOf(unit === "week" ? "day" : unit);
        if (unit === "week") {
            first = first.subtract((first.day() + 6) % 7, "day"); // Monday
        } else {
            const value = first.get(unit);
            first = first.subtract((unit === "day" || unit === "month" ? 0 : value % count) || 0, unit);
        }
        const positions = [];
        for (let i = 0; i < MAX_TICKS * 2; i++) {
            const time = first.add(i * count, unit);
            if (!time.isBefore(to)) break;
            if (time.isAfter(from)) positions.push({ time, position: (time.valueOf() - from.valueOf()) / length });
        }
        return positions;
    };

    return [
        ...marks(scale.minor).map(({ position }) => ({ position })),
        ...marks(scale.major).map(({ time, position }) => ({
            position,
            label: time.toDate().toLocaleString(undefined, scale.label),
        })),
    ];
}
