# Regions design: the North and the Front

Handoff brief for the next agent. It covers what exists, what is decided and what remains to build.

## The arc of every game

One company, one cash balance, one shared fleet. It grows across three regions in a fixed order:

1. **The Valley** (`src/maps/valley.js`): the home region. It is fully built and holds the story systems (Tideway, Fairhaven, sites, disruptions).
2. **The North** (`src/maps/north.js`): snowbound terrain with two depots (Summit, Hollow) and depot-to-depot shuttles.
3. **The Front** (`src/maps/front.js`): an invaded territory in a WW2-style event. The company is asked to run military and civilian logistics:
   - supplies come up from the rear railhead to small forward dumps;
   - the dumps serve a garrison, a field hospital and town relief.

The order lives in `WORLD` in `src/maps/index.js`. `src/maps/README.md` explains how regions work. The atlas edge arrows (`flip-region`) flip between open regions.

## What exists now (skeleton)

- **All three region files** have:
  - nodes and lanes
  - producers, orders and depots
  - a `weather` table and short names
  - an atlas with no image yet: the North uses `.snowfield`, the Front uses `.unpainted`.
- **Each region file also holds data that nothing reads yet:**
  - `unlock: { after, cash, cost }`: North 20,000 / 15,000; Front 45,000 / 30,000.
  - `conditions`: regional conditions, each with an effect hint: `payloadLoss`, `fuel`, `closes` (lane ids), `loadingRoom` (a multiplier), `noIce`.
  - `theme`: `'snow'` or `'war'`.
- **`openRegion(state, id)` in `src/sim.js`:** adds a region's places and roads to a save. Depots start with their opening stock, and lanes start with 0 trucks.
- **Debug and preview:** `?debug` → "Unlock everything" opens all regions (`src/debug.js`). `?regions=all` previews them.
- **Weather today:** only the home region's weather is drawn (`state.weather`, from `MAP.weather`). It applies network-wide. Non-home `weather` tables are ignored.

## To build

### 1. Unlock letters (approved by the user)
- **The offer:** when cash first reaches `unlock.cash` and the `unlock.after` region is open, set `state.regionOffers[id] = day`. The offer persists until taken.
  - Check after `closeDay` in `advanceDay`, so it sees closing cash.
  - Add a history entry such as "A letter from the North".
- **The letter:** in `src/dispatch/mail.js`, add a file `{ id: 'region-' + id, title: region.name, note: 'Territory invitation' }`. Render it with `letter(...)`, with an "Open the North · $15,000" stamp button. Disable the button when cash is below the cost.
- **The action:** add `buyRegion(state, id)` to sim, which subtracts the cost and calls `openRegion` with a history entry. Wire a new `open-region` action in `take()` in `src/dispatch/dispatch.js`. Do not reuse the names `region` or `open-site`, which are taken.
- **The Front's letter:** it should read as a government requisition, not a sales offer.
- **Numbers:** read them only from `unlock` in the region file.

### 2. Per-region weather and conditions
- **The draw:** each non-home open region draws its own weather each day from its `weather` table.
  - Use a **separate RNG** seeded from (day, region index) so the valley's `state.seed` sequence, and with it valley determinism and existing tests, is unchanged.
  - Store the result in `state.regionWeather[id]` and `report.regionWeather`.
- **Looking up conditions:** add `weatherOf(state, nodeId)`. It returns `state.weather` for home nodes and `state.regionWeather[regionOf(id).id]` otherwise. Merge each region's `conditions` into the lookup used by `CONDITIONS` consumers.
- **Applying effects** in `dispatch()` / `pushSupply` / `closeDay`, per lane, using the weather of `lane.from`:
  - `payloadLoss` subtracts pallets per truck in `truckPayload`;
  - `fuel` multiplies the fuel price;
  - `closes` makes the listed lanes closed (`blocked: 'closed'`, the same path as disruption closures);
  - `loadingRoom` multiplies the loading room of that region's depots;
  - `noIce` stops `iceSpaces` from reserving ice;
  - supply loss: if a region needs it, add `weatherSupplyLoss` per region (read via `regionOf`).
- **Forecast:** `forecastWeek` stratifies home weather only. Regional draws should get the same treatment (`weatherSamples` per region).
- **UI:**
  - The atlas date pill should show the visible region's condition.
  - Next-day forecasts should show region condition pills, using the existing `condPill`/`pillRow` in `dispatch.js`: SNOW, BLIZZARD, DEEP FREEZE for the North; MUD, RATIONING, AIR RAID, SHELLING for the Front.
  - Daily events should prefix the region name.

### 3. The Front's wartime flavour (ideas, not decided)
- **Depots:** a large rear railhead plus two small forward dumps. Small forward limits make forward stock the puzzle. Possibly more dumps later, unlocked as the line moves.
- **Customers:** garrison, field hospital, civilian relief. Possible priority rules:
  - The hospital pays little but missed deliveries cost reputation heavily.
  - The garrison has hard deadlines, like the valley's rush contracts.
- **Events:** a front-line shift that closes a dump for N days or moves demand between dumps, using the existing `DISRUPTIONS` shape. Requisition letters (one-off convoys) could reuse the order/contract system.
- **Pay:** the Front might pay on government terms: a steady flat fee plus per-pallet rates lower than the valley's.

### 4. The North's flavour (ideas)
- Snow-specific: chains or snow tires as a truck upgrade that reduces `payloadLoss`. Food keeps without ice in deep freeze.
- The shuttles between Summit and Hollow are the core puzzle: balance two depots.

### 5. Art and placeholders
- Each region may have `atlas.image`, plus `points`/`hubs`/`tracks` for painted roads (see the README). Banners fall back to `.banner-blank`.
- Add a `.warzone` background, styled like `.snowfield` (sheet.css), keyed on `theme: 'war'`. Today the atlas checks `region.snow`; switch that to `theme`.
- Placeholder art is acceptable.

### 6. Balance (open)
- **Untouched-valley cash:** about $12k at day 30, then falling (−$9.8k by day 120). Reaching $20k needs reasonable play. Check that the North offer lands around days 40–70 for a decent player, and the Front around days 90–120.
- **Producer and order numbers** in north.js and front.js are first guesses. Tune them after the regional effects exist.

## Constraints
- Valley determinism: existing tests (`npm test`, 89 passing) must stay green. Draw nothing new from `state.seed`.
- `state.nodes` / `state.lanes` hold only opened regions. Always filter by them.
- Story systems stay gated by `MAP.story` (valley only).
- Run playwright screenshot scripts with the scratchpad as cwd. Never commit `shots/`.
