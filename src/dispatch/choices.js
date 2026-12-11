import { advanceDay, allLanes, allNodes, isDepot, MAP, TRUCK_TYPES, CARGOS, cargoWord, moveTruck, truckLane, weatherOf, truckPayload } from '../sim.js';

const unmet = (report) => report.shortage.reduce((sum, gap) => sum + gap.quantity, 0);

// Keep each proposed assignment in place through the second dispatch. Both
// paths use the daily forecast's breakdown assumption, with matched conditions.
const outlooks = new WeakMap();
function twoDays(state) {
  const tomorrow = advanceDay(state, { breakdownRoll: () => 1 });
  const following = advanceDay(tomorrow, { breakdownRoll: () => 1, announce: false });
  return [tomorrow.report, following.report];
}

export function moveOutlook(state, forecast, truck, lane) {
  let cache = outlooks.get(forecast);
  if (!cache) {
    cache = { baseline: twoDays(state), moves: new Map() };
    outlooks.set(forecast, cache);
  }
  const key = lane.id + '/' + truck.id;
  if (!cache.moves.has(key)) {
    const from = truckLane(state, truck.id);
    const reports = twoDays(moveTruck(state, truck.id, lane.id));
    const deltas = reports.map((report, i) => unmet(cache.baseline[i]) - unmet(report));
    const sourceLoss = from === 'idle' ? [] : reports.map((r, i) =>
      Math.max(0, cache.baseline[i].lanes[from].quantity - r.lanes[from].quantity));
    cache.moves.set(key, { truck, from, next: reports[0], following: reports[1], sourceLoss,
      baselineFollowing: cache.baseline[1], networkRelief: deltas[0] + deltas[1] });
  }
  return cache.moves.get(key);
}

export function* assignmentTrials(state, forecast, lane) {
  if (forecast.lanes[lane.id].blocked === 'closed') return;
  for (const truck of state.fleet) {
    if (truckLane(state, truck.id) === lane.id || truck.shopDays || !truckPayload(truck.type, lane, weatherOf(forecast, lane.from), state.loadingDock, truck.chains)) continue;
    yield moveOutlook(state, forecast, truck, lane);
  }
}

export const placeName = id => isDepot(id) ? MAP.short?.[id] ?? allNodes.find(n => n.id === id).name : allNodes.find(n => n.id === id).name;

export function transferText(from, losses) {
  const lane = allLanes.find(l => l.id === from);
  const unit = CARGOS[lane.cargo]?.unit ? CARGOS[lane.cargo].unit.many : cargoWord(lane.cargo) + ' pallets';
  const impact = losses.some(Boolean)
    ? `loses ${losses[0]} ${losses[0] === 1 ? unit.slice(0, -1) : unit} tomorrow and ${losses[1]} the day after`
    : `loses no ${lane.cargo} either day`;
  return `${placeName(lane.from)} → ${placeName(lane.to)} (${impact})`;
}

export function bodyCapacities(lane, forecast, dock) {
  return Object.entries(TRUCK_TYPES).map(([type, body]) => ({
    label: body.label, capacity: truckPayload(type, lane, weatherOf(forecast, lane.from), dock),
  })).filter(body => body.capacity > 0).sort((a,b) => b.capacity - a.capacity);
}

export function laneChoices(state, forecast, lane) {
  const run = forecast.lanes[lane.id];
  const options = [];
  for (const { truck, from, next, sourceLoss, networkRelief } of assignmentTrials(state, forecast, lane)) {
    const target = next.lanes[lane.id];
    const gain = target.quantity - run.quantity;
    if (gain > 0 && networkRelief > 0) options.push({ truck, from, gain, sourceLoss, kept: next.lanes[from]?.quantity, relief: networkRelief });
  }
  options.sort((a, b) => b.relief - a.relief || b.gain - a.gain ||
    Number(b.from === 'idle') - Number(a.from === 'idle') || a.truck.id - b.truck.id);
  return { options };
}
