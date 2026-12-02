import { LANES, acceptContract, contractPallets, advanceDay, assignTrucks, forecastDay, newGame } from '../src/sim.js';
import { compareColdStorage, compareFleetInvestment, compareSecondDock } from './fleet-investment.js';
import { compareCampaigns } from './competing-contracts.js';
import { compareLakesidePriority } from './lakeside-priority.js';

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



// Keep the fleet, stock and weather identical for each replay, and stop on the offer's due day.
function replayFair(opening, offer, accept, moveSpare) {
  let state = accept ? acceptContract(opening, offer.id) : opening;
  if (moveSpare) state = assignTrucks(state, 'cedar-lakeside', 1);
  while (state.day < offer.dueDay) state = advanceDay(state);
  return { cash: state.cash, delivered: state.contracts.find(({ id }) => id === offer.id)?.delivered };
}

function compareFairOffers(seed) {
  let state = newGame(0);
  if (seed !== undefined) state.seed = seed;
  const offersSeen = new Set();
  const rows = [];
  while (state.day <= 60) {
    const offer = state.offers.find((item) => item.kind === 'surplus' && item.dueDay <= 60);
    if (offer && !offersSeen.has(offer.id)) {
      offersSeen.add(offer.id);
      const pass = replayFair(state, offer, false, false);
      const passBypass = replayFair(state, offer, false, true);
      const keep = replayFair(state, offer, true, false);
      const move = replayFair(state, offer, true, true);
      const booked = acceptContract(state, offer.id);
      const forecast = forecastDay(assignTrucks(booked, 'cedar-lakeside', 1));
      const projectedExtra = contractPallets(forecast, offer);
      const onPace = projectedExtra * (offer.dueDay - state.day) >= offer.quantity;
      rows.push({ day: state.day, goal: offer.quantity, projectedExtra, onPace, extraWithOpeningFleet: keep.delivered,
        extraWithBypass: move.delivered, cashFromMovingAfterAccept: move.cash - keep.cash,
        acceptVsPassOnBypass: move.cash - passBypass.cash, acceptAndMoveVsDoingNothing: move.cash - pass.cash });
    }
    state = advanceDay(state);
  }
  return rows;
}

if (process.argv.includes('--sweep')) {
  const groups = new Map();
  const seeds = Array.from({ length: 16 }, (_, i) => Math.imul(i + 1, 2654435761) >>> 0);
  for (const seed of seeds) {
    for (const offer of compareFairOffers(seed)) {
      const group = offer.onPace ? 'Forecast on pace' : 'Forecast below pace';
      const row = groups.get(group) ?? { group, offers: 0, completed: 0, gainedCash: 0, lostCash: 0, cashVsPassing: 0 };
      row.offers++;
      if (offer.extraWithBypass === offer.goal) row.completed++;
      if (offer.acceptVsPassOnBypass > 0) row.gainedCash++;
      if (offer.acceptVsPassOnBypass < 0) row.lostCash++;
      row.cashVsPassing += offer.acceptVsPassOnBypass;
      groups.set(group, row);
    }
  }
  console.table([...groups.values()]);
  compareCampaigns(seeds);
  compareFleetInvestment(seeds);
  compareColdStorage(seeds);
  compareSecondDock(seeds);
  compareLakesidePriority(seeds);
} else {
  console.table(['Ignore', 'Accept all', 'Fixed spare', 'Move spare'].flatMap(simulate));
  console.table(compareFairOffers());
  compareCampaigns([undefined]);
  compareFleetInvestment([undefined]);
  compareColdStorage([undefined]);
  compareSecondDock([undefined]);
  compareLakesidePriority([undefined]);
}
