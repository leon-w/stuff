// The landscape behind the sign: a town, fields and a river. The day passes with the timer.

import { memo, useEffect, useRef } from "react";
import type { CSSProperties, RefObject } from "react";

import { getDaytime } from "./game.ts";
import type { Game } from "./game.ts";
import { churches, EAVES, houses, paths, trees, tvTower, windows } from "./landscape.ts";
import { DAY, DUSK, NIGHT } from "./palettes.ts";
import type { Palette } from "./palettes.ts";

type Ref = { ref?: RefObject<SVGSVGElement | null> };

const FRAME = { className: "landscape", viewBox: "0 0 1200 400", preserveAspectRatio: "xMidYMax slice" };

const ROOFS = ["roof", "roofDark", "roofLight"] as const;

/** Drawn from the back to the front: hills, water, fields, town. */
const Landscape = memo(({ ref, colors: c }: Ref & { colors: Palette }) => (
    <svg ref={ref} {...FRAME}>
        <path d={paths.farHill} fill={c.farHill} />
        <path d={paths.nearHill} fill={c.nearHill} />
        <path d={paths.river} fill={c.river} />

        <path d={paths.wheatLeft} fill={c.wheatLeft} />
        <path d={paths.meadowLeft} fill={c.meadowLeft} />
        <path d={paths.meadowRight} fill={c.meadowRight} />
        <path d={paths.wheatRight} fill={c.wheatRight} />
        <path d={paths.furrows} fill="none" stroke={c.furrow} strokeWidth="3" strokeLinecap="round" />

        {trees.map(({ x, y, rx, ry }) => (
            <ellipse key={x} cx={x} cy={y} rx={rx} ry={ry} fill={c.tree} />
        ))}

        {[tvTower].map(({ x, y, half, pod }) => (
            <g key={x} transform={`translate(${x} ${y})`}>
                <path d={`M${-half} 0L-2-84H2L${half} 0z`} fill={c.shaft} />
                <path d={`M${-pod}-78H${pod}l-4 9H${4 - pod}z`} fill={c.pod} />
                <path d="M0-84v-28" stroke={c.mast} strokeWidth="2" />
            </g>
        ))}
        {churches.map(({ x, y, half, spire }) => (
            <g key={x} transform={`translate(${x} ${y})`}>
                <path d={`M${-half}-50H${half}V0H${-half}z`} fill={c.white} />
                <path d={`M${-spire}-49L0-94L${spire}-49z`} fill={c.spire} />
                <path d="M0-93v-12M-4-101h8" stroke={c.iron} strokeWidth="1.5" />
                <circle cy="-37" r="5" fill={c.clock} stroke={c.iron} strokeWidth="1.5" />
            </g>
        ))}
        {houses.map(({ x, y, w, h, wall, roof }, i) => (
            <g key={x} transform={`translate(${x} ${y})`}>
                <rect y={-h} width={w} height={h} fill={c[wall]} />
                {roof && (
                    <path
                        d={`M${-EAVES} ${1 - h}L${w / 2} ${-h - roof}L${w + EAVES} ${1 - h}z`}
                        fill={c[ROOFS[i % ROOFS.length]]}
                    />
                )}
            </g>
        ))}
        {windows.map(({ x, y, w, h }) => (
            <rect key={`${x} ${y}`} x={x} y={y} width={w} height={h} fill={c.window} />
        ))}

        <path d={paths.frontLeft} fill={c.frontLeft} />
        <path d={paths.frontRight} fill={c.frontRight} />
    </svg>
));

const Lights = memo(({ ref }: Ref) => (
    <svg ref={ref} {...FRAME}>
        {windows
            .filter(({ lit }) => lit)
            .map(({ x, y, w, h }) => (
                <rect key={`${x} ${y}`} x={x} y={y} width={w} height={h} fill="#ffdf7a" />
            ))}
    </svg>
));

const Waves = memo(() => (
    <svg {...FRAME} className="landscape waves">
        <path d={paths.waves} fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
));

// `start` is where the cloud is on the first look, as a part of its way across the sky
const CLOUDS = [
    { top: 5, width: 120, seconds: 170, start: 0.62 },
    { top: 17, width: 84, seconds: 230, start: 0.12 },
    { top: 30, width: 150, seconds: 140, start: 0.9 },
    { top: 43, width: 96, seconds: 200, start: 0.4 },
];

const Clouds = memo(() =>
    CLOUDS.map(({ top, width, seconds, start }) => (
        <svg
            key={top}
            className="cloud"
            viewBox="0 -2 120 46"
            style={{ top: `${top}%`, width, "--seconds": `${seconds}s`, "--start": start } as CSSProperties}
        >
            <path d="M18 44a15 15 0 0 1-2-29.9A22 22 0 0 1 57 11a17 17 0 0 1 29 8 13 13 0 0 1 16 25z" />
        </svg>
    ))
);

const STARS = Array.from({ length: 46 }, (_, i) => ({
    // spreads the stars without any pattern the eye could find
    x: (i * 61.8034) % 100,
    y: (i * 37.17 + (i % 4) * 9) % 58,
    size: 1.5 + (i % 3) * 0.7,
}))
    // none in front of the moon, which is in one of two places
    .filter(({ x, y }) => !(x > 80 && x < 90 && y > 17 && y < 30) && !(x > 57 && x < 75 && y > 47 && y < 57));

const Stars = memo(() => (
    <>
        {STARS.map(({ x, y, size }) => (
            <i key={x} style={{ left: `${x}%`, top: `${y}%`, width: size, height: size }} />
        ))}
        <svg className="moon" viewBox="0 0 40 40">
            <path d="M26 4A17 17 0 1 0 36 26 14 14 0 0 1 26 4Z" fill="#f6edc8" />
        </svg>
    </>
));

/** 0 before `from`, 1 after `to`, with a soft start and end. */
const ramp = (value: number, from: number, to: number) => {
    const x = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return x * x * (3 - 2 * x);
};

type Look = {
    gold: number; // afternoon light, without it blue and orange would mix to gray
    dusk: number;
    night: number;
    stars: number;
    lights: number;
    sun: number; // how much of it is visible
    glow: number; // how red it is
    along: number; // its way to the right, from 0 to 1
    down: number; // its way behind the hills, from 0 to 1
};

/** The day from noon (0) to night (1). The sun is gone before the night is complete. */
function getDay(time: number): Look {
    const way = Math.min(1, time / 0.92);
    return {
        gold: ramp(time, 0.2, 0.48) * (1 - ramp(time, 0.55, 0.8)),
        dusk: ramp(time, 0.35, 0.7),
        night: ramp(time, 0.82, 1),
        stars: ramp(time, 0.9, 1),
        lights: ramp(time, 0.7, 0.9),
        sun: 1 - ramp(time, 0.9, 0.97),
        glow: ramp(time, 0.7, 0.88),
        along: Math.sin((way * Math.PI) / 2),
        down: way ** 1.8,
    };
}

/** The short sunrise between two rounds, from night (0) to a new day (1). */
function getDawn(time: number): Look {
    const rest = 1 - time;
    return {
        gold: ramp(rest, 0, 0.3) * (1 - ramp(rest, 0.3, 0.6)),
        dusk: ramp(rest, 0, 0.6),
        night: ramp(rest, 0.35, 1),
        stars: ramp(rest, 0.6, 1),
        lights: ramp(rest, 0.4, 0.9),
        sun: 1 - ramp(rest, 0.6, 0.95),
        glow: ramp(rest, 0.1, 0.6),
        along: 0,
        down: rest ** 2,
    };
}

const DAWN_LENGTH = 1300; // about as long as the letters roll

/** Follows the daytime with every frame. Jumps, like after "Stopp!", turn into soft moves. */
export function Scene({ game }: { game: Game }) {
    const duskSky = useRef<HTMLDivElement>(null);
    const goldSky = useRef<HTMLDivElement>(null);
    const nightSky = useRef<HTMLDivElement>(null);
    const sun = useRef<HTMLDivElement>(null);
    const glow = useRef<HTMLDivElement>(null);
    const clouds = useRef<HTMLDivElement>(null);
    const stars = useRef<HTMLDivElement>(null);
    const dayLand = useRef<SVGSVGElement>(null);
    const duskLand = useRef<SVGSVGElement>(null);
    const nightLand = useRef<SVGSVGElement>(null);
    const lights = useRef<SVGSVGElement>(null);

    // the shown daytime runs after `lead`, which runs after the real one, so moves start and end softly
    const shown = useRef<number | null>(null);
    const lead = useRef(0);
    const dawnStart = useRef<number | null>(null);

    useEffect(() => {
        const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
        let frame = 0;
        let last = performance.now();

        // only opacity and transform, those are cheap enough for every frame
        const show = (look: Look) => {
            const fade = (ref: RefObject<HTMLElement | SVGElement | null>, opacity: number) => {
                ref.current!.style.opacity = opacity.toFixed(4);
            };
            fade(duskSky, look.dusk);
            fade(goldSky, look.gold);
            fade(nightSky, look.night);
            fade(stars, look.stars);
            fade(clouds, 1 - look.night);
            fade(lights, look.lights);
            fade(sun, look.sun);
            fade(glow, look.glow);
            // covered landscapes are hidden, or they would shine through at the edges
            fade(dayLand, look.dusk === 1 ? 0 : 1);
            fade(duskLand, look.night === 1 ? 0 : look.dusk);
            fade(nightLand, look.night);
            sun.current!.style.transform =
                `translate(calc((14 + var(--sun-way) * ${look.along.toFixed(5)}) * 1cqw), ` +
                `calc((9 + var(--sun-drop) * ${look.down.toFixed(5)}) * 1cqh))`;
        };

        const step = (time: number) => {
            let target = getDaytime(game, Date.now());
            if (shown.current === null || calm) {
                shown.current = lead.current = target;
            } else if (shown.current > 0.9 && target < 0.1) {
                // the day would run backwards, a new morning is nicer
                shown.current = lead.current = 0;
                dawnStart.current = time;
            } else {
                // after "Stopp!" the sun must not go back up
                if (game.phase === "lastCall") target = Math.max(target, lead.current);
                const part = 1 - Math.exp(-Math.max(0, time - last) / 260);
                lead.current += (target - lead.current) * part;
                shown.current += (lead.current - shown.current) * part;
            }
            last = time;

            const dawn = dawnStart.current === null ? 1 : (time - dawnStart.current) / DAWN_LENGTH;
            if (dawn >= 1 || target > 0.1) {
                dawnStart.current = null;
            }
            const arrived = Math.abs(target - shown.current) < 0.0005 && Math.abs(target - lead.current) < 0.0005;
            if (arrived && dawnStart.current === null && game.endsAt === null) {
                shown.current = lead.current = target;
            } else {
                frame = requestAnimationFrame(step);
            }
            show(dawnStart.current === null ? getDay(shown.current) : getDawn(Math.max(0, dawn)));
        };
        step(last);
        return () => cancelAnimationFrame(frame);
    }, [game]);

    return (
        <div className="scene" aria-hidden="true">
            <div ref={duskSky} className="sky dusk" />
            <div ref={goldSky} className="sky gold" />
            <div ref={nightSky} className="sky night" />
            <div ref={sun} className="sun">
                <div ref={glow} />
            </div>
            <div ref={clouds} className="sky">
                <Clouds />
            </div>
            <div ref={stars} className="sky">
                <Stars />
            </div>
            <Landscape ref={dayLand} colors={DAY} />
            <Landscape ref={duskLand} colors={DUSK} />
            <Landscape ref={nightLand} colors={NIGHT} />
            <Waves />
            <Lights ref={lights} />
        </div>
    );
}
