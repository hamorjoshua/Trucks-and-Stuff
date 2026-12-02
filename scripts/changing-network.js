// Compare the same nine trucks, Fairhaven signing, weather and notices. Choose
// using only the seven-day outlook available in Contracts. No purchases or bookings.
import { advanceDay, assignTrucks, CEDAR_ORDER, forecastWeek, newGame, regularPallets, signFairhaven } from '../src/sim.js';

const north = 'crossroads-northmarket-food';
const lake = 'crossroads-lakeside-food';
const direct = 'cedar-fairhaven';
const bypass = 'cedar-lakeside';
const cedar = 'cedar-crossroads';
const bay = 'bayport-crossroads';
const mill = 'steelworks-crossroads';
const materials = 'crossroads-lakeside-materials';
const transfers = [null, [lake, bypass], [bay, mill], [direct, bypass], [cedar, north], [cedar, direct], [north, lake]];

function choose(plans) {
  let best, bestScore = -Infinity;
  for (const plan of plans) {
    const week = forecastWeek(plan);
    const score = week.reduce((sum, day) => sum + Object.values(day.markets).reduce((n, m) => n + m.delivered, 0), 0);
    if (score > bestScore) {
      best = plan;
      bestScore = score;
    }
  }
  return best;
}

function replan(state, openingLanes) {
  const base = { ...state, lanes: openingLanes };
  let plan = choose(transfers.map(move => move ? assignTrucks(assignTrucks(base, move[0], -1), move[1], 1) : base));
  plan = choose([plan.serviceLane, cedar, direct, bay, north, lake, materials].map(serviceLane => ({ ...plan, serviceLane })));
  plan = choose(CEDAR_ORDER.map(cedarFirst => ({ ...plan, cedarFirst })));
  return choose([null, north, lake, materials, 'crossroads-northmarket-materials'].map(priority => ({ ...plan, priority })));
}

let opening = newGame(0);
while (opening.day < 8) opening = advanceDay(opening);
opening = signFairhaven(opening, 'idle');
const early = replan(opening, opening.lanes);
for (const adapt of [false, true]) {
  let state = early, delivered = 0, ordered = 0;
  let truckMoves = 0, serviceChanges = 0, pickupChanges = 0, priorityChanges = 0;
  while (state.day < 60) {
    const notice = state.disruption;
    if (adapt && notice && [notice.start - 2, notice.end].includes(state.day)) {
      const next = replan(state, opening.lanes);
      truckMoves += Number(Object.keys(state.lanes).some(id => state.lanes[id].trucks !== next.lanes[id].trucks));
      serviceChanges += Number((next.serviceLane ?? cedar) !== (state.serviceLane ?? cedar));
      pickupChanges += Number(next.cedarFirst !== state.cedarFirst);
      priorityChanges += Number(next.priority !== state.priority);
      state = next;
    }
    state = advanceDay(state);
    for (const [id, demand] of Object.entries(state.report.demand)) {
      delivered += regularPallets(state.report, id);
      ordered += demand.food + demand.materials;
    }
  }
  console.log({ strategy: adapt ? 'Review at notice and reopening' : 'Hold day-eight plan',
    delivered, ordered, cash: state.cash, truckMoves, serviceChanges, pickupChanges, priorityChanges });
}
