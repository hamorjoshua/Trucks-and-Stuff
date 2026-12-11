import { laneTarget } from './docket.js';
import { daysUntilTransfer } from '../rival.js';
import { mark } from './marks.js';
import { activeLanes, allNodes, DEPOT_LIMIT, forecastWeek, warehouseCapacity } from '../sim.js';
import { icon } from '../icons.js';
import { button, short as townName, roadName, no } from './paper.js';

function marker(id, label, x, y, short, endpoint = '') {
  return `<button type="button" class="place ${endpoint} ${id === 'crossroads' ? 'hub' : ''}" data-act="town" data-key="${id}" style="left:${x}%;top:${y}%" aria-label="Open ${label}${short ? ', ' + short.quantity + ' ' + short.cargo + ' short tomorrow' : ''}"><i></i><b>${mark(id)}${id === 'crossroads' ? 'Crossroads' : label}</b>${short ? `<em>${short.quantity} ${short.cargo}</em>` : ''}</button>`;
}
function shortageAlert(total, name) {
  return `<button class="map-alert" data-act="alerts" aria-label="Open shortage at ${name}">${icon('circle-alert')}<b>${total}</b></button>`;
}
// Positions are percentages of the painted atlas (src/art/print/atlas.webp, 1530 × 2720, 9:16).
// Town tags sit beside the painted town so the drawing still shows; roads end in the town itself.
const points = {
  cedar: [25, 28.5],
  steelworks: [61, 27.8],
  crossroads: [37, 45.2],
  northmarket: [80, 57.7],
  bayport: [19, 71.6],
  lakeside: [62, 81.3],
  quarry: [83, 81.3],
  fairhaven: [45, 31.3],
  westbank: [17, 45.2],
};
// Each road follows the road painted in the 9:16 art, traced point by point.
const US36 = [[45.7,50.0],[49.5,49.4],[52.8,50.0],[55.5,51.1],[58.0,52.1],[61.0,52.4],[64.0,51.6],[67.5,51.0],[71.0,51.3],[74.5,52.1],[77.2,51.8]];
const US59 = [[45.7,50.0],[47.2,52.5],[49.2,54.5],[50.3,56.5],[49.3,58.6],[47.2,60.4],[44.5,62.1],[41.8,64.0],[40.2,66.2],[39.6,68.5],[40.6,70.6],[43.5,72.1],[46.8,73.4],[49.8,74.8],[50.5,76.2],[49.0,77.5]];
const tracks = {
  'cedar-crossroads': [[14.5,30.0],[18.5,30.8],[22.5,32.5],[25.0,34.5],[26.8,37.0],[28.5,39.5],[30.8,41.8],[34.5,43.3],[38.5,44.7],[41.8,46.5],[44.0,48.3],[45.7,50.0]],
  'steelworks-crossroads': [[78.0,28.0],[75.0,29.2],[72.2,30.8],[70.3,33.2],[69.0,35.5],[66.8,37.6],[63.5,39.5],[59.5,40.9],[55.8,42.3],[52.8,44.0],[50.6,46.2],[48.4,48.2],[45.7,50.0]],
  'bayport-crossroads': [[16.0,63.8],[19.8,63.4],[22.8,62.5],[25.0,61.0],[26.4,59.0],[27.5,57.2],[30.0,56.0],[33.5,55.2],[37.2,54.4],[40.3,53.3],[43.0,51.8],[45.7,50.0]],
  'crossroads-northmarket-food': US36,
  'crossroads-northmarket-materials': US36,
  'crossroads-lakeside-food': US59,
  'crossroads-lakeside-materials': US59,
  'cedar-lakeside': [[14.5,30.0],[12.5,31.8],[9.2,33.0],[6.5,34.4],[6.2,36.2],[9.5,37.8],[14.0,39.2],[17.2,40.7],[17.2,42.8],[15.8,45.0],[14.9,47.2],[16.3,49.0],[18.2,50.8],[17.2,53.0],[18.0,55.0],[20.0,56.8],[21.2,58.8],[20.0,61.5],[19.8,64.5],[20.0,67.2],[22.0,69.8],[25.0,72.0],[28.2,74.0],[32.0,75.8],[36.0,77.0],[40.5,77.8],[45.0,78.2],[49.0,77.5]],
  'steelworks-northmarket': [[78.8,28.5],[80.5,30.5],[82.3,32.5],[82.5,34.0],[79.5,35.1],[77.0,36.2],[77.5,37.1],[81.8,37.4],[84.8,38.2],[83.8,39.0],[79.5,39.6],[75.5,40.4],[75.5,41.4],[78.5,42.3],[81.5,43.3],[82.5,44.8],[81.3,46.5],[79.8,48.2],[78.8,50.0],[77.2,51.8]],
  'steelworks-lakeside': [[83.0,28.5],[88.5,29.8],[94.0,31.2],[96.5,33.8],[97.2,37.5],[97.0,42.0],[96.2,46.5],[95.5,51.5],[95.5,56.0],[96.0,60.0],[94.5,63.2],[90.8,65.8],[85.0,67.8],[80.0,68.7],[75.5,69.6],[71.8,70.9],[69.0,72.7],[66.2,74.5],[62.5,76.2],[58.0,77.2],[53.5,77.8],[49.0,77.5]],
  // Expansions are not in this painting yet; their roads run over the land until the repaint.
  'cedar-fairhaven': [[14.5,30.0],[22,29.6],[29,31.0],[36,29.6],[41,27.5],[45,26.8]],
  'quarry-lakeside': [[86,77.2],[80,75.8],[73,77.5],[66,78.9],[58,78.6],[49.0,77.5]],
  'crossroads-westbank-materials': [[45.7,50.0],[41,49.7],[36,50.4],[30,49.4],[24,48.0],[18,47.6],[12,47.3],[7,47.6]],
};
// Every road into a town ends at that town's one junction point, so the lines meet exactly.
const hubs = {
  cedar: [14.5, 30.0], steelworks: [80.0, 28.2], crossroads: [45.7, 50.0], northmarket: [77.2, 51.8],
  bayport: [16.0, 63.8], lakeside: [49.0, 77.5], quarry: [86, 77.2], fairhaven: [45, 26.8], westbank: [7, 47.6],
};
for (const [id, p] of Object.entries(tracks)) {
  const [from, to] = id.split('-');
  p[0] = hubs[from];
  p[p.length - 1] = hubs[to];
}
const track = id => tracks[id];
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
function atlas(state, forecast, selected) {
  const lanes = activeLanes(state);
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
  const nodes = allNodes.filter(n=>state.nodes[n.id]).map(n => {
    const [x,y] = points[n.id];
    const gaps = forecast.shortage.filter(g => g.nodeId === n.id);
    // One line per short cargo, so a town short of food and materials says both. It is demand
    // still outstanding, so it reads as a plain amount in red, not a minus.
    const pressure = gaps.map(g => `<strong>${g.quantity} ${g.cargo}<span class="sr-only"> short</span></strong>`).join('');
    const cls = ['station', n.id === 'crossroads' ? 'depot' : '',chosen?.to===n.id?'destination':''].join(' ');
    return button('town',`<b>${mark(n.id)}${townName[n.id]}</b>${pressure}`,n.id,cls,
      `style="left:${x}%;top:${y}%"`);
  }).join('');
  return `<div class="atlas"><div class="survey"><div class="map-surface">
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

// The figure to carry, marked ✓ when the route's trucks have room for all of it, ✕ when not.
function routeTarget(lane, run) {
  const need = Math.min(run.remaining, run.stock), enough = run.truckCapacity >= need;
  const mark = enough ? '<span class="order-mark ok" role="img" aria-label="Enough truck capacity">✓</span>'
    : '<span class="order-mark bad" role="img" aria-label="Not enough truck capacity">✕</span>';
  return `<span class="route-target">${cargoAmount(lane.cargo, need)}${mark}</span>`;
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
  const cargos = id === 'crossroads' ? Object.keys(DEPOT_LIMIT) : !forecast.demand[id] ? [id === 'cedar' ? 'food' : 'materials'] : [];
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
  const producer = id !== 'crossroads';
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
export function depotNextDay(state, forecast) {
  const id = 'crossroads', lanes = activeLanes(state);
  const [, next] = forecastWeek(state, 2);
  const total = routes => routes.reduce((n, l) => n + forecast.lanes[l.id].quantity, 0);
  const boxes = Object.keys(DEPOT_LIMIT).map(c => {
    const received = total(lanes.filter(l => l.to === id && l.cargo === c));
    const shipped = total(lanes.filter(l => l.from === id && l.cargo === c));
    const stored = forecast.closingStock?.[id]?.[c] ?? 0;
    const demand = Math.ceil(next.depotDemand[c] ?? 0);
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
  const market = Boolean(forecast.demand[id]) && id !== 'crossroads';
  const day = forecast.day;

  if (id === 'crossroads') {
    return Object.keys(DEPOT_LIMIT).map(c => {
      const arrivals = inbound.filter(l => l.cargo === c), departures = outbound.filter(l => l.cargo === c);
      const total = routes => routes.reduce((n,l) => n+forecast.lanes[l.id].quantity,0);
      return cargoBox(c, hubLeg(departures, forecast, true) + hubLeg(arrivals, forecast, false));
    }).join('');
  }

  // Dispatch: stock that leaves here. Beam runs draw on materials, so they sit in the materials box.
  if (!market) {
    const cargo = id === 'cedar' ? 'food' : 'materials';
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
