// Expansions are open-ended: any region can list places and roads that join later, offered by
// letter when a condition holds. This stub map has three of different kinds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { day, cash, carried, opened, all } from '../src/maps/offers.js';

const field = {
  id: 'test-expand', name: 'Test Expand', story: false,
  nodes: [
    { id: 'farm', name: 'Farm', kind: 'farm', x: 10, y: 10, icon: 'wheat' },
    { id: 'mill', name: 'Mill', kind: 'mill', x: 90, y: 10, icon: 'factory' },
    { id: 'yard', name: 'Yard', kind: 'depot', x: 50, y: 50, icon: 'warehouse' },
    { id: 'town', name: 'Town', kind: 'market', x: 20, y: 80, icon: 'store' },
  ],
  lanes: [
    { id: 'farm-yard', from: 'farm', to: 'yard', cargo: 'food', km: 40 },
    { id: 'mill-yard', from: 'mill', to: 'yard', cargo: 'materials', km: 40 },
    { id: 'yard-town-food', from: 'yard', to: 'town', cargo: 'food', km: 30 },
    { id: 'yard-town-materials', from: 'yard', to: 'town', cargo: 'materials', km: 30 },
  ],
  startingAssignments: [3, 2, 2, 2],
  producers: { farm: { cargo: 'food', amount: 30, storage: 70 }, mill: { cargo: 'materials', amount: 24, storage: 60 } },
  orders: { town: { food: 10, materials: 10 } },
  depots: { yard: { limit: { food: 60, materials: 60 }, opening: { food: 10, materials: 10 } } },
  weather: [[1, 'clear']],
  atlas: { image: null, points: {}, hubs: {}, tracks: {} },
  expansions: {
    clinic: {
      node: { id: 'clinic', name: 'Clinic', kind: 'market', x: 80, y: 80, icon: 'store' },
      lanes: [{ id: 'yard-clinic-food', from: 'yard', to: 'clinic', cargo: 'food', km: 35 }],
      order: { food: 6 },
      cost: 500, terms: 'A clinic wants daily food.',
      offer: all(day(4), cash(0)),
    },
    bypass: {
      name: 'Farm bypass',
      lanes: [{ id: 'farm-town', from: 'farm', to: 'town', cargo: 'food', km: 60 }],
      cost: 300, terms: 'A direct road from the farm to town.',
      offer: carried(['farm-yard'], 40, 'farm pallets'),
    },
    annex: {
      node: { id: 'annex', name: 'Annex Depot', kind: 'depot', x: 70, y: 40, icon: 'warehouse' },
      lanes: [{ id: 'yard-annex-food', from: 'yard', to: 'annex', cargo: 'food', km: 20 },
        { id: 'annex-clinic-food', from: 'annex', to: 'clinic', cargo: 'food', km: 20 }],
      depot: { limit: { food: 30 }, opening: { food: 5 } },
      cost: 800, terms: 'A second depot near the clinic.',
      offer: opened('clinic', 'Clinic'),
    },
  },
};
globalThis.__TRUCKS_MAP__ = field;
const sim = await import('../src/sim.js');
const { SITES, siteOpen, growthProgress } = await import('../src/growth.js');
const maps = await import('../src/maps/index.js');
const spare = (state) => ['yard-town-materials', 'mill-yard', 'yard-town-food']
  .map(id => sim.roster(state, id)[0]).find(Boolean).id;

test('expansions are known from the start but join only when opened', () => {
  assert.deepEqual(Object.keys(SITES), ['clinic', 'bypass', 'annex']);
  assert.ok(sim.allNodes.some(n => n.id === 'annex') && sim.allLanes.some(l => l.id === 'farm-town'));
  assert.ok(maps.isDepot('annex'));
  assert.equal(maps.regionOf('clinic').id, 'test-expand');
  const state = sim.newGame(0);
  assert.ok(!state.nodes.clinic && !state.lanes['farm-town'] && !state.nodes.annex);
});

test('each offer goes out when its condition holds, and opening adds its place and roads', () => {
  let state = sim.newGame(0);
  while (state.day < 3) state = sim.advanceDay(state);
  assert.ok(!state.growth?.offers.clinic, 'no clinic offer before day 4');
  while (!state.growth?.offers.clinic) state = sim.advanceDay(state);
  assert.equal(state.growth.offers.clinic, 4);
  assert.match(growthProgress(state, 'clinic'), /Day 4\/4/);
  assert.ok(!state.growth.offers.annex, 'the annex waits for the clinic');

  state = sim.openSite(state, 'clinic', spare(state), true);
  assert.ok(siteOpen(state, 'clinic') && state.lanes['yard-clinic-food'].trucks === 1);
  assert.equal(state.priority, 'yard-clinic-food');
  let delivered = 0;
  for (let i = 0; i < 6; i++) {
    state = sim.advanceDay(state);
    delivered += state.report.marketDeliveries.clinic?.food ?? 0;
  }
  assert.ok(delivered > 0, 'the clinic receives food');
  assert.ok(state.growth.offers.annex, 'the annex is offered once the clinic is open');
  assert.ok(state.growth.offers.bypass, 'the bypass is offered after 40 farm pallets');
  assert.ok(state.carried['farm-yard'] >= 40);

  state = sim.openSite(state, 'bypass', spare(state));
  assert.ok(siteOpen(state, 'bypass') && state.lanes['farm-town'].trucks === 1);
  state = sim.openSite(state, 'annex', spare(state));
  assert.equal(state.nodes.annex.stock.food, 5, 'a new depot starts with its opening stock');
  assert.equal(state.lanes['annex-clinic-food'].trucks, 0);
  state = sim.advanceDay(state);
  assert.ok(Number.isFinite(state.cash));
});
