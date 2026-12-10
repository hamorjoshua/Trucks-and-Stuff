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
const points = {
  cedar: [19, 21],
  steelworks: [77, 16],
  crossroads: [45, 46],
  northmarket: [82, 44],
  bayport: [17, 73],
  lakeside: [49, 79],
  quarry: [85, 83],
  fairhaven: [45, 15],
  westbank: [14, 46],
};
// The doubled lines have their own tracks and endpoints at the same town.
const bends = {
  'cedar-crossroads': [[22, 32], [40, 29]],
  'bayport-crossroads': [[24, 62], [34, 61]],
  'steelworks-crossroads': [[74, 28], [52, 30]],
  'crossroads-northmarket-food': [[54, 38], [67, 46]],
  'crossroads-northmarket-materials': [[54, 43], [68, 51]],
  'crossroads-lakeside-food': [[43, 54], [40, 61]],
  'crossroads-lakeside-materials': [[50, 54], [46, 64]],
  'cedar-lakeside': [[25, 40], [18, 66]],
  'steelworks-northmarket': [[81, 28], [87, 31]],
  'steelworks-lakeside': [[96, 37], [89, 65]],
  'quarry-lakeside': [[73, 66]],
  'cedar-fairhaven': [[31, 13]],
  'crossroads-westbank-materials': [[30, 41]],
};

function path(lane) {
  const controls = bends[lane.id];
  const command = controls.length === 2 ? 'C' : 'Q';
  return 'M'+points[lane.from].join(' ')+' '+command+[...controls,points[lane.to]].flat().join(' ');
}

// Interpolate along the road itself. Static assignments have a position even before the clock starts.
function tokenAnchor(lane) {
  let curve = [points[lane.from], ...bends[lane.id], points[lane.to]];
  while (curve.length > 1) {
    curve = curve.slice(1).map(([x,y],i) =>
      [curve[i][0]*.55+x*.45, curve[i][1]*.55+y*.45]);
  }
  return curve[0].join(' ');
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
      return `<g class="road ${l.cargo} ${kind} ${active ? 'selected' : ''} ${short ? 'shortage' : ''}"><path class="casing" d="${d}"/><path class="trace" style="--load:${1.5+2.5*Math.min(1,run.quantity/Math.max(1,laneTarget(l,run).target))}px" d="${d}"/>${short?`<path class="short-end" d="${d}" pathLength="100" stroke-dasharray="0 78 22 100"/>`:''}${l.cargo==='materials'?'<path class="ruled" d="'+d+'"/>':''}<g class="assigned-tokens" transform="translate(${tokenAnchor(l)})">${tokens}${state.priority===l.id?'<text font-size="3">⚑</text>':''}</g></g>`;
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
