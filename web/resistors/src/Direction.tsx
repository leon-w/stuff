import { useWidth } from "./Instrument.tsx";
import type { ColorName } from "./resistor.ts";
import { getGeometry, Resistor } from "./Resistor.tsx";

const EXAMPLE: ColorName[] = ["green", "blue", "orange", "gold"];

/** Shows which end of a resistor comes first. */
export function Direction() {
    const [ref, width] = useWidth();
    const geometry = getGeometry(Math.min(width - 32, 330), EXAMPLE.length, 32, 72);
    const { columns, bandWidth, height } = geometry;
    const first = columns[0] + bandWidth / 2;
    const [gapStart, gapEnd] = [columns[2] + bandWidth, columns[3]];
    const y = height + 16;
    return (
        <section className="direction">
            <h2>Which end comes first?</h2>
            <div className="figure" ref={ref}>
                {width > 0 && (
                    <>
                        <div className="wire" style={{ top: height / 2, width: geometry.bodyRight + 32 }} />
                        <Resistor colors={EXAMPLE} geometry={geometry} width={width} />
                        <svg className="marks" width={width} height={height + 52} aria-hidden="true">
                            <path d={`M${first} ${y + 8}V${y - 8}m-5 6l5-6l5 6`} />
                            <path d={`M${gapStart} ${y - 8}v5q0 4 4 4H${gapEnd - 4}q4 0 4-4v-5`} />
                            <text x={columns[0] - 6} y={y + 26}>
                                start here
                            </text>
                            <text x={(gapStart + gapEnd) / 2} y={y + 26} textAnchor="middle">
                                wider gap
                            </text>
                        </svg>
                    </>
                )}
            </div>
            <p>The wider gap is before the tolerance band. Gold and silver never come first.</p>
        </section>
    );
}
