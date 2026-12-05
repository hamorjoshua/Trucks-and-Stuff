import test from 'node:test';
import assert from 'node:assert/strict';
import { tendedPosting } from '../docs/design/dispatch/posting.js';
import { activeLanes, advanceDay, forecastDay, moveTruck, newGame } from '../src/sim.js';
import { gapKey, nextGap, shortageCause } from '../src/dispatch/alerts.js';
import { laneChoices } from '../src/dispatch/choices.js';

function foodCause(state) {
  const forecast = forecastDay(state);
  const gap = forecast.shortage.find(g => g.nodeId === 'lakeside' && g.cargo === 'food');
  return shortageCause(state, forecast, gap);
}

test('day 10 opens the unstaffed Cedar bypass that can fill Lakeside’s four-pallet shortfall', () => {
  let state = newGame();
  while (state.day < 10) state = advanceDay(state);
  const forecast = forecastDay(state);
  const bypass = 'cedar-lakeside';
  const gap = forecast.shortage.find(g => g.nodeId === 'lakeside' && g.cargo === 'food');
  assert.equal(gap.quantity, 4);
  assert.equal(forecast.lanes[bypass].assigned, 0);
  assert.equal(forecast.lanes[bypass].stock, 48);
  const cause = shortageCause(state, forecast, gap);
  assert.equal(cause.lane.id, bypass);
  assert.match(cause.reason, /shortage by 4/);
  assert.ok(!forecastDay(moveTruck(state, cause.truckId, bypass)).shortage.some(g => gapKey(g) === gapKey(gap)));
});

test('the useful bypass explains the closed depot road', () => {
  const cause = foodCause(tendedPosting());
  assert.equal(cause.lane.id, 'cedar-lakeside');
  assert.match(cause.reason, /road is closed/);
});

test('a binding depot loading limit can be bypassed by loading at Cedar', () => {
  let state = tendedPosting();
  state.disruptions = [{ kind: 'depot', announced: 29, start: 30, end: 32 }];
  for (const id of [1, 8, 9]) state = moveTruck(state, id, 'crossroads-lakeside-food');
  const cause = foodCause(state);
  assert.equal(cause.lane.id, 'cedar-lakeside');
  assert.match(cause.reason, /crew is at capacity/);
});

test('alerts cycle between a tomorrow fix and a feeder for the day after', () => {
  const state = tendedPosting();
  state.disruptions = [];
  state.nodes.crossroads.stock.materials = 0;
  const forecast = forecastDay(state);
  const first = nextGap(forecast);
  const second = nextGap(forecast, gapKey(first));
  assert.notEqual(first.nodeId, second.nodeId);
  const feeder = shortageCause(state, forecast, first);
  assert.equal(feeder.lane.to, 'crossroads');
  assert.match(feeder.reason, /day after tomorrow/);
  assert.equal(shortageCause(state, forecast, second).lane.to, second.nodeId);
  assert.equal(nextGap(forecast, gapKey(second)), first);
});

test('30-day replay: every alert and docket recommendation strictly reduces total shortages', () => {
  const total = report => report.shortage.reduce((sum, gap) => sum + gap.quantity, 0);
  let state = newGame();
  let applied = 0;
  for (let day = 1; day <= 30; day++) {
    const baseline = forecastDay(state);
    const before = total(baseline);
    const check = (id, lane) => {
      const after = total(forecastDay(moveTruck(state, id, lane)));
      assert.ok(after < before, `day ${day}, truck ${id} on ${lane}: ${before} → ${after}`);
      return before - after;
    };
    for (const lane of activeLanes(state)) {
      let previous = Infinity;
      for (const option of laneChoices(state, baseline, lane).options) {
        const gain = check(option.truck.id, lane.id);
        assert.equal(option.relief, gain);
        assert.ok(gain <= previous);
        previous = gain;
      }
    }
    let move;
    for (const gap of baseline.shortage) {
      const cause = shortageCause(state, baseline, gap);
      if (cause.truckId == null) continue;
      check(cause.truckId, cause.lane.id);
      move ??= cause;
    }
    if (move) {
      state = moveTruck(state, move.truckId, move.lane.id);
      applied++;
    }
    state = advanceDay(state);
  }
  assert.ok(applied > 0);
});

test('day 3 materials alert explains the stock shared between the two towns', () => {
  const state = advanceDay(advanceDay(newGame()));
  const forecast = forecastDay(state);
  const gap = forecast.shortage.find(g => g.nodeId === 'lakeside' && g.cargo === 'materials');
  const cause = shortageCause(state, forecast, gap);
  assert.match(cause.reason, /Crossroads won't have enough materials for both towns tomorrow/);
  assert.equal(cause.lane.to, 'crossroads');
  assert.match(cause.reason, /day after tomorrow/);
});
