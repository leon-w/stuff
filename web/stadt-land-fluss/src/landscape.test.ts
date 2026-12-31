import assert from "node:assert/strict";
import { test } from "node:test";
import {
    churches,
    EAVES,
    FIELD_GAP,
    fields,
    frontLeft,
    frontRight,
    houses,
    paths,
    river,
    street,
    trees,
    tvTower,
    waves,
    windows,
} from "./landscape.ts";

const range = (from: number, to: number, step = 1) =>
    Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

const inRiver = (x: number, y: number) => y >= river.start && x >= river.left.at(y) && x <= river.right.at(y);

/** Everything that stands in the town, with the space it takes at the ground and above it. */
const buildings = [
    ...houses.map(({ x, y, w, roof }) => {
        const eaves = roof ? EAVES : 0;
        return { from: x - eaves, to: x + w + eaves, y, feet: [x, x + w] };
    }),
    ...churches.map(({ x, y, spire, half }) => ({ from: x - spire, to: x + spire, y, feet: [x - half, x + half] })),
    ...[tvTower].map(({ x, y, pod, half }) => ({ from: x - pod, to: x + pod, y, feet: [x - half, x + half] })),
].sort((a, b) => a.from - b.from);

test("buildings do not touch each other", () => {
    for (const [i, { from }] of buildings.slice(1).entries()) {
        assert.ok(from >= buildings[i].to, `the building at ${from} overlaps the one that ends at ${buildings[i].to}`);
    }
});

test("buildings stand on the ground: no gap below, and not in the fields", () => {
    for (const { from, y, feet } of buildings) {
        for (const x of range(feet[0], feet[1])) {
            assert.ok(y >= street.at(x) - 0.01, `gap below the building at ${from}`);
            assert.ok(y < street.at(x) + FIELD_GAP, `the building at ${from} reaches into the field`);
        }
    }
});

test("trees stand on the ground, next to the buildings and the fields", () => {
    for (const { x, y, rx, ry } of trees) {
        assert.ok(y + ry >= street.at(x), `the tree at ${x} floats`);
        assert.ok(y + ry < street.at(x) + FIELD_GAP, `the tree at ${x} stands in a field`);
        for (const { from, to } of buildings) {
            assert.ok(x + rx <= from || x - rx >= to, `the tree at ${x} covers the building at ${from}`);
        }
    }
});

test("the river does not flow through trees, buildings or fields", () => {
    for (const y of range(river.start, 235)) {
        for (const x of [river.left.at(y), river.right.at(y)]) {
            for (const tree of trees) {
                assert.ok(((x - tree.x) / tree.rx) ** 2 + ((y - tree.y) / tree.ry) ** 2 > 1, `tree at ${tree.x}`);
            }
            for (const { from, to, y: ground } of buildings) {
                assert.ok(y > ground || x < from || x > to, `building at ${from}`);
            }
        }
    }
    // the ends of the fields that point to the river
    for (const { top, bottom } of [fields.meadowLeft, fields.wheatLeft]) {
        for (const [x, y] of [top.points.at(-1)!, bottom.points.at(-1)!]) assert.ok(x < river.left.at(y) - 5);
    }
    for (const { top, bottom } of [fields.wheatRight, fields.meadowRight]) {
        for (const [x, y] of [top.points[0], bottom.points[0]]) assert.ok(x > river.right.at(y) + 5);
    }
});

test("the river gets wider all the way to the front", () => {
    let last = 0;
    for (const y of range(river.start, 400)) {
        const width = river.right.at(y) - river.left.at(y);
        assert.ok(width > last, `at ${y}`);
        last = width;
    }
});

test("waves are completely in the water and not below a hill", () => {
    for (const { x, y, length } of waves) {
        for (const px of range(x - 2, x + length + 2)) {
            for (const py of [y - length / 6 - 1, y + length / 6 + 1]) {
                assert.ok(inRiver(px, py), `wave at ${x}, ${y} reaches the land`);
                assert.ok(px > 605 || py < frontLeft.at(px), `wave at ${x}, ${y} is on the left hill`);
                assert.ok(px < 690 || py < frontRight.at(px), `wave at ${x}, ${y} is on the right hill`);
            }
        }
    }
});

test("the posts of the sign stay dry", () => {
    // at the feet they are at least 95 away from the middle, on all screens from 320 to 1920 pixels
    for (const y of range(river.start, 250)) {
        assert.ok(river.left.at(y) > 510 && river.right.at(y) < 690, `at ${y}`);
    }
});

test("windows are inside of their house", () => {
    for (const { house, x, y, w, h } of windows) {
        const wall = houses[house];
        assert.ok(x >= wall.x + 2 && x + w <= wall.x + wall.w - 2);
        assert.ok(y >= wall.y - wall.h + 2 && y + h <= wall.y - 2);
    }
});

test("no strip of land is left between the fields and the front hills", () => {
    for (const x of range(0, 280)) assert.ok(fields.wheatLeft.bottom.at(x) >= frontLeft.at(x), `at ${x}`);
    for (const x of range(870, 1200)) assert.ok(fields.meadowRight.bottom.at(x) >= frontRight.at(x), `at ${x}`);
});

test("all paths are complete", () => {
    for (const [name, path] of Object.entries(paths)) {
        assert.doesNotMatch(path, /NaN|undefined|Infinity/, name);
    }
});
