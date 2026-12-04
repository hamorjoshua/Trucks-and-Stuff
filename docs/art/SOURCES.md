# Dispatch office specimen

The office uses eight original ImageGen masters in `masters/`. All have top-left light. The freight and hardware studies supply the clock, trucks, board and binder. The stock and fixtures sheets supply blank stationery and desk hardware. Day numbers, truck IDs, route names, money, mileage, button labels and quantities are HTML text.

| Source | Materials and treatment |
| --- | --- |
| `masters/freight.webp` | The painted trucks have individual undercarriage mattes. The clock case and card are separate cutouts. A clipped slot in the case holds the moving card. |
| `masters/hardware.webp` | Legacy hardboard and binder study. The current panel uses periodic fibre and a registered 24 px drilling pitch. |
| `masters/stock.webp` | Stitched tag stock, brass grommet, wire hook, carbon form, odometer, service sticker, tally strip, label tape, switch box and Rules spine. Current forms use dyed grain sampled from the sheet. A single size-aware alpha mask cuts both feed margins at 16 px pitch. |
| `masters/fixtures.webp` | Clipboard, lever and rubber stamp. |
| `masters/dispatch-supplies.webp` | Nickel and brass ignition keys, green enamel IN tray and white bond master. The letterheads use cream and sea-green dyes. The ledger carries printed blue rulings and a red margin. |
| `masters/key-fobs.webp` | Three independently painted fobs, each shown at its native ratio. |
| `masters/service-decals.webp` | Green, amber and pink decals with individual corner wear. The excess blank stock between the ends is cut away at native scale. |
| `masters/office-shells.webp` | Empty tray, clipboard, bare cloth binder and solid speed housing. Registered foreground mattes put the spring, rings and lip over live paper. |
| `public/office/painted-wall.webp`, `public/office/linoleum.webp` | Original ImageGen material studies. The wall is ivory orange-peel drywall with faint scuffs. The desk uses a separate diffuse scan-style study of fine, low-contrast olive battleship linoleum with light handling wear. The material images render at native CSS dimensions. |
| `public/office/marks.svg` | Original single-ink silhouettes on a 24-unit grid. Each impression takes its color from the surrounding type and uses a lightly grained interior over a solid silhouette. |
| `materials.py` | Seeded desk grain, paper fibre, stamp ink and the mitred survey frame. |
| `sound.py` | Five seeded mono 24 kHz effects for the clock punch, rubber stamp, drum click, paper slide and adding-machine ratchet. The sound switch unlocks playback on the motion specimen. |

Run `python docs/art/plates.py` to extract the painted objects. Python needs Pillow, NumPy and SciPy. Then run `python docs/art/orthographic.py` to draw the wall fixtures and desk hardware in their final projection. Run `python docs/art/hanging.py` for the vertical service tags and recessed peg holes. Run `python docs/art/desk-hardware.py` for the receipt spindle and centered-eyelet ticket stock. Run `python docs/art/check-plates.py` to composite every cutout on dark and light grounds. The audit checks the canvas border, a uniform rectangular backing, and connected runs of light or dark edge pixels relative to nearby interior paint. It exits with an error on a flagged plate and writes `docs/ui/office/round9-cutouts.png`.

Serve the repository root and run `OFFICE_URL=http://localhost:3194 node docs/ui/office/capture-art.mjs` for the 390 px review at 3×. The recording mixes the original five PCM effects at the observed playback times.

The capture checks registered hardware exclusions and records each wall–desk transition, each key loop and native-resolution surface samples. See the [scale sheet](../ui/office/scale.md) for the physical references and phone dimensions.
