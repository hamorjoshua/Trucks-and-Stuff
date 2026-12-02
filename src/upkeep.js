// Wear follows actual dispatched kilometres, independent of the routine service meter.
export const WEAR_WARNING = 4400;
export const WEAR_RISK = 5400;
export const OVERHAUL_COST = 900;
export const REPAIR_COST = 1350;
export const wearKm = truck => truck.wear ?? truck.km;

export function condition(truck) {
  if (truck.shopDays) return `${truck.shopJob} · ${truck.shopDays}d`;
  const km = wearKm(truck);
  if (km >= 7000) return 'high breakdown risk';
  return km >= WEAR_RISK ? 'breakdown risk' : km >= WEAR_WARNING ? 'wear warning' : 'sound';
}

export function overhaulTruck(previous, id) {
  const truck = previous.fleet.find(t => t.id === id);
  if (!truck || truck.shopDays || !wearKm(truck) || previous.cash < OVERHAUL_COST) return previous;
  const state = structuredClone(previous);
  const candidate = state.fleet.find(t => t.id === id);
  candidate.shopJob = 'overhaul';
  candidate.shopDays = 1;
  state.cash -= OVERHAUL_COST;
  state.history = [{ day: state.day, type: 'service', title: `Truck #${id} booked for overhaul`,
    detail: `$${OVERHAUL_COST} paid at ${wearKm(truck)} km of wear. One operating day in the shop restores it to zero.` }, ...state.history].slice(0, 64);
  return state;
}

export function recordWear(state, truck, distance, lane) {
  const before = wearKm(truck);
  const odometer = truck.odometer ?? before;
  truck.odometer = odometer + distance;
  truck.wear = before + distance;
  truck.km += distance;
  const event = (title, detail) => state.report.events.push({ day: state.day, type: 'service', laneId: lane, title: `Truck #${truck.id} ${title}`, detail });
  if (before < WEAR_WARNING && truck.wear >= WEAR_WARNING) {
    event('needs an overhaul soon', `${truck.wear} km since overhaul. Breakdown risk starts at ${WEAR_RISK} km. Fleet can reserve one shop day.`);
  }
  if (before < WEAR_RISK) return;
  // A stable sample for this truck and dispatch; previews never consume the live event RNG.
  let mix = Math.imul(odometer ^ Math.imul(truck.id, 2654435761), 2246822519);
  mix = Math.imul(mix ^ (mix >>> 13), 3266489917);
  const draw = ((mix ^ (mix >>> 16)) >>> 0) / 4294967296;
  const risk = before >= 7000 ? 0.35 : 0.15;
  if (draw >= risk) return;
  truck.shopJob = 'breakdown repair';
  truck.shopDays = 2;
  state.report.service += REPAIR_COST;
  event('broke down after delivery', `${truck.wear} km since overhaul. Repairs cost $${REPAIR_COST} and take the next two operating days. The repair returns wear to ${WEAR_WARNING} km.`);
}
