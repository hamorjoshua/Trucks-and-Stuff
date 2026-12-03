# Dispatch office objects

The wall drawing brief is “orthographic, straight-on front elevation.” The desk drawing brief is “orthographic, directly overhead plan view, no perspective.” The horizontal timber joint separates the plaster from the desktop on both specimens. Light comes from the upper left. Parts rise above their support through a shadow cast down and to the right.

| Assembly | How it works | Drawing registration |
| --- | --- | --- |
| Punch clock and card | A card slides vertically between guides in the case. A punch inside the case advances the day imprint. The card can move while the fixed front lip covers its lower edge. | The card is narrower than the receiver. Its visible day stays above the brass lip. Only the clock face and the exposed card appear above the joint. |
| Speed control | A set screw fixes the Bakelite knob to a shaft through the plate. A spring detent indexes the shaft at each of three contacts. The pointer rotates with the shaft and the mechanism clicks into position. | The shaft is at the center of the circular bezel. The inked index strokes and 1×, 4× and 10× legends share the plate grain. The pointer traverses −65°, 0° and +65°. Tapping the active speed again pauses the motion specimen with the knob still at that detent. |
| Title sign | Two screws through the ends hold the painted metal sign against the wall. | Both heads and the border lie on the sign face, clear of the title. |
| Hanging rules binder | A loop fastened to both ends of the spine takes the binder's weight on a wall peg. A brass window holds its paper title. | The loop meets the peg above the spine. The Rules imprint sits inside the window. |
| Pegboard and tags | A short retaining peg seats in a drilled hole. Its tip passes through the reinforced eye in a projecting tag lug. Each tag pivots about that eye. | The loose board lies on the desk with its drilled face upward. The grid hole, peg end and grommet share a center in plan. |
| Keys and split rings | A split ring threads through the tag eye and the hole in the key bow. The key extends from the opposite end of the ring into the lane beside the tag. | The two ends of the drawn loop meet the bore and bow. The key and loop clear the stitched panel, service reading and print. |
| IN tray | A continuous rim surrounds a recessed floor. The form rests on the floor and slips under the fixed front lip. Two screws attach the IN plate to that lip. | The floor and rim have parallel rails. The lip paints over the lower form margin. The brass plate clears the next clipboard's spring. |
| Clipboard | Rivets fasten the hinge to the board. A spring loads the wide jaw against the receipt, clamping its top margin to the board. | The board is behind the pink copy. The registered spring and jaw are in front of it and clear the heading. |
| Open binder | A ring mechanism mounts along the hinge between the covers. Each closed wire crosses the gutter and returns through matching holes in the leaves. | The two leaves lie flat. Three arcs cross between paired punched holes with clear space on both sides for type. |
| Rubber stamp | The round handle is fixed into the wooden block. Pressing the handle brings the rubber die on the underside into contact with the form. | The circular grip and the labeled top of its block are visible. The impression remains on the sheet when the stamp lifts away. |
| Odometer | A geared shaft carries numbered drums behind a fixed window. Each complete turn advances the next drum. The bezel and unit stay fixed. | Digits roll within the window. A space separates the reading from the fixed km mark, as in “02432 km”. |
| Service stickers | Each die-cut paper decal adheres to the tag. Ink and wear sit on its fibres. The backing stays fixed when the reading changes. | SOUND has a green single rule, WEAR WARNING an ochre hatched rule, and BREAKDOWN RISK a red double rule. Each cut edge has its own worn profile. |
| Tally | An adding machine advances a continuous roll beneath its print head. The operator tears off the printed strip and lays it on the desk. | Figures and separators sit within the same torn paper silhouette. |
| Survey map | Four mitred rails surround the printed survey. Dispatch marks sit on a clear overlay registered to the grid. | The frame has four flat rails. Symbols, route lines and grid share the desk plane. |

## Checking the drawings

Run these commands from the repository root after installing the dependencies and serving the specimen. The art tools use Pillow, NumPy and SciPy.

- `python docs/art/check-projection.py` checks all 44 distinct raster plates used by the two specimens. It fits opposing perimeter lines on straight-sided parts and separately measures the tray's inner seam. It compares interior boundaries with the reviewed face drawings in `docs/art/orthographic-faces.png`, so the check also covers curved parts. The latter is a regression check against a visually inspected drawing. Changes to the drawing brief require fresh visual inspection before replacing that reference.
- `python docs/art/check-plates.py` checks all 42 WebP cutouts on light and dark grounds.
- `OFFICE_URL=http://localhost:3195 node docs/ui/office/capture-art.mjs` checks both pages at 360, 390 and 430 CSS px. It checks face inventory, in-plane transforms, peg and ring contacts, pointer registration, hardware exclusions, paper margins, overflow and phone tap targets. It writes the review crops and the recording.
- `MOTION_URL=http://localhost:3195/docs/ui/office/motion.html node docs/ui/office/motion-check.mjs` exercises the day punch, drum carry and motion preferences.
- `OFFICE_URL=http://localhost:3195 node docs/ui/office/contrast-check.mjs` samples text ink against its rendered substrate at the 390 px layout. It compares registered screenshots with and without glyphs, taking the fifth percentile of the underlying contrast across each visible run. The thresholds are 4.5 for body type and 3 for large type.
