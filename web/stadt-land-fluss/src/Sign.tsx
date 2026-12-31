import { useEffect, useEffectEvent, useState } from "react";

import { sounds } from "./device.ts";
import { formatTime, randomInt } from "./game.ts";
import type { Game } from "./game.ts";

const STEPS = 16;

/** Lets random letters fly past, slower and slower, until the drawn one lands. */
function useRoll({ phase, letter, settings }: Game, onLanded: () => void) {
    const [face, setFace] = useState(letter);
    const land = useEffectEvent(onLanded);
    const flip = useEffectEvent((step: number) => {
        setFace(previous => {
            const others = settings.letters.filter(l => l !== previous && l !== letter);
            return step === STEPS || others.length === 0 ? letter : others[randomInt(others.length)];
        });
        if (settings.sound) sounds.roll();
    });

    useEffect(() => {
        if (phase !== "rolling") return;
        const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
        let step = calm ? STEPS - 1 : 0;
        let timeout = 0;
        const next = () => {
            step++;
            flip(step);
            if (step === STEPS) land();
            else timeout = setTimeout(next, 45 + 190 * (step / STEPS) ** 3);
        };
        timeout = setTimeout(next, 0);
        return () => clearTimeout(timeout);
    }, [phase, letter]);

    return phase === "rolling" ? face : letter;
}

type Props = { game: Game; left: number | null; hurry: boolean; onLanded: () => void };

/** The town sign. When the round is over it is crossed out, like at the end of a town. */
export function Sign({ game, left, hurry, onLanded }: Props) {
    const { phase, letter } = game;
    const face = useRoll(game, onLanded);

    if (phase === "ready" || letter === null) {
        return (
            <h1 className="sign title">
                <span>Stadt</span>
                <span>Land</span>
                <span>Fluss</span>
            </h1>
        );
    }

    const line = phase === "over" ? (game.stopped ? "Stopp!" : "Zeit um!") : left === null ? "Los!" : formatTime(left);

    return (
        <div className="sign" data-hurry={hurry || undefined}>
            <p className="letter" key={phase === "rolling" ? face : "landed"} aria-hidden="true">
                {face}
            </p>
            <p className="line" role={left === null ? undefined : "timer"}>
                {line}
            </p>
            <p className="visually-hidden" aria-live="assertive">
                {phase === "running" && `Buchstabe ${letter}`}
                {phase === "over" && line}
            </p>
            {phase === "over" && (
                <svg className="strike" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0 100L100 0" />
                </svg>
            )}
        </div>
    );
}
