import assert from "node:assert/strict";
import { test } from "node:test";
import { drawCategories, drawLetter, formatTime, getDaytime, getLeft, LAST_CALL, NEW_GAME, randomInt, restore, update } from "./game.ts";
import type { Game, Settings } from "./game.ts";

const withSettings = (settings: Partial<Settings>): Game => update(NEW_GAME, { type: "settings", settings });
const start = (game: Game, now = 0) =>
    update(update(game, { type: "draw", letter: drawLetter(game) }), { type: "landed", now });

test("no letter repeats until all were played, and none twice in a row", () => {
    let game = withSettings({ letters: ["A", "B", "C", "D"] });
    for (let cycle = 0; cycle < 20; cycle++) {
        const seen = new Set<string>();
        for (let i = 0; i < 4; i++) {
            const before = game.letter;
            game = start(game);
            assert.notEqual(game.letter, before);
            seen.add(game.letter!);
        }
        assert.equal(seen.size, 4);
        assert.equal(game.played.length, 4);
    }
});

test("only selected letters are drawn, also if there is just one", () => {
    let game = withSettings({ letters: ["Q"] });
    for (let i = 0; i < 3; i++) {
        game = start(game);
        assert.equal(game.letter, "Q");
    }
});

test("random numbers stay in range and reach every value", () => {
    const seen = new Set(Array.from({ length: 2000 }, () => randomInt(23)));
    assert.deepEqual([...seen].sort((a, b) => a - b), Array.from({ length: 23 }, (_, i) => i));
});

test("the round ends when the time is up", () => {
    const game = start(withSettings({ seconds: 60 }), 1000);
    assert.equal(getLeft(game, 1000), 60_000);
    assert.equal(update(game, { type: "tick", now: 60_999 }).phase, "running");
    const over = update(game, { type: "tick", now: 61_000 });
    assert.equal(over.phase, "over");
    assert.equal(over.stopped, false);
});

test("a pause keeps the time", () => {
    let game = start(withSettings({ seconds: 60 }));
    game = update(game, { type: "pause", now: 20_000 });
    assert.equal(getLeft(game, 500_000), 40_000);
    assert.equal(update(game, { type: "tick", now: 500_000 }).phase, "paused");
    game = update(game, { type: "resume", now: 500_000 });
    assert.equal(getLeft(game, 510_000), 30_000);
});

test("extra time works while running, paused and after the time is up, but not after a stop", () => {
    const game = start(withSettings({ seconds: 60 }));
    const longer = update(game, { type: "extend", now: 10_000, ms: 30_000 });
    assert.equal(getLeft(longer, 10_000), 80_000);
    assert.equal(longer.total, 90_000);

    const paused = update(game, { type: "pause", now: 10_000 });
    assert.equal(getLeft(update(paused, { type: "extend", now: 99_000, ms: 60_000 }), 99_000), 110_000);

    const over = update(game, { type: "tick", now: 60_000 });
    const again = update(over, { type: "extend", now: 70_000, ms: 30_000 });
    assert.equal(again.phase, "running");
    assert.equal(again.round, over.round);
    assert.equal(getLeft(again, 70_000), 30_000);

    const stopped = update(game, { type: "stop", now: 10_000 });
    assert.equal(update(stopped, { type: "extend", now: 10_000, ms: 30_000 }), stopped);
    const noTimer = start(withSettings({ seconds: 0 }));
    assert.equal(update(noTimer, { type: "extend", now: 0, ms: 30_000 }), noTimer);
});

test("stop ends the round at once, or after a last call that never adds time", () => {
    assert.equal(update(start(NEW_GAME), { type: "stop", now: 5000 }).phase, "over");

    const game = start(withSettings({ seconds: 60, lastCall: true }));
    const lastCall = update(game, { type: "stop", now: 5000 });
    assert.equal(lastCall.phase, "lastCall");
    assert.equal(getLeft(lastCall, 5000), LAST_CALL);
    assert.equal(update(lastCall, { type: "tick", now: 15_000 }).phase, "over");
    assert.equal(update(game, { type: "stop", now: 55_000 }).phase, "over");

    const noTimer = start(withSettings({ seconds: 0, lastCall: true }));
    assert.equal(getLeft(noTimer, 99_000), null);
    assert.equal(update(noTimer, { type: "stop", now: 99_000 }).phase, "lastCall");
});

test("a replaced letter does not count as a new round", () => {
    let game = start(NEW_GAME);
    game = start(game);
    assert.equal(game.round, 1);
    game = start(update(game, { type: "stop", now: 0 }));
    assert.equal(game.round, 2);
    assert.equal(game.played.length, 3);
});

test("random categories keep Stadt, Land, Fluss and add three different ones", () => {
    for (let i = 0; i < 50; i++) {
        const categories = drawCategories(NEW_GAME.settings);
        assert.deepEqual(categories.slice(0, 3), ["Stadt", "Land", "Fluss"]);
        assert.equal(new Set(categories).size, 6);
    }
});

test("a saved game continues, and broken data starts a new one", () => {
    const saved = JSON.stringify(start(withSettings({ seconds: 60 })));
    assert.equal(getLeft(restore(saved, 10_000), 10_000), 50_000);
    assert.equal(restore(saved, 70_000).phase, "over");
    // settings that did not exist yet when the game was saved get their default
    const old = JSON.stringify({ ...NEW_GAME, settings: { seconds: 60 } });
    assert.deepEqual(restore(old, 0).settings, { ...NEW_GAME.settings, seconds: 60 });
    assert.deepEqual(restore("{oops", 0), NEW_GAME);
    assert.deepEqual(restore(null, 0), NEW_GAME);
});

test("the day passes with the clock and ends with the round", () => {
    const game = start(withSettings({ seconds: 60 }));
    assert.equal(getDaytime(NEW_GAME, 0), 0);
    assert.equal(getDaytime(game, 0), 0);
    assert.equal(getDaytime(game, 30_000), 0.5);
    assert.equal(getDaytime(update(game, { type: "tick", now: 60_000 }), 60_000), 1);
    assert.equal(getDaytime(start(withSettings({ seconds: 0 })), 99_000), 0);
});

test("time is rounded up, so the clock only shows 0:00 at the end", () => {
    assert.equal(formatTime(120_000), "2:00");
    assert.equal(formatTime(59_001), "1:00");
    assert.equal(formatTime(1), "0:01");
    assert.equal(formatTime(0), "0:00");
});
