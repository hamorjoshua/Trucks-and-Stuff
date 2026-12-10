import { allLanes, allNodes, truckLane, TRUCK_TYPES } from '../sim.js';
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
const short = {
  crossroads: 'Crossroads',
  cedar: 'Cedar',
  quarry: 'Quarry',
  steelworks: 'Steelworks',
  lakeside: 'Lakeside',
  northmarket: 'Northmarket',
  bayport: 'Bayport',
  fairhaven: 'Fairhaven',
  westbank: 'Westbank',
};
const cargoName = { food: 'Fresh food', materials: 'Materials', beams: 'Steel beams' };
const cargoIcon = { food: 'wheat', materials: 'boxes', beams: 'beam' };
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
function header(state, sound) {
  return `<header class="console"><div class="rail"><div class="brand"><img class="brand-emblem" src="${emblem}" alt=""><span>Trucks <i>&amp;</i> Stuff</span></div>
  ${button('cash', icon('coins') + `<b>${money(state.cash)}</b>`, '', 'cash', 'aria-label="Cash and daily accounts"')}
  <div class="day" aria-label="Operating day ${state.day}"><span>Day</span><b>${state.day}</b><span class="day-progress ${state.speed ? '' : 'paused'}" aria-hidden="true"></span></div></div>
  <div class="clockrow">${speeds(state.speed)}<div class="utilities">${button('rules', icon('notebook-pen') + ' Rules', '', 'rules')}${button('sound', (sound ? volume : mute).replace('<svg', '<svg aria-hidden="true"'), '', 'sound', `aria-label="Sound" aria-pressed="${sound}"`)}</div></div></header>`;
}
function nav(view, pips = {}) {
  const tabs = [
    ['map', 'Atlas', 'map'],
    ['contract', 'Letters', 'contract'],
    ['fleet', 'Fleet', 'standard'],
    ['ledger', 'Ledger', 'ledger'],
  ];
  return `<nav class="tabs" aria-label="Dispatch views">${tabs.map(([k, n, i]) => button('tab', mark(i) + n + (pips[k] ? `<span class="tab-pip ${pips[k] === 'stop' ? 'stop' : ''}" aria-label="${typeof pips[k] === 'number' ? pips[k] + ' unread' : pips[k] === 'stop' ? 'Needs attention' : 'New activity'}">${typeof pips[k] === 'number' ? pips[k] : ''}</span>` : ''), k, 'tab', `aria-current="${k === view ? 'page' : 'false'}"`)).join('')}</nav>`;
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
function row(truck, state, action = 'truck', load) {
  const lane = allLanes.find((l) => l.id === truckLane(state, truck.id));
  return button(
    action,
    `<span class="unit">${truckArt(truck.type)}<b>${no(truck.id)}</b></span>
    <span class="assignment"><strong>${lane ? short[lane.from] + ' → ' + short[lane.to] : 'Idle reserve'}</strong><small>${TRUCK_TYPES[truck.type].label}${lane ? ' · ' + cargoName[lane.cargo] : ''}</small>${load ? `<span class="fleet-load"><span style="width:${100 * load.loaded / Math.max(1, load.capacity)}%"></span></span><small>${load.loaded}/${load.capacity} loaded</small>` : ''}</span>
    <span class="mileage"><b>${number(wearKm(truck))}</b>
    <span class="wear-track" aria-hidden="true"><i style="width:${Math.min(100, wearKm(truck) / 80)}%"></i><em></em><em></em><em></em></span>
    ${wear(truck)}</span>`,
    truck.id,
    'roster-row',
    `aria-label="Assign truck ${truck.id}, ${TRUCK_TYPES[truck.type].label}, ${lane ? laneLabel(lane) : 'idle'}, ${number(wearKm(truck))} kilometres since overhaul, ${condition(truck)}"`,
  );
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
  laneLabel,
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
