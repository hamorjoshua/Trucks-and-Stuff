# Trucks & Stuff

A mobile idle strategy game about running a regional trucking network. Suppliers produce fresh food and materials, trucks move freight through Crossroads Depot, and customers pay for deliveries. The operation keeps running while you watch or step away.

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

At 1×, an operating day passes every 18 seconds. Use the day controls to pause, change speed, or step one day at a time. Choose **Watch network** to keep freight and daily reports in view, with a 4× speed option. Returning after time away advances the network at 1× for up to eight hours. Pausing also pauses offline progress.
