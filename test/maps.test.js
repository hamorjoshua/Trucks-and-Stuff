// A second map, with two depots and a shuttle road between them, runs on the same game.
// The map is handed in before the game loads, as a save naming it would.
import test from 'node:test';
import assert from 'node:assert/strict';

const north = {
  id: 'test-north', name: 'Test North', story: false,
  nodes: [
    { id: 'pinefarm', name: 'Pine Farm', kind: 'farm', x: 10, y: 10, icon: 'wheat' },
    { id: 'ironmill', name: 'Iron Mill', kind: 'mill', x: 90, y: 10, icon: 'factory' },
    { id: 'eastyard', name: 'East Yard', kind: 'depot', x: 30, y: 40, icon: 'warehouse' },
    { id: 'westyard', name: 'West Yard', kind: 'depot', x: 70, y: 40, icon: 'warehouse' },
    { id: 'harbor', name: 'Harbor', kind: 'market', x: 20, y: 80, icon: 'store' },
    { id: 'summit', name: 'Summit', kind: 'market', x: 80, y: 80, icon: 'store' },
  ],
  lanes: [
    { id: 'pinefarm-eastyard', from: 'pinefarm', to: 'eastyard', cargo: 'food', km: 50 },
    { id: 'ironmill-westyard', from: 'ironmill', to: 'westyard', cargo: 'materials', km: 55 },
    { id: 'eastyard-westyard-food', from: 'eastyard', to: 'westyard', cargo: 'food', km: 40 },
    { id: 'eastyard-harbor-food', from: 'eastyard', to: 'harbor', cargo: 'food', km: 60 },
    { id: 'westyard-summit-food', from: 'westyard', to: 'summit', cargo: 'food', km: 45 },
    { id: 'westyard-summit-materials', from: 'westyard', to: 'summit', cargo: 'materials', km: 45 },
    { id: 'westyard-harbor-materials', from: 'westyard', to: 'harbor', cargo: 'materials', km: 70 },
  ],
  startingAssignments: [2, 2, 1, 1, 1, 1, 1],
  producers: {
    pinefarm: { cargo: 'food', amount: 30, storage: 70 },
    ironmill: { cargo: 'materials', amount: 28, storage: 70 },
  },
  orders: { harbor: { food: 12, materials: 10 }, summit: { food: 10, materials: 12 } },
  depots: {
    eastyard: { limit: { food: 60, materials: 20 }, opening: { food: 20 } },
    westyard: { limit: { food: 40, materials: 80 }, opening: { food: 10, materials: 30 } },
  },
  weather: [[0.7, 'clear'], [1, 'rain']],
  atlas: { image: 'atlas.webp', points: {}, hubs: {}, tracks: {} },
};
globalThis.__TRUCKS_MAP__ = north;
const sim = await import('../src/sim.js');
const until = (state, day) => {
  while (state.day < day) state = sim.advanceDay(state);
  return state;
};

test('a map without the valley story starts with only its own places, roads and depots', () => {
  const state = sim.newGame(0);
  assert.equal(state.mapId, 'test-north');
  assert.deepEqual(Object.keys(state.nodes).sort(), north.nodes.map(n => n.id).sort());
  assert.deepEqual(Object.keys(state.lanes).sort(), north.lanes.map(l => l.id).sort());
  assert.deepEqual(sim.DEPOT_IDS, ['eastyard', 'westyard']);
  assert.ok(sim.isDepot('westyard') && !sim.isDepot('harbor'));
  assert.equal(sim.warehouseCapacity('eastyard', 'food'), 60);
  assert.equal(Object.keys(sim.DISRUPTIONS).length, 0);
  assert.equal(state.trucks, state.fleet.length);
});

test('each depot keeps its own stock within its own limits, and the shuttle moves food between them', () => {
  let state = sim.newGame(0);
  let shuttled = 0;
  for (let day = 0; day < 40; day++) {
    state = sim.advanceDay(state);
    shuttled += state.report.lanes['eastyard-westyard-food'].quantity;
    for (const id of sim.DEPOT_IDS) {
      for (const cargo of ['food', 'materials']) {
        assert.ok(state.nodes[id].stock[cargo] >= 0, `${id} ${cargo} below zero`);
        assert.ok(state.nodes[id].stock[cargo] <= north.depots[id].limit[cargo], `${id} ${cargo} over its limit`);
      }
    }
    assert.ok(Number.isFinite(state.cash));
  }
  assert.ok(shuttled > 0, 'the shuttle road carried food from East Yard to West Yard');
});

test('the forecast reports each depot’s outbound demand separately', () => {
  const state = until(sim.newGame(0), 5);
  const [, next] = sim.forecastWeek(state, 2);
  assert.deepEqual(Object.keys(next.depotDemand).sort(), ['eastyard', 'westyard']);
  assert.ok(next.depotDemand.westyard.materials > 0);
  assert.equal(next.depotDemand.eastyard.materials, 0);
});

test('away work fills each depot from its own supply roads', () => {
  const state = until(sim.newGame(0), 3);
  const { state: after, away } = sim.catchUp(state, state.savedAt + sim.AWAY_BLOCK_MS * 6);
  assert.equal(away.blocks, 6);
  assert.ok(after.nodes.eastyard.stock.food >= state.nodes.eastyard.stock.food);
  assert.ok(after.nodes.westyard.stock.materials >= state.nodes.westyard.stock.materials);
  assert.ok(after.nodes.westyard.stock.materials <= 80);
});
