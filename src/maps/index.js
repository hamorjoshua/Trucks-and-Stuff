// The maps the game knows, and the one this session plays. The active map is settled once, when
// the game loads and before any other module reads it: it is the map named in the save (a new
// game on another map is saved first, then the page reloads). Tests may hand in a map of their
// own through globalThis.__TRUCKS_MAP__ before importing the game.
import valley from './valley.js';

export const MAPS = { valley };
export const DEFAULT_MAP = 'valley';
export const SAVE_KEY = 'trucks-and-stuff-v1';

function savedMapId() {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(SAVE_KEY) ?? 'null')?.mapId;
  } catch {
    return undefined;
  }
}

export const MAP = globalThis.__TRUCKS_MAP__ ?? MAPS[savedMapId()] ?? MAPS[DEFAULT_MAP];

// Depots: the stops that receive supply and send it on. A map may have one or several.
export const DEPOT_IDS = Object.keys(MAP.depots);
export const isDepot = id => Object.hasOwn(MAP.depots, id);
export const depotLimit = (id, cargo) => MAP.depots[id]?.limit[cargo];
