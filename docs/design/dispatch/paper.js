import { allLanes, allNodes, truckLane, TRUCK_TYPES } from '../../../src/sim.js';
import { condition, wearKm, WEAR_RISK, WEAR_WARNING } from '../../../src/upkeep.js';
import { icon } from '../../../src/icons.js';
import van from './assets/van.webp';
import flatbed from './assets/flatbed.webp';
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
  return `<button type="button" class="${cls}" data-act="${action}" data-key="${key}" ${attrs}>${content}</button>`;
}
function wheel() {
  return `<i class="wings" aria-hidden="true"><b>✥</b></i>`;
}
const closeButton = (action = 'close') => button(action, icon('x'), '', 'square close', 'aria-label="Close panel"');
function speeds(rate) {
  return `<div class="speeds" role="group" aria-label="Operating speed">${[0, 1, 4, 10].map((s) => button('speed', s ? s + '×' : icon('pause'), s, 'speed', `aria-label="${s ? 'Run at ' + s + '×' : 'Pause'}" aria-pressed="${rate === s}"`)).join('')}${button('step', icon('skip-forward'), '', 'speed', 'aria-label="Advance one day"')}</div>`;
}
function header(state, sound) {
  return `<header class="console"><div class="rail"><div class="brand">${wheel()}<span>Trucks <i>&amp;</i> Stuff</span></div>
  ${button('cash', icon('coins') + `<b>${money(state.cash)}</b>`, '', 'cash', 'aria-label="Cash and daily accounts"')}
  <div class="day" aria-label="Operating day ${state.day}"><span>Day</span><b>${state.day}</b></div></div>
  <div class="clockrow">${speeds(state.speed)}<div class="utilities">${button('rules', icon('notebook-pen') + ' Rules', '', 'rules')}${button('sound', (sound ? volume : mute).replace('<svg', '<svg aria-hidden="true"'), '', 'sound', `aria-label="Sound" aria-pressed="${sound}"`)}</div></div></header>`;
}
function nav(view) {
  const tabs = [
    ['map', 'Network', 'network'],
    ['contract', 'Contracts', 'clipboard-list'],
    ['fleet', 'Fleet', 'truck'],
    ['ledger', 'Ledger', 'notebook-pen'],
  ];
  return `<nav class="tabs" aria-label="Dispatch views">${tabs.map(([k, n, i]) => button('tab', icon(i) + n, k, 'tab', `aria-current="${k === view ? 'page' : 'false'}"`)).join('')}</nav>`;
}
function truckArt(type, cls = '') {
  return `<img class="truck-art ${cls}" src="${type === 'flatbed' ? flatbed : van}" alt="">`;
}
function wear(truck) {
  const status = condition(truck);
  const cls =
    truck.shopDays || wearKm(truck) >= WEAR_RISK ? 'risk' : wearKm(truck) >= WEAR_WARNING ? 'warning' : 'good';
  return `<span class="wear ${cls}"><i></i>${truck.shopDays ? 'In shop' : cls === 'good' ? 'Sound' : cls === 'risk' ? 'Risk' : 'Warning'}</span>`;
}
function row(truck, state, action = 'truck') {
  const lane = allLanes.find((l) => l.id === truckLane(state, truck.id));
  return button(
    action,
    `<span class="unit">${truckArt(truck.type)}<b>${no(truck.id)}</b></span>
    <span class="assignment"><strong>${lane ? short[lane.from] + ' → ' + short[lane.to] : 'Idle reserve'}</strong><small>${TRUCK_TYPES[truck.type].label}${lane ? ' · ' + cargoName[lane.cargo] : ''}</small></span>
    <span class="mileage"><b>${number(truck.odometer ?? wearKm(truck))}</b>${wear(truck)}</span>`,
    truck.id,
    'roster-row',
    `aria-label="Assign truck ${truck.id}, ${TRUCK_TYPES[truck.type].label}, ${lane ? laneLabel(lane) : 'idle'}, ${number(truck.odometer ?? wearKm(truck))} kilometres, ${condition(truck)}"`,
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
