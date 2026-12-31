# stuff

Random collection of scripts and tools I use for my own purposes.

## Web apps

- [Countdown](https://leon-w.github.io/stuff/countdown/): countdowns that fill the whole screen
- [Password generator](https://leon-w.github.io/stuff/passwords/): passwords, passphrases, PINs, keys and UUIDs
- [Resistor color codes](https://leon-w.github.io/stuff/resistors/): the resistance from the color bands
- [Stadt Land Fluss](https://leon-w.github.io/stuff/stadt-land-fluss/): random letters, a timer and categories for the game

The code is in [web](web).

## Apple TV apps

- [Stadt Land Fluss](tvos/stadt-land-fluss): random letters and a timer for the game, on the TV

With a free Apple ID, they stop opening after 7 days. [tvos/install.py](tvos/install.py) shows how long each one still runs and installs it again:

```sh
tvos/install.py         # choose from a list
tvos/install.py --all   # install everything
```

It finds every folder in [tvos](tvos) with an Xcode project. The scheme needs the same name as the project, which is the default in Xcode.
