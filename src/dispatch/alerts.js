import { assignmentTrials } from './choices.js';
import { activeLanes } from '../sim.js';

export const gapKey = gap => gap && gap.nodeId + '/' + gap.cargo;

export function nextGap(forecast, current) {
  const i = forecast.shortage.findIndex(gap => gapKey(gap) === current);
  return forecast.shortage[i + 1] ?? forecast.shortage[0];
}

// Compare the town's outstanding order, since extra freight on one road can
// displace a delivery on another. Depot arrivals enter stock after dispatch.
export function shortageCause(state, forecast, gap) {
  const lanes = activeLanes(state);
  const run = lane => forecast.lanes[lane.id];
  const routes = lanes.filter(lane => lane.to === gap.nodeId && lane.cargo === gap.cargo);
  const feeders = lanes.filter(lane => lane.cargo === gap.cargo && routes.some(route => route.from === lane.to));
  const fixes = [];
  const replenishment = new Map();
  for (const lane of [...routes, ...feeders]) {
    for (const { truck, from, next } of assignmentTrials(state, forecast, lane)) {
      const extra = next.lanes[lane.id].quantity - run(lane).quantity;
      if (extra <= 0) continue;
      const remaining = next.shortage.find(s => gapKey(s) === gapKey(gap))?.quantity ?? 0;
      const relief = gap.quantity - remaining;
      if (relief > 0 && routes.includes(lane)) {
        const lost = from === 'idle' ? 0 : Math.max(0, forecast.lanes[from].quantity - next.lanes[from].quantity);
        fixes.push({ lane, truck, relief, lost, idle: from === 'idle' });
      }
      if (feeders.includes(lane)) replenishment.set(lane.id, Math.max(extra, replenishment.get(lane.id) ?? 0));
    }
  }
  const best = fixes.sort((a, b) => b.relief - a.relief || a.lost - b.lost || Number(b.idle) - Number(a.idle))[0];
  if (best) {
    const others = routes.filter(lane => lane !== best.lane).map(run);
    let cause = 'This route needs more hauling capacity.';
    if (others.some(r => r.blocked === 'closed')) cause = 'The alternate road is closed.';
    else if (others.some(r => r.blocked === 'crew')) cause = 'The depot loading crew is at capacity.';
    else if (routes.some(l => l.from === 'crossroads' && run(l).stock <= run(l).quantity && run(l).stock < run(l).remaining)) {
      cause = `Crossroads lacks ${gap.cargo} at loading.`;
    }
    const action = best.idle ? 'Assigning' : 'Moving';
    const roster = best.lost > 0 ? ' Use Options → Full roster to move it.' : '';
    return {
      lane: best.lane,
      truckId: best.truck.id,
      reason: `${cause} ${action} truck ${best.truck.id} here cuts tomorrow’s shortage by ${best.relief}.${roster}`,
    };
  }
  const candidates = routes.map(lane => {
    const r = run(lane);
    if (r.blocked === 'closed') {
      return { lane, rank: Math.min(r.truckCapacity, r.stock, r.remaining) > 0 ? 5 : 1, reason: 'This road is closed tomorrow.' };
    }
    if (r.blocked === 'crew') {
      return { lane, rank: 5, reason: 'The Crossroads loading crew is at capacity. Change dispatch priority at the depot.' };
    }
    if (r.stock <= r.quantity && r.stock < r.remaining && r.capacity >= r.stock) {
      if (lane.from === 'crossroads') {
        const feeders = lanes.filter(l => l.to === lane.from && l.cargo === lane.cargo);
        const headroom = l => Math.min(run(l).stock, run(l).remaining) - run(l).quantity;
        const feeder = feeders
          .filter(l => headroom(l) > 0 && (run(l).blocked !== 'closed' || run(l).truckCapacity > 0))
          .sort((a, b) => (replenishment.get(b.id) ?? 0) - (replenishment.get(a.id) ?? 0) || headroom(b) - headroom(a))[0]
          ?? feeders.find(l => {
            const inbound = run(l);
            return inbound.quantity === inbound.stock && inbound.capacity > inbound.quantity
              && inbound.remaining > inbound.quantity;
          });
        if (feeder) {
          const supply = run(feeder);
          let issue = 'This supply route needs more hauling capacity.';
          if (supply.blocked === 'closed') issue = 'This supply road is closed.';
          else if (supply.quantity === supply.stock) issue = 'The supplier has too little stock to load.';
          return { lane: feeder, rank: 4, reason: `Crossroads lacks ${gap.cargo} at loading. ${issue} Incoming loads arrive after dispatch and can help the day after tomorrow.` };
        }
      }
      return { lane, rank: 3, reason: `There is too little ${gap.cargo} at the loading end to fill the order.` };
    }
    return { lane, rank: r.assigned ? 3 : 2, reason: 'Too few available trucks on this route to fill tomorrow’s order.' };
  });
  return candidates.sort((a, b) => b.rank - a.rank)[0];
}
