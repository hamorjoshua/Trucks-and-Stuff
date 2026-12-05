import test from 'node:test';
import assert from 'node:assert/strict';
import { tendedPosting } from '../docs/design/dispatch/posting.js';
import { forecastDay, moveTruck } from '../src/sim.js';
import { gapKey, nextGap, shortageCause } from '../src/dispatch/alerts.js';

function foodCause(state) {
  const forecast = forecastDay(state);
  const gap = forecast.shortage.find(g => g.nodeId === 'lakeside' && g.cargo === 'food');
  return shortageCause(state, forecast, gap);
}

test('the staffed Lakeside road explains a closure even with an open bypass', () => {
  const state = tendedPosting();
  assert.equal(foodCause(state).lane.id, 'crossroads-lakeside-food');
  assert.match(foodCause(state).reason, /closed/);
  state.disruptions = [];
  assert.match(foodCause(state).reason, /Too few available trucks/);
});

test('a binding depot loading limit points to the dispatch priority docket', () => {
  let state = tendedPosting();
  state.disruptions = [{ kind: 'depot', announced: 29, start: 30, end: 32 }];
  for (const id of [1, 8, 9]) state = moveTruck(state, id, 'crossroads-lakeside-food');
  const cause = foodCause(state);
  assert.equal(cause.lane.id, 'crossroads-lakeside-food');
  assert.match(cause.reason, /crew is at capacity/);
});

test('distinct alerts can cycle through the same upstream supply route', () => {
  const state = tendedPosting();
  state.disruptions = [];
  state.nodes.crossroads.stock.food = 0;
  const forecast = forecastDay(state);
  const first = nextGap(forecast);
  const second = nextGap(forecast, gapKey(first));
  assert.notEqual(first.nodeId, second.nodeId);
  for (const gap of [first, second]) {
    const cause = shortageCause(state, forecast, gap);
    assert.equal(cause.lane.id, 'cedar-crossroads');
    assert.match(cause.reason, /Incoming loads arrive after dispatch/);
  }
  assert.equal(nextGap(forecast, gapKey(second)), first);
});
