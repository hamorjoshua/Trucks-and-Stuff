# Dispatch office specimen

The new plates, textures and sounds are original to this specimen. All generated files are under `public/office/`. Run the three scripts from any directory. The drawings and sound generator use Python 3's standard library. The material generator also requires Pillow with WebP support.

| Assets | Source | Construction and use |
| --- | --- | --- |
| desk.webp | materials.py | Seamless walnut grain built from periodic growth lines and seeded grain noise. |
| fibre.png | materials.py | Transparent tile of short, overlapping light and dark paper fibres. The same stock takes different background inks. |
| ink.png | materials.py | Seeded pinholes and broken ink lines. An alpha mask affects both the stamp lettering and its frame. |
| tag-standard.svg, tag-flatbed.svg, tag-refrigerated.svg | illustrate.py | Die-cut hanging tags with inset stitching, registration strokes and distinct stock colors. Each plate is the background of the swinging tag. |
| truck-standard.svg, truck-flatbed.svg, truck-refrigerated.svg | illustrate.py | Original side elevations with a corrugated box, loaded open bed and insulated box with cooling unit. |
| cargo-food.svg, cargo-materials.svg, cargo-beams.svg | illustrate.py | Produce crate, timber stack and rolled steel section. |
| mark-supplier.svg, mark-depot.svg, mark-market.svg, mark-site.svg | illustrate.py | Printed silhouettes for pinned map labels. |
| seal-quarry.svg, seal-westbank.svg, seal-fairhaven.svg, seal-tideway.svg | illustrate.py | Quarry ridgeline, bridge, grain ear and coastal vessel for company stationery. |
| clip.svg, hook.svg, spike.svg, pin.svg | illustrate.py | Spring clipboard clip, wire key hook and brass eyelet, brass desk spike and map pushpin. |
| clock.svg, frame.svg | illustrate.py | Screwed steel time-clock housing and recessed odometer bezel. Live figures sit inside the frames. |
| Perforations, torn tape edge, map tape, pegboard, folder tabs, service stickers and clipboard stock | src/office.css | CSS-cut shapes, hole shadows, fibre overlays and folded paper corners, applied to the moving objects themselves. |
| punch.wav | sound.py | Heavy clock impact, a delayed latch, then a short return contact. |
| stamp.wav | sound.py | A broad, low rubber impact with a short higher contact. |
| click.wav | sound.py | A bright, asymmetric double contact for the odometer drum. |
| slide.wav | sound.py | Three overlapping, slowly attacked friction bursts for sliding paper. |
| ratchet.wav | sound.py | Five progressively lighter teeth of an adding machine. |

The sounds use seeded noise passed through high- and low-pass filters, with a short low-frequency transient underneath. Each is mono 24 kHz PCM. The manual switch unlocks playback after a user gesture. Page load is silent. The sound cues follow the same change events as the physical responses.

The full-color aerial base (`public/network.webp`) and self-hosted display, stencil, typewriter and body fonts are inherited from the approved specimen. Their original files are unchanged.
