# Phone composition review

The four captures use the existing tended day‑30 save at 390 × 844 CSS pixels. Each link opens the complete viewport.

| Composition | 1× | 3× | Day‑30 height |
| --- | --- | --- | --- |
| Map with the Lakeside food lane open | [390 px](route-1x.png) | [1170 px](route-3x.png) | 844 px |
| Fairhaven agreement at stamp release | [390 px](contract-1x.png) | [1170 px](contract-3x.png) | 844 px |
| Fleet roster | [390 px](fleet-1x.png) | [1170 px](fleet-3x.png) | 844 px |
| Shared controls | [390 px](controls-1x.png) | [1170 px](controls-3x.png) | 844 px |

The map leaves the road closure and both affected towns visible above a 349 px route sheet. The header, transport and tab row together occupy 137 px. On Fleet, tapping a truck goes straight to its destination list, with per-run capacity beside each option. The same four compositions also measured 844 px in the untended day‑30 save.

The day‑30 fixture has no expiring offers. The contract capture uses Fairhaven’s standing agreement and the game’s normal signing action. Truck 7 transfers from the closed Lakeside food lane to Cedar → Fairhaven, and the $4,200 opening cost takes cash from $6,732 to $2,532. The capture holds the stamp just after contact. Before signing, the dispatcher can change the truck or open the separate wait/sign schedule.

Run the development server and visit `/docs/ui/compositions/`. Use `?view=controls` for the control sheet or `?sheet=route` for the opened lane. Interactions use a disposable copy of the save; reopening the review restores day 30. The live entry point and Logbook rework are reserved for the next review stage.

With the server running, set `UI_URL` to its origin and run `node docs/ui/compositions/check.mjs` to check widths, targets, rates, reduced motion, acceptance and reassignment. Run `node docs/ui/compositions/capture.mjs` to regenerate the PNGs.
