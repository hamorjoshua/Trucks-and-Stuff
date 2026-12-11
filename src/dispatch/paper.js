import { allLanes, allNodes, truckLane, TRUCK_TYPES, MAP, CARGOS, cargoWord } from '../sim.js';
import { condition, wearKm, WEAR_RISK, WEAR_WARNING } from '../upkeep.js';
import { icon } from '../icons.js';
import { mark } from './marks.js';
import { engraving } from '../art.js';
import emblem from '../art/print/dispatch-emblem.svg';
import volume from 'lucide-static/icons/volume-2.svg?raw';
import mute from 'lucide-static/icons/volume-x.svg?raw';

const number = (n) => n.toLocaleString('en-US');
const money = (n) => (n < 0 ? '−' : '') + '$' + number(Math.abs(n));
const no = (n) => String(n).padStart(2, '0');
const names = Object.fromEntries(allNodes.map((n) => [n.id, n.name]));
// Short place names, falling back to the full name for any place the map leaves out.
const short = new Proxy({ ...(MAP.short ?? {}) }, { get: (t, id) => t[id] ?? names[id] });
// Cargo labels come from CARGOS, so a cargo a region adds is named everywhere without more lists.
const fromCargos = (field) => new Proxy({}, { get: (_, id) => CARGOS[id]?.[field] });
const cargoName = fromCargos('name');
const cargoIcon = fromCargos('icon');
// Units: pallets unless the cargo says otherwise (beams count in beams).
const unitShort = (cargo) => CARGOS[cargo]?.unit?.short ?? 'plt';
const unitWord = (cargo, n) => CARGOS[cargo]?.unit ? (n === 1 ? CARGOS[cargo].unit.one : CARGOS[cargo].unit.many) : (n === 1 ? 'pallet' : 'pallets');
// Each road has one name, shared by every cargo that runs on it (see src/maps).
const ROAD_NAMES = MAP.roadNames ?? {};
const roadName = (l) => ROAD_NAMES[l.from + '-' + l.to] ?? names[l.from] + ' → ' + names[l.to];
const laneLabel = (l) => names[l.from] + ' → ' + names[l.to] + ', ' + cargoName[l.cargo];
function button(action, content, key = '', cls = '', attrs = '') {
  const attrKey = String(key).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  return `<button type="button" class="${cls}" data-act="${action}" data-key="${attrKey}" ${attrs}>${content}</button>`;
}
const closeButton = (action = 'close') =>
  button(action, icon('x'), '', 'square close', 'aria-label="Close panel"');
function speeds(rate) {
  return `<div class="speeds" role="group" aria-label="Operating speed">${[0, 1, 4, 10].map((s) => button('speed', s ? s + '×' : icon('pause'), s, 'speed', `aria-label="${s ? 'Run at ' + s + '×' : 'Pause'}" aria-pressed="${rate === s}"`)).join('')}${button('step', icon('skip-forward'), '', 'speed', 'aria-label="Advance one day"')}</div>`;
}
// Tomorrow's forecast profit sits beside the cash: green with + for a gain, red with − for a loss.
function cashDelta(profit) {
  if (profit == null) return '';
  const n = Math.round(profit);
  return `<small class="cash-delta ${n < 0 ? 'down' : 'up'}">${n < 0 ? '−' : '+'}$${number(Math.abs(n))}</small>`;
}
function header(state, sound, forecast) {
  return `<header class="console"><div class="rail"><div class="brand"><img class="brand-emblem" src="${emblem}" alt=""><span>Trucks <i>&amp;</i> Stuff</span></div>
  ${button('cash', icon('coins') + `<b>${money(state.cash)}</b>` + cashDelta(forecast?.profit), '', 'cash', `aria-label="Cash ${money(state.cash)}${forecast ? ', tomorrow ' + (forecast.profit < 0 ? 'minus ' : 'plus ') + money(Math.abs(Math.round(forecast.profit))) : ''}. Daily accounts"`)}
  <div class="day" aria-label="Operating day ${state.day}"><span>Day</span><b>${state.day}</b></div></div>
  <div class="clockrow">${speeds(state.speed)}<div class="utilities">${button('rules', icon('notebook-pen') + ' Rules', '', 'rules')}${button('sound', (sound ? volume : mute).replace('<svg', '<svg aria-hidden="true"'), '', 'sound', `aria-label="Sound" aria-pressed="${sound}"`)}</div></div></header>`;
}
function nav(view,state,contracts,letters) {
  const tabs = [
    ['map', 'Atlas', 'map'],
    ['contract', 'Letters', 'contract'],
    ['fleet', 'Fleet', 'standard'],
    ['ledger', 'Ledger', 'ledger'],
  ];
  const unread = letters.filter(letter => !state.readLetters?.includes(letter.id) &&
    (letter.order ? letter.order.status==='open' : letter.note !== 'Filed agreement')).length;
  const flags = {};
  if (unread) flags.contract = [unread, unread+' unread letters', 'notice'];
  if (contracts.some(c => c.outlook !== 'On track')) flags.contract = [unread || '!', 'Contract at risk', 'stop'];
  if (state.fleet.some(t => t.shopJob==='breakdown repair' && t.shopDays || wearKm(t)>=WEAR_RISK))
    flags.fleet = ['!', 'Truck needs attention', 'stop'];
  if (state.awayUnread) flags.ledger = ['•', 'New away report', 'notice'];
  return '<nav class="tabs" aria-label="Dispatch views">'+tabs.map(([key,name,glyph]) => {
    const flag = flags[key];
    const pip = flag ? '<span class="tab-pip '+flag[2]+'" aria-label="'+flag[1]+'">'+flag[0]+'</span>' : '';
    return button('tab', mark(glyph)+name+pip, key, 'tab', 'aria-current="'+(key===view?'page':'false')+'"');
  }).join('')+'</nav>';
}
function truckArt(type, cls = '') {
  return engraving(type, 'truck-art ' + cls);
}
function wear(truck) {
  if (truck.shopDays) return `<span class="wear in-shop">${icon('wrench')}In shop</span>`;
  const km = wearKm(truck);
  const cls = km >= WEAR_RISK ? 'risk' : km >= WEAR_WARNING ? 'warning' : 'good';
  const label = { good: 'Sound', warning: 'Warning', risk: 'Risk' };
  return `<span class="wear ${cls}"><i></i>${label[cls]}</span>`;
}
// One truck, one fixed cadence: art and number | route, body, a third line that is always there
// (load, shop, or a suggestion) | wear in km over its bar. Wear turns amber at 15% risk, red at 35%.
// A truck row. On route sheets (action 'unassign-truck') the row opens the fleet screen with this
// truck marked, and 'To Reserve' is its own button; elsewhere the row runs the given action.
function row(truck, state, action = 'truck', forecast, suggestion, cls = '') {
  const routeRow = action === 'unassign-truck';
  const lane = allLanes.find((l) => l.id === truckLane(state, truck.id));
  const load = lane && forecast?.lanes[lane.id]?.trucks.find(t=>t.id===truck.id);
  const km = wearKm(truck);
  const risk = km >= 7000 ? 'wear-high' : km >= WEAR_RISK ? 'wear-risk' : '';
  const slot = truck.shopDays ? `<em class="tag shop">${icon('wrench')}In shop</em>` :
    (load ? `<em class="load-chip${load.loaded < load.capacity ? ' partial' : ''}">${load.loaded}/${load.capacity} ${unitShort(lane.cargo)}</em>` : '') +
    (suggestion ? `<em class="tag hint">${suggestion}</em>` : '') || (!lane ? '<small>Idle reserve</small>' : '');
  const entry = button(
    routeRow ? 'fleet-truck' : action,
    `<span class="unit">${truckArt(truck.type)}<b>${no(truck.id)}</b></span>
    <span class="assignment"><strong>${lane ? short[lane.from] + ' → ' + short[lane.to] : 'Reserve'}</strong><small>${TRUCK_TYPES[truck.type].label}${lane ? ' · ' + cargoName[lane.cargo] : ''}</small><span class="slot">${slot}</span></span>
    <span class="mileage ${risk}"><b>${number(km)} km</b><span class="wear-track"><i style="left:${Math.min(100,km/70)}%"></i></span></span>`,
    truck.id,
    'roster-row' + (cls ? ' ' + cls : ''),
    routeRow ? `aria-label="Show No. ${no(truck.id)} in the fleet"` :
    `aria-label="Assign truck ${truck.id}, ${TRUCK_TYPES[truck.type].label}, ${lane ? laneLabel(lane) : 'idle'}, ${number(km)} kilometres, ${condition(truck)}"`,
  );
  return routeRow
    ? `<div class="roster-item">${entry}${button('unassign-truck', 'To Reserve', truck.id, 'to-reserve', `aria-label="Remove No. ${no(truck.id)} from ${roadName(lane)} to Reserve"`)}</div>`
    : entry;
}
function stamp(signed, day, disabled = false) {
  return signed
    ? `<div class="impression" role="status"><b>Accepted</b><span>Dispatch · Day ${day}</span></div>`
    : button('sign', 'Accept', '', 'stamp', disabled ? 'disabled' : '');
}
export {
  number,
  money,
  no,
  names,
  short,
  cargoName,
  cargoIcon,
  unitShort,
  cargoWord,
  unitWord,
  laneLabel,
  roadName,
  button,
  closeButton,
  speeds,
  header,
  nav,
  truckArt,
  wear,
  row,
  stamp,
};
