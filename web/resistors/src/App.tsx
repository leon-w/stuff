import { useEffect, useState } from "react";

import { Board } from "./Board.tsx";
import { Direction } from "./Direction.tsx";
import { Instrument } from "./Instrument.tsx";
import { BAND_COUNTS, changeCount, fromHash, toHash, type ColorName } from "./resistor.ts";
import { Result } from "./Result.tsx";

const EXAMPLE: ColorName[] = ["yellow", "violet", "red", "gold"];

export function App() {
    const [colors, setColors] = useState(() => fromHash(location.hash) ?? EXAMPLE);

    // the address always describes what is shown, so it can be bookmarked and shared
    useEffect(() => {
        const hash = toHash(colors);
        // not on every step while a ribbon is pulled, because browsers limit how often the address can change
        const timer = setTimeout(() => {
            if (location.hash !== hash) history.replaceState(null, "", hash);
        }, 200);
        return () => clearTimeout(timer);
    }, [colors]);

    useEffect(() => {
        const onHashChange = () => {
            const linked = fromHash(location.hash);
            if (linked) setColors(linked);
        };
        addEventListener("hashchange", onHashChange);
        return () => removeEventListener("hashchange", onHashChange);
    }, []);

    return (
        <>
            <Board />
            <header>
                <h1>Resistor color codes</h1>
                <fieldset className="counts">
                    <legend>Bands</legend>
                    {BAND_COUNTS.map(count => (
                        <label key={count}>
                            <input
                                type="radio"
                                className="sr-only"
                                name="count"
                                checked={colors.length === count}
                                onChange={() => setColors(changeCount(colors, count))}
                            />
                            <span>{count}</span>
                        </label>
                    ))}
                </fieldset>
            </header>
            <main>
                <Result colors={colors} onChange={setColors} />
                <Instrument colors={colors} onChange={setColors} />
                <Direction />
            </main>
        </>
    );
}
