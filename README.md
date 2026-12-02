# Trucks & Stuff

A mobile idle strategy game about running a regional trucking network. Suppliers produce fresh food and materials, trucks move freight through Crossroads Depot, and customers pay for deliveries. Clients and deadlines advance during live operations. Away work prepares inventory for your return.

## Play locally

Use Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. Run `npm test` for the simulation checks. Build a production copy with `npm run build` and serve `dist/` over HTTPS or localhost. Use `npm run preview` to try the production copy locally.

The production build works offline after its first full load. On a supported phone, install it from the browser or add it to your home screen. Your operation saves on the device running the game.

## Run the network

- **Network** shows depot stocks, freight in motion, and demand. Select a lane to assign trucks or give it first dispatch. Freight reaching Crossroads Depot becomes available to outbound lanes the next day. Use the forecast to see what tomorrow's operation can move.
- **Fleet** shows how trucks are allocated. Buy another truck or build the Crossroads loading dock to carry more on the depot’s outbound routes. The dock card compares tomorrow’s deliveries and operating profit under the current assignments.
- **Contracts** let you commit freight to a customer by a deadline. Check the reward, penalty, and delivery outlook before accepting.
- **Logbook** records disruptions, deliveries, and contract outcomes. The daily accounts show how delivery revenue, fuel, depot and maintenance costs, and contracts add up to profit.

On the opening day Northmarket needs 18 fresh-food pallets and receives 10 in heavy rain. One truck is available to assign. It can reinforce Northmarket or open a direct food route from Cedar Farms to Lakeside. How much either option helps depends on supply, maintenance, and demand.

At 1×, an operating day passes every 18 seconds. Select **1×**, **4×**, or **10×**, pause and resume at the chosen speed, or step through one day at a time. Choose **Watch network** to keep freight and daily reports in view.

**Away work** has a separate switch. It moves up to two pallets per assigned truck on each supplier-to-depot lane every five minutes away, within available supplier inventory and depot space. It credits at most eight hours per absence and carries partial batches between absences. The return report shows what reached Crossroads. Live operations resume on return, with the operating day, customer deliveries, contract deadlines, and daily accounts held at their last live values. A new game starts with away work on, and an older paused save starts with it off.

Run `npm run balance` for a 60-day comparison from the same opening, with nine trucks throughout. Compare doing nothing, accepting every contract, assigning the spare once, or moving it each day. Both dispatch strategies use the in-game forecast to maximize the next day’s fill rate and break ties on profit. The report samples cash, each market’s reputation, average fill rate and contract outcomes.

## Lakeside fair contract experiment

The first fair offer appears on day 4. The fair wants 16 food pallets above Lakeside’s regular food orders in three days. Each day’s regular food customers are served first. Surplus freight earns the normal rate, with a $382 completion bonus or a $360 fee for missing the deadline. The contract card forecasts qualifying pallets under the current assignments and with a spare on the Cedar Farms bypass. Use “Review route” to change the assignment. Existing offers and contracts in older saves retain their original terms.

The second table in `npm run balance` independently replays each eligible fair offer on an unattended 60-day timeline. Each offer has four runs from the same day, combining accept or pass with keeping the spare parked or assigning it to Cedar–Lakeside. Cash comparisons end on that offer’s deadline and include freight, fuel, service and settlement.

The opening assignments missed all nine offers. With the spare on the bypass, six completed. On day 4, accepting earned $705 more than passing with that same assignment. On days 10, 28 and 40, passing earned $106, $58 and $59 more. At the day 4 offer, the next-day forecast shows 3 extra pallets on the opening assignments and 15 using the bypass. On day 10 it shows zero under both plans.

Run `npm run balance:sweep` to replay 16 different weather and supply sequences after the opening day. Each sequence contributes nine eligible fair offers. The comparison assigns the same spare truck to the bypass in both runs and holds that assignment to the deadline. “On pace” means the visible next-day surplus forecast meets the average daily requirement when the offer opens.

| Bypass forecast at opening | Offers | Completed if accepted | More cash than passing | Less cash than passing |
| --- | ---: | ---: | ---: | ---: |
| On pace | 93 | 88 | 90 | 2 |
| Below pace | 51 | 0 | 1 | 50 |

One on-pace offer tied passing on cash. Across the paired offers, accepting only on pace earned $4,644 more in total than accepting every offer. This sum compares independent three-day windows. A continuous campaign would also carry forward changes in stock and reputation.

**Decision.** Keep the fair terms and the forecast. The bridge contract below gives the same spare truck a competing use.


## Northmarket bridge crew and the Lakeside fair

Starting on day 4, the Northmarket bridge crew and Lakeside fair post offers together every six days. The crew needs 22 materials pallets on any **one** day through the deadline. Regular materials deliveries count. Northmarket buys the rest of that day’s load at its usual freight rate. Completing the order earns a $265 bonus and up to 6 customer confidence. Missing it costs $180 and up to 8 confidence. The order card records the best day so far. Previously saved cumulative orders retain their terms.

On day 4 of the opening game, the cards forecast 14 materials for Northmarket and 3 extra food pallets for Lakeside. Putting the spare on the Northmarket materials lane raises that forecast to 22. Sending it to the Lakeside bypass instead raises the fair forecast to 15 extra pallets. The game allows both bookings if you want to manage both deadlines.

Run `npm run balance` for the opening game or `npm run balance:sweep` for 16 seeds. The last table compares continuous 60-day campaigns with the same nine trucks. Each policy can book one special order per pair, holds the spare on that lane until settlement, then releases it. Ordinary offers are ignored. The forecast policy chooses an offer when tomorrow’s bridge load meets the one-day target or the fair’s extra food meets the required daily pace. If both qualify, it chooses the larger bonus. Offers still open can be reconsidered the next day. Only offers due by day 60 enter the comparison.

| Booking policy | Mean final cash | Mean Northmarket confidence | Mean Lakeside confidence | Orders completed / booked |
| --- | ---: | ---: | ---: | ---: |
| Pass both | $41,358 | 12.7 | 82.3 | 0 / 0 |
| Bridge only | $46,512 | 40.1 | 78.9 | 144 / 144 |
| Fair only | $45,214 | 12.7 | 89.9 | 84 / 144 |
| Use forecasts | $47,844 | 25.4 | 92.6 | 135 / 144 |

**Decision.** Keep the paired orders. The forecast policy chose the bridge 53 times and the fair 91 times. It earned the most cash of the four tested policies, while consistent bridge service built the highest Northmarket confidence. The matched fleet runs below measure what happens when the operator can reinvest those earnings.


## Buying the tenth truck

The final tables in `npm run balance:sweep` compare two fleets over the same 16 seeded, continuous 60-day campaigns. The ten-truck fleet buys on day 1 using the normal shop and pays $2,450 from its own cash. Eight assignments stay fixed. Each day the spare trucks can park or reinforce the bridge and fair lanes, with up to one extra per lane. Dispatch chooses the highest next-day profit shown by the game's forecast. Both fleets can book neither order, either order, or both, and reconsider unexpired offers tomorrow. All bookings settle by day 60.

The selective policy tries booking both first. It checks whether one legal deployment can put every active order on pace tomorrow, using the bridge’s single-day target and the fair’s remaining daily pace. If both offers do not qualify together, it tries them separately in bonus order. A second policy always books both. Payback is the first closing day when the purchasing fleet matches or exceeds its nine-truck counterpart's cash, after the purchase charge. Lasting payback starts on the first such day with no later deficit through day 60.

| Booking rule | Trucks | Mean final cash | Orders missed / booked | Both completed / pairs booked | Mean regular pallets unfilled | Mean North / Lake confidence |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Forecast pace | 9 | $48,186 | 40 / 193 | 11 / 49 | 427.2 | 30.6 / 89.6 |
| Forecast pace | 10 | $52,350 | 2 / 280 | 135 / 136 | 424.8 | 39.1 / 97.3 |
| Always book both | 9 | $45,081 | 122 / 288 | 22 / 144 | 423.9 | 40.1 / 75.5 |
| Always book both | 10 | $51,974 | 10 / 288 | 134 / 144 | 427.7 | 40.1 / 95.2 |

**Pricing decision.** Keep $2,450 for the first truck purchase. Under selective booking the tenth truck paid back in all 16 seeds, first breaking even on days 19–29 (median 24) and staying ahead from days 19–42. Even when taking every job, the larger fleet missed ten orders. The upgrade nearly removes the two customers’ competition for a truck, while the ordinary network still misses hundreds of pallets. Investigate supply and depot investment as a competing use of cash before increasing the sticker price.

## Building the Crossroads loading dock

The dock costs $2,450 once. Pre-staging adds up to two pallets to each ready truck’s capacity on departures from Crossroads. Each load draws on actual depot stock and customer orders.

`npm run balance:sweep` adds a third matched campaign for each of the 16 seeds and both booking policies above. It compares keeping nine trucks, buying the tenth, and keeping nine with the dock. Both purchases spend $2,450 on day 1. The experiment retains the eight fixed assignments and the same forecast-based dispatch rules for the flexible trucks. Closing cash includes the purchase. Regular pallets and fill rates cover days 2–60. Each campaign’s fill rate is the share of its own regular demand filled, averaged across the seeds.

| Booking rule | Investment | Mean closing cash | Special orders missed / booked | Mean regular pallets delivered | Mean regular fill |
| --- | --- | ---: | ---: | ---: | ---: |
| Forecast pace | Keep nine trucks | $48,186 | 40 / 193 | 2,735.8 | 86.5% |
| Forecast pace | Buy a truck | $52,350 | 2 / 280 | 2,804.8 | 86.8% |
| Forecast pace | Build the dock | $47,567 | 38 / 168 | 2,826.1 | 87.9% |
| Always book both | Keep nine trucks | $45,081 | 122 / 288 | 2,678.6 | 86.3% |
| Always book both | Buy a truck | $51,974 | 10 / 288 | 2,796.1 | 86.7% |
| Always book both | Build the dock | $43,352 | 139 / 288 | 2,720.6 | 86.8% |

With forecast booking, staged loads used the dock on all 59 measured days and carried a mean 156.1 pallets above the ordinary payload of the trucks actually dispatched. This counts gross dock-assisted freight, including special orders and freight that might otherwise have needed another truck. The matched increase in regular deliveries over keeping nine trucks was 90.3 pallets. The dock reached cash payback in six seeds and stayed ahead of keeping nine through day 60 in five. The truck closed with more cash than the dock in every seed under both booking rules.

**Decision.** The tenth truck gives the strongest early cash return in these campaigns. The dock is a service investment. With forecast-based booking it delivered the most regular freight and filled the largest share of ordinary orders. Next, compare adding the dock after the tenth truck against holding cash, and track which market gains regular deliveries when both special orders can be covered.

## Is refrigerated storage worth the first $2,450?

**Buy the tenth truck first for cash and special orders.** The loading dock had the fewest missed regular pallets on average under both dispatch rules. Refrigeration cut spoilage, but even a store that preserved every depot pallet finished behind the truck on cash in every seed. Keep refrigeration as a simulation experiment. The next capital decision to test is when to add the loading dock to a ten-truck fleet.

Run `npm run balance:sweep` for the matched 16-seed results below, or `npm run balance` for the opening seed. Each run takes the same day-one state and sets cash to exactly $2,450 (the normal opening has $3,012). Holding cash keeps the money. Each purchase spends it all immediately, with no later purchases. The truck and dock use their Fleet purchase rules. The nine-truck cold store halves the food spoilage rate at Crossroads after daily deliveries, from 8% to 4% in ordinary weather and 21% to 10.5% in heatwaves. Food loss rounds down to whole pallets. A second store prevents all depot spoilage as a best case for preservation. Both experimental stores have zero running cost. Supplier storage and truck payloads follow their usual rules.

The first dispatch rule uses the bridge and fair lanes from the preceding experiment. The second also lets a spare truck reinforce Northmarket food. Both retain eight fixed assignments, use the same forecast-based booking rule and choose the highest projected operating profit for the next day. With two spare trucks, each can reinforce a different lane. Daily service and spoilage are counted from days 2–60. Regular demand changes with reputation, so the table reports both pallets served and pallets missed. Cash and pallets are means per campaign. The contract counts are totals over 16 campaigns.

| Routes available to spare trucks | Day-one investment | Closing cash | Regular pallets served | Regular pallets missed | Food spoiled at depot | Special orders completed / booked |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Bridge and fair | Hold cash | $47,624 | 2,735.8 | 427.2 | 84.5 | 153 / 193 |
| | Tenth truck | $51,788 | 2,804.8 | 424.8 | 84.1 | 278 / 280 |
| | Loading dock | $47,005 | 2,826.1 | 387.5 | 81.1 | 130 / 168 |
| | Refrigerated store | $47,313 | 2,788.4 | 402.9 | 23.7 | 153 / 202 |
| | Lossless store | $47,555 | 2,793.6 | 398.9 | 0 | 154 / 204 |
| Add Northmarket food | Hold cash | $46,920 | 2,733.6 | 427.9 | 82.6 | 140 / 191 |
| | Tenth truck | $53,274 | 2,927.6 | 404.4 | 81.4 | 264 / 271 |
| | Loading dock | $47,257 | 2,822.4 | 394.3 | 80.3 | 134 / 170 |
| | Refrigerated store | $47,300 | 2,786.6 | 413.5 | 18.0 | 157 / 201 |
| | Lossless store | $47,736 | 2,798.4 | 410.8 | 0 | 158 / 204 |

With the original routes, the cold store recorded 60.8 fewer spoiled pallets at the depot than holding cash. It left 21.9 fewer regular pallets unfilled than the truck. The loading dock left 37.3 fewer than the truck. Allowing Northmarket food dispatch raised the truck’s mean cash by $1,485 and reduced its missed regular deliveries by 20.4 pallets. Under that rule the truck also served the most regular freight. The dock still left 10.1 fewer pallets unfilled on average, across a smaller volume of customer orders. These results cover the specified routes, eight fixed assignments, and one opening investment.
