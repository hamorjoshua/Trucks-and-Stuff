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
      'pinecrest': [20, 38.6],
      'ridgemill': [66.5, 44.8],
      'summit': [28.4, 57.3],
      'hollow': [60.8, 61.2],
      'frostport': [19.5, 84],
      'alderfalls': [68.6, 85.6],
    },
    // Each road follows the road painted in the art, traced point by point.
    tracks: {
      'pinecrest-summit': [[20, 38.6], [20.4, 39.7], [21, 40.7], [21.3, 41.7], [20.6, 43], [19.1, 44], [18, 45], [17.8, 46], [19.9, 47], [22.3, 49.4], [24, 51.3], [25.7, 53], [27.4, 54.6], [28.1, 56], [28.4, 57.3]],
      'ridgemill-hollow': [[66.5, 44.8], [66.3, 46.5], [66.8, 48.3], [67.9, 50.2], [68.4, 51.4], [67.9, 52.7], [66.2, 54], [63.4, 55.2], [61.2, 56.2], [60.3, 57.1], [60.1, 58.7], [60.6, 60], [60.8, 61.2]],
      'summit-hollow-food': [[28.4, 57.3], [32, 58.1], [36.3, 57.9], [39.2, 58.4], [42.1, 58.9], [45, 59.3], [48, 59.6], [51, 60], [53.4, 60.6], [56, 61], [58.5, 61.2], [60.8, 61.2]],
      'hollow-summit-materials': [[60.8, 61.2], [58.5, 61.2], [56, 61], [53.4, 60.6], [51, 60], [48, 59.6], [45, 59.3], [42.1, 58.9], [39.2, 58.4], [36.3, 57.9], [32, 58.1], [28.4, 57.3]],
      'summit-frostport-food': [[28.4, 57.3], [27, 59], [25.9, 60.7], [26.2, 62.8], [28, 65], [28.4, 67.1], [27.4, 69.2], [24.7, 71.4], [20.9, 73.1], [17.1, 74.8], [15.6, 76.9], [16.2, 79.5], [17.9, 82.1], [19.5, 84]],
      'summit-frostport-materials': [[28.4, 57.3], [27, 59], [25.9, 60.7], [26.2, 62.8], [28, 65], [28.4, 67.1], [27.4, 69.2], [24.7, 71.4], [20.9, 73.1], [17.1, 74.8], [15.6, 76.9], [16.2, 79.5], [17.9, 82.1], [19.5, 84]],
      'hollow-alderfalls-food': [[60.8, 61.2], [58.5, 62], [56.6, 62.8], [55.3, 64.2], [54.5, 66.4], [55.3, 68.6], [58, 70.8], [61.3, 72.7], [63, 75], [64, 77.2], [65.3, 79.4], [66.9, 81.7], [67.9, 83.9], [68.6, 85.6]],
      'hollow-alderfalls-materials': [[60.8, 61.2], [58.5, 62], [56.6, 62.8], [55.3, 64.2], [54.5, 66.4], [55.3, 68.6], [58, 70.8], [61.3, 72.7], [63, 75], [64, 77.2], [65.3, 79.4], [66.9, 81.7], [67.9, 83.9], [68.6, 85.6]],
      'oilworks-summit-heatingFuel': [[43.5, 32.2], [43.7, 33.7], [45.2, 35.4], [46.3, 37.1], [45.2, 39.2], [42.2, 41], [39.5, 42.7], [38.2, 44.2], [38, 46.2], [36.3, 48], [33.4, 49.4], [31, 50.5], [29.5, 51.9], [28.6, 53.5], [28.1, 54.9], [28.1, 56], [28.4, 57.3]],
      'summit-hollow-heatingFuel': [[28.4, 57.3], [32, 58.1], [36.3, 57.9], [39.2, 58.4], [42.1, 58.9], [45, 59.3], [48, 59.6], [51, 60], [53.4, 60.6], [56, 61], [58.5, 61.2], [60.8, 61.2]],
      'summit-frostport-heatingFuel': [[28.4, 57.3], [27, 59], [25.9, 60.7], [26.2, 62.8], [28, 65], [28.4, 67.1], [27.4, 69.2], [24.7, 71.4], [20.9, 73.1], [17.1, 74.8], [15.6, 76.9], [16.2, 79.5], [17.9, 82.1], [19.5, 84]],
      'hollow-alderfalls-heatingFuel': [[60.8, 61.2], [58.5, 62], [56.6, 62.8], [55.3, 64.2], [54.5, 66.4], [55.3, 68.6], [58, 70.8], [61.3, 72.7], [63, 75], [64, 77.2], [65.3, 79.4], [66.9, 81.7], [67.9, 83.9], [68.6, 85.6]],
      'spring-pass': [[43.5, 32.2], [46, 32], [50, 31.8], [54.6, 31.3], [59.4, 30.3], [63.5, 30.1], [68.8, 30.6], [72.4, 30.9], [75.6, 31.6], [79.7, 33.8], [83, 35.2], [84.2, 37], [84.6, 39.8], [84.2, 42.6], [84.6, 45.3], [83.8, 48.1], [82.2, 49.9], [80.5, 51.8], [79.3, 53.6], [78.9, 55.9], [79.3, 58.2], [81.1, 60.3], [83.1, 62.6], [83.6, 65.4], [82.3, 68.1], [80.3, 70], [77.8, 71.8], [76.2, 74.1], [75.4, 76.4], [75, 78.7], [72.9, 81], [70.5, 83.3], [68.6, 85.6]],
    },
  },
};
