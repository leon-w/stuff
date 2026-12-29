import { useEffect, useMemo, useRef, useState } from "react";
import type { Dayjs } from "dayjs";

import { playChime, throwConfetti } from "./celebrate";
import {
    decodeCountdown,
    encodeCountdown,
    getSuggestions,
    newId,
    nextColor,
    sortCountdowns,
    useCountdowns,
    type Countdown,
} from "./countdowns";
import { Band, colorVars, Poster } from "./Display";
import Editor from "./Editor";
import { navigate, toggleFullscreen, useFullscreen, useNow, useRoute } from "./hooks";
import { FORMATS, getParts, isAllDay, resolve, shortUnitLabel, type Format } from "./time";

type Toast = { text: string; undo?: () => void };

/** Celebrates every countdown that reached its target since the last tick. */
function useCelebration(countdowns: Countdown[], now: Dayjs) {
    const previous = useRef(now);

    useEffect(() => {
        const arrived = countdowns.filter(countdown => {
            const { phase, target } = resolve(countdown, previous.current);
            return phase === "before" && !target.isAfter(now);
        });
        previous.current = now;
        if (arrived.length > 0) throwConfetti();
        if (arrived.some(({ chime }) => chime)) playChime();
    }, [countdowns, now]);
}

function getTitle(countdown: Countdown | undefined, now: Dayjs) {
    if (!countdown) return "Countdown";
    const occurrence = resolve(countdown, now);
    if (occurrence.phase === "now") return `${isAllDay(countdown.date) ? "Today" : "Now"}: ${countdown.label}`;
    const time = getParts(countdown.format, occurrence, now)
        .slice(0, 2)
        .map(part => `${part.text}${part.unit === "sleep" ? " " : ""}${shortUnitLabel(part)}`)
        .join(" ");
    return `${time} · ${countdown.label}`;
}

export default function App() {
    const now = useNow();
    const route = useRoute();
    const { fullscreen, idle } = useFullscreen();
    const { countdowns, save, remove } = useCountdowns();
    const [toast, setToast] = useState<Toast | null>(null);

    const sorted = sortCountdowns(countdowns, now);
    const id = route.page === "focus" || route.page === "edit" ? route.id : undefined;
    const current = countdowns.find(countdown => countdown.id === id);
    const shared = useMemo(() => (route.page === "shared" ? decodeCountdown(route.data) : null), [route]);

    useCelebration(countdowns, now);

    const title = getTitle(shared ?? current ?? sorted[0], now);
    useEffect(() => {
        document.title = title;
    }, [title]);

    useEffect(() => {
        if (!toast) return;
        const timeout = setTimeout(() => setToast(null), 6000);
        return () => clearTimeout(timeout);
    }, [toast]);

    // links to something that does not exist (anymore) lead to the overview
    const isBroken = (id !== undefined && !current) || (route.page === "shared" && !shared);
    useEffect(() => {
        if (!isBroken) return;
        if (route.page === "shared") setToast({ text: "This link does not contain a countdown." });
        navigate();
    }, [isBroken, route.page]);

    const step = (offset: number) => {
        const index = sorted.findIndex(countdown => countdown.id === id);
        navigate(`focus/${sorted[(index + offset + sorted.length) % sorted.length].id}`);
    };

    const changeFormat = (countdown: Countdown) => {
        const formats = Object.keys(FORMATS) as Format[];
        const index = formats.indexOf(countdown.format);
        const occurrence = resolve(countdown, now);
        const preview = (format: Format) => JSON.stringify(getParts(format, occurrence, now));

        // some formats look the same, e.g. "years and months" when there is less than a month left
        const next = [...formats.slice(index + 1), ...formats.slice(0, index)].find(
            format => preview(format) !== preview(countdown.format)
        );
        if (next) save({ ...countdown, format: next });
    };

    const share = async (countdown: Countdown) => {
        const url = `${location.href.split("#")[0]}#/shared/${encodeCountdown(countdown)}`;
        try {
            await navigator.clipboard.writeText(url);
            setToast({ text: "Link copied. Anyone who opens it can add this countdown." });
        } catch {
            prompt("Copy this link to share the countdown:", url);
        }
    };

    const isEditing = route.page === "new" || route.page === "edit";

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.metaKey || event.ctrlKey || event.altKey) return;
            // the browser already uses Escape to leave full screen
            if (event.key === "Escape" && !document.fullscreenElement && route.page !== "list") {
                navigate(route.page === "edit" ? `focus/${route.id}` : "");
            }
            if (isEditing) return;
            if (event.key === "n") navigate("new");
            if (event.key === "f") toggleFullscreen();
            if (route.page !== "focus") return;
            if (event.key === "e") navigate(`edit/${route.id}`);
            if (event.key === "ArrowRight" || event.key === "ArrowDown") step(1);
            if (event.key === "ArrowLeft" || event.key === "ArrowUp") step(-1);
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    });

    const fullscreenButton = document.fullscreenEnabled && (
        <button className="end" onClick={toggleFullscreen}>
            {fullscreen ? "Exit full screen" : "Full screen"}
        </button>
    );

    let content;
    if (isEditing && (route.page === "new" || current)) {
        content = (
            <Editor
                key={id ?? "new"}
                initial={
                    current ?? {
                        id: newId(),
                        label: "",
                        date: now.add(1, "week").format("YYYY-MM-DD"),
                        start: now.valueOf(),
                        repeat: "never",
                        format: "clock",
                        color: nextColor(countdowns),
                        chime: false,
                    }
                }
                isNew={!current}
                now={now}
                onSave={countdown => {
                    save(countdown);
                    navigate(`focus/${countdown.id}`);
                }}
                onCancel={() => navigate(current ? `focus/${current.id}` : "")}
                onDelete={() => {
                    if (!current) return;
                    remove(current.id);
                    setToast({ text: `Deleted “${current.label}”.`, undo: () => save(current) });
                    navigate();
                }}
            />
        );
    } else if (shared) {
        content = (
            <>
                <Poster countdown={shared} now={now} />
                <nav className="bar">
                    <button
                        className="primary"
                        onClick={() => {
                            const added = { ...shared, id: newId() };
                            save(added);
                            navigate(`focus/${added.id}`);
                        }}
                    >
                        Add to my countdowns
                    </button>
                    <button onClick={() => navigate()}>No thanks</button>
                </nav>
            </>
        );
    } else if (current) {
        content = (
            <>
                <Poster countdown={current} now={now} onChangeFormat={() => changeFormat(current)} />
                <nav className="bar">
                    <button onClick={() => navigate()}>
                        All<span className="wide-only"> countdowns</span>
                    </button>
                    <button onClick={() => navigate(`edit/${current.id}`)}>Edit</button>
                    <button onClick={() => share(current)}>Share</button>
                    {fullscreenButton}
                </nav>
            </>
        );
    } else if (sorted.length > 0) {
        content = (
            <>
                <main className="bands">
                    {sorted.map(countdown => (
                        <a
                            className="band"
                            key={countdown.id}
                            href={`#/focus/${countdown.id}`}
                            style={{ ...colorVars(countdown.color), viewTransitionName: countdown.id }}
                        >
                            <Band countdown={countdown} now={now} />
                        </a>
                    ))}
                </main>
                <nav className="bar">
                    <button className="primary" onClick={() => navigate("new")}>
                        New countdown
                    </button>
                    {fullscreenButton}
                </nav>
            </>
        );
    } else {
        content = (
            <>
                <main className="bands">
                    <header className="intro">
                        <h1>What are you waiting for?</h1>
                        <p>Pick one of these, or make your own.</p>
                    </header>
                    {getSuggestions(now).map(suggestion => (
                        <button
                            className="band"
                            key={suggestion.label}
                            style={colorVars(suggestion.color)}
                            onClick={() => {
                                const countdown = { ...suggestion, id: newId() };
                                save(countdown);
                                navigate(`focus/${countdown.id}`);
                            }}
                        >
                            <Band countdown={{ ...suggestion, id: "" }} now={now} />
                        </button>
                    ))}
                </main>
                <nav className="bar">
                    <button className="primary" onClick={() => navigate("new")}>
                        Make your own
                    </button>
                </nav>
            </>
        );
    }

    return (
        <div className={idle ? "app idle" : "app"}>
            {content}
            <div className="toast" role="status">
                {toast && (
                    <div>
                        {toast.text}
                        {toast.undo && (
                            <button
                                onClick={() => {
                                    toast.undo?.();
                                    setToast(null);
                                }}
                            >
                                Undo
                            </button>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
