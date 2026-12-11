// Playtest shortcuts: open everything and skip ahead. Only reachable from the debug panel,
// which shows when the game is opened with ?debug (see dispatch.js).
import { advanceDay, openRegion, REGIONS, MAP, FAIRHAVEN, FAIRHAVEN_ROUTE, cargoCounts } from './sim.js';
import { SITES } from './growth.js';

const emptyNode = () => ({ stock: cargoCounts(), demand: cargoCounts(), reputation: 60 });

// Every region, plus the valley's Fairhaven and expansion sites, joins the network with no trucks.
export function unlockEverything(state) {
  for (const region of REGIONS) state = openRegion(state, region.id);
  const nodes = { ...state.nodes }, lanes = { ...state.lanes };
  const extras = [...(MAP.story ? [{ node: FAIRHAVEN, lanes: [FAIRHAVEN_ROUTE] }] : []), ...Object.values(SITES)];
  for (const { node, lanes: roads } of extras) {
    if (node) nodes[node.id] ??= { ...emptyNode(), stock: { ...cargoCounts(), ...MAP.depots[node.id]?.opening } };
    for (const lane of roads) lanes[lane.id] ??= { trucks: 0, ids: [] };
  }
  return { ...state, nodes, lanes, debug: true };
}

// Runs the days between now and the target with the fleet as it stands.
export function jumpTo(state, day) {
  let next = { ...state, elapsed: 0, stopCard: null, debug: true };
  while (next.day < day) next = advanceDay(next);
  return next;
}

export const addCash = (state, amount) => ({ ...state, cash: state.cash + amount, debug: true });
