// The rules of the game, without any UI. Times are in milliseconds.

export const ALPHABET = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
export const TIME_OPTIONS = [0, 60, 90, 120, 180, 300]; // seconds, 0 = no timer
export const MAX_SECONDS = 59 * 60 + 59;
export const EXTRA_TIME = [
    { ms: 30_000, label: "+30 s" },
    { ms: 60_000, label: "+1 min" },
];
export const LAST_CALL = 10_000;
export const FIXED_CATEGORIES = ["Stadt", "Land", "Fluss"];
export const CATEGORIES = [
    ...FIXED_CATEGORIES,
    "Name",
    "Tier",
    "Beruf",
    "Pflanze",
    "Essen",
    "Getränk",
    "Marke",
    "Promi",
    "Film",
    "Serie",
    "Song",
    "Band",
    "Buch",
    "Sport",
    "Hobby",
    "Spiel",
    "Farbe",
    "Kleidung",
    "Körperteil",
    "Möbelstück",
    "Werkzeug",
    "Fahrzeug",
    "Schulfach",
    "Superheld",
    "Schimpfwort",
    "Ausrede",
    "Kosename",
    "Trennungsgrund",
    "Todesursache",
    "Im Kühlschrank",
    "Im Koffer",
    "Im Büro",
    "Am Strand",
];

export type Settings = {
    seconds: number;
    lastCall: boolean; // after "Stopp!" the others get a few more seconds
    sound: boolean;
    letters: string[];
    showCategories: boolean; // off by default, they often come from somewhere else
    categories: string[];
    ownCategories: string[];
};

export type Phase =
    | "ready" // nothing drawn yet
    | "rolling" // the letters are flying past
    | "running"
    | "paused"
    | "lastCall"
    | "over";

export type Game = {
    settings: Settings;
    phase: Phase;
    letter: string | null;
    played: string[]; // since the last time all letters were used up
    round: number;
    endsAt: number | null; // while a clock is running
    left: number | null; // while it is paused
    total: number; // length of the round, including extra time
    stopped: boolean; // ended by "Stopp!", not by the clock
};

export type Action =
    | { type: "draw"; letter: string }
    | { type: "landed"; now: number }
    | { type: "pause"; now: number }
    | { type: "resume"; now: number }
    | { type: "extend"; now: number; ms: number }
    | { type: "stop"; now: number }
    | { type: "tick"; now: number }
    | { type: "settings"; settings: Partial<Settings> }
    | { type: "reset" };

export const NEW_GAME: Game = {
    settings: {
        seconds: 120,
        lastCall: false,
        sound: true,
        letters: ALPHABET.filter(letter => !"QXY".includes(letter)),
        showCategories: false,
        categories: [...FIXED_CATEGORIES, "Name", "Tier", "Beruf"],
        ownCategories: [],
    },
    phase: "ready",
    letter: null,
    played: [],
    round: 0,
    endsAt: null,
    left: null,
    total: 0,
    stopped: false,
};

/** A fair random number from 0 to max - 1. */
export function randomInt(max: number): number {
    const limit = Math.floor(2 ** 32 / max) * max;
    const buffer = new Uint32Array(1);
    do {
        crypto.getRandomValues(buffer);
    } while (buffer[0] >= limit);
    return buffer[0] % max;
}

/** The letters that can come next. Starts over once every letter was played. */
export function getPool({ settings, played, letter }: Game): string[] {
    const open = settings.letters.filter(l => !played.includes(l));
    if (open.length > 0) {
        return open;
    }
    const others = settings.letters.filter(l => l !== letter);
    return others.length > 0 ? others : settings.letters;
}

export function drawLetter(game: Game, random = randomInt): string {
    const pool = getPool(game);
    return pool[random(pool.length)];
}

/** Stadt, Land, Fluss and three surprises. */
export function drawCategories(settings: Settings, random = randomInt): string[] {
    const rest = [...CATEGORIES, ...settings.ownCategories].filter(c => !FIXED_CATEGORIES.includes(c));
    const drawn = Array.from({ length: 3 }, () => rest.splice(random(rest.length), 1)[0]);
    return [...FIXED_CATEGORIES, ...drawn];
}

/** Time left on the clock, or null without one. */
export function getLeft(game: Game, now: number): number | null {
    if (game.phase === "rolling") {
        return game.settings.seconds > 0 ? game.settings.seconds * 1000 : null;
    }
    return game.endsAt !== null ? Math.max(0, game.endsAt - now) : game.left;
}

/** Only rounds with a clock, and not once somebody said stop. */
export function canExtend({ phase, endsAt, stopped, total }: Game): boolean {
    return phase === "paused" || (phase === "running" && endsAt !== null) || (phase === "over" && !stopped && total > 0);
}

/** How much of the day in the landscape is over: 0 is noon, 1 is night. */
export function getDaytime(game: Game, now: number): number {
    const { phase, total } = game;
    const left = getLeft(game, now);
    if (phase === "over") return 1;
    if (phase === "ready" || phase === "rolling" || left === null) return 0;
    if (phase === "lastCall") return 0.95 - 0.35 * (left / LAST_CALL);
    return Math.min(1, Math.max(0, 1 - left / (total || left)));
}

export function formatTime(ms: number): string {
    const seconds = Math.ceil(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function update(game: Game, action: Action): Game {
    const { phase, settings } = game;
    switch (action.type) {
        case "draw": {
            const startOver = settings.letters.every(letter => game.played.includes(letter));
            return {
                ...game,
                phase: "rolling",
                letter: action.letter,
                played: [...(startOver ? [] : game.played), action.letter],
                // a letter nobody wants is replaced within the same round
                round: phase === "ready" || phase === "over" ? game.round + 1 : game.round,
                endsAt: null,
                left: null,
                stopped: false,
            };
        }
        case "landed":
            if (phase !== "rolling") return game;
            return {
                ...game,
                phase: "running",
                endsAt: settings.seconds > 0 ? action.now + settings.seconds * 1000 : null,
                total: settings.seconds * 1000,
            };
        case "pause":
            if (phase !== "running" || game.endsAt === null) return game;
            return { ...game, phase: "paused", left: getLeft(game, action.now), endsAt: null };
        case "resume":
            if (phase !== "paused") return game;
            return { ...game, phase: "running", endsAt: action.now + game.left!, left: null };
        case "extend": {
            if (!canExtend(game)) return game;
            const total = game.total + action.ms;
            if (phase === "paused") return { ...game, total, left: game.left! + action.ms };
            // when the time was already up, the round goes on
            return { ...game, phase: "running", total, endsAt: (game.endsAt ?? action.now) + action.ms };
        }
        case "stop": {
            if (phase !== "running" && phase !== "lastCall") return game;
            const left = getLeft(game, action.now) ?? Infinity;
            // the extra seconds never make the round longer
            if (phase === "running" && settings.lastCall && left > LAST_CALL) {
                return { ...game, phase: "lastCall", endsAt: action.now + LAST_CALL, stopped: true };
            }
            return { ...game, phase: "over", endsAt: null, stopped: true };
        }
        case "tick":
            if (game.endsAt === null || action.now < game.endsAt) return game;
            return { ...game, phase: "over", endsAt: null };
        case "settings":
            return { ...game, settings: { ...settings, ...action.settings } };
        case "reset":
            return { ...NEW_GAME, settings };
    }
}

/** Continues a saved game, for example after the phone reloaded the page. */
export function restore(saved: string | null, now: number): Game {
    try {
        const data = JSON.parse(saved ?? "null") as Game | null;
        if (!data) return NEW_GAME;
        const game = { ...NEW_GAME, ...data, settings: { ...NEW_GAME.settings, ...data.settings } };
        return update(update(game, { type: "landed", now }), { type: "tick", now });
    } catch {
        return NEW_GAME;
    }
}
