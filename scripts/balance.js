import { LANES, acceptContract, advanceDay, assignTrucks, forecastDay, newGame } from '../src/sim.js';

// Keep the opening fleet. Compare parking the spare on day one with moving just that truck.
function bestLane(state) {
  let best = { lane: null, report: forecastDay(state) };
  for (const { id } of LANES) {
    const report = forecastDay(assignTrucks(state, id, 1));
    if (report.fillRate > best.report.fillRate ||
        (report.fillRate === best.report.fillRate && report.profit > best.report.profit)) {
      best = { lane: id, report };
    }
  }
  return best.lane;
}

function simulate(strategy) {
  let state = newGame(0);
  let spareLane = null;
  let moves = 0;
  let completed = 0;
  let missed = 0;
  let fillTotal = 0;
  const offers = new Set();
  const samples = [];
  for (;;) {
    for (const offer of state.offers) offers.add(offer.nodeId + '/' + offer.cargo);
    fillTotal += state.report.fillRate;
    for (const contract of state.contracts.filter(({ resolvedDay }) => resolvedDay === state.day)) {
      if (contract.status === 'completed') completed++;
      if (contract.status === 'failed') missed++;
    }
    if (state.day === 1 || state.day % 20 === 0) {
      samples.push({ strategy, day: state.day, cash: state.cash, northRep: state.nodes.northmarket.reputation,
        lakeRep: state.nodes.lakeside.reputation, meanFillPct: Math.round(fillTotal / state.day * 10) / 10,
        moves, offerTypes: offers.size, completed, missed });
    }
    if (state.day === 60) return samples;
    if (strategy === 'Accept all') {
      for (const { id } of state.offers) state = acceptContract(state, id);
    }
    if (strategy === 'Move spare' || (strategy === 'Fixed spare' && state.day === 1)) {
      if (spareLane) state = assignTrucks(state, spareLane, -1);
      const lane = bestLane(state);
      if (lane) state = assignTrucks(state, lane, 1);
      if (lane !== spareLane) moves++;
      spareLane = lane;
    }
    state = advanceDay(state);
  }
}

console.table(['Ignore', 'Accept all', 'Fixed spare', 'Move spare'].flatMap(simulate));
