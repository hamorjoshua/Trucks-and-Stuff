import { advanceDay, forecastDay, newGame } from '../src/sim.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { conditionsNote, docketLimit } from '../src/dispatch/docket.js';

const lane = { from: 'crossroads', to: 'lakeside', cargo: 'food', km: 60 };
const forecast = { truckCapacity: 8, remaining: 15, quantity: 8, stock: 8 };

test('an unmet order at truck capacity points to truck space, including a stock tie', () => {
  assert.equal(docketLimit(lane, forecast), 'trucks');
  assert.equal(docketLimit(lane, { ...forecast, quantity: 4, stock: 4 }), 'stock');
  assert.equal(docketLimit(lane, { ...forecast, quantity: 4, blocked: 'crew' }), 'crew');
  assert.equal(docketLimit(lane, { ...forecast, quantity: 0, blocked: 'closed' }), 'road');
});

test('at loading, customer demand and depot space bound the shipment', () => {
  const covered = { ...forecast, remaining: 4, quantity: 4 };
  assert.equal(docketLimit(lane, covered), 'order');
  assert.equal(docketLimit({ ...lane, to: 'crossroads' }, covered), 'space');
});

test('conditions explain the applicable cooling spaces per truck', () => {
  assert.match(conditionsNote(lane, 'heatwave', false), /Heatwave: ice takes 4 pallets per standard/);
  assert.match(conditionsNote({ ...lane, km: 113 }, 'heatwave', false), /Long-haul cooling: ice takes 5/);
  assert.match(conditionsNote(lane, 'rain', false), /2 pallets per truck/);
});

test('truck segments account for every shipped pallet and every unused space', () => {
  let state = newGame();
  let partial = false, empty = false, loaded = false, mixedShortfall = false;
  for (let day = 1; day <= 15; day++) {
    for (const run of Object.values(forecastDay(state).lanes)) {
      let shipped = 0, unused = 0;
      for (const truck of run.trucks) {
        assert.ok(truck.loaded >= 0 && truck.loaded <= truck.capacity);
        shipped += truck.loaded;
        unused += truck.capacity - truck.loaded;
        partial ||= truck.loaded > 0 && truck.loaded < truck.capacity;
        empty ||= truck.loaded === 0 && truck.capacity > 0;
        loaded ||= truck.loaded > 0 && truck.loaded === truck.capacity;
      }
      assert.equal(shipped, run.quantity);
      assert.equal(shipped + unused, run.truckCapacity);
      mixedShortfall ||= unused > 0 && run.remaining > shipped;
    }
    state = advanceDay(state);
  }
  assert.ok(partial && empty && loaded && mixedShortfall);
});

test('routes into the depot are measured against supply, not empty depot space', async () => {
  const { allLanes, advanceDay, forecastDay, newGame } = await import('../src/sim.js');
  const { laneTarget, docketLimit } = await import('../src/dispatch/docket.js');
  const { loadBar } = await import('../src/dispatch/load-bar.js');
  let state = newGame(0);
  for (let day = 0; day < 3; day++) state = advanceDay(state, { announce: false });
  const lane = allLanes.find(l => l.from === 'bayport' && l.to === 'crossroads');
  const run = forecastDay(state).lanes[lane.id];
  assert.ok(run.remaining > run.stock, 'the depot has more room than Bayport has freight');
  assert.equal(run.quantity, run.stock);
  assert.equal(laneTarget(lane, run).gap, 0);
  assert.equal(docketLimit(lane, run), 'supplied');
  const html = loadBar(lane, run, 'Bayport');
  assert.doesNotMatch(html, /short-flag/);
  assert.match(html, new RegExp(`On hand <b>${run.stock} plt</b>`));
});
