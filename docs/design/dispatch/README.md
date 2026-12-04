# Regional dispatch

A phone composition study from `main` at `adda59d`. Open `review.html` through the Vite development server to see the four screens and their control sheet. Each image opens its 3× capture. **Try view** opens the working composition. Reloading it reconstructs the day-30 tended posting in memory.

| Day-30 view | Document height at 390 px | Captures |
| --- | ---: | --- |
| Atlas with Cedar–Lakeside lane open | 844 px | [1×](captures/map@1x.png) · [3×](captures/map@3x.png) |
| Accepted Fairhaven agreement | 844 px | [1×](captures/contract@1x.png) · [3×](captures/contract@3x.png) |
| Fleet roster with all nine vehicles | 844 px | [1×](captures/fleet@1x.png) · [3×](captures/fleet@3x.png) |
| Cash office with the day ledger | 844 px | [1×](captures/ledger@1x.png) · [3×](captures/ledger@3x.png) |
| Shared control sheet | 844 px | [1×](captures/controls@1x.png) · [3×](captures/controls@3x.png) |

The atlas and roster start with $6,732. Lakeside is 15 food pallets short tomorrow. Its depot food lane is closed, and the idle flatbed can carry three pallets on the 113 km Cedar bypass. The letter opens independently at the same posting. Signing spends $4,200, assigns the nominated truck and leaves $2,532. The filed impression is photographed after that action.

## Decisions and gestures

| Starting point | Decision | Gesture |
| --- | --- | --- |
| Atlas | Which lane to inspect | Tap its road once. Tapping the shortage alert also opens the relevant lane. |
| Open lane | Send the named idle truck here | Tap **Assign** once. The row gives its forecast contribution before commitment. |
| Fleet | Which vehicle, then which lane | Tap the unit, then its destination. The second tap posts it. Each option lists body-specific capacity. |
| Fairhaven letter | Sign the stated agreement | Tap **Accept** once. The impression and impact sound accompany the posting. The idle vehicle is nominated on the form. Choosing a different vehicle is a separate assignment decision. |
| Workshop | Which vehicle to overhaul for $900 | Tap its priced row once. From Fleet, opening Workshop adds one navigation tap. |
| Purchases | Which truck body to buy at the quoted price | Tap its priced row once. From Fleet, opening Purchases adds one navigation tap. |
| Any primary view | Which speed to run | Tap pause, 1×, 4× or 10× once. Step advances one day directly. |

## Print and controls

The live game and this study share a regional atlas and 20 cut-paper illustrations in `src/art/`. Nine town landmarks, three truck bodies, cargo, and office equipment appear at different scales on the map, roster, and forms. The Fairhaven letter carries a mill postage stamp. The ledger looks across the dispatch desk into the yard. Barlow Condensed sets labels, Courier Prime sets figures and correspondence, and Caveat signs the buyer’s name. Font licenses accompany the files in `src/art/print/` and `assets/`. Small pictograms come from the game’s existing Lucide library.

Navy identifies controls and open files. Shortage notices and closures use rust ink with text or distinct road patterns. A letter takes its own ink impression. Wear states pair colour with a shape and a word. Quantities have their own printed fields. A town’s materials stock and a road’s beam capacity can be read separately.

## Reproduction

From the repository root, run `npm ci` and `npm run dev -- --port 3000`. The specimen lives at `/docs/design/dispatch/`. Its posting uses the same quarry opening, overhaul threshold and breakdown roll as `docs/ui/check.mjs`. The live game and its saves use their existing entry point.

Run `python docs/design/dispatch/capture.py` with Python Playwright and Chromium installed. Set `CHROMIUM` to override the browser executable, or pass `--url` to check a separately built specimen. The script exercises assignment, signing, an overhaul, a purchase, speed, motion and reduced motion. It checks every integer width from 360 through 430 px, including control bounds, overflow and the complete roster, then writes both image densities. The lowest tested text contrast across the sheets was 4.91:1.
