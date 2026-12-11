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
      'convoy-railhead': [[22.8, 30.3], [24, 31.1], [25.8, 32.3], [27.5, 33.1], [30.5, 34], [32.3, 34.6], [33.6, 35.5], [33.1, 36.6], [32.4, 37.6], [32.9, 38.6], [34.6, 39.6], [36.4, 40.6], [38.2, 41.9], [39.4, 42.9], [40.2, 44.3], [40.5, 45.9], [40.8, 47.9], [41, 50.3], [43, 50.8], [46, 50.6], [48, 50]],
      'harlow-railhead': [[45.5, 30.2], [42.3, 30.5], [39.4, 31], [37.6, 31.6], [36.4, 32.6], [35.2, 34], [34.3, 35], [33.6, 35.5], [33.1, 36.6], [32.4, 37.6], [32.9, 38.6], [34.6, 39.6], [36.4, 40.6], [38.2, 41.9], [39.4, 42.9], [40.2, 44.3], [40.5, 45.9], [40.8, 47.9], [41, 50.3], [43, 50.8], [46, 50.6], [48, 50]],
      'railhead-east-food': [[48, 50], [50.5, 51.5], [53, 52.5], [56, 53.3], [59, 54.7], [61.5, 56.4], [63, 58], [63.6, 60.3], [64.6, 61], [66.5, 61.4], [68.5, 61.6]],
      'railhead-east-materials': [[48, 50], [50.5, 51.5], [53, 52.5], [56, 53.3], [59, 54.7], [61.5, 56.4], [63, 58], [63.6, 60.3], [64.6, 61], [66.5, 61.4], [68.5, 61.6]],
      'railhead-west-food': [[48, 50], [46, 50.6], [43, 50.8], [41, 50.3], [40, 51.3], [37.6, 53], [34.6, 54.3], [32.9, 55.6], [31.7, 57.3], [31.4, 59], [31.1, 60.7], [30.5, 62.3], [30.3, 63.5]],
      'railhead-west-materials': [[48, 50], [46, 50.6], [43, 50.8], [41, 50.3], [40, 51.3], [37.6, 53], [34.6, 54.3], [32.9, 55.6], [31.7, 57.3], [31.4, 59], [31.1, 60.7], [30.5, 62.3], [30.3, 63.5]],
      'east-garrison-food': [[68.5, 61.6], [70.4, 62.1], [70.8, 63.4], [70.6, 65], [70.4, 66.7], [70.8, 68.3], [72.3, 69.7], [74.2, 71], [76, 72.1], [78.2, 72.8], [79.5, 74.6], [80, 76.5]],
      'east-garrison-materials': [[68.5, 61.6], [70.4, 62.1], [70.8, 63.4], [70.6, 65], [70.4, 66.7], [70.8, 68.3], [72.3, 69.7], [74.2, 71], [76, 72.1], [78.2, 72.8], [79.5, 74.6], [80, 76.5]],
      'east-hospital-food': [[68.5, 61.6], [66.5, 61.4], [64.6, 61], [63.1, 61.5], [61.7, 62.6], [60.7, 64.2], [60.5, 65.9], [60.7, 67.5], [60.7, 68.9], [60, 70.2], [58.3, 71.6], [57.1, 72.7], [56.3, 74.3], [55.9, 75], [53.5, 76], [51.2, 77.2], [48.6, 79.4], [47.9, 81.7], [48.5, 83]],
      'west-hospital-materials': [[30.3, 63.5], [31.5, 65], [33.4, 67.5], [35.8, 69.5], [37.3, 71.6], [39.2, 74.2], [41.2, 76.4], [41.9, 78.3], [43.2, 80.2], [45.2, 81.7], [47.2, 82.6], [48.5, 83]],
      'west-millbrook-food': [[30.3, 63.5], [28.5, 64.5], [27.5, 65.3], [25.8, 67.3], [25.4, 68.2], [25, 70.9], [24, 73.1], [22.3, 75], [20, 76.8], [18.3, 78.3], [18, 80]],
      'stores-railhead-ammunition': [[73, 33.5], [70.5, 34.5], [69, 36.5], [67.5, 38], [64, 39.5], [58, 40.5], [53, 41.5], [50.5, 42.6], [49, 44], [48, 46.5], [47.5, 48.5], [48, 50]],
      'railhead-dump-east-ammunition': [[48, 50], [50.5, 51.5], [53, 52.5], [56, 53.3], [59, 54.7], [61.5, 56.4], [63, 58], [63.6, 60.3], [64.6, 61], [66.5, 61.4], [68.5, 61.6]],
      'dump-east-garrison-ammunition': [[68.5, 61.6], [70.4, 62.1], [70.8, 63.4], [70.6, 65], [70.4, 66.7], [70.8, 68.3], [72.3, 69.7], [74.2, 71], [76, 72.1], [78.2, 72.8], [79.5, 74.6], [80, 76.5]],
      'dispensary-railhead-medicine': [[24, 57.6], [27, 57.7], [29.5, 57.5], [31.7, 57.3], [32.9, 55.6], [34.6, 54.3], [37.6, 53], [40, 51.3], [41, 50.3], [43, 50.8], [46, 50.6], [48, 50]],
      'railhead-dump-west-medicine': [[48, 50], [46, 50.6], [43, 50.8], [41, 50.3], [40, 51.3], [37.6, 53], [34.6, 54.3], [32.9, 55.6], [31.7, 57.3], [31.4, 59], [31.1, 60.7], [30.5, 62.3], [30.3, 63.5]],
      'dump-west-field-hospital-medicine': [[30.3, 63.5], [31.5, 65], [33.4, 67.5], [35.8, 69.5], [37.3, 71.6], [39.2, 74.2], [41.2, 76.4], [41.9, 78.3], [43.2, 80.2], [45.2, 81.7], [47.2, 82.6], [48.5, 83]],
      'railhead-ridge': [[48, 50], [50.5, 51.5], [53, 52.5], [56, 53.3], [59, 54.7], [61.5, 56.4]],
      'ridge-garrison': [[61.5, 56.4], [63, 58], [63.6, 60.3], [64.6, 61], [66.5, 61.4], [68.5, 61.6], [70.4, 62.1], [70.8, 63.4], [70.6, 65], [70.4, 66.7], [70.8, 68.3], [72.3, 69.7], [74.2, 71], [76, 72.1], [78.2, 72.8], [79.5, 74.6], [80, 76.5]],
    },
  },
};
