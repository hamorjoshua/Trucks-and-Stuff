import { mark } from './marks.js';
import { allLanes, allNodes, CONDITIONS } from '../sim.js';
import { icon } from '../icons.js';
import { button, laneLabel, short as shortName } from './paper.js';
import { depotFacts, goalProgress, goals, marketFacts, supplierFacts } from './board.js';
import { laneTarget } from './docket.js';
import { gapKey } from './alerts.js';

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
function lorry(type, load) {
  const body = type === 'flatbed'
    ? '<path d="M-1.9 .48H.17V.82H-1.9Z"/><path class="beam-load" d="M-1.75 .2H.05"/>'
    : '<rect x="-1.85" y="-.82" width="2.05" height="1.64" rx=".12"/>';
  return `<g class="${load}" transform="scale(1.2)">${body}
    <path d="M.34 -.75H1.2L1.4 -.54H1.72Q1.9 -.54 1.9 -.36V.36Q1.9 .54 1.72 .54H1.4L1.2 .75H.34Z"/>
    ${type === 'refrigerated' ? '<path class="cold-mark" d="M-1.3 0h.9m-.45-.55v1.1m-.32-.88.64.66m-.64 0 .64-.66"/>' : ''}
  </g>`;
}

function routeTokens(state, report, lanes) {
  return lanes.flatMap(lane => {
    const ids = state.lanes[lane.id]?.ids ?? [];
    return ids.map((id, i) => {
      const truck = state.fleet.find(unit => unit.id === id);
      const fraction = .20 + i * .52 / Math.max(1, ids.length - 1);
      return `<g class="route-token moving-lorry ${truck.shopDays ? 'out-of-service' : ''}" data-row="token-${id}"
        data-track="${lane.id}" data-fraction="${fraction}">
        <title>No. ${id} · ${truck.type}${truck.shopDays ? ' · ' + truck.shopJob : ''}</title>${lorry(truck.type, 'assigned-body')}</g>`;
    });
  }).join('') + (report.shop ?? []).map((entry, index) =>
    `<g class="route-token moving-lorry workshop-token" transform="translate(${38 + index % 4 * 3} ${42 - Math.floor(index / 4) * 3})" data-row="shop-${entry.id}">
      <title>No. ${entry.id} · ${entry.job}</title>${lorry(entry.type, 'shop-body')}</g>`).join('') + lanes.flatMap(lane => (report.lanes[lane.id]?.trucks ?? []).filter(truck => truck.loaded)
    .map((truck, i) => `<g class="moving-lorry convoy" data-row="moving-${truck.id}"
      data-track="${lane.id}" data-convoy="${i * .09}">
      ${lorry(truck.type, truck.loaded < truck.capacity ? 'part-loaded' : lane.cargo === 'beams' ? 'with-beam' : 'loaded')}
    </g>`)).join('');
}

const roadGeometry = new WeakMap();

export function positionTrucks(svg, progress, motion, refresh) {
  if (refresh || !roadGeometry.has(svg)) {
    const paths = new Map([...svg.querySelectorAll('[data-path]')].map(road =>
      [road.getAttribute('data-path'), { road, length: road.getTotalLength() }]));
    const trucks = [...svg.querySelectorAll('[data-track]')].map(token => {
      const geometry = paths.get(token.getAttribute('data-track'));
      return { token, ...geometry, fraction: token.getAttribute('data-fraction'),
        offset: Number(token.getAttribute('data-convoy')) };
    });
    roadGeometry.set(svg, trucks);
  }
  for (const { token, road, length, fraction, offset } of roadGeometry.get(svg)) {
    if (fraction === null ? !motion : !refresh) continue;
    const travel = fraction === null ? (progress - offset + 1) % 1 : Number(fraction);
    const at = fraction === null ? (travel < .5 ? travel * 2 : (1 - travel) * 2) : travel;
    const position = road.getPointAtLength(length * at);
    const front = road.getPointAtLength(Math.min(length, length * at + .2));
    const behind = road.getPointAtLength(Math.max(0, length * at - .2));
    const angle = Math.atan2(front.y - behind.y, front.x - behind.x) * 180 / Math.PI;
    token.setAttribute('transform', `translate(${position.x} ${position.y}) rotate(${angle + (fraction === null && travel >= .5 ? 180 : 0)})`);
    if (fraction === null) token.classList.toggle('empty-return', travel >= .5);
  }
}

function plaque(state, report, node, options) {
  const { chosen, orders, opening, baseline } = options;
  const [x, y] = points[node.id];
  const isOpen = Boolean(state.nodes[node.id]);
  const confidence = state.nodes[node.id]?.reputation;
  const description = opening ? `${Math.round(goalProgress(opening))}% toward opening` : node.kind === 'market' ? `Confidence ${confidence}/100` : '';
  const body = !isOpen ? '' : node.id === 'crossroads' ? depotFacts(state, report) :
    node.kind === 'market' ? marketFacts(state, report, node.id, orders) : supplierFacts(state, report, node.id);
  const affected = baseline && (JSON.stringify(baseline.report.marketDeliveries[node.id]) !== JSON.stringify(report.marketDeliveries[node.id]) ||
    (node.id === 'crossroads' && JSON.stringify(baseline.report.depot) !== JSON.stringify(report.depot)));
  const endpoint = isOpen && (node.id === chosen?.from || node.id === chosen?.to);
  const tally = options.tallies?.[node.id];
  return button(isOpen ? 'town' : 'goal',
    `<span class="place-pin" style="--confidence:${isOpen && node.kind !== 'market' ? 100 : opening ? goalProgress(opening) : confidence}%"></span>
      <span class="place-card"><span class="place-label">${mark(node.id)}${shortName[node.id]}${affected ? '<sup aria-label="Changed in draft">✦</sup>' : ''}</span>
      ${body}${tally ? `<span class="delivery-tally">${tally}</span>` : ''}</span>`,
    node.id, `board-place ${node.id} ${isOpen ? '' : 'future'} ${endpoint ? 'endpoint' : ''} ${affected ? 'draft-changed' : ''}`,
    `style="left:${x}%;top:${y}%" ${description ? `title="${description}"` : ''}`);
}

export function atlas(state, report, selected, options = {}) {
  const lanes = [...allLanes].sort((a, b) => Number(a.id === selected) - Number(b.id === selected));
  const chosen = lanes.find(lane => lane.id === selected);
  const roads = lanes.map(lane => {
    const run = report.lanes[lane.id];
    const target = run ? laneTarget(lane, run) : null;
    const kind = !run ? 'future' : run.blocked === 'closed' ? 'closed' : run.dispatched ? 'running' : 'reserve';
    const changed = options.baseline && (run?.quantity !== options.baseline.report.lanes[lane.id]?.quantity ||
      state.lanes[lane.id]?.ids.join() !== options.baseline.state.lanes[lane.id]?.ids.join());
    const d = path(lane);
    const width = target ? 1.5 + Math.min(1, run.quantity / Math.max(1, target.target ?? run.remaining)) * 2 : 1;
    return `<g data-row="${lane.id}" class="road ${kind} ${lane.cargo} ${lane.id === selected ? 'selected' : ''} ${changed ? 'draft-changed' : ''}" style="--load-width:${width}px">
      <path class="casing" d="${d}"/><path class="trace" data-path="${lane.id}" d="${d}"/>
      ${lane.cargo === 'materials' ? `<path class="ruled" d="${d}"/>` : ''}
      ${run && report.shortage.some(gap => gap.nodeId === lane.to && gap.cargo === lane.cargo) ? `<path class="short-end" d="${d}" pathLength="100"/>` : ''}
      ${state.priority === lane.id ? `<path class="first-dispatch" d="${d}"/>` : ''}</g>`;
  }).join('');
  const keys = lanes.filter(lane => report.lanes[lane.id]).map(lane =>
    `<path class="road-hit" d="${path(lane)}" data-act="lane" data-key="${lane.id}" tabindex="0" role="button" aria-pressed="${lane.id === selected}" aria-label="Open ${laneLabel(lane)}"/>`).join('');
  const openings = goals(state);
  const nodes = allNodes.map(node => plaque(state, report, node, { ...options, chosen, opening: openings.find(goal => goal.id === node.id) })).join('');
  const alerts = report.shortage.map(gap => button('gap', `${icon('circle-alert')}${shortName[gap.nodeId]} ${gap.cargo} −${gap.quantity}`,
    gapKey(gap), 'alert-chip', `aria-pressed="${gapKey(gap) === options.alertKey}"`)).join('');
  return `<div class="atlas"><div class="survey">
    <svg class="roads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Freight routes">
      <g>${roads}</g><g aria-hidden="true">${routeTokens(state, report, lanes)}</g><g>${keys}</g>
    </svg>${nodes}</div>
    ${alerts ? `<div class="alert-stack" aria-label="Tomorrow's shortages">${alerts}</div>` : ''}
    <div class="map-key"><span class="key-food"><i></i> Food</span><span class="key-materials"><i></i> Materials</span><span class="key-beams"><i></i> Beams</span>
    <span class="closed-key"><i></i> Closed</span><span>${icon(CONDITIONS[report.weather].icon)} ${CONDITIONS[report.weather].name}</span></div></div>`;
}
export { marker, shortageAlert };
