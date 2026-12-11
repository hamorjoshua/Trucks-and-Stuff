# Maps

Each map is one file here that describes the whole playing field. `valley.js` is map 1.

## Adding a map

1. Copy `valley.js` to a new file, e.g. `north.js`, and give it its own `id` and `name`.
2. Fill in its `nodes` (places), `lanes` (roads, one per cargo), `producers`, `orders`, `depots`
   (as many as you like, each with its own `limit` and day-one `opening` stock), `weather` and names.
   A lane between two depots is a shuttle: it draws from one depot and fills the other.
3. Register it in `index.js`: `export const MAPS = { valley, north };`.
4. Start it with `restart(sound, 'north')` (see `src/app.js`). The new game is saved first, then the
   page reloads so the whole game loads with that map.

Set `story: false` unless the map has its own scripted campaign. The valley's story (Fairhaven,
the expansion sites, Tideway, its incidents and customer bookings) only runs on the valley.

## Art

All art is optional while a map is being built:

- **Atlas:** `atlas.image` names a painting in `src/art/print/`. Without `atlas.points`, `hubs` and
  `tracks`, places sit at their `x`/`y` and roads run straight between towns.
- **Banners:** `src/art/banners/locations/<place id>.webp` and `routes/<from>-<to>.webp`. Missing
  ones show a plain paper band (places) or a drawn scene (routes).
- **Map marks:** a place without its own mark in `src/dispatch/marks.js` uses its kind's mark.

`test/maps.test.js` runs a small two-depot map through the game and is a good template.
