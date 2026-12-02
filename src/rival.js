// Tideway buys its own freight and shares one daily dispatch budget across all customers.
export const RIVAL_DAY = 16;
const cargos = ['food', 'materials'];
const initial = () => ({ allotment: 0, misses: 0, full: 0, opening: false });

export function splitOrders(state, orders) {
  if (state.day < RIVAL_DAY) return;
  const routes = [];
  for (const [market, demand] of Object.entries(orders)) {
    const node = state.nodes[market];
    node.tideway ??= {};
    for (const cargo of cargos) {
      if ((market === 'fairhaven' && cargo === 'materials') || (market === 'westbank' && cargo === 'food')) continue;
      const account = node.tideway[cargo] ??= initial();
      // Keep a trial consignment with the incumbent, even at minimum confidence.
      const standing = Math.min(account.allotment, Math.max(0, demand[cargo] - 3));
      const trial = account.bid ? Math.min(3, standing) : 0;
      const booked = standing - trial;
      const lane = market === 'fairhaven' ? 'cedar-fairhaven' : `crossroads-${market}-${cargo}`;
      routes.push({ market, cargo, lane, booked, trial, player: demand[cargo] - booked, delivered: 0 });
      demand[cargo] -= booked;
      node.demand[cargo] = demand[cargo];
      state.report.withheld[market] += booked;
    }
  }
  const capacity = { rain: 20, 'fuel-spike': 17 }[state.weather] ?? 24;
  state.report.rival = { capacity, routes, specials: [] };
}

export function dispatchRival(state, incidents) {
  const rival = state.report.rival;
  if (!rival) return;
  let room = rival.capacity;
  let dock = incidents.some(d => d.limit) ? 12 : Infinity;
  const supply = {
    food: 24 - (state.weather === 'heatwave' ? 8 : 0) - (incidents.some(d => d.supplier === 'cedar') ? 8 : 0),
    materials: 24 - (state.weather === 'port-backlog' ? 8 : 0) - (incidents.some(d => ['steelworks', 'bayport'].includes(d.supplier)) ? 8 : 0),
  };
  function load(lane, cargo, amount, whole = false) {
    if (incidents.some(d => d.lane === lane)) return { delivered: 0, reason: 'road closed' };
    const depot = lane.startsWith('crossroads-');
    const available = Math.min(room, supply[cargo], depot ? dock : Infinity);
    const delivered = whole && available < amount ? 0 : Math.min(amount, available);
    const reason = delivered >= amount ? '' : available === room ? 'fleet capacity committed elsewhere'
      : available === supply[cargo] ? 'supplier or weather limit' : 'Crossroads loading limit';
    room -= delivered;
    supply[cargo] -= delivered;
    if (depot) dock -= delivered;
    return { delivered, reason };
  }
  function bid(market, lane, cargo, size, label) {
    if (rival.specials.length || !load(lane, cargo, size, true).delivered) return false;

    const node = state.nodes[market];
    const cost = node.reputation <= 10 || (label === 'steel beam' && node.lastRivalBeam === state.day - 1) ? 0 : 1;
    if (label === 'steel beam') node.lastRivalBeam = state.day;
    rival.specials.push({ market, lane, size, label, cost });
    node.reputation -= cost;
    state.report.events.push({ day: state.day, type: 'contract', nodeId: market,
      title: 'Tideway won the ' + label, detail: `Its bid filled the unclaimed job using ${size} of ${rival.capacity} pallet spaces.${cost ? ' Customer goodwill shifted one confidence point toward Tideway.' : ''}` });
    return true;
  }
  // On deadline day a customer can ask Tideway to finish a missed player booking.
  for (const job of state.contracts) {
    if (job.status !== 'failed' || job.resolvedDay !== state.day || !['rush', 'surplus'].includes(job.kind)) continue;
    const progress = job.kind === 'rush' ? state.report.marketDeliveries[job.nodeId][job.cargo] : job.delivered;
    bid(job.nodeId, `crossroads-${job.nodeId}-${job.cargo}`, job.cargo, job.quantity - progress,
      job.kind === 'rush' ? 'bridge crew balance' : 'Lakeside fair balance');
  }
  // Expired crew and fair offers precede unfilled spot beams.
  for (const offer of state.offers) {
    if (offer.expiresDay !== state.day - 1 || !['rush', 'surplus'].includes(offer.kind)) continue;
    bid(offer.nodeId, `crossroads-${offer.nodeId}-${offer.cargo}`, offer.cargo, offer.quantity,
      offer.kind === 'rush' ? 'bridge crew order' : 'Lakeside fair order');
  }
  const targets = Object.keys(state.report.demand).sort((a, b) =>
    state.nodes[a].reputation - state.nodes[b].reputation || a.localeCompare(b));
  for (const market of targets) {
    const beam = state.report.beams[market];
    if (beam && beam.delivered < beam.ordered && bid(market, 'steelworks-' + market, 'materials', 8, 'steel beam')) beam.rival = 1;
  }
  for (const market of targets) {
    for (const route of rival.routes.filter(r => r.market === market && r.booked)) {
      Object.assign(route, load(route.lane, route.cargo, route.booked));
      const previous = state.marketHistory?.[market]?.at(-1)?.rival?.find(r => r.cargo === route.cargo);
      if (route.reason && route.reason !== previous?.reason) {
        state.report.events.push({ day: state.day, type: 'shortage', nodeId: market, laneId: route.lane,
          title: 'Tideway missed a regular run', detail: `${route.delivered} of ${route.booked} ${route.cargo} pallets arrived · ${route.reason}. A fully served trial can win this business back sooner.` });
      }
    }
  }
  // Before the player opens Westbank, it asks Tideway for samples from spare capacity.
  if (state.growth?.offers.westbank && !state.nodes.westbank) {
    const growth = state.growth;
    const signed = Boolean(growth.tidewayFirst);
    const ordered = signed ? 8 : 4;
    rival.westbank = { signed, ordered, ...load('crossroads-westbank-materials', 'materials', ordered) };
    if (!signed && rival.westbank.delivered === ordered && ++growth.samples === 3) {
      growth.tidewayFirst = state.day;
      state.report.events.push({ day: state.day, type: 'contract', title: 'Tideway signs Westbank first',
        detail: 'Three full four-pallet samples earned eight daily materials pallets. You can still open the lane, serve the remaining orders and bid for trials.' });
    }
  }
  rival.used = rival.capacity - room;
  for (const route of rival.routes) route.closed = incidents.some(d => d.lane === route.lane);
}

export function reviewShares(state, name) {
  for (const r of state.report.rival?.routes ?? []) {
    const { market, cargo, player } = r;
    const account = state.nodes[market].tideway[cargo];
    const fill = state.report.marketDeliveries[market][cargo];
    if (!player) {
      account.full = account.misses = 0;
      account.opening = false;
      continue;
    }
    account.misses = fill < player * 0.75 ? account.misses + 1 : 0;
    account.full = fill >= player && r.trial ? account.full + 1 : 0;
    account.opening = Boolean(account.full && (account.opening || r.delivered < r.booked));
    const loseAfter = state.nodes[market].reputation <= 60 ? 3 : 5;
    const winAfter = account.opening ? 3 : 5;
    let change = 0, why;
    if (account.misses >= loseAfter && !r.closed && r.delivered === r.booked) {
      change = Math.min(6, Math.max(0, player - r.trial - 3));
      why = `${account.misses} short days`;
    } else if (account.full >= winAfter) {
      change = -Math.min(6, account.allotment);
      why = `${account.full} fully served days${account.opening ? ' while Tideway missed freight' : ''}`;
    }
    if (change) {
      account.allotment += change;
      if (!account.allotment) account.bid = false;
      account.full = account.misses = 0;
      account.opening = false;
      state.report.events.push({ day: state.day, type: 'contract', nodeId: market, laneId: r.lane,
        title: name(market) + (change > 0 ? ' shifts freight to Tideway' : ' returns freight to you'),
        detail: `${Math.abs(change)} daily ${cargo} pallets ${change > 0 ? 'go to Tideway' : 'return to your trucks'} from tomorrow after ${why}.` });
    }
    r.change = change;
  }
}

export function toggleTrial(previous, market, cargo) {
  if (!previous.nodes[market]?.tideway?.[cargo]?.allotment) return previous;
  const state = structuredClone(previous);
  const account = state.nodes[market].tideway[cargo];
  account.bid = !account.bid;
  if (!account.bid) {
    account.full = 0;
    account.opening = false;
  }
  return state;
}
