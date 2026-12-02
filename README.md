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
- **Fleet** shows how trucks are allocated and lets you buy more when your cash balance supports it. Shifting a truck to relieve one bottleneck can create another.
- **Contracts** let you commit freight to a customer by a deadline. Check the reward, penalty, and delivery outlook before accepting.
- **Logbook** records disruptions, deliveries, and contract outcomes. The daily accounts show how delivery revenue, fuel, depot and maintenance costs, and contracts add up to profit.

On the opening day Northmarket needs 18 fresh-food pallets and receives 10 in heavy rain. One truck is available to assign. It can reinforce Northmarket or open a direct food route from Cedar Farms to Lakeside. How much either option helps depends on supply, maintenance, and demand.

At 1×, an operating day passes every 18 seconds. Select **1×**, **4×**, or **10×**, pause and resume at the chosen speed, or step through one day at a time. Choose **Watch network** to keep freight and daily reports in view.

**Away work** has a separate switch. It moves up to two pallets per assigned truck on each supplier-to-depot lane every five minutes away, within available supplier inventory and depot space. It credits at most eight hours per absence and carries partial batches between absences. The return report shows what reached Crossroads. Live operations resume on return, with the operating day, customer deliveries, contract deadlines, and daily accounts held at their last live values. A new game starts with away work on, and an older paused save starts with it off.

Run `npm run balance` for a 60-day comparison from the same opening, with nine trucks throughout. Compare doing nothing, accepting every contract, assigning the spare once, or moving it each day. Both dispatch strategies use the in-game forecast to maximize the next day’s fill rate and break ties on profit. The report samples cash, each market’s reputation, average fill rate and contract outcomes.

## Lakeside fair contract experiment

The first fair offer appears on day 4. The fair wants 16 food pallets above Lakeside’s regular food orders in three days. Each day’s regular food customers are served first. Surplus freight earns the normal rate, with a $382 completion bonus or a $360 fee for missing the deadline. The contract card forecasts qualifying pallets under the current assignments and with a spare on the Cedar Farms bypass. Use “Review route” to change the assignment. Existing offers and contracts in older saves retain their original terms.

The second table in `npm run balance` independently replays each eligible fair offer on an unattended 60-day timeline. Each offer has four runs from the same day, combining accept or pass with keeping the spare parked or assigning it to Cedar–Lakeside. Cash comparisons end on that offer’s deadline and include freight, fuel, service and settlement.

The opening assignments missed all nine offers. With the spare on the bypass, six completed. On day 4, accepting earned $705 more than passing with that same assignment. On days 10, 28 and 40, passing earned $106, $58 and $59 more. At the day 4 offer, the next-day forecast shows 3 extra pallets on the opening assignments and 15 using the bypass. On day 10 it shows zero under both plans. Replay these two days to check whether a first-time player can use that information before committing. This experiment covers one market and one nine-truck fleet.
