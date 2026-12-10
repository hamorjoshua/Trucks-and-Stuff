import { daysUntilTransfer } from '../rival.js';
import { mark, truckMark } from './marks.js';
import { activeLanes, allNodes, DEPOT_LIMIT, DISRUPTIONS, STEEL_PER_BEAM } from '../sim.js';
import { icon } from '../icons.js';
import { laneTarget, docketLimit } from './docket.js';
import { button, short as townName, laneLabel } from './paper.js';

function marker(id, label, x, y, short, endpoint = '') {
  return `<button type="button" class="place ${endpoint} ${id === 'crossroads' ? 'hub' : ''}" data-act="town" data-key="${id}" style="left:${x}%;top:${y}%" aria-label="Open ${label}${short ? ', ' + short.quantity + ' ' + short.cargo + ' short tomorrow' : ''}"><i></i><b>${mark(id)}${id === 'crossroads' ? 'Crossroads' : label}</b>${short ? `<em>−${short.quantity} ${short.cargo}</em>` : ''}</button>`;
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
function atlas(state, forecast, selected, baseline) {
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
      const previous = baseline?.lanes[l.id];
      const changed = baseline && (previous?.assigned !== run.assigned || previous?.quantity !== run.quantity);
      const tokens=crew.map((t,j)=>`<g transform="translate(${j*2.35} 0) scale(.12)">${truckMark(t.type)}</g>`).join('');
      return `<g class="road ${changed ? 'draft-road' : ''} ${l.cargo} ${kind} ${active ? 'selected' : ''} ${short ? 'shortage' : ''}"><path class="casing" d="${d}"/><path class="trace" style="--load:${1.5+2.5*Math.min(1,run.quantity/Math.max(1,laneTarget(l,run).target))}px" d="${d}"/>${short?`<path class="short-end" d="${d}" pathLength="100" stroke-dasharray="0 78 22 100"/>`:''}${l.cargo==='materials'?'<path class="ruled" d="'+d+'"/>':''}<g class="assigned-tokens" transform="translate(${tokenAnchor(l)})">${tokens}${state.priority===l.id?'<text font-size="3">⚑</text>':''}</g></g>`;
    })
    .join('');
  const keys = lanes
    .map(
      (l) =>
        `<path class="road-hit" d="${path(l)}" data-act="${baseline?'plan-map-route':'lane'}" data-key="${l.id}" tabindex="0" role="button" aria-pressed="${l.id === selected}" aria-label="Open ${laneLabel(l)}"/>`,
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
    // One line per short cargo, so a town short of food and materials says both.
    const pressure = gaps.map(g => `<strong>−${g.quantity} ${g.cargo}</strong>`).join('');
    const cls = ['station', n.id === 'crossroads' ? 'depot' : '',chosen?.to===n.id?'destination':''].join(' ');
    const changes = [];
    if (baseline) {
      const compare = (label,before,after) => {
        if (before!==after) changes.push(`<small class="draft-delta">${label} ${before} → ${after}</small>`);
      };
      for (const [cargo,load] of Object.entries(forecast.marketDeliveries[n.id] ?? {}))
        compare(cargo,baseline.marketDeliveries[n.id]?.[cargo] ?? 0,load);
      if (forecast.beams[n.id]) compare('beams',baseline.beams[n.id]?.delivered ?? 0,forecast.beams[n.id].delivered);
      if (n.id==='crossroads') {
        for (const cargo of Object.keys(DEPOT_LIMIT)) {
          const feeders=lanes.filter(l=>l.to===n.id && l.cargo===cargo);
          const inbound=report=>feeders.reduce((sum,l)=>sum+(report.lanes[l.id]?.quantity ?? 0),0);
          compare(cargo+' in',inbound(baseline),inbound(forecast));
        }
      }
    }
    return button(baseline?'plan-town':'town',`<b>${mark(n.id)}${townName[n.id]}</b>${pressure}${changes.join('')}`,n.id,cls,
      `style="left:${x}%;top:${y}%"`);
  }).join('');
  return `<div class="atlas"><div class="survey"><div class="map-surface">
    <svg class="roads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Freight routes">${roads}${trucks}${keys}</svg>${nodes}</div>
    </div></div>`;
}

const stockLine = (label, value) => `<div class="formline"><dt>${label}</dt><dd>${value}</dd></div>`;
const pallets = n => n + (n === 1 ? ' pallet' : ' pallets');
// Everything about one commodity sits in its own tinted box, named at the top.
const cargoBox = (cargo, inner) =>
  `<section class="cargo-box cargo-${cargo}"><h4>${cargo[0].toUpperCase() + cargo.slice(1)}</h4>${inner}</section>`;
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
  return `<div class="carry"><span class="carry-bar" role="img" aria-label="${label}">${blocks}${restBlock}</span><small>${note}</small></div>`;
}
// Each truck's load of this cargo on lanes that match. A beam counts as STEEL_PER_BEAM materials pallets.
function truckLoads(lanes, forecast, match, cargo) {
  return lanes.filter(match).flatMap(l => {
    const units = l.cargo === cargo ? 1 : l.cargo === 'beams' && cargo === 'materials' ? STEEL_PER_BEAM : 0;
    return units ? forecast.lanes[l.id].trucks.filter(t => t.loaded)
      .map(t => ({ id: t.id, pallets: t.loaded * units, to: townName[l.to] })) : [];
  });
}
const total = loads => loads.reduce((sum, load) => sum + load.pallets, 0);
// "24 carried by 2 trucks", or "13 carried by 1 truck".
const trucksCarry = loads => {
  const n = new Set(loads.map(load => load.id)).size;
  return `${total(loads)} carried by ${n} ${n === 1 ? 'truck' : 'trucks'}`;
};

// What is in storage right now, ahead of the forecast. Markets hold no stock.
export function stationNow(state, forecast, id) {
  const node = state.nodes[id];
  const cargos = id === 'crossroads' ? Object.keys(DEPOT_LIMIT) : !forecast.demand[id] ? [id === 'cedar' ? 'food' : 'materials'] : [];
  if (!cargos.length) return '';
  return `<section class="station-now"><h3>Current stock</h3><dl class="terms">${cargos.map(c =>
    `<div class="formline cargo-${c}"><dt>${c[0].toUpperCase() + c.slice(1)}</dt><dd>${pallets(node.stock[c])}</dd></div>`).join('')}</dl></section>`;
}

export function stationDetails(state,forecast,id) {
  const lanes = activeLanes(state);
  const node = state.nodes[id];
  const ready = cargo => forecast.loadingStock?.[id]?.[cargo] ?? node.stock[cargo];
  if (id === 'crossroads') {
    const outbound = lanes.filter(l=>l.from===id).reduce((v,l)=>v+forecast.lanes[l.id].quantity,0);
    const limit = forecast.disruptions.map(d=>DISRUPTIONS[d.kind].limit).find(Boolean);
    return Object.keys(DEPOT_LIMIT).map(cargo => {
      const inbound = lanes.filter(l => l.to === id && l.cargo === cargo)
        .reduce((sum, l) => sum + forecast.lanes[l.id].quantity, 0);
      const loads = truckLoads(lanes, forecast, l => l.from === id, cargo);
      const left = ready(cargo) - total(loads);
      return cargoBox(cargo, `<dl class="terms">${stockLine('Expected', pallets(ready(cargo)))}</dl>${
        carryBar(loads, ready(cargo), `${trucksCarry(loads)} · ${left} stay${inbound ? ` · ${inbound} unload after, ready for day ${forecast.day + 1}` : ''}`)}`);
    }).join('')+(forecast.shop.length?`<small>Shop · ${forecast.shop.map(t=>'No. '+t.id).join(', ')}</small>`:'')+
      `<small class="crew-count">Loading crew · ${outbound}${limit?' of '+limit:''} pallets${state.loadingDock?' · Dock +2':''}</small>`;
  }
  if (!forecast.demand[id]) {
    // Current is in storage now. Expected is what the trucks find when this dispatch loads.
    const notice = forecast.disruptions.map(d => DISRUPTIONS[d.kind]).find(d => d.supplier === id);
    const cargo = id === 'cedar' ? 'food' : 'materials';
    const loads = truckLoads(lanes, forecast, l => l.from === id, cargo);
    return cargoBox(cargo, `<dl class="terms">${stockLine('Expected', pallets(ready(cargo)))}</dl>${
      carryBar(loads, ready(cargo), `${trucksCarry(loads)} · ${ready(cargo) - total(loads)} stay at ${townName[id]}`)}`)+
      (notice ? '<strong>'+notice.name+'</strong>' : '');
  }
  // A market holds no stock: compare the order with what your trucks deliver.
  return Object.entries(forecast.demand[id]).filter(([,v])=>v).map(([c,v])=>{
    const load=forecast.marketDeliveries[id][c];
    const route=lanes.filter(l=>l.to===id && l.cargo===c).sort((a,b)=>forecast.lanes[b.id].quantity-forecast.lanes[a.id].quantity)[0];
    const why=route?docketLimit(route,forecast.lanes[route.id]):'stock';
    const rival=node.tideway?.[c];
    const account=forecast.rival?.routes.find(r=>r.market===id&&r.cargo===c);
    const remaining=account&&daysUntilTransfer(state,account);
    const streak=rival?.misses||rival?.full||0;
    const required=rival?.misses?(remaining!=null?streak+remaining:0):(rival?.opening?3:5);
    const pips=streak&&required?' <span class="streak" aria-label="'+streak+' of '+required+' days">'+'●'.repeat(Math.min(required,streak))+'○'.repeat(Math.max(0,required-streak))+'</span>':'';
    const note = load < v ? `<strong>${v-load} short · ${why==='trucks'?'truck space':why}</strong>` : 'Order covered';
    return cargoBox(c, `<dl class="terms">${stockLine('Ordered', pallets(v))}</dl>${
      carryBar(truckLoads(lanes, forecast, l => l.to === id, c), v, note, 'short')}`+
      (rival?.allotment || rival?.misses || rival?.bid?`<small>Tideway ${rival.allotment}${streak ? ' · '+(pips||streak+'d') : ''}${rival.bid?' · Trial':''}</small>`:''));
  }).join('')+(node.terms === 'paused' ? '<strong>Orders paused</strong>' : '')+(forecast.beams[id]?.ordered?`<small>Beams · ${forecast.beams[id].delivered} of ${forecast.beams[id].ordered} delivered</small>`:'')+
    state.contracts.filter(c=>c.nodeId===id && c.status==='active').map(c=>`<small>Booking due in ${c.dueDay-state.day} ${c.dueDay-state.day===1?'day':'days'}</small>`).join('');
}
export { atlas, marker, shortageAlert };
