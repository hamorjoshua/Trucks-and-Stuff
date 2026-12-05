import { forecastDay, moveTruck, truckLane, truckPayload } from '../sim.js';

const unmet = (report) => report.shortage.reduce((sum, gap) => sum + gap.quantity, 0);

export function laneChoices(state, forecast, lane) {
  const run = forecast.lanes[lane.id];
  const options = [];
  let compatible = false, crewLimited = false, donorNeeded = false;
  if (run.blocked !== 'closed') {
    for (const truck of state.fleet) {
      const from = truckLane(state, truck.id);
      if (from === lane.id || truck.shopDays || !truckPayload(truck.type, lane, forecast.weather, state.loadingDock)) continue;
      compatible = true;
      const next = forecastDay(moveTruck(state, truck.id, lane.id));
      const target = next.lanes[lane.id];
      crewLimited ||= target.blocked === 'crew';
      if (from !== 'idle' && next.lanes[from].quantity < forecast.lanes[from].quantity) {
        donorNeeded = true;
        continue;
      }
      const gain = target.quantity - run.quantity;
      if (gain > 0) options.push({ truck, from, gain, relief: unmet(forecast) - unmet(next) });
    }
  }
  options.sort((a, b) => b.gain - a.gain || b.relief - a.relief ||
    Number(b.from === 'idle') - Number(a.from === 'idle') || a.truck.id - b.truck.id);
  return { options, compatible, crewLimited, donorNeeded };
}
