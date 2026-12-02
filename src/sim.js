export const DAY_MS = 18_000;
export const LIVE_RATES = [1, 4, 10];
export const AWAY_BLOCK_MS = 5 * 60 * 1000;
export const OFFLINE_LIMIT = 8 * 60 * 60 * 1000;
export const LOADING_DOCK_COST = 2450;
export const LOADING_DOCK_PALLETS = 2;

export const CARGOS = {
  food: { name: 'Fresh food', icon: 'wheat', color: '#d09830', capacity: 12, rate: 26 },
  materials: { name: 'Materials', icon: 'boxes', color: '#567087', capacity: 14, rate: 31 },
};

export const CONDITIONS = {
  clear: { name: 'Clear roads', detail: 'Normal travel and production across the network.', icon: 'sun' },
  rain: { name: 'Heavy rain', detail: 'Trucks carry 2 fewer pallets per run so they can finish their routes safely.', icon: 'cloud-rain' },
  'fuel-spike': { name: 'Fuel price spike', detail: 'Fuel costs 35% more per kilometre.', icon: 'fuel' },
  'port-backlog': { name: 'Port backlog', detail: 'Bayport receives 8 fewer materials pallets while dock crews clear the backlog.', icon: 'anchor' },
  heatwave: { name: 'Heatwave', detail: 'Cedar Farms packs 8 fewer pallets and fresh food spoils faster in storage.', icon: 'thermometer' },
};

export const NODES = [
  { id: 'cedar', name: 'Cedar Farms', kind: 'farm', x: 17, y: 23, icon: 'wheat' },
  { id: 'steelworks', name: 'Steelworks', kind: 'mill', x: 75, y: 18, icon: 'factory' },
  { id: 'bayport', name: 'Bayport', kind: 'port', x: 18, y: 73, icon: 'anchor' },
  { id: 'crossroads', name: 'Crossroads Depot', kind: 'depot', x: 48, y: 48, icon: 'warehouse' },
  { id: 'northmarket', name: 'Northmarket', kind: 'market', x: 83, y: 50, icon: 'building-2' },
  { id: 'lakeside', name: 'Lakeside', kind: 'market', x: 65, y: 81, icon: 'store' },
];

export const LANES = [
  { id: 'cedar-crossroads', from: 'cedar', to: 'crossroads', cargo: 'food', km: 66 },
  { id: 'bayport-crossroads', from: 'bayport', to: 'crossroads', cargo: 'materials', km: 79 },
  { id: 'steelworks-crossroads', from: 'steelworks', to: 'crossroads', cargo: 'materials', km: 67 },
  { id: 'crossroads-northmarket-food', from: 'crossroads', to: 'northmarket', cargo: 'food', km: 83 },
  { id: 'crossroads-northmarket-materials', from: 'crossroads', to: 'northmarket', cargo: 'materials', km: 83 },
  { id: 'crossroads-lakeside-food', from: 'crossroads', to: 'lakeside', cargo: 'food', km: 60 },
  { id: 'crossroads-lakeside-materials', from: 'crossroads', to: 'lakeside', cargo: 'materials', km: 60 },
  { id: 'cedar-lakeside', from: 'cedar', to: 'lakeside', cargo: 'food', km: 113 },
];

export const FAIRHAVEN = { id: 'fairhaven', name: 'Fairhaven Foods', kind: 'market', x: 41, y: 15, icon: 'store' };
export const FAIRHAVEN_ROUTE = { id: 'cedar-fairhaven', from: 'cedar', to: 'fairhaven', cargo: 'food', km: 47 };
export const FAIRHAVEN_COST = 4200;
export const FAIRHAVEN_DAY = 8;
const expandedLanes = [...LANES, FAIRHAVEN_ROUTE];
export const activeLanes = (state) => state.nodes.fairhaven ? expandedLanes : LANES;

const PRODUCERS = {
  cedar: { cargo: 'food', amount: 31, storage: 72 },
  steelworks: { cargo: 'materials', amount: 14, storage: 66 },
  bayport: { cargo: 'materials', amount: 12, storage: 58 },
};
const ORDERS = {
  northmarket: { food: 15, materials: 15 },
  lakeside: { food: 11, materials: 10 },
};
const DEPOT_LIMIT = { food: 67, materials: 88 };
const STARTING_ASSIGNMENTS = [2, 1, 1, 1, 1, 1, 1, 0];
const BASE_FLEET = 9;
const FUEL_RATE = 0.43;
const SHOP_INTERVAL = 2600;
const DEPOT_PAYROLL = 64;
const SHOP_VISIT = 145;
const CARGO_IDS = Object.keys(CARGOS);
const marketsFor = (state) => state.nodes.fairhaven ? ['northmarket', 'lakeside', 'fairhaven'] : ['northmarket', 'lakeside'];
const AWAY_LANES = LANES.filter(({ to }) => to === 'crossroads');
const AWAY_PALLETS_PER_TRUCK = 2;

const cargoCounts = () => ({ food: 0, materials: 0 });
const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const nodeName = (id) => id === FAIRHAVEN.id ? FAIRHAVEN.name : NODES.find((node) => node.id === id).name;

export function truckPrice(state) {
  return 2450 + Math.max(0, state.trucks - BASE_FLEET) * 225;
}

export function idleTrucks(state) {
  return state.trucks - Object.values(state.lanes).reduce((total, lane) => total + lane.trucks, 0);
}

export function newGame(now = Date.now()) {
  const opening = {
    version: 1, day: 0, savedAt: now, speed: 1, liveRate: 1, elapsed: 0, awayEnabled: true, awayElapsed: 0, seed: 88913,
    cash: 2360, trucks: BASE_FLEET, odometer: 0, serviceDue: 0,
    priority: null, weather: 'clear',
    nodes: Object.fromEntries(NODES.map((node) => {
      const stock = cargoCounts();
      if (node.id === 'crossroads') {
        stock.food = 33;
        stock.materials = 33;
      }
      return [node.id, { stock, demand: ORDERS[node.id] ? { ...ORDERS[node.id] } : cargoCounts(), reputation: 60 }];
    })),
    lanes: Object.fromEntries(LANES.map((lane, index) => [lane.id, { trucks: STARTING_ASSIGNMENTS[index] }])),
    offers: [], contracts: [], history: [], report: null,
  };
  return advanceDay(opening);
}

function random(state) {
  state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
  return state.seed / 4294967296;
}

function weatherForDraw(draw) {
  if (draw < 0.60) return 'clear';
  if (draw < 0.72) return 'rain';
  if (draw < 0.82) return 'fuel-spike';
  if (draw < 0.91) return 'port-backlog';
  return 'heatwave';
}

function event(state, type, title, detail, nodeId, laneId) {
  state.report.events.push({ day: state.day, type, title, detail, nodeId, laneId });
}

export const DISRUPTIONS = {
  bridge: { name: 'Lakeside food bridge repairs', detail: 'The Crossroads food lane to Lakeside closes. The Cedar bypass stays open.', lane: 'crossroads-lakeside-food' },
  harvest: { name: 'Cedar harvest crew shortage', detail: 'Cedar packs 14 fewer food pallets per day. Review its pickup order.', supplier: 'cedar', loss: 14 },
  port: { name: 'Bayport dock strike', detail: 'Bayport receives 10 fewer materials pallets per day. Steelworks can still ship.', supplier: 'bayport', loss: 10 },
  depot: { name: 'Crossroads loading crew shortage', detail: 'Crossroads can load 28 outbound pallets per day. First dispatch gets first access. Farm-direct trucks load separately.', limit: 28 },
};

function updateDisruption(state, announce) {
  if (state.disruption && state.day > state.disruption.end) delete state.disruption;
  if (announce && state.day >= 10 && (state.day - 10) % 8 === 0) {
    const kinds = Object.keys(DISRUPTIONS);
    let choices = kinds.filter(kind => !(state.recentDisruptions ?? []).includes(kind));
    if (!choices.length) {
      choices = kinds.filter(kind => kind !== state.recentDisruptions.at(-1));
      state.recentDisruptions = [];
    }
    const kind = choices[state.seed % choices.length];
    state.recentDisruptions = [...(state.recentDisruptions ?? []), kind];
    state.disruption = { kind, start: state.day + 2, end: state.day + 6 };
    const info = DISRUPTIONS[kind];
    event(state, 'operations', info.name, `Days ${state.disruption.start}–${state.disruption.end}. ${info.detail}`);
  }
  const notice = state.disruption;
  return notice && state.day >= notice.start ? DISRUPTIONS[notice.kind] : null;
}

// A six-week cycle ramps into and out of food and construction seasons.
export function seasonalChange(day, market, cargo) {
  if (day <= 14) return 0;
  const offset = market === 'lakeside' ? 14 : market === 'fairhaven' ? 7 : 0;
  const phase = ((day - 15 + offset) % 42) / 42;
  const wave = Math.sin(phase * 2 * Math.PI) * Math.min(1, (day - 14) / 7);
  const swing = wave * (cargo === 'food' ? -4 : 5);
  return Math.round(market === 'northmarket' && swing > 0 ? swing * 0.5 : swing);
}

function marketTerms(node) {
  if (node.reputation <= 25 || (node.terms === 'reduced' && node.reputation < 38)) return 'reduced';
  if (node.reputation >= 82 || (node.terms === 'expanded' && node.reputation >= 70)) return 'expanded';
  return 'regular';
}

function readyOrders(state) {
  // Older saves can still have the original 48-pallet Northmarket food booking.
  // Honor the daily order volume that supported it until the booking settles.
  const legacyBooking = state.contracts.some(contract => contract.status === 'active'
    && contract.nodeId === 'northmarket' && contract.cargo === 'food' && contract.quantity === 48);
  const incoming = {};
  for (const market of marketsFor(state)) {
    incoming[market] = cargoCounts();
    const destination = state.nodes[market];
    const terms = marketTerms(destination);
    if (terms !== (destination.terms ?? 'regular')) {
      const detail = terms === 'expanded' ? 'High confidence adds 4 pallets to the standing food order.'
        : terms === 'reduced' ? 'Low confidence cuts each standing order by 4 pallets until confidence reaches 38.'
        : 'The customer returns to its regular standing order.';
      event(state, 'contract', nodeName(market) + ' changes its standing order', detail, market);
    }
    destination.terms = terms;
    for (const cargo of CARGO_IDS) {
      if (market === 'fairhaven' && cargo === 'materials') continue;
      let baseline = market === 'fairhaven' ? 11 : ORDERS[market][cargo];
      if (legacyBooking && market === 'northmarket' && cargo === 'food') baseline = 18;
      const weekday = (state.day + (market === 'northmarket' ? 0 : 2)) % 7;
      const localCycle = weekday === 6 ? 3 : weekday === 0 ? -2 : 0;
      const loyalCustomers = Math.floor((destination.reputation - 60) / 16);
      const temperature = state.weather === 'heatwave' && cargo === 'food' ? 2 : 0;
      const standing = terms === 'expanded' && cargo === 'food' ? 4 : terms === 'reduced' ? -4 : 0;
      const demand = Math.max(4, seasonalChange(state.day, market, cargo) + standing + baseline + localCycle + loyalCustomers + temperature);
      destination.demand[cargo] = demand;
      incoming[market][cargo] = demand;
    }
  }
  return incoming;
}

function pushSupply(state, projected, disruption) {
  for (const [id, plant] of Object.entries(PRODUCERS)) {
    const weatherLoss = (state.weather === 'heatwave' && id === 'cedar')
      || (state.weather === 'port-backlog' && id === 'bayport') ? 8 : 0;
    const node = state.nodes[id];
    const variation = projected ? 0 : Math.floor(random(state) * 5) - 2;
    const amount = Math.max(0, Math.min(plant.storage - node.stock[plant.cargo], plant.amount + variation - weatherLoss - (disruption?.supplier === id ? disruption.loss : 0)));
    state.report.produced[plant.cargo] += amount;
    node.stock[plant.cargo] += amount;
  }
}

export const DEFAULT_SERVICE_LANE = 'cedar-crossroads';
export const CEDAR_ORDER = ['cedar-crossroads', FAIRHAVEN_ROUTE.id, 'cedar-lakeside'];

export function firstCedarPickup(state) {
  return state.cedarFirst ?? (CEDAR_ORDER.includes(state.priority) ? state.priority : CEDAR_ORDER[0]);
}

function planService(state, lanes) {
  // Fleet assignments are slots. Identify a shop truck by its lane and slot number.
  const chosen = state.serviceLane ?? DEFAULT_SERVICE_LANE;
  const queue = [...lanes].sort((a, b) => Number(b.id === chosen) - Number(a.id === chosen)
    || b.km - a.km || a.id.localeCompare(b.id));
  const shop = [];
  for (const id of ['idle', ...queue.map(lane => lane.id)]) {
    const assigned = id === 'idle' ? idleTrucks(state) : state.lanes[id].trucks;
    for (let slot = assigned; slot > 0 && shop.length < state.report.inService; slot--) {
      shop.push({ laneId: id, slot });
    }
  }
  return shop;
}

function dispatch(state, order, disruption) {
  const lanes = activeLanes(state);
  const laneOrder = [...lanes].sort((a, b) => Number(b.id === state.priority) - Number(a.id === state.priority));
  if (state.nodes.fairhaven) {
    // Preserve non-Cedar departures' positions. Cedar's queue owns only farm loading.
    const first = firstCedarPickup(state);
    const pickups = [first, ...CEDAR_ORDER.filter(id => id !== first)];
    let pickup = 0;
    for (let i = 0; i < laneOrder.length; i++) {
      if (laneOrder[i].from === 'cedar') {
        laneOrder[i] = lanes.find(lane => lane.id === pickups[pickup]);
        pickup++;
      }
    }
  }
  state.report.shop = planService(state, lanes);
  const inbound = cargoCounts();
  let distance = 0;
  let loadingRoom = disruption?.limit ?? Infinity;

  for (const lane of laneOrder) {
    const { id, from, to, cargo, km } = lane;
    const assigned = state.lanes[id].trucks;
    const inShop = state.report.shop.filter(truck => truck.laneId === id).length;
    const operable = assigned - inShop;
    const basePayload = CARGOS[cargo].capacity - (state.weather === 'rain' ? 2 : 0);
    const dockPallets = state.loadingDock && from === 'crossroads' ? LOADING_DOCK_PALLETS : 0;
    const payload = basePayload + dockPallets;
    const truckCapacity = payload * operable;
    const stock = state.nodes[from].stock[cargo];
    const remaining = order[to]?.[cargo] ?? Math.max(0, DEPOT_LIMIT[cargo] - state.nodes[to].stock[cargo] - inbound[cargo]);
    const closed = disruption?.lane === id;
    const room = from === 'crossroads' ? loadingRoom : Infinity;
    const capacity = closed ? 0 : Math.min(truckCapacity, room);
    const quantity = Math.min(capacity, stock, remaining);
    const crewLimited = !closed && quantity < Math.min(truckCapacity, stock, remaining) && quantity === room;
    if (from === 'crossroads') loadingRoom -= quantity;
    const dispatched = Math.ceil(quantity / payload);
    const price = FUEL_RATE * (state.weather === 'fuel-spike' ? 1.35 : 1);
    const fuel = Math.round(dispatched * km * 2 * price);
    const blocked = closed ? 'closed' : crewLimited ? 'crew' : quantity ? null : !assigned ? 'unassigned' : !operable ? 'maintenance' : !stock ? 'stock' : 'demand';
    state.report.lanes[id] = { assigned, dispatched, capacity, quantity, fuel, blocked, inShop, stock, remaining };
    state.report.dockExtraPallets += Math.max(0, quantity - basePayload * dispatched);
    if (!quantity) continue;

    state.nodes[from].stock[cargo] -= quantity;
    distance += dispatched * km * 2;
    state.report.fuel += fuel;
    state.report.shipments.push({ laneId: id, from, to, cargo, quantity, trucks: dispatched });

    if (to === 'crossroads') {
      inbound[cargo] += quantity;
    } else {
      order[to][cargo] -= quantity;
      state.report.marketDeliveries[to][cargo] += quantity;
      state.report.delivered[cargo] += quantity;
      const premium = 0.85 + state.nodes[to].reputation / 400;
      state.report.revenue += Math.round(quantity * CARGOS[cargo].rate * premium);
    }
  }

  for (const cargo of CARGO_IDS) state.nodes.crossroads.stock[cargo] += inbound[cargo];
  state.odometer += distance;
  state.serviceDue = Math.min(state.trucks, Math.floor(state.odometer / SHOP_INTERVAL));
  state.odometer %= SHOP_INTERVAL;
}

export function regularPallets(report, market) {
  const demand = report.demand[market];
  const delivered = report.marketDeliveries[market];
  return Math.min(demand.food, delivered.food) + Math.min(demand.materials, delivered.materials);
}

function serviceConfidence(fill) {
  if (fill === 1) return 3;
  if (fill >= 0.90) return 1;
  return fill < 0.85 ? -2 : 0;
}

function settleMarkets(state) {
  let requestedTotal = 0;
  let filledTotal = 0;
  for (const market of marketsFor(state)) {
    const requested = state.nodes[market].demand;
    const delivered = state.report.marketDeliveries[market];
    const total = requested.food + requested.materials;
    const filled = regularPallets(state.report, market);
    for (const cargo of CARGO_IDS) {
      const missing = requested[cargo] - delivered[cargo];
      if (missing > 0) state.report.shortage.push({ nodeId: market, cargo, quantity: missing });
    }
    const reputation = state.nodes[market].reputation;
    const percent = filled / total;
    state.nodes[market].reputation = clamp(reputation + serviceConfidence(percent), 10, 100);
    requestedTotal += total;
    filledTotal += filled;
  }
  state.report.fillRate = Math.round(filledTotal / requestedTotal * 100);
}

export function contractPallets(report, contract) {
  const shipped = report.marketDeliveries[contract.nodeId][contract.cargo];
  if (contract.kind !== 'surplus') return shipped;
  return Math.max(0, shipped - report.demand[contract.nodeId][contract.cargo]);
}

export function projectedProgress(report, contract) {
  const quantity = contractPallets(report, contract);
  const progress = contract.kind === 'rush' ? Math.max(contract.delivered, quantity) : contract.delivered + quantity;
  return Math.min(contract.quantity, progress);
}

function settleContracts(state) {
  for (const contract of state.contracts) {
    if (contract.status !== 'active') continue;
    contract.delivered = projectedProgress(state.report, contract);
    const client = nodeName(contract.nodeId);
    if (contract.delivered === contract.quantity) {
      contract.status = 'completed';
      contract.resolvedDay = state.day;
      state.report.contracts += contract.reward;
      const customer = state.nodes[contract.nodeId];
      const standing = customer.reputation;
      customer.reputation = Math.min(100, standing + (contract.reputationReward ?? 0));
      const endorsement = customer.reputation > standing ? ` Customer confidence rose by ${customer.reputation - standing}.` : '';
      event(state, 'contract', `${client} contract completed`, `${contract.quantity} pallets arrived on time. The client paid a $${contract.reward} bonus.${endorsement}`, contract.nodeId);
    } else if (state.day >= contract.dueDay) {
      contract.status = 'failed';
      contract.resolvedDay = state.day;
      state.report.contracts -= contract.penalty;
      state.nodes[contract.nodeId].reputation = Math.max(10, state.nodes[contract.nodeId].reputation - 8);
      const deliveryNote = contract.kind === 'rush' ? `The best day brought ${contract.delivered} of ${contract.quantity} pallets.`
        : `${contract.delivered} of ${contract.quantity} pallets arrived by the deadline.`;
      event(state, 'contract', `${client} contract missed`, `${deliveryNote} The client charged $${contract.penalty} and reduced its confidence in your network.`, contract.nodeId);
    }
  }
  const closed = state.contracts.filter((contract) => contract.status !== 'active').slice(0, 10);
  state.contracts = [...state.contracts.filter((contract) => contract.status === 'active'), ...closed];
}

function refreshOffers(state) {
  state.offers = state.offers.filter((offer) => offer.expiresDay >= state.day);
  if (state.offers.length || state.day % 3 !== 1) return;
  const proposals = state.day % 2 === 1 ? [['northmarket', 'food'], ['lakeside', 'materials']] : [['northmarket', 'materials'], ['lakeside', 'food']];
  for (const [nodeId, cargo] of proposals) {
    if (state.contracts.some((offer) => offer.status === 'active' && offer.nodeId === nodeId && offer.cargo === cargo)) continue;
    const surplus = nodeId === 'lakeside' && cargo === 'food';
    const rush = nodeId === 'northmarket' && cargo === 'materials';
    const quantity = ORDERS[nodeId][cargo] * 3 - (nodeId === 'northmarket' ? 6 : 4);
    let terms = { kind: 'standard', quantity, reward: 270 + quantity * 7, penalty: 120 + quantity * 4 };
    if (surplus) terms = { kind: 'surplus', quantity: 16, reward: 382, penalty: 360 };
    if (rush) terms = { kind: 'rush', quantity: 22, reward: 265, penalty: 180, reputationReward: 6 };
    state.offers.push({
      id: `day-${state.day}-${nodeId}-${cargo}`, nodeId, cargo, ...terms,
      dueDay: state.day + 3, expiresDay: state.day + 1, delivered: 0, status: 'open',
    });
  }
}

function closeDay(state, depotFoodLossFactor) {
  const foodLossRate = state.weather === 'heatwave' ? 0.21 : 0.08;
  for (const [id, node] of Object.entries(state.nodes)) {
    const atDepot = id === 'crossroads';
    const waste = Math.floor(node.stock.food * foodLossRate * (atDepot ? depotFoodLossFactor : 1));
    if (atDepot) state.report.depotFoodSpoiled = waste;
    node.stock.food -= waste;
    state.report.spoiled.food += waste;
  }
  const biggest = state.report.shortage.sort((a, b) => b.quantity - a.quantity)[0];
  if (biggest) {
    const { nodeId, cargo, quantity } = biggest;
    const actual = state.report.marketDeliveries[nodeId][cargo];
    const label = CARGOS[cargo].name.toLowerCase();
    event(state, 'shortage', `${nodeName(nodeId)} runs short on ${label}`,
      `${actual} of ${state.nodes[nodeId].demand[cargo]} pallets arrived. ${quantity} went undelivered.`, nodeId);
  }
  const topShipment = [...state.report.shipments].sort((a, b) => b.quantity - a.quantity)[0];
  if (topShipment) {
    const { from, to, cargo, quantity, trucks, laneId } = topShipment;
    event(state, 'shipment', `${nodeName(to)} receives ${quantity} pallets`,
      `${trucks} ${trucks === 1 ? 'truck brought' : 'trucks brought'} ${CARGOS[cargo].name.toLowerCase()} from ${nodeName(from)}.`, to, laneId);
  }
  if (state.weather !== 'clear') {
    const condition = CONDITIONS[state.weather];
    event(state, 'weather', condition.name, condition.detail);
  }
  if (state.report.inService > 0) {
    const trucks = state.report.inService;
    event(state, 'service', `${trucks} ${trucks === 1 ? 'truck spends' : 'trucks spend'} the day in service`,
      `Maintenance cost $${trucks * SHOP_VISIT}. Those trucks return to the dispatch pool tomorrow.`, 'crossroads');
  }
  state.report.profit = state.report.revenue - state.report.fuel - state.report.service + state.report.contracts;
  state.cash += state.report.profit;
  state.history = [...state.report.events, ...state.history].slice(0, 64);
}

export function advanceDay(previous, { depotFoodLossFactor = 1, projectedWeather, announce = true } = {}) {
  if (!Number.isFinite(depotFoodLossFactor) || depotFoodLossFactor < 0 || depotFoodLossFactor > 1) {
    throw new RangeError('Depot food loss factor must be a number between 0 and 1.');
  }
  const state = structuredClone(previous);
  state.day++;
  state.weather = projectedWeather ?? weatherForDraw(random(state));
  const inService = Math.min(state.serviceDue, state.trucks);
  state.report = {
    day: state.day, weather: state.weather, inService, shipments: [], shortage: [], events: [],
    revenue: 0, fuel: 0, service: DEPOT_PAYROLL + inService * SHOP_VISIT, contracts: 0, profit: 0,
    dockExtraPallets: 0,
    produced: cargoCounts(), spoiled: cargoCounts(), delivered: cargoCounts(),
    marketDeliveries: Object.fromEntries(marketsFor(state).map((id) => [id, cargoCounts()])), demand: {},
    lanes: {},
  };
  const disruption = updateDisruption(state, announce);
  if (disruption) state.report.disruption = state.disruption;
  const order = readyOrders(state);
  state.report.demand = structuredClone(order);
  for (const contract of state.contracts) {
    if (contract.status !== 'active') continue;
    const market = order[contract.nodeId];
    if (contract.kind === 'surplus') market[contract.cargo] += contract.quantity - contract.delivered;
    if (contract.kind === 'rush') market[contract.cargo] = Math.max(market[contract.cargo], contract.quantity);
  }
  pushSupply(state, Boolean(projectedWeather), disruption);
  dispatch(state, order, disruption);
  settleMarkets(state);
  settleContracts(state);
  refreshOffers(state);
  state.marketHistory ??= {};
  for (const market of marketsFor(state)) {
    const demand = state.report.demand[market];
    const missed = demand.food + demand.materials - regularPallets(state.report, market);
    const fill = regularPallets(state.report, market) / (demand.food + demand.materials);
    const serviceChange = clamp(previous.nodes[market].reputation + serviceConfidence(fill), 10, 100) - previous.nodes[market].reputation;
    const entry = { day: state.day, missed, demand, terms: state.nodes[market].terms, serviceChange, before: previous.nodes[market].reputation, after: state.nodes[market].reputation };
    state.marketHistory[market] = [...(state.marketHistory[market] ?? []).slice(-6), entry];
  }
  if (state.day === FAIRHAVEN_DAY && !state.nodes.fairhaven) {
    event(state, 'contract', 'Fairhaven Foods seeks a carrier', 'A grocer east of Cedar Farms wants daily direct deliveries. Review its route in Contracts.');
  }
  state.dispatchHistory = [...(state.dispatchHistory ?? []).slice(-6), {
    day: state.day, shop: state.report.shop, lanes: state.report.lanes, disruption: state.report.disruption,
  }];
  closeDay(state, depotFoodLossFactor);
  return state;
}

export function assignTrucks(state, laneId, delta) {
  const lane = state.lanes[laneId];
  if (!Object.hasOwn(state.lanes, laneId) || ![-1, 1].includes(delta)) return state;
  if (delta > 0 ? idleTrucks(state) <= 0 : lane.trucks <= 0) return state;
  return { ...state, lanes: { ...state.lanes, [laneId]: { ...lane, trucks: lane.trucks + delta } } };
}

export function signFairhaven(state, donor) {
  if (state.day < FAIRHAVEN_DAY || state.cash < FAIRHAVEN_COST || state.nodes.fairhaven) return state;
  if (donor === 'idle' ? idleTrucks(state) < 1 : !Object.hasOwn(state.lanes, donor) || !state.lanes[donor].trucks) return state;
  const lanes = { ...state.lanes, [FAIRHAVEN_ROUTE.id]: { trucks: 1 } };
  if (donor !== 'idle') lanes[donor] = { ...lanes[donor], trucks: lanes[donor].trucks - 1 };
  const nodes = { ...state.nodes, fairhaven: { stock: cargoCounts(), demand: cargoCounts(), reputation: 60 } };
  const entry = { day: state.day, type: 'shipment', title: 'Fairhaven Foods signs with Cedar',
    detail: 'The new farm-direct route starts service tomorrow.', nodeId: FAIRHAVEN.id, laneId: FAIRHAVEN_ROUTE.id };
  return { ...state, lanes, nodes, cash: state.cash - FAIRHAVEN_COST, history: [entry, ...state.history].slice(0, 64) };
}

export function buyTruck(state) {
  const price = truckPrice(state);
  if (state.cash < price) return state;
  return { ...state, cash: state.cash - price, trucks: state.trucks + 1 };
}

export function buyLoadingDock(state) {
  if (state.loadingDock || state.cash < LOADING_DOCK_COST) return state;
  return { ...state, cash: state.cash - LOADING_DOCK_COST, loadingDock: true };
}

export function setPriority(state, laneId) {
  if (laneId !== null && !Object.hasOwn(state.lanes, laneId)) return state;
  return { ...state, priority: laneId === state.priority ? null : laneId };
}

export function acceptContract(state, offerId) {
  const offer = state.offers.find(({ id }) => id === offerId);
  if (!offer || offer.expiresDay < state.day || offer.dueDay <= state.day) return state;
  return {
    ...state,
    offers: state.offers.filter(({ id }) => id !== offerId),
    contracts: [{ ...offer, status: 'active' }, ...state.contracts],
  };
}

// Stratify each projected day across the live weather probabilities, then shuffle
// which path gets each draw. Neither the shuffle nor its jitter uses the live seed.
const WEATHER_PATHS = 16;
function weatherSamples(day) {
  const rng = { seed: Math.imul(day, 2654435761) >>> 0 };
  const samples = Array.from({ length: WEATHER_PATHS }, (_, i) =>
    weatherForDraw((i + random(rng)) / WEATHER_PATHS));
  for (let i = samples.length - 1; i > 0; i--) {
    const j = Math.floor(random(rng) * (i + 1));
    [samples[i], samples[j]] = [samples[j], samples[i]];
  }
  return samples;
}

function summarizeForecast(states) {
  const first = states[0];
  const mean = fn => states.reduce((sum, state) => sum + fn(state), 0) / states.length;
  const markets = Object.fromEntries(marketsFor(first).map(id => [id, {
    delivered: mean(s => regularPallets(s.report, id)),
    ordered: mean(s => s.report.demand[id].food + s.report.demand[id].materials),
    confidence: mean(s => s.nodes[id].reputation),
  }]));
  const pickups = Object.fromEntries(CEDAR_ORDER.map(id => [id, mean(s => s.report.lanes[id]?.quantity ?? 0)]));
  const shop = {};
  for (const { report } of states) {
    for (const truck of report.shop) {
      const key = truck.laneId + '/' + truck.slot;
      shop[key] ??= { ...truck, chance: 0 };
      shop[key].chance += 1 / states.length;
    }
  }
  return { day: first.day, markets, pickups, shop: Object.values(shop),
    disruption: first.report.disruption, cash: mean(s => s.cash), spoiled: mean(s => s.report.spoiled.food),
    laneLoss: mean(s => Number(s.report.shop.some(truck => truck.laneId !== 'idle'))),
  };
}

export function forecastWeek(state) {
  const tomorrow = advanceDay(state, { announce: false });
  const days = [summarizeForecast([tomorrow])];
  let paths = Array(WEATHER_PATHS).fill(tomorrow);
  for (let offset = 2; offset <= 7; offset++) {
    const samples = weatherSamples(state.day + offset);
    paths = paths.map((previous, i) => advanceDay(previous, { projectedWeather: samples[i], announce: false }));
    days.push(summarizeForecast(paths));
  }
  return days;
}

export function forecastDay(state, options) {
  return advanceDay(state, options).report;
}

export function catchUp(previous, now) {
  const gap = Math.max(0, now - previous.savedAt);
  const awayEnabled = previous.awayEnabled ?? previous.speed !== 0;
  const liveRate = LIVE_RATES.includes(previous.liveRate) ? previous.liveRate
    : LIVE_RATES.includes(previous.speed) ? previous.speed : LIVE_RATES[0];
  const elapsed = (previous.awayElapsed ?? 0) + (awayEnabled ? Math.min(gap, OFFLINE_LIMIT) : 0);
  const blocks = awayEnabled ? Math.floor(elapsed / AWAY_BLOCK_MS) : 0;
  const state = { ...previous, savedAt: now, liveRate, awayEnabled, awayElapsed: elapsed % AWAY_BLOCK_MS };
  const moved = cargoCounts();
  if (blocks) {
    state.nodes = structuredClone(previous.nodes);
    const depot = state.nodes.crossroads.stock;
    for (let block = 0; block < blocks; block++) {
      for (const { id, from, cargo } of AWAY_LANES) {
        const stock = state.nodes[from].stock;
        const capacity = state.lanes[id].trucks * AWAY_PALLETS_PER_TRUCK;
        const pallets = Math.max(0, Math.min(stock[cargo], capacity, DEPOT_LIMIT[cargo] - depot[cargo]));
        stock[cargo] -= pallets;
        depot[cargo] += pallets;
        moved[cargo] += pallets;
      }
    }
  }
  return { state, away: { blocks, capped: awayEnabled && gap > OFFLINE_LIMIT, moved } };
}
