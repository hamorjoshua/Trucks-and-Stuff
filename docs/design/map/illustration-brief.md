# Map illustration brief

## What this is for

*Trucks & Stuff* is a mobile game about running a small regional trucking network. The main screen is a map of the region. The player taps towns and roads on that map to plan the day's freight.

We need a new illustration for that map, drawn from scratch. The game draws its own lines, town markers and labels on top of the picture. Your job is the picture underneath: a beautiful, readable landscape whose roads and towns sit exactly where the game expects them.

The attached plan images show what to draw. Each has a white background with black lines:

- **Each black dot** is a place.
- **Each black line** is a road.

Treat the plans as fixed. The landscape works around the roads, never the other way.

## Four versions of one picture

Three places are expansions. The player gains them during a game, in any order:

- **Fairhaven**, a market the player buys into
- **Westbank**, a market that opens as the network grows
- **Slate Quarry**, a quarry that opens as the network grows

Each expansion adds one place and one road. So we need four pictures, painted as one scene:

| Picture | Plan | What it shows |
|---|---|---|
| Base | `route-map-base.png` | The region before any expansion. Where each expansion will go there is just ordinary landscape (fields, woods or hillside), with no town and no road. |
| Fairhaven | `route-map-fairhaven.png` | The base picture, plus Fairhaven and its road from Cedar Farms. |
| Westbank | `route-map-westbank.png` | The base picture, plus Westbank and its road to Crossroads Depot. |
| Slate Quarry | `route-map-quarry.png` | The base picture, plus the quarry and its road to Lakeside. |

The game combines these: it lays each expansion's patch over the base picture whenever that expansion is present, which covers every combination. For that to work:

- **Everything outside the patch must match the base picture pixel for pixel.** That means the same composition, colours, lighting and texture. The easiest way is to paint the base first, then add each expansion onto a copy of it.
- **The patch is the red dashed box** on that expansion's plan. Inside it, add only the new place, its road, and whatever the land around them naturally needs (a cleared field, a bridge, a hill cut back for the quarry). Keep the rest of the patch unchanged.
- **Patches can include part of a place that is already there.** For example, the Fairhaven patch takes in Cedar Farms and the Westbank patch takes in Crossroads Depot. Those places must look exactly as they do in the base picture, with only the new road joining them.
- **Changes should fade out before the box edge.** Nothing new should touch the dashed line, so the seam is invisible.

`route-map-full.png` shows all three expansions together, for reference.

| Patch | Left x % | Top y % | Right x % | Bottom y % |
|---|---|---|---|---|
| Fairhaven | 14 | 2 | 64 | 22 |
| Westbank | 0 | 28 | 52 | 52 |
| Slate Quarry | 47 | 81 | 100 | 100 |

## Canvas

- **Portrait, 5:6, 1500 × 1800 px** (or larger at exactly the same ratio).
- **Fill the canvas edge to edge.** On a phone the map fills an area that is taller than it is wide, close to 5:6. Make the picture at that shape so it isn't stretched.
- **No border, frame, cartouche, compass rose, title, legend, or any text or numbers.** The game adds its own labels.
- **Keep a margin.** Keep anything important about 4% in from every edge, because the frame may trim slightly.

## Style

A hand-drawn bird's-eye view of a regional landscape, like an old survey print or atlas plate:

- **Linework:** fine pen-and-ink with careful hatching and stippling.
- **Colour:** soft, slightly faded watercolour washes, like a print that has aged a little.
- **Palette:** ochre and straw fields, olive and sage hills, deep green woods, slate-blue water, terracotta and brick roofs, and pale sandy roads.
- **View:** a gently oblique aerial view (high three-quarter), with hills that have some relief. It is not a flat top-down map and not a steep perspective.
- **Setting:** the feel is rural America in the late 1930s to 1940s. The game's trucks are period box trucks and flatbeds, and its roads carry US and State route names. Think farm country, a steel town, a small port and market towns. Avoid anything that reads as European, fantasy or modern.
- **Mood:** warm, calm and legible. It should be lovely to look at but quiet enough that coloured route lines and small label cards read clearly on top of it.

## Rules the picture must follow

1. **Roads go exactly where the lines are.** Paint each line as a pale road ribbon: dirt or simple paving, modest width, about the thickness of the black line. Follow the curves faithfully. The game lays its route line directly on top of this road.
2. **No other main roads.** Don't add highways, extra connecting roads or railways that could be mistaken for a route. Tiny farm tracks or footpaths are fine only if they are very faint and short.
3. **Where two roads cross, draw a plain crossing.** Don't add a town or anything that suggests the roads connect. Several lines cross on purpose (for example, the long Cedar Farms–Lakeside road crosses the Westbank and Bayport roads).
4. **Water never covers a road.** Where a road meets water, draw a bridge.
5. **Each place sits on its dot.** The dot is where the game puts the place's marker. Centre the settlement on the dot and keep it compact, roughly a circle about 12% of the canvas width across. Below and beside each dot the game places a small label card (about a quarter of the canvas wide), so avoid putting the only important detail of a place there.
6. **Keep road corridors clean.** Don't put dark masses (dense forest, cliffs or shadows) right along the roads, so the overlaid lines stay readable. Woods and hills belong in the spaces between roads.
7. **Some roads share both ends but are separate.** There are two separate roads between Crossroads and Northmarket (one curving north, one curving south). There are also two between Crossroads and Lakeside (one curving west, one curving east). Draw each pair as two distinct roads, as in the plan. Don't merge them.

## Places

Positions are given as a percentage of the canvas width (x, from the left) and height (y, from the top). The same figures are in `route-map.json`.

| Place | x % | y % | What it is |
|---|---|---|---|
| Fairhaven *(expansion)* | 45 | 9 | A small, tidy food-market town on a rise to the north. It has a grocer's warehouse and a few streets. It's modest: a newer customer of Cedar Farms. |
| Cedar Farms | 17 | 19 | The region's farm country. It has a patchwork of fields, orchards, barns, silos and a packing shed where fresh food is loaded onto trucks. |
| Steelworks | 79 | 15 | An industrial mill in the north-east hills. It has tall brick smokestacks with drifting smoke, long sheds, a rolling mill and slag heaps. It makes steel beams and building materials. |
| Westbank *(expansion)* | 10 | 38 | A small market town on the west side of the region, possibly on the west bank of a river. It's modest, because it joins the game later. |
| Crossroads Depot | 48 | 48 | The heart of the network: a freight depot where eight roads meet. It has warehouses, loading docks, a fenced truck yard and a water tower. The open yard should sit right on the dot so all the roads visibly meet there. |
| Northmarket | 82 | 51 | A market town in the east with a brick main street, a market square and a church spire. |
| Bayport | 10 | 69 | A small harbour on the west coast. It has docks, a crane, warehouses and a freighter or two. The sea occupies the lower-left edge of the canvas around and below it. Building materials arrive here by ship. |
| Lakeside | 50 | 89 | A town on the shore of a lake near the bottom centre. It has houses, a church and a small pier. Put the lake beside or below the town; four roads approach it from the north, west and east, and the lake must not cover them. |
| Slate Quarry *(expansion)* | 86 | 90 | A quarry cut into rocky hills in the south-east. It has terraced grey rock faces, cut blocks, a derrick crane and a shed. It's modest, because it joins the game later. |

## The roads

For reference only; the plan is the authority. Each entry runs from one end to the other.

- Cedar Farms → Fairhaven *(Fairhaven expansion only)*
- Cedar Farms → Crossroads Depot
- Cedar Farms → Lakeside (the long road down the west side, crossing the Westbank and Bayport roads)
- Steelworks → Crossroads Depot
- Steelworks → Northmarket
- Steelworks → Lakeside (the long road sweeping down the east edge)
- Crossroads Depot → Northmarket, northern road
- Crossroads Depot → Northmarket, southern road
- Crossroads Depot → Lakeside, western road
- Crossroads Depot → Lakeside, eastern road
- Crossroads Depot → Westbank *(Westbank expansion only)*
- Bayport → Crossroads Depot
- Slate Quarry → Lakeside *(Slate Quarry expansion only)*

## Landscape filling the rest

Rolling hills, woods, farmland and a river or two are all welcome between the roads. Follow the rules above: bridges wherever water meets a road, no extra main roads, and quiet ground along the road corridors. A river that comes down from the northern hills and reaches the sea near Bayport would tie the west side together nicely, as long as it doesn't run along a road. Rivers, coast and hills belong to the base picture; expansions never move them.

## Deliverable

Four images: base, Fairhaven, Westbank and Slate Quarry. Each is 1500 × 1800 px or larger at 5:6 (all four the same size), as PNG or WebP, with no text anywhere. Outside its patch, each expansion picture must match the base exactly.
