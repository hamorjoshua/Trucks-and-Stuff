import { docketLimit, laneTarget } from './docket.js';
import { activeLanes, advanceDay, forecastDay, moveTruck, setPriority, truckLane, weatherOf, truckPayload, STEEL_PER_BEAM, sumCargos } from '../sim.js';
import { REPAIR_COST } from '../upkeep.js';

const cache = new WeakMap();
export function decisionLens(state) {
  if (cache.has(state)) return cache.get(state);
  let day = state, pallets = 0, profit = 0;
  const days = [];
  const beamDeliveries = {};
  let tomorrow;
  for (let i = 0; i < 2; i++) {
    day = advanceDay(day, { breakdownRoll: () => 1 });
    const r = day.report;
    tomorrow ??= r;
    for (const [town, job] of Object.entries(r.beams)) {
      beamDeliveries[town] = (beamDeliveries[town] ?? 0) + job.delivered;
    }
    const delivered = sumCargos(r.delivered) +
      Object.values(r.beams).reduce((n, job) => n + STEEL_PER_BEAM * job.delivered, 0);
    days.push(delivered);
    pallets += delivered;
    profit += r.revenue - r.fuel - r.service - Object.values(r.breakdownRisks).reduce((n, risk) => n + risk * REPAIR_COST, 0);
  }
  const result = { pallets, profit: Math.round(profit), days, tomorrow, beamDeliveries, contracts: day.contracts, nodes: day.nodes };
  cache.set(state, result);
  return result;
}

// Preserve live controls, scroll containers and SVG animations across operating days.
export function reconcile(parent, html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  function sync(target, source) {
    const key = el => el.nodeType === 1 ? [el.localName, el.getAttribute('data-act'), el.getAttribute('data-key')].join('/') : el.nodeType;
    let child = target.firstChild;
    for (const item of [...source.childNodes]) {
      if (!child || key(child) !== key(item)) {
        let found = child?.nextSibling;
        while (found && key(found) !== key(item)) found = found.nextSibling;
        target.insertBefore(found || item.cloneNode(true), child);
        child = child ? child.previousSibling : target.lastChild;
      }
      if (item.nodeType === 1) {
        for (const attr of [...child.attributes]) if (!item.hasAttribute(attr.name)) child.removeAttribute(attr.name);
        for (const attr of item.attributes) if (child.getAttribute(attr.name) !== attr.value) child.setAttribute(attr.name, attr.value);
        sync(child, item);
      } else if (child.nodeValue !== item.nodeValue) child.nodeValue = item.nodeValue;
      child = child.nextSibling;
    }
    while (child) { const next = child.nextSibling; child.remove(); child = next; }
  }
  sync(parent, template.content);
}

// Search only the affected town's delivery routes and trucks with spare space.
export function pairedPlan(state, forecast, gap) {
  const current = decisionLens(state);
  let best;
  const donors = new Set(Object.values(forecast.lanes).flatMap(run =>
    run.trucks.filter(t => t.loaded < t.capacity).map(t => t.id)));
  for (const lane of activeLanes(state).filter(l => l.to === gap.nodeId && l.cargo === gap.cargo && forecast.lanes[l.id].blocked !== 'closed')) {
    for (const truck of state.fleet) {
      const home = truckLane(state, truck.id);
      if (truck.shopDays || home === lane.id || (home !== 'idle' && !donors.has(truck.id)) ||
          !truckPayload(truck.type,lane,weatherOf(forecast, lane.from),state.loadingDock, truck.chains) || state.priority === lane.id) continue;
      const moved = moveTruck(state,truck.id,lane.id);
      const proposed = setPriority(moved,lane.id);
      const next = forecastDay(proposed);
      const remaining = next.shortage.find(g => g.nodeId === gap.nodeId && g.cargo === gap.cargo)?.quantity ?? 0;
      if (remaining >= gap.quantity) continue;
      const lens = decisionLens(proposed);
      if (lens.pallets < current.pallets) continue;
      if (!best || lens.pallets > best.lens.pallets || (lens.pallets === best.lens.pallets && lens.profit > best.lens.profit))
        best = { truck,lane,lens,remaining };
    }
  }
  return best;
}

// A better body must move real freight. For a working donor, forecast the
// reciprocal assignment too, so borrowing its capacity cannot hide a loss.
export function fleetMismatches(state, forecast) {
  const matches = new Map();
  const lanes = activeLanes(state);
  const byId = new Map(lanes.map(lane => [lane.id, lane]));
  const crew = state.fleet.filter(t => !t.shopDays).map(truck => {
    const home = byId.get(truckLane(state, truck.id));
    const manifest = home && forecast.lanes[home.id].trucks.find(t => t.id === truck.id);
    return {truck, home, manifest};
  });
  for (const {truck, home, manifest} of crew) {
    if (!manifest || manifest.loaded < manifest.capacity) continue;
    const run = forecast.lanes[home.id];
    if (!laneTarget(home, run).gap || docketLimit(home, run) !== 'trucks') continue;
    for (const partner of crew) {
      const other = partner.home;
      if (other === home || (other && !partner.manifest)) continue;
      if (truckPayload(partner.truck.type, home, weatherOf(forecast, home.from), state.loadingDock, partner.truck.chains) <= manifest.capacity) continue;
      if (other && !truckPayload(truck.type, other, weatherOf(forecast, other.from), state.loadingDock, truck.chains)) continue;
      const replacement = moveTruck(state, truck.id, other?.id ?? 'idle');
      const swapped = moveTruck(replacement, partner.truck.id, home.id);
      const next = forecastDay(swapped);
      if (next.lanes[home.id].quantity <= run.quantity) continue;
      if (other && next.lanes[other.id].quantity < forecast.lanes[other.id].quantity) continue;
      if (!matches.has(truck.id)) matches.set(truck.id, partner.truck.id);
      if (other && !matches.has(partner.truck.id)) matches.set(partner.truck.id, truck.id);
      break;
    }
  }
  return matches;
}

// The Fleet roster and the truck sheet compare the same truck against its current assignment.
const routeOptions = new WeakMap();
export function rankedMoves(state, forecast, truck) {
  if (truck.shopDays) return [];
  if (!routeOptions.has(state)) routeOptions.set(state, new Map());
  const byTruck = routeOptions.get(state);
  if (byTruck.has(truck.id)) return byTruck.get(truck.id);
  const from = truckLane(state, truck.id);
  const destinations = activeLanes(state).filter(lane =>
    lane.id !== from && truckPayload(truck.type, lane, weatherOf(forecast, lane.from), state.loadingDock, truck.chains) > 0);
  if (from !== 'idle') destinations.push({ id: 'idle' });
  const options = destinations.map(lane => {
    const proposed = moveTruck(state, truck.id, lane.id);
    const lens = decisionLens(proposed);
    const report = lens.tomorrow;
    const run = report.lanes[lane.id];
    const manifest = run?.trucks.find(entry => entry.id === truck.id);
    return {
      lane, lens, loaded: manifest?.loaded ?? 0,
      capacity: manifest?.capacity ?? 0, blocked: run?.blocked,
      sourceLoss: from === 'idle' ? 0 : forecast.lanes[from].quantity - report.lanes[from].quantity,
    };
  }).sort((a, b) => b.lens.pallets - a.lens.pallets || b.lens.profit - a.lens.profit);
  byTruck.set(truck.id, options);
  return options;
}
