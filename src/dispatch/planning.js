import { activeLanes, advanceDay, forecastDay, moveTruck, setPriority, truckLane, truckPayload, STEEL_PER_BEAM } from '../sim.js';
import { REPAIR_COST } from '../upkeep.js';

const cache = new WeakMap();
export function decisionLens(state) {
  if (cache.has(state)) return cache.get(state);
  let day = state, pallets = 0, profit = 0;
  const days = [];
  for (let i = 0; i < 2; i++) {
    day = advanceDay(day, { breakdownRoll: () => 1 });
    const r = day.report;
    const delivered = r.delivered.food + r.delivered.materials +
      Object.values(r.beams).reduce((n, job) => n + STEEL_PER_BEAM * job.delivered, 0);
    days.push(delivered);
    pallets += delivered;
    profit += r.revenue - r.fuel - r.service - Object.values(r.breakdownRisks).reduce((n, risk) => n + risk * REPAIR_COST, 0);
  }
  const result = { pallets, profit: Math.round(profit), days, contracts: day.contracts, nodes: day.nodes };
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
          !truckPayload(truck.type,lane,forecast.weather,state.loadingDock) || state.priority === lane.id) continue;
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
