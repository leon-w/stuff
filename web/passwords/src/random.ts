const RANGE = 2 ** 32;

/**
 * A random integer from 0 to max - 1, from the browser's cryptographic random generator.
 *
 * A plain `random % max` would make small numbers slightly more likely whenever max does not divide 2^32.
 * That is avoided by throwing away the numbers at the end of the range and drawing again.
 */
export function randomInt(max: number): number {
    if (!Number.isInteger(max) || max < 1 || max > RANGE) throw new RangeError(`Invalid maximum: ${max}`);
    const limit = RANGE - (RANGE % max);
    const buffer = new Uint32Array(1);
    do {
        crypto.getRandomValues(buffer);
    } while (buffer[0] >= limit);
    return buffer[0] % max;
}

export const pick = <T>(items: ArrayLike<T>): T => items[randomInt(items.length)];

export const randomBytes = (count: number) => crypto.getRandomValues(new Uint8Array(count));
