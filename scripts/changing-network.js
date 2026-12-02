// Matched campaigns: nine trucks, no purchases or bookings, same Fairhaven opening.
// Shortlist moves using tomorrow's dispatch and two ordinary days. Compare finalists
// using the player-visible weekly forecast. Never simulate future announcements.
import { advanceDay, assignTrucks, CEDAR_ORDER, forecastWeek, newGame, regularPallets, signFairhaven } from '../src/sim.js';

function moves(state) {
  const plans = [state];
  for (const [from, lane] of Object.entries(state.lanes)) {
    if (!lane.trucks) continue;
    const released = assignTrucks(state, from, -1);
    for (const to of Object.keys(state.lanes)) {
      if (from !== to) plans.push(assignTrucks(released, to, 1));
    }
  }
  return plans;
}

function customerScore(shipped, ordered, confidence, withheld) {
  const fill = ordered ? shipped / ordered : 0;
  return shipped + 4 * fill + Math.min(confidence, 40) / 3 - withheld;
}

function shortScore(state) {
  let score = 0;
  for (let i = 0; i < 3; i++) {
    state = advanceDay(state, { announce: false, projectedWeather: i ? 'clear' : undefined });
    for (const id of Object.keys(state.report.demand)) {
      const demand = state.report.demand[id];
      score += customerScore(regularPallets(state.report, id), demand.food + demand.materials,
        state.nodes[id].reputation, state.report.withheld[id]);
    }
  }
  return score;
}

function choose(plans) {
  const finalists = plans.length <= 10 ? plans : plans.map(plan => ({ plan, score: shortScore(plan) }))
    .sort((a, b) => b.score - a.score).slice(0, 3).map(candidate => candidate.plan);
  let best, bestScore = -Infinity;
  for (const plan of finalists) {
    const week = forecastWeek(plan);
    const score = week.reduce((sum, d) => sum + Object.values(d.markets)
      .reduce((n, m) => n + customerScore(m.delivered, m.ordered, m.confidence, m.withheld), 0), 0);
    if (score > bestScore) { best = plan; bestScore = score; }
  }
  return best;
}

function replan(state) {
  let plan = choose([state, ...Object.keys(state.lanes).filter(id => !CEDAR_ORDER.includes(id) && state.lanes[id].trucks)
    .map(priority => ({ ...state, priority }))]);
  plan = choose(moves(plan));
  plan = choose(moves(plan));
  const staffed = Object.keys(plan.lanes).filter(id => plan.lanes[id].trucks);
  plan = choose(staffed.map(serviceLane => ({ ...plan, serviceLane })));
  plan = choose(CEDAR_ORDER.map(cedarFirst => ({ ...plan, cedarFirst })));
  return choose([null, ...staffed.filter(id => !CEDAR_ORDER.includes(id))].map(priority => ({ ...plan, priority })));
}

function campaign(state, recordPlan) {
  let delivered = 0, ordered = 0, pausedMarketDays = 0, withheld = 0;
  const changes = { assignments: 0, service: 0, pickup: 0, priority: 0 };
  while (state.day < 60) {
    if (recordPlan && (state.disruptions.some(n => [n.announced, n.start - 1, n.start + 1, n.end].includes(state.day))
      || Object.values(state.nodes).some(n => n.poorDays > 0 || n.pausedThrough === state.day))) {
      const next = replan(state);
      changes.assignments += Number(Object.keys(state.lanes).some(id => next.lanes[id].trucks !== state.lanes[id].trucks));
      changes.service += Number(next.serviceLane !== state.serviceLane);
      changes.pickup += Number(next.cedarFirst !== state.cedarFirst);
      changes.priority += Number(next.priority !== state.priority);
      recordPlan(next);
      state = next;
    }
    state = advanceDay(state);
    for (const [id, demand] of Object.entries(state.report.demand)) {
      delivered += regularPallets(state.report, id);
      ordered += demand.food + demand.materials;
      withheld += state.report.withheld[id];
      pausedMarketDays += Number(state.nodes[id].terms === 'paused');
    }
  }
  return { delivered, ordered, fill: (100 * delivered / ordered).toFixed(1) + '%', cash: state.cash, withheld, pausedMarketDays, changes };
}

let opening = newGame(0);
if (process.argv[2]) opening.seed = Number(process.argv[2]) >>> 0;
while (opening.day < 8) opening = advanceDay(opening);
opening = signFairhaven(opening, 'idle');
const early = replan(opening);
const fixed = campaign(early);
// Replay opening transfers under both default and early policies, plus the early
// plan and every complete configuration the adaptive campaign actually deployed.
const alternatives = [];
for (const policy of [opening, { ...early, lanes: opening.lanes }]) alternatives.push(...moves(policy));
alternatives.push(early);
const adaptive = campaign(early, plan => alternatives.push({ ...opening,
  lanes: plan.lanes, priority: plan.priority, serviceLane: plan.serviceLane, cedarFirst: plan.cedarFirst }));
const unique = new Map(alternatives.map(plan => [JSON.stringify([plan.lanes, plan.priority, plan.serviceLane, plan.cedarFirst]), plan]));
const comparisons = [...unique.values()].map(plan => campaign(plan));
console.log({ seed: process.argv[2] ?? 'default', held: fixed, fixedPlans: unique.size,
  bestFixedByDeliveries: comparisons.sort((a, b) => b.delivered - a.delivered)[0], adaptive });
