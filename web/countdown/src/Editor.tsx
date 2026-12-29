import { useState, type FormEvent, type ReactNode } from "react";
import dayjs, { type Dayjs } from "dayjs";

import { COLORS, getSuggestions, type Color, type Countdown } from "./countdowns";
import { colorVars, Poster } from "./Display";
import { FORMATS, isAllDay, REPEATS } from "./time";

function Choice<T extends string>({
    legend,
    options,
    value,
    onChange,
}: {
    legend: string;
    options: Record<T, string>;
    value: T;
    onChange: (value: T) => void;
}) {
    return (
        <fieldset>
            <legend>{legend}</legend>
            <div className="choice">
                {(Object.entries(options) as [T, string][]).map(([key, label]) => (
                    <label key={key}>
                        <input type="radio" name={legend} checked={key === value} onChange={() => onChange(key)} />
                        <span>{label}</span>
                    </label>
                ))}
            </div>
        </fieldset>
    );
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
    return (
        <label className="check">
            <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
            {children}
        </label>
    );
}

export default function Editor({
    initial,
    isNew,
    now,
    onSave,
    onCancel,
    onDelete,
}: {
    initial: Countdown;
    isNew: boolean;
    now: Dayjs;
    onSave: (countdown: Countdown) => void;
    onCancel: () => void;
    onDelete: () => void;
}) {
    const [draft, setDraft] = useState(initial);
    // the date inputs keep their own state while typing, this resets them when a shortcut is used
    const [version, setVersion] = useState(0);
    // a timer should start when it is saved, and not already when it was picked
    const [isTimer, setIsTimer] = useState(false);

    const change = (changes: Partial<Countdown>) => {
        setDraft(current => ({ ...current, ...changes }));
        if ("date" in changes || "start" in changes) setIsTimer(false);
    };

    const allDay = isAllDay(draft.date);
    const date = dayjs(draft.date);
    const day = date.format("YYYY-MM-DD");
    const canHaveStart = draft.repeat === "never" && date.isAfter(now);
    const startTooLate = canHaveStart && !dayjs(draft.start).isBefore(date);

    const setDateTime = (newDay: string, time: string) => {
        const newDate = dayjs(`${newDay}T${time}`);
        if (newDay && time && newDate.isValid()) change({ date: newDate.toISOString() });
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (startTooLate) return;
        const label = draft.label.trim() || "Untitled";

        const delay = isTimer ? now.diff(draft.start) : 0;
        onSave({
            ...draft,
            label,
            start: draft.start + delay,
            date: isTimer ? date.add(delay, "ms").toISOString() : draft.date,
        });
    };

    return (
        <div className="editor">
            <Poster countdown={draft} now={now} />
            <form onSubmit={submit}>
                <div className="fields">
                    <label className="field">
                        Name
                        <input
                            className="name"
                            value={draft.label}
                            onChange={event => change({ label: event.target.value })}
                            placeholder="What are you waiting for?"
                            maxLength={200}
                            autoFocus={isNew}
                        />
                    </label>

                    {isNew && (
                        <div className="shortcuts">
                            {getSuggestions(now).map(suggestion => (
                                <button
                                    type="button"
                                    key={suggestion.label}
                                    onClick={() => {
                                        change({ ...suggestion, color: draft.color });
                                        setIsTimer(!isAllDay(suggestion.date));
                                        setVersion(version + 1);
                                    }}
                                >
                                    {suggestion.label}
                                </button>
                            ))}
                        </div>
                    )}

                    <div className="row" key={version}>
                        <label className="field">
                            Date
                            <input
                                type="date"
                                required
                                defaultValue={day}
                                onChange={({ target: { value } }) => {
                                    if (!value) return;
                                    if (allDay) change({ date: value });
                                    else setDateTime(value, date.format("HH:mm:ss"));
                                }}
                            />
                        </label>
                        {!allDay && (
                            <label className="field">
                                Time
                                <input
                                    type="time"
                                    required
                                    defaultValue={date.format("HH:mm")}
                                    onChange={event => setDateTime(day, event.target.value)}
                                />
                            </label>
                        )}
                    </div>
                    <Check
                        checked={allDay}
                        onChange={checked => (checked ? change({ date: day }) : setDateTime(day, "12:00"))}
                    >
                        All day
                    </Check>

                    <Choice
                        legend="Repeat"
                        options={REPEATS}
                        value={draft.repeat}
                        onChange={repeat => change({ repeat })}
                    />

                    {canHaveStart && (
                        <label className="field">
                            Counting from
                            <input
                                key={version}
                                type="datetime-local"
                                required
                                defaultValue={dayjs(draft.start).format("YYYY-MM-DDTHH:mm")}
                                onChange={({ target: { value } }) => {
                                    if (value) change({ start: dayjs(value).valueOf() });
                                }}
                                aria-invalid={startTooLate}
                            />
                            {startTooLate && <em>This has to be before the date above.</em>}
                        </label>
                    )}

                    <Choice
                        legend="Show as"
                        options={FORMATS}
                        value={draft.format}
                        onChange={format => change({ format })}
                    />

                    <fieldset>
                        <legend>Color</legend>
                        <div className="swatches">
                            {(Object.keys(COLORS) as Color[]).map(color => (
                                <label key={color} style={colorVars(color)} title={color}>
                                    <input
                                        type="radio"
                                        name="color"
                                        aria-label={color}
                                        checked={color === draft.color}
                                        onChange={() => change({ color })}
                                    />
                                </label>
                            ))}
                        </div>
                    </fieldset>

                    <Check checked={draft.chime} onChange={chime => change({ chime })}>
                        Play a sound when it ends
                    </Check>
                </div>

                <div className="bar">
                    <button className="primary" type="submit">
                        Save
                    </button>
                    <button type="button" onClick={onCancel}>
                        Cancel
                    </button>
                    {!isNew && (
                        <button type="button" className="end" onClick={onDelete}>
                            Delete
                        </button>
                    )}
                </div>
            </form>
        </div>
    );
}
