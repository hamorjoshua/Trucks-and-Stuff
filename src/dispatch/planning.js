import {
  advanceDay, allLanes, acceptContract, buyLoadingDock, buyReliefFood, buyTruck, CEDAR_ORDER, forecastWeek,
  moveTruck, openSite, signFairhaven, STEEL_PER_BEAM, truckLane, truckPayload,
} from '../sim.js';
import { overhaulTruck, REPAIR_COST } from '../upkeep.js';
import { daysUntilTransfer } from '../rival.js';

export function applyDispatchChange(state, change) {
  const { type, truck, lane, body, offer, first, policy } = change;
  switch (type) {
    case 'move': {
      const unit = state.fleet.find(t => t.id === truck);
      const route = allLanes.find(candidate => candidate.id === lane);
      if (!unit || (lane !== 'idle' && (!route || !truckPayload(unit.type, route, 'clear', state.loadingDock)))) return state;
      return moveTruck(state, truck, lane);
    }
    case 'priority':
      return state.priority === lane || (lane && !state.lanes[lane]) ? state : { ...state, priority: lane };
    case 'overhaul':
      return overhaulTruck(state, truck);
    case 'purchase':
      return buyTruck(state, body);
    case 'dock':
      return buyLoadingDock(state);
    case 'relief':
      return buyReliefFood(state);
    case 'contract':
      return acceptContract(state, offer);
    case 'opening': {
      if (offer !== 'fairhaven') return openSite(state, offer, truck, first);
      const signed = signFairhaven(state, truckLane(state, truck), truck);
      return signed === state ? state : {
        ...signed, ...policy, fairhavenAgreement: { day: state.day, truck },
      };
    }
    case 'cover':
      return state.lanes[lane] && state.serviceLane !== lane ? { ...state, serviceLane: lane } : state;
    case 'pickup':
      return state.nodes.fairhaven && CEDAR_ORDER.includes(lane) && state.cedarFirst !== lane
        ? { ...state, cedarFirst: lane } : state;
    default:
      return state;
  }
}

export function replayDraft(base, changes) {
  let state = base;
  const rejected = [];
  const purchased = new Map();
  for (const [index, change] of changes.entries()) {
    const truck = change.truck < 0 ? purchased.get(change.truck) : change.truck;
    const next = applyDispatchChange(state, { ...change, truck });
    if (next !== state && change.type === 'purchase') purchased.set(change.unit, next.fleet.at(-1).id);
    if (next === state) rejected.push(index);
    state = next;
  }
  return { state, rejected, purchased, cost: base.cash - state.cash };
}

const projections = new WeakMap();
const weekly = new WeakMap();

export function dispatchWeek(state) {
  if (!weekly.has(state)) weekly.set(state, forecastWeek(state));
  return weekly.get(state);
}

function project(state, days) {
  if (!projections.has(state)) projections.set(state, [state]);
  const path = projections.get(state);
  while (path.length <= days) {
    path.push(advanceDay(path.at(-1), { breakdownRoll: () => 1, announce: path.length === 1 }));
  }
  return path;
}

export function reportFigures(report) {
  const delivered = report.delivered.food + report.delivered.materials +
    Object.values(report.beams ?? {}).reduce((sum, beam) => sum + beam.delivered * STEEL_PER_BEAM, 0);
  const expectedRepair = Math.round(Object.values(report.breakdownRisks ?? {}).reduce((sum, risk) => sum + risk * REPAIR_COST, 0));
  return { delivered, profit: report.revenue - report.fuel - report.service - expectedRepair };
}

export function dispatchLens(state, days = 2) {
  const report = project(state, 1)[1].report;
  const tomorrow = reportFigures(report);
  const daily = days === 7 ? dispatchWeek(state) : project(state, days).slice(1, days + 1)
    .map(day => reportFigures(day.report));
  return {
    delivered: Math.round(daily.reduce((sum, day) => sum + day.delivered, 0)),
    profit: Math.round(daily.reduce((sum, day) => sum + day.profit, 0)),
    tomorrow, report,
  };
}

export function commitments(state) {
  const active = state.contracts.filter(contract => contract.status === 'active').sort((a, b) => a.dueDay - b.dueDay);
  const path = project(state, Math.max(1, ...active.map(contract => contract.dueDay - state.day)));
  return active.map(contract => {
    const end = path[Math.max(0, contract.dueDay - state.day)];
    const result = end.contracts.find(candidate => candidate.id === contract.id);
    const status = result?.status !== 'completed' ? 'Will miss' :
      result.resolvedDay === contract.dueDay && contract.dueDay > state.day + 1 ? 'At risk' : 'On track';
    return { ...contract, status, projected: result?.delivered ?? contract.delivered };
  });
}

export function draftStakes(base, draft) {
  const before = commitments(base);
  const after = commitments(draft);
  const flags = after.filter(order => before.find(old => old.id === order.id)?.status !== order.status)
    .map(order => ({ node: order.nodeId, label: order.cargo + ' contract', status: order.status }));
  const basePath = project(base, 2);
  const draftPath = project(draft, 2);
  const eventKey = event => event.nodeId + '/' + event.title;
  const events = path => path.slice(1, 3).flatMap(day => day.report.events)
    .filter(event => /shifts freight to Tideway|returns freight to you/i.test(event.title));
  const oldEvents = new Set(events(basePath).map(eventKey));
  const newEvents = new Set(events(draftPath).map(eventKey));
  for (const event of events(draftPath)) {
    if (!oldEvents.has(eventKey(event))) flags.push({ node: event.nodeId, label: 'Tideway', status: event.title });
  }
  for (const event of events(basePath)) {
    if (!newEvents.has(eventKey(event))) flags.push({ node: event.nodeId, label: 'Tideway', status: 'Forecast changes: ' + event.title });
  }
  for (const [node, beam] of Object.entries(draftPath[1].report.beams)) {
    const old = basePath[1].report.beams[node];
    if (beam.delivered !== old.delivered || beam.ordered !== old.ordered) {
      flags.push({ node, label: 'Beams', status: beam.delivered + '/' + beam.ordered + ' due tomorrow' });
    }
  }
  for (const [node, market] of Object.entries(draftPath[2].nodes)) {
    const old = basePath[2].nodes[node];
    if (!old || !draftPath[2].report.demand[node]) continue;
    for (const tier of [40, 65, 70, 80, 82]) {
      if ((market.reputation >= tier) !== (old.reputation >= tier)) {
        flags.push({ node, label: 'Confidence', status: market.reputation >= tier ? 'Reaches ' + tier : 'Drops below ' + tier });
      }
    }
  }
  return flags;
}

export function approachingTransfers(state, report) {
  return (report.rival?.routes ?? []).flatMap(route => {
    const days = daysUntilTransfer(state, route);
    return days > 0 && days <= 2 ? [{ ...route, days }] : [];
  });
}
