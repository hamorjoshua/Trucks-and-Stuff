import { seasonDial } from './office.js';
import { daysUntilTransfer } from '../rival.js';
import { mark } from './marks.js';
import { activeLanes, allNodes, allLanes, DEPOT_LIMIT, DISRUPTIONS, CONDITIONS } from '../sim.js';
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
  'cedar-crossroads': 'C22 32 40 29 45 46',
  'bayport-crossroads': 'C24 62 34 61 45 46',
  'steelworks-crossroads': 'C74 28 52 30 45 46',
  'crossroads-northmarket-food': 'C54 38 67 46 82 44',
  'crossroads-northmarket-materials': 'C54 43 68 51 82 44',
  'crossroads-lakeside-food': 'C43 54 40 61 49 79',
  'crossroads-lakeside-materials': 'C50 54 46 64 49 79',
  'cedar-lakeside': 'C25 40 18 66 49 79',
  'steelworks-northmarket': 'C81 28 87 31 82 44',
  'steelworks-lakeside': 'C96 37 89 65 49 79',
  'quarry-lakeside': 'Q73 66 49 79',
  'cedar-fairhaven': 'Q31 13 45 15',
  'crossroads-westbank-materials': 'Q30 41 14 46',
};
function path(lane) {
  return 'M' + points[lane.from].join(' ') + ' ' + bends[lane.id];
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
      const tokens=crew.map((t,j)=>`<g transform="translate(${j*2.35} 0) scale(.12)">${mark(t.type).replace('<svg ','<svg width="24" height="24" ')}</g>`).join('');
      return `<g class="road ${changed ? 'draft-road' : ''} ${l.cargo} ${kind} ${active ? 'selected' : ''} ${short ? 'shortage' : ''}"><path class="casing" d="${d}"/><path class="trace" style="--load:${1.5+2.5*Math.min(1,run.quantity/Math.max(1,laneTarget(l,run).target))}px" d="${d}"/>${short?`<path class="short-end" d="${d}" pathLength="100" stroke-dasharray="0 78 22 100"/>`:''}${l.cargo==='materials'?'<path class="ruled" d="'+d+'"/>':''}<g class="assigned-tokens"><animateMotion dur="1s" repeatCount="indefinite" keyPoints=".45;.45" keyTimes="0;1" calcMode="linear" path="${d}"/>${tokens}${state.priority===l.id?'<text font-size="3">⚑</text>':''}</g></g>`;
    })
    .join('');
  const keys = lanes
    .map(
      (l) =>
        `<path class="road-hit" d="${path(l)}" data-act="lane" data-key="${l.id}" tabindex="0" role="button" aria-pressed="${l.id === selected}" aria-label="Open ${laneLabel(l)}"/>`,
    )
    .join('');
  const trucks = lanes.flatMap((l, i) => forecast.lanes[l.id].trucks.filter(t => t.loaded).map((t, j) =>
    `<g class="moving-lorry" opacity="${t.loaded < t.capacity ? .68 : 1}"><title>No. ${t.id} · ${t.type} · ${t.loaded}/${t.capacity}</title>
      <animateMotion dur="18s" begin="-${2 + i * 1.7 + j * 1.8}s" repeatCount="indefinite" keyPoints="0;1;1;0" keyTimes="0;.47;.53;1" calcMode="linear" rotate="auto" path="${path(l)}"/>
      <animate attributeName="opacity" values="${t.loaded < t.capacity ? .75 : 1};${t.loaded < t.capacity ? .75 : 1};.35;.35" keyTimes="0;.47;.53;1" dur="18s" begin="-${2 + i * 1.7 + j * 1.8}s" repeatCount="indefinite"/>
      <g transform="translate(-2 -1) scale(.18)">${mark(t.type).replace('<svg ', '<svg width="24" height="16" ')}</g></g>`)).join('');
  const ghosts = allLanes.filter(l=>!state.nodes[l.to] || !state.nodes[l.from]).map(l=>`<path class="future-road" d="${path(l)}"/>`).join('');
  const plaque = n => {
    const node = state.nodes[n.id];
    if (!node) {
      const g=state.growth??{};
      const ratio=n.id==='fairhaven'?Math.min(state.day/8,state.cash/4200):n.id==='quarry'?Math.min((g.mill??0)/230,(g.lakeService??0)/3):Math.min((g.regional??0)/620,state.nodes.lakeside.reputation/65);
      return '<progress aria-label="Opening progress" max="1" value="'+Math.min(1,ratio)+'"></progress>';
    }
    if (n.id === 'crossroads') {
      const outbound = lanes.filter(l=>l.from===n.id).reduce((v,l)=>v+forecast.lanes[l.id].quantity,0);
      const limit = forecast.disruptions.map(d=>DISRUPTIONS[d.kind].limit).find(Boolean);
      return Object.entries(DEPOT_LIMIT).map(([cargo, max]) => {
        const inbound = lanes.filter(l => l.to === n.id && l.cargo === cargo)
          .reduce((sum, l) => sum + forecast.lanes[l.id].quantity, 0);
        const shipped = lanes.filter(l => l.from === n.id && l.cargo === cargo)
          .reduce((sum, l) => sum + forecast.lanes[l.id].quantity, 0);
        const kept = node.stock[cargo] - shipped;
        return `<span class="bin-row"><small>${cargo} ${node.stock[cargo]}/${max}</small><i>+${inbound} in</i></span>
          <span class="bin-meter" aria-label="After dispatch, ${kept} stored and ${inbound} arriving">
          <i style="width:${100*kept/max}%"></i><i style="width:${100*inbound/max}%"></i></span>`;
      }).join('')+(forecast.shop.length?`<small>Shop · ${forecast.shop.map(t=>'#'+t.id).join(', ')}</small>`:'')+`<small class="crew-count">Crew · ${outbound}${limit?'/'+limit:' loaded'}${state.loadingDock?' · Dock +2':''}</small>`;
    }
    if (!forecast.demand[n.id]) {
      const notice = forecast.disruptions.map(d => DISRUPTIONS[d.kind]).find(d => d.supplier === n.id);
      const cargo = n.id === 'cedar' ? 'food' : 'materials';
      return `<small>${node.stock[cargo]} ${cargo} ready</small>`+
        (notice ? '<strong>'+notice.name+'</strong>' : '');
    }
    return Object.entries(forecast.demand[n.id]).filter(([,v])=>v).map(([c,v])=>{
      const load=forecast.marketDeliveries[n.id][c];
      const route=lanes.filter(l=>l.to===n.id && l.cargo===c).sort((a,b)=>forecast.lanes[b.id].quantity-forecast.lanes[a.id].quantity)[0];
      const why=route?docketLimit(route,forecast.lanes[route.id]):'stock';
      const rival=node.tideway?.[c];
      const account=forecast.rival?.routes.find(r=>r.market===n.id&&r.cargo===c);
      const remaining=account&&daysUntilTransfer(state,account);
      const streak=rival?.misses||rival?.full||0;
      const required=rival?.misses?(remaining!=null?streak+remaining:0):(rival?.opening?3:5);
      const pips=streak&&required?' <span class="streak" aria-label="'+streak+' of '+required+' days">'+'●'.repeat(Math.min(required,streak))+'○'.repeat(Math.max(0,required-streak))+'</span>':'';
      const total = v + (account?.booked ?? 0);
      const share = (account?.booked ?? 0)/total;
      return `<small>${c} ${load}/${v}${baseline && (baseline.marketDeliveries[n.id]?.[c]??0)!==load?' <em class="draft-delta">'+(load>(baseline.marketDeliveries[n.id]?.[c]??0)?'+':'')+(load-(baseline.marketDeliveries[n.id]?.[c]??0))+'</em>':''}</small><span class="market-meter" aria-label="${load} of ${v} ordered, ${account?.booked??0} booked with Tideway"><i style="width:${100*Math.min(load,v)/total}%"></i><i style="width:${100*share}%"></i></span>`+
        (load<v?`<strong>−${v-load} · ${why==='trucks'?'truck space':why}</strong>`:'')+
        (rival?.allotment || rival?.misses || rival?.bid?`<small>Tideway ${rival.allotment}${streak ? ' · '+(pips||streak+'d') : ''}${rival.bid?' · Trial':''}</small>`:'');
    }).join('')+(node.terms === 'paused' ? '<strong>Orders paused</strong>' : '')+(forecast.beams[n.id]?.ordered?`<small>⚑ ${forecast.beams[n.id].delivered}/${forecast.beams[n.id].ordered} beams</small>`:'')+
      state.contracts.filter(c=>c.nodeId===n.id && c.status==='active').map(c=>`<small>Due in ${c.dueDay-state.day}d</small>`).join('');
  };
  const nodes = allNodes.map(n=>{
    const [x,y]=points[n.id], open=Boolean(state.nodes[n.id]);
    const ring=forecast.demand[n.id]?`<span class="confidence" style="--fill:${state.nodes[n.id].reputation}%" aria-label="Confidence ${state.nodes[n.id].reputation}"></span>`:'';
    return button(open?'town':'goals',`<b>${ring}${mark(n.id)}${townName[n.id]}</b>${plaque(n)}`,n.id,
      'station '+(open?'':'future ')+(n.id==='crossroads'?'depot ':'')+(chosen?.to===n.id?'destination':''),
      `style="left:${x}%;top:${y}%"`);
  }).join('');
  const gaps = forecast.shortage.map(g => button('focus-gap',
    townName[g.nodeId]+' · −'+g.quantity+' '+g.cargo,g.nodeId+'/'+g.cargo,'alert-chip')).join('');
  return `<div class="atlas">${gaps ? '<div class="gap-strip">'+gaps+'</div>' : ''}<div class="survey"><div class="map-surface"><svg class="roads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Freight routes">${ghosts}${roads}${trucks}${keys}</svg>${nodes}</div>
    </div><div class="map-key">${button('zoom','±','','map-zoom','aria-label="Toggle map zoom"')}<span>━ Food</span><span>═ Materials</span><span>╋ Beams</span><span>${state.day>=15?seasonDial(state.day):''} ${icon(CONDITIONS[forecast.weather].icon)} ${CONDITIONS[forecast.weather].name}</span></div></div>`;
}
export { atlas, marker, shortageAlert };
