import { forecastDay, moveTruck, truckLane, truckPayload } from '../sim.js';

const unmet = (report) => report.shortage.reduce((sum, gap) => sum + gap.quantity, 0);

// Every route trial starts from the same unmodified forecast state.
export function* assignmentTrials(state, forecast, lane) {
  if (forecast.lanes[lane.id].blocked === 'closed') return;
  const baseline = unmet(forecast);
  for (const truck of state.fleet) {
    const from = truckLane(state, truck.id);
    if (from === lane.id || truck.shopDays || !truckPayload(truck.type, lane, forecast.weather, state.loadingDock)) continue;
    const next = forecastDay(moveTruck(state, truck.id, lane.id));
    yield { truck, from, next, networkRelief: baseline - unmet(next) };
  }
}

export function laneChoices(state, forecast, lane) {
  const run = forecast.lanes[lane.id];
  const options = [];
  let crewLimited = false;
  for (const { truck, from, next, networkRelief } of assignmentTrials(state, forecast, lane)) {
    const target = next.lanes[lane.id];
    crewLimited ||= target.blocked === 'crew';
    const gain = target.quantity - run.quantity;
    if (gain > 0 && networkRelief > 0) options.push({ truck, from, gain, kept: next.lanes[from]?.quantity, relief: networkRelief });
  }
  options.sort((a, b) => b.relief - a.relief || b.gain - a.gain ||
    Number(b.from === 'idle') - Number(a.from === 'idle') || a.truck.id - b.truck.id);
  return { options, crewLimited };
}
