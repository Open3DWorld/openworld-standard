🇬🇧 English · [🇫🇷 Français](README.fr.md)

# OpenWorld: open data to recreate the real world

A common format, proposed to the community, so that 3D maps made by different people, with different engines, can live on one single map.

![A 3D city built from open data](docs/img/arbre-blanc.jpg)

**Three ideas:**
- **Real**: terrain and buildings come from public data, not imagination.
- **Live**: trams, bikes, rivers and weather can animate the map with what is happening now.
- **Open**: every source is credited with its licence. Your engine, your choices.

## Try it
~~~
npm install
node outils/demarrer.mjs 34301 my-map     # INSEE code of your town (France)
node outils/direct.mjs 34301              # live feeds found near you
node outils/verifier.mjs my-map           # your tier
~~~

Full text: [docs/STANDARD.md](docs/STANDARD.md). An example: [format/exemple](format/exemple). Tool messages are currently in French.

## The method

To build your map step by step: [The OpenWorldFrance Method](https://github.com/Open3DWorld/methode).

---
Tools under MIT, standard text under CC BY 4.0. Data keeps its own licence. Screenshot: Montpellier in Pocket 3D, © Enzo Valvasori, not covered by the MIT licence; © IGN, © OpenStreetMap contributors.
