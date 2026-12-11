import { laneTarget } from './docket.js';
import { daysUntilTransfer } from '../rival.js';
import { mark } from './marks.js';
import { activeLanes, allLanes, allNodes, forecastWeek, warehouseCapacity, MAP, isDepot, HOME, regionOf } from '../sim.js';
import { icon } from '../icons.js';
import { button, short as townName, roadName, no } from './paper.js';

function marker(id, label, x, y, short, endpoint = '') {
  return `<button type="button" class="place ${endpoint} ${isDepot(id) ? 'hub' : ''}" data-act="town" data-key="${id}" style="left:${x}%;top:${y}%" aria-label="Open ${label}${short ? ', ' + short.quantity + ' ' + short.cargo + ' short tomorrow' : ''}"><i></i><b>${mark(id)}${isDepot(id) ? townName[id] ?? label : label}</b>${short ? `<em>${short.quantity} ${short.cargo}</em>` : ''}</button>`;
}
function shortageAlert(total, name) {
  return `<button class="map-alert" data-act="alerts" aria-label="Open shortage at ${name}">${icon('circle-alert')}<b>${total}</b></button>`;
}
// The map's painted atlas: town tag positions, the road traced over the art, and each town's one
// junction point (percentages of the 9:16 painting; see src/maps).
const { points, tracks, hubs } = MAP.atlas;
// Every road into a town ends at that town's junction, so the lines meet exactly.
for (const { id, from, to } of allLanes) {
  const p = tracks[id];
  if (!p) continue;
  p[0] = hubs[from] ?? p[0];
  p[p.length - 1] = hubs[to] ?? p[p.length - 1];
}
// A map whose art is not traced yet still draws: places sit at their map coordinates and a
// road without a tracing runs straight between its two towns.
const place = id => { const n = allNodes.find(n => n.id === id); return [n.x, n.y]; };
const junction = id => hubs[id] ?? place(id);
const laneOf = Object.fromEntries(allLanes.map(l => [l.id, l]));
const track = id => tracks[id] ?? [junction(laneOf[id].from), junction(laneOf[id].to)];
const round = n => Math.round(n * 100) / 100;
// A smooth curve through every traced point (Catmull-Rom as cubic Béziers).
function path(lane, sx = 1, sy = 1) {
  const p = track(lane.id).map(([x, y]) => [x * sx, y * sy]);
  let d = 'M' + p[0].map(round).join(' ');
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], e = p[Math.min(p.length - 1, i + 2)];
    d += ' C' + [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, c[0], c[1]].map(round).join(' ');
  }
  return d;
}

// The priority flag sits part way along the road itself.
function tokenAnchor(lane) {
  const p = track(lane.id);
  const legs = p.slice(1).map((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1]));
  let left = legs.reduce((a, b) => a + b, 0) * .45;
  for (let i = 0; i < legs.length; i++) {
    if (left <= legs[i]) {
      const t = left / legs[i];
      return [p[i][0] + (p[i + 1][0] - p[i][0]) * t, p[i][1] + (p[i + 1][1] - p[i][1]) * t].map(round).join(' ');
    }
    left -= legs[i];
  }
  return p.at(-1).join(' ');
}
// The atlas shows one region: its places, its roads and its painting (a snowfield or plain paper
// stands in until a region is painted). art is the painting's built URL, if it has one.
function atlas(state, forecast, selected, region = HOME, art = null) {
  const here = id => regionOf(id).id === region.id;
  const lanes = activeLanes(state).filter(l => here(l.from) && here(l.to));
  const chosen = lanes.find(l=>l.id===selected);
  const corridors = new Map();
  for (const lane of lanes) {
    const key = lane.from + '-' + lane.to;
    if (!corridors.has(key)) corridors.set(key, []);
    corridors.get(key).push(lane);
  }
  const groups = [...corridors.values()].map(group => ({
    group, lead: group.find(lane => lane.id === selected) ?? group[0],
  })).sort((a,b) => Number(a.lead.id === selected) - Number(b.lead.id === selected));
  const roadParts = groups
    .map(({group, lead: l}) => {
      const active = l.id === selected;
      const runs = group.map(lane => forecast.lanes[lane.id]);
      const kind = runs.every(run => run.blocked === 'closed') ? 'closed' : runs.some(run => run.dispatched) ? 'running' : 'reserve';
      const short = forecast.shortage.some((s) => s.nodeId === l.to && group.some(lane => lane.cargo === s.cargo));
      const d = path(l);
      const cls = `road ${l.cargo} ${kind} ${active ? 'selected' : ''} ${short ? 'shortage' : ''}`;
      return { active, casing: `<g class="${cls}"><path class="casing" d="${d}"/></g>`,
        trace: `<g class="${cls}"><path class="trace" d="${d}"/>${group.some(lane => lane.id === state.priority)?`<g class="assigned-tokens" transform="translate(${tokenAnchor(l)})"><text font-size="3">⚑</text></g>`:''}</g>` };
    });
  // All dark edges first, then all white centres, so roads that share a town join into one
  // white junction instead of each edge cutting across the others. The selected road sits on top.
  const layer = (list, part) => list.map(r => r[part]).join('');
  const rest = roadParts.filter(r => !r.active), top = roadParts.filter(r => r.active);
  const roads = layer(rest, 'casing') + layer(rest, 'trace') + layer(top, 'casing') + layer(top, 'trace');
  const keys = groups
    .map(
      ({lead: l}) =>
        `<path class="road-hit" d="${path(l)}" data-act="route" data-key="${l.id}" tabindex="0" role="button" aria-pressed="${l.id === selected}" aria-label="Open ${roadName(l)}, ${townName[l.from]} to ${townName[l.to]}"/>`,
    )
    .join('');
  // Moving trucks run in their own drawing in true 9:16 units, so they turn without stretching.
  // Each is a solid black silhouette sized in screen pixels (a touch wider than the road) by CSS.
  const lorry = '<rect x="-7" y="-3.4" width="9.2" height="6.8" rx="1"/><rect x="2.7" y="-3" width="3.9" height="6" rx="1.3"/>';
  const trucks = lanes.flatMap((l, i) => forecast.lanes[l.id].trucks.filter(t => t.loaded).map((t, j) =>
    `<g class="moving-lorry"><title>No. ${t.id} · ${t.type} · ${t.loaded}/${t.capacity}</title>
      <animateMotion dur="18s" begin="-${2 + i * 1.7 + j * 1.8}s" repeatCount="indefinite" keyPoints="0;1;1;0" keyTimes="0;.47;.53;1" calcMode="linear" rotate="auto" path="${path(l, 9, 16)}"/>
      <g class="lorry-size"><g>
        <animateTransform attributeName="transform" type="rotate" values="0;180" keyTimes="0;.53" calcMode="discrete" dur="18s" begin="-${2 + i * 1.7 + j * 1.8}s" repeatCount="indefinite"/>
        ${lorry}</g></g></g>`)).join('');
  const nodes = allNodes.filter(n=>state.nodes[n.id] && here(n.id)).map(n => {
    const [x,y] = points[n.id] ?? place(n.id);
    const gaps = forecast.shortage.filter(g => g.nodeId === n.id);
    // One line per short cargo, so a town short of food and materials says both. It is demand
    // still outstanding, so it reads as a plain amount in red, not a minus.
    const pressure = gaps.map(g => `<strong>${g.quantity} ${g.cargo}<span class="sr-only"> short</span></strong>`).join('');
    const cls = ['station', isDepot(n.id) ? 'depot' : '',chosen?.to===n.id?'destination':''].join(' ');
    return button('town',`<b>${mark(n.id)}${townName[n.id]}</b>${pressure}`,n.id,cls,
      `style="left:${x}%;top:${y}%"`);
  }).join('');
  const surface = art ? `style="--atlas-art:url('${art}')"` : '';
  const unpainted = art ? '' : region.snow ? ' snowfield' : ' unpainted';
  return `<div class="atlas region-${region.id}"><div class="survey"><div class="map-surface${unpainted}" ${surface}>
    <svg class="roads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Freight routes">${roads}</svg>
    <svg class="roads lorries" viewBox="0 0 900 1600" aria-hidden="true">${trucks}</svg>
    <svg class="roads road-keys" viewBox="0 0 100 100" preserveAspectRatio="none">${keys}</svg>${nodes}</div>
    </div></div>`;
}

const pallets = n => n + (n === 1 ? ' pallet' : ' pallets');
const plt = n => n + ' plt';
const beamUnit = n => n + (n === 1 ? ' beam' : ' beams');
const cargoAmount = (cargo, n) => cargo === 'beams' ? beamUnit(n) : plt(n);
const bandName = { food: 'Fresh food', materials: 'Materials', beams: 'Steel beams' };
const cargoBox = (cargo, inner, corner = '') =>
  `<section class="cargo-box cargo-${cargo}"><h4><span class="band-name">${bandName[cargo]}</span>${corner}</h4>${inner}</section>`;
// Said once above a band's route rows: each row's figure is the order or what is on hand, whichever is less.
const routeCaption = rows => rows ? `<div class="route-caption"><span>Routes</span><span>Ordered &amp; On-hand</span></div>${rows}` : '';
const shortCargo = { food: 'Food', materials: 'Materials', beams: 'Beams' };

// The figure to carry, with the route's truck capacity beside it (red when it falls short).
function routeTarget(lane, run) {
  const need = Math.min(run.remaining, run.stock), short = run.truckCapacity < need;
  return `<span class="route-target">${cargoAmount(lane.cargo, need)}<small class="route-cap${short ? ' short' : ''}">(${run.truckCapacity} cap)</small></span>`;
}

function carryBar(run, lane) {
  const unit = lane.cargo === 'beams' ? 'bm' : 'plt';
  const gap = Math.max(0, laneTarget(lane, run).target - run.truckCapacity);
  const slots = run.trucks.map(t => {
    const label = `No. ${no(t.id)}: ${t.loaded}/${t.capacity} ${unit}`;
    return `<span class="haul-slot${t.loaded < t.capacity ? ' partial' : ''}${t.loaded ? '' : ' empty'}" style="flex-grow:${Math.max(1,t.capacity)}" title="${label}" aria-label="${label}">
      <i class="haul-fill" style="width:${t.capacity ? 100*t.loaded/t.capacity : 0}%"></i><em>#${no(t.id)} <b>${t.loaded}/${t.capacity}</b></em></span>`;
  });
  if (!slots.length) slots.push(`<span class="haul-empty">${run.assigned ? 'No trucks available' : 'No trucks assigned'}</span>`);
  else if (gap) slots.push(`<span class="haul-gap" style="flex-grow:${gap}" title="Missing truck space">−${gap}</span>`);
  return `<span class="haul-manifest"><span class="haul-slots">${slots.join('')}</span></span>`;
}

function tidewayShare(state, forecast, id, cargo, ordered) {
  const account = state.nodes[id].tideway?.[cargo];
  if (!account || !(account.allotment || account.misses || account.bid || account.full)) return '';
  const route = forecast.rival?.routes.find(r => r.market === id && r.cargo === cargo);
  const booked = route?.booked ?? 0, total = ordered + booked;
  const yours = total ? 100 * ordered / total : 0;
  const losing = account.misses > 0;
  const streak = losing ? account.misses : account.full;
  const left = route && daysUntilTransfer(state, route);
  const target = losing ? (left == null ? null : streak + left) : account.opening ? 3 : 5;
  const filled = target && streak ? Math.max(1, Math.min(4, Math.floor(4 * streak / target))) : 0;
  const pips = streak ? `<div class="share-pips ${losing ? 'loss' : 'gain'}"><span aria-hidden="true">${'●'.repeat(filled)}${'○'.repeat(4-filled)}</span><small>${streak}${target ? '/'+target : ''} ${losing ? (target ? 'short days → share shifts to Tideway' : 'short days · transfer unavailable') : 'full days → wins share back'}</small></div>` : '';
  const trial = account.allotment ? `<div class="trial-bid">${button('trial', account.bid ? 'Withdraw trial' : 'Bid for a trial', id + '/' + cargo, 'control')}<small>${account.bid ? 'You carry 3 of Tideway’s pallets. Fill the whole order to win freight back.' : 'Carry 3 of Tideway’s pallets a day to win freight back.'}</small></div>` : '';
  return `<div class="tideway"><div class="share-split"><div><span>You <b>${ordered}</b></span><span><b>${booked}</b> Tideway</span></div><span class="share-track" aria-hidden="true"><i style="width:${yours}%"></i><i style="width:${total ? 100-yours : 0}%"></i></span></div>${pips}${trial}</div>`;
}

export function stationNow(state, forecast, id) {
  const cargos = isDepot(id) ? Object.keys(MAP.depots[id].limit) : !forecast.demand[id] && MAP.producers[id] ? [MAP.producers[id].cargo] : [];
  if (!cargos.length) return '';
  return `<section class="station-now"><h3 class="sr-only">Current stock</h3><div class="silo-row" aria-label="Warehouse stock">${cargos.map(c => {
    const stock = state.nodes[id].stock[c], cap = warehouseCapacity(id,c);
    const label = `${bandName[c]}: ${stock} of ${cap} pallets`;
    return `<button type="button" class="silo stock-peek cargo-${c}" data-note="Current stock of ${c === 'food' ? 'food' : c === 'materials' ? 'material' : bandName[c].toLowerCase()} pallets" aria-label="${label}"><span class="silo-tank" aria-hidden="true"><i class="silo-fill" style="height:${cap ? 100*Math.min(stock,cap)/cap : 0}%"></i></span><b aria-hidden="true">${stock}<small>/${cap}</small></b></button>`;
  }).join('')}</div></section>`;
}

const idleRun = run => !run.quantity && !run.assigned && !run.remaining && (!run.blocked || run.blocked === 'unassigned');
// Route rows in a list, idle routes always last (otherwise in their usual order).
const routeRows = (routes, forecast, outbound) => [...routes]
  .sort((a, b) => Number(idleRun(forecast.lanes[a.id])) - Number(idleRun(forecast.lanes[b.id])))
  .map(l => routeRow(l, forecast, outbound)).join('');
function routeRow(lane, forecast, outbound) {
  const run = forecast.lanes[lane.id];
  const label = outbound ? 'To ' + townName[lane.to] : 'From ' + townName[lane.from];
  if (idleRun(run)) {
    return button('route', `<span class="route-head"><b>${label}</b><small>Idle</small></span>`, lane.id, 'route-row idle');
  }
  // The name opens the route; the trucks line opens truck assignment over that route.
  return `<div class="route-row"><div class="route-head">${button('route', `<b>${label}</b>`, lane.id, 'route-link')}<span class="sr-only">Ordered &amp; On-hand</span>${routeTarget(lane, run)}</div><div class="load-open" data-act="assign-lane" data-key="${lane.id}" role="button" tabindex="0" aria-label="Assign trucks to ${label}, ${bandName[lane.cargo]}">${carryBar(run,lane)}</div></div>`;
}

// Each commodity card addresses its own simulation lane.
// On the route sheet the load area opens the assignment popup; inside that popup (sheet false)
// it is the drop target for truck chips, with no header actions.
export function routeLoadCargo(lane, forecast, { focused, priority, content = '', sheet = true }) {
  const run = forecast.lanes[lane.id];
  const focus = sheet ? button('focus-cargo',bandName[lane.cargo],lane.id,'band-focus',`aria-pressed="${focused}"`) : `<span class="band-name">${bandName[lane.cargo]}</span>`;
  const first = sheet ? button('dispatch-order',priority?'First dispatch':'Priority',lane.id,'priority-link'+(priority?' on':'')) : '';
  const load = `<div class="route-head load-head"><b>Ordered &amp; On-hand:</b>${routeTarget(lane, run)}</div>${carryBar(run,lane)}`;
  const body = sheet
    ? `<div class="load-open" data-act="assign" data-key="${lane.id}" role="button" tabindex="0" aria-label="Assign trucks to ${bandName[lane.cargo]}">${load}</div>`
    : load;
  return `<section class="cargo-box cargo-${lane.cargo}${sheet ? '' : ' route-drop'}${focused?' focused':''}" data-lane="${lane.id}"><h4>${focus}${first}</h4>${content}${body}</section>`;
}
export function forecastBox(day,content,cls='',direction='') {
  return `<section class="forecast-box station-detail ${cls}"><h3>Day ${day}${direction ? ' '+direction : ''} forecast</h3>${content}</section>`;
}

// Expected, worked like a sum: the total, with production, storage and received listed under it
// on request. Only the parts that apply are listed; every part carries a plus sign.
function expectedSum(id, storage, ready) {
  const added = ready - storage;
  const producer = !isDepot(id);
  const parts = [
    ['Production', producer ? added : 0],
    ['Storage', storage],
    ['Receiving', producer ? 0 : added],
  ].filter(([, n]) => n > 0);
  if (!parts.length) parts.push(['Storage', storage]);
  // The total first; tapping it opens the parts beneath it, each as an added amount. The rule
  // closes the block, so it sits under the parts when they are open.
  return `<details class="sum expected-sum"><summary class="formline total"><span class="sum-label">Expected On-hand</span><b>${pallets(ready)}</b></summary><dl class="sum-parts">${parts.map(([label, n]) =>
    `<div class="formline part"><dt>${label}</dt><dd>+&nbsp;${pallets(n)}</dd></div>`).join('')}</dl></details>`;
}


// What the depot holds overnight, worked like a sum: what stays stored through loading, plus
// arrivals, less spoilage. The total shows first; tapping it opens the parts beneath it.
function storedSum(forecast, id, cargo, received, shipped) {
  const stored = forecast.closingStock?.[id]?.[cargo];
  if (stored == null) return '';
  const left = (forecast.loadingStock?.[id]?.[cargo] ?? 0) - shipped;
  const spoiled = left + received - stored;
  const parts = [['Storage', left], ['Receiving', received], ['Spoiled', -spoiled]].filter(([, n], i) => n || i === 0);
  return `<details class="sum expected-sum"><summary class="formline total"><span class="sum-label">Expected On-hand</span><b>${pallets(stored)}</b></summary><dl class="sum-parts">${parts.map(([label, n]) =>
    `<div class="formline part"><dt>${label}</dt><dd>${n < 0 ? '−' : '+'}&nbsp;${pallets(Math.abs(n))}</dd></div>`).join('')}</dl></details>`;
}

// The depot's next day: for each cargo, what it expects to hold and what it expects to send out,
// marked met or short.
export function depotNextDay(state, forecast, id) {
  const lanes = activeLanes(state);
  const [, next] = forecastWeek(state, 2);
  const total = routes => routes.reduce((n, l) => n + forecast.lanes[l.id].quantity, 0);
  const boxes = Object.keys(MAP.depots[id].limit).map(c => {
    const received = total(lanes.filter(l => l.to === id && l.cargo === c));
    const shipped = total(lanes.filter(l => l.from === id && l.cargo === c));
    const stored = forecast.closingStock?.[id]?.[c] ?? 0;
    const demand = Math.ceil(next.depotDemand[id]?.[c] ?? 0);
    const met = stored >= demand;
    const mark = met ? '<span class="order-mark ok" role="img" aria-label="Demand met">✓</span>'
      : '<span class="order-mark bad" role="img" aria-label="Demand short">✕</span>';
    const demandLine = `<div class="formline expected-demand"><dt>Expected Demand</dt><dd>${pallets(demand)}${mark}</dd></div>`;
    return cargoBox(c, storedSum(forecast, id, c, received, shipped) + `<dl class="sum">${demandLine}</dl>`);
  }).join('');
  return forecastBox(next.day, boxes, 'next-day');
}

function hubLeg(routes, forecast, outbound, footer = '') {
  return `<div class="hub-leg ${outbound ? 'out' : 'in'}"><div class="hub-leg-band">${outbound ? 'Outbound' : 'Inbound'}</div>
    ${routeCaption(routeRows(routes, forecast, outbound))}${footer}</div>`;
}

function marketCargo(cargo, ordered, inbound, forecast, extra = '') {
  const routes = inbound.filter(l => l.cargo === cargo);
  const delivered = routes.reduce((sum, l) => sum + forecast.lanes[l.id].quantity, 0);
  const status = delivered < ordered
    ? '<span class="order-mark bad" role="img" aria-label="Order short">✕</span>'
    : '<span class="order-mark ok" role="img" aria-label="Order met">✓</span>';
  const amount = cargoAmount(cargo, ordered);
  const order = `<span class="band-figure"><small>Ordered</small> ${amount} ${status}</span>`;
  return cargoBox(cargo, routeCaption(routeRows(routes, forecast, false)) + extra, order);
}

export function stationDetails(state,forecast,id) {
  const lanes = activeLanes(state);
  const node = state.nodes[id];
  const ready = cargo => forecast.loadingStock?.[id]?.[cargo] ?? node.stock[cargo];
  const outbound = lanes.filter(l => l.from === id);
  const inbound = lanes.filter(l => l.to === id);
  const market = Boolean(forecast.demand[id]) && !isDepot(id);
  const day = forecast.day;

  if (isDepot(id)) {
    return Object.keys(MAP.depots[id].limit).map(c => {
      const arrivals = inbound.filter(l => l.cargo === c), departures = outbound.filter(l => l.cargo === c);
      const total = routes => routes.reduce((n,l) => n+forecast.lanes[l.id].quantity,0);
      return cargoBox(c, hubLeg(departures, forecast, true) + hubLeg(arrivals, forecast, false));
    }).join('');
  }

  // Dispatch: stock that leaves here. Beam runs draw on materials, so they sit in the materials box.
  if (!market) {
    const cargo = MAP.producers[id]?.cargo ?? 'materials';
    const routes = outbound.filter(l => l.cargo === cargo || (l.cargo === 'beams' && cargo === 'materials'));
    return cargoBox(cargo, expectedSum(id, node.stock[cargo], ready(cargo)) +
      routeCaption(routeRows(routes, forecast, true)));
  }

  const receivingBoxes = Object.entries(forecast.demand[id]).filter(([, v]) => v).map(([c, v]) =>
    marketCargo(c, v, inbound, forecast, tidewayShare(state, forecast, id, c, v))).join('');
  const beamOrder = forecast.beams[id]?.ordered;
  const beams = beamOrder ? marketCargo('beams', beamOrder, inbound, forecast) : '';
  const receivingExtra = (node.terms === 'paused' ? '<strong>Orders paused</strong>' : '') +
    state.contracts.filter(c => c.nodeId === id && c.status === 'active').map(c => `<small>Booking due in ${c.dueDay - state.day} ${c.dueDay - state.day === 1 ? 'day' : 'days'}</small>`).join('');

  return receivingBoxes + beams + receivingExtra;
}
export { atlas, marker, shortageAlert };
