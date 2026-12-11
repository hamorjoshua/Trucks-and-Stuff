import { recordWear, wearKm, WEAR_WARNING, REPAIR_COST } from './upkeep.js';
import { SITES, reviewGrowth, reviewExpansions, siteOpen } from './growth.js';
import { RIVAL_DAY, splitOrders, dispatchRival, reviewShares } from './rival.js';
import { MAP, HOME, REGIONS, regionOf, DEPOT_IDS, isDepot, depotLimit } from './maps/index.js';
export { MAP, HOME, REGIONS, regionOf, DEPOT_IDS, isDepot, depotLimit };
export const DAY_MS = 18_000;
export const LIVE_RATES = [1, 4, 10];
export const AWAY_BLOCK_MS = 5 * 60 * 1000;
export const OFFLINE_LIMIT = 8 * 60 * 60 * 1000;
export const LOADING_DOCK_COST = 2450;
export const LOADING_DOCK_PALLETS = 2;

// Every cargo the game knows. A region may add its own in its map file (`cargos`, see
// src/maps/README.md); nothing else needs to list them. Fields:
//   name, short, noun        labels: "Fresh food", "Food", "current stock of food pallets"
//   icon, color, rate        UI icon, colour, and dollars per pallet delivered
//   capacity                 pallets on a standard truck (also the fallback for truck types)
//   trucks                   pallets per truck type, for types not listed in TRUCK_TYPES
//   stocked                  held at suppliers, depots and markets (false: made on loading)
//   madeFrom, per            a made cargo loads `per` units of another cargo at the supplier
//   chilled                  uncooled trucks reserve ice on long hauls and in heatwaves
//   perishable               { rate, heat }: share lost each night in storage, and in a heatwave
//   away                     pallets per truck of each type moved to a depot while away
//   unit                     { short, one, many } when counted in something other than pallets
const BASE_CARGOS = {
  food: { name: 'Fresh food', short: 'Food', noun: 'food', icon: 'wheat', color: '#d09830', capacity: 12, rate: 26,
    stocked: true, chilled: true, perishable: { rate: 0.08, heat: 0.21 }, away: { flatbed: 1 } },
  beams: { name: 'Steel beams', short: 'Beams', noun: 'steel beams', icon: 'beam', color: '#986648', capacity: 1, rate: 440,
    stocked: false, madeFrom: 'materials', per: 8, unit: { short: 'bm', one: 'beam', many: 'beams' } },
  materials: { name: 'Materials', short: 'Materials', noun: 'material', icon: 'boxes', color: '#567087', capacity: 14, rate: 31,
    stocked: true, away: { flatbed: 3 } },
};
export const CARGOS = { ...BASE_CARGOS, ...MAP.cargos };
// Cargos held in stock, in display order; then cargos made on loading.
export const CARGO_IDS = Object.keys(CARGOS).filter(id => CARGOS[id].stocked);
export const CARGO_ORDER = [...CARGO_IDS, ...Object.keys(CARGOS).filter(id => !CARGOS[id].stocked)];
// Every cargo a road in this game carries (regions not yet open included).
export const cargosInPlay = state => CARGO_ORDER.filter(id => allLanes.some(l => l.cargo === id && (!state || state.lanes[l.id])));
// "12 food and 4 materials" (with commas when there are more than two cargos).
export const listCargos = (counts) => {
  const parts = CARGO_IDS.filter(id => Object.hasOwn(counts ?? {}, id)).map(id => (counts?.[id] ?? 0) + ' ' + CARGOS[id].short.toLowerCase());
  return parts.length < 2 ? parts.join('') : parts.slice(0, -1).join(', ') + ' and ' + parts.at(-1);
};
// The cargo as a plain word in a sentence or tag: food, materials, beams, fuel, medicine.
export const cargoWord = (cargo) => CARGOS[cargo]?.short.toLowerCase() ?? cargo;
export const sumCargos = (counts) => CARGO_IDS.reduce((n, id) => n + (counts?.[id] ?? 0), 0);

export const CONDITIONS = {
  ...Object.assign({}, ...REGIONS.map(region => region.conditions)),
  clear: { name: 'Clear roads', detail: 'Normal travel and production across the network.', icon: 'sun' },
  rain: { name: 'Heavy rain', detail: 'Trucks carry 2 fewer pallets per run so they can finish their routes safely.', icon: 'cloud-rain' },
  'fuel-spike': { name: 'Fuel price spike', detail: 'Fuel costs 35% more per kilometre.', icon: 'fuel' },
  'port-backlog': { name: 'Port backlog', detail: 'Bayport receives 8 fewer materials pallets while dock crews clear the backlog.', icon: 'anchor' },
  heatwave: { name: 'Heatwave', detail: 'Cedar Farms packs 8 fewer pallets and fresh food spoils faster in storage. Uncooled food trucks need ice even on short lanes.', icon: 'thermometer' },
};

// The home region's places and roads, open from day one (see src/maps). Other regions' places
// and roads join a game when the region opens.
export const NODES = HOME.nodes;
export const LANES = HOME.lanes;
const AWAY_REGIONS = REGIONS.slice(1);

export const FAIRHAVEN = { id: 'fairhaven', name: 'Fairhaven Foods', kind: 'market', x: 44, y: 15, icon: 'store' };
export const FAIRHAVEN_ROUTE = { id: 'cedar-fairhaven', from: 'cedar', to: 'fairhaven', cargo: 'food', km: 47 };
export const FAIRHAVEN_COST = 4200;
export const FAIRHAVEN_DAY = 8;
// Fairhaven belongs to the valley's story. Every region's expansions (src/maps) are places and
// roads the game knows from the start, though they join a save only when opened.
const SITE_LIST = Object.values(SITES);
export const allNodes = [...NODES, ...(MAP.story ? [FAIRHAVEN] : []), ...SITE_LIST.flatMap(s => s.node ? [s.node] : []), ...AWAY_REGIONS.flatMap(r => r.nodes)];
export const allLanes = [...LANES, ...(MAP.story ? [FAIRHAVEN_ROUTE] : []), ...SITE_LIST.flatMap(s => s.lanes), ...AWAY_REGIONS.flatMap(r => r.lanes)];
// A road runs once both its ends are in the game. An expansion's road also waits until the
// expansion opens, since it may join two places that are already there.
const SITE_LANES = new Set(SITE_LIST.flatMap(s => s.lanes.map(l => l.id)));
export const activeLanes = state => allLanes.filter(l => state.nodes[l.from] && state.nodes[l.to] && (!SITE_LANES.has(l.id) || state.lanes[l.id]));

const PRODUCERS = MAP.producers;

// The most a stop's warehouse holds of a cargo: a depot's receiving limit, or a supplier's storage.
export function warehouseCapacity(id, cargo) {
  if (isDepot(id)) return depotLimit(id, cargo);
  return PRODUCERS[id]?.cargo === cargo ? PRODUCERS[id].storage : null;
}
const ORDERS = MAP.orders;
const STARTING_ASSIGNMENTS = MAP.startingAssignments;
const BASE_FLEET = 9;
export const FUEL_RATE = 0.43;
export const FUEL_SPIKE = 1.35;
const SHOP_INTERVAL = 2600;
const DEPOT_PAYROLL = 64;
const SHOP_VISIT = 145;
const MARKETS = MAP.markets ?? allNodes.filter(n => n.kind === 'market').map(n => n.id);
const marketsFor = (state) => MARKETS.filter(id => state.nodes[id]);
const AWAY_LANES = allLanes.filter(({ to }) => isDepot(to));
const AWAY_PALLETS_PER_TRUCK = 2;

export const cargoCounts = () => Object.fromEntries(CARGO_IDS.map(id => [id, 0]));
const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const nodeName = (id) => allNodes.find((node) => node.id === id).name;

export const TRUCK_TYPES = {
  standard: { premium: 0, label: 'Standard', icon: 'truck', food: 12, materials: 14, beams: 0 },
  refrigerated: { premium: 800, label: 'Refrigerated', icon: 'snowflake', food: 10, materials: 10, beams: 0 },
  flatbed: { premium: 650, label: 'Flatbed', icon: 'flatbed', food: 8, materials: 18, beams: 1 },
  // The North's fuel body, listed last; it carries only heating fuel (see north.js).
  tanker: { premium: 950, label: 'Tanker', icon: 'fuel', food: 0, materials: 0, medicine: 0, beams: 0 },
};
// Pallets a truck type carries of a cargo: its own figure, else the cargo's per-type figure,
// else the cargo's standard capacity. A made cargo (beams) carries only where a type says so.
export const truckCapacity = (type, cargo) =>
  TRUCK_TYPES[type]?.[cargo] ?? CARGOS[cargo]?.trucks?.[type] ?? (CARGOS[cargo]?.stocked ? CARGOS[cargo].capacity : 0);
export const STEEL_PER_BEAM = CARGOS.beams.per;

function constructionOrder(state, market) {
  const inbound = allLanes.filter(lane => lane.to === market && lane.cargo === 'materials');
  const recentMaterials = (state.dispatchHistory ?? []).slice(-3).reduce((sum, record) =>
    sum + inbound.reduce((n, lane) => n + (record.lanes?.[lane.id]?.quantity ?? 0), 0), 0);
  const confidence = state.nodes[market].reputation;
  const secondThreshold = seasonalChange(state.day, market, 'materials') >= 2 ? 27 : 33;
  const active = state.day >= 15 && !(state.day <= state.nodes[market].pausedThrough);
  let ordered = 0;
  if (active && confidence >= 40 && recentMaterials >= 18) {
    ordered = confidence >= 70 && recentMaterials >= secondThreshold ? 2 : 1;
  }
  return { ordered, delivered: 0, confidence, recentMaterials, secondThreshold };
}

export const LONG_HAUL_KM = 100;

export function iceSpaces(type, lane, weather) {
  if (CONDITIONS[weather]?.noIce || !CARGOS[lane.cargo]?.chilled || type === 'refrigerated') return 0;
  if (lane.km >= LONG_HAUL_KM) return 5;
  return weather === 'heatwave' ? 4 : 0;
}

export function truckPayload(type, lane, weather, loadingDock, chains = false) {
  const base = truckCapacity(type, lane.cargo);
  if (!base || !CARGOS[lane.cargo].stocked) return base;
  const dock = loadingDock && isDepot(lane.from) ? LOADING_DOCK_PALLETS : 0;
  const cooling = iceSpaces(type, lane, weather);
  const weatherLoss = weather === 'rain' ? 2 : CONDITIONS[weather]?.payloadLoss ?? 0;
  const loss = chains && weather === 'snow' ? 0 : weatherLoss;
  return Math.max(0, base + dock - cooling - loss);
}

export function migrateFleet(previous) {
  // Backfill new suppliers and roads in saves that previewed the early region maps.
  for (const region of AWAY_REGIONS) {
    if (region.nodes.some(n => previous.nodes[n.id]) && region.nodes.some(n => !previous.nodes[n.id]))
      previous = openRegion(previous, region.id);
  }
  if (Object.values(previous.nodes).some(n => CARGO_IDS.some(id => n.stock[id] === undefined))) {
    previous = { ...previous, nodes: Object.fromEntries(Object.entries(previous.nodes).map(([id, n]) =>
      [id, { ...n, stock: { ...cargoCounts(), ...n.stock }, demand: { ...cargoCounts(), ...n.demand } }])) };
  }
  if (previous.fleet) return previous;
  const state = structuredClone(previous);
  state.fleet = Array.from({ length: state.trucks }, (_, i) => ({ id: i + 1, type: 'standard', km: 0 }));
  let assigned = 0;
  for (const lane of activeLanes(state)) {
    const roster = state.lanes[lane.id] ??= { trucks: 0 };
    roster.ids = state.fleet.slice(assigned, assigned + roster.trucks).map(t => t.id);
    assigned += roster.trucks;
  }
  return state;
}

export function roster(state, laneId) {
  if (laneId !== 'idle') return state.lanes[laneId].ids.map(id => state.fleet.find(t => t.id === id));
  const assigned = new Set(Object.values(state.lanes).flatMap(l => l.ids));
  return state.fleet.filter(t => !assigned.has(t.id));
}

export function truckLane(state, id) {
  return Object.keys(state.lanes).find(lane => state.lanes[lane].ids.includes(id)) ?? 'idle';
}

export function moveTruck(state, id, to) {
  if (!state.fleet.some(t => t.id === id) || (to !== 'idle' && !state.lanes[to])) return state;
  const from = truckLane(state, id);
  if (from === to) return state;
  const lanes = { ...state.lanes };
  for (const lane of [from, to].filter(k => k !== 'idle')) {
    const ids = lane === from ? lanes[lane].ids.filter(n => n !== id) : [...lanes[lane].ids, id];
    lanes[lane] = { ...lanes[lane], ids, trucks: ids.length };
  }
  return { ...state, lanes };
}

export const CHAIN_COST = 340;
export function fitChains(state, id) {
  const truck = state.fleet.find(t => t.id === id);
  if (!state.nodes.summit || !truck || truck.chains || state.cash < CHAIN_COST) return state;
  return { ...state, cash: state.cash - CHAIN_COST, fleet: state.fleet.map(t => t === truck ? { ...t, chains: true } : t) };
}

export function truckPrice(state, type = 'standard') {
  return 2450 + TRUCK_TYPES[type].premium + Math.max(0, state.trucks - BASE_FLEET) * 225;
}

export function idleTrucks(state) {
  return state.trucks - Object.values(state.lanes).reduce((total, lane) => total + lane.trucks, 0);
}

export function newGame(now = Date.now()) {
  const opening = {
    version: 1, mapId: MAP.id, day: 0, savedAt: now, speed: 0, liveRate: 1, elapsed: 0, awayEnabled: true, awayElapsed: 0, seed: 88913,
    cash: 2360, trucks: BASE_FLEET, odometer: 0, serviceDue: 0,
    priority: null, weather: 'clear',
    nodes: Object.fromEntries(NODES.map((node) => {
      const stock = { ...cargoCounts(), ...MAP.depots[node.id]?.opening };
      return [node.id, { stock, demand: { ...cargoCounts(), ...ORDERS[node.id] }, reputation: 60 }];
    })),
    lanes: Object.fromEntries(LANES.map((lane, index) => [lane.id, { trucks: STARTING_ASSIGNMENTS[index] ?? 0 }])),
    offers: [], contracts: [], history: [], report: null,
  };
  const state = migrateFleet(opening);
  // The opening roster is used equipment. Routine service meters start fresh.
  state.fleet.forEach((truck, index) => { truck.wear = MAP.openingWear?.[index] ?? 0; });
  state.fleet.at(-1).type = 'flatbed';
  return advanceDay(state);
}

function random(state) {
  state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
  return state.seed / 4294967296;
}

export function weatherOf(state, nodeId) {
  const region = regionOf(nodeId);
  return region === HOME ? state.weather : state.regionWeather?.[region.id] ?? 'clear';
}

function regionalSeed(day, index) {
  return Math.imul(day, 2654435761) ^ Math.imul(index + 1, 1597334677);
}

function weatherForDraw(draw, region = HOME) {
  return region.weather.find(([below]) => draw < below)?.[1] ?? region.weather.at(-1)[1];
}

function event(state, type, title, detail, nodeId, laneId) {
  state.report.events.push({ day: state.day, type, title, detail, nodeId, laneId });
}

// Network incidents are written for the valley; other maps bring their own later.
export const DISRUPTIONS = !MAP.story ? {} : {
  bridge: { name: 'Lakeside food bridge repairs', detail: 'The Crossroads food lane to Lakeside closes. The Cedar bypass stays open.', lane: 'crossroads-lakeside-food' },
  harvest: { name: 'Cedar harvest crew shortage', detail: 'Cedar packs 14 fewer food pallets per day. Review its pickup order or price a daily wholesale food lot at Crossroads in Letters.', supplier: 'cedar', loss: 14 },
  port: { name: 'Bayport dock strike', detail: 'Bayport receives 10 fewer materials pallets per day. Steelworks can still ship.', supplier: 'bayport', loss: 10 },
  depot: { name: 'Crossroads loading crew shortage', detail: 'Crossroads can load 28 outbound pallets per day. First dispatch gets first access. Farm-direct trucks load separately.', limit: 28 },
};

// Receiving diversions move real orders. Either depot customer can host the
// temporary intake, regardless of where the fleet happens to be assigned.
if (MAP.story) for (const market of ['northmarket', 'lakeside']) {
  const other = market === 'northmarket' ? 'lakeside' : 'northmarket';
  for (const cargo of Object.keys(ORDERS[market])) {
    const lane = `crossroads-${market}-${cargo}`;
    const bypassOpen = market === 'lakeside' && cargo === 'food';
    DISRUPTIONS['repairs-' + lane] = {
      lane, from: market, to: other, cargo, shift: bypassOpen ? 0 : 9,
      name: `${nodeName(market)} ${cargo} road repairs`,
      detail: bypassOpen ? 'Depot food trucks cannot reach Lakeside. Its orders remain open via the Cedar bypass.'
        : `The Crossroads ${cargo} lane closes. Up to 9 daily ${cargo} orders move to ${nodeName(other)}.`,
    };
    DISRUPTIONS['intake-' + lane] = {
      from: market, to: other, cargo, shift: 18, extra: 10,
      name: `${nodeName(other)} temporary ${cargo} intake`,
      detail: `Up to 18 daily ${cargo} orders move from ${nodeName(market)} to ${nodeName(other)}. The host also requests 10 emergency pallets daily while open. Both roads stay open.`,
    };
  }
}
if (MAP.story) for (const [supplier, relief] of [['bayport', 'steelworks'], ['steelworks', 'bayport']]) {
  DISRUPTIONS['strike-' + supplier] = {
    supplier, relief, loss: 13, name: nodeName(supplier) + ' labor stoppage',
    detail: `${nodeName(supplier)} loses up to 13 daily pallets. ${nodeName(relief)} offers 13 extra materials pallets for pickup. Check depot space before moving trucks.`,
  };
}
if (MAP.story) DISRUPTIONS['beam-limit'] = { name: 'Northmarket bridge weight limit', lane: 'steelworks-northmarket',
  detail: 'Loaded steel beams cannot reach Northmarket. Flatbeds may still carry ordinary materials or deliver beams to Lakeside.' };
const incidentPool = Object.keys(DISRUPTIONS).filter(kind => !['bridge', 'port'].includes(kind));

if (REGIONS.some(r => r.id === 'front')) DISRUPTIONS['front-shift'] = {
  name: 'The Front · West Dump relocation', closedDepot: 'dump-west',
  detail: 'West Dump is packing for relocation. All arrivals and departures stop for two days.',
};

export function networkNotices(record) {
  return record.disruptions ?? (record.disruption ? [record.disruption] : []);
}

function updateDisruptions(state, announce) {
  const notices = networkNotices(state).filter(n => n.end >= state.day);
  delete state.disruption;
  const earliest = state.nextNotice ?? 10;
  if (announce && state.day >= earliest && notices.filter(n => n.kind !== 'front-shift').length < 2) {
    // Use a separate stream so changing fleet decisions cannot change the incident draw.
    const rng = { seed: state.incidentSeed ?? state.seed };
    const pick = n => Math.floor(random(rng) * n);
    const available = incidentPool.filter(kind => kind !== 'beam-limit' || state.day + 2 >= 15).filter(kind => !notices.some(n => n.kind === kind ||
      (DISRUPTIONS[n.kind].relief && DISRUPTIONS[kind].relief) ||
      (DISRUPTIONS[n.kind].shift && DISRUPTIONS[kind].shift && DISRUPTIONS[n.kind].cargo === DISRUPTIONS[kind].cargo)));
    const kind = available[pick(available.length)];
    const start = state.day + 1 + pick(2);
    const end = start + 3 + pick(5);
    notices.push({ kind, announced: state.day, start, end });
    state.nextNotice = state.day + 3 + pick(7);
    state.incidentSeed = rng.seed;
    const info = DISRUPTIONS[kind];
    event(state, 'operations', info.name, `Days ${start}–${end}. ${info.detail}`);
  }
  if (state.nodes.railhead && state.day % 19 === 0) {
    notices.push({ kind: 'front-shift', announced: state.day, start: state.day + 1, end: state.day + 2 });
    event(state, 'operations', DISRUPTIONS['front-shift'].name, DISRUPTIONS['front-shift'].detail);
  }
  state.disruptions = notices;
  state.report.disruptions = notices.filter(n => n.start <= state.day);
  return state.report.disruptions.map(n => DISRUPTIONS[n.kind]);
}

// A six-week cycle ramps into and out of food and construction seasons.
export function seasonalChange(day, market, cargo) {
  if (regionOf(market) !== HOME || day <= 14) return 0;
  const offset = market === 'lakeside' ? 14 : market === 'fairhaven' ? 7 : 0;
  const phase = ((day - 15 + offset) % 42) / 42;
  const wave = Math.sin(phase * 2 * Math.PI) * Math.min(1, (day - 14) / 7);
  const swing = wave * (cargo === 'food' ? -4 : 5);
  return Math.round(market === 'northmarket' && swing > 0 ? swing * 0.5 : swing);
}

function marketTerms(node, day) {
  if (day <= node.pausedThrough) return 'paused';
  if (node.reputation <= 25) return 'at risk';
  if (node.reputation >= 82 || (node.terms === 'expanded' && node.reputation >= 70)) return 'expanded';
  return 'regular';
}

function growthOrderTier(state, market) {
  if (regionOf(market) !== HOME || state.nodes[market].reputation < 80) return 0;
  const sites = ['fairhaven', 'quarry', 'westbank'].filter(id => state.nodes[id]).length;
  return Math.max(0, sites - 1);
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
    const terms = marketTerms(destination, state.day);
    if (terms !== (destination.terms ?? 'regular')) {
      const detail = terms === 'expanded' ? `High confidence adds 4 pallets to the standing ${market === 'westbank' ? 'materials' : 'food'} order.`
        : terms === 'paused' ? `Regular orders are suspended through day ${destination.pausedThrough}.`
        : terms === 'at risk' ? (regionOf(market).story ? 'Repeated short deliveries can move this freight to Tideway.' : 'Missed deliveries have reduced the standing order.')
        : 'The customer returns to its regular standing order.';
      event(state, 'contract', nodeName(market) + ' changes its standing order', detail, market);
    }
    destination.terms = terms;
    const tier = growthOrderTier(state, market);
    if (tier !== (destination.orderTier ?? 0)) {
      event(state, 'contract', nodeName(market) + ' revises its regional order',
        `Network size and ${destination.reputation} confidence set a daily supplement of ${3 * tier} pallets per ordered cargo. New special bookings also scale with the network.`, market);
    }
    destination.orderTier = tier;
    for (const cargo of CARGO_IDS) {
      if ((market === 'fairhaven' && cargo !== 'food') || (market === 'westbank' && cargo === 'food')) continue;
      // A market orders only the cargos its map entry lists (Fairhaven's food order is set below).
      if (market !== 'fairhaven' && !Object.hasOwn(ORDERS[market] ?? {}, cargo)) continue;
      let baseline = market === 'fairhaven' ? 11 : ORDERS[market][cargo];
      if (legacyBooking && market === 'northmarket' && cargo === 'food') baseline = 18;
      const weekday = (state.day + (market === 'northmarket' ? 0 : 2)) % 7;
      const localCycle = weekday === 6 ? 3 : weekday === 0 ? -2 : 0;
      const loyalCustomers = Math.floor((destination.reputation - 60) / 16);
      if (cargo === 'heatingFuel' && weatherOf(state, market) === 'deep-freeze') baseline += 8;
      const temperature = weatherOf(state, market) === 'heatwave' && cargo === 'food' ? 2 : 0;
      const standing = terms === 'expanded' && cargo === (market === 'westbank' ? 'materials' : 'food') ? 4 : 0;
      const usual = Math.max(4, seasonalChange(state.day, market, cargo) + standing + 3 * tier + baseline + localCycle + loyalCustomers + temperature);
      const demand = terms === 'paused' ? 0 : usual;
      state.report.withheld[market] += usual - demand;
      destination.demand[cargo] = demand;
      incoming[market][cargo] = demand;
    }
  }
  return incoming;
}

function pushSupply(state, projected, disruptions) {
  for (const [id, plant] of Object.entries(PRODUCERS)) {
    if (!state.nodes[id]) continue;
    const weatherLoss = regionOf(id).weatherSupplyLoss?.[weatherOf(state, id)]?.[id] ?? 0;
    const node = state.nodes[id];
    const variation = projected || id === 'quarry' ? 0 : Math.floor(random(regionOf(id) === HOME ? state : { seed: regionalSeed(state.day, allNodes.findIndex(n => n.id === id)) }) * 5) - 2;
    const diverted = disruptions.reduce((net, incident) =>
      net + (incident.relief === id ? incident.loss : 0) - (incident.supplier === id ? incident.loss : 0), 0);
    const amount = clamp(plant.amount + variation - weatherLoss + diverted, 0, plant.storage - node.stock[plant.cargo]);
    state.report.produced[plant.cargo] += amount;
    node.stock[plant.cargo] += amount;
  }
}

export const DEFAULT_SERVICE_LANE = MAP.serviceLane ?? LANES[0].id;
export const CEDAR_ORDER = ['cedar-crossroads', FAIRHAVEN_ROUTE.id, 'cedar-lakeside'];

export function firstCedarPickup(state) {
  return state.cedarFirst ?? (CEDAR_ORDER.includes(state.priority) ? state.priority : CEDAR_ORDER[0]);
}

function planService(state, lanes) {
  const queue = [...lanes].sort((a, b) => Number(b.id === (state.serviceLane ?? DEFAULT_SERVICE_LANE))
    - Number(a.id === (state.serviceLane ?? DEFAULT_SERVICE_LANE)) || b.km - a.km || a.id.localeCompare(b.id));
  const booked = state.fleet.filter(t => t.shopDays > 0);
  const ranked = state.fleet.filter(t => !t.shopDays).sort((a, b) => b.km - a.km || a.id - b.id);
  const due = [...booked, ...ranked.slice(0, state.serviceDue)];
  state.report.inService = due.length;
  const dueIds = new Set(due.map(t => t.id));
  const working = Object.fromEntries(['idle', ...lanes.map(l => l.id)].map(id =>
    [id, roster(state, id).filter(t => !dueIds.has(t.id))]));
  const loaned = new Set();
  // Reserve compatible relief for beam jobs before allocating general-purpose cover.
  const needsFlatbed = truck => lanes.find(l => l.id === truckLane(state, truck.id))?.cargo === 'beams';
  for (const truck of due.sort((a, b) => Number(needsFlatbed(b)) - Number(needsFlatbed(a)))) {
    const home = truckLane(state, truck.id);
    let release = home;
    let cover;
    if (home !== 'idle') {
      const job = lanes.find(l => l.id === home);
      for (const id of ['idle', ...queue.map(l => l.id)]) {
        if (id === home) break;
        const eligible = working[id].filter(t => !loaned.has(t.id) && truckCapacity(t.type, job.cargo) > 0);
        cover = eligible.find(t => t.type === truck.type) ?? eligible[0];
        if (!cover) continue;
        release = id;
        loaned.add(cover.id);
        working[id] = working[id].filter(t => t.id !== cover.id);
        working[home].push(cover);
        break;
      }
    }
    state.report.shop.push({ id: truck.id, type: truck.type, home, laneId: release, cover: cover?.id, job: truck.shopDays ? truck.shopJob : 'routine service' });
    truck.wear ??= wearKm(truck);
    if (truck.shopDays && --truck.shopDays === 0) {
      truck.wear = truck.shopJob === 'overhaul' ? 0 : WEAR_WARNING;
      delete truck.shopJob;
    }
    truck.km = 0;
  }
  return working;
}

function liveBreakdownRoll(state) {
  // Draw only for an exposed, loaded truck. Mechanical rolls leave weather and incident draws alone.
  state.breakdownSeed = (Math.imul(state.breakdownSeed ?? (state.seed ^ 0xa511e9b3), 1664525) + 1013904223) >>> 0;
  return state.breakdownSeed / 4294967296;
}

export function depotLoadingLimit(state, id) {
  const factor = CONDITIONS[weatherOf(state, id)]?.loadingRoom;
  const room = MAP.depots[id]?.dailyLoading;
  return room ? Math.floor(room * (factor ?? 1)) : Infinity;
}

function dispatch(state, order, disruptions, breakdownRoll) {
  // Stock at each stop once production is in and before the first truck loads.
  state.report.loadingStock = Object.fromEntries(Object.entries(state.nodes)
    .filter(([, node]) => node.stock).map(([id, node]) => [id, { ...node.stock }]));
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
  state.report.shop = [];
  const working = planService(state, lanes);
  // Each depot unloads its own arrivals and has its own loading crew.
  const inbound = Object.fromEntries(DEPOT_IDS.map(id => [id, cargoCounts()]));
  let distance = 0;
  const crewLimit = depot => Math.min(Infinity, ...disruptions.map(d => (d.depot ?? DEPOT_IDS[0]) === depot ? d.limit ?? Infinity : Infinity));
  const loadingRoom = Object.fromEntries(DEPOT_IDS.map(id => [id, Math.min(crewLimit(id), depotLoadingLimit(state, id))]));

  for (const lane of laneOrder) {
    const { id, from, to, cargo, km } = lane;
    const assigned = state.lanes[id].trucks;
    const inShop = state.report.shop.filter(truck => truck.laneId === id).length;
    const beam = cargo === 'beams';
    const dockPallets = state.loadingDock && isDepot(from) ? LOADING_DOCK_PALLETS : 0;
    const weather = weatherOf(state, from);
    const condition = CONDITIONS[weather];
    const loads = working[id].map(truck => ({
      truck, payload: truckPayload(truck.type, lane, weather, state.loadingDock, truck.chains),
    }));
    const truckCapacity = loads.reduce((n, load) => n + load.payload, 0);
    const source = CARGOS[cargo].madeFrom ?? cargo;
    const units = CARGOS[cargo].per ?? 1;
    const stock = Math.floor(state.nodes[from].stock[source] / units);
    const remaining = beam ? state.report.beams[to].ordered : order[to]?.[cargo] ??
      Math.max(0, depotLimit(to, cargo) - state.nodes[to].stock[cargo] - inbound[to][cargo]);
    const closed = condition.closes?.includes(id) || disruptions.some(d => d.lane === id || d.closedDepot === from || d.closedDepot === to);
    const room = isDepot(from) ? loadingRoom[from] : Infinity;
    const capacity = closed ? 0 : Math.min(truckCapacity, room);
    const quantity = Math.min(capacity, stock, remaining);
    const crewLimited = !closed && quantity < Math.min(truckCapacity, stock, remaining) && quantity === room;
    if (isDepot(from)) loadingRoom[from] -= quantity;
    let left = quantity, dockExtra = 0;
    const drivers = [];
    const manifest = [];
    for (const { truck, payload } of loads) {
      const cargoLoaded = Math.min(left, payload);
      manifest.push({ id: truck.id, type: truck.type, capacity: payload, loaded: cargoLoaded });
      if (!cargoLoaded) continue;
      drivers.push(truck.id);
      left -= cargoLoaded;
      recordWear(state, truck, km * 2, id, breakdownRoll);
      dockExtra += Math.max(0, cargoLoaded - (payload - dockPallets));
    }
    const dispatched = drivers.length;
    const price = FUEL_RATE * (weather === 'fuel-spike' ? FUEL_SPIKE : condition.fuel ?? 1);
    const fuel = Math.round(dispatched * km * 2 * price);
    const blocked = closed ? 'closed' : crewLimited ? 'crew' : quantity ? null : beam && remaining && !truckCapacity
      ? 'flatbed' : !assigned ? 'unassigned' : !working[id].length ? 'maintenance' : !stock ? 'stock' : 'demand';
    state.report.lanes[id] = { assigned, dispatched, truckCapacity, capacity, quantity, fuel, blocked, inShop, stock, remaining, drivers,
      longHaulIce: !condition.noIce && Boolean(CARGOS[cargo].chilled) && km >= LONG_HAUL_KM,
      coolingLoss: working[id].reduce((sum, t) => sum + iceSpaces(t.type, lane, weather), 0),
      trucks: manifest };
    state.report.dockExtraPallets += dockExtra;
    if (beam) {
      const reason = blocked === 'flatbed' && state.report.shop.some(t => t.type === 'flatbed' && t.home === id)
        ? 'specialistService' : blocked;
      Object.assign(state.report.beams[to], { delivered: quantity, blocked: reason, stock, capacity });
    }
    if (!quantity) continue;
    state.nodes[from].stock[source] -= quantity * units;
    distance += dispatched * km * 2;
    state.report.fuel += fuel;
    state.report.shipments.push({ laneId: id, from, to, cargo, quantity, trucks: dispatched });

    if (beam) {
      state.report.revenue += quantity * CARGOS.beams.rate;
    } else if (isDepot(to)) {
      inbound[to][cargo] += quantity;
    } else {
      order[to][cargo] -= quantity;
      state.report.marketDeliveries[to][cargo] += quantity;
      state.report.delivered[cargo] += quantity;
      const premium = regionOf(to).tariff?.multiplier ?? (0.85 + state.nodes[to].reputation / 400);
      state.report.revenue += Math.round(quantity * CARGOS[cargo].rate * premium);
    }
  }

  for (const region of AWAY_REGIONS) {
    if (!region.tariff || !region.markets.some(id => sumCargos(state.report.marketDeliveries[id]) > 0)) continue;
    state.report.revenue += region.tariff.daily;
    event(state, 'shipment', region.name + ' · transport allowance', '$' + region.tariff.daily + ' paid for operating a customer delivery today.');
  }
  for (const id of DEPOT_IDS) if (state.nodes[id]) for (const cargo of CARGO_IDS) state.nodes[id].stock[cargo] += inbound[id][cargo];
  state.odometer += distance;
  state.serviceDue = Math.min(state.trucks, Math.floor(state.odometer / SHOP_INTERVAL));
  state.odometer %= SHOP_INTERVAL;
}

export function regularPallets(report, market) {
  const demand = report.demand[market];
  const delivered = report.marketDeliveries[market];
  return CARGO_IDS.reduce((n, id) => n + Math.min(demand[id] ?? 0, delivered[id] ?? 0), 0);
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
    const total = sumCargos(requested);
    const filled = regularPallets(state.report, market);
    for (const cargo of CARGO_IDS) {
      const missing = requested[cargo] - delivered[cargo];
      if (missing > 0) state.report.shortage.push({ nodeId: market, cargo, quantity: missing });
    }
    const node = state.nodes[market];
    if (node.terms === 'paused' || !total) continue;
    const reputation = node.reputation;
    const percent = filled / total;
    const penalty = market === 'field-hospital' && requested.medicine > delivered.medicine ? 3 : 0;
    node.reputation = clamp(reputation + serviceConfidence(percent) - penalty, 10, 100);
    requestedTotal += total;
    filledTotal += filled;
  }
  state.report.fillRate = requestedTotal ? Math.round(filledTotal / requestedTotal * 100) : 0;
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
  state.offers = state.offers.filter((offer) => offer.expiresDay >= state.day && !(state.nodes[offer.nodeId].pausedThrough >= state.day));
  if (state.nodes.garrison && state.day % 9 === 0) {
    state.offers.push({ id: 'requisition-' + state.day, nodeId: 'garrison', cargo: 'ammunition',
      kind: 'rush', quantity: 10, reward: 820, penalty: 240, reputationReward: 4,
      dueDay: state.day + 4, expiresDay: state.day + 1, delivered: 0, status: 'open' });
  }
  if (state.offers.some(o => regionOf(o.nodeId) === HOME) || state.day % 3 !== 1) return;
  const proposals = state.day % 2 === 1 ? [['northmarket', 'food'], ['lakeside', 'materials']] : [['northmarket', 'materials'], ['lakeside', 'food']];
  for (const [nodeId, cargo] of proposals) {
    if (state.nodes[nodeId].pausedThrough >= state.day) continue;
    if (state.contracts.some((offer) => offer.status === 'active' && offer.nodeId === nodeId && offer.cargo === cargo)) continue;
    const surplus = nodeId === 'lakeside' && cargo === 'food';
    const rush = nodeId === 'northmarket' && cargo === 'materials';
    const quantity = ORDERS[nodeId][cargo] * 3 - (nodeId === 'northmarket' ? 6 : 4);
    let terms = { kind: 'standard', quantity, reward: 270 + quantity * 7, penalty: 120 + quantity * 4 };
    if (surplus) terms = { kind: 'surplus', quantity: 16, reward: 382, penalty: 360 };
    if (rush) terms = { kind: 'rush', quantity: 22, reward: 265, penalty: 180, reputationReward: 6 };
    const tier = growthOrderTier(state, nodeId);
    if (tier) {
      terms.quantity += 4 * tier;
      terms.reward += 100 * tier;
      terms.penalty += 60 * tier;
      terms.regional = true;
    }
    state.offers.push({
      id: `day-${state.day}-${nodeId}-${cargo}`, nodeId, cargo, ...terms,
      dueDay: state.day + 3, expiresDay: state.day + 1, delivered: 0, status: 'open',
    });
  }
}

function closeDay(state, depotFoodLossFactor) {
  // Perishable cargo loses a share of what is in storage each night. depotFoodSpoiled keeps its
  // name from the valley, where food is the one perishable; it counts every perishable cargo.
  state.report.depotFoodSpoiled = 0;
  for (const [id, node] of Object.entries(state.nodes)) {
    const atDepot = isDepot(id);
    for (const cargo of CARGO_IDS) {
      const perishable = CARGOS[cargo].perishable;
      if (!perishable || !node.stock?.[cargo]) continue;
      const weather = weatherOf(state, id);
      const lossRate = CONDITIONS[weather].noIce ? 0 : weather === 'heatwave' ? perishable.heat : perishable.rate;
      const waste = Math.floor(node.stock[cargo] * lossRate * (atDepot ? depotFoodLossFactor : 1));
      if (atDepot) state.report.depotFoodSpoiled += waste;
      node.stock[cargo] -= waste;
      state.report.spoiled[cargo] += waste;
    }
  }
  // Stock left at each stop once the day is done: after loading, unloading and spoilage.
  state.report.closingStock = Object.fromEntries(Object.entries(state.nodes)
    .filter(([, node]) => node.stock).map(([id, node]) => [id, { ...node.stock }]));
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
    event(state, 'shipment', `${nodeName(to)} receives ${quantity} ${cargo === 'beams' ? 'steel beam' + (quantity === 1 ? '' : 's') : 'pallets'}`,
      `${trucks} ${trucks === 1 ? 'truck brought' : 'trucks brought'} ${CARGOS[cargo].name.toLowerCase()} from ${nodeName(from)}.`, to, laneId);
  }
  if (state.weather !== 'clear') {
    const condition = CONDITIONS[state.weather];
    event(state, 'weather', condition.name, condition.detail);
  }
  for (const region of AWAY_REGIONS) {
    const weather = state.regionWeather[region.id];
    if (!weather || weather === 'clear') continue;
    const condition = CONDITIONS[weather];
    event(state, 'weather', region.name + ' · ' + condition.name, condition.detail);
  }
  if (state.report.inService > 0) {
    const trucks = state.report.inService;
    event(state, 'service', `${trucks} ${trucks === 1 ? 'truck spends' : 'trucks spend'} the day in service`,
      `Routine service and repairs cost $${state.report.service - DEPOT_PAYROLL} today. Fleet shows each outstanding shop booking.`, DEPOT_IDS[0]);
  }
  state.report.profit = state.report.revenue - state.report.fuel - state.report.service + state.report.contracts;
  state.cash += state.report.profit;
  for (const entry of state.report.events) {
    const node = entry.nodeId ?? allLanes.find(l => l.id === entry.laneId)?.from;
    if (node && regionOf(node) !== HOME) entry.title = regionOf(node).name + ' · ' + entry.title;
  }
  state.history = [...state.report.events, ...state.history].slice(0, 64);
}

export function advanceDay(previous, { depotFoodLossFactor = 1, projectedWeather, projectedRegionWeather, announce = true, breakdownRoll = liveBreakdownRoll } = {}) {
  if (!Number.isFinite(depotFoodLossFactor) || depotFoodLossFactor < 0 || depotFoodLossFactor > 1) {
    throw new RangeError('Depot food loss factor must be a number between 0 and 1.');
  }
  const state = structuredClone(migrateFleet(previous));
  state.day++;
  state.weather = projectedWeather ?? weatherForDraw(random(state));
  state.regionWeather = {};
  AWAY_REGIONS.forEach((region, index) => {
    if (state.nodes[region.nodes[0].id]) state.regionWeather[region.id] = projectedRegionWeather?.[region.id]
      ?? weatherForDraw(random({ seed: regionalSeed(state.day, index) }), region);
  });
  const inService = Math.min(state.serviceDue, state.fleet.filter(t => !t.shopDays).length);
  state.report = {
    day: state.day, weather: state.weather, regionWeather: state.regionWeather, inService, breakdownRisks: {}, shipments: [], shortage: [], events: [],
    revenue: 0, fuel: 0, service: DEPOT_PAYROLL + inService * SHOP_VISIT, contracts: 0, profit: 0,
    beams: Object.fromEntries((MAP.constructionMarkets ?? []).map(id => [id, constructionOrder(state, id)])),
    dockExtraPallets: 0,
    produced: cargoCounts(), spoiled: cargoCounts(), delivered: cargoCounts(),
    marketDeliveries: Object.fromEntries(marketsFor(state).map((id) => [id, cargoCounts()])), demand: {},
    lanes: {},
  };
  const disruptions = updateDisruptions(state, announce && MAP.story);
  state.report.withheld = Object.fromEntries(marketsFor(state).map(id => [id, 0]));
  const order = readyOrders(state);
  for (const { from, to, cargo, shift, extra = 0 } of disruptions) {
    if (!shift || state.nodes[to].terms === 'paused') continue;
    const moved = Math.min(order[from][cargo], shift);
    order[from][cargo] -= moved;
    order[to][cargo] += moved + extra;
    state.nodes[from].demand[cargo] = order[from][cargo];
    state.nodes[to].demand[cargo] = order[to][cargo];
  }
  if (MAP.story) splitOrders(state, order);
  state.report.demand = structuredClone(order);
  for (const contract of state.contracts) {
    if (contract.status !== 'active') continue;
    const market = order[contract.nodeId];
    if (contract.kind === 'surplus') market[contract.cargo] += contract.quantity - contract.delivered;
    if (state.nodes[contract.nodeId].terms === 'paused' && !['rush', 'surplus'].includes(contract.kind)) {
      market[contract.cargo] += contract.quantity - contract.delivered;
    }
    if (contract.kind === 'rush') market[contract.cargo] = Math.max(market[contract.cargo], contract.quantity);
  }
  pushSupply(state, Boolean(projectedWeather), disruptions);
  dispatch(state, order, disruptions, breakdownRoll);
  settleMarkets(state);
  settleContracts(state);
  if (MAP.story) {
    dispatchRival(state, disruptions);
    reviewShares(state, nodeName);
    refreshOffers(state);
  }
  state.marketHistory ??= {};
  for (const market of marketsFor(state)) {
    const demand = state.report.demand[market];
    const missed = sumCargos(demand) - regularPallets(state.report, market);
    const total = sumCargos(demand);
    const fill = total ? regularPallets(state.report, market) / total : null;
    const penalty = market === 'field-hospital' && demand.medicine > state.report.marketDeliveries[market].medicine ? 3 : 0;
    const serviceChange = fill === null ? 0 : clamp(previous.nodes[market].reputation + serviceConfidence(fill) - penalty, 10, 100) - previous.nodes[market].reputation;
    const entry = { day: state.day, rival: state.report.rival?.routes.filter(r => r.market === market), missed, demand, withheld: state.report.withheld[market], terms: state.nodes[market].terms, poorDays: state.nodes[market].poorDays, pausedThrough: state.nodes[market].pausedThrough, serviceChange, before: previous.nodes[market].reputation, after: state.nodes[market].reputation };
    state.marketHistory[market] = [...(state.marketHistory[market] ?? []).slice(-6), entry];
  }
  if (MAP.story && state.day === RIVAL_DAY - 1) {
    event(state, 'contract', 'Tideway begins bidding tomorrow', 'Short service can shift daily orders to Tideway. Its 24 pallet spaces cover the whole network, including special bids.');
  }
  if (MAP.story && state.day === FAIRHAVEN_DAY && !state.nodes.fairhaven) {
    event(state, 'contract', 'Fairhaven Foods seeks a carrier', 'A grocer east of Cedar Farms wants daily direct deliveries. Review its route in Letters.');
  }
  if (MAP.story) reviewGrowth(state);
  else reviewExpansions(state);
  state.dispatchHistory = [...(state.dispatchHistory ?? []).slice(-6), {
    day: state.day, shop: state.report.shop, beams: state.report.beams, lanes: state.report.lanes, disruptions: state.report.disruptions,
  }];
  closeDay(state, depotFoodLossFactor);
  for (const region of AWAY_REGIONS) {
    const offer = region.unlock;
    if (!offer || state.nodes[region.nodes[0].id] || state.regionOffers?.[region.id] || state.cash < offer.cash) continue;
    const prior = REGIONS.find(r => r.id === offer.after);
    if (!prior || !state.nodes[prior.nodes[0].id]) continue;
    (state.regionOffers ??= {})[region.id] = state.day;
    event(state, 'contract', 'A letter from ' + region.name, 'Review the territory invitation in Letters.');
    state.history = [state.report.events.at(-1), ...state.history].slice(0, 64);
  }
  state.dispatchHistory.at(-1).profit=state.report.profit;
  return state;
}

export function assignTrucks(state, laneId, delta) {
  const lane = state.lanes[laneId];
  if (!Object.hasOwn(state.lanes, laneId) || ![-1, 1].includes(delta)) return state;
  if (delta > 0 ? idleTrucks(state) <= 0 : lane.trucks <= 0) return state;
  const truck = delta > 0 ? roster(state, 'idle')[0] : roster(state, laneId).at(-1);
  return moveTruck(state, truck.id, delta > 0 ? laneId : 'idle');
}

export function signFairhaven(state, donor, truckId) {
  if (state.day < FAIRHAVEN_DAY || state.cash < FAIRHAVEN_COST || state.nodes.fairhaven) return state;
  if (donor === 'idle' ? idleTrucks(state) < 1 : !Object.hasOwn(state.lanes, donor) || !state.lanes[donor].trucks) return state;
  const truck = truckId === undefined ? roster(state, donor).at(-1) : roster(state, donor).find(t => t.id === truckId);
  if (!truck) return state;
  const { lanes } = moveTruck({ ...state, lanes: { ...state.lanes, [FAIRHAVEN_ROUTE.id]: { trucks: 0, ids: [] } } }, truck.id, FAIRHAVEN_ROUTE.id);
  const nodes = { ...state.nodes, fairhaven: { stock: cargoCounts(), demand: cargoCounts(), reputation: 60 } };
  const entry = { day: state.day, type: 'shipment', title: 'Fairhaven Foods signs with Cedar',
    detail: 'The new farm-direct route starts service tomorrow.', nodeId: FAIRHAVEN.id, laneId: FAIRHAVEN_ROUTE.id };
  return { ...state, lanes, nodes, cash: state.cash - FAIRHAVEN_COST, history: [entry, ...state.history].slice(0, 64) };
}

// Opens an offered expansion: its place (if it has one) joins with its depot opening stock, its
// roads join, and the nominated truck moves to its first road.
export function openSite(state, id, truckId, first = false) {
  const site = SITES[id];
  if (!site || !state.growth?.offers[id] || siteOpen(state, id) || state.cash < site.cost ||
      !state.fleet.some(t => t.id === truckId)) return state;
  const lane = site.lane.id;
  const lanes = { ...state.lanes };
  for (const road of site.lanes) lanes[road.id] ??= { trucks: 0, ids: [] };
  const nodes = { ...state.nodes };
  if (site.node) {
    const node = { stock: { ...cargoCounts(), ...MAP.depots[site.node.id]?.opening }, demand: cargoCounts(), reputation: 60 };
    if (id === 'westbank' && state.growth.tidewayFirst) {
      node.tideway = { materials: { allotment: 8, misses: 0, full: 0, opening: false } };
    }
    nodes[site.node.id] = node;
  }
  const name = site.node?.name ?? site.name;
  const entry = { day: state.day, type: 'contract', title: name + ' opens',
    detail: `Truck #${truckId} starts tomorrow. Opening cost $${site.cost}.`, nodeId: site.node?.id ?? site.lane.to, laneId: lane };
  return moveTruck({ ...state, lanes, nodes, cash: state.cash - site.cost,
    priority: first ? lane : state.priority, history: [entry, ...state.history].slice(0, 64) }, truckId, lane);
}

// Opens another region to the company: its places and roads join the network with depots at their
// opening stock and no trucks yet. Trucks move there from the shared fleet.
export function openRegion(state, id) {
  const region = REGIONS.find(r => r.id === id);
  if (!region || region.nodes.every(n => state.nodes[n.id])) return state;
  const nodes = { ...state.nodes }, lanes = { ...state.lanes };
  for (const node of region.nodes) {
    nodes[node.id] ??= { stock: { ...cargoCounts(), ...region.depots?.[node.id]?.opening },
      demand: { ...cargoCounts(), ...region.orders?.[node.id] }, reputation: 60 };
  }
  for (const lane of region.lanes) lanes[lane.id] ??= { trucks: 0, ids: [] };
  return { ...state, nodes, lanes };
}

export function buyRegion(state, id) {
  const region = AWAY_REGIONS.find(r => r.id === id);
  if (!region?.unlock || !state.regionOffers?.[id] || state.cash < region.unlock.cost) return state;
  const next = openRegion(state, id);
  if (next === state) return state;
  const entry = { day: state.day, type: 'contract', title: region.name + ' opens',
    detail: 'Depots are stocked. Assign trucks from the shared fleet to begin service.' };
  next.cash -= region.unlock.cost;
  next.history = [entry, ...state.history].slice(0, 64);
  return next;
}

export const RELIEF_PRICE = 32;

export function reliefLot(state) {
  const tomorrow = state.day + 1;
  if (state.reliefBoughtOn === state.day || !networkNotices(state).some(n =>
    n.kind === 'harvest' && n.start <= tomorrow && tomorrow <= n.end)) return 0;
  const depot = DEPOT_IDS[0];
  return Math.min(12, depotLimit(depot, 'food') - state.nodes[depot].stock.food);
}

export function buyReliefFood(state) {
  const quantity = reliefLot(state);
  const cost = quantity * RELIEF_PRICE;
  if (!quantity || state.cash < cost) return state;
  const id = DEPOT_IDS[0], depot = state.nodes[id];
  const entry = { day: state.day, type: 'purchase', title: `${MAP.short?.[id] ?? nodeName(id)} buys wholesale food`,
    detail: `${quantity} pallets arrived at the depot for $${cost}.`, nodeId: id };
  return { ...state, cash: state.cash - cost, reliefBoughtOn: state.day, history: [entry, ...state.history].slice(0, 64),
    nodes: { ...state.nodes, [id]: { ...depot, stock: { ...depot.stock, food: depot.stock.food + quantity } } } };
}

export function buyTruck(state, type = 'standard') {
  if ((type === 'tanker' && !state.nodes.oilworks) || !Object.hasOwn(TRUCK_TYPES, type)) return state;
  const price = truckPrice(state, type);
  if (state.cash < price) return state;
  return { ...state, cash: state.cash - price, trucks: state.trucks + 1, fleet: [...state.fleet, { id: state.trucks + 1, type, km: 0 }] };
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
function weatherSamples(day, region = HOME, index = 0) {
  const rng = { seed: region === HOME ? Math.imul(day, 2654435761) >>> 0 : regionalSeed(day, index) };
  const samples = Array.from({ length: WEATHER_PATHS }, (_, i) =>
    weatherForDraw((i + random(rng)) / WEATHER_PATHS, region));
  for (let i = samples.length - 1; i > 0; i--) {
    const j = Math.floor(random(rng) * (i + 1));
    [samples[i], samples[j]] = [samples[j], samples[i]];
  }
  return samples;
}

function summarizeForecast(states, opening) {
  const first = states[0];
  const mean = fn => states.reduce((sum, state) => sum + fn(state), 0) / states.length;
  const markets = Object.fromEntries(marketsFor(first).map(id => [id, {
    delivered: mean(s => regularPallets(s.report, id)),
    ordered: mean(s => sumCargos(s.report.demand[id])),
    confidence: mean(s => s.nodes[id].reputation),
    withheld: mean(s => s.report.withheld[id]),
  }]));
  const pickups = Object.fromEntries(CEDAR_ORDER.map(id => [id, mean(s => s.report.lanes[id]?.quantity ?? 0)]));
  const shop = {};
  for (const { report } of states) {
    for (const truck of report.shop) {
      // Name an actual booked repair. Hypothetical failures affect totals and appear as risks.
      if (truck.job === 'breakdown repair') {
        const booked = opening.fleet.find(t => t.id === truck.id);
        if (booked?.shopJob !== truck.job || opening.day + booked.shopDays < report.day) continue;
      }
      const key = [truck.id, truck.laneId, truck.cover, truck.job].join('/');
      shop[key] ??= { ...truck, chance: 0 };
      shop[key].chance += 1 / states.length;
    }
  }
  const beams = Object.fromEntries((MAP.constructionMarkets ?? []).map(id => {
    const reasons = {};
    for (const s of states) {
      const job = s.report.beams[id];
      if (job.delivered >= job.ordered) continue;
      const reason = job.blocked ?? (job.stock < job.ordered ? 'stock' : 'capacity');
      reasons[reason] = (reasons[reason] ?? 0) + 1 / states.length;
    }
    return [id, { ordered: mean(s => s.report.beams[id].ordered), delivered: mean(s => s.report.beams[id].delivered), reasons }];
  }));
  const laneLoads = Object.fromEntries(Object.keys(first.report.lanes).map(id =>
    [id, mean(s => s.report.lanes[id].quantity)]));
  // Remaining orders when each depot lane loads, before truck and stock limits, per depot.
  const depotDemand = Object.fromEntries(DEPOT_IDS.map(id => [id, cargoCounts()]));
  for (const lane of activeLanes(first)) {
    if (isDepot(lane.from) && lane.cargo in depotDemand[lane.from])
      depotDemand[lane.from][lane.cargo] += mean(s => s.report.lanes[lane.id].remaining);
  }
  const breakdownRisks = {};
  for (const { report } of states) {
    for (const [id, risk] of Object.entries(report.breakdownRisks)) {
      breakdownRisks[id] = (breakdownRisks[id] ?? 0) + risk / states.length;
    }
  }
  return { day: first.day,
    delivered: mean(s=>sumCargos(s.report.delivered)+Object.values(s.report.beams).reduce((v,b)=>v+STEEL_PER_BEAM*b.delivered,0)),
    operatingProfit: mean(s=>s.report.revenue-s.report.fuel-s.report.service),
    regionWeather: Object.fromEntries(Object.entries(first.regionWeather).map(([id, weather]) =>
      [id, states.every(s => s.regionWeather[id] === weather) ? weather : null])),
    weather: states.every(s=>s.weather===first.weather)?first.weather:null,
    deadlines: opening.contracts.filter(c=>c.status==='active' && c.dueDay===first.day).map(c=>c.nodeId),
    breakdownRisks, markets, beams, pickups, laneLoads, depotDemand, westbankRival: mean(s => Number(Boolean(s.growth?.tidewayFirst))), shop: Object.values(shop),
    disruptions: first.report.disruptions, cash: mean(s => s.cash), spoiled: mean(s => sumCargos(s.report.spoiled)),
    laneLoss: mean(s => Number(s.report.shop.some(truck => truck.laneId !== 'idle'))),
  };
}

export function forecastWeek(state, daysAhead = 7) {
  // Each truck/day gets a stratified set of independent-of-live mechanical draws.
  // An odd stride permutes the 16 bins so a truck does not always fail on the same paths.
  const simulate = (previous, index, projectedWeather, projectedRegionWeather) => advanceDay(previous, {
    announce: false, projectedWeather, projectedRegionWeather,
    breakdownRoll: (current, id) => {
      const rng = { seed: Math.imul(current.day, 2654435761) ^ Math.imul(id, 1597334677) };
      const offset = Math.floor(random(rng) * WEATHER_PATHS);
      const stride = 2 * Math.floor(random(rng) * WEATHER_PATHS / 2) + 1;
      return ((index * stride + offset) % WEATHER_PATHS + random(rng)) / WEATHER_PATHS;
    },
  });
  const tomorrow = simulate(state, 0);
  let paths = Array(WEATHER_PATHS).fill(tomorrow);
  if (Object.keys(tomorrow.report.breakdownRisks).length) {
    paths = paths.map((first, i) => i === 0 ? first : simulate(state, i));
  }
  const days = [summarizeForecast(paths, state)];
  for (let offset = 2; offset <= Math.min(daysAhead, 7); offset++) {
    const samples = weatherSamples(state.day + offset);
    const regional = AWAY_REGIONS.flatMap((region, index) => state.nodes[region.nodes[0].id]
      ? [[region.id, weatherSamples(state.day + offset, region, index)]] : []);
    paths = paths.map((previous, i) => simulate(previous, i, samples[i],
      Object.fromEntries(regional.map(([id, draws]) => [id, draws[i]]))));
    days.push(summarizeForecast(paths, state));
  }
  return days;
}

export function forecastDay(state, options) {
  const { report } = advanceDay(state, { ...options, breakdownRoll: () => 1 });
  // A failure happens after unloading. Tomorrow's loads are known; its repair bill is an estimate.
  const expectedCost = Math.round(Object.values(report.breakdownRisks).reduce((sum, risk) => sum + risk * REPAIR_COST, 0));
  report.service += expectedCost;
  report.profit -= expectedCost;
  return report;
}

export function catchUp(previous, now) {
  previous = migrateFleet(previous);
  const gap = Math.max(0, now - previous.savedAt);
  const awayEnabled = previous.awayEnabled ?? previous.speed !== 0;
  const liveRate = LIVE_RATES.includes(previous.liveRate) ? previous.liveRate
    : LIVE_RATES.includes(previous.speed) ? previous.speed : LIVE_RATES[0];
  const elapsed = (previous.awayElapsed ?? 0) + (awayEnabled ? Math.min(gap, OFFLINE_LIMIT) : 0);
  const blocks = awayEnabled ? Math.floor(elapsed / AWAY_BLOCK_MS) : 0;
  const state = { ...previous, savedAt: now, liveRate, awayEnabled, awayElapsed: elapsed % AWAY_BLOCK_MS };
  const moved = Object.fromEntries(CARGO_IDS.filter(cargo => AWAY_LANES.some(l => l.cargo === cargo && state.lanes[l.id])).map(id => [id, 0]));
  const limits = {};
  if (blocks) {
    state.nodes = structuredClone(previous.nodes);
    for (let block = 0; block < blocks; block++) {
      for (const { id, from, to, cargo } of AWAY_LANES.filter(l => state.lanes[l.id])) {
        const stock = state.nodes[from].stock, depot = state.nodes[to].stock, limit = depotLimit(to, cargo);
        const capacity = roster(state, id).reduce((n, t) => n + (truckCapacity(t.type, cargo) ? CARGOS[cargo].away?.[t.type] ?? AWAY_PALLETS_PER_TRUCK : 0), 0);
        const pallets = Math.max(0, Math.min(stock[cargo], capacity, limit - depot[cargo]));
        if (pallets<capacity) limits[id]=depot[cargo]+pallets>=limit?'Depot full':'Supplier stock exhausted';
        stock[cargo] -= pallets;
        depot[cargo] += pallets;
        moved[cargo] += pallets;
      }
    }
  }
  if(blocks) {
    state.awayUnread=true;
    const open = DEPOT_IDS.filter(id => state.nodes[id]);
    const depotWord = open.length === 1 ? MAP.short?.[open[0]] ?? nodeName(open[0]) : 'the depots';
    state.awayEntry={day:state.day,type:'depot',title:'Away work reached '+depotWord,detail:listCargos(moved)+' in '+blocks+' batches.'};
  }
  return { state, away: { blocks, duration:gap, limits, capped: awayEnabled && gap > OFFLINE_LIMIT, moved } };
}
