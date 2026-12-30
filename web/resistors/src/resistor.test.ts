import assert from "node:assert/strict";
import { test } from "node:test";

import {
    BAND_COUNTS,
    changeCount,
    COLORS,
    findMisread,
    findSeries,
    formatMultiplier,
    formatOhms,
    formatPlain,
    formatRange,
    fromHash,
    getRange,
    getRoles,
    getSeries,
    meaning,
    nearestStandard,
    read,
    readOtherWay,
    toColors,
    toHash,
    type ColorName,
} from "./resistor.ts";

const c = (text: string) => text.split(" ") as ColorName[];

test("reads known resistors", () => {
    const cases: [string, number, number, number?][] = [
        ["yellow violet red gold", 4700, 5],
        ["red violet green gold", 2_700_000, 5],
        ["red red orange", 22_000, 20],
        ["brown black black gold", 10, 5],
        ["yellow violet gold gold", 4.7, 5],
        ["yellow violet silver silver", 0.47, 10],
        ["yellow violet pink gold", 0.047, 5],
        ["yellow white white brown brown", 4990, 1],
        ["brown black black red brown", 10_000, 1],
        ["orange orange black brown violet red", 3300, 0.1, 50],
        ["white white white white gray gray", 999e9, 0.01, 1],
        ["black", 0, 0],
    ];
    for (const [colors, ohms, tolerance, drift] of cases) {
        const reading = read(c(colors));
        assert.deepEqual([reading.ohms, reading.tolerance, reading.drift], [ohms, tolerance, drift], colors);
    }
    assert.deepEqual(getRange(read(c("yellow violet red gold"))), [4465, 4935]);
});

test("values without rounding errors survive the way to colors and back", () => {
    for (const count of [3, 4, 5, 6]) {
        const roles = getRoles(count);
        const allowed = roles.map(role => COLORS.map(({ name }) => name).filter(name => meaning(role, name) !== undefined));
        for (const first of allowed[0].slice(1))
            for (const second of allowed[1])
                for (const multiplier of allowed[roles.indexOf("exponent")]) {
                    const colors = [first, second, ...(count >= 5 ? ["green"] : []), multiplier, "red", "red"].slice(0, count) as ColorName[];
                    const { ohms, tolerance, drift } = read(colors);
                    assert.deepEqual(toColors(ohms, count, tolerance, drift), colors);
                    assert.deepEqual(fromHash(toHash(colors)), colors);
                    assert.equal(Number(formatPlain(ohms).replaceAll("\u202f", "")), ohms);
                }
    }
});

test("series match the published lists", () => {
    const list = (text: string) => text.split(" ").map(value => Math.round(Number(value) * 100));
    assert.deepEqual(getSeries(6), list("1.0 1.5 2.2 3.3 4.7 6.8"));
    assert.deepEqual(getSeries(12), list("1.0 1.2 1.5 1.8 2.2 2.7 3.3 3.9 4.7 5.6 6.8 8.2"));
    assert.deepEqual(
        getSeries(96),
        list(
            "1.00 1.02 1.05 1.07 1.10 1.13 1.15 1.18 1.21 1.24 1.27 1.30 1.33 1.37 1.40 1.43 1.47 1.50 1.54 1.58 1.62 1.65 1.69 1.74 1.78 1.82 1.87 1.91 1.96 2.00 2.05 2.10 2.15 2.21 2.26 2.32 2.37 2.43 2.49 2.55 2.61 2.67 2.74 2.80 2.87 2.94 3.01 3.09 3.16 3.24 3.32 3.40 3.48 3.57 3.65 3.74 3.83 3.92 4.02 4.12 4.22 4.32 4.42 4.53 4.64 4.75 4.87 4.99 5.11 5.23 5.36 5.49 5.62 5.76 5.90 6.04 6.19 6.34 6.49 6.65 6.81 6.98 7.15 7.32 7.50 7.68 7.87 8.06 8.25 8.45 8.66 8.87 9.09 9.31 9.53 9.76"
        )
    );
    assert.deepEqual(getSeries(192).slice(-8), list("9.20 9.31 9.42 9.53 9.65 9.76 9.88").toSpliced(0, 0, 909));
});

test("knows standard values", () => {
    assert.equal(findSeries(c("yellow violet red gold")), 6);
    assert.equal(findSeries(c("green brown red gold")), 24);
    assert.equal(findSeries(c("yellow white white brown brown")), 96);
    assert.equal(findSeries(c("yellow blue red gold")), undefined);
    assert.equal(findSeries(c("black brown red gold")), undefined);
    assert.equal(findSeries(["black"]), undefined);
    assert.deepEqual(nearestStandard(c("yellow blue red gold")), c("yellow violet red gold"));
    assert.deepEqual(nearestStandard(c("white white red gold")), c("brown black orange gold"));
    assert.equal(nearestStandard(c("black black red gold")), null);
});

test("finds likely mistakes", () => {
    assert.deepEqual(findMisread(c("yellow blue red gold")), {
        band: 1,
        seen: "blue",
        actual: "violet",
        colors: c("yellow violet red gold"),
    });
    assert.equal(findMisread(c("green green red gold"))?.actual, "blue");

    const otherWay = (text: string) => readOtherWay(c(text))?.join(" ") ?? null;
    assert.equal(otherWay("brown brown black green brown"), "brown green black brown brown");
    assert.equal(otherWay("yellow violet red gold"), null); // gold is not a digit
    assert.equal(otherWay("brown red red brown"), null); // the same
    assert.equal(otherWay("yellow violet black brown brown"), null); // 1.1 GΩ ±0.02%
});

test("changing the number of bands keeps the value", () => {
    let colors = c("yellow violet red gold");
    for (const count of [5, 6, 4, 3, 5, 3, 6, 4]) {
        colors = changeCount(colors, count);
        assert.equal(colors.length, count);
        assert.equal(read(colors).ohms, 4700);
    }
    assert.deepEqual(colors, c("yellow violet red gold"));
    assert.deepEqual(changeCount(colors, 1), ["black"]);
    // always something valid, even for extreme values
    for (const extreme of ["yellow violet pink gold", "black black red gold", "white white white white brown", "black black black pink brown", "black"])
        for (const count of BAND_COUNTS) assert.ok(fromHash(toHash(changeCount(c(extreme), count))), `${extreme} to ${count}`);
    assert.equal(read(changeCount(c("yellow violet pink gold"), 5)).ohms, 0.047);
});

test("formats values", () => {
    assert.equal(formatOhms(4700), "4.7\u00a0kΩ");
    assert.equal(formatOhms(0.47), "0.47\u00a0Ω");
    assert.equal(formatOhms(0.047), "47\u00a0mΩ");
    assert.equal(formatOhms(999e9), "999\u00a0GΩ");
    assert.equal(formatRange(990, 1010), "990 to 1010\u00a0Ω");
    assert.equal(formatRange(4465, 4935), "4.465 to 4.935\u00a0kΩ");
    assert.equal(formatPlain(4700000), "4\u202f700\u202f000");
    assert.equal(formatPlain(0.0047), "0.0047");
    assert.deepEqual([-3, -1, 0, 2, 3, 5, 7, 9].map(formatMultiplier), ["×0.001", "×0.1", "×1", "×100", "×1k", "×100k", "×10M", "×1G"]);
});

test("ignores broken links", () => {
    for (const hash of ["", "#", "#red", "#gold-red-red-gold", "#red-red", "#red-red-red-black", "#a-b-c-d", "#constructor-red-red"])
        assert.equal(fromHash(hash), null, hash);
    assert.deepEqual(fromHash("#black"), ["black"]);
});
