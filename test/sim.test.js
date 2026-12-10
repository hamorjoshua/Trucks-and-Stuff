import test from 'node:test';
import assert from 'node:assert/strict';
import { toggleTrial } from '../src/rival.js';

import {
  AWAY_BLOCK_MS, OFFLINE_LIMIT, LANES, LOADING_DOCK_COST, LOADING_DOCK_PALLETS, newGame, forecastDay, advanceDay,
  idleTrucks, assignTrucks, buyLoadingDock, buyTruck, setPriority, acceptContract, contractPallets, truckPrice,
  migrateFleet, moveTruck, roster, truckLane, STEEL_PER_BEAM, buyReliefFood, reliefLot, catchUp, seasonalChange, forecastWeek, regularPallets, projectedProgress, signFairhaven, FAIRHAVEN_DAY, FAIRHAVEN_COST,
} from '../src/sim.js';

const NORTH_FOOD = 'crossroads-northmarket-food';
const LAKE_FOOD = 'crossroads-lakeside-food';
const BYPASS = 'cedar-lakeside';
const cargoHeld = (state, cargo) => Object.values(state.nodes).reduce((sum, node) => sum + node.stock[cargo], 0);
const until = (state, day) => {
  while (state.day < day) state = advanceDay(state);
  return state;
};

test('the opening map reflects actual dispatches and the next forecast is read-only and exact', () => {
  const active = newGame(0);
  const original = structuredClone(active);
  assert.equal(active.day, 1);
  assert.ok(active.report.shipments.length > 3);
  assert.ok(active.report.marketDeliveries.northmarket.food < active.report.demand.northmarket.food);
  assert.equal(idleTrucks(active), 1);
  assert.deepEqual(forecastDay(active), advanceDay(active).report);
  assert.deepEqual(active, original);
});

test('a priority preview matches regular market deliveries, profit and settled contract progress', () => {
  let state = until(newGame(0), 4);
  for (const offer of state.offers) state = acceptContract(state, offer.id);
  state = assignTrucks(state, 'crossroads-northmarket-materials', 1);
  const snapshot = structuredClone(state);
  const lakeMaterials = 'crossroads-lakeside-materials';
  const switched = setPriority(state, lakeMaterials);
  const ordinary = forecastDay(state);
  const proposed = forecastDay(switched);
  const bridge = state.contracts.find(({ kind }) => kind === 'rush');
  assert.deepEqual([regularPallets(ordinary, 'lakeside'), regularPallets(proposed, 'lakeside')], [13, 17]);
  assert.deepEqual([projectedProgress(ordinary, bridge), projectedProgress(proposed, bridge)], [22, 18]);
  assert.deepEqual(forecastDay(setPriority(switched, lakeMaterials)), ordinary);
  const actual = advanceDay(switched);
  assert.equal(actual.cash - state.cash, proposed.profit);
  for (const [market, demand] of Object.entries(actual.report.demand)) {
    const missed = actual.report.shortage.filter(({ nodeId }) => nodeId === market).reduce((sum, item) => sum + item.quantity, 0);
    assert.equal(regularPallets(proposed, market), demand.food + demand.materials - missed);
  }
  for (const order of state.contracts) {
    assert.equal(projectedProgress(proposed, order), actual.contracts.find(({ id }) => id === order.id).delivered);
  }
  assert.deepEqual(state, snapshot);
});

test('trucks, pallets, and daily accounts balance through shocks and service', () => {
  let state = newGame(0);
  const conditions = new Set();
  let serviceObserved = false;

  for (let index = 0; index < 65; index++) {
    const previous = state;
    state = advanceDay(previous);
    const { report } = state;
    const dispatched = report.shipments.reduce((sum, shipment) => sum + shipment.trucks, 0);

    conditions.add(report.weather);
    serviceObserved ||= report.inService > 0;
    assert.ok(dispatched + report.inService <= state.trucks);
    for (const lane of LANES) assert.ok(report.lanes[lane.id].dispatched <= state.lanes[lane.id].trucks);
    for (const cargo of ['food', 'materials']) {
      assert.equal(cargoHeld(previous, cargo) + report.produced[cargo] - report.delivered[cargo] - report.spoiled[cargo], cargoHeld(state, cargo));
    }
    assert.equal(report.profit, report.revenue - report.fuel - report.service + report.contracts);
    assert.equal(state.cash, previous.cash + report.profit);
    assert.ok(report.fillRate > 0 && report.fillRate <= 100);
  }

  assert.ok(conditions.size >= 4);
  assert.ok(serviceObserved);
  assert.ok(state.history.length <= 64);
});

test('depot cooling preserves only stored food after dispatch in ordinary weather and heatwaves', () => {
  let state = newGame(0);
  const seen = new Set();
  for (let day = 0; day < 60; day++) {
    const ordinary = advanceDay(state);
    const stored = ordinary.nodes.crossroads.stock.food + ordinary.report.depotFoodSpoiled;
    const rate = ordinary.weather === 'heatwave' ? 0.21 : 0.08;
    assert.equal(ordinary.report.depotFoodSpoiled, Math.floor(stored * rate));
    for (const factor of [0.5, 0]) {
      const options = { depotFoodLossFactor: factor };
      const cooled = advanceDay(state, options);
      const expectedWaste = Math.floor(stored * rate * factor);
      assert.equal(cooled.report.depotFoodSpoiled, expectedWaste);
      assert.equal(cooled.nodes.crossroads.stock.food, stored - expectedWaste);
      const saved = ordinary.report.depotFoodSpoiled - expectedWaste;
      assert.equal(cooled.report.spoiled.food, ordinary.report.spoiled.food - saved);
      assert.equal(cargoHeld(cooled, 'food'), cargoHeld(ordinary, 'food') + saved);
      assert.equal(cooled.seed, ordinary.seed);
      assert.equal(cooled.cash, ordinary.cash);
      assert.deepEqual(cooled.report.shipments, ordinary.report.shipments);
      assert.deepEqual(forecastDay(state, options).spoiled, cooled.report.spoiled);
      if (saved > 0) seen.add(ordinary.weather === 'heatwave' ? 'heatwave' : 'ordinary');
    }
    state = ordinary;
  }
  assert.deepEqual(seen, new Set(['ordinary', 'heatwave']));
  assert.throws(() => advanceDay(state, { depotFoodLossFactor: -1 }), RangeError);
});

test('assignment, routing priority, and a direct bypass change the distribution', () => {
  const initial = newGame(0);
  const withSpare = assignTrucks(initial, NORTH_FOOD, 1);
  assert.equal(idleTrucks(withSpare), 0);
  assert.equal(assignTrucks(withSpare, LAKE_FOOD, 1), withSpare);
  assert.equal(assignTrucks(initial, BYPASS, -1), initial);
  assert.ok(forecastDay(withSpare).marketDeliveries.northmarket.food > forecastDay(initial).marketDeliveries.northmarket.food);
  const purchased = buyTruck(withSpare);
  assert.equal(purchased.trucks, initial.trucks + 1);
  assert.equal(purchased.cash, initial.cash - truckPrice(initial));
  assert.equal(idleTrucks(purchased), 1);

  const withBypass = assignTrucks(assignTrucks(withSpare, LAKE_FOOD, -1), BYPASS, 1);
  const expected = forecastDay(withBypass);
  assert.ok(expected.lanes[BYPASS].quantity > 0);
  assert.equal(expected.lanes[LAKE_FOOD].quantity, 0);
  assert.ok(expected.lanes[BYPASS].fuel > forecastDay(initial).lanes[LAKE_FOOD].fuel);

  const lowStock = structuredClone(withSpare);
  lowStock.nodes.crossroads.stock.food = 10;
  const defaultSchedule = forecastDay(lowStock);
  const prioritizeLakeside = forecastDay(setPriority(lowStock, LAKE_FOOD));
  assert.equal(defaultSchedule.marketDeliveries.northmarket.food, 10);
  assert.equal(defaultSchedule.marketDeliveries.lakeside.food, 0);
  assert.equal(prioritizeLakeside.marketDeliveries.northmarket.food, 0);
  assert.equal(prioritizeLakeside.marketDeliveries.lakeside.food, 10);
  assert.ok(prioritizeLakeside.lanes['cedar-crossroads'].quantity > 0);
});

test('the loading dock uses the first truck budget and boosts only existing Crossroads departures', () => {
  const initial = assignTrucks(JSON.parse(JSON.stringify(newGame(0))), BYPASS, 1);
  const base = forecastDay(initial);
  assert.equal(LOADING_DOCK_COST, truckPrice(initial));
  const shortOnCash = { ...initial, cash: LOADING_DOCK_COST - 1 };
  assert.equal(buyLoadingDock(shortOnCash), shortOnCash);

  const purchased = buyLoadingDock(initial);
  assert.equal(purchased.cash, initial.cash - LOADING_DOCK_COST);
  assert.equal(purchased.trucks, initial.trucks);
  assert.equal(purchased.lanes, initial.lanes);
  assert.equal(buyLoadingDock(purchased), purchased);

  const restored = JSON.parse(JSON.stringify(purchased));
  const upgraded = forecastDay(restored);
  for (const lane of LANES) {
    const gain = lane.from === 'crossroads' ? initial.lanes[lane.id].trucks * LOADING_DOCK_PALLETS : 0;
    assert.equal(upgraded.lanes[lane.id].capacity, base.lanes[lane.id].capacity + gain, lane.id);
  }
  assert.equal(upgraded.marketDeliveries.northmarket.food, base.marketDeliveries.northmarket.food + LOADING_DOCK_PALLETS);
  assert.ok(upgraded.dockExtraPallets > 0);
  assert.equal(upgraded.lanes[NORTH_FOOD].fuel, base.lanes[NORTH_FOOD].fuel);
  const next = advanceDay(restored);
  assert.deepEqual(next.report, upgraded);
  assert.equal(next.cash, initial.cash - LOADING_DOCK_COST + upgraded.profit);
  for (const cargo of ['food', 'materials']) {
    assert.equal(cargoHeld(restored, cargo) + upgraded.produced[cargo] - upgraded.delivered[cargo] -
      upgraded.spoiled[cargo], cargoHeld(next, cargo));
  }
});

test('a loading dock remains bounded by available trucks, stock, and customer orders', () => {
  const upgraded = buyLoadingDock(newGame(0));
  upgraded.nodes.crossroads.stock.food = 1;
  const lowStock = forecastDay(upgraded);
  assert.equal(lowStock.marketDeliveries.northmarket.food, 1);
  assert.equal(lowStock.marketDeliveries.lakeside.food, 0);
  assert.ok(lowStock.marketDeliveries.lakeside.materials <= lowStock.demand.lakeside.materials);

  const serviced = forecastDay({ ...upgraded, serviceDue: upgraded.trucks });
  assert.equal(serviced.dockExtraPallets, 0);
  assert.equal(serviced.lanes[NORTH_FOOD].capacity, 0);
  assert.equal(serviced.shipments.length, 0);
});

test('contract cargo must arrive after acceptance and by the deadline', () => {
  const initial = newGame(0);
  const offer = initial.offers.find(({ nodeId }) => nodeId === 'northmarket');
  const accepted = acceptContract(initial, offer.id);

  assert.equal(accepted.contracts[0].delivered, 0);
  assert.equal(acceptContract(accepted, offer.id), accepted);

  const failed = until(accepted, offer.dueDay);
  assert.equal(failed.contracts[0].status, 'failed');
  assert.equal(failed.report.contracts, -offer.penalty);
  assert.ok(failed.nodes.northmarket.reputation < until(initial, offer.dueDay).nodes.northmarket.reputation);
  const configured = assignTrucks(accepted, NORTH_FOOD, 1);
  const delivered = until(configured, offer.dueDay);
  assert.equal(delivered.contracts[0].status, 'completed');
  assert.equal(delivered.contracts[0].delivered, offer.quantity);
  assert.equal(delivered.report.contracts, offer.reward);
  assert.equal(advanceDay(delivered).report.contracts, 0);

  const late = until(initial, offer.expiresDay + 1);
  assert.equal(acceptContract(late, offer.id), late);
});

test('away work transfers stock without using the live clock or advancing commercial operations', () => {
  const opening = newGame(0);
  assert.equal(opening.awayEnabled, true);
  const initial = { ...acceptContract(opening, opening.offers[0].id), speed: 0, liveRate: 10, elapsed: 30 };
  const paused = catchUp(initial, AWAY_BLOCK_MS);
  const running = catchUp({ ...initial, speed: 10 }, AWAY_BLOCK_MS);

  assert.equal(paused.away.blocks, 1);
  assert.ok(paused.away.moved.food > 0);
  assert.deepEqual(paused.away, running.away);
  assert.equal(paused.state.elapsed, 30);
  assert.equal(paused.state.speed, 0);
  assert.equal(paused.state.liveRate, 10);
  for (const field of ['day', 'seed', 'cash', 'weather', 'history', 'report', 'contracts', 'offers', 'odometer', 'serviceDue']) {
    assert.deepEqual(paused.state[field], initial[field], field);
  }
  for (const cargo of ['food', 'materials']) {
    assert.equal(cargoHeld(paused.state, cargo), cargoHeld(initial, cargo));
    assert.equal(paused.state.nodes.crossroads.stock[cargo] - initial.nodes.crossroads.stock[cargo], paused.away.moved[cargo]);
  }
  assert.equal(catchUp(paused.state, AWAY_BLOCK_MS).away.blocks, 0);
});

test('only enabled time earns a batch, including partial intervals across absences', () => {
  const initial = newGame(0);
  const first = catchUp(initial, 120_000);
  assert.equal(first.away.blocks, 0);
  assert.equal(first.state.awayElapsed, 120_000);
  const disabled = catchUp({ ...first.state, awayEnabled: false }, 1_000_000);
  assert.equal(disabled.away.blocks, 0);
  assert.equal(disabled.state.awayElapsed, 120_000);

  const second = catchUp({ ...disabled.state, awayEnabled: true }, 1_200_000);
  assert.equal(second.away.blocks, 1);
  assert.equal(second.state.awayElapsed, 20_000);
  assert.deepEqual(second.state.nodes, catchUp(initial, 320_000).state.nodes);
});

test('older saves migrate their pause setting and each absence starts with the same eight-hour cap', () => {
  const { awayEnabled, awayElapsed, liveRate, ...old } = newGame(0);
  const stopped = catchUp({ ...old, speed: 0 }, OFFLINE_LIMIT * 2);
  assert.equal(stopped.state.awayEnabled, false);
  assert.equal(stopped.away.blocks, 0);
  assert.equal(stopped.away.capped, false);
  const running = catchUp({ ...old, speed: 4 }, OFFLINE_LIMIT * 2);
  assert.equal(running.state.awayEnabled, true);
  assert.equal(running.state.liveRate, 4);
  assert.equal(running.away.blocks, OFFLINE_LIMIT / AWAY_BLOCK_MS);
  assert.equal(running.away.capped, true);
  assert.equal(running.state.awayElapsed, 0);
  assert.equal(catchUp(running.state, OFFLINE_LIMIT * 2).away.blocks, 0);
});

test('consolidation is bounded by the allocated depot lanes, supplier stock, and storage capacity', () => {
  let initial = newGame(0);
  initial.nodes.crossroads.stock.food = 66;
  initial.nodes.crossroads.stock.materials = 88;
  initial.nodes.cedar.stock.food = 12;
  initial = assignTrucks(assignTrucks(initial, 'cedar-crossroads', -1), 'cedar-crossroads', -1);
  const blocked = catchUp(initial, AWAY_BLOCK_MS);
  assert.deepEqual(blocked.away.moved, { food: 0, materials: 0 });

  const assigned = assignTrucks(initial, 'cedar-crossroads', 1);
  const moved = catchUp(assigned, AWAY_BLOCK_MS);
  assert.deepEqual(moved.away.moved, { food: 1, materials: 0 });
  assert.equal(moved.state.nodes.crossroads.stock.food, 67);
  assert.equal(moved.state.nodes.cedar.stock.food, 11);
  assert.equal(assigned.nodes.cedar.stock.food, 12);
});

test('the Lakeside fair takes only excess food, with normal market service and physical freight accounted separately', () => {
  const offering = until(newGame(0), 4);
  const offer = offering.offers.find(({ kind }) => kind === 'surplus');
  const contracted = acceptContract(offering, offer.id);
  const equipped = buyTruck(contracted, 'refrigerated');
  let state = moveTruck(equipped, equipped.fleet.at(-1).id, BYPASS);
  let extras = 0;
  while (state.day < offer.dueDay) {
    const previous = state;
    const forecast = forecastDay(previous);
    state = advanceDay(previous);
    assert.deepEqual(state.report, forecast);
    const { demand, delivered, produced, spoiled, marketDeliveries, fillRate } = forecast;
    const extra = Math.max(0, marketDeliveries.lakeside.food - demand.lakeside.food);
    extras += extra;
    assert.equal(contractPallets(forecast, offer), extra);
    assert.ok(extras <= offer.quantity);
    assert.equal(state.contracts[0].delivered, extras);
    assert.equal(cargoHeld(previous, 'food') + produced.food - delivered.food - spoiled.food, cargoHeld(state, 'food'));
    const orders = Object.values(demand).reduce((sum, m) => sum + m.food + m.materials, 0);
    assert.equal(fillRate, Math.round(100 * (delivered.food + delivered.materials - extra) / orders));
  }
  assert.equal(extras, offer.quantity);
  assert.equal(state.contracts[0].status, 'completed');
  assert.equal(until(contracted, offer.dueDay).contracts[0].status, 'failed');
  const after = advanceDay(state);
  assert.equal(contractPallets(after.report, offer), 0);
  assert.equal(after.report.contracts, 0);
});

test('older fair-date offers without a kind keep their original delivery terms', () => {
  const state = until(newGame(0), 4);
  const legacy = state.offers.find(({ kind }) => kind === 'surplus');
  delete legacy.kind;
  legacy.quantity = 29;
  const accepted = acceptContract(state, legacy.id);
  const next = advanceDay(accepted);
  assert.equal(next.contracts[0].delivered, next.report.marketDeliveries.lakeside.food);
  assert.ok(next.contracts[0].delivered > 0);
});

test('the bridge crew books one full day and competes with the fair for the spare', () => {
  const dayFour = until(newGame(0), 4);
  const rush = dayFour.offers.find(({ kind }) => kind === 'rush');
  const fair = dayFour.offers.find(({ kind }) => kind === 'surplus');
  assert.equal(rush.dueDay, fair.dueDay);
  const booked = acceptContract(acceptContract(dayFour, fair.id), rush.id);
  const lane = 'crossroads-northmarket-materials';
  const bridge = assignTrucks(booked, lane, 1);
  assert.equal(assignTrucks(bridge, BYPASS, 1), bridge);
  const fairDispatch = forecastDay(assignTrucks(booked, BYPASS, 1));
  const bridgeDispatch = forecastDay(bridge);
  assert.ok(contractPallets(fairDispatch, fair) > contractPallets(bridgeDispatch, fair));
  assert.ok(contractPallets(fairDispatch, rush) < rush.quantity);
  assert.equal(contractPallets(bridgeDispatch, rush), rush.quantity);
  assert.ok(bridgeDispatch.fillRate <= 100);
  const delivered = advanceDay(bridge);
  assert.deepEqual(delivered.report, bridgeDispatch);
  const controlled = advanceDay({ ...bridge, contracts: bridge.contracts.map((c) => ({ ...c, reputationReward: 0 })) });
  assert.equal(delivered.nodes.northmarket.reputation, controlled.nodes.northmarket.reputation + 6);
  assert.equal(delivered.contracts.find(({ id }) => id === rush.id).status, 'completed');
  assert.equal(delivered.report.contracts, rush.reward);
  assert.equal(advanceDay(delivered).report.contracts, 0);
});

test('bridge progress retains only the best day across reloads and the final day can fulfill it', () => {
  const opening = until(newGame(0), 4);
  const offer = opening.offers.find(({ kind }) => kind === 'rush');
  const partial = until(acceptContract(opening, offer.id), offer.dueDay - 1);
  assert.equal(partial.contracts[0].delivered, 18);
  assert.equal(partial.contracts[0].status, 'active');
  const restored = JSON.parse(JSON.stringify(partial));
  const missed = advanceDay(restored);
  assert.equal(missed.contracts[0].status, 'failed');
  assert.equal(missed.contracts[0].delivered, Math.max(partial.contracts[0].delivered, contractPallets(missed.report, offer)));
  assert.equal(missed.report.contracts, -offer.penalty);
  const saved = advanceDay(assignTrucks(restored, 'crossroads-northmarket-materials', 1));
  assert.equal(saved.contracts[0].status, 'completed');
  assert.equal(saved.report.contracts, offer.reward);
});

test('saved standard Northmarket materials orders keep their cumulative delivery and bonus', () => {
  const opening = until(newGame(0), 4);
  const legacy = opening.offers.find(({ kind }) => kind === 'rush');
  Object.assign(legacy, { kind: 'standard', quantity: 39, reward: 543, penalty: 276 });
  delete legacy.reputationReward;
  const accepted = acceptContract(opening, legacy.id);
  assert.ok(until(accepted, 6).contracts[0].delivered > 14);
  const final = until(accepted, 7);
  assert.equal(final.contracts[0].status, 'completed');
  assert.equal(final.report.contracts, 543);
});

test('signing Fairhaven reallocates one real truck and previews the following operating day', () => {
  const early = newGame(0);
  assert.equal(signFairhaven(early, 'idle'), early);
  const eligible = until(early, FAIRHAVEN_DAY);
  const full = assignTrucks(eligible, NORTH_FOOD, 1);
  assert.equal(signFairhaven(full, 'idle'), full);
  const poor = { ...full, cash: FAIRHAVEN_COST - 1 };
  assert.equal(signFairhaven(poor, NORTH_FOOD), poor);
  assert.equal(signFairhaven(full, BYPASS), full);
  const opening = structuredClone(full);
  const signed = signFairhaven(full, NORTH_FOOD);
  assert.deepEqual(full, opening);
  assert.equal(signed.cash, full.cash - FAIRHAVEN_COST);
  assert.equal(signed.trucks, full.trucks);
  assert.equal(signed.lanes[NORTH_FOOD].trucks, full.lanes[NORTH_FOOD].trucks - 1);
  assert.equal(idleTrucks(signed), 0);
  assert.equal(signFairhaven(signed, NORTH_FOOD), signed);
  const forecast = forecastDay(signed);
  const actual = advanceDay(JSON.parse(JSON.stringify(signed)));
  assert.deepEqual(actual.report, forecast);
  assert.equal(forecast.demand.fairhaven.materials, 0);
  const shipment = actual.report.shipments.find(s => s.to === 'fairhaven');
  assert.equal(shipment.from, 'cedar');
  assert.equal(shipment.quantity, actual.report.marketDeliveries.fairhaven.food);
  assert.equal(cargoHeld(signed, 'food') + forecast.produced.food,
    cargoHeld(actual, 'food') + forecast.delivered.food + forecast.spoiled.food);
  const idle = signFairhaven(eligible, 'idle');
  assert.equal(idle.lanes[NORTH_FOOD].trucks, eligible.lanes[NORTH_FOOD].trucks);
});

test('rolling market records contain every regular shortfall and actual opening and closing confidence', () => {
  let state = until(newGame(0), FAIRHAVEN_DAY);
  delete state.marketHistory;
  state = signFairhaven(state, 'idle');
  for (let i = 0; i < 10; i++) {
    const next = advanceDay(state);
    for (const id of Object.keys(next.report.demand)) {
      const missed = next.report.shortage.filter(s => s.nodeId === id).reduce((sum, s) => sum + s.quantity, 0);
      const entries = next.marketHistory[id];
      assert.equal(entries.length, Math.min(7, i + 1));
      const entry = entries.at(-1);
      assert.deepEqual(entry.demand, next.report.demand[id]);
      assert.equal(entry.missed, missed);
      assert.equal(entry.day, next.day);
      assert.equal(entry.before, state.nodes[id].reputation);
      assert.equal(entry.after, next.nodes[id].reputation);
      const bidCost = next.report.rival?.specials.find(s => s.market === id)?.cost ?? 0;
      assert.equal(entry.before + entry.serviceChange - bidCost, entry.after);
    }
    state = next;
  }
  assert.deepEqual(catchUp(state, state.savedAt + AWAY_BLOCK_MS).state.marketHistory, state.marketHistory);
});

test('a named shop slot comes from spares, the selected lane, then longest remaining routes', () => {
  const eligible = until(newGame(0), FAIRHAVEN_DAY);
  const signed = { ...signFairhaven(eligible, 'idle'), serviceLane: NORTH_FOOD, serviceDue: 1 };
  const report = forecastDay(setPriority(signed, NORTH_FOOD));
  assert.deepEqual(report.shop.map(t => t.laneId), [NORTH_FOOD]);
  assert.equal(truckLane(signed, report.shop[0].cover), NORTH_FOOD);
  assert.equal(report.lanes[NORTH_FOOD].blocked, 'maintenance');
  assert.equal(report.lanes['cedar-fairhaven'].inShop, 0);
  const donor = { ...signFairhaven(eligible, NORTH_FOOD), serviceDue: 1 };
  assert.deepEqual(forecastDay(donor).shop.map(t => t.laneId), ['idle']);

  const multiple = forecastDay({ ...signed, serviceLane: 'cedar-crossroads', serviceDue: 3 });
  assert.deepEqual(multiple.shop.map(t => t.laneId).sort(), ['cedar-crossroads', 'cedar-crossroads', NORTH_FOOD]);
  const partial = forecastDay({ ...signed, serviceLane: 'cedar-crossroads' });
  assert.equal(partial.lanes['cedar-crossroads'].inShop, 1);
  assert.ok(partial.lanes['cedar-crossroads'].quantity > 0);
});

test('Cedar pickup order transfers scarce food independently of the shop and depot policies', () => {
  const signed = signFairhaven(until(newGame(0), 8), 'idle');
  signed.nodes.cedar.stock.food = 0;
  signed.priority = NORTH_FOOD;
  signed.serviceDue = 0;
  const farm = 'cedar-crossroads', direct = 'cedar-fairhaven';
  const depotFirst = forecastDay({ ...signed, cedarFirst: farm });
  const marketFirst = forecastDay({ ...signed, cedarFirst: direct });
  const gain = marketFirst.lanes[direct].quantity - depotFirst.lanes[direct].quantity;
  assert.ok(gain > 0);
  assert.equal(depotFirst.lanes[farm].quantity - marketFirst.lanes[farm].quantity, gain);
  assert.equal(depotFirst.lanes[direct].quantity, depotFirst.lanes[direct].stock);
  assert.deepEqual(depotFirst.shop, marketFirst.shop);
});

test('weekly estimates keep tomorrow exact and retain the shop and donor trade-offs', () => {
  const eligible = until(newGame(0), 8);
  const plans = [eligible, signFairhaven(eligible, 'idle'), signFairhaven(eligible, NORTH_FOOD)];
  const weeks = plans.map(plan => {
    const snapshot = structuredClone(plan);
    const week = forecastWeek(plan);
    assert.deepEqual(plan, snapshot);
    assert.deepEqual(week.map(d => d.day), [9, 10, 11, 12, 13, 14, 15]);
    const live = advanceDay(plan);
    assert.equal(week[0].cash, live.cash);
    for (const [id, market] of Object.entries(week[0].markets)) {
      assert.equal(market.delivered, regularPallets(live.report, id));
      assert.equal(market.confidence, live.nodes[id].reputation);
    }
    assert.deepEqual(week[0].shop, live.report.shop.map(t => ({ ...t, chance: 1 })));
    return week;
  });
  const [wait, spare, donor] = weeks;
  assert.ok(wait.every(d => d.laneLoss === 0));
  assert.ok(spare.some(d => d.laneLoss > 0));
  assert.ok(donor.every(d => d.laneLoss === 0));
  assert.ok(wait.at(-1).cash > spare.at(-1).cash);
  assert.ok(donor.at(-1).markets.northmarket.confidence < spare.at(-1).markets.northmarket.confidence);
});

test('different hidden futures with the same tomorrow give identical weekly estimates', () => {
  const today = until(newGame(0), 8);
  const other = { ...today, seed: 13 };
  assert.deepEqual(forecastDay(today), forecastDay(other));
  assert.notDeepEqual(advanceDay(advanceDay(today)).report, advanceDay(advanceDay(other)).report);
  assert.deepEqual(forecastWeek(today), forecastWeek(other));
});

test('keeping Northmarket served preserves confidence through day 60', () => {
  const opening = until(newGame(0), 8);
  const wait = until(opening, 60);
  const spare = until(signFairhaven(opening, 'idle'), 60);
  const donor = until(signFairhaven(opening, NORTH_FOOD), 60);
  assert.ok(wait.nodes.northmarket.reputation >= 45);
  assert.ok(spare.nodes.northmarket.reputation >= 45);
  assert.ok(spare.nodes.northmarket.reputation - donor.nodes.northmarket.reputation >= 30);
  assert.ok(donor.nodes.northmarket.tideway.food.allotment > spare.nodes.northmarket.tideway.food.allotment);
});

test('a saved 48-pallet food offer retains the order volume needed to complete it', () => {
  const state = newGame(0);
  const offer = state.offers.find(order => order.nodeId === 'northmarket');
  Object.assign(offer, { quantity: 48, reward: 606, penalty: 312 });
  const accepted = acceptContract(JSON.parse(JSON.stringify(state)), offer.id);
  const result = until(assignTrucks(accepted, NORTH_FOOD, 1), offer.dueDay);
  assert.equal(result.contracts[0].delivered, 48);
  assert.equal(result.report.contracts, offer.reward);
  assert.ok(forecastDay(result).demand.northmarket.food < 18);
});

test('irregular notices overlap, respect posted dates, and freeze while away', () => {
  const gaps = new Set(), durations = new Set(), starts = new Set(), kinds = new Set();
  let overlap = false;
  for (const seed of [101, 202, 303]) {
    let state = { ...newGame(0), seed }, lastDay;
    assert.ok(forecastWeek(state).every(d => d.disruptions.length === 0));
    while (state.day < 90) {
      state = advanceDay(state);
      assert.ok(state.disruptions.length <= 2);
      assert.deepEqual(state.report.disruptions, state.disruptions.filter(n => n.start <= state.day));
      assert.ok(state.disruptions.every(n => n.end >= state.day));
      overlap ||= state.report.disruptions.length === 2;
      for (const n of state.disruptions.filter(n => n.announced === state.day)) {
        assert.ok(n.start > state.day && n.start <= state.day + 2);
        if (lastDay) gaps.add(state.day - lastDay);
        lastDay = state.day;
        starts.add(n.start - n.announced);
        durations.add(n.end - n.start + 1);
        kinds.add(n.kind);
        assert.ok(state.report.events.some(e => e.detail.includes('Days ' + n.start)));
        const away = catchUp(state, state.savedAt + 2 * OFFLINE_LIMIT);
        assert.ok(away.away.capped);
        assert.deepEqual(away.state.disruptions, state.disruptions);
        assert.equal(away.state.day, state.day);
      }
    }
  }
  assert.ok(overlap && gaps.size >= 3 && durations.size >= 3 && starts.size === 2 && kinds.size >= 8);
});

test('weekly projections honor overlapping known notices and omit later announcements', () => {
  const state = until(newGame(0), 13);
  assert.equal(state.disruptions.length, 2);
  for (const day of forecastWeek(state)) {
    assert.deepEqual(day.disruptions, state.disruptions.filter(n => n.start <= day.day && day.day <= n.end));
  }
});

test('closed bridges, limited loading crews and supplier stoppages change physical freight', () => {
  const base = assignTrucks(newGame(0), BYPASS, 1);
  const forecast = (kind, patch = {}) => forecastDay({ ...base, ...patch, disruptions: [{ kind, start: 2, end: 6 }] });
  const bridge = forecast('bridge');
  assert.equal(bridge.lanes[LAKE_FOOD].blocked, 'closed');
  assert.equal(bridge.lanes[LAKE_FOOD].quantity, 0);
  assert.ok(bridge.lanes[BYPASS].quantity > 0);
  const staffed = forecast('depot');
  assert.equal(staffed.shipments.filter(s => s.from === 'crossroads').reduce((n,s) => n + s.quantity, 0), 28);
  assert.ok(Object.values(staffed.lanes).some(l => l.blocked === 'crew'));
  assert.ok(forecast('depot', { priority: LAKE_FOOD }).lanes[LAKE_FOOD].quantity > staffed.lanes[LAKE_FOOD].quantity);
  const ordinary = forecastDay(base);
  assert.equal(ordinary.produced.food - forecast('harvest').produced.food, 14);
  assert.equal(ordinary.produced.materials - forecast('port').produced.materials, Math.min(10, ordinary.lanes['bayport-crossroads'].stock - base.nodes.bayport.stock.materials));
});

test('standing orders expand and low confidence warns at full volume; seasonal cargo trends reverse', () => {
  const base = signFairhaven(until(newGame(0), 8), 'idle');
  const order = (reputation, terms) => {
    const state = structuredClone(base);
    Object.assign(state.nodes.fairhaven, { reputation, terms });
    return advanceDay(state).marketHistory.fairhaven.at(-1);
  };
  assert.equal(order(82).terms, 'expanded');
  assert.equal(order(75, 'expanded').demand.food - order(75, 'regular').demand.food, 4);
  assert.equal(order(69, 'expanded').terms, 'regular');
  assert.equal(order(25).terms, 'at risk');
  assert.equal(order(25, 'reduced').demand.food, order(25, 'regular').demand.food);
  assert.equal(order(38, 'reduced').terms, 'regular');
  assert.ok(seasonalChange(25, 'northmarket', 'food') < 0);
  assert.ok(seasonalChange(46, 'northmarket', 'food') > 0);
  assert.ok(seasonalChange(25, 'northmarket', 'materials') > 0);
});

test('weather-weighted week tracks deliveries and earnings over matched live futures', () => {
  const start = until(signFairhaven(until(newGame(0), 8), 'idle'), 10);
  let liveCash = 0, forecastCash = 0, clearCash = 0;
  let livePallets = 0, forecastPallets = 0, clearPallets = 0;
  const delivered = state => Object.keys(state.report.demand).reduce((n, id) => n + regularPallets(state.report, id), 0);
  for (let i = 1; i <= 32; i++) {
    let live = { ...start, seed: Math.imul(i, 2654435761) >>> 0 };
    let clear = live;
    const week = forecastWeek(live);
    forecastCash += week.at(-1).cash;
    for (const [index, day] of week.entries()) {
      live = advanceDay(live, { announce: false });
      clear = advanceDay(clear, { announce: false, projectedWeather: index ? 'clear' : undefined });
      livePallets += delivered(live);
      clearPallets += delivered(clear);
      forecastPallets += Object.values(day.markets).reduce((n, m) => n + m.delivered, 0);
    }
    liveCash += live.cash;
    clearCash += clear.cash;
  }
  assert.ok(Math.abs(forecastCash - liveCash) < Math.abs(clearCash - liveCash));
  assert.ok(Math.abs(forecastPallets - livePallets) < Math.abs(clearPallets - livePallets));
});

test('a closure changes the best destination for a displaced truck with the spare placement', () => {
  const base = until(newGame(0), 8);
  base.fleet.at(-1).type = 'refrigerated';
  const closed = { ...base, serviceDue: 0, disruptions: [{ kind: 'repairs-crossroads-lakeside-food', start: 9, end: 12 }] };
  function compare(spareLane) {
    const fleet = assignTrucks(assignTrucks(closed, spareLane, 1), LAKE_FOOD, -1);
    return [BYPASS, NORTH_FOOD].map(to => {
      const report = forecastDay(assignTrucks(fleet, to, 1));
      return regularPallets(report, 'lakeside') + regularPallets(report, 'northmarket');
    });
  }
  const [bypass, north] = compare(NORTH_FOOD);
  assert.ok(bypass > north);
  const [secondBypass, reinforceNorth] = compare(BYPASS);
  assert.ok(secondBypass < reinforceNorth);
});

test('material strike redirects supply and Cedar relief lots are paid, bounded and one per day', () => {
  const base = newGame(0);
  const strike = { ...base, disruptions: [{ kind: 'strike-steelworks', start: 2, end: 5 }] };
  const ordinary = forecastDay(base), disrupted = forecastDay(strike);
  assert.ok(disrupted.lanes['bayport-crossroads'].stock > ordinary.lanes['bayport-crossroads'].stock);
  assert.ok(disrupted.lanes['steelworks-crossroads'].stock < ordinary.lanes['steelworks-crossroads'].stock);
  const harvest = { ...base, disruptions: [{ kind: 'harvest', start: 2, end: 5 }] };
  assert.equal(reliefLot(base), 0);
  harvest.nodes.crossroads.stock.food = 60;
  const bought = buyReliefFood(harvest);
  assert.equal(bought.cash, harvest.cash - 7 * 32);
  assert.equal(bought.nodes.crossroads.stock.food, 67);
  assert.equal(harvest.nodes.crossroads.stock.food, 60);
  assert.equal(reliefLot(JSON.parse(JSON.stringify(bought))), 0);
  assert.equal(buyReliefFood(bought), bought);
  const poor = { ...harvest, cash: 0 };
  assert.equal(buyReliefFood(poor), poor);
});

test('neglected Fairhaven keeps its Tideway allocation until a sustained trial wins it back', () => {
  let state = signFairhaven(until(newGame(0), 8), 'idle');
  state = until(moveTruck(state, 9, 'idle'), 18);
  assert.equal(state.nodes.fairhaven.tideway.food.allotment, 6);
  assert.ok(state.report.events.some(e => e.nodeId === 'fairhaven' && e.detail.includes('6 daily food pallets')));
  state = until(state, 22);
  const away = catchUp(state, state.savedAt + 2 * OFFLINE_LIMIT);
  assert.equal(away.away.capped, true);
  assert.deepEqual(away.state.nodes.fairhaven.tideway, state.nodes.fairhaven.tideway);
  assert.deepEqual(away.state.report.rival, state.report.rival);
  state = buyTruck(state, 'standard');
  state = moveTruck(moveTruck(state, state.fleet.at(-1).id, 'cedar-fairhaven'), 9, 'cedar-fairhaven');
  state.cedarFirst = 'cedar-fairhaven';
  assert.equal(until(state, 30).nodes.fairhaven.tideway.food.allotment, 6);
  state = toggleTrial(state, 'fairhaven', 'food');
  for (let day = 23; day <= 27; day++) {
    const forecast = forecastDay(state);
    state = advanceDay(state);
    assert.deepEqual(forecast.rival, state.report.rival);
    assert.ok(state.report.rival.routes.at(-1).trial > 0);
    assert.equal(state.nodes.fairhaven.tideway.food.allotment, day < 27 ? 6 : 0);
  }
  assert.ok(state.report.events.some(e => e.title.includes('returns freight to you')));
});

test('relocated regular orders preserve the source volume and add the posted emergency order', () => {
  const base = newGame(0);
  const before = forecastDay(base);
  const notice = { kind: 'intake-crossroads-lakeside-materials', start: 2, end: 6 };
  const after = forecastDay({ ...base, disruptions: [notice] });
  const moved = Math.min(18, before.demand.lakeside.materials);
  assert.equal(before.demand.lakeside.materials - after.demand.lakeside.materials, moved);
  assert.equal(after.demand.northmarket.materials - before.demand.northmarket.materials, moved + 10);
  assert.equal(after.demand.lakeside.food, before.demand.lakeside.food);
});

test('an old single-notice save keeps its closure and a suspended market honors its booking', () => {
  let state = newGame(0);
  delete state.disruptions;
  state.disruption = { kind: 'bridge', start: 2, end: 6 };
  const booking = state.offers.find(o => o.nodeId === 'northmarket');
  state = acceptContract(state, booking.id);
  state.nodes.northmarket.pausedThrough = 7;
  const next = advanceDay(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(next.report.disruptions, [state.disruption]);
  assert.equal(next.report.lanes[LAKE_FOOD].blocked, 'closed');
  assert.equal(regularPallets(next.report, 'northmarket'), 0);
  assert.ok(next.contracts[0].delivered > 0);
  assert.ok(next.report.withheld.northmarket > 0);
});

test('legacy fleets migrate once with stable standard IDs, including idle and Fairhaven trucks', () => {
  const before = signFairhaven(until(newGame(0), 8), 'idle');
  const legacy = JSON.parse(JSON.stringify(before));
  delete legacy.fleet;
  for (const lane of Object.values(legacy.lanes)) delete lane.ids;
  delete legacy.lanes['steelworks-northmarket'];
  delete legacy.lanes['steelworks-lakeside'];
  legacy.trucks++;
  const migrated = catchUp(legacy, legacy.savedAt).state;
  assert.ok(migrated.fleet.every(t => t.type === 'standard'));
  assert.equal(roster(migrated, 'idle').length, 1);
  assert.equal(roster(migrated, 'cedar-fairhaven').length, 1);
  assert.deepEqual(migrateFleet(migrated), migrated);
  const id = roster(migrated, 'idle')[0].id;
  const moved = moveTruck(migrated, id, NORTH_FOOD);
  assert.equal(truckLane(moved, id), NORTH_FOOD);
  assert.deepEqual(moved.lanes[NORTH_FOOD].ids, [...migrated.lanes[NORTH_FOOD].ids, id]);
  assert.equal(moved.fleet.length, moved.trucks);
  assert.deepEqual(advanceDay(moved).report, forecastDay(JSON.parse(JSON.stringify(moved))));
  const purchased = buyTruck({ ...moved, cash: 9999 }, 'flatbed');
  assert.equal(roster(purchased, 'idle')[0].type, 'flatbed');
  assert.equal(purchased.cash, 9999 - truckPrice(moved, 'flatbed'));
});

test('a whole flatbed trades eight mill pallets for one seasonal beam; pricing and mass balance hold', () => {
  const state = until(newGame(0), 14);
  const lane = 'steelworks-northmarket';
  const flat = state.fleet.find(t => t.type === 'flatbed');
  const plan = { ...moveTruck(state, flat.id, lane), priority: lane, serviceDue: 0, disruptions: [] };
  const closed = advanceDay({ ...plan, disruptions: [{ kind: 'beam-limit', start: 15, end: 19 }] });
  const active = advanceDay(plan);
  assert.equal(active.report.beams.northmarket.delivered, 1);
  assert.deepEqual(active.report.lanes[lane].drivers, [flat.id]);
  assert.equal(closed.report.beams.northmarket.blocked, 'closed');
  assert.equal(closed.report.lanes[lane].capacity, 0);
  assert.equal(active.report.revenue - closed.report.revenue, 440);
  assert.equal(cargoHeld(plan, 'materials') + active.report.produced.materials - active.report.delivered.materials
    - STEEL_PER_BEAM, cargoHeld(active, 'materials'));
  const standard = roster(state, NORTH_FOOD)[0].id;
  assert.equal(forecastDay({ ...moveTruck(state, standard, lane), serviceDue: 0 }).beams.northmarket.blocked, 'flatbed');

});

test('a standard spare cannot cover a serviced flatbed on beams; a second flatbed can', () => {
  const lane = 'steelworks-northmarket';
  let state = moveTruck(until(newGame(0), 14), 9, lane);
  state = { ...state, priority: lane, serviceLane: NORTH_FOOD, serviceDue: 1, cash: 9999 };
  state.fleet.find(t => t.id === 9).km = 9999;
  for (const type of ['standard', 'flatbed']) {
    const plan = buyTruck(state, type);
    const report = forecastDay(plan);
    assert.equal(report.shop[0].id, 9);
    assert.equal(report.shop[0].type, 'flatbed');
    assert.equal(report.beams.northmarket.delivered, type === 'flatbed' ? 1 : 0);
    assert.equal(report.beams.northmarket.blocked, type === 'flatbed' ? null : 'specialistService');
    const ids = Object.values(report.lanes).flatMap(run => run.drivers);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(!ids.includes(9));
    assert.deepEqual(forecastWeek(plan)[0].beams.northmarket.reasons, type === 'flatbed' ? {} : { specialistService: 1 });
  }
});

test('mixed fleets consolidate loose cargo according to body type and never fabricate beams during absence', () => {
  const initial = until(newGame(0), 14);
  const state = moveTruck(initial, 9, 'steelworks-crossroads');
  state.nodes.steelworks.stock.materials = 30;
  state.nodes.crossroads.stock.materials = 0;
  state.nodes.bayport.stock.materials = 0;
  const away = catchUp(state, state.savedAt + AWAY_BLOCK_MS);
  assert.equal(away.away.moved.materials, 5);
  assert.deepEqual(away.state.fleet, state.fleet);
  assert.equal(away.state.day, 14);
  assert.equal(away.state.report, state.report);
});

test('changing the body on the same food or materials run reverses its usable capacity', () => {
  let state = newGame(0);
  state = { ...state, serviceDue: 0 };
  for (const [lane, difference] of [[NORTH_FOOD, -4], ['steelworks-crossroads', 4]]) {
    const standardId = roster(state, lane)[0].id;
    const baseline = forecastDay(state).lanes[lane].capacity;
    const swap = moveTruck(moveTruck(state, standardId, 'idle'), 9, lane);
    assert.equal(forecastDay(swap).lanes[lane].capacity - baseline, difference);
  }
});

test('the same flatbed makes more on Northmarket beams with an open bridge and on mill materials under a weight limit', () => {
  const state = { ...until(newGame(0), 14), serviceDue: 0 };
  const beamLane = 'steelworks-northmarket';
  const profit = (lane, disruptions) => forecastDay({
    ...moveTruck(state, 9, lane), priority: lane, disruptions,
  }).profit;
  assert.ok(profit(beamLane, []) > profit('steelworks-crossroads', []));
  const works = [{ kind: 'beam-limit', start: 15, end: 19 }];
  assert.ok(profit(beamLane, works) < profit('steelworks-crossroads', works));
});

test('local receipts and confidence determine beam orders on the same day, with a seasonal threshold for expansion', () => {
  const state = until(newGame(0), 14);
  const market = 'northmarket';
  function orders(day, pallets, confidence, pausedThrough = 0) {
    const plan = structuredClone(state);
    plan.day = day - 1;
    plan.nodes[market].reputation = confidence;
    plan.nodes[market].pausedThrough = pausedThrough;
    plan.dispatchHistory = pallets.map(quantity => ({ lanes: { 'crossroads-northmarket-materials': { quantity } } }));
    return forecastDay(plan).beams[market].ordered;
  }
  assert.equal(orders(15, [6, 6, 5], 70), 0);
  assert.equal(orders(15, [6, 6, 6], 40), 1);
  assert.equal(orders(15, [11, 11, 11], 39), 0);
  assert.equal(orders(15, [11, 11, 11], 69), 1);
  assert.equal(orders(15, [11, 11, 11], 70), 2);
  assert.equal(orders(15, [11, 11, 11], 70, 15), 0);
  assert.equal(orders(15, [9, 9, 9], 70), 1);
  assert.equal(orders(25, [9, 9, 9], 70), 2);
});

test('on the same food lane a standard delivers more in clear weather and a refrigerated truck delivers more in heat', () => {
  let state = buyTruck({ ...newGame(0), cash: 9999, serviceDue: 0 }, 'refrigerated');
  state.priority = NORTH_FOOD;
  state.nodes.crossroads.stock.food = 100;
  const replacement = roster(state, 'idle').find(t => t.type === 'refrigerated');
  const plan = moveTruck(moveTruck(state, roster(state, NORTH_FOOD)[0].id, 'idle'), replacement.id, NORTH_FOOD);
  for (const [weather, standard, refrigerated] of [['clear', 12, 10], ['heatwave', 8, 10]]) {
    const run = s => advanceDay(s, { projectedWeather: weather }).report.lanes[NORTH_FOOD];
    assert.equal(run(state).quantity, standard);
    assert.equal(run(plan).quantity, refrigerated);
    assert.equal(run(state).coolingLoss, weather === 'heatwave' ? 4 : 0);
    assert.deepEqual(run(plan).drivers, [replacement.id]);
    assert.equal(run(plan).coolingLoss, 0);
  }
  const awayPlan = moveTruck(state, replacement.id, 'cedar-crossroads');
  awayPlan.nodes.crossroads.stock.food = 0;
  awayPlan.nodes.cedar.stock.food = 30;
  assert.equal(catchUp(awayPlan, awayPlan.savedAt + AWAY_BLOCK_MS).away.moved.food,
    2 * roster(awayPlan, 'cedar-crossroads').length);
});

test('day-eight purchases reverse the day-40 cash result and the 60-day throughput ranking on the two Lakeside food lanes', () => {
  const opening = until(newGame(0), 8);
  const network = moveTruck(opening, roster(opening, LAKE_FOOD)[0].id, NORTH_FOOD);
  function campaign(type, lane) {
    const purchased = buyTruck(network, type);
    let state = moveTruck(purchased, purchased.fleet.at(-1).id, lane);
    state = setPriority(state, lane);
    const food = [];
    let midCampaignCash;
    while (state.day < 60) {
      state = advanceDay(state);
      food.push(state.report.lanes[lane].quantity);
      if (state.day === 40) midCampaignCash = state.cash;
    }
    return { midCampaignCash, food };
  }
  for (const [lane, winner, runnerUp] of [[BYPASS, 'refrigerated', 'standard'], [LAKE_FOOD, 'standard', 'refrigerated']]) {
    const best = campaign(winner, lane);
    const other = campaign(runnerUp, lane);
    assert.ok(best.midCampaignCash > other.midCampaignCash, lane);
    assert.ok(best.food.reduce((n, pallets) => n + pallets, 0) > other.food.reduce((n, pallets) => n + pallets, 0), lane);
  }
});

test('a Lakeside bridge closure lets a competing bypass trial win the same business two days earlier', () => {
  let base = until(newGame(0), 16);
  base = buyTruck(base, 'refrigerated');
  base = moveTruck(base, base.fleet.at(-1).id, BYPASS);
  base = moveTruck(base, 9, BYPASS);
  base.priority = BYPASS;
  const account = base.nodes.lakeside.tideway.food;
  Object.assign(account, { allotment: 8, misses: 0, full: 0 });
  base = toggleTrial(base, 'lakeside', 'food');
  const compare = closed => {
    let state = structuredClone(base);
    state.disruptions = closed ? [{ kind: 'bridge', start: 17, end: 21 }] : [];
    state.offers = [];
    const rows = [];
    while (state.day < 21) {
      state = advanceDay(state, { projectedWeather: 'clear', announce: false });
      rows.push(state.report.rival.routes.find(r => r.market === 'lakeside' && r.cargo === 'food'));
    }
    return rows;
  };
  const open = compare(false), closed = compare(true);
  assert.equal(closed[0].reason, 'road closed');
  assert.equal(closed[0].delivered, 0);
  assert.ok(open[0].delivered > 0);
  assert.equal(closed[2].change, -6);
  assert.equal(open[2].change, 0);
  assert.equal(open[4].change, -6);
});

test('passed crew and fair bids share Tideway capacity with regular runs and obey rain and road restrictions', () => {
  const state = until(newGame(0), 17);
  state.nodes.northmarket.tideway.food.allotment = 8;
  const run = (weather, disruptions = [], offers = state.offers) =>
    advanceDay({ ...state, disruptions, offers }, { projectedWeather: weather, announce: false }).report.rival;
  const clear = run('clear'), rain = run('rain');
  assert.equal(clear.specials[0].label, 'bridge crew order');
  assert.equal(clear.specials[0].size, 22);
  assert.ok(clear.routes.some(r => r.booked > r.delivered && r.reason.includes('capacity')));
  assert.equal(rain.specials[0].label, 'Lakeside fair order');
  assert.equal(rain.capacity, 20);
  for (const r of [clear, rain]) {
    assert.equal(r.used, r.specials[0].size + r.routes.reduce((n, row) => n + row.delivered, 0));
    assert.ok(r.used <= r.capacity);
  }
  const closed = run('rain', [{ kind: 'bridge', start: 18, end: 21 }]);
  assert.ok(!closed.specials.some(s => s.label === 'Lakeside fair order'));
  const accepted = acceptContract(state, state.offers.find(o => o.kind === 'rush').id);
  assert.ok(!advanceDay(accepted).report.rival.specials.some(s => s.label === 'bridge crew order'));
});

test('Tideway can complete a missed deadline balance and never counts rival freight as player progress', () => {
  let state = until(newGame(0), 17);
  const rush = state.offers.find(o => o.kind === 'rush');
  state = acceptContract(state, rush.id);
  state.contracts[0].dueDay = 18;
  state.disruptions = [];
  const next = advanceDay(state, { projectedWeather: 'clear', announce: false });
  const bid = next.report.rival.specials[0];
  assert.equal(bid.label, 'bridge crew balance');
  assert.equal(bid.size + next.report.marketDeliveries.northmarket.materials, rush.quantity);
  assert.equal(next.contracts[0].status, 'failed');
  assert.ok(next.contracts[0].delivered < rush.quantity);
});

test('a player flatbed defends a beam order and a weight limit prevents either carrier from winning it', () => {
  const state = until(newGame(0), 15);
  const lane = 'steelworks-northmarket';
  const base = { ...state, disruptions: [], serviceDue: 0, priority: lane };
  const run = s => advanceDay(s, { projectedWeather: 'clear', announce: false }).report;
  const missed = run(base);
  assert.equal(missed.beams.northmarket.rival, 1);
  const defended = run(moveTruck(base, 9, lane));
  assert.equal(defended.beams.northmarket.delivered, defended.beams.northmarket.ordered);
  assert.ok(!defended.beams.northmarket.rival);
  const blocked = run({ ...base, disruptions: [{ kind: 'beam-limit', start: 16, end: 20 }] });
  assert.ok(!blocked.beams.northmarket.rival);
  assert.equal(advanceDay(base, { projectedWeather: 'fuel-spike' }).report.rival.capacity, 17);
});

test('the forecast reports the exact stock trucks will find at each supplier when they load', () => {
  const state = newGame(0);
  const forecast = forecastDay(state);
  assert.equal(forecast.loadingStock.cedar.food, state.nodes.cedar.stock.food + forecast.produced.food);
  // The forecast replays the seeded day, so the live day loads from the same stock.
  const live = advanceDay(state, { breakdownRoll: () => 0.5 });
  assert.deepEqual(live.report.loadingStock, forecast.loadingStock);
});

test('the forecast reports the stock left at each stop once the day closes', () => {
  const state = newGame(0);
  const forecast = forecastDay(state);
  const live = advanceDay(state, { breakdownRoll: () => 1 });
  assert.deepEqual(forecast.closingStock, live.report.closingStock);
  assert.deepEqual(live.report.closingStock.crossroads, live.nodes.crossroads.stock);
});
