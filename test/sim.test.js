import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DAY_MS, OFFLINE_LIMIT, LANES, newGame, forecastDay, advanceDay, idleTrucks,
  assignTrucks, buyTruck, setPriority, acceptContract, truckPrice, catchUp,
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

test('offscreen play uses the same days, respects pause, and stops catch-up at eight hours', () => {
  const initial = { ...newGame(0), speed: 4, elapsed: 30 };
  const delayed = catchUp(initial, 3 * DAY_MS + 120);
  assert.equal(delayed.days, 3);
  assert.equal(delayed.state.elapsed, 150);
  assert.deepEqual(delayed.state.report, until(initial, initial.day + 3).report);
  const paused = catchUp({ ...initial, speed: 0 }, 30 * DAY_MS);
  assert.equal(paused.days, 0);
  assert.equal(paused.state.elapsed, 30);
  assert.equal(catchUp(initial, OFFLINE_LIMIT * 2).days, OFFLINE_LIMIT / DAY_MS);
});
