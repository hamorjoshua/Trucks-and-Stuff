import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, advanceDay, openSite, activeLanes, truckLane, roster, forecastDay, forecastWeek,
  catchUp, OFFLINE_LIMIT, regularPallets } from '../src/sim.js';

const quarry = 'quarry-lakeside';
const westbank = 'crossroads-westbank-materials';
const lakeside = 'crossroads-lakeside-materials';

function campaign(seed) {
  const state = newGame(0);
  if (seed !== undefined) state.seed = seed;
  return state;
}

function until(state, condition) {
  while (!condition(state) && state.day < 65) state = advanceDay(state);
  assert.ok(condition(state));
  return state;
}

test('operating receipts unlock invitations once, while places and trucks remain a player choice', () => {
  const opening = campaign();
  assert.equal(openSite(opening, 'quarry', 9), opening);
  const state = until(opening, s => s.growth.offers.quarry);
  assert.equal(state.growth.mill >= 230, true);
  assert.ok(state.report.events.some(e => e.title.includes('Slate Quarry') && e.detail.includes('Steelworks')));
  assert.equal(state.nodes.quarry, undefined);
  const poor = { ...state, cash: 100 };
  assert.equal(openSite(poor, 'quarry', 9), poor);
  assert.equal(openSite(state, 'quarry', -1), state);
  const plan = openSite(state, 'quarry', 9, true);
  assert.equal(plan.cash, state.cash - 3400);
  assert.equal(truckLane(plan, 9), quarry);
  assert.equal(plan.priority, quarry);
  assert.equal(openSite(plan, 'quarry', 4), plan);
  assert.equal(truckLane(state, 9), 'idle');
  assert.ok(activeLanes(plan).some(l => l.id === quarry));
  const older = structuredClone(state);
  delete older.growth;
  const restored = advanceDay(older);
  const credited = older.dispatchHistory.reduce((n, r) => n + r.lanes['steelworks-crossroads'].quantity, 0);
  assert.equal(restored.growth.mill, credited + restored.report.lanes['steelworks-crossroads'].quantity);
});

test('Tideway earns its first Westbank order from actual surplus capacity and keeps it on late entry', () => {
  const ready = until(campaign(1), s => s.growth.offers.westbank);
  const early = openSite(ready, 'westbank', 9, true);
  assert.equal(forecastDay(early).rival.routes.find(r => r.market === 'westbank').booked, 0);
  let waiting = ready;
  let samples = 0;
  while (!waiting.growth.tidewayFirst && waiting.day < 60) {
    waiting = advanceDay(waiting);
    const report = waiting.report.rival;
    const spareLoad = report.westbank.delivered;
    samples += Number(spareLoad === 4);
    assert.equal(report.used, spareLoad + report.routes.reduce((n,r) => n + r.delivered, 0)
      + report.specials.reduce((n,s) => n + s.size, 0));
    assert.ok(report.used <= report.capacity);
  }
  assert.equal(samples, 3);
  assert.ok(waiting.growth.tidewayFirst);
  assert.equal(waiting.nodes.westbank, undefined);
  const late = openSite(waiting, 'westbank', 9);
  const tomorrow = forecastDay(late);
  assert.equal(late.nodes.westbank.tideway.materials.allotment, 8);
  assert.ok(tomorrow.rival.routes.some(r => r.lane === westbank && r.booked > 0));
  assert.equal(tomorrow.rival.westbank, undefined);
  assert.equal(tomorrow.demand.westbank.food, 0);
  const closed = structuredClone(ready);
  closed.disruptions = [{ kind: 'depot', start: ready.day + 1, end: ready.day + 6 }];
  // A sample is credited only when all four pallets actually fit.
  const constrained = advanceDay(closed);
  assert.equal(constrained.growth.samples - ready.growth.samples, Number(constrained.report.rival.westbank.delivered === 4));
});

test('the same quarry investment helps a constrained depot and can leave a later opening poorer by day 60', () => {
  function settle(state) {
    let delivered = 0;
    while (state.day < 60) {
      state = advanceDay(state);
      delivered += regularPallets(state.report, 'lakeside');
    }
    return { delivered, cash: state.cash };
  }
  for (const seed of [1, 239]) {
    const ready = until(campaign(seed), s => s.growth.offers.westbank);
    const depot = openSite(ready, 'westbank', 9, true);
    const plan = openSite(depot, 'quarry', roster(depot, lakeside)[0].id);
    assert.equal(plan.priority, westbank);
    const direct = settle(plan), wait = settle(depot);
    if (seed === 1) {
      assert.ok(direct.delivered > wait.delivered + 100);
      assert.ok(direct.cash > wait.cash);
    } else assert.ok(direct.cash < wait.cash);
  }
});

test('weekly previews expose donor losses, while away work leaves new routes and growth bids frozen', () => {
  const ready = until(campaign(), s => s.growth.offers.westbank);
  const donor = 'crossroads-northmarket-food';
  const plan = openSite(ready, 'westbank', roster(ready, donor)[0].id, true);
  const current = forecastWeek(ready), proposed = forecastWeek(plan);
  const total = (days, lane) => days.reduce((n,d) => n + d.laneLoads[lane], 0);
  assert.ok(total(proposed, donor) < total(current, donor));
  assert.ok(total(proposed, westbank) > 0);
  assert.equal(proposed[0].laneLoads[westbank], advanceDay(plan).report.lanes[westbank].quantity);
  const full = openSite(plan, 'quarry', 9, true);
  const next = advanceDay(full);
  const away = catchUp(next, next.savedAt + 2 * OFFLINE_LIMIT);
  assert.ok(away.away.capped);
  assert.equal(away.state.day, next.day);
  assert.deepEqual(away.state.growth, next.growth);
  assert.deepEqual(away.state.nodes.quarry, next.nodes.quarry);
  assert.deepEqual(away.state.nodes.westbank, next.nodes.westbank);
  assert.deepEqual(away.state.report, next.report);
});

test('quarry materials received at Lakeside count toward its local construction orders', () => {
  const state = until(campaign(1), s => s.growth.offers.quarry);
  const open = openSite(state, 'quarry', roster(state, lakeside)[0].id, true);
  const operating = until(open, s => s.day === open.day + 3);
  const receipts = operating.dispatchHistory.slice(-3).reduce((n, d) => n + d.lanes[quarry].quantity, 0);
  assert.ok(receipts > 0);
  assert.equal(forecastDay(operating).beams.lakeside.recentMaterials, receipts);
});
