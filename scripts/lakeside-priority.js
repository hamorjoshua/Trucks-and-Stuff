import assert from 'node:assert/strict';
import { LANES, contractPallets, forecastDay, setPriority } from '../src/sim.js';
import { capitalBudget, contractLanes, northFood, runFleet } from './fleet-investment.js';

function regularPallets(report, market) {
  const demand = report.demand[market];
  const delivered = report.marketDeliveries[market];
  return Math.min(demand.food, delivered.food) + Math.min(demand.materials, delivered.materials);
}

function projectedProgress(report, order) {
  const pallets = contractPallets(report, order);
  const progress = order.kind === 'rush' ? Math.max(order.delivered, pallets) : order.delivered + pallets;
  return Math.min(order.quantity, progress);
}

function priorityCampaign(seed, lanes, secondDockDelay, rule) {
  let shortageDays = 0;
  let priorityDays = 0;
  function choosePriority(state, ordinary) {
    assert.equal(state.priority, null);
    // The daily report sorts shortages largest first. Food goes first on a Lakeside tie.
    const shortage = ordinary.shortage.find((item) => item.nodeId === 'lakeside');
    if (!shortage) return state;
    shortageDays++;
    if (rule === 'Ordinary') return state;

    let selected = state;
    let bestLake = -Infinity;
    for (const lane of LANES) {
      if (lane.to !== 'lakeside' || lane.cargo !== shortage.cargo || !state.lanes[lane.id].trucks) continue;
      const proposed = setPriority(state, lane.id);
      const report = forecastDay(proposed);
      const lake = regularPallets(report, 'lakeside');
      if (rule === 'Protect other deliveries') {
        if (lake <= regularPallets(ordinary, 'lakeside') || regularPallets(report, 'northmarket') < regularPallets(ordinary, 'northmarket')) continue;
        if (state.contracts.some((order) => order.status === 'active' && projectedProgress(report, order) < projectedProgress(ordinary, order))) continue;
      }
      if (lake > bestLake) {
        selected = proposed;
        bestLake = lake;
      }
    }
    if (selected !== state) priorityDays++;
    return selected;
  }

  const run = runFleet(seed, 'truck', false, { lanes, startingCash: capitalBudget, secondDockDelay, choosePriority });
  return { ...run, shortageDays, priorityDays };
}

export function compareLakesidePriority(seeds) {
  for (const lanes of [contractLanes, [...contractLanes, northFood]]) {
    for (const secondDockDelay of [null, 0]) {
      const rules = ['Ordinary', 'Lakeside first', 'Protect other deliveries'];
      const matched = seeds.map((seed) => {
        const runs = rules.map((rule) => priorityCampaign(seed, lanes, secondDockDelay, rule));
        for (const run of runs.slice(1)) {
          assert.deepEqual(run.firstAffordable, runs[0].firstAffordable);
          assert.equal(run.dockPurchaseDay, runs[0].dockPurchaseDay);
        }
        return runs;
      });
      const roster = lanes.includes(northFood) ? 'bridge, fair and Northmarket food' : 'bridge and fair';
      console.log(`Lakeside first dispatch · ${roster} · ${secondDockDelay === null ? 'hold cash' : 'buy dock'}`);
      console.table(rules.map((rule, i) => {
        const sum = (read) => matched.reduce((total, runs) => total + read(runs[i]), 0);
        const mean = (read) => Math.round(sum(read) / matched.length * 10) / 10;
        const paired = matched.filter((runs) => runs[i].marketFilled.lakeside > runs[0].marketFilled.lakeside);
        const preserved = paired.filter((runs) => runs[i].marketFilled.northmarket >= runs[0].marketFilled.northmarket
          && runs[i].bothCompleted >= runs[0].bothCompleted);
        const allGoals = preserved.filter((runs) => runs[i].cash.at(-1) >= runs[0].cash.at(-1)
          && runs[i].booked - runs[i].missed >= runs[0].booked - runs[0].missed);
        return { rule, shortageDays: mean((run) => run.shortageDays), priorityDays: mean((run) => run.priorityDays),
          finalCash: mean((run) => run.cash.at(-1)), northRegular: mean((run) => run.marketFilled.northmarket),
          lakeRegular: mean((run) => run.marketFilled.lakeside), ordersDone: sum((run) => run.booked - run.missed),
          ordersBooked: sum((run) => run.booked), pairsDone: sum((run) => run.bothCompleted), pairsBooked: sum((run) => run.bothBooked),
          lakeGainSeeds: paired.length, alsoKeptNorthAndPairs: preserved.length,
          alsoKeptCashAndOrders: allGoals.length };
      }));
    }
  }
}
