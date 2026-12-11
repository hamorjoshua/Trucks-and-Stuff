import { assignmentTrials, placeName, transferText } from './choices.js';
import { bottleneckText, docketLimit } from './docket.js';
import { activeLanes, allLanes, isDepot, cargoWord } from '../sim.js';

export const gapKey = gap => gap && gap.nodeId + '/' + gap.cargo;

export function nextGap(forecast, current) {
  const i = forecast.shortage.findIndex(gap => gapKey(gap) === current);
  return forecast.shortage[i + 1] ?? forecast.shortage[0];
}

export function depotSupply(lanes, forecast, townId, cargo) {
  const sources = new Set(lanes.filter(l => l.to === townId && l.cargo === cargo && isDepot(l.from)).map(l => l.from));
  const depotRoutes = lanes.filter(l => sources.has(l.from) && l.cargo === cargo && forecast.demand[l.to]?.[cargo] > 0);
  const towns = new Set(depotRoutes.map(l => l.to));
  const bypasses = lanes.filter(l => towns.has(l.to) && !isDepot(l.from) && l.cargo === cargo);
  const orders = [...towns].reduce((sum, town) => sum + forecast.demand[town][cargo], 0);
  const bypassLoads = bypasses.reduce((sum, l) => sum + forecast.lanes[l.id].quantity, 0);
  const scarce = towns.size >= 2 && towns.has(townId)
    && Math.max(...depotRoutes.map(l => forecast.lanes[l.id].stock)) < orders - bypassLoads;
  const depotName = [...sources].map(placeName).join(' and ');
  const stockReason = `${depotName} won't have enough ${cargoWord(cargo)} for ${towns.size === 2 ? 'both towns' : 'all towns'} tomorrow.`;
  return { scarce, bypasses, reason: stockReason };
}

// A transfer must reduce the network's unmet orders. A bypass can also help
// a second town drawing on the same depot stock.
export function shortageCause(state, forecast, gap) {
  const lanes = activeLanes(state);
  const run = lane => forecast.lanes[lane.id];
  const routes = lanes.filter(lane => lane.to === gap.nodeId && lane.cargo === gap.cargo);
  const { scarce: sharedStock, bypasses, reason: stockReason } = depotSupply(lanes, forecast, gap.nodeId, gap.cargo);
  const deliveryRoutes = sharedStock ? [...new Set([...routes, ...bypasses])] : routes;
  const feeders = lanes.filter(lane => lane.cargo === gap.cargo && routes.some(route => route.from === lane.to));
  const fixes = [];
  const replenishment = new Map();
  for (const lane of [...deliveryRoutes, ...feeders]) {
    for (const { truck, from, next, sourceLoss, following, baselineFollowing, networkRelief } of assignmentTrials(state, forecast, lane)) {
      const extra = next.lanes[lane.id].quantity - run(lane).quantity;
      if (extra <= 0) continue;
      const remaining = next.shortage.find(s => gapKey(s) === gapKey(gap))?.quantity ?? 0;
      const relief = gap.quantity - remaining;
      const bypassRelief = sharedStock && relief === 0 && bypasses.includes(lane)
        && forecast.shortage.some(s => s.nodeId === lane.to && s.cargo === lane.cargo
          && s.quantity > (next.shortage.find(g => gapKey(g) === gapKey(s))?.quantity ?? 0));
      const suppliesTown = feeders.includes(lane) && sharedStock
        && (baselineFollowing.shortage.find(s => gapKey(s) === gapKey(gap))?.quantity ?? 0)
          > (following.shortage.find(s => gapKey(s) === gapKey(gap))?.quantity ?? 0);
      if (networkRelief > 0 && ((deliveryRoutes.includes(lane) && (relief > 0 || bypassRelief)) || suppliesTown)) {
        const lost = sourceLoss.reduce((sum, quantity) => sum + quantity, 0);
        fixes.push({ lane, truck, from, sourceLoss, relief, networkRelief, lost, idle: from === 'idle' });
      }
      if (feeders.includes(lane)) {
        const netInbound = feeders.reduce((sum, feeder) => sum + next.lanes[feeder.id].quantity - run(feeder).quantity, 0);
        replenishment.set(lane.id, Math.max(netInbound, replenishment.get(lane.id) ?? 0));
      }
    }
  }
  const best = fixes.sort((a, b) => b.networkRelief - a.networkRelief || b.relief - a.relief || a.lost - b.lost || Number(b.idle) - Number(a.idle))[0];
  if (best) {
    const r = run(best.lane);
    let cause = bottleneckText(best.lane, r, placeName(best.lane.from));
    if (sharedStock && isDepot(best.lane.from) && docketLimit(best.lane, r) === 'stock') cause += ' ' + stockReason;
    const action = best.idle ? `Assign idle truck ${best.truck.id}` :
      `Move truck ${best.truck.id} from ${transferText(best.from, best.sourceLoss)}`;
    let connection = '';
    if (best.lane.to !== gap.nodeId) {
      connection = isDepot(best.lane.to)
        ? `This run supplies ${placeName(best.lane.to)} for ${placeName(gap.nodeId)} the day after tomorrow.`
        : `The direct ${placeName(best.lane.to)} run frees depot ${cargoWord(gap.cargo)} for ${placeName(gap.nodeId)}.`;
    }
    return {
      lane: best.lane, truckId: best.truck.id, connection,
      reason: `${cause} ${action}. Two-day total shortage falls by ${best.networkRelief}.`,
    };
  }
  const candidates = routes.map(lane => {
    const r = run(lane);
    const depotShort = sharedStock && isDepot(lane.from) && feeders.length > 0;
    if (!depotShort && r.blocked === 'closed') {
      return { lane, rank: Math.min(r.truckCapacity, r.stock, r.remaining) > 0 ? 5 : 1, reason: 'This road is closed tomorrow.' };
    }
    if (!depotShort && r.blocked === 'crew') {
      return { lane, rank: 5, reason: 'The ' + placeName(lane.from) + ' loading crew is at capacity. Change dispatch priority at the depot.' };
    }
    if (depotShort || (r.stock <= r.quantity && r.stock < r.remaining && r.capacity >= r.stock)) {
      if (isDepot(lane.from)) {
        const headroom = l => Math.min(run(l).stock, run(l).remaining) - run(l).quantity;
        const feeder = feeders
          .filter(l => headroom(l) > 0 && (run(l).blocked !== 'closed' || run(l).truckCapacity > 0))
          .sort((a, b) => (replenishment.get(b.id) ?? 0) - (replenishment.get(a.id) ?? 0) || headroom(b) - headroom(a))[0]
          ?? feeders.find(l => {
            const inbound = run(l);
            return inbound.quantity === inbound.stock && inbound.capacity > inbound.quantity
              && inbound.remaining > inbound.quantity;
          }) ?? (sharedStock ? feeders[0] : null);
        if (feeder) {
          const supply = run(feeder);
          let issue = replenishment.get(feeder.id) > 0 ? 'This supply route can bring in more stock.' : 'This route supplies the depot.';
          if (supply.blocked === 'closed') issue = 'This supply road is closed.';
          else if (supply.quantity === supply.stock) issue = 'The supplier has too little stock to load.';
          return { lane: feeder, rank: depotShort ? 6 : 4, reason: `${issue} Incoming loads can supply ${placeName(gap.nodeId)} the day after tomorrow.` };
        }
      }
      return { lane, rank: 3, reason: `There is too little ${cargoWord(gap.cargo)} at the loading end to fill the order.` };
    }
    return { lane, rank: r.assigned ? 3 : 2, reason: 'Too few available trucks on this route to fill tomorrow’s order.' };
  });
  return candidates.sort((a, b) => b.rank - a.rank)[0];
}

// One plain line linking an alert to the route it opened, for when that route
// doesn't itself run to the short town.
export function alertChain(gap, lane) {
  const town = placeName(gap.nodeId), cargo = cargoWord(gap.cargo);
  const depot = allLanes.find(l => l.to === gap.nodeId && l.cargo === gap.cargo && isDepot(l.from))?.from;
  const via = depot ? placeName(depot) : 'the depot';
  const short = `${town} is short ${gap.quantity} ${cargo} tomorrow.`;
  if (lane.to === gap.nodeId) {
    return isDepot(lane.from) ? `${short} This route delivers it.`
      : `${short} This route delivers it straight from ${placeName(lane.from)}, bypassing ${via}.`;
  }
  if (isDepot(lane.to)) {
    return `${short} ${town} gets its ${cargo} through ${placeName(lane.to)}, and this route restocks ${placeName(lane.to)} in time for the day after tomorrow.`;
  }
  return `${short} ${town} and ${placeName(lane.to)} share ${via}' ${cargo}. Supplying ${placeName(lane.to)} directly on this route leaves more for ${town}.`;
}
