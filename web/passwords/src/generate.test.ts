import assert from "node:assert/strict";
import { test } from "node:test";

import {
    cleanSymbols,
    DEFAULT_SYMBOLS,
    keyGenerator,
    passphraseGenerator,
    passwordGenerator,
    pinGenerator,
    uuidGenerator,
    type Generator,
} from "./generate.ts";
import { randomInt } from "./random.ts";
import { WORDS } from "./words.ts";

const many = ({ next }: Generator, count = 500) => Array.from({ length: count }, next);
const password = {
    length: 20,
    lower: true,
    upper: true,
    digits: true,
    symbols: true,
    symbolSet: DEFAULT_SYMBOLS,
    noLookalikes: false,
};
const onlyDigits = { ...password, lower: false, upper: false, symbols: false };

/** Fails for about one in a million runs if the values are evenly distributed. */
function assertUniform(counts: number[]) {
    const expected = counts.reduce((a, b) => a + b) / counts.length;
    const chiSquare = counts.reduce((sum, count) => sum + (count - expected) ** 2 / expected, 0);
    const degrees = counts.length - 1;
    const z = 4.9;
    const limit = degrees * (1 - 2 / (9 * degrees) + z * Math.sqrt(2 / (9 * degrees))) ** 3;
    assert.ok(chiSquare < limit, `chi-square ${chiSquare} is above ${limit}`);
}

test("randomInt is evenly distributed", () => {
    for (const max of [2, 10, 75]) {
        const counts = new Array(max).fill(0);
        for (let i = 0; i < max * 2000; i++) counts[randomInt(max)]++;
        assertUniform(counts);
    }
});

test("randomInt draws again instead of favoring small numbers", t => {
    const values = [2 ** 32 - 1, 2 ** 32 - 6, 2 ** 32 - 7];
    t.mock.method(crypto, "getRandomValues", (buffer: Uint32Array) => {
        buffer[0] = values.shift()!;
        return buffer;
    });
    // 2^32 % 10 = 6, so the last 6 numbers of the range are not used
    assert.equal(randomInt(10), 9);
    assert.equal(values.length, 0);
});

test("randomInt rejects invalid limits", () => {
    for (const max of [0, -1, 1.5, NaN, 2 ** 32 + 1]) assert.throws(() => randomInt(max), RangeError);
    assert.equal(randomInt(1), 0);
});

test("passwords have the right length and contain every kind", () => {
    for (const length of [4, 5, 20, 128]) {
        for (const text of many(passwordGenerator({ ...password, length }), 200)) {
            assert.equal(text.length, length);
            for (const kind of [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/]) assert.match(text, kind);
        }
    }
});

test("passwords only contain what is allowed", () => {
    assert.ok(many(passwordGenerator(onlyDigits)).every(text => /^\d{20}$/.test(text)));
    assert.ok(many(passwordGenerator({ ...password, noLookalikes: true })).every(text => !/[Il1|O0o]/.test(text)));
    assert.ok(many(passwordGenerator({ ...password, symbolSet: "§ab §" })).every(text => /^[a-zA-Z0-9§]+$/.test(text)));
    assert.equal(passwordGenerator({ ...onlyDigits, digits: false }).next(), "");
});

test("every valid password is equally likely", () => {
    // two characters out of "0-9" and "!", with at least one of each: 20 possibilities
    const generator = passwordGenerator({ ...onlyDigits, symbols: true, symbolSet: "!", length: 2 });
    const counts = new Map<string, number>();
    for (const text of many(generator, 40_000)) counts.set(text, (counts.get(text) ?? 0) + 1);
    assert.equal(counts.size, 20);
    assert.ok(Math.abs(generator.bits - Math.log2(20)) < 1e-9);
    assertUniform([...counts.values()]);
});

test("symbols are cleaned up", () => {
    assert.equal(cleanSymbols("a1 !!?\t€é!"), "!?€");
    assert.equal(cleanSymbols(""), "");
});

test("the word list is complete", () => {
    assert.equal(WORDS.length, 6 ** 5);
    assert.equal(new Set(WORDS).size, WORDS.length);
    assert.ok(WORDS.every(word => /^[a-z-]{3,9}$/.test(word)));
});

test("passphrases", () => {
    const options = { words: 5, separator: " ", capitalize: false, number: false };
    for (const text of many(passphraseGenerator(options))) {
        assert.equal(text.split(" ").length, 5);
        assert.ok(text.split(" ").every(word => WORDS.includes(word)));
    }
    for (const text of many(passphraseGenerator({ ...options, capitalize: true, number: true }))) {
        assert.match(text, /^([A-Z][a-z-]+\d? ?){5}$/);
        assert.equal(text.match(/\d/g)?.length, 1);
    }
    assert.ok(Math.abs(passphraseGenerator(options).bits - 64.6) < 0.1);
});

test("PINs keep leading zeros", () => {
    const pins = many(pinGenerator({ length: 4 }), 2000);
    assert.ok(pins.every(pin => /^\d{4}$/.test(pin)));
    assert.ok(pins.some(pin => pin.startsWith("0")));
});

test("keys", () => {
    for (const bytes of [16, 32, 64]) {
        assert.match(keyGenerator({ bytes, format: "hex" }).next(), new RegExp(`^[0-9a-f]{${bytes * 2}}$`));
        assert.equal(Buffer.from(keyGenerator({ bytes, format: "base64" }).next(), "base64").length, bytes);
        const url = keyGenerator({ bytes, format: "base64url" }).next();
        assert.match(url, /^[\w-]+$/);
        assert.equal(Buffer.from(url, "base64url").length, bytes);
    }
});

test("version 4 UUIDs", () => {
    const uuids = many(uuidGenerator({ version: 4, uppercase: false, hyphens: true }));
    assert.ok(uuids.every(uuid => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(uuid)));
    assert.equal(new Set(uuids).size, uuids.length);
    assert.match(uuidGenerator({ version: 4, uppercase: true, hyphens: false }).next(), /^[0-9A-F]{32}$/);
});

test("version 7 UUIDs contain the time and stay in order", () => {
    const now = Date.UTC(2026, 11, 29, 12);
    const uuids = many(uuidGenerator({ version: 7, uppercase: false, hyphens: true }, now), 5000);
    assert.ok(uuids.every(uuid => /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(uuid)));
    assert.equal(parseInt(uuids[0].replace("-", "").slice(0, 12), 16), now);
    assert.deepEqual(uuids, uuids.toSorted());
});
