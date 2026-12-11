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
