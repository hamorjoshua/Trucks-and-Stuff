import { acceptContract, advanceDay, assignTrucks, contractPallets, forecastDay, newGame } from '../src/sim.js';

const lanes = { rush: 'crossroads-northmarket-materials', surplus: 'cedar-lakeside' };
const horizon = 60;
const policies = ['Pass both', 'Bridge only', 'Fair only', 'Use forecasts'];

function forecastChoice(state, offers) {
  // Read only what the card shows: shipments with a spare, quantity, deadline and bonus.
  const viable = offers.filter((offer) => {
    const booked = acceptContract(state, offer.id);
    const projected = forecastDay(assignTrucks(booked, lanes[offer.kind], 1));
    const pallets = contractPallets(projected, offer);
    if (offer.kind === 'rush') return pallets >= offer.quantity;
    return pallets * (offer.dueDay - state.day) >= offer.quantity;
  });
  return viable.sort((a, b) => b.reward - a.reward)[0];
}

function runCampaign(policy, seed) {
  let state = newGame(0);
  if (seed !== undefined) state.seed = seed;
  let spareLane = null;
  let bookedDeadline = 0;
  let bridge = 0;
  let fair = 0;
  let completed = 0;
  let missed = 0;
  while (state.day < horizon) {
    if (spareLane && !state.contracts.some(({ status }) => status === 'active')) {
      state = assignTrucks(state, spareLane, -1);
      spareLane = null;
    }
    const offers = state.offers.filter((offer) => lanes[offer.kind] && offer.dueDay > bookedDeadline && offer.dueDay <= horizon);
    let choice;
    if (policy === 'Use forecasts') choice = forecastChoice(state, offers);
    if (policy === 'Bridge only') choice = offers.find(({ kind }) => kind === 'rush');
    if (policy === 'Fair only') choice = offers.find(({ kind }) => kind === 'surplus');
    if (choice) {
      state = acceptContract(state, choice.id);
      spareLane = lanes[choice.kind];
      state = assignTrucks(state, spareLane, 1);
      bookedDeadline = choice.dueDay;
      if (choice.kind === 'rush') bridge++;
      else fair++;
    }
    state = advanceDay(state);
    for (const contract of state.contracts.filter(({ resolvedDay }) => resolvedDay === state.day)) {
      if (contract.status === 'completed') completed++;
      else missed++;
    }
  }
  return { cash: state.cash, northRep: state.nodes.northmarket.reputation, lakeRep: state.nodes.lakeside.reputation,
    bridge, fair, completed, missed };
}

export function compareCampaigns(seeds) {
  const rows = policies.map((policy) => {
    const runs = seeds.map((seed) => runCampaign(policy, seed));
    const total = (key) => runs.reduce((sum, run) => sum + run[key], 0);
    const mean = (key) => Math.round(total(key) / runs.length * 10) / 10;
    return { policy, runs: runs.length, meanCash: mean('cash'), meanNorthRep: mean('northRep'), meanLakeRep: mean('lakeRep'),
      bridgeBooked: total('bridge'), fairBooked: total('fair'), completed: total('completed'), missed: total('missed') };
  });
  console.table(rows);
}
