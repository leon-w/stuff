import { useId } from "react";

import { getRoles, type ColorName, type Role } from "./resistor.ts";

/** Where the bands are, in pixels. The chart uses the same numbers, so that it lines up with the bands. */
export interface Geometry {
    columns: number[];
    columnWidths: number[];
    bandWidth: number;
    bodyLeft: number;
    bodyRight: number;
    height: number;
}

/** The share of the width that a band and its column in the chart get. This also makes the gap before the tolerance. */
const WEIGHTS: Record<Role, number> = { digit: 0.9, exponent: 1.5, tolerance: 1.45, drift: 1 };

/** `names` is the space for the row names to the left of the chart. */
export function getGeometry(width: number, count: number, names: number, height: number): Geometry {
    const roles = getRoles(count);
    const weights = roles.map(role => WEIGHTS[role]);
    const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
    // a single band sits in the middle of a resistor of the usual size
    const total = count === 1 ? 4.75 : sum(weights);
    const margin = Math.max(9, Math.min(26, width * 0.026));
    const unit = Math.min(132, (width - names - margin) / total);
    const bandWidth = Math.round(Math.max(10, Math.min(30, unit * 0.24)));
    const start = names + margin;
    const columns = weights.map((_, i) => Math.round(start + (count === 1 ? 1.65 : sum(weights.slice(0, i))) * unit));
    const last = count === 1 ? start + 3.3 * unit : columns.at(-1)!;
    return {
        columns,
        columnWidths: weights.map(weight => weight * unit),
        bandWidth,
        bodyLeft: names,
        bodyRight: Math.round(last + bandWidth + margin),
        height,
    };
}

/** The outline of the body: two thick caps with a slimmer part between them. */
function getOutline({ columns, bandWidth, bodyLeft: left, bodyRight: right, height: h }: Geometry) {
    const inset = h * 0.1;
    const bend = Math.min(h * 0.2, bandWidth);
    const cap = columns.length === 1 ? h * 0.42 : (columns[0] - left) * 2 + bandWidth;
    const r = Math.min(h * 0.28, cap * 0.45);
    const [a, b] = [left + cap, right - cap];
    return `M${left + r} 0H${a - bend / 2}C${a + bend / 2} 0 ${a} ${inset} ${a + bend} ${inset}H${b - bend}C${b} ${inset} ${b - bend / 2} 0 ${b + bend / 2} 0
        H${right - r}Q${right} 0 ${right} ${r}V${h - r}Q${right} ${h} ${right - r} ${h}H${b + bend / 2}C${b - bend / 2} ${h} ${b} ${h - inset} ${b - bend} ${h - inset}
        H${a + bend}C${a} ${h - inset} ${a + bend / 2} ${h} ${a - bend / 2} ${h}H${left + r}Q${left} ${h} ${left} ${h - r}V${r}Q${left} 0 ${left + r} 0Z`;
}

interface Props {
    colors: ColorName[];
    geometry: Geometry;
    width: number;
    onBand?: (band: number) => void;
}

export function Resistor({ colors, geometry, width, onBand }: Props) {
    const id = useId();
    const { height, columns, bandWidth, bodyLeft, bodyRight } = geometry;
    const outline = getOutline(geometry);
    return (
        <svg
            className={colors.length >= 5 ? "resistor precise" : "resistor"}
            width={width}
            height={height}
            role="img"
            aria-label={`Resistor with ${colors.length === 1 ? "one band" : `${colors.length} bands`}: ${colors.join(", ")}`}
        >
            <defs>
                <clipPath id={`${id}clip`}>
                    <path d={outline} />
                </clipPath>
                <linearGradient id={`${id}shade`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#fff" stopOpacity=".12" />
                    <stop offset=".2" stopColor="#fff" stopOpacity=".5" />
                    <stop offset=".32" stopColor="#fff" stopOpacity=".06" />
                    <stop offset=".6" stopColor="#000" stopOpacity="0" />
                    <stop offset="1" stopColor="#000" stopOpacity=".34" />
                </linearGradient>
            </defs>
            <g clipPath={`url(#${id}clip)`}>
                <rect className="body" x={bodyLeft} width={bodyRight - bodyLeft} height={height} />
                {colors.map((color, i) => (
                    <rect
                        key={i}
                        className="band"
                        x={columns[i]}
                        width={bandWidth}
                        height={height}
                        style={{ fill: `var(--${color})` }}
                    />
                ))}
                <rect className="shade" x={bodyLeft} width={bodyRight - bodyLeft} height={height} fill={`url(#${id}shade)`} />
            </g>
            {onBand &&
                columns.map((x, i) => (
                    <rect key={i} className="target" x={x - 8} width={bandWidth + 16} height={height} onClick={() => onBand(i)} />
                ))}
        </svg>
    );
}
