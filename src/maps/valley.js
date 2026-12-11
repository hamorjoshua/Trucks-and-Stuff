// Map 1: the river valley around Crossroads Depot. Everything the game needs to know about this
// particular map lives here: its places, roads, suppliers, customers, depots, weather and atlas.
// A new map is another file shaped like this one, registered in ./index.js.

const US36 = [[45.7,50.0],[49.5,49.4],[52.8,50.0],[55.5,51.1],[58.0,52.1],[61.0,52.4],[64.0,51.6],[67.5,51.0],[71.0,51.3],[74.5,52.1],[77.2,51.8]];
const US59 = [[45.7,50.0],[47.2,52.5],[49.2,54.5],[50.3,56.5],[49.3,58.6],[47.2,60.4],[44.5,62.1],[41.8,64.0],[40.2,66.2],[39.6,68.5],[40.6,70.6],[43.5,72.1],[46.8,73.4],[49.8,74.8],[50.5,76.2],[49.0,77.5]];

export default {
  id: 'valley',
  name: 'The Valley',
  // The valley carries the scripted campaign: Fairhaven, expansion sites, Tideway, its incidents
  // and its customer bookings. A map without a story runs the core game only.
  story: true,

  nodes: [
    { id: 'cedar', name: 'Cedar Farms', kind: 'farm', x: 17, y: 23, icon: 'wheat' },
    { id: 'steelworks', name: 'Steelworks', kind: 'mill', x: 75, y: 18, icon: 'factory' },
    { id: 'bayport', name: 'Bayport', kind: 'port', x: 18, y: 73, icon: 'anchor' },
    { id: 'crossroads', name: 'Crossroads Depot', kind: 'depot', x: 48, y: 48, icon: 'warehouse' },
    { id: 'northmarket', name: 'Northmarket', kind: 'market', x: 83, y: 50, icon: 'building-2' },
    { id: 'lakeside', name: 'Lakeside', kind: 'market', x: 65, y: 81, icon: 'store' },
  ],
  lanes: [
    { id: 'cedar-crossroads', from: 'cedar', to: 'crossroads', cargo: 'food', km: 66 },
    { id: 'bayport-crossroads', from: 'bayport', to: 'crossroads', cargo: 'materials', km: 79 },
    { id: 'steelworks-crossroads', from: 'steelworks', to: 'crossroads', cargo: 'materials', km: 67 },
    { id: 'crossroads-northmarket-food', from: 'crossroads', to: 'northmarket', cargo: 'food', km: 83 },
    { id: 'crossroads-northmarket-materials', from: 'crossroads', to: 'northmarket', cargo: 'materials', km: 83 },
    { id: 'crossroads-lakeside-food', from: 'crossroads', to: 'lakeside', cargo: 'food', km: 60 },
    { id: 'crossroads-lakeside-materials', from: 'crossroads', to: 'lakeside', cargo: 'materials', km: 60 },
    { id: 'cedar-lakeside', from: 'cedar', to: 'lakeside', cargo: 'food', km: 113 },
    { id: 'steelworks-northmarket', from: 'steelworks', to: 'northmarket', cargo: 'beams', km: 72 },
    { id: 'steelworks-lakeside', from: 'steelworks', to: 'lakeside', cargo: 'beams', km: 96 },
  ],
  // Trucks on each lane at the start, in lane order, and the opening wear on each truck.
  startingAssignments: [2, 1, 1, 1, 1, 1, 1, 0, 0, 0],
  openingWear: [2600, 800, 3200, 1500, 2100, 300, 1100, 3750, 450],
  // The lane that sends trucks to the shop first unless the player picks another.
  serviceLane: 'cedar-crossroads',

  // Daily output and storage at each supplier.
  producers: {
    quarry: { cargo: 'materials', amount: 12, storage: 36 },
    cedar: { cargo: 'food', amount: 31, storage: 72 },
    steelworks: { cargo: 'materials', amount: 14, storage: 66 },
    bayport: { cargo: 'materials', amount: 12, storage: 58 },
  },
  // Customers, in the order the day settles them (Fairhaven and Westbank join later).
  markets: ['northmarket', 'lakeside', 'fairhaven', 'westbank'],
  // Each customer's standing daily order.
  orders: {
    westbank: { food: 0, materials: 14 },
    northmarket: { food: 15, materials: 15 },
    lakeside: { food: 11, materials: 10 },
  },
  // Every depot: what it can hold, and what it holds on day one.
  depots: {
    crossroads: { limit: { food: 67, materials: 88 }, opening: { food: 33, materials: 33 } },
  },
  // Customers that order steel beams once construction season opens.
  constructionMarkets: ['northmarket', 'lakeside'],

  // Expansions: places and roads that join later, by letter, once their offer condition is met.
  // (Fairhaven, the first one, keeps its own introductory letter in sim.js.) The counters these
  // read are kept by the valley story in src/growth.js.
  expansions: {
    quarry: {
      node: { id: 'quarry', name: 'Slate Quarry', kind: 'mill', icon: 'factory', x: 88, y: 74 },
      lanes: [{ id: 'quarry-lakeside', from: 'quarry', to: 'lakeside', cargo: 'materials', km: 58 }],
      cost: 3400,
      terms: 'The quarry reserves 12 materials a day for your trucks and stores up to 36. Its direct road to Lakeside bypasses Crossroads. Both routes fill the same Lakeside order.',
      offer: {
        ready: (s) => (s.growth?.mill ?? 0) >= 230 && (s.growth?.lakeService ?? 0) >= 3,
        progress: (s) => `${s.growth?.mill ?? 0}/230 pallets collected at Steelworks · ${s.growth?.lakeService ?? 0}/3 qualifying Lakeside materials days in the last seven`,
      },
    },
    westbank: {
      node: { id: 'westbank', name: 'Westbank', kind: 'market', icon: 'store', x: 14, y: 48 },
      lanes: [{ id: 'crossroads-westbank-materials', from: 'crossroads', to: 'westbank', cargo: 'materials', km: 76 }],
      cost: 5200,
      terms: 'Westbank starts with a base order of 14 materials a day. Its trucks load from Crossroads alongside the existing markets and share the depot crew during shortages.',
      offer: {
        ready: (s) => (s.growth?.regional ?? 0) >= 620 && s.nodes.lakeside.reputation >= 65,
        progress: (s) => `${s.growth?.regional ?? 0}/620 materials delivered to Northmarket and Lakeside · Lakeside confidence ${s.nodes.lakeside.reputation}/65`,
      },
    },
  },

  // The day's weather: each draw below the threshold picks that condition.
  weather: [[0.60, 'clear'], [0.72, 'rain'], [0.82, 'fuel-spike'], [0.91, 'port-backlog'], [1, 'heatwave']],
  // Pallets a supplier loses in a given weather.
  weatherSupplyLoss: { heatwave: { cedar: 8 }, 'port-backlog': { bayport: 8 } },

  // Names: the short label each place goes by, and one name per road.
  short: {
    crossroads: 'Crossroads', cedar: 'Cedar', quarry: 'Quarry', steelworks: 'Steelworks', lakeside: 'Lakeside',
    northmarket: 'Northmarket', bayport: 'Bayport', fairhaven: 'Fairhaven', westbank: 'Westbank',
  },
  roadNames: {
    'cedar-crossroads': 'State Route 14',
    'bayport-crossroads': 'State Route 3',
    'steelworks-crossroads': 'State Route 7',
    'crossroads-northmarket': 'US 36',
    'crossroads-westbank': 'US 24',
    'crossroads-lakeside': 'US 59',
    'cedar-lakeside': 'County Road 18',
    'steelworks-northmarket': 'State Route 21',
    'steelworks-lakeside': 'County Road 40',
    'cedar-fairhaven': 'County Road 2',
    'quarry-lakeside': 'County Road 11',
  },

  // The painted atlas (1530 × 2720, 9:16). Positions are percentages of it.
  atlas: {
    image: 'atlas.webp',
    // Town tags sit beside the painted town so the drawing still shows.
    points: {
      cedar: [25, 28.5], steelworks: [61, 27.8], crossroads: [37, 45.2], northmarket: [80, 57.7], bayport: [19, 71.6],
      lakeside: [62, 81.3], quarry: [83, 81.3], fairhaven: [45, 31.3], westbank: [17, 45.2],
    },
    // Every road into a town ends at that town's one junction point.
    hubs: {
      cedar: [14.5, 30.0], steelworks: [80.0, 28.2], crossroads: [45.7, 50.0], northmarket: [77.2, 51.8],
      bayport: [16.0, 63.8], lakeside: [49.0, 77.5], quarry: [86, 77.2], fairhaven: [45, 26.8], westbank: [7, 47.6],
    },
    // Each road follows the road painted in the art, traced point by point.
    tracks: {
      'cedar-crossroads': [[14.5,30.0],[18.5,30.8],[22.5,32.5],[25.0,34.5],[26.8,37.0],[28.5,39.5],[30.8,41.8],[34.5,43.3],[38.5,44.7],[41.8,46.5],[44.0,48.3],[45.7,50.0]],
      'steelworks-crossroads': [[78.0,28.0],[75.0,29.2],[72.2,30.8],[70.3,33.2],[69.0,35.5],[66.8,37.6],[63.5,39.5],[59.5,40.9],[55.8,42.3],[52.8,44.0],[50.6,46.2],[48.4,48.2],[45.7,50.0]],
      'bayport-crossroads': [[16.0,63.8],[19.8,63.4],[22.8,62.5],[25.0,61.0],[26.4,59.0],[27.5,57.2],[30.0,56.0],[33.5,55.2],[37.2,54.4],[40.3,53.3],[43.0,51.8],[45.7,50.0]],
      'crossroads-northmarket-food': US36,
      'crossroads-northmarket-materials': US36,
      'crossroads-lakeside-food': US59,
      'crossroads-lakeside-materials': US59,
      'cedar-lakeside': [[14.5,30.0],[12.5,31.8],[9.2,33.0],[6.5,34.4],[6.2,36.2],[9.5,37.8],[14.0,39.2],[17.2,40.7],[17.2,42.8],[15.8,45.0],[14.9,47.2],[16.3,49.0],[18.2,50.8],[17.2,53.0],[18.0,55.0],[20.0,56.8],[21.2,58.8],[20.0,61.5],[19.8,64.5],[20.0,67.2],[22.0,69.8],[25.0,72.0],[28.2,74.0],[32.0,75.8],[36.0,77.0],[40.5,77.8],[45.0,78.2],[49.0,77.5]],
      'steelworks-northmarket': [[78.8,28.5],[80.5,30.5],[82.3,32.5],[82.5,34.0],[79.5,35.1],[77.0,36.2],[77.5,37.1],[81.8,37.4],[84.8,38.2],[83.8,39.0],[79.5,39.6],[75.5,40.4],[75.5,41.4],[78.5,42.3],[81.5,43.3],[82.5,44.8],[81.3,46.5],[79.8,48.2],[78.8,50.0],[77.2,51.8]],
      'steelworks-lakeside': [[83.0,28.5],[88.5,29.8],[94.0,31.2],[96.5,33.8],[97.2,37.5],[97.0,42.0],[96.2,46.5],[95.5,51.5],[95.5,56.0],[96.0,60.0],[94.5,63.2],[90.8,65.8],[85.0,67.8],[80.0,68.7],[75.5,69.6],[71.8,70.9],[69.0,72.7],[66.2,74.5],[62.5,76.2],[58.0,77.2],[53.5,77.8],[49.0,77.5]],
      // Expansions are not in this painting yet; their roads run over the land until the repaint.
      'cedar-fairhaven': [[14.5,30.0],[22,29.6],[29,31.0],[36,29.6],[41,27.5],[45,26.8]],
      'quarry-lakeside': [[86,77.2],[80,75.8],[73,77.5],[66,78.9],[58,78.6],[49.0,77.5]],
      'crossroads-westbank-materials': [[45.7,50.0],[41,49.7],[36,50.4],[30,49.4],[24,48.0],[18,47.6],[12,47.3],[7,47.6]],
    },
  },
};
