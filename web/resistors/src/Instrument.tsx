import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";

import { COLORS, formatMultiplier, getRoles, meaning, type ColorName, type Role } from "./resistor.ts";
import { getGeometry, Resistor } from "./Resistor.tsx";

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

export function useWidth() {
    const ref = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(0);
    useLayoutEffect(() => {
        const element = ref.current!;
        const measure = () => setWidth(element.clientWidth);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, []);
    return [ref, width] as const;
}

const HEADINGS: Record<Role, [long: string, short: string]> = {
    digit: ["digit", ""],
    exponent: ["Multiplier", "Times"],
    tolerance: ["Tolerance", "Tol."],
    drift: ["Drift", "Drift"],
};
const ORDINALS = ["1st", "2nd", "3rd"];

function getHeading(role: Role, band: number, compact: boolean) {
    if (role === "digit") return compact ? ORDINALS[band] : `${ORDINALS[band]} digit`;
    return HEADINGS[role][compact ? 1 : 0];
}

function getLabel(role: Role, value: number, compact: boolean) {
    if (role === "digit") return String(value);
    if (role === "exponent") return formatMultiplier(value);
    if (role === "tolerance") return compact ? `${value}%` : `±${value}%`;
    return compact ? String(value) : `${value} ppm`;
}

interface Props {
    colors: ColorName[];
    onChange: (colors: ColorName[]) => void;
}

/** The resistor, and the chart below it. A ribbon connects every band with its meaning. */
export function Instrument({ colors, onChange }: Props) {
    const [ref, width] = useWidth();
    const roles = getRoles(colors.length);
    const small = width < 560;
    const geometry = getGeometry(width, colors.length, small ? 64 : 104, small ? 92 : 148);
    const { columns, columnWidths, bandWidth } = geometry;
    // no space for the long labels
    const compact = columnWidths[0] < 90;

    const select = (band: number, color: ColorName) => {
        if (colors[band] !== color) onChange(colors.with(band, color));
    };
    const focusBand = (band: number) =>
        ref.current?.querySelector<HTMLInputElement>(`[data-band="${band}"] input:checked`)?.focus();

    // the ribbons can be pulled up and down with the mouse
    const drag = (event: PointerEvent) => {
        if (event.buttons !== 1 || event.pointerType === "touch") return;
        const column = (event.target as Element).closest<HTMLElement>("[data-band]");
        const cell = column && document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-color]");
        if (cell && column.contains(cell)) select(Number(column.dataset.band), cell.dataset.color as ColorName);
    };
    const moveSideways = (event: KeyboardEvent, band: number) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        focusBand(band + step);
    };

    return (
        <div className={compact ? "instrument compact" : "instrument"} ref={ref} style={{ "--band": `${bandWidth}px` } as CSSProperties}>
            {width > 0 && (
                <>
                    <div className="trace" style={{ top: geometry.height / 2 }} />
                    <div className="wire" style={{ top: geometry.height / 2 }} />
                    <Resistor
                        colors={colors}
                        geometry={geometry}
                        width={width}
                        onBand={colors.length === 1 ? undefined : focusBand}
                    />
                    {colors.length > 1 && (
                        <div className="chart" onPointerMove={drag}>
                            <div className="names" aria-hidden="true">
                                {COLORS.map(({ name }) => (
                                    <div key={name} className="name">
                                        <i style={{ background: `var(--${name}-metal, var(--${name}))` }} />
                                        {capitalize(name)}
                                    </div>
                                ))}
                            </div>
                            {roles.map((role, band) => {
                                const row = COLORS.findIndex(({ name }) => name === colors[band]);
                                return (
                                    <fieldset
                                        key={`${role}${band}`}
                                        data-band={band}
                                        aria-label={getHeading(role, band, false)}
                                        className="column"
                                        style={{ left: columns[band], width: Math.min(columnWidths[band] - 2, width - columns[band]) }}
                                        onKeyDown={event => moveSideways(event, band)}
                                    >
                                        <legend>{getHeading(role, band, compact)}</legend>
                                        <div
                                            className="ribbon"
                                            style={{
                                                background: `var(--${colors[band]}-metal, var(--${colors[band]}))`,
                                                height: `calc(var(--tuck) + var(--heading) + ${row + 1} * var(--row) - 5px)`,
                                            }}
                                        />
                                        {COLORS.map(({ name }, i) => {
                                            const value = meaning(role, name);
                                            if (value === undefined) return null;
                                            const top = `calc(var(--heading) + ${i} * var(--row))`;
                                            const label = getLabel(role, value, compact);
                                            return (
                                                <label key={name} className="cell" data-color={name} style={{ top }}>
                                                    <input
                                                        type="radio"
                                                        className="sr-only"
                                                        name={`band${band}`}
                                                        checked={colors[band] === name}
                                                        onChange={() => select(band, name)}
                                                        aria-label={`${capitalize(name)}, ${getLabel(role, value, false)}`}
                                                    />
                                                    <span>{label}</span>
                                                </label>
                                            );
                                        })}
                                    </fieldset>
                                );
                            })}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
