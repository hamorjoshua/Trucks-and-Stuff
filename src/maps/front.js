import { carried } from './offers.js';

export default {
  id: 'front',
  name: 'The Front',
  story: false,
  tariff: { daily: 150, multiplier: 0.85 },
  theme: 'war',

  // Offered by letter once cash first reaches `cash` (after the North is open); opening costs `cost`.
  unlock: { after: 'north', cash: 45000, cost: 30000 },

  cargos: {
    ammunition: { name: 'Ammunition', short: 'Ammo', noun: 'ammunition', icon: 'boxes', color: '#646741', capacity: 0, rate: 66, stocked: true, trucks: { flatbed: 12 } },
    medicine: { name: 'Medical supplies', short: 'Medicine', noun: 'medical supplies', icon: 'package', color: '#9c4a41', capacity: 6, rate: 79, stocked: true, chilled: true, trucks: { refrigerated: 14 } },
  },
  nodes: [
    { id: 'dispensary', name: 'Dispensary', kind: 'mill', x: 12, y: 42, icon: 'package' },
    { id: 'stores', name: 'Ordnance Stores', kind: 'mill', x: 76, y: 19, icon: 'boxes' },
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
    { id: 'stores-railhead-ammunition', from: 'stores', to: 'railhead', cargo: 'ammunition', km: 34 },
    { id: 'railhead-dump-east-ammunition', from: 'railhead', to: 'dump-east', cargo: 'ammunition', km: 34 },
    { id: 'dump-east-garrison-ammunition', from: 'dump-east', to: 'garrison', cargo: 'ammunition', km: 34 },
    { id: 'dispensary-railhead-medicine', from: 'dispensary', to: 'railhead', cargo: 'medicine', km: 34 },
    { id: 'railhead-dump-west-medicine', from: 'railhead', to: 'dump-west', cargo: 'medicine', km: 34 },
    { id: 'dump-west-field-hospital-medicine', from: 'dump-west', to: 'field-hospital', cargo: 'medicine', km: 34 },
  ],
  startingAssignments: [],
  serviceLane: 'convoy-railhead',

  producers: {
    'dispensary': { cargo: 'medicine', amount: 14, storage: 42 },
    'stores': { cargo: 'ammunition', amount: 14, storage: 42 },
    'convoy-yard': { cargo: 'food', amount: 30, storage: 80 },
    'harlow-rail': { cargo: 'materials', amount: 28, storage: 80 },
  },
  markets: ['garrison', 'field-hospital', 'millbrook'],
  orders: {
    garrison: { ammunition: 8, food: 10, materials: 12 },
    'field-hospital': { medicine: 7, food: 8, materials: 6 },
    millbrook: { food: 12 },
  },
  // A large rear depot and two small forward dumps.
  depots: {
    railhead: { limit: { medicine: 50, ammunition: 50, food: 80, materials: 80 }, opening: { food: 30, materials: 30 } },
    'dump-east': { dailyLoading: 36, limit: { ammunition: 24, food: 30, materials: 30 }, opening: { food: 8, materials: 8 } },
    'dump-west': { dailyLoading: 32, limit: { medicine: 24, food: 26, materials: 20 }, opening: { food: 8, materials: 4 } },
  },

  weather: [[0.55, 'clear'], [0.75, 'mud'], [0.87, 'rationing'], [0.95, 'air-raid'], [1, 'shelling']],
  conditions: {
    mud: { name: 'Mud', detail: 'Trucks carry 3 fewer pallets.', icon: 'cloud-rain', payloadLoss: 3 },
    rationing: { name: 'Fuel rationing', detail: 'Fuel costs 50% more.', icon: 'fuel', fuel: 1.5 },
    'air-raid': { name: 'Air raid', detail: 'Forward dumps load half their usual pallets.', icon: 'circle-alert', loadingRoom: 0.5 },
    shelling: { name: 'Shelling', detail: 'The East Dump road to Fort Ash is closed.', icon: 'circle-alert', closes: ['east-garrison-food', 'east-garrison-materials', 'dump-east-garrison-ammunition'] },
  },

  expansions: {
    'ridge-dump': {
      node: { id: 'ridge-dump', name: 'Ridge Dump', kind: 'depot', x: 79, y: 36, icon: 'warehouse' },
      depot: { dailyLoading: 18, limit: { food: 24 }, opening: { food: 8 } },
      cost: 3200, offer: carried(['railhead-east-food', 'railhead-west-food'], 90, 'forward food pallets'),
      terms: 'The line has moved. Establish a forward dump on the ridge to supply Fort Ash by a second road.',
      lanes: [
        { id: 'railhead-ridge', from: 'railhead', to: 'ridge-dump', cargo: 'food', km: 45 },
        { id: 'ridge-garrison', from: 'ridge-dump', to: 'garrison', cargo: 'food', km: 23 },
      ],
    },
  },

  short: {
    'convoy-yard': 'Convoy Yard', 'harlow-rail': 'Harlow Rail', railhead: 'Railhead', 'dump-east': 'East Dump',
    'dump-west': 'West Dump', garrison: 'Fort Ash', 'field-hospital': 'Hospital', millbrook: 'Millbrook',
  },
  roadNames: {},

  atlas: {
    image: 'front.webp',
    points: {
      'convoy-yard': [18, 28],
      'harlow-rail': [52, 28.5],
      'stores': [80, 31.5],
      'railhead': [57, 46],
      'dispensary': [19.5, 54.5],
      'dump-west': [20.5, 61.5],
      'dump-east': [76, 57.5],
      'ridge-dump': [51, 59],
      'garrison': [77, 80.5],
      'field-hospital': [53, 86],
      'millbrook': [20, 84],
    },
    // Every road into a place ends at that place's one junction point.
    hubs: {
      'convoy-yard': [22.8, 30.3],
      'harlow-rail': [45.5, 30.2],
      'stores': [73, 33.5],
      'railhead': [48, 50],
      'dispensary': [24, 57.6],
      'dump-west': [30.3, 63.5],
      'dump-east': [68.5, 61.6],
      'ridge-dump': [61.5, 56.4],
      'garrison': [80, 76.5],
      'field-hospital': [48.5, 83],
      'millbrook': [18, 80],
    },
    // Each road follows the road painted in the art, traced point by point.
    tracks: {
      'convoy-railhead': [[22.8, 30.3], [23.7, 31.3], [25, 32.2], [26.8, 32.9], [28.8, 33.3], [30.7, 33.8], [32.3, 34.6], [33.4, 35.5], [33, 36.7], [32, 37.9], [32.2, 39.2], [33.8, 40.1], [35.7, 40.9], [37.5, 41.7], [39.2, 42.5], [40, 43.5], [39.9, 44.8], [40.6, 45.9], [40.7, 47.1], [41.1, 48.3], [40.9, 49.6], [42.3, 50.5], [44.6, 51.1], [47, 50.8], [48, 50]],
      'harlow-railhead': [[45.5, 30.2], [43.6, 30.4], [41.6, 30.7], [39.6, 31.2], [38, 31.8], [36.8, 32.7], [36.1, 33.8], [35.4, 35], [33.9, 36], [32.6, 37.1], [31.9, 38.4], [32.6, 39.5], [34.4, 40.4], [36.4, 41.1], [38.1, 41.9], [39.6, 42.8], [40, 43.9], [40, 45.1], [40.8, 46.3], [40.9, 47.5], [41, 48.7], [41, 50], [43.1, 50.7], [45.4, 51.1], [47.6, 50.5], [48, 50]],
      'railhead-east-food': [[48, 50], [50.2, 50.4], [51.7, 51.4], [53.5, 52], [54.6, 53.3], [56.7, 54], [58.4, 54.6], [59.8, 55.3], [60.9, 56.2], [61.9, 57.1], [62.9, 58.1], [63.9, 59.1], [65.1, 60], [66.8, 60.8], [68.5, 61.6]],
      'railhead-east-materials': [[48, 50], [50.2, 50.4], [51.7, 51.4], [53.5, 52], [54.6, 53.3], [56.7, 54], [58.4, 54.6], [59.8, 55.3], [60.9, 56.2], [61.9, 57.1], [62.9, 58.1], [63.9, 59.1], [65.1, 60], [66.8, 60.8], [68.5, 61.6]],
      'railhead-west-food': [[48, 50], [46.3, 51], [43.9, 50.9], [41.8, 50.4], [40.4, 51.4], [39.3, 52.4], [37.7, 53.1], [36.1, 54], [34.5, 54.8], [33.1, 55.7], [31.9, 56.6], [31.1, 57.7], [31.5, 59], [31.9, 60.3], [31.4, 61.6], [30.4, 62.7], [30.3, 63.5]],
      'railhead-west-materials': [[48, 50], [46.3, 51], [43.9, 50.9], [41.8, 50.4], [40.4, 51.4], [39.3, 52.4], [37.7, 53.1], [36.1, 54], [34.5, 54.8], [33.1, 55.7], [31.9, 56.6], [31.1, 57.7], [31.5, 59], [31.9, 60.3], [31.4, 61.6], [30.4, 62.7], [30.3, 63.5]],
      'east-garrison-food': [[68.5, 61.6], [70.4, 62.2], [71.2, 63.4], [70.7, 64.6], [70.2, 65.8], [70.5, 67.1], [71.3, 68.2], [72.3, 69.2], [73.7, 70.1], [75.3, 70.9], [76.9, 71.6], [78.4, 72.6], [79.6, 73.7], [80.2, 74.9], [80, 76.1], [80, 76.5]],
      'east-garrison-materials': [[68.5, 61.6], [70.4, 62.2], [71.2, 63.4], [70.7, 64.6], [70.2, 65.8], [70.5, 67.1], [71.3, 68.2], [72.3, 69.2], [73.7, 70.1], [75.3, 70.9], [76.9, 71.6], [78.4, 72.6], [79.6, 73.7], [80.2, 74.9], [80, 76.1], [80, 76.5]],
      'east-hospital-food': [[68.5, 61.6], [66.7, 61.1], [64.8, 61.7], [63.1, 62.6], [61.6, 63.5], [60.7, 64.6], [60.3, 65.9], [60.6, 67.1], [60.8, 68.4], [60.1, 69.7], [59, 70.8], [57.7, 71.9], [56.7, 73.1], [56.5, 74.3], [55.2, 75.2], [52.9, 75.6], [51.2, 76.5], [49.4, 77.4], [48.4, 78.5], [48.3, 79.7], [49, 81], [48.2, 82.2], [48.5, 83]],
      'west-hospital-materials': [[30.3, 63.5], [31.3, 64.6], [32.4, 65.6], [33.3, 66.7], [34.6, 67.6], [35.9, 68.5], [36.7, 69.7], [36.7, 70.9], [36.6, 72.2], [37.2, 73.4], [38.4, 74.4], [39.8, 75.4], [40.9, 76.4], [41.4, 77.6], [41.6, 78.8], [42, 80.1], [43.1, 81.1], [44.7, 82], [46.4, 82.7], [48.5, 83]],
      'west-millbrook-food': [[30.3, 63.5], [28.8, 64.6], [28.1, 65.8], [26.6, 66.7], [25, 67.7], [24.2, 68.9], [24.4, 70.1], [25.1, 71.3], [25.2, 72.5], [23.6, 73.5], [23.4, 74.8], [22.1, 75.8], [20.6, 76.6], [19.1, 77.6], [17.8, 78.7], [18, 80]],
      'stores-railhead-ammunition': [[73, 33.5], [71.4, 34.3], [70.3, 35.2], [69.8, 36.4], [69.1, 37.6], [67.3, 38.5], [65.2, 39], [63.1, 39.2], [61.1, 39.5], [59.1, 39.8], [57.2, 40.3], [55.4, 40.8], [53.4, 41.2], [51, 41.6], [49.2, 42.5], [48.5, 43.9], [48.6, 45.1], [47.6, 46.1], [47.1, 47.3], [47.5, 48.5], [47.9, 49.6], [48, 50]],
      'railhead-dump-east-ammunition': [[48, 50], [50.2, 50.4], [51.7, 51.4], [53.5, 52], [54.6, 53.3], [56.7, 54], [58.4, 54.6], [59.8, 55.3], [60.9, 56.2], [61.9, 57.1], [62.9, 58.1], [63.9, 59.1], [65.1, 60], [66.8, 60.8], [68.5, 61.6]],
      'dump-east-garrison-ammunition': [[68.5, 61.6], [70.4, 62.2], [71.2, 63.4], [70.7, 64.6], [70.2, 65.8], [70.5, 67.1], [71.3, 68.2], [72.3, 69.2], [73.7, 70.1], [75.3, 70.9], [76.9, 71.6], [78.4, 72.6], [79.6, 73.7], [80.2, 74.9], [80, 76.1], [80, 76.5]],
      'dispensary-railhead-medicine': [[24, 57.6], [26.3, 57.6], [28.5, 57.1], [30.7, 57], [32.3, 56.2], [33.6, 55.4], [35, 54.5], [36.6, 53.7], [38.2, 52.9], [39.8, 52.1], [40.7, 50.9], [42.5, 50.4], [44.6, 51.1], [47, 50.8], [48, 50]],
      'railhead-dump-west-medicine': [[48, 50], [46.3, 51], [43.9, 50.9], [41.8, 50.4], [40.4, 51.4], [39.3, 52.4], [37.7, 53.1], [36.1, 54], [34.5, 54.8], [33.1, 55.7], [31.9, 56.6], [31.1, 57.7], [31.5, 59], [31.9, 60.3], [31.4, 61.6], [30.4, 62.7], [30.3, 63.5]],
      'dump-west-field-hospital-medicine': [[30.3, 63.5], [31.3, 64.6], [32.4, 65.6], [33.3, 66.7], [34.6, 67.6], [35.9, 68.5], [36.7, 69.7], [36.7, 70.9], [36.6, 72.2], [37.2, 73.4], [38.4, 74.4], [39.8, 75.4], [40.9, 76.4], [41.4, 77.6], [41.6, 78.8], [42, 80.1], [43.1, 81.1], [44.7, 82], [46.4, 82.7], [48.5, 83]],
      'railhead-ridge': [[48, 50], [50.2, 50.4], [51.7, 51.4], [53.5, 52], [54.6, 53.3], [56.7, 54], [58.4, 54.6], [59.8, 55.3], [61, 56.1], [61.5, 56.4]],
      'ridge-garrison': [[61.5, 56.4], [62.2, 57.4], [63.2, 58.4], [64.3, 59.4], [65.7, 60.6], [67.4, 61.1], [69.3, 61.6], [70.8, 62.5], [71.1, 63.8], [70.4, 65], [70.2, 66.3], [70.8, 67.5], [71.6, 68.5], [72.7, 69.5], [74.3, 70.4], [75.9, 71.1], [77.4, 71.9], [78.8, 73], [79.9, 74.1], [80.2, 75.3], [80, 76.5]],
    },
  },
};
