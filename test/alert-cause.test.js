import test from 'node:test';
import assert from 'node:assert/strict';
import { tendedPosting } from '../docs/design/dispatch/posting.js';
import { activeLanes, advanceDay, forecastDay, moveTruck, newGame } from '../src/sim.js';
import { gapKey, nextGap, shortageCause } from '../src/dispatch/alerts.js';
import { bodyCapacities, laneChoices } from '../src/dispatch/choices.js';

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
  assert.match(cause.reason, /Two-day total shortage falls/);
  assert.ok(!forecastDay(moveTruck(state, cause.truckId, bypass)).shortage.some(g => gapKey(g) === gapKey(gap)));
});

test('the useful bypass describes its own shortage of truck space', () => {
  const cause = foodCause(tendedPosting());
  assert.equal(cause.lane.id, 'cedar-lakeside');
  assert.match(cause.reason, /short of truck space/);
});

test('a binding depot loading limit can be bypassed by loading at Cedar', () => {
  let state = tendedPosting();
  state.disruptions = [{ kind: 'depot', announced: 29, start: 30, end: 32 }];
  for (const id of [1, 8, 9]) state = moveTruck(state, id, 'crossroads-lakeside-food');
  const cause = foodCause(state);
  assert.equal(cause.lane.id, 'cedar-lakeside');
  assert.match(cause.reason, /short of truck space/);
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

test('30-day replay: every alert and docket recommendation strictly reduces two-day shortages', () => {
  const total = state => {
    const next = advanceDay(state, { breakdownRoll: () => 1 });
    const following = advanceDay(next, { breakdownRoll: () => 1, announce: false });
    return [...next.report.shortage, ...following.report.shortage].reduce((sum, gap) => sum + gap.quantity, 0);
  };
  let state = newGame();
  let applied = 0;
  for (let day = 1; day <= 30; day++) {
    const baseline = forecastDay(state);
    const before = total(state);
    const check = (id, lane) => {
      const after = total(moveTruck(state, id, lane));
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

test('day 3 materials alert opens the feeder without blaming it for shared depot stock', () => {
  const state = advanceDay(advanceDay(newGame()));
  const forecast = forecastDay(state);
  const gap = forecast.shortage.find(g => g.nodeId === 'lakeside' && g.cargo === 'materials');
  const cause = shortageCause(state, forecast, gap);
  assert.doesNotMatch(cause.reason, /Crossroads won't have enough materials for both towns tomorrow/);
  assert.equal(cause.lane.to, 'crossroads');
  assert.match(cause.reason, /day after tomorrow/);
});

test('day-7 heatwave weighs the depot feeder and explains a direct run to the other town', () => {
  let state = newGame();
  while (state.day < 7) state = advanceDay(state);
  state = moveTruck(state, 9, 'crossroads-northmarket-food');
  // Recreate the reported orders and thirteen available depot pallets.
  state.nodes.northmarket.reputation = 78;
  state.nodes.lakeside.reputation = 58;
  state.nodes.crossroads.stock.food = 13;
  const forecast = forecastDay(state);
  assert.equal(forecast.weather, 'heatwave');
  assert.deepEqual(forecast.shortage.filter(g => g.cargo === 'food').map(g => [g.nodeId, g.quantity]),
    [['lakeside', 11], ['northmarket', 6]]);
  const gap = forecast.shortage.find(g => g.nodeId === 'northmarket' && g.cargo === 'food');
  const cause = shortageCause(state, forecast, gap);
  assert.equal(cause.lane.id, 'cedar-lakeside');
  assert.notEqual(cause.truckId, 1);
  assert.match(cause.connection, /direct Lakeside run frees depot food for Northmarket/);
  assert.match(cause.reason, /Move truck .* from .* → .*loses/);
  const bodies = bodyCapacities(cause.lane, forecast, state.loadingDock);
  assert.deepEqual(bodies.map(b => [b.label, b.capacity]), [['Refrigerated', 10], ['Standard', 7], ['Flatbed', 3]]);
  const { options } = laneChoices(state, forecast, cause.lane);
  assert.ok(options.find(o => o.truck.id === cause.truckId).relief > options.find(o => o.truck.id === 1).relief);
});

test('day 12 rejects stripping the Cedar feeder for a one-day improvement', () => {
  let state = newGame();
  while (state.day < 12) state = advanceDay(state);
  const forecast = forecastDay(state);
  const bypass = activeLanes(state).find(l => l.id === 'cedar-lakeside');
  const total = report => report.shortage.reduce((sum, gap) => sum + gap.quantity, 0);
  const moved = moveTruck(state, 1, bypass.id);
  assert.equal(total(forecast) - total(forecastDay(moved)), 1);
  const dayAfter = state => advanceDay(advanceDay(state, { breakdownRoll: () => 1 }),
    { breakdownRoll: () => 1, announce: false }).report;
  assert.equal(total(dayAfter(moved)) - total(dayAfter(state)), 2);
  assert.ok(!laneChoices(state, forecast, bypass).options.some(o => o.truck.id === 1));
});

test('an alert explains how the route it opens connects to the short town', async () => {
  const { alertChain } = await import('../src/dispatch/alerts.js');
  const { allLanes } = await import('../src/sim.js');
  const lane = (from, to, cargo) => allLanes.find(l => l.from === from && l.to === to && (!cargo || l.cargo === cargo));
  const gap = (nodeId, cargo, quantity) => ({ nodeId, cargo, quantity });
  assert.match(alertChain(gap('lakeside', 'materials', 3), lane('steelworks', 'crossroads')), /through Crossroads, and this route restocks Crossroads/);
  assert.match(alertChain(gap('northmarket', 'food', 3), lane('cedar', 'lakeside')), /share Crossroads' food\. Supplying Lakeside directly on this route leaves more for Northmarket/);
  assert.match(alertChain(gap('lakeside', 'food', 2), lane('cedar', 'lakeside')), /bypassing Crossroads/);
});
