import { memo, type CSSProperties } from "react";
import type { Dayjs } from "dayjs";

import { COLORS, type Color, type Countdown } from "./countdowns";
import { formatDate, getParts, getTicks, isAllDay, REPEATS, resolve, shortUnitLabel, unitLabel, type Part } from "./time";

export const colorVars = (color: Color) => {
    const { bg, used, ink } = COLORS[color];
    return { "--bg": bg, "--used": used, "--ink": ink } as CSSProperties;
};

/** The remaining time in huge digits. The CSS picks the largest size that fits, based on the number of digits. */
function Numerals({ parts }: { parts: Part[] }) {
    const style = {
        "--digits": parts.reduce((sum, { text }) => sum + text.length, 0),
        "--longest": Math.max(...parts.map(({ text }) => text.length)),
        "--groups": parts.length,
    } as CSSProperties;

    return (
        <div className="numerals" data-groups={parts.length} style={style} aria-hidden>
            {parts.map(part => (
                <div className="group" key={part.unit}>
                    <span className="digits">
                        {[...part.text].map((digit, i, all) => (
                            // counted from the right, so that digits keep their identity when the number gets shorter
                            <span className="digit" key={all.length - i}>
                                <span key={digit}>{digit}</span>
                            </span>
                        ))}
                    </span>
                    <span className="unit">
                        <span className="long">{unitLabel(part)}</span>
                        <span className="short">{shortUnitLabel(part)}</span>
                    </span>
                </div>
            ))}
        </div>
    );
}

const Ruler = memo(
    function Ruler({ from, to }: { from: Dayjs; to: Dayjs }) {
        return (
            <div className="ruler" aria-hidden>
                {getTicks(from, to).map(({ position, label }, i) => (
                    <i key={i} className={label ? "major" : undefined} style={{ left: `${position * 100}%` }}>
                        {label && position > 0.02 && position < 0.94 && <span>{label}</span>}
                    </i>
                ))}
            </div>
        );
    },
    (a, b) => a.from.isSame(b.from) && a.to.isSame(b.to)
);

function describe(countdown: Countdown, now: Dayjs) {
    const occurrence = resolve(countdown, now);
    const { phase, target } = occurrence;
    const parts = getParts(countdown.format, occurrence, now);
    const amount = parts
        .slice(0, 2)
        .map(part => `${part.value} ${unitLabel(part)}`)
        .join(", ");

    return {
        ...occurrence,
        parts,
        moment: isAllDay(countdown.date) ? "Today" : "Now",
        date: (phase === "after" ? "since " : "") + formatDate(target, !isAllDay(countdown.date)),
        repeats: countdown.repeat === "never" ? "" : REPEATS[countdown.repeat].toLowerCase(),
        // for screen readers, without the seconds that would change all the time
        summary: phase === "now" ? "now" : phase === "after" ? `${amount} ago` : `in ${amount}`,
    };
}

/** One row of the overview. */
export function Band({ countdown, now }: { countdown: Countdown; now: Dayjs }) {
    const { phase, parts, moment, date, repeats, summary, progress, from, to } = describe(countdown, now);

    return (
        <>
            <div className="used" style={{ scale: `${progress} 1` }} />
            {phase !== "after" && <Ruler from={from} to={to} />}
            <div className="band-content">
                <div className="band-text">
                    <h2>{countdown.label || "Untitled"}</h2>
                    <p>
                        {date}
                        {repeats && `, ${repeats}`}
                    </p>
                    <span className="sr-only">{summary}</span>
                </div>
                {phase === "now" ? <div className="moment">{moment}</div> : <Numerals parts={parts} />}
            </div>
        </>
    );
}

/** A single countdown that fills all the available space. */
export function Poster({
    countdown,
    now,
    onChangeFormat,
}: {
    countdown: Countdown;
    now: Dayjs;
    onChangeFormat?: () => void;
}) {
    const { phase, parts, moment, date, repeats, summary, progress, from, to } = describe(countdown, now);
    const numerals = phase === "now" ? <div className="moment">{moment}</div> : <Numerals parts={parts} />;

    return (
        <article className="poster" style={{ ...colorVars(countdown.color), viewTransitionName: countdown.id }}>
            <div className="used" style={{ scale: `${progress} 1` }} />
            <header>
                <h1>{countdown.label || "Untitled"}</h1>
                <p>
                    {date}
                    {repeats && `, ${repeats}`}
                </p>
                <span className="sr-only">{summary}</span>
            </header>
            {onChangeFormat && phase !== "now" ? (
                <button className="poster-main" onClick={onChangeFormat} title="Click to change the units">
                    {numerals}
                    <span className="sr-only">Change the units</span>
                </button>
            ) : (
                <div className="poster-main">{numerals}</div>
            )}
            {phase === "before" && (
                <div className={progress > 0.5 ? "marker left" : "marker"} style={{ left: `${progress * 100}%` }}>
                    <span>{Math.floor(progress * 100)}%</span>
                </div>
            )}
            <Ruler from={from} to={to} />
        </article>
    );
}
