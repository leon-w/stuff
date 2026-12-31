# stadt-land-fluss for Apple TV

Draws the letters for [Stadt Land Fluss](https://de.wikipedia.org/wiki/Stadt,_Land,_Fluss) and runs the clock on the TV. The answers are still written on paper. The app is in German, like the game. It is written in SwiftUI and shares no code with the [web app](../../web/stadt-land-fluss).

- No letter comes twice until all were played. Q, X and Y are off by default.
- The timer is optional. A round can be paused and extended, also after the time is up. The day in the landscape passes with it, and at night the round is over.
- After "Stopp!" the round ends at once, or the others get 10 more seconds.
- Play/Pause on the remote pauses the round, or draws the next letter. A round without a timer it stops.
- The game is saved, so it continues after the app was closed.

## Installing

Needs Xcode 26 or later and an Apple TV with tvOS 26 or later.

1. On the Apple TV, open Settings → Remotes and Devices → Remote App and Devices. Pair it in Xcode under Window → Devices and Simulators.
2. Sign in with your Apple ID in Xcode under Settings → Apple Accounts. Write `DEVELOPMENT_TEAM = <your team ID>` into `tvos/Team.xcconfig`, which is not in git.
3. Run [`../install.py`](../install.py). With a free Apple ID, do this again after 7 days.

## Code

The rules are in [Game.swift](StadtLandFluss/Game.swift), without any UI, and are tested in [GameTests.swift](StadtLandFlussTests/GameTests.swift). [GameModel.swift](StadtLandFluss/GameModel.swift) adds the clock and saving. The sounds are calculated in [Sound.swift](StadtLandFluss/Sound.swift), without recordings.

The town sign is in [Sign.swift](StadtLandFluss/Sign.swift) and the landscape in [Landscape.swift](StadtLandFluss/Landscape.swift), with its colors for day, dusk and night in `Palette`. Both are drawn in code, without images. The icon is the sign and the banner shows both: after a change, draw them again with [render-icons.swift](render-icons.swift).
