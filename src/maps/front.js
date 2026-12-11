// Region 3 (placeholder skeleton): an invaded territory. The company is asked to run wartime
// logistics: supply arrives at a rear railhead and moves up to small forward dumps, which serve
// garrisons, a field hospital and civilian relief. Numbers are a first pass; nothing here is
// balanced, and `conditions` and `unlock` are data only until the sim reads them.
// See docs/regions-design.md.

export default {
  id: 'front',
  name: 'The Front',
  story: false,
  theme: 'war',

  // Offered by letter once cash first reaches `cash` (after the North is open); opening costs `cost`.
  unlock: { after: 'north', cash: 45000, cost: 30000 },

  nodes: [
    { id: 'convoy-yard', name: 'Convoy Yard', kind: 'farm', x: 14, y: 20, icon: 'package' },
    { id: 'harlow-rail', name: 'Harlow Rail', kind: 'mill', x: 50, y: 12, icon: 'train-front' },
    { id: 'railhead', name: 'Railhead Depot', kind: 'depot', x: 34, y: 34, icon: 'warehouse' },
    { id: 'dump-east', name: 'East Dump', kind: 'depot', x: 70, y: 52, icon: 'warehouse' },
    { id: 'dump-west', name: 'West Dump', kind: 'depot', x: 24, y: 60, icon: 'warehouse' },
    { id: 'garrison', name: 'Fort Ash Garrison', kind: 'market', x: 84, y: 78, icon: 'shield-check' },
    { id: 'field-hospital', name: 'Field Hospital', kind: 'market', x: 52, y: 84, icon: 'circle-alert' },
    { id: 'millbrook', name: 'Millbrook Relief', kind: 'market', x: 14, y: 86, icon: 'store' },
  ],
  lanes: [
    { id: 'convoy-railhead', from: 'convoy-yard', to: 'railhead', cargo: 'food', km: 40 },
    { id: 'harlow-railhead', from: 'harlow-rail', to: 'railhead', cargo: 'materials', km: 36 },
    { id: 'railhead-east-food', from: 'railhead', to: 'dump-east', cargo: 'food', km: 52 },
    { id: 'railhead-east-materials', from: 'railhead', to: 'dump-east', cargo: 'materials', km: 52 },
    { id: 'railhead-west-food', from: 'railhead', to: 'dump-west', cargo: 'food', km: 34 },
    { id: 'railhead-west-materials', from: 'railhead', to: 'dump-west', cargo: 'materials', km: 34 },
    { id: 'east-garrison-food', from: 'dump-east', to: 'garrison', cargo: 'food', km: 30 },
    { id: 'east-garrison-materials', from: 'dump-east', to: 'garrison', cargo: 'materials', km: 30 },
    { id: 'east-hospital-food', from: 'dump-east', to: 'field-hospital', cargo: 'food', km: 28 },
    { id: 'west-hospital-materials', from: 'dump-west', to: 'field-hospital', cargo: 'materials', km: 32 },
    { id: 'west-millbrook-food', from: 'dump-west', to: 'millbrook', cargo: 'food', km: 26 },
  ],
  startingAssignments: [],
  serviceLane: 'convoy-railhead',

  producers: {
    'convoy-yard': { cargo: 'food', amount: 30, storage: 80 },
    'harlow-rail': { cargo: 'materials', amount: 28, storage: 80 },
  },
  markets: ['garrison', 'field-hospital', 'millbrook'],
  orders: {
    garrison: { food: 10, materials: 12 },
    'field-hospital': { food: 8, materials: 6 },
    millbrook: { food: 12 },
  },
  // A large rear depot and two small forward dumps.
  depots: {
    railhead: { limit: { food: 80, materials: 80 }, opening: { food: 30, materials: 30 } },
    'dump-east': { limit: { food: 30, materials: 30 }, opening: { food: 8, materials: 8 } },
    'dump-west': { limit: { food: 26, materials: 20 }, opening: { food: 8, materials: 4 } },
  },

  weather: [[0.55, 'clear'], [0.75, 'mud'], [0.87, 'rationing'], [0.95, 'air-raid'], [1, 'shelling']],
  // Data only for now: the effects a regional condition would have (see the design doc).
  conditions: {
    mud: { name: 'Mud', detail: 'Trucks carry 3 fewer pallets.', icon: 'cloud-rain', payloadLoss: 3 },
    rationing: { name: 'Fuel rationing', detail: 'Fuel costs 50% more.', icon: 'fuel', fuel: 1.5 },
    'air-raid': { name: 'Air raid', detail: 'Forward dumps load half their usual pallets.', icon: 'circle-alert', loadingRoom: 0.5 },
    shelling: { name: 'Shelling', detail: 'The East Dump road to Fort Ash is closed.', icon: 'circle-alert', closes: ['east-garrison-food', 'east-garrison-materials'] },
  },

  // Places and roads that join this region later, by letter, once a condition is met. How many and
  // what kind are still open: see src/maps/README.md (Expansions) and src/maps/offers.js.
  expansions: {},

  short: {
    'convoy-yard': 'Convoy Yard', 'harlow-rail': 'Harlow Rail', railhead: 'Railhead', 'dump-east': 'East Dump',
    'dump-west': 'West Dump', garrison: 'Fort Ash', 'field-hospital': 'Hospital', millbrook: 'Millbrook',
  },
  roadNames: {},

  atlas: { image: null, points: {}, hubs: {}, tracks: {} },
};
