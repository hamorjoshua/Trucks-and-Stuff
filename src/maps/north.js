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
      'oilworks': [46, 27],
      'pinecrest': [16, 37],
      'ridgemill': [70, 41],
      'summit': [38.5, 54.5],
      'hollow': [69.5, 64.5],
      'frostport': [26, 82],
      'alderfalls': [73, 88],
    },
    // Every road into a place ends at that place's one junction point.
    hubs: {
      'oilworks': [43.5, 32.2],
      'pinecrest': [20.8, 38.8],
      'ridgemill': [66.5, 44.8],
      'summit': [28.4, 57.3],
      'hollow': [60.8, 61.2],
      'frostport': [19.5, 84],
      'alderfalls': [68.6, 85.6],
    },
    // Each road follows the road painted in the art, traced point by point.
    tracks: {
      'pinecrest-summit': [[20.8, 38.8], [21.3, 39.6], [21.5, 40.8], [21.1, 42], [19.7, 43.5], [18.6, 44.7], [17.9, 45.9], [18.6, 47.5], [20.4, 49.1], [22.5, 50.7], [24.3, 52.3], [25.7, 53.9], [27, 55.5], [28.4, 57.3]],
      'ridgemill-hollow': [[66.5, 44.8], [66.3, 46.5], [66.8, 48.3], [67.9, 50.2], [68.4, 51.4], [67.9, 52.7], [66.2, 54], [63.4, 55.2], [61.2, 56.2], [60.3, 57.1], [60.1, 58.7], [60.6, 60], [60.8, 61.2]],
      'summit-hollow-food': [[28.4, 57.3], [32, 58.1], [36.3, 57.9], [39.2, 58.4], [42.1, 58.9], [45, 59.3], [48, 59.6], [51, 60], [53.4, 60.6], [56, 61], [58.5, 61.2], [60.8, 61.2]],
      'hollow-summit-materials': [[60.8, 61.2], [58.5, 61.2], [56, 61], [53.4, 60.6], [51, 60], [48, 59.6], [45, 59.3], [42.1, 58.9], [39.2, 58.4], [36.3, 57.9], [32, 58.1], [28.4, 57.3]],
      'summit-frostport-food': [[28.4, 57.3], [28, 58.2], [27.1, 59.1], [26.3, 60.3], [25.9, 61.5], [26.1, 62.9], [26.9, 64.4], [28.2, 65.6], [29.1, 66.8], [29.3, 68.2], [27.2, 70.7], [24.3, 72.3], [20.8, 73.5], [17.2, 74.7], [15.4, 76.3], [15.1, 78.3], [15.8, 80.3], [16.9, 82.3], [18.3, 83.7], [19.5, 84]],
      'summit-frostport-materials': [[28.4, 57.3], [28, 58.2], [27.1, 59.1], [26.3, 60.3], [25.9, 61.5], [26.1, 62.9], [26.9, 64.4], [28.2, 65.6], [29.1, 66.8], [29.3, 68.2], [27.2, 70.7], [24.3, 72.3], [20.8, 73.5], [17.2, 74.7], [15.4, 76.3], [15.1, 78.3], [15.8, 80.3], [16.9, 82.3], [18.3, 83.7], [19.5, 84]],
      'hollow-alderfalls-food': [[60.8, 61.2], [59.1, 62.4], [56.6, 64], [54.9, 66.4], [54.5, 68.4], [55.9, 70.4], [59.1, 72.3], [60.5, 74.3], [61.2, 76.7], [63, 79.5], [65.5, 81.9], [67.6, 84.3], [68.6, 85.6]],
      'hollow-alderfalls-materials': [[60.8, 61.2], [59.1, 62.4], [56.6, 64], [54.9, 66.4], [54.5, 68.4], [55.9, 70.4], [59.1, 72.3], [60.5, 74.3], [61.2, 76.7], [63, 79.5], [65.5, 81.9], [67.6, 84.3], [68.6, 85.6]],
      'oilworks-summit-heatingFuel': [[43.5, 32.2], [43.1, 33.2], [43.8, 34.8], [45.6, 36.4], [46.7, 38], [45.9, 39.6], [43.5, 41], [41, 42.1], [39.2, 43.5], [38.5, 45.1], [38.1, 46.7], [36.4, 48.3], [33.5, 49.5], [30.7, 50.7], [28.9, 52.3], [28.2, 54.3], [28.1, 55.9], [28.4, 57.3]],
      'summit-hollow-heatingFuel': [[28.4, 57.3], [32, 58.1], [36.3, 57.9], [39.2, 58.4], [42.1, 58.9], [45, 59.3], [48, 59.6], [51, 60], [53.4, 60.6], [56, 61], [58.5, 61.2], [60.8, 61.2]],
      'summit-frostport-heatingFuel': [[28.4, 57.3], [28, 58.2], [27.1, 59.1], [26.3, 60.3], [25.9, 61.5], [26.1, 62.9], [26.9, 64.4], [28.2, 65.6], [29.1, 66.8], [29.3, 68.2], [27.2, 70.7], [24.3, 72.3], [20.8, 73.5], [17.2, 74.7], [15.4, 76.3], [15.1, 78.3], [15.8, 80.3], [16.9, 82.3], [18.3, 83.7], [19.5, 84]],
      'hollow-alderfalls-heatingFuel': [[60.8, 61.2], [59.1, 62.4], [56.6, 64], [54.9, 66.4], [54.5, 68.4], [55.9, 70.4], [59.1, 72.3], [60.5, 74.3], [61.2, 76.7], [63, 79.5], [65.5, 81.9], [67.6, 84.3], [68.6, 85.6]],
      'spring-pass': [[43.5, 32.2], [46, 32], [50.3, 32], [53.1, 31.9], [55.9, 31.6], [59.5, 30.2], [63, 30], [67.3, 30.7], [71.5, 31.3], [75.1, 32.6], [77.4, 33.6], [80, 34], [82.9, 35.2], [84.3, 37.2], [85, 39.2], [84.7, 41.6], [84.9, 43.9], [84.7, 46.7], [82.9, 49.1], [80.8, 51.1], [79.3, 53.1], [79, 55.5], [79.7, 57.9], [82.2, 60.8], [83.9, 63.2], [84.7, 66], [83.6, 68.4], [80.8, 70.4], [78.6, 72.3], [77.2, 74.7], [76.5, 77.1], [75.4, 79.5], [73, 81.9], [70.5, 83.9], [68.6, 85.6]],
    },
  },
};
