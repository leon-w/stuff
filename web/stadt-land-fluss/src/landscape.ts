// The shapes of the landscape in a picture of 1200 x 400. Everything is placed relative to the
// ground and the river, so nothing can float, stick out or end up in the water. The tests check that.

import type { Palette } from "./palettes.ts";

type Point = readonly [number, number];

/**
 * The slopes of a natural cubic spline, the line a bent ruler would take. Its curvature never
 * jumps, so there are no bumps. The equations are solved from the first point to the last and back.
 */
function getSlopes(points: readonly Point[]): number[] {
    const last = points.length - 1;
    const step = (i: number) => 1 / (points[i + 1][0] - points[i][0]);
    const rise = (i: number) => 3 * step(i) ** 2 * (points[i + 1][1] - points[i][1]);

    const factors: number[] = [];
    const slopes: number[] = [];
    for (let i = 0; i <= last; i++) {
        const [before, after] = [i > 0 ? step(i - 1) : 0, i < last ? step(i) : 0];
        const value = (i > 0 ? rise(i - 1) : 0) + (i < last ? rise(i) : 0);
        const pivot = 2 * (before + after) - before * (factors[i - 1] ?? 0);
        factors.push(after / pivot);
        slopes.push((value - before * (slopes[i - 1] ?? 0)) / pivot);
    }
    for (let i = last - 1; i >= 0; i--) {
        slopes[i] -= factors[i] * slopes[i + 1];
    }
    return slopes;
}

/** A smooth line through points that go from left to right, or from top to bottom for the river. */
function curve(points: readonly Point[]) {
    const slopes = getSlopes(points);

    /** The exact value of the drawn line at any position. */
    const at = (position: number) => {
        let i = points.findIndex(([p]) => p >= position) - 1;
        if (i < 0) i = position <= points[0][0] ? 0 : points.length - 2;
        const [[p0, v0], [p1, v1]] = [points[i], points[i + 1]];
        const length = p1 - p0;
        const t = Math.min(1, Math.max(0, (position - p0) / length));
        return (
            v0 * (1 + 2 * t) * (1 - t) ** 2 +
            slopes[i] * length * t * (1 - t) ** 2 +
            v1 * t * t * (3 - 2 * t) +
            slopes[i + 1] * length * t * t * (t - 1)
        );
    };

    return { points, slopes, at };
}

type Curve = ReturnType<typeof curve>;

const move = (line: Curve, by: number) => curve(line.points.map(([p, v]) => [p, v + by]));

const round = (value: number) => Math.round(value * 100) / 100;

/** The line as SVG path commands, starting after the first point. `flip` is for lines from top to bottom. */
function trace({ points, slopes }: Curve, { back = false, flip = false } = {}) {
    const write = (p: number, v: number) => (flip ? `${round(v)} ${round(p)}` : `${round(p)} ${round(v)}`);
    const pieces = points.slice(1).map(([p1, v1], i) => {
        const [p0, v0] = points[i];
        const third = (p1 - p0) / 3;
        const [c0, c1] = [write(p0 + third, v0 + slopes[i] * third), write(p1 - third, v1 - slopes[i + 1] * third)];
        return back ? `C${c1} ${c0} ${write(p0, v0)}` : `C${c0} ${c1} ${write(p1, v1)}`;
    });
    const [p, v] = points[back ? points.length - 1 : 0];
    return `${write(p, v)}${(back ? pieces.reverse() : pieces).join("")}`;
}

/** The area between two lines. */
const between = (top: Curve, bottom: Curve, flip = false) =>
    `M${trace(top, { flip })}L${trace(bottom, { back: true, flip })}Z`;

const BOTTOM = curve([
    [0, 400],
    [1200, 400],
]);

// ---- ground ----

const farHill = curve([
    [0, 96],
    [140, 62],
    [280, 86],
    [430, 97],
    [560, 68],
    [690, 55],
    [830, 80],
    [960, 88],
    [1090, 62],
    [1200, 70],
]);

/** Where the land meets the sky and the hill behind it. */
const ridge = curve([
    [0, 112],
    [200, 107],
    [440, 109],
    [650, 105],
    [860, 109],
    [1040, 109],
    [1200, 103],
]);

/** Everything in the town stands on this line. */
export const street = move(ridge, 10);

export const frontLeft = curve([
    [0, 256],
    [140, 239],
    [280, 239],
    [410, 264],
    [510, 316],
    [570, 365],
    [605, 405],
]);

export const frontRight = curve([
    [690, 405],
    [730, 340],
    [800, 275],
    [900, 240],
    [1040, 229],
    [1200, 238],
]);

// ---- fields, they start in front of the town and end below the front hills ----

export const FIELD_GAP = 5; // between the town and the fields

const top = (from: number, to: number) => {
    const steps = 4;
    return curve(
        Array.from({ length: steps + 1 }, (_, i) => {
            const x = from + ((to - from) * i) / steps;
            return [x, street.at(x) + FIELD_GAP] as const;
        })
    );
};

const middleLeft = curve([
    [0, 184],
    [130, 175],
    [260, 172],
    [382, 175],
]);

const middleRight = curve([
    [728, 163],
    [880, 169],
    [1040, 168],
    [1200, 171],
]);

export const fields = {
    meadowLeft: { top: top(0, 468), bottom: middleLeft },
    wheatLeft: {
        top: middleLeft,
        bottom: curve([
            [0, 270],
            [100, 266],
            [220, 255],
            [304, 247],
        ]),
    },
    wheatRight: { top: top(664, 1200), bottom: middleRight },
    meadowRight: {
        top: middleRight,
        bottom: curve([
            [764, 226],
            [850, 258],
            [1000, 264],
            [1200, 264],
        ]),
    },
};

const furrows = [
    [24, 112],
    [76, 156],
    [128, 202],
    [182, 248],
    [236, 294],
]
    .map(([low, high]) => {
        const start = Math.min(fields.wheatLeft.bottom.at(low), frontLeft.at(low)) - 12;
        return `M${low} ${round(start)}L${high} ${round(middleLeft.at(high) + 7)}`;
    })
    .join("");

// ---- river ----

const SOURCE = 612;

/** Its middle and half its width, from the horizon to the front. */
const riverMiddle = curve([
    [ridge.at(SOURCE), SOURCE],
    [145, 639],
    [183, 568],
    [232, 618],
    [310, 606],
    [400, 640],
]);

const riverHalf = curve([
    [ridge.at(SOURCE), 2],
    [145, 13],
    [183, 24],
    [232, 38],
    [310, 78],
    [400, 150],
]);

const bank = (side: 1 | -1) =>
    curve(riverMiddle.points.map(([y, x], i) => [y, x + side * riverHalf.points[i][1]]));

export const river = { start: ridge.at(SOURCE), left: bank(-1), right: bank(1) };

/** `across` goes from -1 at the left bank to 1 at the right one. */
const WAVES = [
    { y: 147, across: 0.2 },
    { y: 176, across: 0 },
    { y: 187, across: -0.1 },
    { y: 209, across: 0.3 },
    { y: 232, across: -0.3 },
    { y: 241, across: 0.25 },
    { y: 268, across: 0.4 },
    { y: 279, across: -0.1 },
    { y: 312, across: 0.1 },
    { y: 324, across: 0.45 },
    { y: 356, across: 0.05 },
].map(({ y, across }) => {
    const middle = (river.left.at(y) + river.right.at(y)) / 2;
    const half = (river.right.at(y) - river.left.at(y)) / 2;
    const length = Math.min(22, half * 0.62);
    return { x: middle + across * half - length / 2, y, length };
});

export const waves = WAVES;

const wavePath = waves
    .map(({ x, y, length }) => {
        const quarter = round(length / 4);
        return `M${round(x)} ${y}q${quarter} ${round(-length / 6)} ${2 * quarter} 0t${2 * quarter} 0`;
    })
    .join("");

// ---- town ----

type Wall = keyof Palette;
type Plan = { x: number; w: number; h: number; wall: Wall; roof?: number };

export const EAVES = 3; // how far a roof sticks out

// `roof` is the height of a gable. Without one the house is a tower block.
const PLANS: Plan[] = [
    { x: 60, w: 30, h: 22, wall: "cream", roof: 16 },
    { x: 100, w: 36, h: 26, wall: "ochre", roof: 18 },
    { x: 150, w: 28, h: 20, wall: "white", roof: 15 },
    // the town on the left and right is only visible on wide screens, where the sign hides the middle
    { x: 230, w: 30, h: 24, wall: "cream", roof: 17 },
    { x: 269, w: 24, h: 34, wall: "brick", roof: 17 },
    { x: 332, w: 32, h: 26, wall: "ochre", roof: 18 },
    { x: 394, w: 26, h: 24, wall: "white", roof: 16 },
    { x: 428, w: 24, h: 34, wall: "ochre", roof: 18 },
    { x: 490, w: 26, h: 30, wall: "cream", roof: 18 },
    { x: 525, w: 30, h: 24, wall: "brick", roof: 17 },
    { x: 650, w: 26, h: 26, wall: "ochre", roof: 16 },
    { x: 686, w: 26, h: 62, wall: "tower" },
    { x: 716, w: 32, h: 44, wall: "towerLight" },
    { x: 772, w: 28, h: 54, wall: "towerDark" },
    { x: 809, w: 30, h: 26, wall: "cream", roof: 17 },
    { x: 890, w: 26, h: 56, wall: "tower" },
    { x: 920, w: 32, h: 38, wall: "towerLight" },
    { x: 1004, w: 32, h: 24, wall: "white", roof: 17 },
    { x: 1046, w: 26, h: 22, wall: "brick", roof: 15 },
];

/** The lowest point of the ground below something, so that it has no gap under any corner. */
const groundBelow = (from: number, to: number) => Math.max(street.at(from), street.at((from + to) / 2), street.at(to));

export const houses = PLANS.map(plan => ({ ...plan, y: groundBelow(plan.x, plan.x + plan.w) }));

export const windows = houses.flatMap(({ x, y, w, h }, house) => {
    const columns = Math.floor((w - 4) / 8);
    const rows = Math.floor((h - 4) / 10);
    const gap = (w - columns * 4) / (columns + 1);
    return Array.from({ length: columns * rows }, (_, i) => ({
        house,
        x: round(x + gap + (i % columns) * (4 + gap)),
        y: round(y - h + 5 + Math.floor(i / columns) * 10),
        w: 4,
        h: 5,
        lit: (i * 7 + house * 3) % 5 < 3,
    }));
});

export const churches = [470, 312].map(x => ({ x, y: groundBelow(x - 11, x + 11), half: 11, spire: 14 }));

export const tvTower = { x: 760, y: groundBelow(756, 764), half: 4, pod: 10 };

export const trees = [20, 40, 194, 210, 378, 572, 588, 856, 872, 968, 984, 1094, 1112, 1160].map((x, i) => {
    const [rx, ry] = [9 + (i % 2) * 3, 13 + (i % 3) * 3];
    // a round tree touches the ground only in the middle
    return { x, rx, ry, y: round(street.at(x) + 1 - ry) };
});

export const paths = {
    farHill: between(farHill, BOTTOM),
    nearHill: between(ridge, BOTTOM),
    meadowLeft: between(fields.meadowLeft.top, fields.meadowLeft.bottom),
    wheatLeft: between(fields.wheatLeft.top, fields.wheatLeft.bottom),
    wheatRight: between(fields.wheatRight.top, fields.wheatRight.bottom),
    meadowRight: between(fields.meadowRight.top, fields.meadowRight.bottom),
    furrows,
    river: between(river.left, river.right, true),
    waves: wavePath,
    frontLeft: between(frontLeft, curve([[0, 405], [605, 405]])),
    frontRight: between(frontRight, curve([[690, 405], [1200, 405]])),
};
