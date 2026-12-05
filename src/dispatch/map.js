import { mark } from './marks.js';
import { activeLanes, allNodes, CONDITIONS } from '../sim.js';
import { icon } from '../icons.js';
import { laneLabel } from './paper.js';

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
  lakeside: [44, 70],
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
  'crossroads-lakeside-food': 'C43 54 40 61 44 70',
  'crossroads-lakeside-materials': 'C50 54 46 64 44 70',
  'cedar-lakeside': 'C25 40 18 66 44 70',
  'steelworks-northmarket': 'C81 28 87 31 82 44',
  'steelworks-lakeside': 'C96 37 89 65 44 70',
  'quarry-lakeside': 'Q73 66 44 70',
  'cedar-fairhaven': 'Q31 13 45 15',
  'crossroads-westbank-materials': 'Q30 41 14 46',
};
function path(lane) {
  return 'M' + points[lane.from].join(' ') + ' ' + bends[lane.id];
}
function nextGap(forecast, selected) {
  const index = forecast.shortage.findIndex(gap => gap.nodeId === selected?.to && gap.cargo === selected?.cargo);
  return forecast.shortage[index + 1] ?? forecast.shortage[0];
}
function shortageLane(state, forecast, selected) {
  const gap = nextGap(forecast, activeLanes(state).find(l => l.id === selected));
  if (!gap) return null;
  const routes = activeLanes(state).filter((l) => l.to === gap.nodeId && l.cargo === gap.cargo);
  return routes.find((l) => forecast.lanes[l.id].blocked !== 'closed') ?? routes[0];
}
function atlas(state, forecast, selected) {
  const lanes = activeLanes(state).sort((a, b) => Number(a.id === selected) - Number(b.id === selected));
  const chosen = lanes.find((l) => l.id === selected);
  const troubled = chosen && (forecast.lanes[chosen.id].blocked === 'closed' || forecast.shortage.some((s) => s.nodeId === chosen.to && s.cargo === chosen.cargo));
  const endpoint = troubled ? 'endpoint troubled' : 'endpoint';
  const roads = lanes
    .map((l) => {
      const active = l.id === selected;
      const run = forecast.lanes[l.id];
      const kind = run.blocked === 'closed' ? 'closed' : run.dispatched ? 'running' : 'reserve';
      const short = forecast.shortage.some((s) => s.nodeId === l.to && s.cargo === l.cargo);
      const d = path(l);
      return `<g class="road ${kind} ${active ? 'selected' : ''} ${short ? 'shortage' : ''}"><path class="casing" d="${d}"/><path class="trace" d="${d}"/></g>`;
    })
    .join('');
  const keys = lanes
    .map(
      (l) =>
        `<path class="road-hit" d="${path(l)}" data-act="lane" data-key="${l.id}" tabindex="0" role="button" aria-pressed="${l.id === selected}" aria-label="Open ${laneLabel(l)}"/>`,
    )
    .join('');
  const trucks = lanes
    .filter((l) => forecast.lanes[l.id].dispatched)
    .map(
      (l, i) =>
        `<g class="moving-lorry"><animateMotion dur="18s" begin="-${2 + i * 2.6}s" repeatCount="indefinite" rotate="auto" path="${path(l)}"/>
          <g transform="scale(1.2)"><rect x="-1.6" y="-.8" width="2.1" height="1.55" rx=".18"/><path d="M.66 -.7h.76l.54 .46v.87H.66Z"/><path class="windscreen" d="M1 -.47h.31l.24 .23h-.55Z"/></g>
        </g>`,
    )
    .join('');
  const nodes = allNodes
    .filter((n) => state.nodes[n.id])
    .map((n) => {
      const [x, y] = points[n.id];
      const short = forecast.shortage.find((s) => s.nodeId === n.id);
      return marker(n.id, n.name, x, y, short, (n.id === chosen?.from || n.id === chosen?.to) ? endpoint : '');
    })
    .join('');
  const gaps = forecast.shortage;
  const next = nextGap(forecast, chosen);
  return `<div class="atlas"><div class="survey"><svg class="roads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Freight routes"><g>${roads}</g>${trucks}${keys}</svg>${nodes}
      ${gaps.length ? shortageAlert(gaps.length, allNodes.find((n) => n.id === next.nodeId).name + ' · ' + next.cargo) : ''}
    </div><div class="map-key"><span><i></i> Hauling</span><span><i></i> Standby</span><span class="closed-key"><i></i> Closed</span><span>${icon(CONDITIONS[forecast.weather].icon)} ${CONDITIONS[forecast.weather].name}</span></div></div>`;
}
export { atlas, marker, shortageAlert, shortageLane };
