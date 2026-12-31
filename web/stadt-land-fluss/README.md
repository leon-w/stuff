# stadt-land-fluss

**[Open the app](https://leon-w.github.io/stuff/stadt-land-fluss/)**

Draws the letters for [Stadt Land Fluss](https://de.wikipedia.org/wiki/Stadt,_Land,_Fluss) and runs the clock, made for a phone in the middle of the table. It also works in a browser on a computer, where the space bar presses the main button. The answers are still written on paper. The app is in German, like the game.

- No letter comes twice until all were played. Q, X and Y are off by default.
- The timer is optional and can be set to any time. A round can be extended, also after the time is up. The day in the landscape passes with it, and at night the round is over.
- After "Stopp!" the round ends at once, or the others get 10 more seconds.
- Categories can be turned on in the settings. Tap them to change them, add your own or get a random selection.
- The game is saved in the browser, so it continues after a reload.

The rules are in [game.ts](src/game.ts), without any UI. `npm test -w stadt-land-fluss` tests them, also as part of the build.

The landscape is calculated in [landscape.ts](src/landscape.ts): houses and trees stand on the ground line, and the waves are placed inside the river. The tests check that nothing floats, overlaps or stands in the water, so change the numbers there and run them. The colors for day, dusk and night are in [palettes.ts](src/palettes.ts).
