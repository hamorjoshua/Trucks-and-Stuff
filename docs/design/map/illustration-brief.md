# Map illustration brief

## What this is for

*Trucks & Stuff* is a mobile game about running a small regional trucking network. The main screen is a map of the region. The player taps towns and roads on that map to plan the day's freight.

We need a new illustration for that map, drawn from scratch. The game draws its own lines, town markers and labels on top of the picture. Your job is the picture underneath: a believable, beautiful landscape that a real county could have looked like. Once it is finished, we trace the game's roads and town positions from your picture, so put the roads where real roads would go.

The attached plan images show what to draw. Each has a white background with black lines, and each road is labelled in grey with its name:

- **Each black dot** is a place.
- **Each black line** is a road.

The plans fix **which places connect to which**, **where each place is**, and **the shape of each road**: its main bends. Follow those shapes. Every road bends. The roads into Crossroads Depot have moderate bends, and the outer roads (County Roads 2, 18, 40 and 11, and State Route 21) have strong ones. Every bend must be caused by the land (see rule 1).

## Eight versions of one picture

Three places are expansions. The player gains them during a game, in any order:

- **Fairhaven**, a market the player buys into
- **Westbank**, a market that opens as the network grows
- **Slate Quarry**, a quarry that opens as the network grows

Each expansion adds one place and one road. Any mix of the three can be present, so we need eight versions of the picture, one for every combination. Each has its own plan:

| Version | Plan | What it shows |
|---|---|---|
| Base | `route-map-base.png` | The region before any expansion. Where each expansion will go there is just ordinary landscape (fields, woods or hillside), with no town and no road. |
| Fairhaven | `route-map-fairhaven.png` | Base, plus Fairhaven and its road from Cedar Farms |
| Westbank | `route-map-westbank.png` | Base, plus Westbank and its road to Crossroads Depot |
| Slate Quarry | `route-map-quarry.png` | Base, plus the quarry and its road to Lakeside |
| Fairhaven + Westbank | `route-map-fairhaven-westbank.png` | Base, plus both |
| Fairhaven + Slate Quarry | `route-map-fairhaven-quarry.png` | Base, plus both |
| Westbank + Slate Quarry | `route-map-westbank-quarry.png` | Base, plus both |
| All three | `route-map-all.png` | Base, plus all three |

The game shows whichever version matches the player's game, and switches to the next one the moment an expansion arrives.

**An expansion is not an illustration dropped onto the map.** Don't paint a town or a road once and paste it onto copies of the base. Paint the whole map again for each version, as the same region with the change made, so the new place belongs to the land as if it had always been there:

- **The land around it changes as it really would.** The fields re-lay around a new town, farm lanes and driveways join it up, woods are cleared along the new road, a hillside is cut back for the quarry, and the new road meets the old network the way real roads do.
- **Everything else stays the same place.** Every version has the same composition, colours, light, hills, water and existing towns, so switching versions feels like the region grew, not like a different map.
- **An expansion is the same place in every version it appears in.** Fairhaven in "Fairhaven + Westbank" is recognisably the same town as Fairhaven in "Fairhaven" and in "All three".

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

1. **Every bend has a reason in the land.** Follow each road's shape from the plan, and paint the terrain that makes it bend. A road swings around a hill, keeps to a valley floor beside a river, steps down a steep slope in switchbacks, skirts a ravine, or follows a lake shore. A viewer should be able to see why each bend is there. Add the small detail a real 1920s–30s road has (a slight kink at a property line, an easing over a rise), but keep its main bends where the plan puts them, within about 3% of the canvas width. No road is a ruler line or one perfect arc, and no two roads mirror each other. Paint each road in the surface its class calls for (see *The roads and their character*). The game will trace its route line along your road.

   What shapes the roads into Crossroads:

   - **State Route 14, the Farm Road**, eases around the edges of big fields and swings to cross a creek at its small bridge.
   - **State Route 7, the Mill Road**, follows a creek valley down from the Steelworks' high ground and crosses it on the girder bridge.
   - **US 36, the Highway**, sweeps around the foot of a low hill and over a gentle rise into Northmarket.
   - **US 59, the Lake Highway**, follows a broad valley south and bends around a wooded knoll on its way down to the lake.
   - **US 24, the River Road**, dips down to the river to cross it on the truss bridge, then climbs the far bank to Westbank.
   - **State Route 3, the Port Road**, leaves Bayport along the marsh edge on its causeway, then climbs inland up a long slope.

   What shapes the outer roads:

   - **County Road 18, the Old Valley Road**, keeps to the floor of the river valley down the west side. Its big swings follow the river's meanders, with the river running beside the road, never on it, and crossing under it at the covered bridge.
   - **County Road 40, the Ridge Road**, runs along the eastern ridge. It winds in and out around the ridge's spurs and the heads of ravines (the timber trestle crosses one).
   - **State Route 21, the Grade**, drops from the Steelworks' high ground to Northmarket. Its S-bends are switchbacks down a steep slope, cut into the hillside with retaining walls.
   - **County Road 2, the Orchard Lane**, climbs over a rise and bends around an orchard hill crowned by the great oak.
   - **County Road 11, the Quarry Road**, climbs from the lake basin into rocky ground, hooking around a knoll of bare rock before the quarry.
2. **The county has ordinary minor roads too, but no extra main ones.** Draw the lanes a real county has: farm lanes, driveways up to farmsteads and a few dirt side roads. Keep them clearly thinner and paler than any route, so nobody mistakes one for a route. Don't add highways, extra connecting main roads or railways.
3. **Where two roads cross, draw an ordinary country intersection**, as real roads have: a plain crossroads, perhaps with a stop sign or a filling station on one corner. County Road 18 crosses US 24 and State Route 3 this way. Trucks on each road simply go straight through, so don't make the crossing look like a town.
4. **Water never covers a road.** Where a road meets water, draw a bridge.
5. **Each place sits near its dot and is sized like the real thing.** The dot is roughly where the game puts the place's marker; we will move the marker to wherever you put the place's centre, if it's within about 3% of the dot. A market town is a real town, with streets and houses spreading out along its roads, not a cluster of buildings on bare grass. Below and beside each place the game puts a small label card (about a quarter of the canvas wide), so don't put a place's only important detail there.
6. **The roads are part of the land, not drawn on top of it.** It's one continuous illustration: a road is painted in the same pen, hatching and washes as the fields beside it, not as a flat ribbon laid over the picture. In particular:
   - **The roads sit in the terrain.** They rise and fall with the ground, run along cuttings and embankments on slopes, and curve with the land's shape in perspective. Where a road goes over a rise it can briefly dip out of sight behind the crest.
   - **The light falls on them like everything else.** Tree and building shadows lie across the road surface, and slopes are lit or shaded the same way as the fields around them.
   - **Their edges are soft and lived in.** Verges, ditches, fences, hedgerows, mailboxes and field gates line the road. Paving has worn shoulders, and dirt roads have wheel ruts and grass down the middle. Width varies slightly, the way a real road's does.
   - **Things overlap the road edges naturally.** A tree can overhang a road or a building stand close to it, but don't hide any road for more than a short stretch, because the game's line sits on top.
   - **Junctions look built.** Roads meet the way real roads do, with widened corners, a filling station or a store, and lanes branching off. They don't meet at a point like spokes.
7. **One road between any two places.** No two roads join the same pair of places. Where fresh food and materials both travel between two places, they share the one road. The game shows both on it.

## Make it real

The picture should hold up as a believable place. Most of what makes a bird's-eye map look fake is breaking these:

- **One consistent scale.** A house is a few road-widths across. A tree is smaller than a house. A town is many houses. Nothing is a giant prop.
- **One light.** Light comes from one direction (upper left), with consistent cast shadows on buildings, trees and hills.
- **The land makes sense.** Water runs downhill, along valley floors, to the sea or the lake. Farms sit on flat land near roads and water. Woods sit on steep slopes, ridges and wet ground. Fields are fitted to the terrain, in irregular patchworks of different crops and fallow ground, with hedgerows and fences.
- **Everything is connected.** Every farmstead has a lane to a road. Buildings sit in yards with fences, outbuildings and paths. Nothing floats on its own in empty grass.
- **Crossroads Depot is a working junction town**, not a yard in a field. Give it a main street, freight warehouses with loading docks, a truck yard, houses and a water tower. The roads come into it from different sides through the town, as roads do. They don't all converge on one point.
- **Variety, not stamps.** Avoid repeated identical tree clumps, uniform airbrushed grass, and evenly sprinkled props. Real country has big empty fields next to dense woods, and clusters next to gaps.

## Places

Positions are given as a percentage of the canvas width (x, from the left) and height (y, from the top). The same figures are in `route-map.json`.

| Place | x % | y % | What it is |
|---|---|---|---|
| Fairhaven *(expansion)* | 45 | 9 | A small, tidy food-market town on a rise to the north. It has a grocer's warehouse and a few streets. It's modest: a newer customer of Cedar Farms. |
| Cedar Farms | 17 | 19 | The region's farm country. It has a patchwork of fields, orchards, barns, silos and a packing shed where fresh food is loaded onto trucks. |
| Steelworks | 79 | 15 | An industrial mill in the north-east hills. It has tall brick smokestacks with drifting smoke, long sheds, a rolling mill and slag heaps. It makes steel beams and building materials. |
| Westbank *(expansion)* | 10 | 38 | A small market town on the west side of the region, possibly on the west bank of a river. It's modest, because it joins the game later. |
| Crossroads Depot | 48 | 48 | The heart of the network: a freight depot where six roads meet. It has warehouses, loading docks, a fenced truck yard and a water tower. It is a small working town around the depot, and the roads reach it from all sides through its streets. |
| Northmarket | 79 | 50 | A market town in the east with a brick main street, a market square and a church spire. |
| Bayport | 10 | 69 | A small harbour on the west coast. It has docks, a crane, warehouses and a freighter or two. The sea occupies the lower-left edge of the canvas around and below it. Building materials arrive here by ship. |
| Lakeside | 50 | 89 | A town on the shore of a lake near the bottom centre. It has houses, a church and a small pier. Put the lake beside or below the town; four roads approach it from the north, west and east, and the lake must not cover them. |
| Slate Quarry *(expansion)* | 86 | 90 | A quarry cut into rocky hills in the south-east. It has terraced grey rock faces, cut blocks, a derrick crane and a shed. It's modest, because it joins the game later. |

## The roads and their character

Every road is its own place. It has its own name, its own kind of surface, and a few landmarks along it that belong to no other road. Make each road recognisable from its stretch of the map alone.

### Classes of road

The road's class decides its width and surface, the same on every road of that class:

- **US highways** are the widest. They are smooth grey paving with a thin pale centre line, edged with neat shoulders.
- **State routes** are medium. They are dark blacktop with no centre line.
- **County roads** are the narrowest. They are tan dirt or gravel, softer at the edges.

Even so, keep every road ribbon modest. The widest should be only a little wider than the black line on the plan.

### Landmarks

Landmarks sit **beside** the road, never on it, at the same scale as everything else. Use one or two for each road where they make sense in the landscape, and skip any that don't fit. They should belong to the place (a diner at a bend near a town, a mill on the river), not be set out evenly along the road. None of them carries readable text: signs and billboards are blank shapes. Where a landmark is a bridge, it carries the road over water.

| Road | Runs | Class | Character and landmarks |
|---|---|---|---|
| **State Route 14**, the Farm Road | Cedar Farms → Crossroads Depot | State | Straight and open between fenced fields and hayfields, with telephone poles along one side. It has a roadside produce stand, a windbreak row of poplars, and a small white wooden bridge over a creek. |
| **County Road 2**, the Orchard Lane *(Fairhaven expansion)* | Cedar Farms → Fairhaven | County | A narrow lane climbing a gentle rise through apple orchards. It has split-rail fences, a cluster of farm mailboxes, and a single great oak at the crest. |
| **County Road 18**, the Old Valley Road | Cedar Farms → Lakeside | County | The longest and quietest road, winding through woods and meadows down the west side. It has a red covered bridge over the river, an old water mill, and hay barns. It crosses the Westbank and Bayport roads at ordinary crossroads. |
| **State Route 7**, the Mill Road | Steelworks → Crossroads Depot | State | A busy, sooty road. It has cinder shoulders, a line of power pylons, rows of workers' houses near the mill end, and a steel girder bridge. |
| **State Route 21**, the Grade | Steelworks → Northmarket | State | A steep descent cut into the hillside. It has stone retaining walls, white wooden guard posts on the outer edge, and a small lookout pull-off with a view. |
| **County Road 40**, the Ridge Road | Steelworks → Lakeside | County | High along the eastern ridge, among pines above the valley. It has a fire lookout tower, a timber trestle across a ravine, and long views out to the east. |
| **US 36**, the Highway | Crossroads Depot → Northmarket | US | The region's showpiece. It is broad and well kept, with shade trees in a row, a roadside diner and filling station with a tall blank sign pole, and a pair of blank billboards. |
| **US 59**, the Lake Highway | Crossroads Depot → Lakeside | US | A gentle, scenic highway lined with trees. It has a picnic grove, a motor court of little cabins, and verges full of wildflowers. |
| **US 24**, the River Road *(Westbank expansion)* | Crossroads Depot → Westbank | US | It runs west to the river and crosses it on a tall steel truss bridge, with cottonwoods and a small old toll house at the bridge end. |
| **State Route 3**, the Port Road | Bayport → Crossroads Depot | State | It starts among dockside warehouses and fishing shacks and crosses a salt marsh on a low causeway. A lighthouse stands on the point near the port, and the road climbs inland past dunes and sea grass. |
| **County Road 11**, the Quarry Road *(Slate Quarry expansion)* | Slate Quarry → Lakeside | County | Rough, pale with stone dust, cut through rock. It has dry-stone walls, a small stone arch bridge, and stacks of cut slate blocks by the road. |

## Landscape filling the rest

Rolling hills, woods, farmland and a river or two are all welcome between the roads. Follow the rules above: bridges wherever water meets a road, and no extra main roads. A river comes down from the northern hills through the western valley and reaches the sea near Bayport, with County Road 18 following its valley floor. Rivers, coast and hills belong to the base picture; expansions never move them.

## Deliverable

**Only the map.** Make no other artwork: no route banners, town pictures, icons, trucks, sketches, style sheets or extra variations. If something here seems to call for other art, leave it out.

Eight images, one per version above, named to match their plans (for example `map-base.png` or `map-fairhaven-westbank.png`). All eight are the same size: 1500 × 1800 px or larger at 5:6, as PNG or WebP, with no text anywhere.
