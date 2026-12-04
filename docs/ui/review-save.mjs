import { newGame, advanceDay, openSite } from '../../src/sim.js';
import { overhaulTruck, wearKm, WEAR_WARNING } from '../../src/upkeep.js';

export function reviewSave(day, tended = false) {
  let state = newGame();
  while (state.day < day) {
    if (state.day === 24) {
      state.growth.offers.quarry = state.day;
      state.cash = Math.max(5000, state.cash);
      state = openSite(state, 'quarry', state.fleet[0].id);
    }
    if (tended) {
      for (const truck of state.fleet.filter(t => wearKm(t) > WEAR_WARNING)) {
        state = overhaulTruck(state, truck.id);
      }
    }
    state = advanceDay(state, { breakdownRoll: () => 1 });
  }
  return state;
}
