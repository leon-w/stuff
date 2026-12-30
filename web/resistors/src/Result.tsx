import {
    findMisread,
    findSeries,
    formatOhms,
    formatPlain,
    formatRange,
    getRange,
    nearestStandard,
    read,
    readOtherWay,
    scale,
    type ColorName,
} from "./resistor.ts";

interface Props {
    colors: ColorName[];
    onChange: (colors: ColorName[]) => void;
}

/** A better reading, if this one is unlikely or if the resistor could also be read from the other end. */
function getHint(colors: ColorName[]): { text: string; colors: ColorName[] } | null {
    const otherWay = readOtherWay(colors);
    const isStandard = findSeries(colors) !== undefined;
    if (otherWay) return { text: `${isStandard ? "" : "Not standard. "}Other way round?`, colors: otherWay };
    if (isStandard) return null;

    const misread = findMisread(colors);
    if (misread) return { text: `Not standard. ${misread.actual[0].toUpperCase()}${misread.actual.slice(1)}, not ${misread.seen}?`, colors: misread.colors };
    const nearest = nearestStandard(colors);
    return nearest && { text: "Not standard. Closest:", colors: nearest };
}

/** The resistance, how it is calculated, and the range that the tolerance allows. */
export function Result({ colors, onChange }: Props) {
    const reading = read(colors);
    const { digits, exponent, ohms, tolerance, drift } = reading;
    const { number, unit } = scale(ohms);
    const isLink = colors.length === 1;
    const hint = isLink ? null : getHint(colors);

    return (
        <div className="result">
            <p className="value" role="status">
                <strong>
                    {number} {unit}
                </strong>{" "}
                {!isLink && <span>±{tolerance}%</span>}
            </p>
            {isLink ? (
                <p>Wire link</p>
            ) : (
                <>
                    <p>
                        {digits.join("")} × {formatPlain(Number(`1e${exponent}`))} = {formatPlain(ohms)} Ω
                    </p>
                    <p>
                        {formatRange(...getRange(reading))}
                        {drift !== undefined && `, ${drift} ppm/°C`}
                    </p>
                </>
            )}
            {hint && (
                <p className="hint">
                    {hint.text}{" "}
                    <button type="button" onClick={() => onChange(hint.colors)}>
                        {formatOhms(read(hint.colors).ohms)}
                    </button>
                </p>
            )}
        </div>
    );
}
