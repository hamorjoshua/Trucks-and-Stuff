import { newGame, advanceDay, openSite } from '../../../src/sim.js';
import { overhaulTruck, wearKm, WEAR_WARNING } from '../../../src/upkeep.js';

// Deterministic day-30 posting for review captures and live-interface checks.
export function tendedPosting() {
  let state = newGame(0);
  while (state.day < 30) {
    if (state.day === 24) {
      state.growth.offers.quarry = state.day;
      state.cash = Math.max(5000, state.cash);
      state = openSite(state, 'quarry', state.fleet[0].id);
    }
    for (const truck of state.fleet.filter((t) => wearKm(t) > WEAR_WARNING)) {
      state = overhaulTruck(state, truck.id);
    }
    state = advanceDay(state, { breakdownRoll: () => 1 });
  }
  return { ...state, speed: 0 };
}
