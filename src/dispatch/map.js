import { laneTarget } from './docket.js';
import { daysUntilTransfer } from '../rival.js';
import { mark, truckMark } from './marks.js';
import { activeLanes, allNodes, DEPOT_LIMIT, forecastWeek, warehouseCapacity } from '../sim.js';
import { icon } from '../icons.js';
import { button, short as townName, laneLabel, no } from './paper.js';

function marker(id, label, x, y, short, endpoint = '') {
  return `<button type="button" class="place ${endpoint} ${id === 'crossroads' ? 'hub' : ''}" data-act="town" data-key="${id}" style="left:${x}%;top:${y}%" aria-label="Open ${label}${short ? ', ' + short.quantity + ' ' + short.cargo + ' short tomorrow' : ''}"><i></i><b>${mark(id)}${id === 'crossroads' ? 'Crossroads' : label}</b>${short ? `<em>${short.quantity} ${short.cargo}</em>` : ''}</button>`;
}
function shortageAlert(total, name) {
  return `<button class="map-alert" data-act="alerts" aria-label="Open shortage at ${name}">${icon('circle-alert')}<b>${total}</b></button>`;
}
// Positions are percentages of the 9:16 portrait atlas.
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
// Each road follows the road painted in the art, traced point by point.
const US36 = [[45.5,50.1],[48.7,49.7],[52,50.3],[55,51.1],[57.5,51.5],[61,51.3],[64,51.0],[67,50.9],[70.5,51.2],[74,51.8],[77.1,52.4],[80.2,52.9]];
const US59 = [[45.5,50.1],[46.7,50.5],[49.3,52.1],[51,54.4],[51.3,56.4],[49.3,58.1],[45.8,59.7],[42.8,61.2],[40.6,63.2],[39.7,65.8],[40.1,68.3],[42.3,70.0],[45.8,71.6],[48.9,72.9],[50.6,74.3],[50.8,76.6],[50,77.9]];
const tracks = {
  'cedar-crossroads': [[16.4,30.3],[22.5,31.8],[25.5,33.3],[27.7,35.3],[29,37.1],[30.3,39.2],[32.1,41.5],[34.7,42.9],[39,44.0],[41.7,45.5],[43.9,47.0],[45,48.5],[45.5,50.1]],
  'steelworks-crossroads': [[77,28.2],[75.3,29.0],[72.9,30.3],[70.9,31.8],[69.7,33.4],[68.4,35.1],[66.6,36.9],[64.3,38.5],[60.8,39.9],[57.7,41.0],[55.4,42.1],[53.3,43.1],[51.2,44.7],[49.5,46.6],[47.8,48.3],[45.5,50.1]],
  'bayport-crossroads': [[16.5,62.7],[20.9,62.4],[23.1,62.2],[25.7,61.5],[27.5,60.2],[28.3,58.7],[29.2,57.2],[31,56.1],[34.5,55.1],[37.9,54.4],[40.6,53.6],[43.2,52.4],[44.9,50.8],[45.5,50.1]],
  'crossroads-northmarket-food': US36,
  'crossroads-northmarket-materials': US36,
  'crossroads-lakeside-food': US59,
  'crossroads-lakeside-materials': US59,
  'cedar-lakeside': [[16.6,30.5],[14.4,32.1],[12,33.3],[10.5,35.3],[10.2,36.9],[11.6,38.4],[15,39.4],[18.1,40.4],[19.4,41.9],[18.1,43.5],[17.2,45.5],[17,47.5],[18.5,49.5],[19.6,51.0],[19.4,52.6],[21.1,54.9],[23.1,56.9],[22.7,58.9],[21.8,60.7],[22,62.4],[21.6,64.3],[22,66.5],[24,68.8],[26.6,70.8],[29.2,72.9],[32.7,74.3],[36.2,75.7],[39.7,76.6],[43.2,77.4],[46.5,77.9],[50,77.9]],
  'steelworks-northmarket': [[77.7,28.2],[77.7,29.3],[79.5,30.8],[80.8,32.4],[81.2,33.8],[79.9,34.9],[76.8,35.3],[75.5,36.4],[76.8,37.1],[81.2,37.4],[83,38.1],[82.1,38.9],[78.6,39.2],[75.1,39.4],[74.2,40.4],[75.5,41.5],[79,42.4],[80.8,43.5],[81.2,45.0],[80.3,46.5],[79,48.0],[77.7,49.8],[78.4,51.8],[80.2,52.9]],
  'steelworks-lakeside': [[81,28.9],[83,29.6],[85.6,30.1],[88.6,31.6],[89.9,33.1],[90.4,34.6],[91.7,36.1],[92.6,37.9],[92.6,39.9],[91.7,41.9],[90.4,44.0],[89.9,45.7],[90.8,47.5],[93,49.0],[94.3,51.0],[95.4,53.1],[96.3,55.6],[95.4,57.9],[93.7,60.2],[93.2,61.7],[90.2,63.8],[87.1,65.2],[84.9,66.0],[78.8,67.2],[74.9,68.0],[71.4,69.3],[69.2,70.8],[67.5,72.3],[64.8,73.8],[60.9,75.4],[56.6,76.6],[52.6,77.4],[50,77.9]],
  // Expansions are not in this painting yet; their roads run over the land until the repaint.
  'cedar-fairhaven': [[16.4,30.3],[22,29.6],[29,31.0],[36,29.6],[41,27.5],[45,26.8]],
  'quarry-lakeside': [[86,77.2],[80,75.8],[73,77.5],[66,78.9],[58,78.6],[50,77.9]],
  'crossroads-westbank-materials': [[45.5,50.1],[41,49.7],[36,50.4],[30,49.4],[24,48.0],[18,47.6],[12,47.3],[7,47.6]],
};
// Two routes on one road (US 36, US 59) run side by side: food on one side, materials on the other.
const shared = {
  'crossroads-northmarket-food': -.65,
  'crossroads-northmarket-materials': .65,
  'crossroads-lakeside-food': -.65,
  'crossroads-lakeside-materials': .65,
};
function track(id) {
  const pts = tracks[id], side = shared[id];
  if (!side) return pts;
  return pts.map(([x, y], i) => {
    const [ax, ay] = pts[Math.max(0, i - 1)], [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    return [x - (by - ay) / len * side, y + (bx - ax) / len * side];
  });
}
const round = n => Math.round(n * 100) / 100;
// A smooth curve through every traced point (Catmull-Rom as cubic Béziers).
function path(lane) {
  const p = track(lane.id);
  let d = 'M' + p[0].map(round).join(' ');
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], e = p[Math.min(p.length - 1, i + 2)];
    d += ' C' + [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, c[0], c[1]].map(round).join(' ');
  }
  return d;
}

// The assigned-truck tokens sit part way along the road itself.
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
  const lanes = activeLanes(state).sort((a, b) => Number(a.id === selected) - Number(b.id === selected));
  const chosen = lanes.find(l=>l.id===selected);
  const roads = lanes
    .map((l) => {
      const active = l.id === selected;
      const run = forecast.lanes[l.id];
      const kind = run.blocked === 'closed' ? 'closed' : run.dispatched ? 'running' : 'reserve';
      const short = forecast.shortage.some((s) => s.nodeId === l.to && s.cargo === l.cargo);
      const d = path(l);
      const crew=state.lanes[l.id].ids.map(id=>state.fleet.find(t=>t.id===id));
      const tokens=crew.map((t,j)=>`<g transform="translate(${j*2.35} 0) scale(.12)">${truckMark(t.type)}</g>`).join('');
      return `<g class="road ${l.cargo} ${kind} ${active ? 'selected' : ''} ${short ? 'shortage' : ''}"><path class="casing" d="${d}"/><path class="trace" d="${d}"/>${short?`<path class="short-end" d="${d}" pathLength="100" stroke-dasharray="0 78 22 100"/>`:''}<g class="assigned-tokens" transform="translate(${tokenAnchor(l)})">${tokens}${state.priority===l.id?'<text font-size="3">⚑</text>':''}</g></g>`;
    })
    .join('');
  const keys = lanes
    .map(
      (l) =>
        `<path class="road-hit" d="${path(l)}" data-act="route" data-key="${l.id}" tabindex="0" role="button" aria-pressed="${l.id === selected}" aria-label="Open ${laneLabel(l)}"/>`,
    )
    .join('');
  const trucks = lanes.flatMap((l, i) => forecast.lanes[l.id].trucks.filter(t => t.loaded).map((t, j) =>
    `<g class="moving-lorry" opacity="${t.loaded < t.capacity ? .68 : 1}"><title>No. ${t.id} · ${t.type} · ${t.loaded}/${t.capacity}</title>
      <animateMotion dur="18s" begin="-${2 + i * 1.7 + j * 1.8}s" repeatCount="indefinite" keyPoints="0;1;1;0" keyTimes="0;.47;.53;1" calcMode="linear" rotate="auto" path="${path(l)}"/>
      <animate attributeName="opacity" values="${t.loaded < t.capacity ? .75 : 1};${t.loaded < t.capacity ? .75 : 1};.35;.35" keyTimes="0;.47;.53;1" dur="18s" begin="-${2 + i * 1.7 + j * 1.8}s" repeatCount="indefinite"/>
      <g transform="translate(-2 -1) scale(.18)">${truckMark(t.type)}</g></g>`)).join('');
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
    <svg class="roads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Freight routes">${roads}${trucks}${keys}</svg>${nodes}</div>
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
const routeCaption = rows => rows ? `<div class="route-caption"><span>Routes</span><span>Ordered/On-hand</span></div>${rows}` : '';
const shortCargo = { food: 'Food', materials: 'Materials', beams: 'Beams' };

// The target and any limiting condition share a line above the truck slots.
function routeTarget(lane, run) {
  const { target, gap } = laneTarget(lane, run);
  let status = '';
  if (run.blocked === 'closed') status = '<em class="route-status stop">Closed</em>';
  else if (run.blocked === 'crew') status = '<em class="route-status warn">Crew limit</em>';
  else if (run.quantity < target && run.quantity === run.stock) status = '<em class="route-status warn">Stock short</em>';
  else if (gap) status = `<em class="route-status stop">−${gap} short</em>`;
  return `<span class="route-target">${cargoAmount(lane.cargo, Math.min(run.remaining, run.stock))}${status}</span>`;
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
  return `<section class="station-now"><h3>Current stock</h3><div class="silo-row" aria-label="Warehouse stock">${cargos.map(c => {
    const stock = state.nodes[id].stock[c], cap = warehouseCapacity(id,c);
    const label = `${bandName[c]}: ${stock} of ${cap} pallets`;
    return `<div class="silo cargo-${c}" title="${label}" role="img" aria-label="${label}"><div class="silo-tank" aria-hidden="true"><i class="silo-fill" style="height:${cap ? 100*Math.min(stock,cap)/cap : 0}%"></i></div><b>${stock}<small>/${cap}</small></b><span>${shortCargo[c]}</span></div>`;
  }).join('')}</div></section>`;
}

function routeRow(lane, forecast, outbound) {
  const run = forecast.lanes[lane.id];
  const label = outbound ? 'To ' + townName[lane.to] : 'From ' + townName[lane.from];
  if (!run.quantity && !run.assigned && !run.remaining && (!run.blocked || run.blocked === 'unassigned')) {
    return button('route', `<span class="route-head"><b>${label}</b><small>Idle</small></span>`, lane.id, 'route-row idle');
  }
  return button('route', `<span class="route-head"><b>${label}</b>${routeTarget(lane, run)}</span>${carryBar(run,lane)}`, lane.id, 'route-row');
}

// Both the inline and pinned forecasts address the same simulation lane.
export function routeLoadCargo(lane, forecast, { focused, priority, pinned, content = '', roster = '' }) {
  const run = forecast.lanes[lane.id];
  const focus = button('focus-cargo',bandName[lane.cargo],lane.id,'band-focus',`aria-pressed="${focused}"`);
  const first = button('dispatch-order',priority?'First dispatch':'Priority',lane.id,'priority-link'+(priority?' on':''));
  const pin = button('pin-forecast',icon('pin'),lane.id,'pin-forecast',`aria-label="${pinned?'Unpin':'Pin'} road forecast" aria-pressed="${pinned}"`);
  return `<section class="cargo-box cargo-${lane.cargo} route-drop${focused?' focused':''}" data-lane="${lane.id}"><h4>${focus}${first}${pin}</h4>${content}
    <div class="route-head load-head"><b>Ordered/On-hand</b>${routeTarget(lane, run)}</div>${carryBar(run,lane)}${roster}</section>`;
}
export function forecastBox(day,content,cls='',direction='') {
  return `<section class="forecast-box station-detail ${cls}"><h3>Day ${day}${direction ? ' '+direction : ''} forecast</h3>${content}</section>`;
}

// Expected, worked like a sum: production, storage and received above a rule, the total beneath.
// Only the parts that apply are listed; every part after the first carries a plus sign.
function expectedSum(id, storage, ready) {
  const added = ready - storage;
  const producer = id !== 'crossroads';
  const parts = [
    ['Production', producer ? added : 0],
    ['Storage', storage],
    ['Received', producer ? 0 : added],
  ].filter(([, n]) => n > 0);
  if (!parts.length) parts.push(['Storage', storage]);
  return `<dl class="sum">${parts.map(([label, n], i) =>
    `<div class="formline part"><dt>${label}</dt><dd>${i ? '+&nbsp;' : ''}${pallets(n)}</dd></div>`).join('')}<div class="formline total"><dt>Expected On-hand</dt><dd>${pallets(ready)}</dd></div></dl>`;
}


// What the depot holds overnight, worked like a sum: what stays stored through loading, plus arrivals, less spoilage.
function storedSum(forecast, id, cargo, received, shipped) {
  const stored = forecast.closingStock?.[id]?.[cargo];
  if (stored == null) return '';
  const left = (forecast.loadingStock?.[id]?.[cargo] ?? 0) - shipped;
  const spoiled = left + received - stored;
  const parts = [['Storage', left], ['Received', received], ['Spoiled', -spoiled]].filter(([, n], i) => n || i === 0);
  return `<dl class="sum stored-sum">${parts.map(([label, n], i) =>
    `<div class="formline part"><dt>${label}</dt><dd>${i ? (n < 0 ? '−&nbsp;' : '+&nbsp;') : ''}${pallets(Math.abs(n))}</dd></div>`).join('')}${
    `<div class="formline total stored-box"><dt>Ready for Day ${forecast.day + 1}</dt><dd>${pallets(stored)}</dd></div>`}</dl>`;
}

function hubLeg(routes, forecast, outbound, footer = '') {
  const heading = outbound ? '↑ Outbound' : '↓ Inbound';
  return `<div class="hub-leg ${outbound ? 'out' : 'in'}"><div class="hub-leg-head"><b>${heading} · Day ${forecast.day}</b><small>Ordered/On-hand</small></div>
    ${routes.map(l => routeRow(l, forecast, outbound)).join('')}${footer}</div>`;
}

function coverage(day, demand, stored) {
  // Stage whole pallets to cover the projected order.
  const estimate = Math.ceil(demand);
  if (!estimate) return '';
  const shortfall = estimate - stored;
  return `<div class="coverage"><span>Day ${day} outbound est. · ${plt(estimate)}</span>
    ${shortfall > 0 ? `<strong class="short">−${shortfall} short</strong>` : '<strong>✓ Covered</strong>'}</div>`;
}

function marketCargo(cargo, ordered, inbound, forecast, extra = '') {
  const routes = inbound.filter(l => l.cargo === cargo);
  const delivered = routes.reduce((sum, l) => sum + forecast.lanes[l.id].quantity, 0);
  const missing = ordered - delivered;
  const status = missing > 0 ? `<em class="route-status stop">−${missing} short</em>` :
    '<span class="order-met" role="img" aria-label="Order met">✓</span>';
  const amount = cargoAmount(cargo, ordered);
  const order = `<span class="band-figure"><small>Ordered</small> ${amount} ${status}</span>`;
  return cargoBox(cargo, routeCaption(routes.map(l => routeRow(l, forecast, false)).join('')) + extra, order);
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
    const [, next] = forecastWeek(state, 2);
    return Object.keys(DEPOT_LIMIT).map(c => {
      const arrivals = inbound.filter(l => l.cargo === c), departures = outbound.filter(l => l.cargo === c);
      const total = routes => routes.reduce((n,l) => n+forecast.lanes[l.id].quantity,0);
      const received = total(arrivals), shipped = total(departures), net = received - shipped;
      const flow = `<div class="hub-flow"><div><small>Stock now</small><b>${node.stock[c]}/${DEPOT_LIMIT[c]}</b></div><i>→</i><div><small>Outbound</small><b>−${shipped}</b></div><i>→</i><div><small>Inbound</small><b>+${received}</b></div><span class="flow-net ${net<0?'neg':'pos'}">Net ${net>=0?'+':''}${net}</span></div>`;
      const closing = storedSum(forecast,id,c,received,shipped);
      const check = coverage(next.day, next.depotDemand[c], forecast.closingStock[id][c]);
      return cargoBox(c, flow + hubLeg(departures, forecast, true) + hubLeg(arrivals, forecast, false, closing + check));
    }).join('');
  }

  // Dispatch: stock that leaves here. Beam runs draw on materials, so they sit in the materials box.
  if (!market) {
    const cargo = id === 'cedar' ? 'food' : 'materials';
    const routes = outbound.filter(l => l.cargo === cargo || (l.cargo === 'beams' && cargo === 'materials'));
    return cargoBox(cargo, expectedSum(id, node.stock[cargo], ready(cargo)) +
      routeCaption(routes.map(l => routeRow(l, forecast, true)).join('')));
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
