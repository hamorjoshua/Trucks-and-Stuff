import { activeLanes } from '../sim.js';

export const gapKey = gap => gap && gap.nodeId + '/' + gap.cargo;

export function nextGap(forecast, current) {
  const i = forecast.shortage.findIndex(gap => gapKey(gap) === current);
  return forecast.shortage[i + 1] ?? forecast.shortage[0];
}

// Compare constraints at loading time. An unused alternate road is weaker
// evidence than a staffed road that cannot run or a binding loading limit.
export function shortageCause(state, forecast, gap) {
  const lanes = activeLanes(state);
  const run = lane => forecast.lanes[lane.id];
  const routes = lanes.filter(lane => lane.to === gap.nodeId && lane.cargo === gap.cargo);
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
          .sort((a, b) => headroom(b) - headroom(a))[0]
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
          return { lane: feeder, rank: 4, reason: `Crossroads lacks ${gap.cargo} at loading. ${issue} Incoming loads arrive after dispatch.` };
        }
      }
      return { lane, rank: 3, reason: `There is too little ${gap.cargo} at the loading end to fill the order.` };
    }
    return { lane, rank: r.assigned ? 3 : 2, reason: 'Too few available trucks on this route to fill tomorrow’s order.' };
  });
  return candidates.sort((a, b) => b.rank - a.rank)[0];
}
