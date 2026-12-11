// The set of cargos is open-ended: a map can bring a cargo of its own, and the game stocks,
// carries, sells and spoils it with no other code naming it.
import test from 'node:test';
import assert from 'node:assert/strict';

const field = {
  id: 'test-field', name: 'Test Field', story: false,
  cargos: {
    medicine: { name: 'Medical supplies', short: 'Medicine', noun: 'medical', icon: 'package', color: '#a33b3b',
      capacity: 8, rate: 60, stocked: true, chilled: true, perishable: { rate: 0.1, heat: 0.2 },
      trucks: { refrigerated: 12 }, away: { flatbed: 1 } },
  },
  nodes: [
    { id: 'farm', name: 'Farm', kind: 'farm', x: 10, y: 10, icon: 'wheat' },
    { id: 'lab', name: 'Lab', kind: 'mill', x: 90, y: 10, icon: 'factory' },
    { id: 'yard', name: 'Yard', kind: 'depot', x: 50, y: 50, icon: 'warehouse' },
    { id: 'town', name: 'Town', kind: 'market', x: 20, y: 80, icon: 'store' },
    { id: 'hospital', name: 'Hospital', kind: 'market', x: 80, y: 80, icon: 'store' },
  ],
  lanes: [
    { id: 'farm-yard', from: 'farm', to: 'yard', cargo: 'food', km: 40 },
    { id: 'lab-yard', from: 'lab', to: 'yard', cargo: 'medicine', km: 40 },
    { id: 'yard-town-food', from: 'yard', to: 'town', cargo: 'food', km: 30 },
    { id: 'yard-hospital-medicine', from: 'yard', to: 'hospital', cargo: 'medicine', km: 30 },
  ],
  startingAssignments: [2, 3, 2, 2],
  producers: {
    farm: { cargo: 'food', amount: 24, storage: 60 },
    lab: { cargo: 'medicine', amount: 20, storage: 50 },
  },
  orders: { town: { food: 12 }, hospital: { medicine: 10 } },
  depots: { yard: { limit: { food: 50, medicine: 40 }, opening: { food: 10, medicine: 10 } } },
  weather: [[1, 'clear']],
  atlas: { image: null, points: {}, hubs: {}, tracks: {} },
};
globalThis.__TRUCKS_MAP__ = field;
const sim = await import('../src/sim.js');

test('a map’s own cargo joins the registry and every stock count', () => {
  assert.ok(sim.CARGO_IDS.includes('medicine'));
  assert.deepEqual(Object.keys(sim.cargoCounts()), sim.CARGO_IDS);
  assert.equal(sim.truckCapacity('standard', 'medicine'), 8, 'falls back to the cargo’s capacity');
  assert.equal(sim.truckCapacity('refrigerated', 'medicine'), 12, 'the cargo’s per-type figure');
  assert.equal(sim.truckCapacity('flatbed', 'beams'), 1, 'truck types still set their own figures');
  assert.equal(sim.listCargos({ food: 1, materials: 2, medicine: 3 }), '1 food, 2 materials and 3 medicine');
  const state = sim.newGame(0);
  assert.equal(state.nodes.yard.stock.medicine >= 0, true);
});

test('the new cargo is produced, carried, sold and spoils like any other', () => {
  let state = sim.newGame(0);
  let delivered = 0, spoiled = 0, revenue = 0;
  for (let day = 0; day < 20; day++) {
    state = sim.advanceDay(state);
    delivered += state.report.delivered.medicine;
    spoiled += state.report.spoiled.medicine;
    assert.equal(state.report.demand.town.medicine, 0, 'the town orders no medicine');
    assert.ok(state.report.demand.hospital.medicine > 0);
    assert.ok(state.nodes.yard.stock.medicine <= 40);
    assert.ok(Number.isFinite(state.cash));
    revenue += state.report.revenue;
  }
  assert.ok(delivered > 0, 'medicine reached the hospital');
  assert.ok(spoiled > 0, 'stored medicine spoils');
  assert.ok(revenue > 0);
  const forecast = sim.forecastDay(state);
  assert.ok('medicine' in forecast.delivered);
});
