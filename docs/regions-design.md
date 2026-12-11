# Regions design: the North and the Front

## Implementation status

Both regions are playable through Letters. The original design brief is preserved below as a record of the decisions and alternatives.

- The North adds heating fuel, a tanker body, individual snow chains, and a Spring Pass shortcut available from day 64. Deep freeze raises each northern town’s fuel order by eight pallets.
- The Front adds medical supplies, flatbed ammunition runs, Fort Ash convoy requisitions, West Dump relocations and a Ridge Dump expansion after 90 food pallets reach the original forward dumps. A delivery day earns a $150 allowance plus 85% of the base pallet rates. Missing the hospital’s medicine order costs three extra confidence points.
- Each open region draws its own conditions. Both atlases have painted maps, traced roads, location and route banners, plates, and letterheads.
- In four managed-fleet simulations, the North opened on days 35–40. Three reached the Front on days 90–94. One still had $28,174 on day 130. The simulations used Fairhaven, the quarry, truck purchases and route reviews every third day. These are examples of the sensitivity to fleet decisions.

## Original design brief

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

### 5. Art: making a region's map, banners and plates

Every piece of art is optional. Missing art falls back to a placeholder, so a region plays before it is painted. Images go in `src/art/...` and are picked up by filename through `import.meta.glob`, so no code registers them. Use **webp** format. The valley's existing art sets the style (engraved, printed-paper look). Match it, with a palette for each region:
- **North:** cold whites, slate blue, pine green.
- **Front:** olive drab, rust, smoke grey, muted khaki. It should be wartime but not gory: craters, sandbags, broken bridges, a requisitioned town.

**Atlas (the region's map)**
- **File:** `src/art/print/<region>.webp`, e.g. `north.webp`, `front.webp`.
  - **1530 × 2720 px, portrait 9:16**, the same as `atlas.webp`.
  - Paint the land, the roads and every place. Leave space beside each town for the game's tag.
- **Register it:** set `atlas.image: 'north.webp'` in the region file.
- **Fill in three coordinate tables** in the region file's `atlas`. All values are **percentages** of the image (x from the left, y from the top). Copy the valley's shapes from `src/maps/valley.js`:
  - `points[nodeId] = [x, y]`: where the town's tag sits, beside the painted town so the drawing still shows.
  - `hubs[nodeId] = [x, y]`: the single junction point where every road into that town ends.
  - `tracks[laneId] = [[x,y], ...]`: the road traced point by point along the painted road, starting at the `from` hub and ending at the `to` hub. Two lanes on the same road (food and materials) share one track constant.
  - Track endpoints snap to hubs automatically.
- **How to trace:**
  - Open the image in any editor that shows pixel coordinates. Divide by the image size and multiply by 100.
  - Then load `?debug` → "Unlock everything", flip to the region and check the tags and moving trucks against the painting.
  - Run screenshot scripts with the scratchpad as cwd.
- **Placeholder until painted:**
  - Places sit at their node `x, y` (also percentages).
  - Roads are straight lines between them.
  - The background is `.snowfield` (North) or `.unpainted` (Front). Add a `.warzone` background keyed on `theme: 'war'`; the atlas currently checks `region.snow`, so switch that check to `theme`.

**Location banners** (top of a town/depot/supplier sheet)
- **File:** `src/art/banners/locations/<nodeId>.webp`, **1600 × 400 px (4:1)**.
- **Composition:** a wide street-level view of the place. Keep the lower left fairly quiet, because the stock silos overlay the banner there.
- **Fallback:** `.banner-blank`.

**Route banners** (top of a route sheet)
- **File:** `src/art/banners/routes/<from>-<to>.webp`, **1600 × 400 px**.
- **Composition:** the road between the two places, seen from the cab or the roadside. One image serves both the food and the materials lane on the same pair.
- **Fallback:** the generated `routeBanner()` drawing in `src/dispatch/route-art.js`.

**Letter billboards** (letterhead art on customer letters)
- **File:** `src/art/billboards/<id>.webp`, **768 × 341 px**. Make one for each customer that sends letters, plus one for each region's unlock letter (e.g. `region-north.webp`, `region-front.webp`).
- **Tagline:** add each billboard's tagline to `headlines` in `src/dispatch/mail.js`.
- **Front unlock letter:** should look like a government requisition notice or wartime poster.

**Plates** (small engraved vignettes)
- **File:** `src/art/plates/<nodeId>.webp`, about **290 × 290 px**. Optional, used by the print compositions.

**Atlas marks** (tiny map symbols)
- Drawn as SVG in `src/dispatch/marks.js` and keyed by node id, with a fallback by node `kind` (farm, mill, port, depot, market).
- New kinds (railhead, garrison, hospital) can get their own `shapes` entry.

**Icons**
- The region files use existing icon names from `src/icons.js`: `snowflake`, `train-front`, `shield-check`, `package`, `circle-alert`.
- Add new icons there if needed (e.g. a red cross for the hospital, a tank, ammunition).

**Fonts and paper:** shared. No per-region fonts.

**Art checklist for each region:**
- 1 atlas
- 1 location banner per node: North 6, Front 8
- 1 route banner per from-to pair: North 6, Front 7
- billboards for letter senders
- optional plates
- optional new marks and icons

### 6. Other resources (cargo)

**The code is done: the set of cargos is open-ended.**
- `CARGOS` in `src/sim.js` is a registry. A region adds a cargo by declaring it in its map file under `cargos` (fields are documented above `BASE_CARGOS` and in `src/maps/README.md`). Nothing else needs to list it.
- These follow the registry:
  - stock counts (`cargoCounts`, `CARGO_IDS`) and totals (`sumCargos`);
  - truck capacity (`truckCapacity`);
  - ice (`chilled`) and nightly spoilage (`perishable`);
  - away work (`away`);
  - made cargos (`madeFrom`/`per`, as beams draw on materials);
  - units (`unit`, e.g. beams count in "bm");
  - UI names, icons and colours: cargos beyond the base three get CSS colour variables generated from `color`.
- A market orders only the cargos its `orders` entry lists. A depot holds only the cargos in its `limit`.
- `test/cargos.test.js` runs a stub map with a made-up "medicine" cargo end to end.

**Still to decide:** which cargos each region gets. Recommendation:
- **North: heating fuel.** Demand jumps in Deep Freeze. Probably with a tanker truck type, which means adding an entry to `TRUCK_TYPES` with per-cargo figures.
- **Front: medical supplies.** Small, urgent and well paid; only the field hospital orders them. Refrigerated trucks carry more (`trucks: { refrigerated: … }`).
- **Front, possibly: ammunition.** Flatbed only (`trucks: { standard: 0, refrigerated: 0, flatbed: … }`). The garrison orders it.

**Remaining valley-specific code:** a few rules still name food or materials directly. They are valley story rules and need no change for new regions:
- Tideway (`src/rival.js`)
- growth targets (`src/growth.js`)
- wholesale relief food
- Westbank/Fairhaven order shapes
- the valley's seasonal swing in `seasonalChange`

One limit remains: a producer makes one cargo. A place that ships two cargos is two producer nodes.

### 6b. Expansions within a region — done (code); content open

Any region can list `expansions`: places and/or roads that join later, offered by letter when a condition holds (`src/maps/README.md` → Expansions, helpers in `src/maps/offers.js`). The engine is generic (`src/growth.js` `reviewExpansions`, `openSite` in sim): new customers, suppliers, depots, or road-only links; any number per region. The valley's quarry and Westbank run on it. **The North and the Front have `expansions: {}` — how many and what kind is deliberately left open.** Ideas: the Front's line moving forward (a new forward dump plus a garrison, offered after so many pallets sent forward); the North's pass road opening in spring (a day-based offer).

### 7. Balance (open)
- **Untouched-valley cash:** about $12k at day 30, then falling (−$9.8k by day 120). Reaching $20k needs reasonable play. Check that the North offer lands around days 40–70 for a decent player, and the Front around days 90–120.
- **Producer and order numbers** in north.js and front.js are first guesses. Tune them after the regional effects exist.

## Constraints
- Valley determinism: existing tests (`npm test`, 89 passing) must stay green. Draw nothing new from `state.seed`.
- `state.nodes` / `state.lanes` hold only opened regions. Always filter by them.
- Story systems stay gated by `MAP.story` (valley only).
- Run playwright screenshot scripts with the scratchpad as cwd. Never commit `shots/`.
