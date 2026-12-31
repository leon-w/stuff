import { useEffect, useReducer, useRef, useState } from "react";
import type { RefObject } from "react";

import { CategorySheet } from "./CategorySheet.tsx";
import { sounds, unlockSound, useWakeLock, vibrate } from "./device.ts";
import { canExtend, drawLetter, EXTRA_TIME, getLeft, restore, update } from "./game.ts";
import type { Game } from "./game.ts";
import { Scene } from "./Scene.tsx";
import { SettingsSheet } from "./SettingsSheet.tsx";
import { Sign } from "./Sign.tsx";

const STORAGE_KEY = "stadt-land-fluss";

function load() {
    try {
        return restore(localStorage.getItem(STORAGE_KEY), Date.now());
    } catch {
        return restore(null, 0); // storage is blocked
    }
}

function save(game: Game) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(game));
    } catch {
        // storage is blocked or full, the game works without it
    }
}

/** The space bar presses the main button, wherever the last click was. */
function useSpaceBar(button: RefObject<HTMLButtonElement | null>) {
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement;
            if (event.key !== " " || target === button.current || document.querySelector("dialog[open]")) return;
            // somebody who moves through the page with the keyboard wants to press the focused button
            if (target.matches("button:focus-visible")) return;
            event.preventDefault();
            target.blur();
            if (!event.repeat) button.current?.click();
        };
        addEventListener("keydown", onKeyDown);
        return () => removeEventListener("keydown", onKeyDown);
    }, [button]);
}

export function App() {
    const [game, dispatch] = useReducer(update, null, load);
    const [now, setNow] = useState(Date.now);
    const [sheet, setSheet] = useState<"settings" | "categories" | null>(null);
    const { phase, settings, endsAt } = game;

    useEffect(() => save(game), [game]);

    useEffect(() => {
        if (endsAt === null) return;
        const tick = () => {
            setNow(Date.now());
            dispatch({ type: "tick", now: Date.now() });
        };
        tick();
        const interval = setInterval(tick, 100);
        return () => clearInterval(interval);
    }, [endsAt]);

    // `now` is only updated while a clock runs, so it can be behind when one starts
    const left = getLeft(game, endsAt === null ? now : Math.max(now, Date.now()));
    const seconds = left === null ? null : Math.ceil(left / 1000);
    const hurry = endsAt !== null && seconds !== null && seconds <= 10;

    useEffect(() => {
        if (hurry && seconds > 0) {
            if (settings.sound) sounds.second();
            vibrate(20);
        }
    }, [hurry, seconds]);

    const previousPhase = useRef(phase);
    useEffect(() => {
        const previous = previousPhase.current;
        previousPhase.current = phase;
        if (previous === "rolling" && phase === "running") {
            if (settings.sound) sounds.landed();
            vibrate(60);
        } else if (previous !== phase && phase === "over") {
            if (settings.sound) sounds.over();
            vibrate([200, 100, 200, 100, 400]);
        }
    }, [phase]);

    useWakeLock(phase !== "ready" && phase !== "over");

    const draw = () => {
        if (phase === "rolling") return;
        unlockSound();
        dispatch({ type: "draw", letter: drawLetter(game) });
    };
    const send = (type: "stop" | "pause" | "resume") => () => {
        unlockSound();
        dispatch({ type, now: Date.now() });
    };

    const extend = (ms: number) => {
        unlockSound();
        dispatch({ type: "extend", now: Date.now(), ms });
    };

    const mainButton = useRef<HTMLButtonElement>(null);
    useSpaceBar(mainButton);

    const isOn = phase === "running" || phase === "lastCall";
    const before = game.played.slice(0, -1);

    return (
        <div className="app" data-phase={phase}>
            <Scene game={game} />

            <header>
                {game.round > 0 && (
                    <p className="played">
                        <b>Runde {game.round}</b>
                        {before.map(letter => (
                            <span key={letter}>{letter}</span>
                        ))}
                    </p>
                )}
                <button className="icon-button" aria-label="Einstellungen" onClick={() => setSheet("settings")}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4 7h9m5 0h2M4 17h2m5 0h9" />
                        <circle cx="15.5" cy="7" r="2.5" />
                        <circle cx="8.5" cy="17" r="2.5" />
                    </svg>
                </button>
            </header>

            <main>
                <div className="stand" data-plain={!settings.showCategories || undefined}>
                    <Sign
                        game={game}
                        left={left}
                        hurry={hurry}
                        onLanded={() => dispatch({ type: "landed", now: Date.now() })}
                    />
                    {settings.showCategories && (
                        <div className="categories">
                            <button
                                className="plate"
                                data-many={settings.categories.length > 8 || undefined}
                                aria-label={`Kategorien ändern: ${settings.categories.join(", ") || "keine"}`}
                                onClick={() => setSheet("categories")}
                            >
                                {settings.categories.length > 0
                                    ? settings.categories.map(category => <span key={category}>{category}</span>)
                                    : "Kategorien wählen"}
                            </button>
                            <button
                                className="remove"
                                aria-label="Kategorien ausblenden"
                                onClick={() => dispatch({ type: "settings", settings: { showCategories: false } })}
                            >
                                <svg viewBox="0 0 24 24" aria-hidden="true">
                                    <path d="M7 7l10 10M17 7L7 17" />
                                </svg>
                            </button>
                        </div>
                    )}
                </div>
            </main>

            <footer>
                <div className="extras">
                    {phase === "running" && endsAt !== null && (
                        <button aria-label="Pause" onClick={send("pause")}>
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M6 4h4v16H6zM14 4h4v16h-4z" />
                            </svg>
                        </button>
                    )}
                    {canExtend(game) &&
                        EXTRA_TIME.map(({ ms, label }) => (
                            <button key={ms} onClick={() => extend(ms)}>
                                {label}
                            </button>
                        ))}
                    {(phase === "running" || phase === "paused") && (
                        <button aria-label="Anderer Buchstabe" onClick={draw}>
                            <span className="long">Anderer Buchstabe</span>
                            <span className="short">Tauschen</span>
                        </button>
                    )}
                </div>
                <button
                    ref={mainButton}
                    className={isOn ? "main-button stop" : "main-button"}
                    // not `disabled`, that would take away the keyboard focus
                    aria-disabled={phase === "rolling"}
                    onClick={isOn ? send("stop") : phase === "paused" ? send("resume") : draw}
                >
                    {phase === "lastCall"
                        ? "Schluss!"
                        : phase === "running"
                          ? "Stopp!"
                          : phase === "paused"
                            ? "Weiter"
                            : game.round > 1 || phase === "over"
                              ? "Nächster Buchstabe"
                              : "Buchstabe ziehen"}
                    <kbd aria-hidden="true">Leertaste</kbd>
                </button>
            </footer>

            <SettingsSheet
                open={sheet === "settings"}
                onClose={() => setSheet(null)}
                game={game}
                onChange={settings => dispatch({ type: "settings", settings })}
                onReset={() => {
                    dispatch({ type: "reset" });
                    setSheet(null);
                }}
            />
            <CategorySheet
                open={sheet === "categories"}
                onClose={() => setSheet(null)}
                settings={settings}
                onChange={settings => dispatch({ type: "settings", settings })}
            />
        </div>
    );
}
