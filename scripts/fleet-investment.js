import assert from 'node:assert/strict';
import {
  LOADING_DOCK_COST, acceptContract, advanceDay, assignTrucks, buyLoadingDock, buyTruck, contractPallets, forecastDay,
  idleTrucks, newGame, truckPrice,
} from '../src/sim.js';

const horizon = 60;
const bridge = 'crossroads-northmarket-materials';
const fair = 'cedar-lakeside';

function dispatchPlans(state, spareTrucks) {
  const north = assignTrucks(state, bridge, 1);
  const lake = assignTrucks(state, fair, 1);
  const plans = [state, north, lake];
  if (spareTrucks === 2) plans.push(assignTrucks(north, fair, 1));
  return plans;
}

function onPace(state, report, order) {
  const tomorrow = contractPallets(report, order);
  if (order.kind === 'rush') return tomorrow >= order.quantity;
  return tomorrow * (order.dueDay - state.day) >= order.quantity - order.delivered;
}

function chooseBookings(state, offers, spareTrucks) {
  const byBonus = [...offers].sort((a, b) => b.reward - a.reward);
  const candidates = byBonus.map((offer) => [offer]);
  if (offers.length === 2) candidates.unshift(offers);
  for (const candidate of candidates) {
    const booked = candidate.reduce((game, offer) => acceptContract(game, offer.id), state);
    const active = booked.contracts.filter(({ status }) => status === 'active');
    for (const plan of dispatchPlans(booked, spareTrucks)) {
      const report = forecastDay(plan);
      if (active.every((order) => onPace(plan, report, order))) return candidate;
    }
  }
  return [];
}

function runFleet(seed, investment, bookAll) {
  let state = newGame(0);
  if (seed !== undefined) state.seed = seed;
  const starting = state;
  if (investment === 'truck') {
    state = buyTruck(state);
    assert.equal(state.trucks, starting.trucks + 1);
    assert.equal(state.cash, starting.cash - truckPrice(starting));
  } else if (investment === 'dock') {
    assert.equal(LOADING_DOCK_COST, truckPrice(starting), 'both investments use the same day-one budget');
    state = buyLoadingDock(state);
    assert.equal(state.loadingDock, true);
    assert.equal(state.cash, starting.cash - LOADING_DOCK_COST);
  }
  const spareTrucks = idleTrucks(state);
  const cash = [state.cash]; // Index 0 is the close of day one, after the purchase decision.
  const orders = new Map();
  let unfilled = 0;
  let regularDemand = 0;
  let dockExtraPallets = 0;
  let dockUseDays = 0;
  while (state.day < horizon) {
    // Free the flexible trucks before comparing the same legal deployments for both fleets.
    for (const lane of [bridge, fair]) {
      if (state.lanes[lane].trucks > starting.lanes[lane].trucks) state = assignTrucks(state, lane, -1);
    }
    const offers = state.offers.filter((offer) => ['rush', 'surplus'].includes(offer.kind) && offer.dueDay <= horizon);
    const choices = bookAll ? offers : chooseBookings(state, offers, spareTrucks);
    for (const offer of choices) {
      state = acceptContract(state, offer.id);
      orders.set(offer.id, { due: offer.dueDay, completed: false });
    }
    let bestProfit = -Infinity;
    let dispatch = state;
    for (const plan of dispatchPlans(state, spareTrucks)) {
      const profit = forecastDay(plan).profit;
      if (profit > bestProfit) {
        dispatch = plan;
        bestProfit = profit;
      }
    }
    state = advanceDay(dispatch);
    cash.push(state.cash);
    unfilled += state.report.shortage.reduce((sum, item) => sum + item.quantity, 0);
    regularDemand += Object.values(state.report.demand).reduce((sum, { food, materials }) => sum + food + materials, 0);
    dockExtraPallets += state.report.dockExtraPallets;
    if (state.report.dockExtraPallets) dockUseDays++;
    for (const contract of state.contracts) {
      if (contract.resolvedDay === state.day) orders.get(contract.id).completed = contract.status === 'completed';
    }
  }
  const booked = [...orders.values()];
  const pairs = [...new Set(booked.map((order) => order.due))].map((due) => booked.filter((order) => order.due === due));
  return { cash, missed: booked.filter((order) => !order.completed).length, booked: booked.length,
    bothBooked: pairs.filter((pair) => pair.length === 2).length,
    bothCompleted: pairs.filter((pair) => pair.length === 2 && pair.every((order) => order.completed)).length,
    unfilled, regularFilled: regularDemand - unfilled, regularFillRate: (regularDemand - unfilled) / regularDemand * 100,
    dockExtraPallets, dockUseDays, north: state.nodes.northmarket.reputation, lake: state.nodes.lakeside.reputation };
}

export function compareFleetInvestment(seeds) {
  for (const bookAll of [false, true]) {
    console.log(bookAll ? 'Book both offers each cycle' : 'Book offers on forecast pace');
    const matched = seeds.map((seed) => ({
      seed: seed ?? 'Opening', nine: runFleet(seed, null, bookAll), ten: runFleet(seed, 'truck', bookAll),
      dock: runFleet(seed, 'dock', bookAll),
    }));
    const rows = matched.map(({ seed, nine, ten }) => {
      return { seed, cash9: nine.cash.at(-1), cash10: ten.cash.at(-1), ...comparePayback(nine, ten),
        booked9: nine.booked, booked10: ten.booked, missed9: nine.missed, missed10: ten.missed,
        pairs9: nine.bothBooked, pairs10: ten.bothBooked, bothDone9: nine.bothCompleted, bothDone10: ten.bothCompleted,
        unfilled9: nine.unfilled, unfilled10: ten.unfilled, north9: nine.north, north10: ten.north, lake9: nine.lake, lake10: ten.lake };
    });
    console.table(rows, ['seed', 'cash9', 'cash10', 'gain', 'firstPaybackDay', 'lastingPaybackDay']);
    const total = (field) => rows.reduce((sum, row) => sum + row[field], 0);
    const mean = (field) => Math.round(total(field) / rows.length * 10) / 10;
    console.table([9, 10].map((fleet) => ({ fleet, meanCash: mean('cash' + fleet), booked: total('booked' + fleet),
      missed: total('missed' + fleet), pairsBooked: total('pairs' + fleet), pairsCompleted: total('bothDone' + fleet),
      meanUnfilledPallets: mean('unfilled' + fleet), meanNorthRep: mean('north' + fleet), meanLakeRep: mean('lake' + fleet) })));
    compareDepotInvestment(matched);
  }
}

function comparePayback(baseline, investment) {
  const difference = investment.cash.map((cash, i) => cash - baseline.cash[i]);
  const first = difference.findIndex((value) => value >= 0);
  const lastBehind = difference.findLastIndex((value) => value < 0);
  return { gain: difference.at(-1), firstPaybackDay: first < 0 ? null : first + 1,
    lastingPaybackDay: lastBehind + 2 <= horizon ? lastBehind + 2 : null };
}

function compareDepotInvestment(matched) {
  console.log('Matched Crossroads loading dock investment');
  console.table(matched.map(({ seed, nine, ten, dock }) => ({
    seed, dockCash: dock.cash.at(-1), ...comparePayback(nine, dock),
    dockVsTruck: dock.cash.at(-1) - ten.cash.at(-1), dockUseDays: dock.dockUseDays,
  })));
  const campaigns = { 'Keep nine trucks': 'nine', 'Buy a truck': 'ten', 'Build the loading dock': 'dock' };
  console.table(Object.entries(campaigns).map(([investment, key]) => {
    const runs = matched.map((row) => row[key]);
    const sum = (metric) => runs.reduce((total, run) => total + metric(run), 0);
    const mean = (metric) => Math.round(sum(metric) / runs.length * 10) / 10;
    return { investment, meanCash: mean((run) => run.cash.at(-1)), booked: sum((run) => run.booked),
      missed: sum((run) => run.missed), meanRegularFilled: mean((run) => run.regularFilled),
      meanRegularFillPct: mean((run) => run.regularFillRate), meanDockExtraPallets: mean((run) => run.dockExtraPallets),
      meanDockUseDays: mean((run) => run.dockUseDays) };
  }));
}
