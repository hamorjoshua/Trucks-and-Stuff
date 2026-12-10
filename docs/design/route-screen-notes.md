# Town sheets and the route screen: what moved, what was lost

A running record for the town-sheet redesign (December 2026), so nothing disappears by accident.
The town sheet is now: Current stock, a dispatch forecast, a receiving forecast, each cargo in
its own box, a row per route, a Fulfillment bar on inbound boxes, and Expected On-hand sums.

## Lost from the town sheet so far

Information the old town sheet showed that no longer appears on it.

| What | Where it was | Notes |
| --- | --- | --- |
| Depot warehouse capacity (food 67, materials 88) | Crossroads, "food 39/67" | Restored: a warehouse bar under each Current stock row. |
| Depot bin meter | Crossroads: kept after dispatch, inbound hatched, empty space | Replaced by the Fulfillment bar and the Expected On-hand sum. How full the depot is, as a share of its size, is no longer drawn. |
| Tideway's share of a market | Market meter's second segment | The Tideway text line (allotment, streak pips, Trial) remains; the picture of their share is gone. |
| Why a market is short, at market level | "−2 · truck space" under the market meter | Only on the route row now. The Fulfillment bar says "2 short" without a reason. |
| "Order covered" | Market note | A full Fulfillment bar now says it. |
| Pallets left at a supplier after dispatch | "18 stay at Cedar" | Route rows show what each route leaves; the total left in storage is not stated. |
| When depot arrivals can be used | "Unloads after loading · ready for day 3" | The receiving sum implies it (Storage + Received = Expected On-hand); the day is not stated. |
| Cargo names on routes | Bottom route list, "Fresh food" | Route rows sit inside the cargo box instead. |
| Crossroads "· N due" per route | Bottom route list | Route rows show it as "N taken by …". |
| Beams line | "⚑ delivered/ordered beams" | A Beams box appears only when beams are ordered. |
| Per-truck bar for a whole cargo | Overall dispatch and market bars | Removed as redundant; trucks show only per route. |

## Warehouse capacity (now shown under Current stock)

- **Crossroads** has a warehouse capacity of 67 food and 88 materials.
  It receives at most its capacity less what it holds before its own trucks leave, so pallets about
  to ship out still take up room (31 food on hand: it can receive 36, even though 23 leave the
  same day). That amount is the "Ordered" figure on its receiving boxes. The depot never ends a
  day above capacity.
- **Suppliers** also have warehouse capacity: Cedar 72 food, Steelworks 66, Bayport 58 materials.
  A full supplier makes only enough to fill its warehouse, and the rest of the day's production is lost.
  The Production line shows the smaller amount without saying why; the warehouse bar shows how full it is.

## Only on the route docket

If the docket is replaced by a new route screen, these need a home or a decision to drop them.

| What | Notes |
| --- | --- |
| Assign | Puts an idle truck on the route, with what it adds ("+12 pallets") and a load note (ice, weather). |
| Options | Truck moves between routes and their trade-offs. |
| Priority / First dispatch | With a two-day comparison of the change. |
| Dispatch limit text | One sentence on why the route carries what it does. |
| Distance | "66 km". |
| Fuel for the route | "$114". |
| Empty truck space | The docket's load bar shows each truck's full body and "N unused". Town sheet bars show only what is loaded. |
| Load and shortfall detail | Tapping the docket's load bar opens a further explanation. |
| Shortage chain | Opened from a map alert: the chain of causes, and "Compare a two-move plan". |
| Loading forecast block | Stock at loading, depot space or unfilled order at loading, fuel. Mostly repeats the town sheets now. |

## Known inconsistency

Fixed: the load bar used to head a route into Crossroads with "Ready at Cedar Farms 36 plt"; it now reads "Ordered 36 · On hand 42". The 36 is
Crossroads' free space; Cedar has 42 ready. The town sheet route row says "Order 36 pallets".

## Open: what the route screen needs

To be decided. A route screen should open from a route row on a town sheet and from a road on the map.

## Open: location image

The location images take too much height (a squarish plate, 154px tall, half the sheet's width).
Bracketed for now: on market sheets the space beside the image holds Confidence and its thresholds,
so resizing the image means deciding where that goes.

## Route popup (first version)

Tapping a route row on a town sheet, or a road on the map, opens a route popup like the town popup.
On a phone, a road carrying two cargos still opens the "Choose a route" picker first, because the
tap zone is ambiguous; picking a cargo opens its popup. For now the popup holds the docket's
contents: where the road runs, Priority, cargo and distance, the load bar, the dispatch limit and
Options, and fuel worked out as a sum (trucks that load × the round trip × the rate per km). The
docket's "Stock at loading" and "Depot space at loading" were dropped: they repeat Expected On-hand
and Ordered on the town sheets. The popup's load uses the town sheet's cargo box and truck bar (a block per
truck, the rest in diagonal lines), showing one figure, Ordered or On-hand, whichever is less. It no longer shows each truck's empty space or opens the
load-and-shortfall detail; the old docket still does. The popup no longer has the dispatch limit section, so Assign, Options and the dispatch-limit
sentence are not in it; fuel sits at the top and the load is headed "Day N route forecast".
Under the forecast, every truck appears as a small chip (body silhouette, number, and what it would
carry on this route, as "12 plt."). Free trucks come first without a heading; the rest are grouped
under the route they are on now, this route first. Dragging a
chip onto the route forecast moves that truck onto the route at once, keeping the popup open.
Trucks already on the route are dark; trucks in the workshop or unable to carry the cargo are
dimmed. Enter or Space on a focused chip assigns it without dragging. While dragging, the popup
scrolls when the finger nears its top or bottom edge.
Shortage alerts still open the old docket.

Each popup opens with placeholder banner art (src/dispatch/route-art.js), drawn in SVG: the road's
sign (US shield, state route square, county pentagon), a truck (a flatbed on beam runs), and the
scenery at each end. To be replaced by real plates.

Road names, one per road and shared by every cargo on it:

| Road | Name |
| --- | --- |
| Cedar – Crossroads | State Route 14 |
| Bayport – Crossroads | State Route 3 |
| Steelworks – Crossroads | State Route 7 |
| Crossroads – Northmarket | US 36 |
| Crossroads – Westbank | US 36 |
| Crossroads – Lakeside | US 59 |
| Cedar – Lakeside | County Road 18 |
| Steelworks – Northmarket | State Route 21 |
| Steelworks – Lakeside | County Road 40 |
| Cedar – Fairhaven | County Road 2 |
| Quarry – Lakeside | County Road 11 |

## Route docket retired

The docket that slid up over the atlas is gone, and the route screen is now the only place a route opens. Where each docket item went:

| What | Now |
| --- | --- |
| Assign, Options, Assigned vehicles | Truck chips on the route screen: tap or drag. The truck screen keeps its ranked "best move" list. |
| Priority / First dispatch | The Priority link on the route screen. |
| Distance, fuel | Under the route name, with revenue and net beside fuel. |
| Shortage chain | Opening a shortage (from a town sheet) opens the route that causes it, with the cause at the top. |
| Two-move plan | Dropped. |
| Dispatch limit text, load bar, load and shortfall detail, loading forecast | Dropped. The route forecast covers them. |

Route money: market routes earn load × rate × the market's confidence premium (0.85 + confidence ÷ 400); beams earn $440 each. Routes into
Crossroads are paid nothing; their freight earns when it goes on to a market.

The Board no longer lists shortages, the route index or the route-symbol legend; it keeps the stop card, road notices, commitments and office
memos. The day-one "Compare runs" memo is gone.
