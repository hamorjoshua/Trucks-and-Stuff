# Regional dispatch

The live game opens at `/` and restores its existing device save. Its four primary views and this review posting share the implementation in `src/dispatch/`. Open `review.html` through the Vite development server to see the four screens, dispatch board, Planning Table and control sheet. Each image opens its 3× capture. **Try view** opens the working composition. Reloading it reconstructs the day-30 tended posting in memory.

| Day-30 view | Document height at 390 px | Captures |
| --- | ---: | --- |
| Atlas with the Cedar–Lakeside bypass open | 844 px | [1×](captures/map@1x.png) · [3×](captures/map@3x.png) |
| Dispatch board with the Lakeside shortage | 844 px | [1×](captures/board@1x.png) · [3×](captures/board@3x.png) |
| Planning Table with a staged Cedar–Lakeside assignment | 844 px | [1×](captures/planning@1x.png) · [3×](captures/planning@3x.png) |
| Accepted Fairhaven agreement | 844 px | [1×](captures/contract@1x.png) · [3×](captures/contract@3x.png) |
| Fleet roster with load and wear tracks | 844 px | [1×](captures/fleet@1x.png) · [3×](captures/fleet@3x.png) |
| Cash office with the day ledger | 844 px | [1×](captures/ledger@1x.png) · [3×](captures/ledger@3x.png) |
| Shared control sheet | 844 px | [1×](captures/controls@1x.png) · [3×](captures/controls@3x.png) |

The atlas and roster start with $6,732. Lakeside is 15 food pallets short tomorrow. Its depot food lane is closed, and the idle flatbed can carry three pallets on the 113 km Cedar bypass. The letter opens independently at the same posting. Signing spends $4,200, assigns the nominated truck and leaves $2,532. The filed impression is photographed after that action.

## Decisions and gestures

| Starting point | Decision | Gesture |
| --- | --- | --- |
| Atlas | Which lane to inspect | The atlas tests truck assignments and opens the route that most reduces the network’s combined shortage tomorrow and the day after for the selected alert. A feeder recommendation identifies the day after tomorrow. Tap a road to inspect it, or tap the alert repeatedly to cycle through forecast shortages. The selected lane and both stops share an ink colour. |
| Open lane | Choose a truck for tomorrow | Tap **Assign** once. The row offers the idle truck that reduces total shortages most. **Options** compares idle trucks and transfers that reduce total shortages, with separate Assign and Move actions. A transfer names the source route and shows the freight it loses on each day. Tap the load bar for exact truck loads and capacity by body in the forecast weather. When no move improves the network, the docket explains the limit and **Options → Full roster** opens manual assignment. |
| Fleet | Which vehicle, then which lane | Tap the unit, then its destination. The second tap posts it. Each option lists body-specific capacity. |
| Fairhaven letter | Sign the stated agreement | Tap **Sign** and confirm the quoted cost. The impression and impact sound accompany the posting. The idle vehicle is nominated on the form. Choosing a different vehicle is a separate assignment decision. |
| Workshop | Which vehicle to overhaul for $900 | Choose the truck, then confirm the overhaul cost. |
| Purchases | Which truck body to buy at the quoted price | Choose a body, then confirm the purchase to open the new truck’s assignment screen. |
| Any primary view | Which speed to run | Tap pause, 1×, 4× or 10× once. Step advances one day directly. |

## Print and controls

[Compare the two fleet-office poster treatments on a 390 px phone](fleet-posters/comparison.png). The playable roster uses A, with the print under the title and live counts. Study B sets the title on a [taller cut of the print](fleet-posters/title-study.webp). The [earlier pattern studies](fleet-patterns/comparison.png) show the previous truck illustration at the same phone size.

The atlas, town profiles and vehicle detail use painted plates. Each roster row pairs its unit number with the original painting of its truck body. The Fleet poster reduces the three trucks to blocks of ink. A wing, an open stake bed and a roof cooler distinguish their silhouettes against a close turquoise checker. Fairhaven Foods, Northmarket, Lakeside, Slate Quarry, Westbank and Crossroads Wholesale each print their own roadside advertisement across the head of their letters. Map stops and navigation have their own flat marks. Barlow Condensed sets labels, Courier Prime sets figures and correspondence, and Caveat signs the buyer’s name. The local fonts and their licenses are in `src/art/print/`.

Navy identifies controls and open files. Shortage notices and closures use rust ink with text or distinct road patterns. A letter takes its own ink impression. Wear states pair colour with a shape and a word. Stepped corner rules mark the active tab and primary actions. The operating account gives closing cash its own total line. The lane order at loading (or available depot space) equals Due out plus Short. The [load bar](captures/lane-load.png) draws the order rule and truck segments on the same scale. Solid ink shows freight that ships, hatching identifies unused truck space, and a rust rule marks the part of the order still short. Tap the bar for the manifest, capacity by body, loading conditions and recommended move.

## Reproduction

From the repository root, run `npm ci` and `npm run dev -- --port 3000`. The specimen lives at `/docs/design/dispatch/`. The review posting uses a deterministic day-30 fixture and stays in memory.

Run `python docs/design/dispatch/capture.py` with Python Playwright and Chromium installed. Set `CHROMIUM` to override the browser executable, or pass `--url` to select another development server root. The game captures use the live entry point with an isolated day-30 save. Only the control sheet uses the specimen URL. With Playwright Core available, run `node docs/ui/check.mjs` against the live game for new-game, contract, growth, service and save checks. The capture script exercises assignment, signing, an overhaul, a purchase, speed, motion and reduced motion. It checks every integer width from 360 through 430 px, including Atlas control bounds, header height and horizontal overflow, then writes both image densities. The lowest tested text contrast across the sheets was 4.91:1.
