# passwords

**[Open the app](https://leon-w.github.io/stuff/passwords/)**

Generates passwords, passphrases, PINs, keys and UUIDs (version 4 and 7). Everything happens in the browser.

## Security

- All randomness comes from `crypto.getRandomValues`, without modulo bias ([random.ts](src/random.ts)).
- Every password that fits the settings is equally likely, so the number of bits shown is exact and not an estimate ([generate.ts](src/generate.ts)).
- There are no runtime dependencies except for two fonts, which are part of the build.
- A content security policy forbids all network requests from scripts ([vite.config.ts](vite.config.ts)). It is only added to the build, because the dev server needs a connection.
- Only the settings are stored, never anything that was generated.

What it cannot protect against: browser extensions that read the page, and apps or clipboard managers that read what was copied.

## Usage

Shortcuts: `N` new, `C` copy, `H` hide. Add `#uuid`, `#passphrase`, `#pin` or `#key` to the address to open one of them directly.

`npm test -w passwords` runs the tests. They also run as part of the build.

The passphrases use the [EFF large word list](https://www.eff.org/dice) (CC BY 3.0 US).
