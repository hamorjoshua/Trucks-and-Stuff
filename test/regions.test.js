// The valley company opens the north: one cash balance, one fleet, two regions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, advanceDay, openRegion, moveTruck, roster, forecastWeek, catchUp, AWAY_BLOCK_MS, REGIONS, regionOf } from '../src/sim.js';

test('the valley is home and the north waits to be opened', () => {
  assert.deepEqual(REGIONS.map(r => r.id), ['valley', 'north', 'front']);
  const state = newGame(0);
  assert.ok(state.nodes.crossroads && !state.nodes.summit);
  assert.equal(regionOf('hollow').id, 'north');
});

test('an opened region runs on the shared fleet and cash alongside the valley', () => {
  let state = openRegion(newGame(0), 'north');
  assert.ok(state.nodes.summit && state.nodes.hollow && state.lanes['summit-hollow-food']);
  assert.equal(state.nodes.summit.stock.food, 18);
  // Send two reserve-or-valley trucks north.
  const [a, b] = roster(state, 'cedar-crossroads');
  state = moveTruck(moveTruck(state, a.id, 'pinecrest-summit'), b.id, 'summit-frostport-food');
  let northFood = 0;
  for (let day = 0; day < 20; day++) {
    state = advanceDay(state);
    northFood += state.report.marketDeliveries.frostport.food;
    assert.ok(state.nodes.summit.stock.food <= 50 && state.nodes.hollow.stock.materials <= 70);
  }
  assert.ok(northFood > 0, 'food reached Frostport');
  const [, next] = forecastWeek(state, 2);
  assert.ok('summit' in next.depotDemand && 'crossroads' in next.depotDemand);
  const { away } = catchUp(state, state.savedAt + AWAY_BLOCK_MS * 3);
  assert.equal(away.blocks, 3);
});

test('invitations persist across low cash and each purchase charges once, in world order', async () => {
  const { newGame, advanceDay, buyRegion } = await import('../src/sim.js');
  let state = advanceDay({ ...newGame(0), cash: 70000 });
  assert.equal(state.regionOffers.north, state.day);
  assert.equal(state.regionOffers.front, undefined);
  const broke = { ...state, cash: 0 };
  assert.equal(buyRegion(broke, 'north'), broke);
  const opened = buyRegion(state, 'north');
  assert.equal(opened.cash, state.cash - 15000);
  assert.equal(buyRegion(opened, 'north'), opened);
  state = advanceDay(opened);
  assert.equal(state.regionOffers.front, state.day);
  assert.equal(buyRegion(state, 'front').cash, state.cash - 30000);
});

test('regional draws preserve the Valley stream and tomorrow agrees with the dispatch', async () => {
  const sim = await import('../src/sim.js');
  let valley = sim.newGame(0), world = sim.openRegion(sim.openRegion(valley, 'north'), 'front');
  for (let i = 0; i < 45; i++) {
    const prediction = sim.forecastDay(world);
    valley = sim.advanceDay(valley);
    world = sim.advanceDay(world);
    assert.deepEqual(prediction.regionWeather, world.regionWeather);
    assert.equal(world.seed, valley.seed);
    assert.equal(world.weather, valley.weather);
    assert.equal(world.nodes.frostport.tideway, undefined);
  }
});

test('snow equipment, depot loading, closures and fuel costs follow the lane origin', async () => {
  const sim = await import('../src/sim.js');
  let state = sim.openRegion(sim.openRegion(sim.newGame(0), 'north'), 'front');
  state = sim.moveTruck(state, 1, 'summit-frostport-food');
  state = sim.moveTruck(state, 2, 'east-garrison-food');
  const forecast = (north, front) => sim.forecastDay(state, { projectedWeather: 'clear', projectedRegionWeather: { north, front } });
  const run = forecast('snow', 'shelling');
  assert.equal(run.lanes['summit-frostport-food'].truckCapacity, 9);
  assert.equal(run.lanes['east-garrison-food'].blocked, 'closed');
  assert.equal(run.lanes['summit-frostport-food'].fuel, Math.round(62 * 2 * sim.FUEL_RATE * 1.2));
  state = sim.fitChains(state, 1);
  assert.equal(forecast('snow', 'clear').lanes['summit-frostport-food'].truckCapacity, 12);
  assert.equal(sim.depotLoadingLimit(forecast('clear', 'air-raid'), 'dump-west'), 16);
  assert.equal(sim.iceSpaces('standard', { km: 150, cargo: 'food' }, 'deep-freeze'), 0);
  assert.ok(forecast('deep-freeze', 'clear').demand.frostport.heatingFuel > forecast('clear', 'clear').demand.frostport.heatingFuel);
  assert.equal(sim.truckPayload('standard', { from: 'dump-east', cargo: 'ammunition' }, 'clear', true), 0);
});
