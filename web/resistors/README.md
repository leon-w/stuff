# resistors

**[Open the app](https://leon-w.github.io/stuff/resistors/)**

Reads the resistance from the color bands of a resistor with 3 to 6 bands, or from the single black band of a wire link.

A ribbon connects every band with its meaning in the chart. Click a value or pull the ribbon to change it. With the keyboard, use `↑` `↓` for the color and `←` `→` for the band. If the value is not a standard one, or if the resistor could also be read from the other end, the more likely value is suggested. A small guide shows which end comes first.

The address contains the colors (`#yellow-violet-red-gold`), so every resistor can be linked.

Everything about resistors is in [resistor.ts](src/resistor.ts), without any UI. `npm test -w resistors` tests it, also as part of the build. The colors follow IEC 60062:2016, as [listed on Wikipedia](https://en.wikipedia.org/wiki/Electronic_color_code). Older tables differ for some tolerances, such as gray. The standard values are the [E series](https://en.wikipedia.org/wiki/E_series_of_preferred_numbers).
