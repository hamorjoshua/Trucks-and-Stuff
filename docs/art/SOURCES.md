# Dispatch office specimen

The new plates, textures and sounds are original to this specimen. All generated files are under `public/office/`. Run the generators from any directory using Python 3. The raster generators require Pillow with WebP support. The two ImageGen masters in `docs/art/masters/` are committed sources. They were commissioned for this specimen using top-left light, worn gouache and lithographic detail. `plates.py` crops the individual objects and removes the exterior studio background while retaining light paint and ink inside their silhouettes.

| Assets | Source | Construction and use |
| --- | --- | --- |
| desk.webp | materials.py | Seamless walnut grain built from periodic growth lines and seeded grain noise. |
| fibre.png | materials.py | Transparent tile of short, overlapping light and dark paper fibres. The same stock takes different background inks. |
| ink.png | materials.py | Seeded pinholes and broken ink lines. An alpha mask affects both the stamp lettering and its frame. |
| tag-standard.svg, tag-flatbed.svg, tag-refrigerated.svg | illustrate.py | Die-cut hanging tags with inset stitching, registration strokes and distinct stock colors. Each plate is the background of the swinging tag. |
| truck-standard.webp, truck-flatbed.webp, truck-refrigerated.webp | masters/freight.webp + plates.py | Three-quarter painted studies with a corrugated box, loaded open bed and insulated box with cooling unit. |
| cargo-food.webp, cargo-materials.webp, cargo-beams.webp | masters/freight.webp + plates.py | Produce crate, timber stack and rolled steel section. |
| mark-supplier.webp, mark-depot.webp, mark-market.webp, mark-site.webp | masters/freight.webp + plates.py | Architectural vignettes for pinned map labels. |
| seal-quarry.webp, seal-westbank.webp, seal-fairhaven.webp, seal-tideway.webp | masters/freight.webp + plates.py | Engraved oval company marks with quarry ridgeline, bridge, grain ear and coastal vessel for company stationery. |
| clip.svg, hook.svg, spike.svg, pin.svg | illustrate.py | Spring clipboard clip, wire key hook and brass eyelet, brass desk spike and map pushpin. |
| frame.svg | illustrate.py | Recessed odometer bezel with live drums. |
| clock.webp | masters/freight.webp + plates.py | Hammered-metal punch clock with an analog face and brass slot. The live day is overprinted on the time card. |
| hardboard.webp, binder.webp | masters/hardware.webp + plates.py | Drilled wood-fibre board and an open cloth binder with a metal ring mechanism, punched sheets and tab dividers. |
| survey-frame.png | materials.py | Nine-slice moulding with mitred corners, directional grain and highlighted bevels. |
| Mounted survey print | docs/ui/office/survey.js and src/office.css | Paper margin and grid, acetate, printed scale and compass, corner key and an illustrative sheet date. |
| Perforations, torn tape edge, map tape, folder tabs, service stickers and clipboard stock | src/office.css | CSS-cut shapes, hole shadows, fibre overlays and folded paper corners, applied to the moving objects themselves. |
| punch.wav | sound.py | Heavy clock impact, a delayed latch, then a short return contact. |
| stamp.wav | sound.py | A broad, low rubber impact with a short higher contact. |
| click.wav | sound.py | A bright, asymmetric double contact for the odometer drum. |
| slide.wav | sound.py | Three overlapping, slowly attacked friction bursts for sliding paper. |
| ratchet.wav | sound.py | Five progressively lighter teeth of an adding machine. |

The sounds use seeded noise passed through high- and low-pass filters, with a short low-frequency transient underneath. Each is mono 24 kHz PCM. The manual switch unlocks playback after a user gesture. Page load is silent. The sound cues follow the same change events as the physical responses.

The full-color aerial base (`public/network.webp`) and self-hosted display, stencil, typewriter and body fonts are inherited from the approved specimen. Their original files are unchanged.
