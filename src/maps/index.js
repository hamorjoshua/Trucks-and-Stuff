// The regions of the game. One company runs them all: cash, day and fleet are shared, and the
// atlas shows one region at a time. The home region (the first) is open from day one; the others
// join a game when opened (openRegion in sim.js). A save names its home region in mapId.
// Tests may hand in a home region of their own through globalThis.__TRUCKS_MAP__ before importing.
import valley from './valley.js';
import north from './north.js';
import front from './front.js';

export const MAPS = { valley, north, front };
export const DEFAULT_MAP = 'valley';
export const SAVE_KEY = 'trucks-and-stuff-v1';
// The order regions sit in, left to right, when flipping the atlas.
// Every game: home region, then a snowy region, then a war-torn one.
const WORLD = { valley: [valley, north, front] };

function savedMapId() {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(SAVE_KEY) ?? 'null')?.mapId;
  } catch {
    return undefined;
  }
}

const home = globalThis.__TRUCKS_MAP__ ?? MAPS[savedMapId()] ?? MAPS[DEFAULT_MAP];
export const REGIONS = WORLD[home.id] ?? [home];
export const HOME = REGIONS[0];

// Which region a place or road belongs to.
const regionByNode = Object.fromEntries(REGIONS.flatMap(r => r.nodes.map(n => [n.id, r])));
export const regionOf = id => regionByNode[id] ?? HOME;
export const regionLanes = region => region.lanes;

// The whole network as one map: every region's places, roads, suppliers, customers and depots.
// The home region sets the weather and whether the valley story runs.
const merge = key => Object.assign({}, ...REGIONS.map(r => r[key] ?? {}));
export const MAP = {
  ...HOME,
  nodes: REGIONS.flatMap(r => r.nodes),
  lanes: REGIONS.flatMap(r => r.lanes),
  producers: merge('producers'),
  // Cargos a region adds beyond the base ones in sim.js (food, materials, beams).
  cargos: merge('cargos'),
  orders: merge('orders'),
  depots: merge('depots'),
  short: merge('short'),
  roadNames: merge('roadNames'),
  markets: REGIONS.flatMap(r => r.markets ?? r.nodes.filter(n => n.kind === 'market').map(n => n.id)),
  atlas: {
    ...HOME.atlas,
    points: Object.assign({}, ...REGIONS.map(r => r.atlas?.points)),
    hubs: Object.assign({}, ...REGIONS.map(r => r.atlas?.hubs)),
    tracks: Object.assign({}, ...REGIONS.map(r => r.atlas?.tracks)),
  },
};

// Depots: the stops that receive supply and send it on. A region may have one or several.
export const DEPOT_IDS = Object.keys(MAP.depots);
export const isDepot = id => Object.hasOwn(MAP.depots, id);
export const depotLimit = (id, cargo) => MAP.depots[id]?.limit[cargo];
