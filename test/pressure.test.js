import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceDay, forecastWeek, buyTruck, newGame, signFairhaven, openSite, moveTruck, roster, forecastDay, catchUp, OFFLINE_LIMIT } from '../src/sim.js';
import { overhaulTruck, wearKm } from '../src/upkeep.js';

import { daysUntilTransfer } from '../src/rival.js';

function until(state, day) {
  while (state.day < day) state = advanceDay(state);
  return state;
}

test('regular receipts fund a real alternate route; declining business closes it again', () => {
  const base = until(newGame(0), 18);
  base.disruptions = [{ kind: 'bridge', start: 19, end: 23 }];
  base.nodes.lakeside.tideway.food.allotment = 6;
  base.tidewayBase = 24;
  function drive(average, size) {
    return advanceDay({ ...base, tidewayBase: size, tidewayLoads: Array.from({ length: 5 }, () => ({
      base: size, carried: average, missed: [], byMarket: { northmarket: average },
    })) }, { projectedWeather: 'clear', announce: false });
  }
  const small = drive(0, 24), large = drive(12, 24), shrinking = drive(5, 30);
  const load = s => s.report.rival.routes.find(r => r.market === 'lakeside' && r.cargo === 'food');
  assert.equal(load(small).delivered, 0);
  assert.equal(large.report.rival.capacity, 30);
  assert.equal(load(large).lane, 'cedar-lakeside');
  assert.ok(load(large).delivered > 0);
  assert.equal(shrinking.report.rival.capacity, 24);
  assert.equal(load(shrinking).delivered, 0);
  assert.ok(large.report.events.some(e => e.title.includes('six daily spaces') && e.detail.includes('northmarket')));
});

test('otherwise identical missed shipments transfer later when Tideway has missed other customers', () => {
  let base = until(newGame(0), 18);
  base = moveTruck(base, roster(base, 'crossroads-northmarket-food')[0].id, 'idle');
  Object.assign(base.nodes.northmarket.tideway.food, { misses: 2, allotment: 0 });
  base.nodes.northmarket.reputation = 40;
  base.disruptions = [];
  const run = missed => advanceDay({ ...base, tidewayLoads: [1,2].map(() => ({ carried: 2, missed, base: 24 })) },
    { projectedWeather: 'clear', announce: false });
  assert.equal(run([]).nodes.northmarket.tideway.food.allotment, 6);
  const wary = run(['lakeside']);
  assert.equal(wary.nodes.northmarket.tideway.food.allotment, 0);
  assert.ok(wary.report.events.some(e => e.title.includes('defers')));
});

test('transfer countdown reaches the day the customer shifts freight', () => {
  for (const [reputation, wary, remaining] of [[40, false, 2], [90, false, 4], [40, true, 5]]) {
    let state = until(newGame(0), 18);
    for (const truck of roster(state, 'crossroads-northmarket-food')) {
      state = moveTruck(state, truck.id, 'idle');
    }
    state.nodes.northmarket.reputation = reputation;
    Object.assign(state.nodes.northmarket.tideway.food, { misses: 1, allotment: 0 });
    state.tidewayLoads = wary ? [1, 2].map(() => ({carried: 0, base: 24, missed: ['lakeside']})) : [];
    state.disruptions = wary ? [{kind: 'bridge', start: state.day, end: state.day + remaining}] : [];
    if (wary) state.nodes.lakeside.tideway.food.allotment = 6;
    const route = () => state.report.rival.routes.find(r => r.market === 'northmarket' && r.cargo === 'food');
    const snapshot = structuredClone(state);
    const days = daysUntilTransfer(state, route());
    assert.equal(days, remaining);
    assert.deepEqual(state, snapshot);
    assert.equal(daysUntilTransfer(state, { ...route(), closed: true }), null);
    const expected = state.day + days;
    while (state.day < expected) {
      assert.equal(daysUntilTransfer(state, route()), expected - state.day);
      state = advanceDay(state, { projectedWeather: 'clear', announce: false });
      assert.equal(route().change, state.day === expected ? 6 : 0);
    }
  }
});

test('workshop timing reverses the seven-day cash result for the same working truck', () => {
  let state = until({ ...newGame(0), seed: 1 }, 8);
  state = signFairhaven(state, 'idle');
  for (const day of [32, 39]) {
    state = until(state, day);
    const plan = overhaulTruck(state, 5);
    assert.equal(plan.cash, state.cash - 900);
    assert.deepEqual(advanceDay(plan).report.shipments, forecastDay(plan).shipments);
    const next = advanceDay(plan);
    assert.ok(next.report.shop.some(t => t.id === 5 && t.job === 'overhaul'));
    assert.equal(wearKm(next.fleet.find(t => t.id === 5)), 0);
    assert.equal(overhaulTruck(plan, 5), plan);
    const away = catchUp(plan, plan.savedAt + OFFLINE_LIMIT * 2);
    assert.ok(away.away.capped);
    assert.deepEqual(away.state.fleet, plan.fleet);
    assert.deepEqual(away.state.tidewayLoads, plan.tidewayLoads);
    const gain = until(plan, day + 7).cash - until(state, day + 7).cash;
    assert.ok(day === 32 ? gain < 0 : gain > 0);
  }
  let breakdown;
  while (state.day < 60 && !breakdown) {
    state = advanceDay(state);
    breakdown = state.report.events.find(e => e.title.includes('broke down'));
  }
  assert.ok(breakdown?.detail.includes('two operating days'));
  const id = Number(breakdown.title.match(/#(\d+)/)[1]);
  for (let i = 0; i < 2; i++) {
    state = advanceDay(state);
    assert.ok(state.report.shop.some(t => t.id === id && t.job === 'breakdown repair'));
    assert.ok(Object.values(state.report.lanes).every(lane => !lane.drivers.includes(id)));
  }
});

test('quarry judges actual materials service as well as collections; legacy invitations remain valid', () => {
  const opening = { ...newGame(0), priority: 'steelworks-crossroads' };
  const neglect = moveTruck(opening, 8, 'crossroads-northmarket-materials');
  assert.ok(until(neglect, 17).growth.mill >= 230);
  assert.ok(until(opening, 17).growth.mill >= 230);
  const neglected = until(neglect, 60);
  assert.equal(neglected.growth.offers.quarry, undefined);
  assert.equal(until(opening, 22).growth.offers.quarry, 22);
  const invitedSave = { ...neglected, growth: { ...neglected.growth, offers: { quarry: 20 } } };
  assert.ok(openSite(invitedSave, 'quarry', 8).nodes.quarry);
});

test('a trusted expanded network draws larger standing orders and new bookings in live play', () => {
  let state = { ...newGame(0), seed: 2 };
  const large = [];
  while (state.day < 60) {
    if (state.growth.offers.westbank && !state.nodes.westbank) state = openSite(state, 'westbank', 9, true);
    if (state.nodes.westbank && !state.nodes.quarry && state.growth.offers.quarry) {
      state = openSite(state, 'quarry', roster(state, 'crossroads-lakeside-materials')[0].id);
    }
    const worn = state.fleet.find(t => wearKm(t) >= 5300 && !t.shopDays);
    if (worn && state.cash > 4000) state = overhaulTruck(state, worn.id);
    state = advanceDay(state);
    if (state.day <= 15) assert.ok(state.offers.every(o => !o.regional));
    if (state.day > 40) large.push(...state.offers.filter(o => o.regional));
  }
  assert.ok(large.some(o => o.kind === 'rush' && o.quantity === 26 && o.reward === 365));
});

test('an expanded carrier can bid at the Lakeside beam site that its original fleet skips', () => {
  const base = until(newGame(0), 19);
  base.offers = [];
  base.nodes.northmarket.reputation = 35;
  base.nodes.lakeside.reputation = 75;
  base.dispatchHistory = base.dispatchHistory.map(day => ({ ...day, lanes: {
    ...day.lanes, 'crossroads-lakeside-materials': { quantity: 12 },
  } }));
  base.disruptions = [];
  const compare = carried => forecastDay({ ...base, tidewayBase: 24,
    tidewayLoads: Array.from({ length: 5 }, () => ({ carried, missed: [], base: 24 })) });
  const original = compare(0), expanded = compare(12);
  assert.ok(original.beams.lakeside.ordered);
  assert.equal(original.beams.lakeside.rival, undefined);
  assert.equal(expanded.beams.lakeside.rival, 1);
});

test('forecast odds are blind to live breakdown rolls, but known repairs appear on their booked days', () => {
  const state = newGame(0);
  const truck = roster(state, 'crossroads-northmarket-food')[0];
  truck.wear = 7100;
  state.priority = 'crossroads-northmarket-food';
  state.serviceDue = 0;
  state.nodes.crossroads.stock.food = 50;
  const fail = { ...state, breakdownSeed: 0 };
  const pass = { ...state, breakdownSeed: 1000 };
  const before = structuredClone(fail);
  const forecast = forecastDay(fail);
  assert.equal(forecast.breakdownRisks[truck.id], 0.35);
  assert.deepEqual(forecast, forecastDay(pass));
  const week = forecastWeek(fail);
  assert.deepEqual(week, forecastWeek(pass));
  assert.deepEqual(fail, before);
  assert.ok(Math.abs(week[0].breakdownRisks[truck.id] - 0.35) < 1e-9);
  assert.ok(week.every(day => day.shop.every(t => t.job !== 'breakdown repair')));
  const broken = advanceDay(fail), safe = advanceDay(pass);
  assert.equal(broken.fleet.find(t => t.id === truck.id).shopDays, 2);
  assert.ok(!safe.fleet.find(t => t.id === truck.id).shopDays);
  assert.equal(forecast.service - safe.report.service, Math.round(0.35 * 1350));
  assert.deepEqual(broken.report.shipments, safe.report.shipments);
  const booked = forecastWeek(broken).map(day => day.shop.filter(t => t.id === truck.id && t.job === 'breakdown repair'));
  for (const repairs of booked.slice(0, 2)) assert.equal(repairs.reduce((sum, t) => sum + t.chance, 0), 1);
  assert.ok(booked.slice(2).every(repairs => repairs.length === 0));
});

test('used starting trucks reach risk at different times and a newly purchased truck starts fresh', () => {
  let state = newGame(0);
  assert.equal(new Set(state.fleet.map(wearKm)).size, state.fleet.length);
  assert.equal(wearKm(buyTruck({ ...state, cash: 9999 }).fleet.at(-1)), 0);
  const crossed = new Map();
  while (state.day < 65) {
    state = advanceDay(state);
    for (const t of state.fleet) if (wearKm(t) >= 5400 && !crossed.has(t.id)) crossed.set(t.id, state.day);
  }
  assert.equal(crossed.size, state.fleet.length);
  assert.ok(Math.max(...crossed.values()) - Math.min(...crossed.values()) >= 25);
});
