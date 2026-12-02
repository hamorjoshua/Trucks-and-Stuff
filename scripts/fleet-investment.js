import assert from 'node:assert/strict';
import {
  LOADING_DOCK_COST, acceptContract, advanceDay, assignTrucks, buyLoadingDock, buyTruck, contractPallets, forecastDay,
  idleTrucks, newGame, setPriority, truckPrice,
} from '../src/sim.js';

const horizon = 60;
const bridge = 'crossroads-northmarket-materials';
const fair = 'cedar-lakeside';
export const contractLanes = [bridge, fair];
export const northFood = 'crossroads-northmarket-food';
export const capitalBudget = 2450;

function dispatchPlans(state, lanes) {
  const singles = lanes.map((lane) => assignTrucks(state, lane, 1));
  const plans = [state, ...singles];
  if (idleTrucks(state) >= 2) {
    for (const [index, single] of singles.entries()) {
      for (const second of lanes.slice(index + 1)) plans.push(assignTrucks(single, second, 1));
    }
  }
  return plans;
}

function onPace(state, report, order) {
  const tomorrow = contractPallets(report, order);
  if (order.kind === 'rush') return tomorrow >= order.quantity;
  return tomorrow * (order.dueDay - state.day) >= order.quantity - order.delivered;
}

function chooseBookings(state, offers, lanes, dayOptions) {
  const byBonus = [...offers].sort((a, b) => b.reward - a.reward);
  const candidates = byBonus.map((offer) => [offer]);
  if (offers.length === 2) candidates.unshift(offers);
  for (const candidate of candidates) {
    const booked = candidate.reduce((game, offer) => acceptContract(game, offer.id), state);
    const active = booked.contracts.filter(({ status }) => status === 'active');
    for (const plan of dispatchPlans(booked, lanes)) {
      const report = forecastDay(plan, dayOptions);
      if (active.every((order) => onPace(plan, report, order))) return candidate;
    }
  }
  return [];
}

export function runFleet(seed, investment, bookAll, { lanes = contractLanes, startingCash, secondDockDelay, choosePriority } = {}) {
  let state = newGame(0);
  if (seed !== undefined) state.seed = seed;
  if (startingCash !== undefined) state.cash = startingCash;
  const starting = state;
  const dayOptions = {};
  if (investment === 'truck') {
    state = buyTruck(state);
    assert.equal(state.trucks, starting.trucks + 1);
    assert.equal(state.cash, starting.cash - truckPrice(starting));
  } else if (investment === 'dock') {
    assert.equal(LOADING_DOCK_COST, truckPrice(starting), 'both investments use the same day-one budget');
    state = buyLoadingDock(state);
    assert.equal(state.loadingDock, true);
    assert.equal(state.cash, starting.cash - LOADING_DOCK_COST);
  } else if (investment === 'cold store' || investment === 'lossless store') {
    assert.ok(state.cash >= capitalBudget);
    state = { ...state, cash: state.cash - capitalBudget };
    dayOptions.depotFoodLossFactor = investment === 'cold store' ? 0.5 : 0;
  }
  if (startingCash === capitalBudget && investment !== 'hold') assert.equal(state.cash, 0);
  const cash = [state.cash]; // Index 0 is the close of day one, after the purchase decision.
  const orders = new Map();
  let unfilled = 0;
  let regularDemand = 0;
  let dockExtraPallets = 0;
  let dockUseDays = 0;
  let depotFoodSpoiled = 0;
  let firstAffordable;
  let dockPurchaseDay = null;
  const marketFilled = { northmarket: 0, lakeside: 0 };
  while (state.day < horizon) {
    // Record the decision point before booking or dispatch. A null delay marks the matched hold.
    if (secondDockDelay !== undefined && !state.loadingDock && state.cash >= LOADING_DOCK_COST) {
      firstAffordable ??= state;
      if (secondDockDelay !== null && state.day >= firstAffordable.day + secondDockDelay) {
        const built = buyLoadingDock(state);
        assert.equal(built.loadingDock, true);
        assert.equal(built.cash, state.cash - LOADING_DOCK_COST);
        assert.equal(built.trucks, state.trucks);
        dockPurchaseDay = state.day;
        cash[cash.length - 1] = built.cash;
        state = built;
      }
    }
    // Free the flexible trucks before comparing the same legal deployments for both fleets.
    if (choosePriority && state.priority) state = setPriority(state, null);
    for (const lane of lanes) {
      if (state.lanes[lane].trucks > starting.lanes[lane].trucks) state = assignTrucks(state, lane, -1);
    }
    const offers = state.offers.filter((offer) => ['rush', 'surplus'].includes(offer.kind) && offer.dueDay <= horizon);
    const choices = bookAll ? offers : chooseBookings(state, offers, lanes, dayOptions);
    for (const offer of choices) {
      state = acceptContract(state, offer.id);
      orders.set(offer.id, { due: offer.dueDay, completed: false });
    }
    let bestReport;
    let dispatch = state;
    for (const plan of dispatchPlans(state, lanes)) {
      const report = forecastDay(plan, dayOptions);
      if (!bestReport || report.profit > bestReport.profit) {
        dispatch = plan;
        bestReport = report;
      }
    }
    if (choosePriority && firstAffordable) dispatch = choosePriority(dispatch, bestReport);
    state = advanceDay(dispatch, dayOptions);
    cash.push(state.cash);
    unfilled += state.report.shortage.reduce((sum, item) => sum + item.quantity, 0);
    regularDemand += Object.values(state.report.demand).reduce((sum, market) => sum + market.food + market.materials, 0);
    for (const [market, demand] of Object.entries(state.report.demand)) {
      const delivered = state.report.marketDeliveries[market];
      marketFilled[market] += Math.min(demand.food, delivered.food) + Math.min(demand.materials, delivered.materials);
    }
    depotFoodSpoiled += state.report.depotFoodSpoiled;
    dockExtraPallets += state.report.dockExtraPallets;
    if (state.report.dockExtraPallets) dockUseDays++;
    for (const contract of state.contracts) {
      if (contract.resolvedDay === state.day) orders.get(contract.id).completed = contract.status === 'completed';
    }
  }
  const booked = [...orders.values()];
  assert.equal(marketFilled.northmarket + marketFilled.lakeside, regularDemand - unfilled);
  const pairs = [...new Set(booked.map((order) => order.due))].map((due) => booked.filter((order) => order.due === due));
  return { cash, missed: booked.filter((order) => !order.completed).length, booked: booked.length,
    bothBooked: pairs.filter((pair) => pair.length === 2).length,
    bothCompleted: pairs.filter((pair) => pair.length === 2 && pair.every((order) => order.completed)).length,
    unfilled, depotFoodSpoiled, regularFilled: regularDemand - unfilled, regularFillRate: (regularDemand - unfilled) / regularDemand * 100,
    dockExtraPallets, dockUseDays, firstAffordable, dockPurchaseDay, marketFilled,
    north: state.nodes.northmarket.reputation, lake: state.nodes.lakeside.reputation };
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

function comparePayback(baseline, investment, fromDay = 1) {
  const difference = investment.cash.slice(fromDay - 1).map((cash, i) => cash - baseline.cash[fromDay - 1 + i]);
  const first = difference.findIndex((value) => value >= 0);
  const lastBehind = difference.findLastIndex((value) => value < 0);
  return { gain: difference.at(-1), firstPaybackDay: first < 0 ? null : fromDay + first,
    lastingPaybackDay: lastBehind + 1 < difference.length ? fromDay + lastBehind + 1 : null };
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

export function compareColdStorage(seeds) {
  const investments = ['hold', 'truck', 'dock', 'cold store', 'lossless store'];
  for (const lanes of [contractLanes, [...contractLanes, northFood]]) {
    const campaigns = seeds.map((seed) => Object.fromEntries(investments.map((investment) =>
      [investment, runFleet(seed, investment, false, { lanes, startingCash: capitalBudget })])));
    console.log(`$2,450 opening budget · ${lanes.includes(northFood) ? 'bridge, fair and Northmarket food' : 'bridge and fair'}`);
    const rows = investments.map((investment) => {
      const runs = campaigns.map((campaign) => campaign[investment]);
      const sum = (read) => runs.reduce((total, run) => total + read(run), 0);
      const mean = (read) => Math.round(sum(read) / runs.length * 10) / 10;
      return { investment, meanCash: mean((run) => run.cash.at(-1)),
        regularServed: mean((run) => run.regularFilled), regularUnfilled: mean((run) => run.unfilled),
        regularFillPct: mean((run) => run.regularFillRate),
        depotFoodSpoiled: mean((run) => run.depotFoodSpoiled),
        completed: sum((run) => run.booked - run.missed), booked: sum((run) => run.booked),
        cashAboveHold: campaigns.filter((c) => c[investment].cash.at(-1) > c.hold.cash.at(-1)).length,
        lessCashThanTruck: campaigns.filter((c) => c[investment].cash.at(-1) < c.truck.cash.at(-1)).length,
        fewerUnfilledThanTruck: campaigns.filter((c) => c[investment].unfilled < c.truck.unfilled).length };
    });
    console.table(rows);
  }
}

export function compareSecondDock(seeds) {
  for (const lanes of [contractLanes, [...contractLanes, northFood]]) {
    const pairs = seeds.map((seed) => {
      const run = (secondDockDelay) => runFleet(seed, 'truck', false, { lanes, startingCash: capitalBudget, secondDockDelay });
      const hold = run(null);
      const now = run(0);
      const later = run(6);
      for (const purchase of [now, later]) {
        assert.deepEqual(purchase.firstAffordable, hold.firstAffordable);
        if (purchase.dockPurchaseDay !== null) {
          const index = purchase.dockPurchaseDay - 1;
          assert.deepEqual(purchase.cash.slice(0, index), hold.cash.slice(0, index));
          assert.equal(purchase.cash[index], hold.cash[index] - LOADING_DOCK_COST);
        }
      }
      return { seed: seed ?? 'Opening', hold, now, later };
    });

    console.log(`Dock after the tenth truck · ${lanes.includes(northFood) ? 'bridge, fair and Northmarket food' : 'bridge and fair'}`);
    const timings = [];
    for (const { seed, hold, now, later } of pairs) {
      for (const [rule, run] of [['Buy now', now], ['Wait six days', later]]) {
        const paid = run.dockPurchaseDay;
        const payback = paid === null ? { gain: 0, firstPaybackDay: null, lastingPaybackDay: null } : comparePayback(hold, run, paid);
        timings.push({ seed, rule, affordable: hold.firstAffordable?.day ?? null, bought: paid, ...payback });
      }
    }
    console.table(timings);
    console.table(['hold', 'now', 'later'].map((rule) => {
      const sum = (read) => pairs.reduce((total, pair) => total + read(pair[rule]), 0);
      const mean = (read) => Math.round(sum(read) / pairs.length * 10) / 10;
      return { rule, finalCash: mean((run) => run.cash.at(-1)),
        aheadOfHold: pairs.filter((p) => p[rule].cash.at(-1) > p.hold.cash.at(-1)).length,
        northRegular: mean((run) => run.marketFilled.northmarket), lakeRegular: mean((run) => run.marketFilled.lakeside),
        regularUnfilled: mean((run) => run.unfilled), regularFillPct: mean((run) => run.regularFillRate),
        completed: sum((run) => run.booked - run.missed), booked: sum((run) => run.booked),
        bothCompleted: sum((run) => run.bothCompleted), bothBooked: sum((run) => run.bothBooked) };
    }));
  }
}
