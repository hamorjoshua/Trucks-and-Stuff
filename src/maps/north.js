// Region 2 (placeholder): the snowbound north, served from two depots. Its numbers are a first
// pass and its art is not painted yet, so places sit at their coordinates on a plain snowfield
// and roads run straight. It is not opened in normal play yet; ?regions=all previews it.

export default {
  id: 'north',
  name: 'The North',
  story: false,
  snow: true,
  theme: 'snow',

  // Offered by letter once cash first reaches `cash`; opening costs `cost`. Data only until the sim reads it.
  unlock: { after: 'valley', cash: 20000, cost: 15000 },

  nodes: [
    { id: 'pinecrest', name: 'Pinecrest Farms', kind: 'farm', x: 18, y: 22, icon: 'wheat' },
    { id: 'ridgemill', name: 'Ridge Mill', kind: 'mill', x: 80, y: 20, icon: 'factory' },
    { id: 'summit', name: 'Summit Depot', kind: 'depot', x: 34, y: 46, icon: 'warehouse' },
    { id: 'hollow', name: 'Hollow Depot', kind: 'depot', x: 66, y: 52, icon: 'warehouse' },
    { id: 'frostport', name: 'Frostport', kind: 'market', x: 20, y: 80, icon: 'store' },
    { id: 'alderfalls', name: 'Alder Falls', kind: 'market', x: 78, y: 82, icon: 'store' },
  ],
  lanes: [
    { id: 'pinecrest-summit', from: 'pinecrest', to: 'summit', cargo: 'food', km: 58 },
    { id: 'ridgemill-hollow', from: 'ridgemill', to: 'hollow', cargo: 'materials', km: 64 },
    { id: 'summit-hollow-food', from: 'summit', to: 'hollow', cargo: 'food', km: 44 },
    { id: 'hollow-summit-materials', from: 'hollow', to: 'summit', cargo: 'materials', km: 44 },
    { id: 'summit-frostport-food', from: 'summit', to: 'frostport', cargo: 'food', km: 62 },
    { id: 'summit-frostport-materials', from: 'summit', to: 'frostport', cargo: 'materials', km: 62 },
    { id: 'hollow-alderfalls-food', from: 'hollow', to: 'alderfalls', cargo: 'food', km: 55 },
    { id: 'hollow-alderfalls-materials', from: 'hollow', to: 'alderfalls', cargo: 'materials', km: 55 },
  ],
  startingAssignments: [],
  serviceLane: 'pinecrest-summit',

  producers: {
    pinecrest: { cargo: 'food', amount: 24, storage: 60 },
    ridgemill: { cargo: 'materials', amount: 26, storage: 70 },
  },
  markets: ['frostport', 'alderfalls'],
  orders: {
    frostport: { food: 10, materials: 8 },
    alderfalls: { food: 9, materials: 12 },
  },
  depots: {
    summit: { limit: { food: 50, materials: 40 }, opening: { food: 18, materials: 10 } },
    hollow: { limit: { food: 36, materials: 70 }, opening: { food: 8, materials: 24 } },
  },

  weather: [[0.45, 'clear'], [0.8, 'snow'], [0.92, 'deep-freeze'], [1, 'blizzard']],
  // Data only for now: the effects a regional condition would have (see docs/regions-design.md).
  conditions: {
    snow: { name: 'Snow', detail: 'Trucks carry 3 fewer pallets and burn 20% more fuel.', icon: 'snowflake', payloadLoss: 3, fuel: 1.2 },
    'deep-freeze': { name: 'Deep freeze', detail: 'Food keeps without ice; fuel costs 30% more.', icon: 'snowflake', fuel: 1.3, noIce: true },
    blizzard: { name: 'Blizzard', detail: 'Mountain roads close for the day.', icon: 'snowflake', closes: ['pinecrest-summit', 'ridgemill-hollow'] },
  },

  // Places and roads that join this region later, by letter, once a condition is met. How many and
  // what kind are still open: see src/maps/README.md (Expansions) and src/maps/offers.js.
  expansions: {},

  short: { pinecrest: 'Pinecrest', ridgemill: 'Ridge Mill', summit: 'Summit', hollow: 'Hollow', frostport: 'Frostport', alderfalls: 'Alder Falls' },
  roadNames: {},

  // No painting yet: a snowfield stands in, and places and roads use their coordinates.
  atlas: { image: null, points: {}, hubs: {}, tracks: {} },
};
