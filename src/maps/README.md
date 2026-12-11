# Maps (regions)

Each map is one region of the same game: one company, one cash balance, one day and one fleet.
The atlas shows one region at a time; the arrows on its edges flip between the regions the
company has opened. `valley.js` is the home region; `north.js` adds the snowbound second region and `front.js` the third.

The order regions sit in is `WORLD` in `index.js`. A region joins a game through
`openRegion(state, id)` in `sim.js`. In normal play the closing balance triggers a persistent invitation in Letters. Accepting it charges the opening cost. Add `?regions=all` to preview every region.

## Adding a map

1. Copy `valley.js` to a new file, e.g. `north.js`, and give it its own `id` and `name`.
2. Fill in its `nodes` (places), `lanes` (roads, one per cargo), `producers`, `orders`, `depots`
   (as many as you like, each with its own `limit` and day-one `opening` stock), `weather` and names.
   A lane between two depots is a shuttle: it draws from one depot and fills the other.
3. Register it in `index.js` (`MAPS`) and place it in `WORLD` after the valley.
4. Open it in a game with `openRegion(state, 'id')`. (A map can also be the home region of a
   separate game via `restart(sound, 'id')`.)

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

## Cargos

The base cargos (food, materials, beams) live in `BASE_CARGOS` in `src/sim.js`. A map can add its
own under `cargos`, e.g.

```js
cargos: {
  medicine: { name: 'Medical supplies', short: 'Medicine', noun: 'medical', icon: 'package',
    color: '#a33b3b', capacity: 8, rate: 60, stocked: true, chilled: true,
    perishable: { rate: 0.1, heat: 0.2 }, trucks: { refrigerated: 12 } },
},
```

Then give it a producer, depot `limit`/`opening` entries, lanes and market `orders`. Stock,
loading, sales, spoilage, forecasts, labels and colours all follow from the registry.

## Expansions

Any region can list places and roads that join it later, under `expansions`. How many, and what
kind, is up to each map: a new customer, a supplier, another depot, or just a new road between two
places already there. Each one is offered by letter the first day its condition holds (while its
region is open); the player opens it for its cost and nominates a truck for its first road.

```js
import { all, day, cash, confidence, carried, opened } from './offers.js';

expansions: {
  'field-hospital-2': {
    node: { id: 'field-hospital-2', name: 'Second Field Hospital', kind: 'market', x: 60, y: 90, icon: 'store' },
    lanes: [{ id: 'dump-east-hospital-2-food', from: 'dump-east', to: 'field-hospital-2', cargo: 'food', km: 24 }],
    order: { food: 8 },                 // a new customer's standing order
    // producer: { cargo, amount, storage } for a new supplier
    // depot: { limit, opening } for a new depot
    cost: 9000,
    terms: 'The text of the invitation letter.',
    letter: { sender: 'Army Medical Corps', note: 'Requisition' },  // optional
    offer: all(confidence('garrison', 70, 'Fort Ash'), carried(['railhead-east-food'], 500, 'food sent forward')),
  },
  'river-road': {                       // a road-only expansion: no node, just lanes
    name: 'River road', lanes: [/* ... */], cost: 2500, terms: '...', offer: day(60),
  },
},
```

`offer` is any `{ ready(state), progress(state) }`; `src/maps/offers.js` has building blocks
(`day`, `cash`, `confidence`, `carried`, `opened`, `all`), and a map can write its own. Optional art:
a billboard `src/art/billboards/<id>.webp` for the letter, banners for the new place and road.
The valley's quarry and Westbank are defined this way in `valley.js` (Fairhaven keeps its own
introductory letter). The North and the Front have empty `expansions` for now.
