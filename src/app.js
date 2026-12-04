import { wearKm, condition, overhaulTruck, WEAR_WARNING, WEAR_RISK, OVERHAUL_COST } from './upkeep.js';
import { wall, drawer, band } from './office/shell.js';
import morphdom from 'morphdom';
import './office.css';
import './office/stations.css';
import './office/live.css';
import { acceptedStamp, paintStrike } from './office/desk-parts.js';
import { keyBoard, addingTape, gauge, letterhead, signature } from './office/stations.js';
import { districtMap } from './office/survey.js';
import { OfficeMotion, gestures, drums } from './office-motion.js';
import { flyTag } from './office/tag-motion.js';
import { play, setSound } from './office/sound.js';
import { SITES, growthProgress } from './growth.js';
import { daysUntilTransfer, RIVAL_DAY, toggleTrial } from './rival.js';
import { icon } from './icons.js';
import {
  truckPayload, TRUCK_TYPES, STEEL_PER_BEAM, roster, truckLane, moveTruck, buyReliefFood, reliefLot, RELIEF_PRICE, DISRUPTIONS, networkNotices, seasonalChange, CEDAR_ORDER, DEFAULT_SERVICE_LANE, firstCedarPickup, forecastWeek, openSite, allLanes, allNodes, FAIRHAVEN_COST, FAIRHAVEN_DAY, FAIRHAVEN_ROUTE, activeLanes, signFairhaven,
  AWAY_BLOCK_MS, CARGOS, CONDITIONS, DAY_MS, LANES, LIVE_RATES, LOADING_DOCK_COST, LOADING_DOCK_PALLETS,
  acceptContract, advanceDay, assignTrucks, buyLoadingDock, buyTruck, catchUp, contractPallets, forecastDay,
  idleTrucks, newGame, projectedProgress, regularPallets, setPriority, truckPrice,
} from './sim.js';

const SAVE_KEY = 'trucks-and-stuff-v1';
const DEFAULT_LANE = 'crossroads-northmarket-food';
const EVENT_ICONS = {
  weather: 'cloud-rain', delivery: 'truck', shipment: 'truck', shortage: 'circle-alert',
  contract: 'clipboard-list', service: 'wrench', fleet: 'truck', finance: 'coins',
  profit: 'coins', operations: 'route', purchase: 'truck',
};
const TITLES = {
  network: ['Freight network', 'Allocate trucks across the region’s suppliers and markets.'],
  fleet: ['Your fleet', 'Assign trucks to routes and expand your hauling capacity.'],
  contracts: ['Customer contracts', 'Take delivery commitments with a deadline and a financial stake.'],
  logbook: ['Operating log', 'Follow deliveries, shortages, and profit day by day.'],
};
const NODE_NAMES = Object.fromEntries(allNodes.map((node) => [node.id, node]));
const LANE_NAMES = Object.fromEntries(allLanes.map((lane) => [lane.id, lane]));
const QUANTITY = new Intl.NumberFormat('en-US');
const CASH = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 0,
});

const app = document.querySelector('#app');
const announcement = document.querySelector('#announcement');
const fresh = newGame();
let state = fresh;
let closingCash = fresh.cash;
let returnReport;
let tab = 'network';
let laneId = DEFAULT_LANE;
let mapView = 'map';
let watching = false;
let overhaulId;
let saveAvailable = true;
let lastFrame = Date.now();
let lastSaved = lastFrame;
let backgrounded = document.hidden;

const escape = (value) => String(value).replace(/[&<>"']/g, (match) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[match]));

const count = (value) => QUANTITY.format(value);
const dollars = (value) => CASH.format(value);
const deltaCash = (value) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${dollars(Math.abs(value))}`;
const plural = (value, unit) => `${count(value)} ${unit}${value === 1 ? '' : 's'}`;
const assigned = () => state.trucks - spare();
const spare = () => idleTrucks(state);

function cardHeader(title, glyph, id = '', badge = '', rule = '') {
  return `<div class="panel-header"><div class="panel-heading"><span class="heading-icon">${icon(glyph)}</span><h2 ${id ? `id="${id}"` : ''}>${title}</h2></div>${badge}${rule ? ruleLink(rule) : ''}</div>`;
}

function control(action, description, content, className = '', attrs = '') {
  return `<button type="button" data-action="${action}" class="${className}" ${description ? `aria-label="${escape(description)}" title="${escape(description)}"` : ''} ${attrs}>${content}</button>`;
}

function save(now = Date.now()) {
  state.savedAt = now;
  lastSaved = now;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    localStorage.setItem(SAVE_KEY+'-tape',JSON.stringify({day:state.day,cash:closingCash}));
  } catch {
    saveAvailable = false;
  }
}

let liftedTruck;
let sound = false;
const motion = new OfficeMotion(app);
app.addEventListener('office-motion-start',({detail}) => {
  if (detail.key === 'clock') play('punch');
  if (detail.key === 'cash') play('ratchet',.1);
});
function header() {
  const rules = control('rules','Rules','Rules','manual-latch');
  const transport = `<div class="transport">
    ${control('pause', state.speed ? 'Pause operations' : 'Resume operations', state.speed ? 'Pause' : 'Resume')}
    ${control('sound', '', sound ? 'Sound on' : 'Sound off', '', 'aria-pressed="'+sound+'"')}
    <div class="clock-progress" aria-hidden="true"><div></div></div></div>`;
  return wall(state.day,state.speed || state.liveRate,rules,transport) + drawer(tab);
}
function metrics() {
  return addingTape(state, closingCash);
}

function laneDescription(lane) {
  return `${NODE_NAMES[lane.from].name} to ${NODE_NAMES[lane.to].name}, ${CARGOS[lane.cargo].name}`;
}

function shortageAt(report, nodeId, cargo) {
  if (cargo === 'beams' && report?.beams?.[nodeId]) return report.beams[nodeId].ordered - report.beams[nodeId].delivered;
  return report?.shortage.filter((item) => item.nodeId === nodeId && (!cargo || item.cargo === cargo))
    .reduce((sum, item) => sum + item.quantity, 0) ?? 0;
}

function laneReport(report, id) {
  return report?.lanes[id];
}

function selectForNode(id, forecast) {
  const candidates = activeLanes(state).filter(({ from, to }) => from === id || to === id);
  return candidates.sort((a, b) => {
    const score = (lane) => (lane.to === id ? 40 : 0)
      + shortageAt(forecast, lane.to, lane.cargo) + (lane.id === laneId ? 1 : 0);
    return score(b) - score(a);
  })[0].id;
}

function beamRecord(beams) {
  if (!beams) return '';
  return Object.entries(beams).filter(([, job]) => job.ordered).map(([id, job]) => {
    const reason = job.blocked ?? (job.stock < job.ordered ? 'stock' : 'capacity');
    return `<p>${icon('beam')} ${NODE_NAMES[id].name} · ${job.delivered} / ${job.ordered} beams${job.rival ? ' · Tideway carried one' : ''}${job.recentMaterials != null ? ` · ${job.recentMaterials} recent materials, ${job.confidence} opening confidence` : ''}${job.delivered < job.ordered ? ' · ' + (beamReasons[reason] ?? reason) : ''}</p>`;
  }).join('');
}

const rivalryRules = 'From day 16, Tideway bids for neglected freight. Below 75% service on a cargo for five straight days moves up to six daily pallets to Tideway, or three days at 60 confidence or less. Misses at other customers on two of three days add three days to the transfer threshold. Tideway must have an open road and fill its existing allocation there to gain more. The customer keeps three pallets with you when possible. Bid to carry up to three extra trial pallets daily. Fill the whole allocation five days straight to win freight back, or three if Tideway misses during that streak.';

function marketSplit(id, compact = false) {
  const days = (state.marketHistory?.[id] ?? []).filter(d => d.rival);
  if (!days.length) return '';
  function share(day) {
    const total = day.rival.reduce((n, r) => n + r.player + r.booked, 0);
    return total ? Math.round(100 * day.rival.reduce((n,r) => n + r.booked, 0) / total) : 0;
  }
  const current = share(days.at(-1));
  const delta = current - share(days[0]);
  const trend = delta > 0 ? '↑' : delta < 0 ? '↓' : '→';
  return compact ? `${100-current}% / ${current}% ${trend}` : `You ${100-current}% · Tideway ${current}% ${trend}`;
}

function trialBids(market, forecast) {
  return Object.entries(state.nodes[market].tideway ?? {}).filter(([, a]) => a.allotment).map(([cargo, account]) => {
    const plan = forecastDay(toggleTrial(state, market, cargo));
    const current = forecast.demand[market][cargo], proposed = plan.demand[market][cargo];
    const delivered = Math.min(proposed, plan.marketDeliveries[market][cargo]);
    return `<p>${cargo} trial · tomorrow’s order ${current} → ${proposed}. Your trucks can deliver ${delivered}. ${account.full} fully served trial days.
      ${control('trial', '', account.bid ? 'Withdraw trial bid' : 'Bid for ' + cargo, 'secondary-button', `data-value="${market}" data-cargo="${cargo}"`)}</p>`;
  }).join('');
}

function rivalDispatch(rival, routes = rival?.routes) {
  if (!rival) return '';
  const trend = rival.trend ?? 0;
  return `<details class="week-detail" data-key="tideway"><summary>Tideway · ${rival.used}/${rival.capacity} spaces used · base ${rival.base ?? 24} (${trend > 0 ? '+' : ''}${trend} over five days)</summary>
    ${routes.map(r => `<p>${laneName(r.lane)} · your order ${r.player}${r.trial ? ` including ${r.trial} trial pallets` : ''} · Tideway delivered ${r.delivered}/${r.booked}${r.reason ? ' · ' + r.reason : ''}${r.wary ? ' · customer wary of misses elsewhere' : ''}${r.change ? ' · ' + Math.abs(r.change) + ' daily pallets shift to ' + (r.change > 0 ? 'Tideway' : 'you') + ' tomorrow' : ''}.</p>`).join('')}
    ${rival.westbank ? `<p>Westbank · ${rival.westbank.signed ? 'standing order' : 'qualifying sample'} · Tideway carried ${rival.westbank.delivered}/${rival.westbank.ordered} materials.</p>` : ''}
    ${rival.specials.map(s => `<p>${NODE_NAMES[s.market].name} · ${s.label} · ${s.size} spaces.</p>`).join('')}</details>`;
}

function freightBoard(lane, forecast) {
  const weather = CONDITIONS[state.weather];
  const showMap = watching || mapView === 'map';
  return `<section class="panel board-panel" aria-labelledby="board-title">
    ${cardHeader('Regional network','network','board-title', `<div class="panel-tools">
        ${watching ? control('watch-speed', 'Watch at 4×', `${icon('play')} 4×`, 'text-button watch-pace', `aria-pressed="${state.speed === 4}"`)
          : `<div class="view-switch" aria-label="Network display">
            ${control('view', 'Map view', 'Map', showMap ? 'chosen' : '', `data-value="map" aria-pressed="${showMap}"`)}
            ${control('view', 'Lane ledger view', 'Ledger', showMap ? '' : 'chosen', `data-value="ledger" aria-pressed="${!showMap}"`)}
          </div>`}
      </div>`, 'weather')}
    ${disruptionNotices(state, state.day)}
    ${showMap ? `${districtMap(state, laneReport(state.report,lane.id)?.quantity ?? 0, lane.id)}
    <details class="week-detail" data-key="survey-routes"><summary>Route index · ${weather.name}</summary>
    ${activeLanes(state).map(item => control('lane', '', laneDescription(item) + ' · ' + roster(state,item.id).map(truckName).join(', ') + ' · ' + laneResult(item.id,laneReport(state.report,item.id)), 'lane-row', `data-value="${item.id}"`)).join('')}
    ${state.report.rival ? `<p>Tideway · ${state.report.rival.capacity} spaces today · fleet trend ${state.report.rival.trend ?? 0}</p>` : ''}
    ${allNodes.filter(n => state.nodes[n.id]).map(n => control('node','',n.name+' · '+plural(shortageAt(state.report,n.id),'pallet')+' short · '+marketWarning(state.nodes[n.id],state.day)+' '+marketSplit(n.id),'',`data-value="${n.id}"`)).join('')}</details>
    <div class="shop-caption">${icon('wrench')} <strong>Day ${state.day}</strong> · ${state.report.shop ? shopText(state.report.shop) : plural(state.report.inService, 'truck in service')}<br><strong>Tomorrow</strong> · ${shopText(forecast.shop)}${riskText(forecast.breakdownRisks) ? `<br>Breakdown risk after delivery · ${riskText(forecast.breakdownRisks)}` : ''}</div>`
    : `<div class="lane-ledger">${activeLanes(state).map((item) => {
      const latest = laneReport(state.report, item.id);
      return control('lane', laneDescription(item),
        `<span class="lane-row-icon">${truckBadges(item)}</span><span class="lane-row-route"><strong>${NODE_NAMES[item.from].name} ${icon('arrow-right')} ${NODE_NAMES[item.to].name}</strong> <small>· ${CARGOS[item.cargo].name} · ${item.km} km</small></span> <span>${laneResult(item.id, latest)}</span> <span>· ${plural(state.lanes[item.id].trucks, 'truck')}</span>`,
        `lane-row${lane.id === item.id ? ' selected' : ''}`, `data-value="${item.id}" aria-pressed="${lane.id === item.id}"`);
    }).join('')}</div>`}
    ${rivalDispatch(state.report.rival)}
    <div class="selected-lane">
      <div class="lane-direction">${icon('route')} <strong>${NODE_NAMES[lane.from].name}</strong> ${icon('arrow-right')} <strong>${NODE_NAMES[lane.to].name}</strong></div>
      <div class="selected-lane-meta">${icon(CARGOS[lane.cargo].icon)} ${CARGOS[lane.cargo].name} <span>·</span> ${lane.km} km</div>
    </div>
    <div class="depot-stock" aria-label="Crossroads Depot inventory">
      <strong>Crossroads stock</strong>
      ${Object.entries(CARGOS).filter(([id]) => id !== 'beams').map(([id, cargo]) => `<span>${icon(cargo.icon)} <b>${count(state.nodes.crossroads.stock[id])}</b> ${cargo.name.toLowerCase()}</span>`).join('')}
      ${state.loadingDock ? `<span class="dock-status">${icon('check')} Loading dock installed</span>` : ''}
    </div>
  </section>`;
}

const truckName = t => `${TRUCK_TYPES[t.type].label} #${t.id}`;
const cargoUnit = lane => lane.cargo === 'beams' ? 'beam' : 'pallet';
const foodHandling = 'Standards and flatbeds reserve five food spaces for ice on runs of 100 km or more, including the Cedar–Lakeside bypass. Shorter runs need four spaces only in heatwaves. Refrigerated trucks need no ice.';
const handling = `Steelworks uses ${STEEL_PER_BEAM} materials per beam. A beam earns ${dollars(CARGOS.beams.rate)} and fills a whole flatbed. Only flatbeds can load beams. First dispatch gets first access to the mill’s stock.`;
const beamReasons = { specialistService: 'flatbed in service; no compatible cover', flatbed: 'no available flatbed', capacity: 'one beam per available flatbed', stock: 'insufficient steel at loading', closed: 'bridge weight limit' };
let pendingMove;

function truckBadges(lane) {
  const types = [...new Set(roster(state, lane.id).map(t => t.type))];
  return icon(CARGOS[lane.cargo].icon) + types.map(type => icon(TRUCK_TYPES[type].icon)).join('');
}

function meter(value, max, ticks, label) {
  return `<span class="meter" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${Math.min(value,max)}"><i style="width:${Math.min(100,value/max*100)}%"></i>${ticks.map(n => `<b title="${count(n)}" style="left:${n/max*100}%"></b>`).join('')}</span>`;
}

const wearKey = 'Warning 4,400 · risk 5,400 · 7,000 km';

function truckRow(truck) {
  return `<div class="truck-row" data-truck="${truck.id}">
    <strong>${icon(TRUCK_TYPES[truck.type].icon)} ${truckName(truck)}</strong>
    <div class="wear">${meter(wearKm(truck), 7000, [WEAR_WARNING, WEAR_RISK, 7000], 'Truck wear in km')}
      <span>${count(wearKm(truck))} km · ${condition(truck)}</span>
    </div></div>`;
}

function truckPicker(lane, weather) {
  const assigned = roster(state, lane.id);
  const selected = pendingMove?.lane === lane.id ? pendingMove.id : 0;
  const from = selected ? truckLane(state, selected) : null;
  const to = from === lane.id ? 'idle' : lane.id;
  let preview = '';
  if (selected) {
    const proposed = forecastDay(moveTruck(state, selected, to));
    const current = forecastDay(state);
    const rows = [...new Set([from, to])].filter(id => id !== 'idle').map(id =>
      `${laneName(id)} · ${current.lanes[id].quantity} → ${proposed.lanes[id].quantity} ${cargoUnit(LANE_NAMES[id])}s`);
    preview = `<p>Tomorrow · ${rows.join('<br>')}<br>Profit ${dollars(current.profit)} → ${dollars(proposed.profit)}</p>
      ${control('move-truck', '', to === 'idle' ? 'Release truck' : 'Assign truck', 'secondary-button', `data-value="${to}" data-truck="${selected}"`)}`;
  }
  const choices = state.fleet.map(t => {
    const location = truckLane(state,t.id);
    const action = location === lane.id ? 'release' : laneName(location);
    const payload = plural(truckPayload(t.type,lane,weather,state.loadingDock),cargoUnit(lane));
    return [t.id,`${truckName(t)} · ${condition(t)} · ${payload}/run tomorrow · ${action}`];
  });
  return `<div class="truck-picker"><div>${assigned.map(truckRow).join('') || 'Unassigned'}</div>
    ${tapPicker('truck-'+lane.id,'Choose truck for '+laneDescription(lane),[['','Choose a truck…'],...choices],selected,`data-lane="${lane.id}"`)}${preview}</div>`;

}

function priorityControls(lane, current) {
  const candidate = setPriority(state, lane.id);
  const proposed = forecastDay(candidate);
  let changed = false;
  function row(label, before, after, format = count) {
    changed ||= before !== after;
    const change = after > before ? 'gain' : after < before ? 'loss' : '';
    return `<tr><th scope="row">${escape(label)}</th><td>${format(before)}</td><td class="${change}">${format(after)}</td></tr>`;
  }
  const markets = Object.keys(current.demand).map((id) => row(`${NODE_NAMES[id].name} regular pallets`,
    regularPallets(current, id), regularPallets(proposed, id)));
  const orders = state.contracts.filter((order) => order.status === 'active').map((order) => {
    const label = order.kind === 'rush' ? 'Bridge crew · best day' : order.kind === 'surplus' ? 'Lakeside fair · extra food'
      : `${NODE_NAMES[order.nodeId].name} · ${CARGOS[order.cargo].name}`;
    return row(`${label} · due day ${count(order.dueDay)}`, projectedProgress(current, order), projectedProgress(proposed, order),
      (value) => `${count(value)} / ${count(order.quantity)}`);
  });
  const beamRows = Object.keys(current.beams).filter(id => current.beams[id].ordered).map(id =>
    row(NODE_NAMES[id].name + ' beams', current.beams[id].delivered, proposed.beams[id].delivered));
  const profitRow = row('Operating profit', current.profit, proposed.profit, dollars);
  const firstLane = LANE_NAMES[state.priority];
  const outlook = `<div class="priority-outlook">
    <table><caption>Tomorrow</caption>
      <thead><tr><th scope="col">Outcome</th><th scope="col">Current</th><th scope="col">${candidate.priority ? 'With this lane prioritized' : 'Priority cleared'}</th></tr></thead>
      <tbody>${markets.join('')}${beamRows.join('')}${profitRow}${orders.join('')}</tbody>
    </table>
    ${firstLane && firstLane.id !== lane.id ? `<p>${escape(laneDescription(firstLane))} currently goes first.</p>` : ''}
  </div>`;
  const active = state.priority === lane.id;
  const disabled = !active && !changed;
  const label = active ? 'Clear lane priority' : disabled ? 'No change with this priority' : 'Prioritize this lane';
  const preview = changed ? outlook : active ? '<p>Tomorrow · No change if cleared.</p>' : '';
  return `${preview}<div class="dispatch-actions">
    ${control('priority', label, icon(active ? 'check' : 'route') + ' ' + label,
      active ? 'primary-button chosen' : 'primary-button', `data-value="${lane.id}" aria-pressed="${active}" ${disabled ? 'disabled' : ''}`)}
  </div>`;
}

function dispatchPanel(lane, forecast) {
  const origin = NODE_NAMES[lane.from];
  const destination = NODE_NAMES[lane.to];
  const cargo = CARGOS[lane.cargo];
  const nextLane = laneReport(forecast, lane.id);
  const allocated = state.lanes[lane.id].trucks;
  const beam = lane.cargo === 'beams';
  const risk = beam ? forecast.beams[lane.to].ordered - nextLane.quantity : shortageAt(forecast, lane.to, lane.cargo);
  const market = destination.kind === 'market';
  const requested = beam ? forecast.beams[lane.to].ordered : (forecast.demand ?? {})[lane.to]?.[lane.cargo] ?? state.nodes[lane.to].demand[lane.cargo];
  const target = market ? requested : Math.min(nextLane.stock, nextLane.remaining);
  const covered = market ? Math.max(0, target - risk) : nextLane.quantity;
  const whatIf = spare() ? forecastDay(assignTrucks(state, lane.id, 1)) : null;
  const nextQuantity = nextLane?.quantity ?? 0;
  const addedQuantity = Math.max(0, (laneReport(whatIf, lane.id)?.quantity ?? 0) - nextQuantity);
  const profitImpact = (whatIf?.profit ?? forecast.profit) - forecast.profit;
  const stoppedBy = {
    unassigned: 'No trucks are booked for this lane.',
    maintenance: 'Maintenance leaves no trucks available for this departure.',
    flatbed: 'No flatbed available for this beam run.',
    closed: beam ? 'The bridge weight limit blocks loaded beams.' : 'Road repairs close this lane.',
    crew: 'Crossroads has reached its daily loading limit.',
    stock: `There is no freight left to load at ${origin.name}.`,
    demand: market ? `${destination.name} has already filled these orders from another lane.` : `${destination.name} has no room for more pallets.`,
  }[nextLane?.blocked] ?? (nextLane?.coolingLoss && nextLane.quantity === nextLane.capacity && nextLane.quantity < Math.min(nextLane.stock, nextLane.remaining) ? `${nextLane.longHaulIce ? 'Long-haul ice' : 'Heatwave ice'} takes ${plural(nextLane.coolingLoss, 'food space')} on uncooled trucks.` : '');
  const idleText = !allocated ? 'No trucks assigned to this lane.'
    : forecast.inService ? `${plural(forecast.inService, 'truck')} due in the shop tomorrow.`
    : spare() ? `${plural(spare(), 'truck')} available in the fleet.` : 'All trucks are assigned.';
  const routes = activeLanes(state).filter((item) => item.id !== lane.id && item.to === lane.to)
    .sort((a, b) => shortageAt(forecast, b.to, b.cargo) - shortageAt(forecast, a.to, a.cargo));
  return `<section class="panel dispatch-panel" aria-labelledby="dispatch-title">
    ${cardHeader('Dispatch','route','dispatch-title', `<span class="chip ${risk ? 'urgent' : 'steady'}">${icon(risk ? 'circle-alert' : 'check')} ${risk ? 'Demand at risk' : market ? 'Demand covered' : 'Supply lane'}</span>`, beam ? 'beams' : lane.cargo === 'food' || !market ? 'loading' : 'confidence')}
    <div class="dispatch-body">
      <div class="dispatch-label">${icon(cargo.icon)} ${cargo.name} <span>·</span> ${lane.km} km</div>
      <div class="dispatch-route"><strong>${origin.name}</strong> ${icon('arrow-right')} <strong>${destination.name}</strong></div>
      <label class="quantity" title="Lane capacity ${plural(nextLane.capacity, cargoUnit(lane))} · ${plural(nextQuantity, cargoUnit(lane))} expected on this lane">
        Tomorrow · ${covered} of ${plural(target, cargoUnit(lane))} · ${Math.max(0, target - covered)} short
        <progress max="${target || 1}" value="${covered}"></progress></label>
      ${stoppedBy ? `<p>${stoppedBy}</p>` : ''}
      ${market ? `<div class="customer-confidence">${gauge(state.nodes[lane.to].reputation)} ${marketWarning(state.nodes[lane.to], state.day)}${state.nodes[lane.to].orderTier ? ` · Regional order adds ${3 * state.nodes[lane.to].orderTier} daily pallets per ordered cargo.` : ''}</div>` : ''}
      ${market && marketSplit(lane.to) ? `<p>${marketSplit(lane.to)} · trend over recent operating days</p>${trialBids(lane.to, forecast)}` : ''}
      <div class="assignment"><div><h3>Trucks assigned</h3>${allocated ? `<small class="wear-key">${wearKey}</small>` : ''}<p>${idleText}</p></div>${truckPicker(lane, forecast.weather)}</div>
      ${whatIf ? `<section class="dispatch-forecast" aria-label="Tomorrow">
        <div class="forecast-heading">${icon('chart-no-axes-combined')} <h3>Tomorrow</h3></div>
        ${addedQuantity ? `<p>Assigning another truck would move ${plural(addedQuantity, 'additional ' + cargoUnit(lane))}${profitImpact ? ` and change projected profit by ${deltaCash(profitImpact)}` : ''}.</p>`
          : '<p>Another truck would not increase shipments on this lane tomorrow.</p>'}
      </section>` : ''}
      ${state.nodes.fairhaven && lane.from === 'cedar' ? control('tab', 'Review Cedar loading and service policy', 'Review Cedar pickup order', 'text-button', 'data-value="fleet"') : priorityControls(lane, forecast)}
      ${routes.length ? `<div class="dispatch-lanes"><h3>Other lanes to ${destination.name}</h3>${routes.map((item) =>
        control('lane', laneDescription(item),
          `${icon(CARGOS[item.cargo].icon)} <span>${NODE_NAMES[item.from].name} <small> · ${CARGOS[item.cargo].name}</small></span> <span class="lane-count"> · ${plural(state.lanes[item.id].trucks, 'truck')}</span> ${icon('chevron-right')}`,
          'dispatch-lane', `data-value="${item.id}"`)).join('')}</div>` : ''}
    </div>
  </section>`;
}

function watchPanel() {
  const shipments = state.report?.shipments ?? [];
  const shortages = state.report?.shortage ?? [];
  return `<section class="panel watch-panel" aria-labelledby="watch-title">
    ${cardHeader('Live dispatch','eye','watch-title')}
    <div class="watch-body">
      <div class="watch-summary"><strong>Day ${state.day}</strong> <span>${plural(shipments.length, 'lane')} dispatched</span></div>
      ${shipments.length ? `<ul class="watch-shipments">${shipments.map(({ from, to, cargo, quantity }) =>
        `<li>${icon(CARGOS[cargo].icon)} <span>${NODE_NAMES[from].name} ${icon('arrow-right')} ${NODE_NAMES[to].name}</span><strong>${plural(quantity, cargo === 'beams' ? 'beam' : 'pallet')}</strong></li>`).join('')}</ul>`
        : '<p>No freight moved today.</p>'}
      ${shortages.length ? `<div class="watch-shortage"><h3>Unfilled orders</h3><ul>${shortages.map(({ nodeId, cargo, quantity }) => `<li>${NODE_NAMES[nodeId].name} · ${plural(quantity, 'pallet')} of ${CARGOS[cargo].name.toLowerCase()}</li>`).join('')}</ul></div>` : ''}
    </div>
  </section>`;
}

function logEntries(rows) {
  return `<div class="log-entries">
    ${rows.map((event) => `<article class="log-entry">
      <span class="log-icon ${escape(event.type)}">${icon(event.type === 'weather' ? Object.values(CONDITIONS).find(w => event.title.includes(w.name))?.icon ?? 'cloud-sun' : EVENT_ICONS[event.type] ?? 'route')}</span>
      <div class="log-copy"><h3>${escape(event.title)} ${event.laneId && LANE_NAMES[event.laneId] ? control('review-lane', 'Open affected lane', icon('arrow-up-right'), 'text-button log-link', `data-value="${escape(event.laneId)}"`) : ''}</h3><p>${escape(event.detail)}</p></div>
      <time>Day ${count(event.day)}</time>
      
    </article>`).join('')}
    ${!rows.length ? '<p class="empty-state">Dispatch events appear here as days pass.</p>' : ''}
  </div>`;
}

function logPanel(full = false) {
  const rows = state.history ?? [];
  return `<section class="panel log-panel" aria-labelledby="log-title">
    ${cardHeader(full ? 'Dispatch history' : 'Latest operations','notebook-pen','log-title', `${full ? '' : control('tab', '', `Open logbook ${icon('arrow-right')}`, 'text-button', 'data-value="logbook"')}`)}
    ${full ? [...new Set(rows.map(event => event.day))].map((day,i) =>
      `<details class="ledger-page" data-key="history-${day}" ${i === 0 ? 'open' : ''}><summary>Day ${day} · operations</summary>${logEntries(rows.filter(event => event.day === day))}</details>`).join('') || logEntries([]) : logEntries(rows.slice(0,3))}
  </section>`;
}

function dailyAccounts() {
  const report = state.report;
  const entries = [
    ['Delivery revenue', report.revenue], ['Fuel', -report.fuel], ['Depot and maintenance', -report.service],
    ['Contract adjustments', report.contracts], ['Daily profit', report.profit],
  ];
  return `<section class="panel accounts-panel" aria-labelledby="accounts-title">
    ${cardHeader('Daily accounts','coins','accounts-title',`<span class="chip">Day ${count(report.day)}</span>`)}
    <dl class="account-kpis">${entries.map(([label, value]) => `<div><dt>${label}</dt><dd class="${value < 0 ? 'cost' : value === 0 ? 'neutral' : ''}">${deltaCash(value)}</dd></div>`).join('')}</dl>
  </section>`;
}

function workshop(forecast) {
  const chosen = state.fleet.find(t => t.id === overhaulId);
  const plan = chosen ? overhaulTruck(state, chosen.id) : state;
  const after = plan === state ? null : forecastDay(plan);
  const pallets = report => report.delivered.food + report.delivered.materials;
  return `<section class="panel workshop">${cardHeader('Workshop', 'wrench', '', '', 'workshop')}<div class="fleet-body">
    ${tapPicker('overhaul-truck','Inspect a truck',[['','Select truck…'],...state.fleet.map(t => [t.id,`${truckName(t)} · ${condition(t)} · ${count(wearKm(t))} km`])],chosen?.id)}

    ${chosen ? `<p>${truckName(chosen)} · ${condition(chosen)} · ${count(wearKm(chosen))} km since overhaul. ${after ? `Tomorrow’s breakdown risk if kept · ${Math.round(100 * (forecast.breakdownRisks[chosen.id] ?? 0))}%. Deliveries if kept / overhauled: ${pallets(forecast)} / ${pallets(after)} pallets. ${shopText(after.shop)}.` : 'Overhaul requires available cash and a truck with wear outside the workshop.'}</p>${control('overhaul', '', 'Book one shop day · ' + dollars(OVERHAUL_COST), 'secondary-button', after ? '' : 'disabled')}` : ''}
    </div></section>`;
}

function fleetPanel(forecast) {
  const price = truckPrice(state);
  const dockProposal = buyLoadingDock(state);
  const canBuildDock = dockProposal !== state;
  let dockOutlook = '';
  if (canBuildDock) {
    const current = forecast;
    const upgraded = forecastDay(dockProposal);
    const deliveries = (report) => report.delivered.food + report.delivered.materials;
    dockOutlook = `Tomorrow’s forecast with the dock is ${plural(deliveries(upgraded), 'pallet')} delivered and ${dollars(upgraded.profit)} operating profit. The current plan is ${plural(deliveries(current), 'pallet')} and ${dollars(current.profit)}.`;
  }
  const details = [
    ['Total trucks', state.trucks], ['Assigned to lanes', assigned()], ['Available to assign', spare()], ['In shop tomorrow', forecast.inService],
  ];
  return `<div class="detail-grid fleet-grid">
    <section class="panel fleet-panel" aria-labelledby="fleet-title">
      ${cardHeader('Fleet capacity','truck','fleet-title','','loading')}
      <div class="fleet-body">
        <dl class="fleet-stats">${details.map(([label, value]) => `<div><dt>${label}</dt><dd>${count(value)}</dd></div>`).join('')}</dl>

      </div>
    </section>
    ${keyBoard(state,liftedTruck,true)}
    ${workshop(forecast)}
    ${shopCoverPolicy()}
    <section class="panel fleet-body catalogue">${cardHeader('Purchases','coins')}        ${control('buy-refrigerated', '', icon('snowflake') + ' Refrigerated · ' + dollars(truckPrice(state, 'refrigerated')), 'secondary-button', state.cash < truckPrice(state, 'refrigerated') ? 'disabled aria-describedby="purchase-funds"' : '')}
        ${control('buy-flatbed', '', icon('flatbed') + ' Flatbed · ' + dollars(truckPrice(state, 'flatbed')), 'secondary-button', state.cash < truckPrice(state, 'flatbed') ? 'disabled aria-describedby="purchase-funds"' : '')}
        ${control('buy', '', `${icon('truck')} Standard · ${dollars(price)}`, 'secondary-button', state.cash < price ? 'disabled' : '')}
        ${['standard','flatbed','refrigerated'].some(type => state.cash < truckPrice(state,type)) ? '<p id="purchase-funds" class="form-note">Crossed entries exceed available cash.</p>' : ''}
        </section><section class="panel fleet-body quotation" aria-labelledby="depot-investment-title">
          ${cardHeader('Crossroads loading dock','warehouse','depot-investment-title','','depot')}
          ${dockOutlook ? `<p class="dock-outlook">${dockOutlook}</p>` : ''}
          ${state.loadingDock ? `<span class="dock-status">${icon('check')} Installed</span>`
            : control('buy-dock', '', `${icon('plus')} Build loading dock for ${dollars(LOADING_DOCK_COST)}`, 'primary-button', canBuildDock ? '' : 'disabled')}
        </section>
  </div>`;
}

function contractCard(contract, forecast) {
  const market = NODE_NAMES[contract.nodeId];
  const cargo = CARGOS[contract.cargo];
  const open = contract.status === 'open';
  const active = contract.status === 'active';
  const fulfilled = contract.delivered ?? 0;
  const progress = Math.min(100, Math.max(0, fulfilled / contract.quantity * 100));
  const statusLabel = { open: 'Open offer', active: 'In progress', completed: 'Completed', failed: 'Missed deadline' }[contract.status];
  const related = contract.kind === 'surplus' ? LANES.find(({ id }) => id === 'cedar-lakeside')
    : LANES.find(({ to, cargo: kind }) => to === contract.nodeId && kind === contract.cargo);
  const remaining = Math.max(0, contract.quantity - fulfilled);
  const days = Math.max(1, contract.dueDay - state.day);
  const dailyTarget = Math.ceil(remaining / days);
  const surplus = contract.kind === 'surplus';
  const rush = contract.kind === 'rush';
  const changesOrders = surplus || rush;
  const committed = open && changesOrders ? acceptContract(state, contract.id) : state;
  const projection = committed === state ? forecast : forecastDay(committed);
  const tomorrow = contractPallets(projection, contract);
  const withSpare = changesOrders && (open || active) && spare() > 0
    ? contractPallets(forecastDay(assignTrucks(committed, related.id, 1)), contract) : null;
  const route = surplus ? 'Cedar–Lakeside bypass' : 'Crossroads–Northmarket materials lane';
  const shipment = surplus ? 'extra pallet' : 'pallet';
  let subject = cargo.name;
  if (surplus) subject = 'Extra food for the lakeside fair';
  if (rush) subject = 'Materials for the Northmarket bridge crew';
  if (contract.regional) subject += ' · regional volume';
  return `<article class="contract-card" id="order-${escape(contract.id)}" data-status="${contract.status}">
    <div class="contract-top"><span class="heading-icon">${icon(cargo.icon)}</span><div><h3>${market.name}</h3><p>${subject}</p></div>
      <span class="chip ${contract.status === 'failed' ? 'urgent' : 'steady'}">${statusLabel}</span></div>
    ${surplus ? '<p class="contract-note">Fill Lakeside’s daily food order first. Only extra food pallets count toward the fair. Each earns the usual freight rate.</p>' : ''}
    ${rush ? `<p class="contract-note">Deliver ${contract.quantity} materials pallets to Northmarket on any one day through Day ${count(contract.dueDay)}. Regular materials deliveries count. The crew buys the rest at the usual freight rate. Completion earns up to ${contract.reputationReward ?? 0} Northmarket confidence.</p>` : ''}
    <dl class="contract-kpis"><div><dt>Order</dt><dd>${plural(contract.quantity, 'pallet')}</dd></div>
      <div><dt>Due day</dt><dd>Day ${count(contract.dueDay)}</dd></div>
      <div><dt>Bonus</dt><dd>${dollars(contract.reward)}</dd></div>
      <div><dt>Missed delivery fee</dt><dd>${dollars(contract.penalty)}</dd></div></dl>
    ${active || !open ? `<div class="contract-progress" role="progressbar" aria-label="Contract delivery progress" aria-valuenow="${Math.min(fulfilled, contract.quantity)}" aria-valuemin="0" aria-valuemax="${contract.quantity}"><div style="width:${progress}%"></div></div>
        <p class="contract-note">${rush ? 'Best day: ' : ''}${count(fulfilled)} of ${plural(contract.quantity, 'pallet')} delivered</p>`
      : `<p class="contract-note">${expiry(contract.expiresDay)}</p>`}
    ${(open || active) && !rush && (surplus || tomorrow < dailyTarget) ? `<p class="contract-note">Needs about ${dailyTarget} pallets per day. Tomorrow’s forecast is ${tomorrow}${surplus ? ' extra' : ''}.</p>` : ''}
    ${rush && (open || active) ? `<p class="contract-note">Tomorrow’s forecast is ${plural(tomorrow, 'pallet')} toward the one-day target.</p>` : ''}
    ${withSpare !== null ? `<p class="contract-note">Putting one spare on the ${route} would deliver ${plural(withSpare, shipment)} tomorrow.</p>` : ''}
    <div class="contract-actions">
      ${open ? control('accept', `Accept ${market.name} contract for ${cargo.name.toLowerCase()}`, '<span class="stamp-box">ACCEPTED<br>stamp here</span>', 'primary-button', `data-value="${escape(contract.id)}"`) : ''}
      ${active ? acceptedStamp() : ''}
      ${related && (open || active) ? control('review-lane', '', `Review route ${icon('arrow-right')}`, 'text-button', `data-value="${related.id}"`) : ''}
    </div>
  </article>`;
}

let preferredDonor = 'idle';
let draftService;
let draftCedar;

function laneName(id) {
  return id === 'idle' ? 'Idle' : laneDescription(LANE_NAMES[id]);
}

function disruptionNotices(record, day) {
  return networkNotices(record).map(notice => {
    const info = DISRUPTIONS[notice.kind];
    return `<aside class="disruption-notice"><strong>${day < notice.start ? 'Upcoming' : 'Active'} · ${info.name}</strong>
    <span>Days ${notice.start}–${notice.end} inclusive</span><p>${info.detail}</p></aside>`;
  }).join('');
}

function marketWarning(node, day) {
  if (node.pausedThrough >= day) return `Regular orders resume day ${node.pausedThrough + 1}.`;
  if (node.tideway) return Object.entries(node.tideway).filter(([, a]) => a.misses || a.full).map(([cargo, a]) => cargo + ' · ' + (a.misses ? a.misses + ' short days' : a.full + ' fully served days')).join(' / ');
  return '';
}

function shopText(shop) {
  if (!shop?.length) return 'No shop visits scheduled';
  return shop.map(({ id, type, home, laneId, slot, cover, job, chance = 1 }) => {
    if (type) {
      const released = laneId === 'idle' ? 'lanes covered' : laneName(laneId) + ' short';
      return `${truckName({ id, type })} in shop${job && job !== 'routine service' ? ' for ' + job : ''} · ${home === 'idle' ? 'idle' : laneName(home)} · ${released}${cover ? ' (#' + cover + ' covers)' : ''}${chance < 1 ? ' · ' + Math.round(chance * 100) + '%' : ''}`;
    }
    const label = laneId === 'idle' ? `Spare truck ${slot}` : `${laneName(laneId)} · truck ${slot}`;
    return `${label} in shop${chance < 1 ? ' (' + Math.round(chance * 100) + '% of forecasts)' : ''}`;
  }).join(' / ');
}

function laneResult(id, run) {
  if (!run) return 'Opens tomorrow';
  if (run.remaining === undefined) return `${plural(run.quantity, 'pallet')} moved`;
  const unit = cargoUnit(LANE_NAMES[id]);
  const parts = [];
  const working = run.trucks?.filter(t => run.drivers?.includes(t.id));
  if (working?.length) parts.push(working.map(truckName).join(', '));
  if (run.coolingLoss && run.quantity === run.capacity && run.capacity < Math.min(run.stock, run.remaining) && !run.blocked) parts.push(`${run.longHaulIce ? 'long-haul' : 'heatwave'} ice used ${run.coolingLoss} food spaces on uncooled trucks`);
  if (run.blocked === 'flatbed') parts.push('no available flatbed');
  if (run.blocked === 'closed') parts.push(unit === 'beam' ? 'bridge weight limit' : 'road closed');
  if (run.blocked === 'crew') parts.push('Crossroads loading limit reached');
  if (run.inShop) parts.push(`${plural(run.inShop, 'truck')} lost to service`);
  if (run.blocked === 'stock') parts.push('no freight at loading');
  if (!run.assigned) parts.push('no assigned truck');
  if (!run.remaining) parts.push(LANE_NAMES[id].to === 'crossroads' ? 'depot full' : 'order filled');
  if (!run.blocked && run.remaining > run.quantity && run.assigned > run.inShop) {
    if (run.quantity === run.stock) parts.push(`stock for ${plural(run.stock, unit)}`);
    if (run.quantity === run.capacity) parts.push(`available truck capacity ${run.capacity}`);
  }
  return [`${plural(run.quantity, unit)} moved`, ...parts].join(' · ');
}

function weekSummary(current, proposed, signing) {
  const ids = Object.keys(proposed[0].markets);
  const plans = [current, proposed];
  let changed = false;
  const row = (label, fn) => {
    const [before, after] = plans.map(fn);
    changed ||= before !== after;
    return `<tr><th scope="row">${label}</th><td>${before}</td><td>${after}</td></tr>`;
  };
  const sum = (days, fn) => Math.round(days.reduce((total, day) => total + fn(day), 0));
  const table = `<div class="priority-outlook"><table><caption>Next 7 days</caption>
    <thead><tr><th>Estimated outcome</th><th>${signing ? 'Wait' : 'Current'}</th><th>${signing ? 'Sign' : 'Proposed'}</th></tr></thead><tbody>
    ${ids.map(id => row(NODE_NAMES[id].name + ' · regular pallets', days => days[0].markets[id]
      ? sum(days, d => d.markets[id].delivered) + ' / ' + sum(days, d => d.markets[id].ordered) : '—')
      + row('Closing confidence', days => days[0].markets[id] ? Math.round(days.at(-1).markets[id].confidence) : '—')).join('')}
    ${CEDAR_ORDER.filter(id => plans.some(days => days.some(d => d.pickups[id]))).map(id => row('Cedar → ' + NODE_NAMES[LANE_NAMES[id].to].name + ' · pickups', days => sum(days, d => d.pickups[id]))).join('')}
    ${['northmarket', 'lakeside'].map(id => row(NODE_NAMES[id].name + ' · beams', days => sum(days, d => d.beams[id].delivered) + ' / ' + sum(days, d => d.beams[id].ordered))).join('')}
    ${row('Food spoiled', days => sum(days, d => d.spoiled))}
    ${row('Days a lane loses a truck', days => days.reduce((n, d) => n + d.laneLoss, 0).toFixed(1))}
    ${row('Closing cash', days => dollars(days.at(-1).cash))}</tbody></table></div>`;
  return changed ? table : '<p>No change over the next 7 days.</p>';
}

const weekAssumptions = 'Tomorrow uses known loads, weather and shop bookings. Repair costs and later coverage are estimates across 16 scenarios. Later weather uses the usual regional conditions and includes announced disruptions.';
function riskText(risks) {
  return Object.entries(risks ?? {}).map(([id, risk]) => `#${id} · ${Math.max(1, Math.round(risk * 100))}%`).join(', ');
}
function beamOutlook(day) {
  return Object.entries(day.beams).filter(([, m]) => m.ordered).map(([id, m]) =>
    `${NODE_NAMES[id].name} beams · ${count(m.delivered)} / ${count(m.ordered)}${Object.keys(m.reasons).length ? ' · ' + Object.keys(m.reasons).map(key => beamReasons[key] ?? key).join(', ') : ''}<br>`).join('');
}

function dailyForecast(days, title) {
  return `<details class="week-detail"><summary>${title}</summary>
    ${days.map(day => `<p><strong>Day ${day.day}</strong> · ${shopText(day.shop)}<br>${riskText(day.breakdownRisks) ? `Breakdown risk on day ${day.day} · ${riskText(day.breakdownRisks)}<br>` : ''}
      ${day.disruptions.map(n => DISRUPTIONS[n.kind].name + ' through day ' + n.end + '<br>').join('')}
      ${beamOutlook(day)}
      ${Object.entries(day.markets).map(([id, m]) => `${NODE_NAMES[id].name} · ${Math.round(m.delivered)} / ${Math.round(m.ordered)} pallets · ${Math.round(m.confidence)} confidence${m.withheld ? ' · ' + Math.round(m.withheld) + ' pallets outside your allocation' : ''}`).join('<br>')}</p>`).join('')}</details>`;
}

function serviceSchedule(days, title) {
  const rows = days.map(({ day, shop }) => {
    const visit = shop.reduce((best, entry) => !best || entry.chance > best.chance ? entry : best, null);
    const text = visit ? `${truckName(visit)} · ${visit.job || 'service'} · ${Math.round(visit.chance * 100)}%` : 'No shop visits scheduled';
    return `<li>Day ${day} · ${text}</li>`;
  });
  return `<details class="week-detail"><summary>${title}</summary><ul class="shop-schedule">${rows.join('')}</ul></details>`;
}

function policyFor(candidate) {
  const chosen = draftService ?? candidate.serviceLane ?? DEFAULT_SERVICE_LANE;
  return { ...candidate,
    serviceLane: candidate.lanes[chosen] ? chosen : DEFAULT_SERVICE_LANE,
    cedarFirst: draftCedar ?? firstCedarPickup(candidate),
  };
}

function tapPicker(id,label,choices,value,attrs = '') {
  const option = choices.find(([key]) => String(key) === String(value)) ?? choices[0];
  return `<div class="choice-field"><span class="field-label">${escape(label)}</span>
    <details class="tap-picker" data-key="${id}" ${attrs}><summary id="${id}" aria-label="${escape(label+' · '+option[1])}">${escape(option[1])}</summary>
    ${choices.map(([key,text]) => control('choose','',escape(text),'',`data-picker="${id}" data-value="${escape(key)}" aria-pressed="${key === option[0]}"`)).join('')}</details></div>`;
}
function policyControls(plan) {
  const lanes = activeLanes(plan).map(lane => [lane.id, laneName(lane.id) + ' · ' + plural(plan.lanes[lane.id].trucks, 'truck')]);
  return `${tapPicker('service-lane','First lane to give up a truck for service',lanes,plan.serviceLane)}
    ${plan.nodes.fairhaven ? `${tapPicker('cedar-first','First pickup at Cedar',CEDAR_ORDER.map(id => [id,NODE_NAMES[LANE_NAMES[id].to].name]),plan.cedarFirst)}
    <p>Cedar normally packs about 31 pallets a day and produces less in heatwaves. Remaining food loads in this order · ${CEDAR_ORDER.filter(id => id !== plan.cedarFirst).map(id => NODE_NAMES[LANE_NAMES[id].to].name).join(' → ')}.</p>` : ''}`;
}

function weekDetails(current, proposed, signing, changed) {
  const scheduleChanged = current.some((day, index) => JSON.stringify(day.shop) !== JSON.stringify(proposed[index].shop));
  const base = signing ? 'if you wait' : 'current';
  const next = signing ? 'if you sign' : 'proposed';
  return `${weekSummary(current, proposed, signing)}
    ${serviceSchedule(current, 'Shop schedule · ' + base)}
    ${scheduleChanged ? serviceSchedule(proposed, 'Shop schedule · ' + next) : ''}
    ${dailyForecast(current, 'Next 7 days · ' + base)}
    ${changed ? dailyForecast(proposed, 'Next 7 days · ' + next) : ''}`;
}

function shopCoverPolicy() {
  const plan = policyFor(state);
  const current = forecastWeek(state);
  const samePolicy = plan.serviceLane === (state.serviceLane ?? DEFAULT_SERVICE_LANE) && plan.cedarFirst === firstCedarPickup(state);
  const proposed = samePolicy ? current : forecastWeek(plan);
  const changed = !samePolicy && JSON.stringify(current) !== JSON.stringify(proposed);
  return `<section class="panel route-plan">${cardHeader('Shop-cover policy','route','','','forecast')}<div class="fleet-body">
    ${policyControls(plan)}${disruptionNotices(state, state.day)}
    ${weekDetails(current, proposed, false, changed)}
    ${control('apply-policy', '', changed ? 'Apply dispatch policy' : 'No change over the next 7 days', 'primary-button', changed ? '' : 'disabled')}
  </div></section>`;
}

function fairhavenOffer() {
  if (state.nodes.fairhaven || state.day < FAIRHAVEN_DAY) return '';
  const donors = [...state.fleet].sort((a,b) => Number(truckLane(state,b.id) === 'idle') - Number(truckLane(state,a.id) === 'idle')).map(t => {
    const at = truckLane(state, t.id);
    return [String(t.id), truckName(t) + ' · ' + (at === 'idle' ? 'idle maintenance spare' : laneName(at))];
  });
  const donor = donors.some(([id]) => id === preferredDonor) ? preferredDonor : donors[0][0];
  const signed = signFairhaven(state, truckLane(state, Number(donor)), Number(donor));
  const available = signed !== state;
  const plan = policyFor(signed);
  return `<section class="panel route-plan dispatch-letter">${letterhead('fairhaven')}${cardHeader('Supply Fairhaven Foods','route','','','forecast')}<div class="fleet-body">
    <p>Open the permanent 47 km food route from Cedar for ${dollars(FAIRHAVEN_COST)}. Waiting keeps your cash and assignments.</p>
    ${tapPicker('fairhaven-donor','Truck for Fairhaven',donors,donor)}
    ${available ? `<details class="week-detail"><summary>Dispatch policy if you sign</summary>${policyControls(plan)}</details>
      ${weekDetails(forecastWeek(state), forecastWeek(plan), true, true)}` : '<p>More cash is needed to open this route.</p>'}
    <details class="week-detail"><summary>Recent market service</summary>${marketHistory()}</details>
    ${control('sign-fairhaven', '', 'Open direct route · ' + dollars(FAIRHAVEN_COST), 'primary-button', `data-value="${donor}" ${available ? '' : 'disabled'}`)}
  </div>${signature('fairhaven')}</section>`;
}

function marketHistory() {
  return Object.entries(state.marketHistory ?? {}).map(([id, days]) => {
    const missed = days.reduce((sum, day) => sum + day.missed, 0);
    const withheld = days.reduce((sum, day) => sum + (day.withheld ?? 0), 0);
    const cargos = id === 'fairhaven' ? ['food'] : id === 'westbank' ? ['materials'] : ['food', 'materials'];
    const trend = cargos.map(cargo => {
      const delta = seasonalChange(state.day + 7, id, cargo) - seasonalChange(state.day, id, cargo);
      return `${cargo} ${delta > 0 ? '+' : ''}${delta}`;
    }).join(', ');
    const records = days.filter(d => d.demand).map(d => {
      const contract = d.after - d.before - d.serviceChange;
      const runs = state.dispatchHistory?.find(row => row.day === d.day)?.lanes ?? {};
      const shortLanes = d.missed ? cargos.flatMap(cargo => {
        const lanes = Object.entries(runs).filter(([lane]) => LANE_NAMES[lane].to === id && LANE_NAMES[lane].cargo === cargo);
        if (lanes.reduce((n, [, run]) => n + run.quantity, 0) >= d.demand[cargo]) return [];
        return lanes.map(([lane, run]) => laneName(lane) + ' · ' + laneResult(lane, run));
      }) : [];
      return `<p>Day ${d.day} · ${cargos.map(c => d.demand[c] + ' ' + c).join(', ')} ordered · ${d.missed} unfilled · ${d.terms} order.${d.withheld ? ' Outside your allocation · ' + d.withheld + ' pallets.' : ''}${d.pausedThrough >= d.day ? ' Regular orders resume day ' + (d.pausedThrough + 1) + '.' : ''}
        ${d.rival?.map(r => `${r.cargo} split · you ${r.player}, Tideway ${r.booked} (${r.delivered} delivered${r.reason ? ', ' + r.reason : ''}).`).join(' ') ?? ''}
        Confidence ${d.before} → ${d.after} (service ${d.serviceChange >= 0 ? '+' : ''}${d.serviceChange}${contract ? ', bookings and rival bids ' + contract : ''}).${shortLanes.length ? '<br>' + shortLanes.join('<br>') : ''}</p>`;
    }).join('');
    return `<p><strong>${NODE_NAMES[id].name}</strong> · Days ${days[0].day}–${days.at(-1).day}: ${plural(missed, 'ordinary pallet')} unfilled.${withheld ? ` Business outside your allocation · ${withheld} pallets.` : ''} Confidence ${days[0].before} → ${days.at(-1).after}.${cargos.some(c => seasonalChange(state.day + 7,id,c) !== seasonalChange(state.day,id,c)) ? ` Seasonal change by day ${state.day + 7} · ${trend} pallets per day.` : ''}</p>
      <details class="week-detail"><summary>${NODE_NAMES[id].name} order history</summary>${records || 'Detailed orders begin next day.'}</details>`;
  }).join('');
}

function reliefOffer(forecast) {
  const quantity = reliefLot(state);
  if (!quantity) return '';
  const candidate = buyReliefFood(state);
  const cost = quantity * RELIEF_PRICE;
  const proposed = candidate !== state ? forecastDay(candidate) : null;
  return `<section class="panel">${cardHeader('Crossroads wholesale food','warehouse')}<div class="fleet-body">
    <p>During Cedar’s harvest shortage, a wholesaler delivers one lot per operating day. This lot puts ${quantity} food pallets into Crossroads now for ${dollars(cost)}.</p>
    ${proposed ? `<p>Tomorrow’s food deliveries · ${forecast.delivered.food} without the lot, ${proposed.delivered.food} with it. Projected closing cash · ${dollars(state.cash + forecast.profit)} without, ${dollars(candidate.cash + proposed.profit)} with.</p>` : '<p>Insufficient cash for this lot.</p>'}
    ${control('buy-relief', '', 'Buy food · ' + dollars(cost), 'primary-button', proposed ? '' : 'disabled')}</div></section>`;
}

export const rules = {
  loading: { title: 'Loading and ice', paragraphs: [foodHandling, `${icon('truck')} Standard · 12 food or 14 materials. ${icon('flatbed')} Flatbed · 8 food, 18 materials or one beam. ${icon('snowflake')} Refrigerated · 10 food or 10 materials.`, 'Trucks load in assignment order.'] },
  weather: { title: 'Weather', paragraphs: [Object.values(CONDITIONS).map(w => w.name + ' · ' + w.detail).join('<br>')] },
  workshop: { title: 'Workshop and wear', paragraphs: [`The starting trucks have different service histories. Wear follows distance hauled. From 5,400 km a loaded run has a 15% breakdown risk, rising to 35% at 7,000 km. A breakdown costs $1,350 and two shop days, then returns wear to 4,400 km. An overhaul costs ${dollars(OVERHAUL_COST)} and one shop day and resets wear.`, `Shop visits use spare trucks first, then trucks from your chosen lane. Remaining cover comes from the longest staffed routes first, with food before materials on equal-length routes.`] },
  depot: { title: 'Depot, dock and away work', paragraphs: [`Stage pallets before dispatch. Every ready truck leaving Crossroads can carry up to ${LOADING_DOCK_PALLETS} extra pallets when stock and orders support it.`, `Inbound standards and refrigerated trucks move 2 pallets per truck and flatbeds move 1 food or 3 materials into Crossroads every 5 minutes away, for up to 8 hours. Live days resume on return.`] },
  confidence: { title: 'Customer confidence', paragraphs: ['Reliable service grows demand and the rate this customer pays.', `Filling every regular order earns 3 confidence. Filling at least 90% earns 1, and falling below 85% costs 2. At 80 confidence, markets served by a network with two or three optional sites add three or six daily pallets of each ordered cargo. New specials grow by four or eight pallets with larger bonuses and penalties. At 82 confidence a market adds four daily food pallets (materials at Westbank) until confidence falls below 70.`] },
  tideway: { title: 'Tideway', paragraphs: [rivalryRules, `Tideway reserves space for one special, then serves the lowest-confidence customer first. Ties use market ID, then food before materials. Regular deliveries averaging 10 or 20 pallets over five operating days fund six more spaces each. Below 16 or 6, the larger fleets contract. From 30 spaces Tideway can bid for Lakeside beams, use the Lakeside bypass in a closure and reserve Westbank sample space before regular runs. Rain removes four spaces. A fuel spike buys about three quarters of normal capacity.`, `From day 16, an unaccepted fair or bridge crew booking goes to Tideway if it can carry the whole job when the offer expires. On deadline day, it first bids to finish a missed booking. Next it tries expired crew and fair offers, then one unfilled beam. Tideway can cover eight pallets of steel for a beam. A successful bid costs one customer confidence point. Consecutive beam wins at the same market cost one point at the start of the run.`] },
  beams: { title: 'Construction beams', paragraphs: [handling, `These orders pay separately from regular pallet orders. Tideway can bid for one beam left unfilled each day.`, `From day 15, a market orders one beam at 40 confidence after receiving 18 materials in the last three days. At 70 confidence it orders two after 33 materials, or 27 during strong seasonal materials demand.`] },
  sites: { title: 'Sites', paragraphs: ['First dispatch replaces the current priority. With the current priority, existing depot market lanes load ahead of this route.', 'While you wait, Tideway can earn eight daily pallets by delivering three four-pallet samples. Expanded Tideway reserves samples ahead of regular runs.', Object.values(SITES).map(site => site.node.name + ' · ' + site.terms).join('<br>'), 'A qualifying day means your trucks delivered at least 80% of Lakeside’s total materials order.'] },
  forecast: { title: 'Forecast assumptions', paragraphs: [weekAssumptions] },
};

function ruleLink(id) {
  return control('rules', 'How this works · ' + rules[id].title, icon('info'), 'rule-link', `data-value="${id}"`);
}

const sheet = document.createElement('dialog');
sheet.className = 'rules-sheet';
sheet.setAttribute('aria-labelledby', 'rules-title');
document.body.append(sheet);

function openRules(id) {
  sheet.innerHTML = `<header><h2 id="rules-title">Rules</h2><button type="button" class="sheet-close" aria-label="Close rules">${icon('x')}</button></header><nav class="divider-index" aria-label="Rule dividers">${Object.entries(rules).map(([key,section]) => `<button data-page="${key}">${section.title}</button>`).join('')}</nav>${Object.entries(rules).map(([key, section]) =>
    `<section id="rule-${key}"><h3>${section.title}</h3>${section.paragraphs.map(text => '<p>'+text+'</p>').join('')}${key === 'depot' ? awaySettings(false) : ''}</section>`).join('')}`;
  sheet.showModal();
  sheet.querySelector('#rule-' + id)?.scrollIntoView();
}
sheet.addEventListener('click', event => {
  const divider = event.target.closest('[data-page]');
  if (divider) sheet.querySelector('#rule-' + divider.dataset.page).scrollIntoView();
  if (event.target.closest('[aria-label="Close rules"]')) sheet.close();
  if (event.target.closest('[data-action="away"]')) {
    state.awayEnabled = !state.awayEnabled;
    save();
    sheet.querySelector('.away-work').outerHTML = awaySettings(false);
    render();
  }
});
const growthPlans = {};
function invitation(id) {
  return growthProgress(state,id).split(' · ').map(part => {
    const match = part.match(/(\d+)\/(\d+)/);
    if (!match) return escape(part);
    const label = part.replace(match[0],match[1] + ' of ' + match[2]);
    return `<label class="quantity">${escape(label)}<progress value="${match[1]}" max="${match[2]}"></progress></label>`;
  }).join('');
}

function growthOffer(id) {
  if (state.nodes[id]) return '';
  const site = SITES[id];
  const available = state.growth?.offers[id];
  const selected = growthPlans[id] ?? {};
  const truck = state.fleet.find(t => t.id === selected.truck);
  const plan = truck ? openSite(state, id, truck.id, selected.first) : state;
  let comparison = '';
  if (plan !== state) {
    const wait = forecastWeek(state), open = forecastWeek(plan);
    const loads = (days, lane) => Math.round(days.reduce((n, day) => n + (day.laneLoads[lane] ?? 0), 0));
    const donor = truckLane(state, truck.id);
    comparison = `<p>${truckName(truck)} · ${donor === 'idle' ? 'uses your maintenance spare' :
      laneName(donor) + ' · weekly freight ' + loads(wait, donor) + ' → ' + loads(open, donor)}.
      ${site.node.name} lane · ${loads(open, site.lane.id)} materials expected in seven days. Crossroads → Lakeside materials · ${loads(wait, 'crossroads-lakeside-materials')} → ${loads(open, 'crossroads-lakeside-materials')} pallets.</p>
      ${id === 'westbank' ? `<p>If you wait, Tideway holds the first order in ${Math.round(wait.at(-1).westbankRival * 100)}% of this week’s forecast scenarios.</p>` : ''}
      ${weekSummary(wait, open, true)}
      ${control('open-site', '', 'Open ' + site.node.name + ' · ' + dollars(site.cost), 'primary-button', `data-value="${id}"`)}`;
  }
  return `<section class="panel route-plan dispatch-letter">${letterhead(id)}${cardHeader(site.node.name,'map-pin','','','sites')}<div class="fleet-body">
    <p>Opening cost ${dollars(site.cost)}. </p>
    <p>${available ? 'Invitation earned on day ' + available : 'Invitation requirements'}</p>${invitation(id)}
    ${id === 'westbank' ? `<p>${state.growth?.tidewayFirst ? 'Tideway signed first on day ' + state.growth.tidewayFirst + ' and holds eight daily pallets. Open to serve the balance and bid for trials.' :
      ' Full samples delivered · ' + (state.growth?.samples ?? 0) + '/3.'}</p>` : ''}
    ${available ? `${tapPicker('growth-truck-'+id,'Truck for '+site.node.name,[['','Wait · keep current assignments'],...state.fleet.map(t => {
      const from = truckLane(state,t.id);
      return [t.id,truckName(t)+' · '+(from === 'idle' ? 'idle maintenance spare' : laneName(from))];
    })],truck?.id,`data-growth="${id}"`)}
    ${truck ? control('first-dispatch','','Give the new lane first dispatch · '+(selected.first ? 'Yes' : 'No'),'',
      `id="growth-first-${id}" data-value="${id}" aria-pressed="${Boolean(selected.first)}"`) : ''}
    ${state.cash < site.cost ? '<p>More cash is needed to open this site.</p>' : comparison}` : ''}</div>${signature(id)}</section>`;
}

function contractsPanel() {
  const offers = state.offers;
  const forecast = forecastDay(state);
  const contracts = [...state.contracts].sort((a, b) => {
    const direction = Number(b.status === 'active') - Number(a.status === 'active');
    return direction || b.dueDay - a.dueDay;
  });
  const contractBlock = (id, title, items, empty) =>
    `<section class="panel contract-panel" aria-labelledby="${id}">
      ${cardHeader(title,'clipboard-list',id)}
      <div class="contract-list">${items.length ? items.map((contract) => contractCard(contract, forecast)).join('') : `<p class="empty-state">${empty}</p>`}</div>
    </section>`;
  return `<div class="detail-grid contracts-grid">    ${contractBlock('contract-offers-title', 'Available offers', offers, 'New customer offers appear as the network runs.')}
    ${contractBlock('accepted-contracts-title', 'Accepted contracts', contracts, 'Accepted commitments and their progress appear here.')}
    <section class="panel">${cardHeader('Construction spot orders','beam','','','beams')}<div class="fleet-body">
      ${['northmarket', 'lakeside'].map(id => control('review-lane', '', icon('beam') + ' ' + NODE_NAMES[id].name + ' · ' + forecast.beams[id].confidence + ' confidence · ' + forecast.beams[id].recentMaterials + ' materials in 3 days · ' + plural(forecast.beams[id].ordered, 'beam') + ' tomorrow', 'text-button', `data-value="steelworks-${id}"`)).join(' ')}
    </div></section>
    ${state.day >= RIVAL_DAY ? `<section class="panel fleet-body dispatch-letter tideway">${letterhead('tideway')}${cardHeader('Tideway bids','route','','','tideway')}${Object.entries(state.nodes).filter(([,n]) => n.tideway).map(([id,n]) => `<p>${NODE_NAMES[id].name} · ${marketSplit(id)} ${marketWarning(n,state.day)}</p>`).join('')}${rivalDispatch(forecast.rival, forecast.rival?.routes.filter(route => route.booked))}${signature('tideway')}</section>` : ''}
    ${reliefOffer(forecast)}



  </div>`;
}

function awaySettings(withLink = true) {
  const minutes = Math.ceil((AWAY_BLOCK_MS - state.awayElapsed) / 60_000);
  return `<section class="away-work" aria-label="Away work settings">
    <div class="away-copy"><header><h2>Depot consolidation</h2>${withLink ? ruleLink('depot') : ''}</header>
      ${state.awayEnabled && state.awayElapsed ? `<p class="away-remainder">About ${plural(minutes, 'minute')} away until the next batch.</p>` : ''}
    </div>
    ${control('away', 'Away work', `${icon('warehouse')} Away work <strong>${state.awayEnabled ? 'On' : 'Off'}</strong>`, 'text-button away-toggle',
      `aria-pressed="${state.awayEnabled}"`)}
  </section>`;
}

function returnNotice() {
  if (!returnReport) return '';
  const { blocks, capped, moved } = returnReport;
  const gains = Object.entries(moved).filter(([, quantity]) => quantity > 0)
    .map(([cargo, quantity]) => `${plural(quantity, 'pallet')} of ${CARGOS[cargo].name.toLowerCase()}`);
  const detail = gains.length
    ? `While you were away, ${gains.join(' and ')} reached Crossroads.`
    : '0 pallets consolidated. Available stock, assigned lanes, or depot space limited the batch.';
  return `<section class="return-report" aria-label="While you were away">
    <span class="heading-icon">${icon('clock-3')}</span>
    <div><h2>${count(blocks)} away-work ${blocks === 1 ? 'batch' : 'batches'} completed</h2><p>${detail} ${capped ? 'The 8-hour away-work limit applied.' : ''}</p>
      ${gains.length ? control('review-lane', '', `Review depot stock ${icon('arrow-right')}`, 'text-button', 'data-value="cedar-crossroads"') : ''}</div>
    ${control('dismiss-return', 'Dismiss return report', icon('x'), 'text-button')}
  </section>`;
}

function expiry(day) {
  return day === state.day ? 'Expires today' : day === state.day + 1 ? 'Expires tomorrow' : 'Expires day ' + day;
}

function attention(forecast) {
  const items = [];
  function add(deadline, label, action, value, anchor) {
    items.push({deadline, link: control(action, '', escape(label), 'text-button', `data-value="${value}" data-anchor="${anchor}"`)});
  }
  for (const offer of state.offers.filter(o => o.expiresDay <= state.day + 1))
    add(offer.expiresDay, NODE_NAMES[offer.nodeId].name + ' offer · ' + expiry(offer.expiresDay).toLowerCase(), 'tab', 'contracts', 'contract-offers-title');
  const marketLanes = new Map();
  for (const lane of activeLanes(state)) {
    if (NODE_NAMES[lane.to].kind !== 'market') continue;
    const key = lane.to + '/' + lane.cargo;
    const best = marketLanes.get(key);
    if (!best || state.lanes[lane.id].trucks > state.lanes[best.id].trucks) marketLanes.set(key, lane);
  }
  for (const lane of marketLanes.values()) {
    const short = shortageAt(forecast, lane.to, lane.cargo);
    if (!short) continue;
    const unit = lane.cargo === 'beams' ? 'beam' : lane.cargo + ' pallet';
    add(state.day + 1, `${NODE_NAMES[lane.to].name} · ${plural(short, unit)} short tomorrow`, 'review-lane', lane.id, 'dispatch-title');
  }
  if (forecast.shop.length) add(state.day + 1, 'Tomorrow · ' + shopText(forecast.shop), 'tab', 'fleet', 'service-lane');
  for (const route of state.report.rival?.routes ?? []) {
    const left = daysUntilTransfer(state, route);
    if (left !== null && left > 0 && left <= 2) add(state.day + left, laneName(route.lane) + ' · possible Tideway transfer in ' + plural(left, 'day'), 'review-lane', route.lane, 'dispatch-title');
  }
  const worn = state.fleet.filter(t => wearKm(t) >= WEAR_WARNING && !t.shopDays);
  if (worn.length) {
    const risk = worn.filter(t => wearKm(t) >= WEAR_RISK).length;
    add(Infinity, `${plural(worn.length, 'truck')} past wear warning · ${risk} at breakdown risk`, 'tab', 'fleet', 'fleet-assignment-title');
  }
  items.sort((a, b) => a.deadline - b.deadline);
  const list = rows => `<ul class="slip-stack">${rows.map(item => `<li class="spiked-slip">${item.link}</li>`).join('')}</ul>`;
  return `<section class="panel attention spike">${cardHeader('Needs attention','circle-alert')}
    ${items.length ? list(items.slice(0, 5)) : 'Nothing needs attention today.'}
    ${items.length > 5 ? `<details class="week-detail" data-key="more-attention"><summary>and ${items.length - 5} more</summary>${list(items.slice(5))}</details>` : ''}
  </section>`;
}

function activeView() {
  if (tab === 'fleet') return fleetPanel(forecastDay(state));
  if (tab === 'contracts') return contractsPanel();
  if (tab === 'logbook') return `${disruptionNotices(state, state.day)}${dailyAccounts()}<section class="panel fleet-body">${cardHeader('Recent market service','chart-no-axes-combined','','','confidence')}
    ${marketHistory() || '<p>Service records begin with the next operating day.</p>'}
    ${(state.dispatchHistory ?? []).slice().reverse().map(day => `<details class="week-detail" data-key="receipts-${day.day}"><summary>Day ${day.day} · ${day.shop?.length ? shopText(day.shop) : 'Dispatch receipts'}</summary>
      ${disruptionNotices(day, day.day)}${beamRecord(day.beams)}
      ${Object.entries(day.lanes).map(([id, run]) => `<p>${laneName(id)} · ${laneResult(id, run)}</p>`).join('')}</details>`).join('')}
    ${dailyForecast(forecastWeek(state), 'Next 7 days')}</section>${logPanel(true)}${awaySettings()}`;
  const lane = LANE_NAMES[laneId];
  const forecast = forecastDay(state);
  return `${watching ? '' : attention(forecast)}<div class="network-grid${watching ? ' watch-grid' : ''}">
    ${freightBoard(lane, forecast)}
    ${watching ? watchPanel() : dispatchPanel(lane, forecast)}
  </div>${logPanel()}${fairhavenOffer()}${Object.keys(SITES).map(growthOffer).join('')}`;
}

function render() {
  const scroll = window.scrollY;
  const root = document.createElement('div');
  root.id = 'app';
  const [title, subtitle] = TITLES[tab];
  root.innerHTML = header() + '<main id="main"></main>';
  const main = root.querySelector('main');
  const template = document.createElement('template');
  template.innerHTML = activeView();
  for (const grid of template.content.querySelectorAll('.network-grid,.detail-grid')) grid.replaceWith(...grid.children);
  const alerts = template.content.querySelector('.attention');
  main.innerHTML = band('desk', `<header class="page-heading"><h2>${title}</h2><p>${subtitle}</p>${tab === 'network' ? control('watch',watching ? 'Exit watch mode' : 'Watch the network',watching ? 'Exit watch' : 'Watch network') : ''}<small>${saveAvailable ? 'Saved on this device' : 'Session only'}</small></header>
    <div class="morning">${metrics()}${alerts?.outerHTML ?? ''}</div><p class="service-total">Day ${state.day} · Regular service ${state.report.fillRate}%</p>${returnNotice()}`);
  alerts?.remove();
  const map = template.content.querySelector('.wall-map');
  if (map) template.content.prepend(map);
  for (const object of [...template.content.children]) {
    const plane = object.matches('.wall-map,.assignments') ? 'wall' : 'desk';
    if (main.lastElementChild.dataset.plane !== plane) main.insertAdjacentHTML('beforeend',band(plane,''));
    main.lastElementChild.firstElementChild.append(object);
  }
  morphdom(app,root,{childrenOnly:true,
    onBeforeElUpdated(from,to) {
      if (from.matches('details') && from.dataset.key === to.dataset.key && from.querySelector('summary')?.textContent === to.querySelector('summary')?.textContent) to.open = from.open;
      if (from.matches('[data-reel]') && from.dataset.reel === to.dataset.reel) return false;
      return !from.isEqualNode(to);
    }
  });
  paintOffice();
  window.scrollTo({top:scroll,behavior:'instant'});
  updateClock();
}
function paintOffice() {
  const clockFace = app.querySelector('.timeclock .card');
  motion.bind('clock',state.day,clockFace,(t,reading) => {
    clockFace.style.transform = t === 1 ? '' : gestures.punch(t);
    clockFace.querySelector('strong').textContent = String(Math.round(reading)).padStart(2,'0');
  });
  for (const [key,value] of [['cash',state.cash],['profit',state.report.profit]]) {
    const node = app.querySelector('#'+key);
    motion.bind(key,value,node,(_,reading) => {node.textContent = dollars(Math.round(reading));});
  }
  for (const tag of app.querySelectorAll('.truck-set')) {
    const truck = state.fleet.find(t => t.id === Number(tag.dataset.truck));
    const reel = tag.querySelector('[data-reel]');
    const km = truck.odometer ?? wearKm(truck);
    const key = 'odometer-'+truck.id;
    const last = motion.records.get(key);
    const paint = last?.node === reel && last.value === km ? last.paint : drums(reel,km,last?.shown ?? km,5);
    motion.bind(key,km,reel,paint,{duration:760});
    motion.bind('hook-'+truck.id,truckLane(state,truck.id),tag,t => {tag.style.transform = t === 1 ? '' : gestures.swing(t);});
  }
  for (const order of app.querySelectorAll('.contract-card')) {
    const stamp = order.querySelector('.strike');
    motion.bind(order.id,order.dataset.status,stamp,t => paintStrike(stamp,t));
  }
}
function updateClock() {
  const fill = app.querySelector('.clock-progress > div');
  if (fill) fill.style.width = `${state.elapsed / DAY_MS * 100}%`;
}

function tickLive(now) {
  state.elapsed += Math.max(0, now - lastFrame) * state.speed;
  lastFrame = now;
  const advanced = state.elapsed >= DAY_MS;
  while (state.elapsed >= DAY_MS) {
    state = advanceDay({ ...state, elapsed: state.elapsed - DAY_MS });
  }
  if (advanced) closingCash = state.cash;
  return advanced;
}

function step(now) {
  if (backgrounded || document.hidden) return;
  const advanced = tickLive(now);
  if (advanced || now - lastSaved >= 2000) save(now);
  if (advanced) render();
  else updateClock();
}

function view(next) {
  if (tab !== next || watching) {
    tab = next;
    watching = false;
    window.scrollTo(0, 0);
  }
}

function applyChoice(id,value,field) {
  if (field.dataset.lane) pendingMove = { lane: field.dataset.lane, id: Number(value) };
  else if (field.dataset.growth) growthPlans[field.dataset.growth] = { truck: Number(value), first: false };
  else if (id === 'overhaul-truck') overhaulId = Number(value);
  else if (id === 'fairhaven-donor') preferredDonor = value;
  else if (id === 'service-lane') draftService = value;
  else if (id === 'cedar-first') draftCedar = value;
  else return;
  render();
  document.getElementById(id)?.focus({preventScroll:true});
}

app.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action]');
  if (!target || target.disabled) return;
  const previewDay = state.day;
  step(Date.now());
  if (previewDay !== state.day && ['overhaul', 'open-site', 'sign-fairhaven', 'apply-policy', 'buy-relief', 'move-truck', 'trial'].includes(target.dataset.action)) {
    announcement.textContent = 'A new day has started. Review the updated forecast.';
    return;
  }
  let { action, value, delta } = target.dataset;
  if (action.startsWith('speed-')) {value = action.slice(6); action = 'speed';}
  if (action === 'day') action = 'advance';
  if (target.dataset.anchor) requestAnimationFrame(() => document.getElementById(target.dataset.anchor)?.scrollIntoView({block:'center'}));
  let message = '';
  let transfer;
  switch (action) {
    case 'first-dispatch':
      if (growthPlans[value]) growthPlans[value].first = !growthPlans[value].first;
      break;
    case 'choose': {
      const field = target.closest('details');
      field.open = false;
      applyChoice(target.dataset.picker,value,field);
      return;
    }
    case 'lift':
      liftedTruck = liftedTruck === Number(target.dataset.truck) ? null : Number(target.dataset.truck);
      play('slide');
      break;
    case 'hang':
      if (!liftedTruck && target.dataset.destination !== 'idle') {
        laneId = target.dataset.destination;
        view('network');
        requestAnimationFrame(() => document.getElementById('dispatch-title')?.scrollIntoView({block:'center'}));
      }
      if (liftedTruck) {
        const tag = app.querySelector(`.truck-set[data-truck="${liftedTruck}"]`);
        transfer = {id:liftedTruck,from:tag.getBoundingClientRect()};
        state = moveTruck(state,liftedTruck,target.dataset.destination);
        message = 'Truck '+liftedTruck+' · '+laneName(target.dataset.destination);
        liftedTruck = null;
        play('click');
      }
      break;
    case 'sound':
      sound = !sound;
      setSound(sound).catch(() => {sound = false; render();});
      break;
    case 'rules': openRules(value || 'loading'); return;
    case 'trial':
      state = toggleTrial(state, value, target.dataset.cargo);
      break;
    case 'apply-policy':
      state = policyFor(state);
      draftService = draftCedar = undefined;
      message = 'Dispatch policy saved.';
      break;
    case 'move-truck':
      state = moveTruck(state, Number(target.dataset.truck), value);
      pendingMove = undefined;
      break;
    case 'buy-refrigerated':
      state = buyTruck(state, 'refrigerated');
      break;
    case 'buy-flatbed':
      state = buyTruck(state, 'flatbed');
      break;
    case 'overhaul':
      state = overhaulTruck(state, overhaulId);
      break;
    case 'open-site': {
      const plan = growthPlans[value];
      if (!plan) break;
      const next = openSite(state, value, plan.truck, plan.first);
      if (next !== state) {
        state = next;
        laneId = SITES[value].lane.id;
        view('network');
        message = SITES[value].node.name + ' opens for dispatch tomorrow.';
      }
      break;
    }
    case 'sign-fairhaven': {
      const next = signFairhaven(state, truckLane(state, Number(value)), Number(value));
      if (next !== state) {
        state = policyFor(next);
        draftService = draftCedar = undefined;
        laneId = FAIRHAVEN_ROUTE.id;
        view('network');
        message = 'Fairhaven Foods signed. One truck is assigned to the direct route.';
      }
      break;
    }
    case 'tab':
      view(value);
      break;
    case 'view':
      mapView = value;
      break;
    case 'watch':
      watching = !watching;
      if (watching) window.scrollTo(0, 0);
      break;
    case 'watch-speed':
      state.speed = state.speed === 4 ? 1 : 4;
      state.liveRate = state.speed;
      message = `Day speed set to ${state.speed}×.`;
      break;
    case 'node':
      laneId = selectForNode(value, forecastDay(state));
      message = `${laneDescription(LANE_NAMES[laneId])} selected.`;
      break;
    case 'lane':
      laneId = value;
      message = `${laneDescription(LANE_NAMES[laneId])} selected.`;
      break;
    case 'review-lane':
      laneId = value;
      view('network');
      break;
    case 'assign': {
      const next = assignTrucks(state, value, Number(delta));
      if (next !== state) message = `${plural(next.lanes[value].trucks, 'truck')} assigned to ${laneDescription(LANE_NAMES[value])}.`;
      state = next;
      break;
    }
    case 'priority':
      state = setPriority(state, value);
      message = state.priority ? `${laneDescription(LANE_NAMES[value])} prioritized.` : 'Lane priority cleared.';
      break;
    case 'buy-relief':
      state = buyReliefFood(state);
      message = 'Wholesale food delivered to Crossroads.';
      break;
    case 'buy': {
      const next = buyTruck(state);
      if (next !== state) message = 'One truck purchased and available for assignment.';
      state = next;
      break;
    }
    case 'buy-dock': {
      const next = buyLoadingDock(state);
      if (next !== state) message = 'Crossroads loading dock installed.';
      state = next;
      break;
    }
    case 'accept': {
      const next = acceptContract(state, value);
      if (next !== state) {
        message = 'Contract accepted.';
        // The same numbered form transfers from the tray to the accepted file.
        play('stamp',.2);
        requestAnimationFrame(() => document.getElementById('order-'+value)?.scrollIntoView({block:'center',behavior:'instant'}));
      }
      state = next;
      break;
    }
    case 'pause':
      state.speed = state.speed ? 0 : state.liveRate;
      message = state.speed ? 'Operations resumed.' : 'Operations paused.';
      break;
    case 'speed':
      play('click');
      state.speed = Number(value);
      state.liveRate = state.speed;
      message = `Day speed set to ${state.speed}×.`;
      break;
    case 'away':
      state.awayEnabled = !state.awayEnabled;
      message = state.awayEnabled ? 'Away work enabled.' : 'Away work disabled.';
      break;
    case 'advance':
      state = advanceDay({ ...state, elapsed: 0 });
      closingCash = state.cash;
      message = `Day ${count(state.day)}.`;
      break;
    case 'dismiss-return':
      returnReport = undefined;
      break;
  }
  save();
  render();
  if (transfer) flyTag(app.querySelector(`.truck-set[data-truck="${transfer.id}"]`),transfer.from);
  if (message && announcement) announcement.textContent = message;
});

function suspend(now) {
  if (backgrounded) return;
  tickLive(now);
  backgrounded = true;
  save(now);
}

function resume(now) {
  if (!backgrounded || document.hidden) return;
  backgrounded = false;
  restoreAfterAbsence(state, now);
  lastFrame = now;
  save(now);
  render();
}

function restoreAfterAbsence(previous, now) {
  const result = catchUp(previous, now);
  state = result.state;
  returnReport = result.away.blocks ? result.away : undefined;
}

document.addEventListener('visibilitychange', () => (document.hidden ? suspend : resume)(Date.now()));
window.addEventListener('pagehide', () => suspend(Date.now()));
window.addEventListener('pageshow', (event) => {
  if (event.persisted) resume(Date.now());
});

try {
  const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
  if (saved?.version === fresh.version && saved.nodes && saved.lanes && Number.isFinite(saved.savedAt)) {
    restoreAfterAbsence(saved, Date.now());
  }
} catch {
  // Play can continue when a stored save cannot be loaded.
}
closingCash = state.cash;
try {
  const tape = JSON.parse(localStorage.getItem(SAVE_KEY+'-tape'));
  if (tape?.day === state.day && Number.isFinite(tape.cash)) closingCash = tape.cash;
} catch { /* The tape can also open from the current balance. */ }
lastFrame = Date.now();
save(lastFrame);
render();
window.setInterval(() => step(Date.now()), 200);
