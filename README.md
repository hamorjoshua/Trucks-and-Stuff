# Trucks & Stuff

A mobile idle strategy game about running a regional trucking network. Suppliers produce fresh food and materials, trucks move freight through Crossroads Depot, and customers pay for deliveries. Clients and deadlines advance during live operations. Away work prepares inventory for your return.

## Play locally

Use Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. Run `npm test` for the simulation checks. Build a production copy with `npm run build` and serve `dist/` over HTTPS or localhost. Use `npm run preview` to try the production copy locally.

## Install on iPhone

Open the deployed game in Safari over HTTPS. Tap **Share → Add to Home Screen**, leave **Open as Web App** enabled if offered, and tap **Add**. Open the winged-wheel icon once while online so the dispatch office can download its files. After that, the app can launch, advance operating days and save your network offline.

When a new build finishes downloading, tap **Load update** to reopen your current view with your saved operation. You can keep playing and take the update the next time you open the app.

## Run the network

- **Atlas** opens on tomorrow’s dispatch forecast. Town labels mark expected shortages. Tap a town for its cargo figures, or open the dispatch board for shortages, commitments, goals and office memos. Select a route to open its docket for truck loads and fuel. Crossroads shows stored freight and tomorrow’s arrivals. Those arrivals can ship to customers the following day.
- **Plan dispatch** pauses the clock. Compare assignments by pallets delivered over two days, then operating profit. Each beam counts as eight pallets. Stage truck moves, priority, purchases and workshop visits together. **Changes** lets you undo or remove a move. **Commit** files the whole plan at the price shown. **Commit & step** also runs one day. Filing or discarding restores the speed you were using. Select a unit and tap a road, or drag its chip onto the map. Town labels show how draft deliveries compare with the filed plan. Outside the table, assignments take effect immediately. Purchases and workshop bookings show the price for confirmation and keep the catalogue or workshop open.
- **Fleet** groups trucks by the work they do. Select a unit to compare routes or book an overhaul. The wear meter tracks distance since overhaul.
- **Letters** shows one illustrated letter at a time. Use Previous and Next, swipe between letters, or pick a sender from the tray. Check a booking’s deadline, expected outcome, reward and penalty before accepting.
- **Ledger** records disruptions, deliveries and contracts. Open a day in the week ahead for its forecast, or read a market’s service history.

The opening day starts paused. Open the dispatch board and use **Compare runs** in the Northmarket memo to try the spare flatbed on the depot route or the direct Cedar–Lakeside run. At 1×, a day takes 18 seconds. Run at 4× or 10× to watch longer stretches. Rules includes clock settings for disruptions and notices at each speed.

**Away work** can be switched on or off from Ledger or the Crossroads sheet. Every five minutes away, each standard or refrigerated truck assigned to an inbound depot lane moves up to two pallets. A flatbed moves up to three materials or one food pallet. Stock and depot space limit each pickup. Away work credits at most eight hours per absence and carries partial batches forward. The return card lists what arrived. The clock pauses on return, with the day, deadlines and accounts held. New games start with away work enabled.

Run `npm run balance` for a 60-day comparison from the same opening, with nine trucks throughout. Compare doing nothing, accepting every contract, assigning the spare once, or moving it each day. Both dispatch strategies use the in-game forecast to maximize the next day’s fill rate and break ties on profit. The report samples cash, each market’s reputation, average fill rate and contract outcomes.

## Open the Fairhaven route

From operating day 8, Fairhaven Foods offers a permanent route under **Letters**. Opening it costs $4,200 and assigns one existing truck. Choose an idle truck or move one from a named lane. Compare seven operating days of deliveries, farm pickups, spoilage, shop visits, confidence and closing cash with waiting. Tomorrow uses the dispatch forecast. Days two through seven average 16 scenarios drawn from the usual weather frequencies with average supplier variation. Both plans use the same scenarios and include announced disruptions. Later weather and production can change deliveries, confidence, cash and service dates.

Under **Fleet → Policy**, choose which lane releases a truck when maintenance exceeds the idle fleet. Spares cover visits first. If the selected lane has too few trucks, the longest remaining routes supply the rest (ties follow lane ID alphabetically). The seven-day forecast names the trucks, replacements and lanes affected by shop visits. The highest mileage since service determines which truck visits. Beam lanes need a flatbed to cover.

Fairhaven buys food directly from Cedar Farms, 47 km away. Choose the first pickup at Cedar before signing and change it later under **Fleet → Policy**. **Ledger** keeps seven completed days of lane results and forecasts the coming week using your standing assignments. Older saves start collecting lane details on their next operating day.

## Trucks and construction orders

Each truck keeps its fleet number when reassigned. New games start with eight standards and a spare flatbed. Earlier saves keep every truck and assignment as a standard. Fleet sells all three bodies. Both the network and fleet assignment controls let you choose a specific truck and preview tomorrow’s changes before moving it.

| Body | Food | Materials | Steel beams |
| --- | ---: | ---: | ---: |
| Standard | 12 pallets | 14 pallets | — |
| Refrigerated | 10 pallets | 10 pallets | — |
| Flatbed | 8 pallets | 18 pallets | 1 whole beam |

Steelworks cuts one beam from eight materials at loading. A flatbed delivers it directly to a market for $440. The mill’s ordinary depot pickup competes for the same stock. Giving the beam lane first dispatch can leave fewer materials for the depot. On food runs of at least 100 km, including the Cedar–Lakeside bypass, standards and flatbeds reserve five spaces for ice in all weather. Shorter food runs reserve four spaces only during heatwaves. A refrigerated truck still carries ten food pallets. Rain reduces loose-cargo capacity by two pallets. A beam always takes one full flatbed.

Construction spot orders begin on day 15. A market with at least 40 confidence that received 18 materials over the last three operating days orders one beam. At 70 confidence, 33 materials earn a second beam. That threshold falls to 27 when seasonal materials demand adds at least two pallets. Spot revenue is separate from regular pallet service and confidence, and suspension stops spot orders too. An announced Northmarket bridge weight limit blocks loaded beams on that road. The regional report and lane docket show beam orders, deliveries and reasons for misses.

## Plan for a changing network

From day 10, the regional report lists incidents one or two operating days before they begin. Notices arrive at irregular intervals. Incidents last four to eight days and two can overlap. Road repairs can close food or materials lanes to either depot customer. Temporary receiving sites shift orders between markets and request an extra 10 pallets of the affected cargo each day. The Lakeside food bypass stays open during repairs on the depot route.

A materials strike at either Bayport or Steelworks shifts pickup capacity to the other supplier. During Cedar harvest shortages, Letters offers one wholesale food lot per day for Crossroads and previews the cash and deliveries with or without it. Crossroads crew shortages limit outbound loads. Away work advances neither notice periods nor disruptions.

After the first two weeks, regional orders follow a six-week seasonal cycle. At 82 confidence a market expands its standing food order. From day 16, customers can move regular freight to Tideway, a second carrier operating on the same roads. Previously agreed suspensions in older saves finish on their posted date.

## Competing with Tideway

Each market reviews food and materials separately. Below 75% service for five consecutive days (three at 60 confidence or less), up to six daily pallets move to Tideway if its route is open and it filled its existing allocation of that cargo. Customers keep at least three pallets with the player when demand allows. The standing allocation persists through seasonal demand changes.

To win business back, tap the market on the atlas and bid for a trial. The customer puts up to three extra pallets a day on your trucks. Fill the whole allocation for five consecutive days to reclaim up to six daily pallets. Three days suffice if Tideway misses its own allocation during that streak. The bid preview shows tomorrow’s requested and deliverable quantities. Away work freezes the competition clock.

Tideway buys its own freight. It starts with 24 spaces. Five-day regular delivery averages of 10 and 20 pallets fund six additional spaces each. The 36-space fleet sheds six below 16 pallets and the 30-space fleet sheds six below 6. Rain costs four spaces and fuel spikes reduce the daily budget by a factor of 1.35. At 30 spaces Tideway can bid for Lakeside beams, cover depot food closures via the Cedar–Lakeside bypass and reserve Westbank sample capacity before regular dispatch. Heat and supplier stoppages reduce its available food or materials, a Crossroads crew shortage limits its depot loading, and a closed lane carries nothing. It reserves space for at most one special, then serves its lowest-confidence markets first, alphabetically on ties, food before materials. Deadline rescue jobs precede expired crew and fair offers, then unfilled beams. Winning a special costs the player one confidence point, once per streak of beam wins at the same market. Open a market on the atlas to bid for an allocation. The regional report in the ledger shows Tideway’s loads and shortfalls.

Run `node scripts/changing-network.js` for a matched 60-day campaign or supply a numeric seed. The comparison holds fleet size, Fairhaven signing, weather and incident draws constant. It reports actual deliveries, orders, cash and withheld business for the early plan, replanning, and the highest-delivery fixed plan among the configurations replayed in hindsight.

The [balance experiments](docs/balance.md) document freight contracts, depot investments and dispatch tests.

## Network expansion

In Letters, Slate Quarry offers an exclusive 58 km materials run to Lakeside after your trucks collect 230 pallets at Steelworks and deliver at least 80% of Lakeside’s total materials demand on three of the last seven operating days. Opening costs $3,400. The quarry produces 12 pallets per operating day and stores 36. Dispatching the direct lane first can free depot stock and crew time for other customers.

Westbank invites a bid after 620 materials pallets reach Northmarket and Lakeside and Lakeside confidence reaches 65. Opening costs $5,200. The 76 km Crossroads lane shares materials and outbound loading with the depot markets. Westbank starts with a base materials order of 14, adjusted for season, confidence, and rival share.

Both invitations stay available. Select a numbered truck and compare seven operating days against waiting, including the donor lane, customer service, maintenance and closing cash. First dispatch is optional. While Westbank waits, Tideway can deliver four-pallet samples after special bookings. The starting fleet serves regular work first, while expanded fleets reserve unsigned samples ahead of their regular commitments. Three full samples win eight daily materials pallets. A late entrant can compete for that allocation through the normal trial process. Away work earns no samples or expansion credit. Older saves receive credit for retained dispatch records on their next operating day.


## Wear and regional volumes

The nine used starting trucks carry 300–3,750 km of wear before their first run. Newly purchased trucks start fresh. Distance hauled accumulates on the truck even after routine service. Fleet warns at 4,400 km since overhaul. An outbound run beginning at 5,400 km or more has a 15% breakdown risk, rising to 35% at 7,000 km. The load arrives, but a failure costs $1,350 and the next two operating days, and repairs return wear to 4,400 km. A planned $900 overhaul takes one operating day and resets wear. Choose a truck in Fleet to compare tomorrow’s coverage. Older saves start with each truck’s recorded mileage since service. Away work adds no wear and consumes no shop days.

At two optional sites and 80 customer confidence, that customer adds three daily pallets per ordered cargo and four pallets to newly issued special offers. With all three sites, the increases are six and eight pallets respectively. Larger offers carry larger rewards and penalties. If Tideway misses regular runs at other markets on two of the last three operating days, a customer requires three additional short days before it transfers more business.

Breakdown rolls are drawn on exposed live runs after the load arrives. Tomorrow’s forecast gives each dispatched truck’s risk and expected repair cost. Weekly finances and coverage sample 16 separate forecast scenarios. Only an existing breakdown booking appears by truck and day on the forecast repair schedule.
