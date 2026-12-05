import { forecastDay, moveTruck, truckLane, truckPayload } from '../sim.js';

const unmet = (report) => report.shortage.reduce((sum, gap) => sum + gap.quantity, 0);

// Every route trial starts from the same unmodified forecast state.
export function* assignmentTrials(state, forecast, lane) {
  if (forecast.lanes[lane.id].blocked === 'closed') return;
  for (const truck of state.fleet) {
    const from = truckLane(state, truck.id);
    if (from === lane.id || truck.shopDays || !truckPayload(truck.type, lane, forecast.weather, state.loadingDock)) continue;
    const next = forecastDay(moveTruck(state, truck.id, lane.id));
    yield { truck, from, next };
  }
}

export function laneChoices(state, forecast, lane) {
  const run = forecast.lanes[lane.id];
  const options = [];
  let crewLimited = false, donorNeeded = false;
  for (const { truck, from, next } of assignmentTrials(state, forecast, lane)) {
    const target = next.lanes[lane.id];
    crewLimited ||= target.blocked === 'crew';
    if (from !== 'idle' && next.lanes[from].quantity < forecast.lanes[from].quantity) {
      donorNeeded = true;
      continue;
    }
    const gain = target.quantity - run.quantity;
    if (gain > 0) options.push({ truck, from, gain, kept: next.lanes[from]?.quantity, relief: unmet(forecast) - unmet(next) });
  }
  options.sort((a, b) => b.gain - a.gain || b.relief - a.relief ||
    Number(b.from === 'idle') - Number(a.from === 'idle') || a.truck.id - b.truck.id);
  return { options, crewLimited, donorNeeded };
}
