import { day } from './offers.js';

export default {
  id: 'north',
  name: 'The North',
  story: false,
  theme: 'snow',

  // Offered by letter once cash first reaches `cash`; opening costs `cost`.
  unlock: { after: 'valley', cash: 20000, cost: 15000 },

  cargos: {
    heatingFuel: { name: 'Heating fuel', short: 'Fuel', noun: 'heating fuel', icon: 'fuel', color: '#906140', capacity: 8, rate: 57, stocked: true, trucks: { tanker: 22 } },
  },
  nodes: [
    { id: 'oilworks', name: 'Pass Oilworks', kind: 'mill', x: 47, y: 13, icon: 'fuel' },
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
    { id: 'oilworks-summit-heatingFuel', from: 'oilworks', to: 'summit', cargo: 'heatingFuel', km: 48 },
    { id: 'summit-hollow-heatingFuel', from: 'summit', to: 'hollow', cargo: 'heatingFuel', km: 48 },
    { id: 'summit-frostport-heatingFuel', from: 'summit', to: 'frostport', cargo: 'heatingFuel', km: 48 },
    { id: 'hollow-alderfalls-heatingFuel', from: 'hollow', to: 'alderfalls', cargo: 'heatingFuel', km: 48 },
  ],
  startingAssignments: [],
  serviceLane: 'pinecrest-summit',

  producers: {
    'oilworks': { cargo: 'heatingFuel', amount: 25, storage: 75 },
    pinecrest: { cargo: 'food', amount: 24, storage: 60 },
    ridgemill: { cargo: 'materials', amount: 26, storage: 70 },
  },
  markets: ['frostport', 'alderfalls'],
  orders: {
    frostport: { heatingFuel: 7, food: 10, materials: 8 },
    alderfalls: { heatingFuel: 7, food: 9, materials: 12 },
  },
  depots: {
    summit: { limit: { heatingFuel: 40, food: 50, materials: 40 }, opening: { heatingFuel: 8, food: 18, materials: 10 } },
    hollow: { limit: { heatingFuel: 40, food: 36, materials: 70 }, opening: { heatingFuel: 8, food: 8, materials: 24 } },
  },

  weather: [[0.45, 'clear'], [0.8, 'snow'], [0.92, 'deep-freeze'], [1, 'blizzard']],
  conditions: {
    snow: { name: 'Snow', detail: 'Trucks carry 3 fewer pallets and burn 20% more fuel.', icon: 'snowflake', payloadLoss: 3, fuel: 1.2 },
    'deep-freeze': { name: 'Deep freeze', detail: 'Food keeps without ice; fuel costs 30% more.', icon: 'snowflake', fuel: 1.3, noIce: true },
    blizzard: { name: 'Blizzard', detail: 'Mountain roads close for the day.', icon: 'snowflake', closes: ['pinecrest-summit', 'ridgemill-hollow'] },
  },

  expansions: {
    'spring-pass': {
      name: 'Spring Pass', cost: 2100, offer: day(64),
      terms: 'The pass is clear. A direct road from the oilworks to Alder Falls frees up the Hollow shuttle.',
      lane: { id: 'spring-pass', from: 'oilworks', to: 'alderfalls', cargo: 'heatingFuel', km: 82 },
    },
  },

  short: { pinecrest: 'Pinecrest', ridgemill: 'Ridge Mill', summit: 'Summit', hollow: 'Hollow', frostport: 'Frostport', alderfalls: 'Alder Falls' },
  roadNames: {},

  atlas: {
    image: 'north.webp',
    points: {
      'oilworks': [47, 17],
      'pinecrest': [17, 24],
      'ridgemill': [83, 25],
      'summit': [33, 49],
      'hollow': [71, 56],
      'frostport': [23, 83],
      'alderfalls': [80, 84],
    },
    hubs: {
      'oilworks': [47, 14],
      'pinecrest': [17, 21],
      'ridgemill': [83, 22],
      'summit': [33, 46],
      'hollow': [71, 53],
      'frostport': [23, 80],
      'alderfalls': [80, 81],
    },
    tracks: {
      'pinecrest-summit': [[17, 21], [26, 28], [24, 36], [33, 46]],
      'ridgemill-hollow': [[83, 22], [78, 32], [73, 40], [71, 53]],
      'summit-hollow-food': [[33, 46], [43, 50], [55, 48], [71, 53]],
      'hollow-summit-materials': [[71, 53], [55, 48], [43, 50], [33, 46]],
      'summit-frostport-food': [[33, 46], [30, 54], [34, 62], [27, 72], [23, 80]],
      'summit-frostport-materials': [[33, 46], [30, 54], [34, 62], [27, 72], [23, 80]],
      'hollow-alderfalls-food': [[71, 53], [62, 59], [70, 66], [69, 73], [80, 81]],
      'hollow-alderfalls-materials': [[71, 53], [62, 59], [70, 66], [69, 73], [80, 81]],
      'oilworks-summit-heatingFuel': [[47, 14], [43, 24], [45, 33], [33, 46]],
      'summit-hollow-heatingFuel': [[33, 46], [43, 50], [55, 48], [71, 53]],
      'summit-frostport-heatingFuel': [[33, 46], [30, 54], [34, 62], [27, 72], [23, 80]],
      'hollow-alderfalls-heatingFuel': [[71, 53], [62, 59], [70, 66], [69, 73], [80, 81]],
      'spring-pass': [[47, 14], [59, 27], [61, 37], [77, 44], [83, 61], [80, 81]],
    },
  },
};
