import { daysUntilTransfer } from '../rival.js';
import { mark, truckMark } from './marks.js';
import { activeLanes, allNodes, DEPOT_LIMIT, DISRUPTIONS, warehouseCapacity } from '../sim.js';
import { icon } from '../icons.js';
import { laneTarget, docketLimit } from './docket.js';
import { button, short as townName, laneLabel } from './paper.js';

function marker(id, label, x, y, short, endpoint = '') {
  return `<button type="button" class="place ${endpoint} ${id === 'crossroads' ? 'hub' : ''}" data-act="town" data-key="${id}" style="left:${x}%;top:${y}%" aria-label="Open ${label}${short ? ', ' + short.quantity + ' ' + short.cargo + ' short tomorrow' : ''}"><i></i><b>${mark(id)}${id === 'crossroads' ? 'Crossroads' : label}</b>${short ? `<em>${short.quantity} ${short.cargo}</em>` : ''}</button>`;
}
function shortageAlert(total, name) {
  return `<button class="map-alert" data-act="alerts" aria-label="Open shortage at ${name}">${icon('circle-alert')}<b>${total}</b></button>`;
}
// Positions are percentages of the painted atlas (src/art/print/atlas.webp, 1145 × 1374).
// Town tags sit beside the painted town so the drawing still shows; roads end in the town itself.
const points = {
  cedar: [21, 6.5],
  steelworks: [64, 4.5],
  crossroads: [37, 38],
  northmarket: [86, 56],
  bayport: [13, 77],
  lakeside: [62, 90],
  quarry: [86, 87],
  fairhaven: [45, 9],
  westbank: [11, 38],
};
// Each road follows the road painted in the art, traced point by point.
const US36 = [[45.5,45],[48.7,44.4],[52,45.3],[55,46.5],[57.5,47],[61,46.8],[64,46.4],[67,46.2],[70.5,46.6],[74,47.5],[77.1,48.3],[80.2,49]];
const US59 = [[45.5,45],[46.7,45.6],[49.3,47.9],[51,51.2],[51.3,54.1],[49.3,56.6],[45.8,58.8],[42.8,61],[40.6,63.9],[39.7,67.6],[40.1,71.2],[42.3,73.7],[45.8,75.9],[48.9,77.8],[50.6,79.9],[50.8,83.2],[50,85]];
const tracks = {
  'cedar-crossroads': [[16.4,16.6],[22.5,18.7],[25.5,20.9],[27.7,23.8],[29,26.4],[30.3,29.3],[32.1,32.6],[34.7,34.7],[39,36.2],[41.7,38.4],[43.9,40.6],[45,42.8],[45.5,45]],
  'steelworks-crossroads': [[77,13.5],[75.3,14.7],[72.9,16.6],[70.9,18.7],[69.7,21],[68.4,23.5],[66.6,26],[64.3,28.4],[60.8,30.3],[57.7,32],[55.4,33.5],[53.3,35],[51.2,37.2],[49.5,40],[47.8,42.5],[45.5,45]],
  'bayport-crossroads': [[16.5,63.2],[20.9,62.8],[23.1,62.5],[25.7,61.4],[27.5,59.6],[28.3,57.4],[29.2,55.2],[31,53.7],[34.5,52.3],[37.9,51.2],[40.6,50.1],[43.2,48.3],[44.9,46.1],[45.5,45]],
  'crossroads-northmarket-food': US36,
  'crossroads-northmarket-materials': US36,
  'crossroads-lakeside-food': US59,
  'crossroads-lakeside-materials': US59,
  'cedar-lakeside': [[16.6,16.9],[14.4,19.1],[12,20.9],[10.5,23.8],[10.2,26],[11.6,28.2],[15,29.7],[18.1,31.1],[19.4,33.3],[18.1,35.5],[17.2,38.4],[17,41.3],[18.5,44.2],[19.6,46.4],[19.4,48.6],[21.1,51.9],[23.1,54.8],[22.7,57.7],[21.8,60.3],[22,62.8],[21.6,65.4],[22,68.7],[24,71.9],[26.6,74.8],[29.2,77.8],[32.7,79.9],[36.2,81.8],[39.7,83.2],[43.2,84.3],[46.5,85],[50,85]],
  'steelworks-northmarket': [[77.7,13.5],[77.7,15.1],[79.5,17.3],[80.8,19.5],[81.2,21.6],[79.9,23.1],[76.8,23.8],[75.5,25.3],[76.8,26.4],[81.2,26.7],[83,27.8],[82.1,28.9],[78.6,29.3],[75.1,29.7],[74.2,31.1],[75.5,32.6],[79,34],[80.8,35.5],[81.2,37.7],[80.3,39.8],[79,42],[77.7,44.6],[78.4,47.5],[80.2,49]],
  'steelworks-lakeside': [[81,14.5],[83,15.5],[85.6,16.2],[88.6,18.4],[89.9,20.6],[90.4,22.7],[91.7,24.9],[92.6,27.5],[92.6,30.4],[91.7,33.3],[90.4,36.2],[89.9,38.7],[90.8,41.3],[93,43.5],[94.3,46.4],[95.4,49.4],[96.3,53],[95.4,56.3],[93.7,59.6],[93.2,61.7],[90.2,64.7],[87.1,66.8],[84.9,67.9],[78.8,69.7],[74.9,70.8],[71.4,72.7],[69.2,74.8],[67.5,77],[64.8,79.2],[60.9,81.4],[56.6,83.2],[52.6,84.3],[50,85]],
  // Expansions are not in this painting yet; their roads run over the land until the repaint.
  'cedar-fairhaven': [[16.4,16.6],[22,15.5],[29,17.5],[36,15.5],[41,12.5],[45,11.5]],
  'quarry-lakeside': [[86,84],[80,82],[73,84.5],[66,86.5],[58,86],[50,85]],
  'crossroads-westbank-materials': [[45.5,45],[41,44.5],[36,45.5],[30,44],[24,42],[18,41.5],[12,41],[7,41.5]],
};
// Two routes on one road (US 36, US 59) run side by side: food on one side, materials on the other.
const shared = { 'crossroads-northmarket-food': -.55, 'crossroads-northmarket-materials': .55, 'crossroads-lakeside-food': -.55, 'crossroads-lakeside-materials': .55 };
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
      return `<g class="road ${l.cargo} ${kind} ${active ? 'selected' : ''} ${short ? 'shortage' : ''}" style="--load:${1.5+2.5*Math.min(1,run.quantity/Math.max(1,laneTarget(l,run).target))}px"><path class="casing" d="${d}"/><path class="trace" d="${d}"/>${short?`<path class="short-end" d="${d}" pathLength="100" stroke-dasharray="0 78 22 100"/>`:''}${l.cargo==='materials'?'<path class="ruled" d="'+d+'"/>':''}<g class="assigned-tokens" transform="translate(${tokenAnchor(l)})">${tokens}${state.priority===l.id?'<text font-size="3">⚑</text>':''}</g></g>`;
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
// Everything about one commodity sits in its own tinted box, named at the top.
const cargoBox = (cargo, inner, corner = '') =>
  `<section class="cargo-box cargo-${cargo}"><h4>${cargo[0].toUpperCase() + cargo.slice(1)}${corner}</h4>${inner}</section>`;
// One bar meaning at every stop: each filled block is one truck's load on the coming dispatch.
function carryBar(loads, of, note, rest = 'left behind') {
  const carried = loads.reduce((sum, load) => sum + load.pallets, 0);
  const blocks = loads.map(load => {
    const width = of ? 100 * load.pallets / of : 0;
    return `<i style="width:${width}%" title="No. ${load.id} · ${load.pallets} to ${load.to}">${width >= 22 ? `No. ${load.id} · ${load.pallets}` : width >= 12 ? `No. ${load.id}` : ''}</i>`;
  }).join('');
  // Pallets no truck takes fill the rest of the bar in diagonal lines, with their count.
  const left = Math.max(0, of - carried);
  const restWidth = of ? 100 * left / of : 0;
  const restBlock = left ? `<b class="left" style="width:${restWidth}%" title="${left} ${rest}">${restWidth >= 7 ? left : ''}</b>` : '';
  const label = `${carried} of ${of} carried by your trucks: ` + loads.map(l => `No. ${l.id} ${l.pallets}`).join(', ') +
    (left ? `; ${left} ${rest}` : '');
  return `<span class="carry"><span class="carry-bar" role="img" aria-label="${label}">${blocks}${restBlock}</span><small>${note}</small></span>`;
}

// Under the inbound routes: everything received against everything ordered, as one block.
function fulfillment(routes, forecast, ordered, unit, market) {
  if (!ordered) return '';
  const received = routes.reduce((sum, l) => sum + forecast.lanes[l.id].quantity, 0);
  const missing = Math.max(0, ordered - received);
  const width = 100 * Math.min(received, ordered) / ordered;
  const shortNote = market ? `<strong>${missing} short</strong>` : `${missing} not received`;
  const note = `${received} received of ${unit(ordered)} ordered${missing ? ' · ' + shortNote : ''}`;
  const bar = `<span class="carry-bar" role="img" aria-label="${received} of ${ordered} received${missing ? ', ' + missing + ' not received' : ''}">${
    received ? `<i style="width:${width}%">${width >= 12 ? received : ''}</i>` : ''}${
    missing ? `<b class="left" style="width:${100 - width}%">${100 - width >= 7 ? missing : ''}</b>` : ''}</span>`;
  return `<div class="fulfillment"><span class="fulfillment-title">Fulfillment</span><span class="carry">${bar}<small>${note}</small></span></div>`;
}

// Tideway's part of a market's order, inside that cargo's box: the customer's whole order split
// between you and Tideway, the run of days that moves freight between you, and the trial bid.
function tidewayShare(state, forecast, id, cargo, ordered) {
  const account = state.nodes[id].tideway?.[cargo];
  if (!account?.allotment && !account?.misses && !account?.bid) return '';
  const route = forecast.rival?.routes.find(r => r.market === id && r.cargo === cargo);
  const booked = route?.booked ?? 0, total = ordered + booked;
  const yours = total ? 100 * ordered / total : 100;
  const bar = `<span class="carry-bar share-bar" role="img" aria-label="${townName[id]} orders ${total}: ${ordered} from you, ${booked} from Tideway">` +
    (ordered ? `<i style="width:${yours}%">${yours >= 24 ? 'You · ' + ordered : yours >= 8 ? ordered : ''}</i>` : '') +
    (booked ? `<b class="rival" style="width:${100 - yours}%">${100 - yours >= 30 ? 'Tideway · ' + booked : 100 - yours >= 8 ? booked : ''}</b>` : '') + '</span>';
  const pips = (n, of) => `<span class="streak" aria-label="${n} of ${of} days">${'●'.repeat(Math.min(n, of))}${'○'.repeat(Math.max(0, of - n))}</span>`;
  const left = route && daysUntilTransfer(state, route);
  let streak = '';
  if (account.misses && left != null) {
    const of = account.misses + left;
    streak = `<small>Short days ${pips(account.misses, of)} · at ${of}, Tideway takes more</small>`;
  } else if (account.bid) {
    const of = account.opening ? 3 : 5;
    streak = `<small>Full days on the trial ${pips(account.full, of)} · at ${of}, up to ${Math.min(6, account.allotment)} come back</small>`;
  }
  const trial = account.allotment ? `<div class="trial-bid">${button('trial', account.bid ? 'Withdraw trial' : 'Bid for a trial', id + '/' + cargo, 'control')}<small>${
    account.bid ? 'You carry 3 of Tideway’s pallets. Fill the whole order to win freight back.' : 'Carry 3 of Tideway’s pallets a day to win freight back.'}</small></div>` : '';
  return `<div class="fulfillment tideway"><span class="fulfillment-title">Share of the order</span><span class="carry">${bar}<small>${
    booked ? `${townName[id]} orders ${pallets(total)} · Tideway carries ${booked}` : `${townName[id]} orders ${pallets(total)} · all yours`}</small>${streak}</span>${trial}</div>`;
}

// What is in storage right now, ahead of the forecast. Markets hold no stock.
export function stationNow(state, forecast, id) {
  const node = state.nodes[id];
  const cargos = id === 'crossroads' ? Object.keys(DEPOT_LIMIT) : !forecast.demand[id] ? [id === 'cedar' ? 'food' : 'materials'] : [];
  if (!cargos.length) return '';
  // Each cargo's stock against its warehouse capacity: filled is stock, empty is free space.
  return `<section class="station-now"><h3>Current stock</h3><dl class="terms">${cargos.map(c => {
    const stock = node.stock[c];
    const capacity = warehouseCapacity(id, c);
    const bar = capacity ? `<div class="warehouse cargo-${c}"><span class="warehouse-bar" role="img" aria-label="${stock} of ${capacity} warehouse capacity">` +
      `<i style="width:${100 * Math.min(stock, capacity) / capacity}%"></i></span>` +
      `<small>Warehouse capacity ${capacity} · ${Math.max(0, capacity - stock)} free</small></div>` : '';
    return `<div class="formline cargo-${c}"><dt>${c[0].toUpperCase() + c.slice(1)}</dt><dd>${pallets(stock)}</dd></div>${bar}`;
  }).join('')}</dl></section>`;
}

// Why a route takes less than its order, in a word or two. Truck space goes without saying.
const limitWord = { trucks: '', crew: 'loading crew', stock: 'not enough ready', supplied: 'not enough ready', road: 'road closed' };

// One route: what the far end will take, and how much of that the trucks carry.
// A route's load, shared by the town sheet's route rows and the route popup.
// The bar measures what this route could carry: the order, or what the sending end has on hand if that is less.
// Pallets that were never there to take are not counted as left behind.
function routeLoad(lane, forecast) {
  const run = forecast.lanes[lane.id];
  const beam = lane.cargo === 'beams';
  const unit = n => beam ? n + (n === 1 ? ' beam' : ' beams') : pallets(n);
  const loads = run.trucks.filter(t => t.loaded).map(t => ({ id: t.id, pallets: t.loaded, to: townName[lane.to] }));
  const order = run.remaining;
  const ready = run.stock;
  const available = Math.min(order, ready);
  const n = new Set(loads.map(load => load.id)).size;
  const why = run.quantity < available ? limitWord[docketLimit(lane, run)] : '';
  const note = !order ? 'Nothing ordered on this route' : !ready ? 'Nothing ready to load' : !run.assigned ? 'No trucks assigned' :
    `${run.quantity} taken by ${n} ${n === 1 ? 'truck' : 'trucks'}` +
    (run.quantity < available ? ` · <strong>${available - run.quantity} not taken${why ? ' · ' + why : ''}</strong>` : '');
  return {
    unit, order, ready,
    // The figure is whichever is less, the order or what is on hand; the label names both.
    heading: `Ordered/On-hand ${unit(Math.min(order, ready))}`,
    bar: available ? carryBar(loads, available, note, 'not taken') : `<small>${note}</small>`,
  };
}

function routeRow(lane, forecast, toward) {
  const { heading, bar } = routeLoad(lane, forecast);
  const place = toward ? 'To ' + townName[lane.to] : 'From ' + townName[lane.from];
  return button('route', `<span class="route-head"><b>${place}${lane.cargo === 'beams' ? ' · beams' : ''}</b><span>${heading}</span></span>${bar}`,
    lane.id, 'route-row');
}

// The route popup's load, in the same cargo box and bar as the town sheet.
// The pin in the cargo header lifts the box out of the scrolling page into a strip
// under the popup's title, so it stays in view while the trucks scroll.
export function routeLoadCargo(lane, forecast, pinned = false) {
  // One figure, whichever limits the route: the order, or what is on hand if that is less.
  // The label names both, so it reads the same either way.
  const { unit, order, ready, bar } = routeLoad(lane, forecast);
  const [label, n] = ['Ordered/On-hand', Math.min(order, ready)];
  const pin = button('pin-forecast', icon('pin'), lane.id, 'pin-forecast', `aria-label="${pinned ? 'Unpin' : 'Pin'} the route forecast" aria-pressed="${pinned}"`);
  return cargoBox(lane.cargo, `${totalLine(label, unit(n))}${bar}`, pin);
}
// While the forecast is pinned, its cargo box stays in place greyed out, so nothing below it moves.
export function routeLoadBox(lane, forecast, pinned = false) {
  const cargo = routeLoadCargo(lane, forecast, pinned);
  return `<section class="station-detail${pinned ? '' : ' route-drop'}"><h3>Day ${forecast.day} route forecast</h3>${pinned ? `<div class="pinned-away" aria-hidden="true">${cargo}</div>` : cargo}</section>`;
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
    `<div class="formline part"><dt>${label}</dt><dd>${i ? '+&nbsp;' : ''}${pallets(n)}</dd></div>`).join('')}${
    `<div class="formline total"><dt>Expected On-hand</dt><dd>${pallets(ready)}</dd></div>`}</dl>`;
}

// The headline figure of a box, in the same type as Expected On-hand.
const totalLine = (label, value) => `<dl class="sum"><div class="formline total"><dt>${label}</dt><dd>${value}</dd></div></dl>`;

// What the depot holds overnight, worked like a sum: what stays stored through loading, plus arrivals, less spoilage.
function storedSum(forecast, id, cargo, received, shipped) {
  const stored = forecast.closingStock?.[id]?.[cargo];
  if (stored == null) return '';
  const left = (forecast.loadingStock?.[id]?.[cargo] ?? 0) - shipped;
  const spoiled = left + received - stored;
  const parts = [['Storage', left], ['Received', received], ['Spoiled', -spoiled]].filter(([, n], i) => n || i === 0);
  return `<dl class="sum stored-sum">${parts.map(([label, n], i) =>
    `<div class="formline part"><dt>${label}</dt><dd>${i ? (n < 0 ? '−&nbsp;' : '+&nbsp;') : ''}${pallets(Math.abs(n))}</dd></div>`).join('')}${
    `<div class="formline total stored-box"><dt>Expected On-hand</dt><dd>${pallets(stored)}</dd></div>`}</dl>`;
}

const forecastSection = (title, boxes) => boxes ? `<section class="station-detail"><h3>${title}</h3>${boxes}</section>` : '';

export function stationDetails(state,forecast,id) {
  const lanes = activeLanes(state);
  const node = state.nodes[id];
  const ready = cargo => forecast.loadingStock?.[id]?.[cargo] ?? node.stock[cargo];
  const outbound = lanes.filter(l => l.from === id);
  const inbound = lanes.filter(l => l.to === id);
  const market = Boolean(forecast.demand[id]) && id !== 'crossroads';
  const day = forecast.day;

  // Dispatch: stock that leaves here. Beam runs draw on materials, so they sit in the materials box.
  const shipped = id === 'crossroads' ? Object.keys(DEPOT_LIMIT) : market ? [] : [id === 'cedar' ? 'food' : 'materials'];
  const dispatchBoxes = shipped.map(cargo => {
    const routes = outbound.filter(l => l.cargo === cargo || (l.cargo === 'beams' && cargo === 'materials'));
    return cargoBox(cargo, `${expectedSum(id, node.stock[cargo], ready(cargo))}${
      routes.map(l => routeRow(l, forecast, true)).join('')}`);
  }).join('');
  const notice = forecast.disruptions.map(d => DISRUPTIONS[d.kind]).find(d => d.supplier === id);
  let dispatchExtra = notice ? '<strong>' + notice.name + '</strong>' : '';
  if (id === 'crossroads') {
    const loaded = outbound.reduce((v, l) => v + forecast.lanes[l.id].quantity, 0);
    const limit = forecast.disruptions.map(d => DISRUPTIONS[d.kind].limit).find(Boolean);
    dispatchExtra += (forecast.shop.length ? `<small>Shop · ${forecast.shop.map(t => 'No. ' + t.id).join(', ')}</small>` : '') +
      `<small class="crew-count">Loading crew · ${loaded}${limit ? ' of ' + limit : ''} pallets${state.loadingDock ? ' · Dock +2' : ''}</small>`;
  }

  // Receiving: what arrives here, route by route.
  let receivingBoxes = '';
  if (market) {
    receivingBoxes = Object.entries(forecast.demand[id]).filter(([, v]) => v).map(([c, v]) => {
      return cargoBox(c, `${totalLine('Ordered', pallets(v))}${
        inbound.filter(l => l.cargo === c).map(l => routeRow(l, forecast, false)).join('')}${
        fulfillment(inbound.filter(l => l.cargo === c), forecast, v, pallets, true)}${tidewayShare(state, forecast, id, c, v)}`);
    }).join('');
    const beams = forecast.beams[id];
    const beamRoutes = inbound.filter(l => l.cargo === 'beams');
    if (beams?.ordered) receivingBoxes += cargoBox('beams',
      `${totalLine('Ordered', beams.ordered + (beams.ordered === 1 ? ' beam' : ' beams'))}${
        beamRoutes.map(l => routeRow(l, forecast, false)).join('')}${
        fulfillment(beamRoutes, forecast, beams.ordered, n => n + (n === 1 ? ' beam' : ' beams'), true)}`);
  } else {
    receivingBoxes = Object.keys(DEPOT_LIMIT).map(cargo => {
      const routes = inbound.filter(l => l.cargo === cargo);
      if (!routes.length) return '';
      const arriving = routes.reduce((sum, l) => sum + forecast.lanes[l.id].quantity, 0);
      // The depot orders whatever space it has free; the first route to load sees all of it.
      const ordered = Math.max(...routes.map(l => forecast.lanes[l.id].remaining));
      return cargoBox(cargo, totalLine('Ordered', pallets(ordered)) + routes.map(l => routeRow(l, forecast, false)).join('') +
        fulfillment(routes, forecast, ordered, pallets, false) + storedSum(forecast, id, cargo, arriving,
        outbound.filter(l => l.cargo === cargo).reduce((sum, l) => sum + forecast.lanes[l.id].quantity, 0)));
    }).join('');
  }
  const receivingExtra = (node.terms === 'paused' ? '<strong>Orders paused</strong>' : '') +
    state.contracts.filter(c => c.nodeId === id && c.status === 'active').map(c => `<small>Booking due in ${c.dueDay - state.day} ${c.dueDay - state.day === 1 ? 'day' : 'days'}</small>`).join('');

  return forecastSection(`Day ${day} dispatch forecast`, dispatchBoxes && dispatchBoxes + dispatchExtra) +
    forecastSection(`Day ${day} receiving forecast`, receivingBoxes && receivingBoxes + receivingExtra);
}
export { atlas, marker, shortageAlert };
