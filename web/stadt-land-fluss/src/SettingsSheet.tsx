import type { ReactNode } from "react";

import { ALPHABET, formatTime, LAST_CALL, TIME_OPTIONS } from "./game.ts";
import type { Game, Settings } from "./game.ts";
import { Sheet } from "./Sheet.tsx";
import { TimeField } from "./TimeField.tsx";

const ON_OFF = [
    { value: true, label: "An" },
    { value: false, label: "Aus" },
];

type ChoiceProps<T> = {
    label: string;
    value: T;
    options: { value: T; label: string }[];
    onChange: (value: T) => void;
    children?: ReactNode;
};

function Choice<T extends number | boolean>({ label, value, options, onChange, children }: ChoiceProps<T>) {
    return (
        <section>
            <h3>{label}</h3>
            <div className="choice" role="group" aria-label={label}>
                {options.map(option => (
                    <button
                        key={String(option.value)}
                        aria-pressed={option.value === value}
                        onClick={() => onChange(option.value)}
                    >
                        {option.label}
                    </button>
                ))}
            </div>
            {children}
        </section>
    );
}

type Props = {
    open: boolean;
    onClose: () => void;
    game: Game;
    onChange: (settings: Partial<Settings>) => void;
    onReset: () => void;
};

export function SettingsSheet({ open, onClose, game, onChange, onReset }: Props) {
    const { settings, phase } = game;
    // the list must not give away the letter while it is still being drawn
    const played = phase === "rolling" ? game.played.slice(0, -1) : game.played;

    const toggle = (letter: string) => {
        const letters = ALPHABET.filter(l => (l === letter) !== settings.letters.includes(l));
        if (letters.length > 0) onChange({ letters });
    };

    return (
        <Sheet open={open} onClose={onClose} title="Einstellungen">
            <Choice
                label="Zeit pro Runde"
                value={settings.seconds}
                options={TIME_OPTIONS.map(value => ({ value, label: value ? formatTime(value * 1000) : "Ohne" }))}
                onChange={seconds => onChange({ seconds })}
            >
                <TimeField seconds={settings.seconds} onChange={seconds => onChange({ seconds })} />
            </Choice>
            <Choice
                label="Nach „Stopp!“"
                value={settings.lastCall}
                options={[
                    { value: false, label: "Sofort Schluss" },
                    { value: true, label: `Noch ${LAST_CALL / 1000} Sekunden` },
                ]}
                onChange={lastCall => onChange({ lastCall })}
            />
            <div className="pair">
                <Choice
                    label="Kategorien"
                    value={settings.showCategories}
                    options={ON_OFF}
                    onChange={showCategories => onChange({ showCategories })}
                />
                <Choice
                    label="Ton"
                    value={settings.sound}
                    options={ON_OFF}
                    onChange={sound => onChange({ sound })}
                />
            </div>
            <section>
                <h3>Buchstaben im Spiel</h3>
                <div className="letters">
                    {ALPHABET.map(letter => (
                        <button
                            key={letter}
                            aria-pressed={settings.letters.includes(letter)}
                            aria-label={played.includes(letter) ? `${letter}, schon gespielt` : letter}
                            data-played={played.includes(letter) || undefined}
                            onClick={() => toggle(letter)}
                        >
                            {letter}
                        </button>
                    ))}
                </div>
            </section>
            {game.round > 0 && (
                <button className="reset" onClick={onReset}>
                    Neues Spiel
                </button>
            )}
        </Sheet>
    );
}
