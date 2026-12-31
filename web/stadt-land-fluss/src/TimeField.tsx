import { MAX_SECONDS } from "./game.ts";

const STEP = 15;

type Props = { seconds: number; onChange: (seconds: number) => void };

/** Any time in minutes and seconds, typed or in small steps. */
export function TimeField({ seconds: total, onChange }: Props) {
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;

    const digits = (label: string, value: string, set: (value: number) => void) => (
        <input
            aria-label={label}
            inputMode="numeric"
            autoComplete="off"
            value={value}
            onFocus={event => event.target.select()}
            // new digits push the old ones out on the left, like on a microwave
            onChange={event => set(Math.min(59, Number(event.target.value.replace(/\D/g, "").slice(-2))))}
        />
    );

    return (
        <div className="time">
            <button
                aria-label={`${STEP} Sekunden weniger`}
                disabled={total === 0}
                onClick={() => onChange((Math.ceil(total / STEP) - 1) * STEP)}
            >
                −
            </button>
            {digits("Minuten", String(minutes), value => onChange(value * 60 + seconds))}
            :
            {digits("Sekunden", String(seconds).padStart(2, "0"), value => onChange(minutes * 60 + value))}
            <button
                aria-label={`${STEP} Sekunden mehr`}
                disabled={total === MAX_SECONDS}
                onClick={() => onChange(Math.min(MAX_SECONDS, (Math.floor(total / STEP) + 1) * STEP))}
            >
                +
            </button>
        </div>
    );
}
