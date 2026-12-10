import { goals, contracts, commitments, memos, interruption, seasonDial, pausesFor } from './office.js';
import { fleetMismatches, rankedMoves, decisionLens, pairedPlan, reconcile } from './planning.js';
import { engraving } from '../art.js';
import {
  activeLanes,
  allLanes,
  TRUCK_TYPES,
  DAY_MS,
  FAIRHAVEN_COST,
  LOADING_DOCK_COST,
  roster,
  truckLane,
  truckPayload,
  moveTruck,
  forecastDay,
  signFairhaven,
  advanceDay,
  buyTruck,
  truckPrice,
  buyLoadingDock,
  catchUp,
  acceptContract,
  setPriority,
  forecastWeek,
  openSite,
  buyReliefFood,
  firstCedarPickup,
  DEFAULT_SERVICE_LANE,
  CEDAR_ORDER,
  networkNotices,
  DISRUPTIONS,
  CONDITIONS,
  FUEL_RATE,
  FUEL_SPIKE,
} from '../sim.js';
import { condition, overhaulTruck, wearKm, OVERHAUL_COST } from '../upkeep.js';
import { icon } from '../icons.js';
import { alertChain, depotSupply, gapKey, nextGap, shortageCause } from './alerts.js';
import { laneChoices, bodyCapacities, transferText, moveOutlook } from './choices.js';
import { docketLimit, bottleneckText, conditionsNote, loadNote, laneTarget } from './docket.js';
import { loadBar } from './load-bar.js';
import { routeBanner } from './route-art.js';
import { mark } from './marks.js';
import { toggleTrial } from '../rival.js';
import { SITES, growthProgress } from '../growth.js';
import {
  rules,
  dailyForecast, sparkline,
  marketHistory,
  weekSummary,
  priorityReport,
  rivalDispatch,
  laneResult,
} from './reports.js';
import fleetPoster from '../art/print/fleet-poster.webp';
import { atlas, stationDetails, stationNow, routeLoadBox, routeLoadCargo, marker, shortageAlert } from './map.js';
import { mail, correspondence, line } from './mail.js';
import {
  number,
  money,
  no,
  names,
  short,
  cargoName,
  cargoIcon,
  button,
  closeButton,
  header,
  nav,
  truckArt,
  row,
  wear,
  stamp,
  roadName,
} from './paper.js';

let state, forecast, current, laneId, donorId, session;
let alertKey;
let activeLetter, awayReport, details;
let firstDispatch = false;
let letterPolicy = {};
let policyDraft = {};
let sound = true,
  suspended = document.hidden,
  last = Date.now(),
  lastSave = 0;
let saveFailed = false;
const views = ['map', 'contract', 'fleet', 'ledger'];
let context;
const root = document.querySelector('#dispatch');
const dialog = document.querySelector('#panel');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const laneById = (id) => allLanes.find((l) => l.id === id);
const truckById = (id) => state.fleet.find((t) => t.id === Number(id));
const currentLane = () => laneById(laneId);
const ctl = (action, label, glyph, key, cls = '') => button(action, icon(glyph) + label, key, 'control ' + cls);
const currentFile = () => {
  const files = mail(state);
  return files.find((f) => f.id === activeLetter) ?? files[0];
};
const allowedView = (key) => views.includes(key) || (session.specimen && key === 'controls');
const escapeText = (text) =>
  String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const title = (kicker, heading) =>
  `<div class="paper-title"><div class="eyebrow">${kicker}</div><h1>${heading}</h1></div>`;
function loadingForecast(lane, run) {
  const unit = lane.cargo === 'beams' ? ' bm' : ' plt';
  const demand = lane.to === 'crossroads' ? 'Depot space' : 'Unfilled order';
  return `<section class="loading-forecast"><h3>Loading forecast <small>Day ${forecast.day}</small></h3>
    <dl>${line('Stock at loading', number(run.stock) + unit)}${line(demand + ' at loading', number(run.remaining) + unit)}
    ${line('Fuel for this lane', money(run.fuel))}</dl></section>`;
}
// Every truck as a small chip: body silhouette, number, and what it would carry on this route.
// Free trucks come first without a heading; the rest are grouped under the route they are on now.
function truckChips(lane) {
  const unit = lane.cargo === 'beams' ? 'bm' : 'plt';
  const chip = t => {
    const home = truckLane(state, t.id);
    const here = home === lane.id;
    const payload = truckPayload(t.type, lane, forecast.weather, state.loadingDock);
    const blocked = t.shopDays ? 'in the workshop' : !payload ? 'cannot carry ' + cargoName[lane.cargo].toLowerCase() : '';
    const where = here ? 'on this route' : home === 'idle' ? 'free' : 'on ' + roadName(laneById(home));
    return `<button type="button" class="truck-chip${here ? ' here' : ''}" data-truck="${t.id}" ${blocked || here ? 'aria-disabled="true"' : ''}
      aria-label="No. ${no(t.id)}, ${TRUCK_TYPES[t.type].label}, ${payload} ${unit} here, ${blocked || where}. Tap to assign it here.">
      ${mark(t.type)}<b>${no(t.id)}</b><small>${payload} ${unit}.</small></button>`;
  };
  const byLane = new Map();
  for (const t of state.fleet) {
    const home = truckLane(state, t.id);
    if (!byLane.has(home)) byLane.set(home, []);
    byLane.get(home).push(t);
  }
  const tray = list => `<div class="chip-tray">${list.map(chip).join('')}</div>`;
  const free = byLane.has('idle') ? tray(byLane.get('idle')) : '';
  // One box per road, all the same colour, with a cargo-coloured section inside
  // for each cargo that road carries. Boxes take only the room they need.
  const roads = new Map();
  // This route's road comes first, so its other cargo sits right beside it.
  const sameRoad = l => l.from === lane.from && l.to === lane.to;
  const ordered = [...activeLanes(state)].sort((a, b) => sameRoad(b) - sameRoad(a) || (b.id === lane.id) - (a.id === lane.id));
  for (const l of ordered) {
    if (!byLane.has(l.id)) continue;
    const key = l.from + '>' + l.to;
    if (!roads.has(key)) roads.set(key, []);
    roads.get(key).push(l);
  }
  const boxes = [...roads.values()].map(lanes => {
    const l = lanes[0];
    const parts = lanes.map(r => `<div class="chip-cargo cargo-${r.cargo}"><h5><button type="button" class="cargo-peek" data-lane="${r.id}" aria-haspopup="dialog">${cargoName[r.cargo]}</button></h5>${tray(byLane.get(r.id))}</div>`).join('');
    return `<div class="chip-road"><h4>${button(activeLanes(state).some(r => r.id !== l.id && r.from === l.from && r.to === l.to) ? 'bundle' : 'route', roadName(l), l.id, 'road-link')}</h4><div class="chip-parts">${parts}</div></div>`;
  }).join('');
  return `<section class="truck-chips">${free}${boxes || (free ? '' : '<p class="chip-none">Every truck is on this route.</p>')}</section>`;
}
// The trucks on this route, as rows like the fleet roster's; each leads to its row there.
function routeRoster(lane) {
  const trucks = state.fleet.filter(t => truckLane(state, t.id) === lane.id);
  return trucks.length ? `<div class="roster route-roster">${trucks.map(t => row(t, state, 'roster-truck', forecast)).join('')}</div>` : '';
}
// Put a dragged truck on the open route, keeping the route popup open.
function assignToRoute(id) {
  const truck = truckById(id), lane = currentLane();
  if (!truck || !lane || draft) return;
  if (truckLane(state, id) === lane.id) { announce('No. ' + no(id) + ' is already on this route.'); return; }
  if (truck.shopDays) { announce('No. ' + no(id) + ' is in the workshop.'); return; }
  if (!truckPayload(truck.type, lane, forecast.weather, state.loadingDock)) {
    announce('No. ' + no(id) + ' cannot carry ' + cargoName[lane.cargo].toLowerCase() + '.'); return;
  }
  // Keep the trucks where they were on screen, so several can be tapped in a row.
  const body = () => document.querySelector('#panel .panel-body');
  const top = body()?.scrollTop ?? 0;
  update(moveTruck(state, id, lane.id));
  refreshPanel();
  if (body()) body().scrollTop = top;
  announce('No. ' + no(id) + ' → ' + roadName(lane), 2400, .16);
}
// Fuel for the whole route, worked out: trucks that load × the round trip × the rate per km.
function fuelSum(lane, run) {
  const rate = FUEL_RATE * (forecast.weather === 'fuel-spike' ? FUEL_SPIKE : 1);
  const trucks = run.dispatched;
  const working = trucks ? `${trucks} ${trucks === 1 ? 'truck' : 'trucks'} × ${lane.km * 2} km there and back × $${rate.toFixed(2)} per km` :
    'No truck loads, so none drives';
  return `<section class="fuel-sum"><div class="formline"><dt>Fuel</dt><dd>${money(run.fuel)}</dd></div><small>${working}${
    forecast.weather === 'fuel-spike' ? ' · fuel spike' : ''}</small></section>`;
}
function addedLoad(lane, gain) {
  return '+' + gain + ' ' + (lane.cargo === 'beams' ? 'beam' : 'pallet') + (gain === 1 ? '' : 's');
}
function allocation(lane, run) {
  const { options } = laneChoices(state, forecast, lane);
  const limit = docketLimit(lane, run);
  const idle = options.find(option => option.from === 'idle');
  if (idle) {
    const { truck, gain } = idle;
    return `<div><b>No. ${no(truck.id)} · ${TRUCK_TYPES[truck.type].label}</b><small>${bottleneckText(lane,run,short[lane.from])} Idle · ${addedLoad(lane, gain)} ${loadNote(truck.type,lane,forecast.weather,state.loadingDock)}</small></div>${ctl('choices', 'Options', 'clipboard-list', lane.id)}${ctl('allocate', 'Assign', 'plus', truck.id, 'solid')}`;
  }
  let reason;
  if (options.length) reason = 'A transfer can reduce the total shortage.';
  else if (run.blocked === 'closed') reason = 'The road is closed tomorrow.';
  else if (run.remaining <= run.quantity) {
    if (lane.to === 'crossroads') reason = 'All depot space for this cargo is booked.';
    else reason = run.remaining ? 'Tomorrow’s orders are already covered.' : 'No orders for this cargo tomorrow.';
  } else if (run.stock <= run.quantity) {
    reason = run.stock ? 'All available stock is booked to ship.' : 'No stock available to load tomorrow.';
  } else if (limit === 'crew') reason = 'The depot loading crew is at capacity.';
  else reason = 'No move here reduces the two-day total shortage.';
  return `<div><b>Dispatch limit</b><small>${reason}</small></div>${ctl('choices', 'Options', 'clipboard-list', lane.id)}`;
}
function laneSheet(l, gap = null) {
  const run = forecast.lanes[l.id];
  const chain = gap ? `<p class="alert-chain">${icon('circle-alert')}<span>${alertChain(gap, l)}</span></p>` : '';
  if (drawer === 'peek') return `<article class="lane-peek paper"><div><strong>${short[l.from]} → ${short[l.to]}</strong><small>${cargoName[l.cargo]} · ${run.assigned} ${run.assigned===1?'truck':'trucks'} · ${run.quantity}/${laneTarget(l,run).target} due</small>${gap ? '<small class="peek-cause">'+(gap.nodeId!==l.to?alertChain(gap,l):bottleneckText(l,run,short[l.from]))+'</small>' : ''}</div>${button('drawer','Docket','half','control')}${closeButton('fold')}</article>`;
  return `<article class="lane-paper paper ${drawer}">${button('drawer',drawer==='half'?'Full detail':'Peek',drawer==='half'?'full':'peek','quiet')}
    <div class="docket-top"><span>${icon('route')} Lane docket</span>${button('dispatch-order', state.priority === l.id ? 'First dispatch' : 'Priority', l.id, 'priority-link')}${closeButton('fold')}</div>
    <h2 tabindex="-1">${short[l.from] === 'Cedar' ? 'Cedar Farms' : short[l.from]} <i>→</i> ${short[l.to]}</h2>
    <div class="lane-kind">${icon(cargoIcon[l.cargo])} ${cargoName[l.cargo]}<span>•</span>${l.km} km</div>
    ${chain}
    ${loadBar(l, run, short[l.from] === 'Cedar' ? 'Cedar Farms' : short[l.from])}
    <div class="allocation">${allocation(l, run)}</div>
    ${gap?pick('pair',gapKey(gap),'Compare a two-move plan','Preview'):''}${loadingForecast(l, run)}
  </article>`;
}
function mapScreen() {
  const gap = forecast.shortage.find(g => gapKey(g) === alertKey);
  const cause = gap && shortageCause(state, forecast, gap);
  if (cause) laneId = cause.lane.id;
  else alertKey = null;
  const alerts = forecast.shortage.length;
  const boardLabel = state.stopCard ? 'Clock stopped' : alerts ? 'Board · '+alerts : 'Board';
  return `<main class="map-page ${laneId && !routeView ? 'withdrawn' : ''}"><header class="atlas-title">
    <div><small class="atlas-date"><span class="atlas-mode">${draft ? 'Draft' : 'Forecast'} · </span>Day ${forecast.day} · ${CONDITIONS[forecast.weather].name}</small><h1>Freight atlas</h1></div>
    ${button('zoom',zoomed?'−':'+','','frame-button atlas-zoom',`aria-label="${zoomed?'Zoom out':'Zoom in'}" aria-pressed="${zoomed}"`)}
    ${draft ? button('plan-park','Park in reserve','idle','frame-button park-unit') : `<div class="atlas-tools">${button('board',boardLabel,'','frame-button'+(state.stopCard?' caution':''),'aria-label="Dispatch board, '+(state.stopCard?'clock stopped: '+escapeText(state.stopCard)+', ':'')+alerts+' shortages"')}
    ${button('planner','Plan<span class="dispatch-word">&nbsp;dispatch</span>','','frame-button plan-launch','aria-label="Plan dispatch"')}</div>`}</header>
    ${atlas(state,forecast,laneId,draft?.forecast)}
    ${laneId && !draft && !routeView ? laneSheet(currentLane(),cause ? gap : null) : ''}</main>`;
}
// The truck whose route row brought the player here, marked until they leave the fleet screen.
let fleetFrom = null;
function fleetScreen() {
  const idle = roster(state, 'idle').length;
  const mismatches = fleetMismatches(state,forecast);
  const recommendations = new Map();
  const groups=new Map(['Needs attention','Spare capacity','Mismatched','Working','Reserve'].map(k=>[k,[]]));
  for(const t of state.fleet) {
    const lane=laneById(truckLane(state,t.id));
    const manifest=lane && forecast.lanes[lane.id].trucks.find(entry=>entry.id===t.id);
    let group='Working';
    if(t.shopDays || wearKm(t)>=5400) group='Needs attention';
    else if(!lane) {
      group='Reserve';
      const best = rankedMoves(state,forecast,t)[0];
      if (best && best.lens.pallets > decisionLens(state).pallets)
        recommendations.set(t.id, 'Best run · '+routeName(best.lane.id)+' (+'+(best.lens.pallets-decisionLens(state).pallets)+' plt)');
    }
    else if (mismatches.has(t.id)) {
      group='Mismatched';
      recommendations.set(t.id,'Swap with No. '+no(mismatches.get(t.id)));
    } else if(manifest && manifest.loaded<manifest.capacity) group='Spare capacity';
    groups.get(group).push(t);
  }
  return `<main class="fleet-page"><header class="fleet-mast"><div class="paper-title"><h1>Fleet roster</h1></div><div class="fleet-totals">${state.trucks} units <i>/</i> ${idle} idle</div><div class="fleet-plate"><img src="${fleetPoster}" width="1280" height="264" alt="A freight poster showing a mustard box truck, red flatbed and cream refrigerated truck"></div></header>
  <div class="tools">${button('workshop', icon('wrench') + 'Workshop', '', 'control')}${button('buy', icon('plus') + 'Purchases', '', 'control')}${ctl('policy', 'Policy', 'route', '')}</div>
  <div class="roster-labels"><span>Unit</span><span>Lane / body</span><span>Wear · km</span></div>
  <div class="roster">${[...groups].filter(([,ts])=>ts.length).map(([name,ts])=>'<h3>'+name+'</h3>'+ts.sort((a,b)=>truckLane(state,a.id).localeCompare(truckLane(state,b.id))).map(t=>{const r=row(t,state,'truck',forecast,recommendations.get(t.id));return t.id===fleetFrom?r.replace('class="roster-row"','class="roster-row came-from"'):r;}).join('')).join('')}</div></main>`;
}
function ledger() {
  const report = state.report;
  const entries=[...state.history,...(state.awayEntry?[state.awayEntry]:[])].sort((a,b)=>b.day-a.day || Number(b===state.awayEntry)-Number(a===state.awayEntry)).slice(0,8);
  return `<main class="ledger-page"><div class="paper-title"><h1>Day ledger</h1></div>
    <div class="ledger-content"><article class="tape paper"><header><h2>Operating account</h2><b>Day ${state.day}</b>${sparkline((state.dispatchHistory??[]).map(d=>d.profit),'Daily profit')}</header>
    <dl>${line('Freight revenue', money(report.revenue))}${line('Fuel', money(-report.fuel))}${line('Depot & service', money(-report.service))}${line('Contract balance', money(report.contracts))}${line('Operating profit', money(report.profit))}${line('Cash on hand', money(state.cash))}</dl></article>
    <div class="ledger-records"><div class="ledger-links">${[
      ['history', 'Dispatch history', 'ledger'],
      ['week', '7-day forecast', 'calendar'],
      ['market-history', 'Market service', 'northmarket'],
      ['region', 'Regional report', 'route'],
      ['lane-results','Lane results','route'],
    ]
      .map(([k, n, i]) => button(k, mark(i) + n, '', 'control report-link'))
      .join('')}</div>
    ${button('away','Away work · '+(state.awayEnabled?'On':'Off'),'','control',`aria-pressed="${state.awayEnabled}"`)}
    <h3>Week ahead</h3><div class="week-strip">${forecastWeek(state).map(d=>button('week','Day '+d.day+'<small>'+Math.round(d.delivered)+' plt</small><small>'+[d.disruptions.length?'Road notice':'',d.shop.length?'Workshop':'',d.deadlines.length?'Deadline':''].filter(Boolean).join(' / ')+'</small>',d.day)).join('')}</div>
    <h3>Recent entries</h3>${entries.map(e=>'<div class="log-summary"><small>Day '+e.day+' · '+escapeText(e.type)+'</small> '+escapeText(e.title)+'</div>').join('')}
    ${awayReport?.blocks ? `<p class="away-report">Away work · ${awayReport.blocks} ${awayReport.blocks === 1 ? 'batch' : 'batches'} · ${Object.values(awayReport.moved).reduce((a, b) => a + b, 0)} pallets consolidated${awayReport.capped ? ' · 8-hour limit' : ''}</p>` : ''}

    ${saveFailed ? '<p>Device storage unavailable · session only</p>' : ''}</div></div></main>`;
}
function samples() {
  const risk = { ...state.fleet[0], wear: 5500 },
    warn = { ...risk, wear: 4500 };
  return `<main class="standards paper">${title('Regional dispatch', 'Control sheet')}
   <section><h2>Atlas controls</h2><div class="sample-map">${shortageAlert(1, 'Lakeside')}${marker('crossroads', 'Crossroads Depot', 48, 36)}</div></section>
   <section><h2>Dispatch actions</h2><div class="sample-line">${ctl('allocate', 'Assign', 'plus', 9, 'solid')}${ctl('workshop', 'Workshop', 'wrench', '')}${button('none', 'Booked', '', 'control', 'disabled')}${closeButton('fold')}</div></section>
   <section><h2>Contract marks</h2><div class="sample-line">${stamp(false, state.day, Boolean(state.nodes.fairhaven))}${stamp(true, 30)}</div></section>
   <section><h2>Truck entry &amp; condition</h2>${row(state.fleet[0], state)}<div class="sample-line conditions">${wear(state.fleet[0])}${wear(warn)}${wear(risk)}${wear({ shopDays: 1 })}</div></section>
   <section><h2>Lane figures &amp; notices</h2><div class="sample-line">${button('short-note', '<small>Distance</small><b>113 km</b>', '', 'figure')}${button('alerts', icon('circle-alert') + ' 15 food short', '', 'control caution')}</div></section>
   <section><h2>Document entry</h2><dl class="terms">${line('Opening cost', money(FAIRHAVEN_COST))}${line('Nominated vehicle', button('donor', 'No. ' + no(donorId) + ' ' + icon('chevron-right'), '', 'entry-button'))}</dl></section></main>`;
}
function render() {
  const active = document.activeElement;
  const focus = root.contains(active) ? active.closest('[data-act]') : null;
  const scroller = root.querySelector('.roster, .ledger-content, .letter-well');
  const scroll = scroller?.scrollTop ?? 0;
  const oldCash = root.querySelector('.cash b')?.textContent,
    oldDay = root.querySelector('.day b')?.textContent;
  reconcile(root, `<div class="machine ${state.quietBoard?'quiet-board':''}">${header(state, sound)}${{ map: mapScreen, contract: () => correspondence(state, currentFile(), donorId, firstDispatch), fleet: fleetScreen, ledger, controls: samples }[current]()}${nav(current, state, contracts(state), mail(state))}</div>`);
  for (const control of root.querySelectorAll('.console,.tabs,.atlas-tools')) control.inert = Boolean(draft);
  for (const [sel, old] of [
    ['.cash b', oldCash],
    ['.day b', oldDay],
  ]) {
    const el = root.querySelector(sel);
    if (old && el.textContent !== old) el.classList.add('rolled');
  }
  if(oldDay && oldDay!==String(state.day)) {
    for(const [id,loads] of Object.entries(state.report.marketDeliveries)){
      const town=root.querySelector('.station[data-key="'+id+'"]');
      if(!town)continue;
      const tally=document.createElement('span');tally.className='arrival-tally';
      tally.textContent=Object.entries(loads).filter(([,q])=>q).map(([c,q])=>'+'+q+' '+c).join(' · ');
      town.append(tally);setTimeout(()=>tally.remove(),2200);
    }
  }
  if (scroller) {
    const replacement = root.getElementsByClassName(scroller.className)[0];
    if (replacement) replacement.scrollTop = scroll;
  }
  if (focus)
    root
      .querySelector(
        `[data-act="${CSS.escape(focus.dataset.act)}"][data-key="${CSS.escape(focus.dataset.key ?? '')}"]`,
      )
      ?.focus({ preventScroll: true });
  root.querySelector('.survey')?.classList.toggle('zoomed',zoomed);
  root.querySelector('.day')?.style.setProperty('--progress', (100*state.elapsed/DAY_MS)+'%');
  const roads = root.querySelector('.roads');
  if (roads) {
    roads.setCurrentTime(2 + state.elapsed / 1000);
    roads.pauseAnimations();
  }
}
function announce(message, frequency = 1400, volume = .08) {
  clearTimeout(receiptTimer);
  const notice = document.querySelector('#notice');
  notice.classList.remove('visible');
  notice.tabIndex = -1;
  const panelStatus = dialog.open && dialog.querySelector('.panel-status');
  const target = panelStatus || notice;
  target.textContent = message;
  if (!panelStatus) {
    notice.classList.add('visible');
    notice.tabIndex = 0;
  }
  noise(frequency, volume);
  receiptTimer = setTimeout(() => {
    if (panelStatus) panelStatus.textContent = '';
    else { notice.classList.remove('visible'); notice.tabIndex = -1; }
  }, 4200);

}
function update(next) {
  state = next;
  save();
  forecast = forecastDay(state);
  render();
}
function visit(to) {
  if (to === current) return;
  if (to !== 'fleet') fleetFrom = null;
  current = to;
  if (to==='ledger' && state.awayUnread) {state={...state,awayUnread:false};save();}
  if (to==='contract') {
    const id=currentFile()?.id;
    if (id && !state.readLetters?.includes(id)) {state={...state,readLetters:[...(state.readLetters??[]),id]};save();}
  }
  location.hash = to;
  render();
}
function pick(action, key, label, value, disabled = false) {
  return button(action, `<span>${label}</span><b>${value}</b>`, key, 'pick', disabled ? 'disabled' : '');
}
const bodyTraits = {
  standard: 'The all-rounder. Loses space to ice on long or hot food runs.',
  refrigerated: 'Keeps its full food load on long and hot runs. Carries less of everything else.',
  flatbed: 'Open deck: best for materials and the only body that carries beams. Poor for fresh food.',
};
const loadUnit = (cargo, n) => cargo === 'beams' ? (n === 1 ? 'beam' : 'beams') : 'plt';
// What a body carries of each cargo on a short run in clear weather.
function specSheet(type) {
  const body = TRUCK_TYPES[type];
  const cell = (cargo) => `<div class="spec${body[cargo] ? '' : ' none'}">${icon(cargoIcon[cargo])}<b>${body[cargo] ? body[cargo] + ' ' + loadUnit(cargo, body[cargo]) : '—'}</b><small>${cargoName[cargo]}</small></div>`;
  return `<div class="spec-sheet">${cell('food')}${cell('materials')}${cell('beams')}</div><p class="spec-trait">${bodyTraits[type]}</p>`;
}
const specLine = (type) => ['food', 'materials', 'beams']
  .filter((cargo) => TRUCK_TYPES[type][cargo])
  .map((cargo) => `${cargoName[cargo]} ${TRUCK_TYPES[type][cargo]}`).join(' · ');
function nearestRoad(hit, x, y) {
  const roads = document.elementsFromPoint(x,y).filter(el => el.matches('.road-hit'));
  if (roads.length < 2) return roads[0] ?? hit;
  let best,
    min = Infinity;
  for (const road of roads) {
    const length = road.getTotalLength(),
      matrix = road.getScreenCTM();
    for (let i = 0; i <= 60; i++) {
      const p = road.getPointAtLength((i * length) / 60).matrixTransform(matrix);
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < min) {
        best = road;
        min = d;
      }
    }
  }
  return best;
}
let planPage, draft, planUnit, receiptTimer, drawer = 'peek', zoomed = false;
// True while a route popup is open: the route stays highlighted on the map without its docket.
let routeView = false;
// Whether the route popup holds its forecast at the top; kept from one route to the next.
let forecastPinned = false;
function beginDraft() {
  if (draft) return;
  planPage = 'routes';
  draft = { base: state, forecast, steps: [], redo: [] };
  state = {...state, speed:0, stopCard:null};
  save();
  planUnit = roster(state, 'idle').find(t => !t.shopDays)?.id ?? state.fleet[0].id;
  current = 'map';
  location.hash = 'map';
}
function stage(apply, label) {
  const next=apply(state);
  if (next === state) { render();openPanel('planner');announce('Dispatch unchanged. Check availability and cash.'); return; }
  draft.redo=[];
  draft.steps.push({ state, label, apply, purchase: next.trucks > state.trucks });
  state = next;
  forecast = forecastDay(state);
  render();
  openPanel('planner');
  announce('Staged · '+label);
}
function finishDraft(commit, step = false) {
  if (!draft) return;
  const previous = draft;
  draft = null;
  if (!commit) state = previous.base;
  if(commit && previous.steps.length) state={...state,history:[{day:state.day,type:'dispatch',title:'Dispatch plan filed',detail:previous.steps.map(s=>s.label).join(' · ')},...state.history].slice(0,64)};
  if (commit && state.day===1 && !state.readMemos?.includes('opening')) {
    state = {...state, readMemos:[...(state.readMemos??[]),'opening']};
  }
  state = {...state, speed:previous.base.speed, stopCard:commit ? null : previous.base.stopCard};
  last = Date.now();
  if (step) state = advanceDay({ ...state, elapsed: 0 });
  update(state);
  close();
  if (commit) announce('Filed: ' + previous.steps.map(s => s.label).join(' • '), 750, .25);
  else announce('Draft discarded.');
}
const delta = n => (n > 0 ? '+' : '') + number(n);
function lensRow(before, after) {
  return '<small>' + delta(after.pallets-before.pallets) + ' pallets · ' + money(after.profit-before.profit) + ' profit</small>';
}
function depotOutlook() {
  const away=catchUp({...state,awayEnabled:true,awayElapsed:0},state.savedAt+8*3600000).away;
  return '<h3>Eight hours away</h3>'+Object.entries(away.moved).map(([c,v])=>line(c,v+' inbound')).join('')+Object.entries(away.limits??{}).map(([l,v])=>line(l,v)).join('')+
    pick('away','','Away work',state.awayEnabled?'On':'Off')+pick('buy','','Loading dock',state.loadingDock?'Built':money(LOADING_DOCK_COST));
}
function routeName(id) {
  const lane = laneById(id);
  return lane ? short[lane.from] + ' → ' + short[lane.to] + ' · ' + lane.cargo : 'Reserve';
}
function mapRouteIds(action, key) {
  const road = laneById(key);
  return activeLanes(state).filter(l => action === 'plan-town'
    ? l.from === key || l.to === key
    : l.from === road.from && l.to === road.to).map(l => l.id);
}
function routeRows(truck, action) {
  if (truck.shopDays) return '<p>No. '+no(truck.id)+' is booked into the workshop.</p>';
  const current = decisionLens(state);
  const rows = rankedMoves(state, forecast, truck).map(option => {
    const { lane, lens } = option;
    const notes = [];
    if (lane.id !== 'idle') {
      if (option.blocked === 'closed') notes.push('Road closed');
      const adjustment = loadNote(truck.type, lane, forecast.weather, state.loadingDock);
      if (adjustment) notes.push(adjustment);
    }
    if (option.sourceLoss > 0) notes.push(routeName(truckLane(state,truck.id))+' loses '+option.sourceLoss+' tomorrow');
    return button(action,
      '<strong>'+routeName(lane.id)+'</strong><span>'+ (lane.id==='idle'?'—':option.loaded+'/'+option.capacity)+'</span>'+
      '<b>'+delta(lens.pallets-current.pallets)+'</b><span>'+money(lens.profit-current.profit)+'</span>'+
      (notes.length?'<small>'+notes.join(' · ')+'</small>':''),lane.id,'move-row');
  });
  return '<p class="ranking-note">Two-day change · most delivered first, then most profit.</p>'+
    '<div class="move-columns"><span>Route</span><span>Load</span><span>Delivered</span><span>Profit</span></div>'+rows.join('');
}
function planFooter() {
  const cost = draft.base.cash - state.cash;
  const price = cost ? ' · ' + money(cost) : '';
  const disabled = draft.steps.length ? '' : 'disabled';
  return '<footer class="plan-footer">'+button('file','Commit'+price,'','control solid',disabled)+
    button('file-step','Commit &amp; step'+price,'','control',disabled)+'</footer>';
}
function planContent() {
  const base = decisionLens(draft.base), now = decisionLens(state);
  const truck = truckById(planUnit) ?? state.fleet[0];
  planUnit=truck.id;
  const stakeNotes=[];
  for(const [id,n] of Object.entries(now.nodes)) {
    const b=base.nodes[id];if(!b)continue;
    for(const tier of [40,65,70,80,82]) if((n.reputation>=tier)!==(b.reputation>=tier)) stakeNotes.push(short[id]+' confidence crosses '+tier);
    for(const [c,r] of Object.entries(n.tideway??{})) {
      const old=b.tideway?.[c];
      if(old && (old.misses!==r.misses || old.full!==r.full || old.allotment!==r.allotment)) stakeNotes.push(short[id]+' '+c+' · Tideway '+r.allotment+' pallets · streak '+(r.misses||r.full));
    }
  }
  for (const [id, count] of Object.entries(now.beamDeliveries)) {
    if (base.beamDeliveries[id] !== count) stakeNotes.push(short[id]+' beams · '+base.beamDeliveries[id]+' → '+count);
  }
  const stakes = contracts(state).filter(c => contracts(draft.base).some(old =>
    old.id === c.id && old.outlook !== c.outlook));
  const summary = '<div class="plan-summary"><div><small>2-day deliveries</small><b>'+now.pallets+' plt</b><em>'+delta(now.pallets-base.pallets)+'</em></div>'+
    '<div><small>Operating profit</small><b>'+money(now.profit)+'</b><em>'+money(now.profit-base.profit)+'</em></div>'+
    '<div><small>Tomorrow</small><b>'+now.days[0]+' plt</b></div></div>';
  const tabs = '<div class="plan-tabs">'+[['routes','Assignments'],['office','Operations'],['changes','Changes ('+draft.steps.length+')']].map(([key,name])=>
    button('plan-page',name,key,'', 'aria-pressed="'+(planPage===key)+'"')).join('')+'</div>';
  let body;
  if (planPage === 'routes') {
    const units = state.fleet.map(t => {
      const home = truckLane(state,t.id);
      const duty = t.shopDays ? 'In shop' : home === 'idle' ? 'Reserve' : 'Working';
      const status = [duty];
      const health = condition(t);
      if (t.shopDays) status.push(t.shopDays+'d');
      else if (health !== 'sound') status.push(health);
      const summary = status.join(' · ');
      return button('choose-unit', mark(t.type)+'<b>No. '+no(t.id)+'</b><small>'+summary+'</small>',
        t.id,'unit-chip', `aria-pressed="${t.id===truck.id}" aria-label="No. ${no(t.id)}, ${TRUCK_TYPES[t.type].label}, ${summary}, ${routeName(home)}"`);
    });
    body = '<div class="unit-rack" role="group" aria-label="Select dispatch unit">'+units.join('')+'</div>'+
      '<p class="unit-instruction">No. '+no(truck.id)+' · '+routeName(truckLane(state,truck.id))+
      '. Tap a route or drag a unit onto the map.</p>'+routeRows(truck,'plan-move');
  } else if (planPage === 'office') {
    body = (laneId?pick('choices',laneId,'Compare units for '+routeName(laneId),'Open'):'')+
      '<details><summary>First dispatch</summary>'+activeLanes(state).map(l=>pick('priority',l.id,routeName(l.id),state.priority===l.id?'Clear':'Stage')).join('')+'</details>'+
      pick('workshop','','Workshop','Book service')+pick('buy','','Truck catalogue & loading dock','Open')+pick('policy','','Pickup and service cover','Edit');
  } else {
    body = '<div class="plan-history">'+button('undo-plan','Undo','','control',draft.steps.length?'':'disabled')+
      button('redo-plan','Redo','','control',draft.redo.length?'':'disabled')+'</div>'+
      (draft.steps.length?'<ol class="change-list">'+draft.steps.map((s,i)=>'<li><span>'+escapeText(s.label)+'</span>'+
        button('remove-step','Remove',i,'quiet',s.purchase && draft.steps.slice(i+1).some(x=>x.purchase)?'disabled title="Remove newer purchases first"':'')+'</li>').join('')+'</ol>':'<p>No changes staged.</p>');
  }
  return ['Planning table', summary + tabs + stakes.map(c=>'<p class="stake-flag">'+short[c.nodeId]+' booking · '+c.outlook+'</p>').join('')+
    stakeNotes.map(n=>'<p class="stake-flag">'+n+'</p>').join('')+body];
}

function panelContent(kind, key) {
  if (kind === 'spend') {
    return ['Confirm spending','<p>'+escapeText(key.label)+'</p><dl>'+line('Cost',money(key.cost))+
      line('Cash after purchase',money(state.cash-key.cost))+'</dl><div class="spend-actions">'+
      button('cancel-spend','Cancel','','control')+button('confirm-spend','Confirm · '+money(key.cost),'','control solid')+'</div>'];
  }
  if (kind === 'map-routes') {
    const rows = rankedMoves(state,forecast,truckById(planUnit)).filter(({lane})=>key.includes(lane.id));
    return ['Route for No. '+no(planUnit),rows.map(({lane,loaded})=>pick('plan-move',lane.id,
      routeName(lane.id),'Stage · '+loaded+' loaded')).join('') || '<p>No available reassignment on these routes.</p>'];
  }
  if (kind === 'discard-plan') {
    return ['Discard staged changes?', '<p>'+draft.steps.length+' staged changes will be lost.</p>'+
      button('plan-back','Keep editing','','control solid')+button('discard-plan','Discard draft','','control')];
  }
  if (kind === 'board') {
    const memo=memos.find(([id,,,applies])=>!state.readMemos?.includes(id)&&applies(state,forecast));
    const stops = state.stopCard ? '<p>'+escapeText(state.stopCard)+'</p>'+button('clear-stop','Acknowledge','','control') : '';
    const gaps = forecast.shortage.map(g => pick('focus-gap',gapKey(g),short[g.nodeId]+' · '+g.cargo,g.quantity+' short'));
    const note = memo ? '<details><summary>Office memo · '+memo[1]+'</summary><p>'+memo[2]+'</p>'+
      button(memo[0]==='opening'?'opening':'planner',memo[0]==='opening'?'Compare runs':'Try at table','','control')+
      button('memo','File memo',memo[0],'quiet')+'</details>' : '';
    const section = (heading,content) => content ? '<section class="board-section"><h3>'+heading+'</h3>'+content+'</section>' : '';
    const notices = networkNotices(state).length;
    return ['Dispatch board',
      section('Needs attention',stops+gaps.join('')+(notices?pick('incidents','','Road notices',notices):''))+
      section('Commitments & openings',commitments(state)||pick('goals','','Expansion goals','View'))+
      section('Map reference',pick('routes','','Route index','Open')+
        '<details><summary>Route symbols & season</summary><p>━ Food　═ Materials　╋ Beams</p>'+seasonDial(state.day)+'</details>')+
      section('From the office',note)];

  }
  if (kind === 'opening') {
    const truck = roster(state,'idle').find(t => !t.shopDays);
    if (!truck) return ['First dispatch', '<p>All available trucks have assignments.</p>'+pick('planner','','Review dispatch','Open')];
    const baseline = decisionLens(state);
    const offers = rankedMoves(state,forecast,truck).filter(({lane}) =>
      lane.id === 'crossroads-northmarket-food' || lane.id === 'cedar-lakeside');
    return ['First dispatch', '<p>No. '+no(truck.id)+' is in reserve. Compare two ways to use the '+TRUCK_TYPES[truck.type].label.toLowerCase()+' on day '+forecast.day+'.</p>'+
      offers.map(({lane, lens, loaded}) => {
        const explanation = lane.from === 'cedar' ? 'Bypass Crossroads. '+loadNote(truck.type,lane,forecast.weather,state.loadingDock) :
          'Load from the depot for Northmarket.';
        return '<article class="opening-route"><h3>'+routeName(lane.id)+'</h3><p>'+explanation+'</p><dl>'+
          line('Truck load tomorrow',loaded+' pallets')+line('Two-day deliveries',baseline.pallets+' → '+lens.pallets)+
          line('Operating profit',money(baseline.profit)+' → '+money(lens.profit))+'</dl>'+
          button('opening-move','Try this route',lane.id,'control')+'</article>';
      }).join('')];
  }
  if(kind==='bundle') {
    const selected=laneById(key);
    return ['Choose a route', activeLanes(state).filter(l=>l.from===selected.from && l.to===selected.to).map(l=>pick('route',l.id,cargoName[l.cargo]+' · '+forecast.lanes[l.id].assigned+' trucks',forecast.lanes[l.id].quantity+' due')).join('')];
  }
  if(kind==='pair') {
    const gap=forecast.shortage.find(g=>gapKey(g)===key);
    const pair=gap && pairedPlan(state,forecast,gap);
    return ['Two-move outlook',pair?pick('stage-pair',[pair.truck.id,pair.lane.id].join('/'),'Move No. '+no(pair.truck.id)+' to '+short[pair.lane.from]+' → '+short[pair.lane.to]+' and give it first dispatch.<small>'+gap.quantity+' short → '+pair.remaining+' short tomorrow</small>'+lensRow(decisionLens(state),pair.lens),'Stage both'):'<p>'+ (gap?shortageCause(state,forecast,gap)?.reason??'No available pair increases delivery.':'The shortage has cleared.')+'</p>'+pick('planner','','Try another plan','Open')];
  }
  if (kind === 'goals') return ['Expansion goals', goals(state)];
  if (kind === 'return') return ['Away dispatch', '<p>'+Math.floor((awayReport.duration??awayReport.blocks*300000)/60000)+' minutes away'+(awayReport.capped?' · eight-hour limit':'')+'</p>'+Object.entries(awayReport.moved).map(([c,q])=>line(c,q+' pallets to Crossroads')).join('')+'<p>'+Object.entries(awayReport.limits??{}).map(([l,v])=>l+' · '+v).join('<br>')+'</p><p>The operating day, accounts and deadlines held.</p>'+button('back-board','Back to the board','','control solid')];
  if (kind==='clock-settings') return ['Clock and board',[1,4,10].map(rate=>'<h3>'+rate+'×</h3>'+['stop','notice','note'].map(level=>pick('clock-setting',rate+'/'+level,'Pause for '+level+' events',pausesFor(state,level,rate)?'On':'Off')).join('')).join('')+pick('quiet-board','','Quiet board',state.quietBoard?'On':'Off')];
  if (kind === 'planner') return planContent();
  if (kind === 'tray')
    return [
      'Correspondence tray',
      mail(state)
        .map((f) => pick('read', f.id, f.title, f.note))
        .join('') || '<p>No current offers.</p>',
    ];
  if (kind === 'routes')
    return [
      'Route index',
      activeLanes(state)
        .map((l) => pick('lane', l.id, `${short[l.from]} → ${short[l.to]}<small>${cargoName[l.cargo]}</small>`,
          forecast.lanes[l.id].blocked === 'closed' ? 'Closed' : forecast.lanes[l.id].quantity + (l.cargo === 'beams' ? ' bm' : ' plt')))
        .join(''),
    ];
  if (kind === 'incidents')
    return [
      'Road notices',
      networkNotices(state)
        .map((notice) => {
          const info = DISRUPTIONS[notice.kind];
          return `<article class="log-entry"><small>Day ${notice.start}–${notice.end}</small><h3>${info.name}</h3><p>${info.detail}</p></article>`;
        })
        .join('') || '<p>No active road notices.</p>',
    ];
  if (kind === 'dispatch-order') return ['Dispatch priority', '<b>Next two days</b>'+lensRow(decisionLens(state),decisionLens(setPriority(state,currentLane().id)))+priorityReport(state, currentLane(), forecast)];
  if(kind==='lane-results') {
    const days=state.dispatchHistory??[];
    return ['Lane results', '<table class="report-table"><thead><tr><th>Lane</th>'+days.map(d=>'<th>'+d.day+'</th>').join('')+'<th scope="col">Trend</th></tr></thead><tbody>'+activeLanes(state).map(l=>'<tr><th>'+short[l.from]+' → '+short[l.to]+' · '+l.cargo+'</th>'+days.map(d=>'<td>'+(d.lanes[l.id]?.quantity??'—')+'</td>').join('')+'<td>'+sparkline(days.map(d=>d.lanes[l.id]?.quantity),'Daily loads')+'</td></tr>').join('')+'</tbody></table>'];
  }
  if (kind === 'history')
    return [
      'Dispatch history',
      [...state.history,...(state.awayEntry?[state.awayEntry]:[])].sort((a,b)=>b.day-a.day)
        .map(
          (e) =>
            `<article class="log-entry"><small>Day ${e.day}</small><h3>${escapeText(e.title)}</h3><p>${escapeText(e.detail)}</p>${state.lanes[e.laneId] ? button('lane', 'Open lane', e.laneId, 'quiet') : ''}</article>`,
        )
        .join('') || '<p>No dispatches recorded.</p>',
    ];
  if(kind==='receipt')return ['Dispatch receipt','<p>'+escapeText(document.querySelector('#notice').textContent)+'</p>'+button('history','Dispatch history','','control')];
  if (kind === 'market-history')
    return ['Market service', marketHistory(state) || '<p>Service history begins after delivery.</p>'];
  if (kind === 'week')
    return [
      'Seven-day forecast',
      dailyForecast(forecastWeek(state).filter(d=>!key||d.day===Number(key)), 'Daily estimates').replace('<details', '<details open') +
        rivalDispatch(forecast.rival),
    ];
  if (kind === 'comparison') {
    const file = currentFile();
    const fair = file?.id === 'fairhaven';
    const proposal = fair
      ? signFairhaven(state, truckLane(state, donorId), donorId)
      : openSite(state, file?.id, donorId, firstDispatch);
    if (proposal === state)
      return ['Agreement outlook', '<p>The agreement cannot be opened at the current balance.</p>'];
    const plan = { ...proposal, ...letterPolicy };
    const currentWeek = forecastWeek(state),
      proposedWeek = forecastWeek(plan);
    const policy = fair ? pick('policy', 'letter', 'Dispatch policy if signed', 'Edit') : '';
    return [
      'Agreement outlook',
      policy +
        weekSummary(currentWeek, proposedWeek, true) +
        dailyForecast(proposedWeek, 'Daily estimates if signed'),
    ];
  }
  if (kind === 'policy') {
    let base = state;
    if (key === 'letter') base = signFairhaven(state, truckLane(state, donorId), donorId);
    const plan = { ...base, ...(key === 'letter' ? letterPolicy : policyDraft) };
    const policy = plan.serviceLane ?? DEFAULT_SERVICE_LANE;
    const list = activeLanes(plan)
      .map((l) =>
        pick(
          'service-lane',
          l.id,
          short[l.from] + ' → ' + short[l.to],
          policy === l.id ? 'Selected' : cargoName[l.cargo],
          policy === l.id,
        ),
      )
      .join('');
    const cedar = plan.nodes.fairhaven
      ? '<h3>First pickup at Cedar</h3>' +
        CEDAR_ORDER.map((id) =>
          pick(
            'cedar-first',
            id,
            short[laneById(id).to],
            firstCedarPickup(plan) === id ? 'Selected' : 'Set first',
            firstCedarPickup(plan) === id,
          ),
        ).join('')
      : '';
    const changed = base.serviceLane !== plan.serviceLane || base.cedarFirst !== plan.cedarFirst;
    const preview = changed ? weekSummary(forecastWeek(base), forecastWeek(plan), false) : '';
    const apply =
      key === 'letter'
        ? pick('comparison', '', 'Return to outlook', 'Review')
        : button('apply-policy', 'Apply policy', '', 'control', changed ? '' : 'disabled');
    return [
      'Dispatch policy',
      '<h3>First lane to release a truck for service</h3>' + list + cedar + preview + apply,
    ];
  }
  if (kind === 'region')
    return [
      'Regional report',
      '<h3>Season</h3>'+seasonDial(state.day)+'<h3>Incidents</h3>'+networkNotices(state)
        .map(
          (n) =>
            `<p><b>${DISRUPTIONS[n.kind].name} · days ${n.start}–${n.end}</b><br>${DISRUPTIONS[n.kind].detail}</p>`,
        )
        .join('') +
        Object.entries(SITES)
          .map(
            ([id, site]) =>
              `<h3>${site.node.name}</h3><p>${state.nodes[id] ? 'Open for dispatch.' : growthProgress(state, id)}</p>${state.growth?.offers[id] && !state.nodes[id] ? pick('read', id, 'Review invitation', money(site.cost)) : ''}`,
          )
          .join('') +
        '<h3>Construction orders</h3>' +
        Object.entries(forecast.beams)
          .map(([id, b]) =>
            pick('lane', 'steelworks-' + id, names[id], b.delivered + ' / ' + b.ordered + ' beams'),
          )
          .join('') +
        rivalDispatch(forecast.rival),
    ];
  if (kind === 'route') {
    const l = laneById(key), run = forecast.lanes[l.id];
    const from = short[l.from] === 'Cedar' ? 'Cedar Farms' : short[l.from];
    return [roadName(l), `<div class="route-sheet">
      <div class="route-kicker"><span>${from} <i>→</i> ${short[l.to]}</span>${button('dispatch-order', state.priority === l.id ? 'First dispatch' : 'Priority', l.id, 'priority-link')}</div>
      <div class="lane-kind">${icon(cargoIcon[l.cargo])} ${cargoName[l.cargo]}<span>•</span>${l.km} km</div>
      ${fuelSum(l, run)}
      ${routeLoadBox(l, forecast, forecastPinned)}
      ${routeRoster(l)}
      ${draft ? '' : truckChips(l)}</div>`];
  }
  if (kind === 'town') {
    const lanes = activeLanes(state).filter((l) => l.from === key || l.to === key);
    const n = state.nodes[key],
      isMarket = ['lakeside', 'northmarket', 'fairhaven', 'westbank'].includes(key);
    const shortfalls=forecast.shortage.filter(g=>g.nodeId===key).map(g=>pick('focus-gap',gapKey(g),cargoName[g.cargo]+' shortage','Inspect route')).join('');
    const confidence = isMarket ? '<dl class="terms">'+line('Confidence',n.reputation+' / 100')+
      line('Thresholds','40 / 70 beams · 65 Westbank · 80 site orders · 82 expansion')+'</dl>' : '';
    const bids = Object.entries(n.tideway ?? {})
      .filter(([, a]) => a.allotment)
      .map(([cargo, a]) => {
        const proposed = forecastDay(toggleTrial(state, key, cargo));
        const deliverable = Math.min(proposed.demand[key][cargo], proposed.marketDeliveries[key][cargo]);
        return pick(
          'trial',
          key + '/' + cargo,
          (a.bid ? 'Withdraw ' + cargo + ' trial' : 'Bid for ' + cargo) + `<small>${deliverable} pallets deliverable tomorrow</small>`,
          forecast.demand[key][cargo] + ' → ' + proposed.demand[key][cargo] + ' plt',
        );
      })
      .join('');
    return [
      names[key],
      `<div class="town-entry">${engraving(key)}${confidence}</div>${stationNow(state,forecast,key)}${stationDetails(state,forecast,key)}${key==='crossroads'?depotOutlook():''}${shortfalls}${bids}`,
    ];
  }
  if (kind === 'truck') {
    const truck = truckById(key),
      at = truckLane(state, truck.id);
    return ['Dispatch No. '+no(truck.id),
      '<div class="truck-profile">'+truckArt(truck.type)+'<div><strong>'+TRUCK_TYPES[truck.type].label+'</strong><small>'+routeName(at)+'</small>'+
      '<small>'+number(truck.odometer ?? wearKm(truck))+' km lifetime</small></div></div>'+
      pick('repair',truck.id,'Overhaul · '+number(wearKm(truck))+' km wear',money(OVERHAUL_COST),overhaulTruck(state,truck.id)===state)+
      routeRows(truck,'move')+'<details><summary>Body specifications</summary>'+specSheet(truck.type)+'</details>'];
  }
  if (kind === 'choices') {
    const lane = laneById(key) ?? currentLane();
    const { options } = laneChoices(state, forecast, lane);
    const before=decisionLens(state);
    const choices=options.map(o=>({...o,lens:decisionLens(moveTruck(state,o.truck.id,lane.id))})).sort((a,b)=>b.lens.pallets-a.lens.pallets||b.lens.profit-a.lens.profit);
    const rows = choices.map(({ truck, from, gain, kept, lens, sourceLoss }) => {
      const source = laneById(from);
      const origin = source
        ? `Move truck ${truck.id} from ${transferText(from, sourceLoss)} · keeps shipping ${kept} ${source.cargo === 'beams' ? 'beams' : 'pallets'}`
        : 'Idle reserve';
      return pick(source ? 'transfer' : 'allocate', truck.id,
        `No. ${no(truck.id)} · ${TRUCK_TYPES[truck.type].label}<small>${origin}</small>${lensRow(before,lens)}`,
        (source ? 'Move ' : 'Assign ') + addedLoad(lane, gain));
    });
    return ['Truck options', '<p>Next two days · most delivered, then most profit</p>'+ (rows.join('') || '<p>No move here reduces the two-day total shortage.</p>') + pick('lane-pick', lane.id, 'Full roster', 'Open')];
  }
  if (kind === 'donor' || kind === 'lane-pick')
    return [
      kind === 'donor' ? 'Nominate vehicle' : 'Assign vehicle',
      state.fleet
        .map((t) => {
          const at = laneById(truckLane(state, t.id)),
            l = kind === 'lane-pick' ? laneById(key) : null;
          if (l && at && at !== l) {
            const trial = moveOutlook(state, forecast, t, l);
            return pick('transfer', t.id,
              `No. ${no(t.id)} · ${TRUCK_TYPES[t.type].label}<small>Move truck ${t.id} from ${transferText(at.id, trial.sourceLoss)} · keeps shipping ${trial.next.lanes[at.id].quantity} ${at.cargo === 'beams' ? 'beams' : 'pallets'}</small>`,
              'Move', t.shopDays || !truckPayload(t.type, l, forecast.weather, state.loadingDock));
          }
          return pick(
            kind === 'donor' ? 'nominate' : 'allocate',
            t.id,
            `No. ${no(t.id)} · ${TRUCK_TYPES[t.type].label}<small>${at ? short[at.from] + ' → ' + short[at.to] : 'Idle reserve'}</small>`,
            l
              ? truckPayload(t.type, l, forecast.weather, state.loadingDock) +
                  (l.cargo === 'beams' ? ' bm' : ' plt')
              : 'Select',
            l && (t.shopDays || at === l || !truckPayload(t.type, l, forecast.weather, state.loadingDock)),
          );
        })
        .join(''),
    ];
  if (kind === 'workshop')
    return [
      'Workshop',
      `<p class="shop-note">Overhaul · one operating day in shop.</p>` +
        state.fleet
          .map((t) => {
            const planned = overhaulTruck(state, t.id);
            const coverage =
              planned === state
                ? ''
                : `<small>${Math.round(100 * (forecast.breakdownRisks[t.id] ?? 0))}% breakdown risk${lensRow(decisionLens(state),decisionLens(planned))}</small>`;
            return pick(
              'repair',
              t.id,
              `No. ${no(t.id)} · ${number(wearKm(t))} km wear${coverage}`,
              t.shopDays ? 'Booked' : money(OVERHAUL_COST),
              planned === state,
            );
          })
          .join(''),
    ];
  if (kind === 'buy') {
    const dock = buyLoadingDock(state);
    const baseline=decisionLens(state);
    const currentWeek=forecastWeek(state);
    const investment=(proposed)=>{
      const week=forecastWeek(proposed);
      return '<small>Seven days · '+delta(Math.round(week.reduce((n,d,i)=>n+d.delivered-currentWeek[i].delivered,0)))+' pallets · '+money(Math.round(week.reduce((n,d,i)=>n+d.operatingProfit-currentWeek[i].operatingProfit,0)))+' profit</small>';
    };
    const catalogue=Object.entries(TRUCK_TYPES).map(([type,body])=>{
      const bought=buyTruck(state,type);
      let outlook='';
      if(bought!==state){
        const id=bought.fleet.at(-1).id;
        const options=activeLanes(bought).filter(l=>truckPayload(type,l,forecast.weather,bought.loadingDock)).map(l=>{
          const proposed=moveTruck(bought,id,l.id);
          return {l,proposed,lens:decisionLens(proposed)};
        }).sort((a,b)=>b.lens.pallets-a.lens.pallets||b.lens.profit-a.lens.profit);
        const best=options[0];
        outlook='<small>Best lane · '+short[best.l.from]+' → '+short[best.l.to]+' · '+best.l.cargo+'</small>'+lensRow(baseline,best.lens)+investment(best.proposed);
      }
      return pick('order',type,mark(type)+body.label+specSheet(type)+outlook,money(truckPrice(state,type)),bought===state);
    });
    return ['Purchases',catalogue.join('')+pick('dock','','Loading dock'+(dock===state?'':lensRow(baseline,decisionLens(dock))+investment(dock)),state.loadingDock?'Built':money(LOADING_DOCK_COST),dock===state)];
  }
  if (kind === 'rules')
    return [
      'Dispatch rules',
      (session.restart ? ctl('new-game', 'Start a new game', 'plus', '') : '') + Object.entries(rules)
        .map(
          ([id,rule]) =>
            `<details><summary>${rule.title}</summary>${rule.paragraphs.map((p) => '<p>' + p + '</p>').join('')}${id==='sites'?pick('goals','','Expansion goals','Open'):id==='workshop'?pick('workshop','','Workshop','Open'):pick('town',id==='confidence'||id==='tideway'?'northmarket':'crossroads','View on board','Open')}</details>`,
        )
        .join(''),
    ];
  if (kind === 'new-game')
    return [
      'Start a new game?',
      '<p>This replaces your saved trucking company on this device, including its fleet, contracts and ledger. This cannot be undone.</p>' +
        button('rules', 'Cancel', '', 'control') + button('replace-game', 'Replace save and start', '', 'control solid'),
    ];
  if (kind === 'short-note') return ['Route distance', '<p>Cedar Farms to Lakeside is 113 km each way.</p>'];
  const l = currentLane(),
    run = forecast.lanes[l.id];
  if (key === 'Short') {
    const limit = docketLimit(l, run);
    let limitText = bottleneckText(l, run, names[l.from]);
    if (limit === 'stock' && l.from === 'crossroads') {
      const supply = depotSupply(activeLanes(state), forecast, l.to, l.cargo);
      if (supply.scarce) limitText += ' ' + supply.reason;
    }
    const gap = forecast.shortage.find(g => gapKey(g) === alertKey);
    const cause = gap && shortageCause(state, forecast, gap);
    const selected = cause?.lane.id === l.id;
    const options = laneChoices(state, forecast, l).options;
    const best = options.find(o => selected && o.truck.id === cause.truckId) ?? options[0];
    const action = best && (best.from === 'idle' ? `Assign idle truck ${best.truck.id}` :
      `Move truck ${best.truck.id} from ${transferText(best.from, best.sourceLoss)}`);
    const advice = best ? `${action}. Two-day total shortage falls by ${best.relief}.` : 'No truck move here reduces the two-day total shortage.';
    const connection = selected && !cause.connection && l.to === 'crossroads'
      ? `Inbound loads supply ${short[gap.nodeId]} the day after tomorrow.` : cause?.connection;
    const context = selected ? `<p>${short[gap.nodeId]} · ${gap.quantity} ${gap.cargo} short tomorrow. ${connection || ''}</p>` : '';
    const unit = l.cargo === 'beams' ? 'bm' : 'plt';
    let remaining=laneTarget(l,run).target;
    const original=Math.max(1,remaining);
    const nominal=run.trucks.reduce((n,t)=>n+TRUCK_TYPES[t.type][l.cargo]+(state.loadingDock&&l.from==='crossroads'&&l.cargo!=='beams'?2:0),0);
    const falls=[['Order / ready',remaining],['Truck space',nominal],['After ice',Math.max(0,nominal-run.coolingLoss)],['After weather',run.truckCapacity],['At loading',run.stock],['Crew and road',run.quantity]];
    const waterfall='<div class="waterfall">'+falls.map(([label,limit])=>{
      remaining=Math.min(remaining,limit);return '<label>'+label+' <b>'+remaining+'</b><progress max="'+original+'" value="'+remaining+'"></progress></label>';
    }).join('')+'</div>';
    const exact = [
      ...(l.to === 'crossroads'
        ? [['Ready at ' + names[l.from], run.stock], ['Depot space', run.remaining]]
        : [['Ordered', run.remaining]]),
      ['Capacity', run.truckCapacity], ['Due out', run.quantity],
      [l.to === 'crossroads' ? 'Left behind' : 'Short', laneTarget(l, run).gap],
    ].map(([label, value]) => line(label, value + ' ' + unit)).join('');
    const manifest = run.trucks.map(t => line(`No. ${no(t.id)} · ${TRUCK_TYPES[t.type].label}`, `${t.loaded} / ${t.capacity} ${unit}`)).join('');
    const bodies = bodyCapacities(l, forecast, state.loadingDock);
    const bodyNote = `<p class="body-capacity">Capacity per truck · ${bodies.map(b => b.label + ' ' + b.capacity).join(' / ')} ${unit}</p>`;
    return [l.to === 'crossroads' ? 'Lane load' : 'Lane shortfall', `<p><b>${names[l.from]} → ${names[l.to]}</b></p><dl class="terms">${exact}</dl>${waterfall}<p>${limitText}</p>
      <p>${conditionsNote(l, forecast.weather, state.loadingDock)}</p>${bodyNote}${context}<p>${advice}</p>${manifest ? `<h3>Truck loads</h3><dl class="terms">${manifest}</dl>` : ''}` + loadingForecast(l, run) + pick('figure', 'Assigned', 'Assigned vehicles', 'Roster')];
  }
  if (key === 'Assigned') {
    const trucks = roster(state, l.id);
    const rows = trucks
      .map((t) => pick('release', t.id, `No. ${no(t.id)} · ${TRUCK_TYPES[t.type].label}`, 'Release'))
      .join('');
    return [
      'Assigned vehicles',
      (rows || '<p>No trucks assigned to this lane.</p>') + pick('lane-pick', l.id, 'Assign vehicle', 'Roster'),
    ];
  }
  return [key, `<p>${laneResult(l.id, run)}</p>` + loadingForecast(l, run) +
    (key === 'Capacity' ? pick('figure', 'Assigned', 'Assigned vehicles', 'Roster') : '')];
}
function openPanel(kind, key) {
  details = { kind, key, lane:laneId, day:state.day };
  dialog.classList.toggle('planning',Boolean(draft));
  refreshPanel(true);
  const mapInteractive = Boolean(draft) && kind === 'planner';
  if (dialog.open && dialog.matches(':modal') === mapInteractive) dialog.close();
  if (!dialog.open) {
    if (mapInteractive) dialog.show();
    else dialog.showModal();
  }
  if (mapInteractive && planPage==='routes') {
    dialog.querySelector('.unit-chip[aria-pressed="true"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
}
function refreshPanel(reset = false) {
  const { kind, key } = details;
  const scroll = reset ? 0 : (dialog.querySelector('.panel-body')?.scrollTop ?? 0);
  const opened = reset ? [] : [...dialog.querySelectorAll('details[open] summary')].map((el) => el.textContent);
  const focused = document.activeElement?.closest('[data-act]');
  let [heading, body] = panelContent(kind, key);
  if(kind==='rules') body=pick('clock-settings','','Clock and board','Settings')+'<details><summary>Office memos</summary>'+memos.filter(([id])=>state.readMemos?.includes(id)).map(([,name,copy])=>'<h3>'+name+'</h3><p>'+copy+'</p>').join('')+'</details>'+body;
  // A pinned route forecast sits outside the scrolling body, so it cannot scroll away.
  // On a route the art sits above the scrolling body; a pinned forecast joins it just
  // below, while the forecast in the body stays where it was, greyed out.
  const routeLane = kind === 'route' && laneById(key);
  const pinned = !routeLane ? '' : `<div class="panel-art">${routeBanner(routeLane, roadName(routeLane))}</div>` +
    // It lies over the body rather than taking room from it, so pinning moves nothing.
    (forecastPinned ? `<div class="pin-anchor"><div class="panel-pin station-detail route-drop">${routeLoadCargo(routeLane, forecast, true)}</div></div>` : '');
  dialog.innerHTML = `<div class="modal-head">${draft && kind !== 'planner' ? button('plan-back','← Table','','quiet') : ''}<h2 id="panel-title">${heading}</h2>${closeButton()}</div><div class="panel-status" role="status" aria-live="polite"></div>${pinned}<div class="panel-body">${body}</div>${kind === 'planner' ? planFooter() : ''}`;
  for (const el of dialog.querySelectorAll('details'))
    if (opened.includes(el.querySelector('summary').textContent)) el.open = true;
  if (focused)
    [...dialog.querySelectorAll('button')]
      .find((el) => el.dataset.act === focused.dataset.act && el.dataset.key === focused.dataset.key)
      ?.focus({ preventScroll: true });
  dialog.querySelector('.panel-body').scrollTop = scroll;
}
function close() {
  if (dialog.open) dialog.close();
  details = null;
  if (routeView) {
    routeView = false;
    laneId = null;
    render();
  }
}
function noise(frequency = 1100, volume = 0.55) {
  if (!sound) return;
  try {
    context ??= new AudioContext();
    const buffer = context.createBuffer(1, Math.round(context.sampleRate * 0.11), context.sampleRate),
      data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp((-7 * i) / data.length);
    const src = context.createBufferSource(),
      filter = context.createBiquadFilter(),
      gain = context.createGain();
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    gain.gain.value = volume;
    src.buffer = buffer;
    src.connect(filter).connect(gain).connect(context.destination);
    context.resume();
    src.start();
  } catch {
    /* Filing is independent of audio output. */
  }
}
function restoreSpendingOrigin(quote) {
  if (!quote.origin) { close(); return; }
  openPanel(quote.origin.kind,quote.origin.key);
  dialog.querySelector('.panel-body').scrollTop = quote.scroll;
  dialog.querySelector(`[data-act="${quote.action}"][data-key="${CSS.escape(String(quote.actionKey))}"]`)?.focus({preventScroll:true});
}
function directFeedback(action,label,cost) {
  const message = 'Filed · '+label+(cost?' · '+money(cost):'');
  if (action==='sign') {
    root.querySelector('.impression')?.classList.add('struck');
    announce(message,750,.3);
  } else if (['allocate','move','transfer','release'].includes(action)) {
    root.querySelector('.lane-paper,.lane-peek')?.classList.add('posted');
    announce(message,2400,.16);
  } else if (cost) announce(message,750,.25);
  else announce(message);
}
function take(a, k) {
  if (a === 'pin-forecast') {
    forecastPinned = !forecastPinned;
    refreshPanel();
    return;
  }
  const pending = details;
  if (pending?.kind==='spend' && ['confirm-spend','cancel-spend','close'].includes(a)) {
    const quote=pending.key;
    if (a!=='confirm-spend') { restoreSpendingOrigin(quote); return; }
    const next=quote.day===state.day ? quote.apply(state) : state;
    if (next===state || state.cash-next.cash!==quote.cost) {
      restoreSpendingOrigin(quote);
      announce('The quote changed. Review the current price and availability.');
      return;
    }
    if (quote.action==='sign') activeLetter='fairhaven';
    update(next);
    if (quote.action === 'open-site') {
      close();
      laneId = SITES[quote.actionKey].lane.id;
      alertKey = null;
      drawer = 'peek';
      visit('map');
      const station = root.querySelector(`.station[data-key="${quote.actionKey}"]`);
      station?.focus({preventScroll:true});
      station?.scrollIntoView({block:'nearest',inline:'nearest'});
    } else if (quote.action === 'order') {
      openPanel('truck', next.fleet.at(-1).id);
    } else restoreSpendingOrigin(quote);
    directFeedback(quote.action,quote.label,quote.cost);
    return;
  }
  if (a==='choose-unit' && draft) {
    planUnit=Number(k); planPage='routes'; openPanel('planner'); return;
  }
  if (draft && (a === 'plan-town' || a === 'plan-map-route')) {
    const routes = mapRouteIds(a,k);
    if (a === 'plan-town' || routes.length > 1) { openPanel('map-routes',routes); return; }
    a = 'plan-move';
  }
  if (a === 'plan-park' && draft) {
    const unit = truckById(planUnit);
    if (unit.shopDays || truckLane(state,unit.id) === 'idle') {
      openPanel('planner');
      announce('No. '+no(unit.id)+(unit.shopDays ? ' is in the workshop.' : ' is already in reserve.'));
      return;
    }
    a = 'plan-move';
  }
  if (a==='plan-move' && draft && !rankedMoves(state,forecast,truckById(planUnit)).some(o=>o.lane.id===k)) {
    openPanel('planner');
    announce('No. '+no(planUnit)+' cannot be reassigned to that route.'); return;
  }
  if (a === 'board') { openPanel(a); return; }
  if (a === 'discard-plan' && draft) { finishDraft(false); return; }
  const stale = pending && pending.day < state.day;
  if (stale && ['transfer','move','allocate','stage-pair'].includes(a)) {
    const id = a==='move' ? pending.key : String(k).split('/')[0];
    if (truckById(id)?.shopDays) {
      announce('No. '+no(id)+' is in the workshop on day '+state.day+'.');
      return;
    }
  }
  if (a === 'opening') { openPanel('opening'); return; }
  if (a === 'opening-move') {
    const truck = roster(state,'idle').find(t => !t.shopDays);
    if (!truck) { openPanel('opening'); return; }
    beginDraft();
    laneId=k;
    alertKey=null;
    planUnit=truck.id;
    stage(s=>moveTruck(s,truck.id,k),'No. '+no(truck.id)+' → '+routeName(k));
    return;
  }
  if (a === 'focus-gap') {
    if (!forecast.shortage.some(g => gapKey(g) === k)) { announce('This shortage has cleared.'); return; }
    close();
    alertKey = k;
    drawer = 'peek';
    render();
    if (zoomed) root.querySelector('.station.destination')?.scrollIntoView({block:'nearest',inline:'center'});
    return;
  }
  if (a === 'drawer') { drawer = k; render(); return; }
  if (a === 'refresh' && pending) {
    if (pending.kind==='spend') restoreSpendingOrigin(pending.key);
    else openPanel(pending.kind,pending.key);
    return;
  }
  if (a === 'plan-page' && draft) { planPage=k; openPanel('planner'); return; }
  if (a === 'plan-back' && draft) { openPanel('planner'); return; }

  if(a==='zoom'){zoomed=!zoomed;render();if(zoomed)root.querySelector('.station.destination')?.scrollIntoView({block:'nearest',inline:'center'});return;}
  if (a==='memo') { close(); update({...state,readMemos:[...(state.readMemos??[]),k]}); announce('Memo filed in Rules'); return; }
  if (a==='clear-stop') {close();update({...state,stopCard:null});return;}
  if (a==='back-board') {close();visit('map');return;}
  if (a==='clock-settings') {openPanel(a);return;}
  if(a==='clock-setting') {
    const [rate,level]=k.split('/');
    update({...state,clockStops:{...state.clockStops,[k]:!pausesFor(state,level,Number(rate))}});
    openPanel('clock-settings');return;
  }
  if(a==='quiet-board'){update({...state,quietBoard:!state.quietBoard});openPanel('clock-settings');return;}
  if(a==='receipt' || a==='bundle' || a==='pair') {openPanel(a,k);return;}
  if(a==='stage-pair') {
    const [id,l]=k.split('/');beginDraft();planUnit=Number(id);
    stage(s=>moveTruck(s,Number(id),l),'Move No. '+no(id)+' to '+routeName(l));
    stage(s=>s.priority===l?s:setPriority(s,l),'First dispatch '+routeName(l));return;
  }
  if (a==='goals') {openPanel('goals');return;}
  if (a === 'planner') { beginDraft(); render(); openPanel('planner'); return; }
  if (a === 'file' || a === 'file-step') { finishDraft(true, a === 'file-step'); return; }
  if (a === 'undo-plan' && draft?.steps.length) {
    const lastStep=draft.steps.pop(); draft.redo.push({...lastStep,state}); state = lastStep.state; forecast = forecastDay(state); render(); openPanel('planner'); return;
  }
  if(a==='redo-plan' && draft?.redo.length) {const next=draft.redo.pop(); draft.steps.push({...next,state}); state=next.state; forecast=forecastDay(state); render();openPanel('planner');return;}
  if(a==='remove-step' && draft) {
    const remaining=draft.steps.filter((_,i)=>i!==Number(k));
    state=draft.base;draft.steps=[];draft.redo=[];
    for(const entry of remaining) {
      const next=entry.apply(state);
      if(next!==state){draft.steps.push({...entry,state});state=next;}
    }
    planUnit=truckById(planUnit)?.id??state.fleet[0].id;
    forecast=forecastDay(state);render();openPanel('planner');return;
  }
  if (a==='allocate' && current==='controls') {
    laneId='cedar-lakeside';
    visit('map');
  }
  const selected = ['choices','lane-pick'].includes(pending?.kind) ? pending.key : pending?.lane ?? laneId;
  const unit=planUnit, donor=donorId, first=firstDispatch;
  const policy={...policyDraft}, agreement={...letterPolicy};
  const priority=state.priority===k?null:k;
  const actions = {
    'apply-policy': [s=>({...s,...policy}),'Update pickup and shop cover policy'],
    'plan-move': [s=>moveTruck(s,unit,k), 'No. '+no(unit)+' → '+routeName(k)],
    move: [s=>moveTruck(s,Number(pending?.key),k),'No. '+no(pending?.key)+' → '+routeName(k)],
    release: [s=>moveTruck(s,Number(k),'idle'),'Park No. '+no(k)+' in reserve'],
    allocate: [s=>moveTruck(s,Number(k),selected),'Assign No. '+no(k)+' → '+routeName(selected)],
    transfer: [s=>moveTruck(s,Number(k),selected),'No. '+no(k)+' → '+routeName(selected)],
    priority: [s=>s.priority===priority?s:setPriority(s,priority),priority?'First dispatch · '+routeName(priority):'Clear first dispatch'],
    repair: [s=>overhaulTruck(s,Number(k)),'Overhaul No. '+no(k)],
    order: [s=>buyTruck(s,k),'Purchase '+k+' truck'],
    dock: [buyLoadingDock,'Build loading dock'],
    relief: [buyReliefFood,'Purchase wholesale food'],
    'open-site': [s=>openSite(s,k,donor,first),'Open '+short[k]],
    sign: [s=>{
      const next=signFairhaven(s,truckLane(s,donor),donor);
      return next===s?s:{...next,...agreement,fairhavenAgreement:{day:s.day,truck:donor}};
    },'Sign Fairhaven agreement'],
  };
  if (a==='allocate' || a==='transfer') {
    const truck=truckById(k), lane=laneById(selected);
    if (!truck || truck.shopDays || !lane || !truckPayload(truck.type,lane,forecast.weather,state.loadingDock)) {
      announce('This truck is unavailable for the selected lane.');
      return;
    }
  }
  if(actions[a]) {
    if (!draft) {
      const [apply,label] = actions[a];
      const next = apply(state);
      if (next === state) { announce('Dispatch unchanged. Check availability and cash.'); return; }
      const cost = state.cash-next.cash;
      if (cost>0) {
        openPanel('spend',{apply,label,cost,day:state.day,action:a,actionKey:k,origin:pending,
          scroll:dialog.querySelector('.panel-body')?.scrollTop ?? 0});
        return;
      }
      close();
      update(next);
      directFeedback(a,label,cost);
      return;
    }
    if (a==='order' && state.cash>=truckPrice(state,k)) {
      planUnit=state.trucks+1;
      planPage='routes';
    }
    const [apply,label]=actions[a];
    stage(apply, stale ? label+' (day '+state.day+')' : label);
    return;
  }
  const opener = document.activeElement;
  if (a === 'new-game' && session.restart) {
    openPanel('new-game');
    dialog.querySelector('[data-act="rules"]').focus();
    return;
  }
  if (a === 'replace-game' && pending?.kind === 'new-game') {
    try {
      session.restart(sound);
    } catch {
      dialog.querySelector('.panel-body p').textContent = 'The new game could not be saved. Your current game is still open.';
    }
    return;
  }
  if (a === 'policy' && k !== 'letter') policyDraft = {};
  if (a === 'close' && draft) { requestDraftClose(); return; }
  if (a === 'close') {
    close();
    return;
  }
  if (
    [
      'incidents',
      'dispatch-order',
      'tray',
      'routes',
      'history',
      'lane-results',
      'market-history',
      'week',
      'comparison',
      'region',
      'policy',
      'town',
      'truck',
      'lane-pick',
      'choices',
      'workshop',
      'buy',
      'rules',
      'figure',
      'short-note',
      'donor',
      'route',
    ].includes(a)
  ) {
    if (a === 'route') {
      // The route popup works on the chosen lane, so the docket's own controls inside it still apply.
      alertKey = null;
      laneId = k;
      routeView = true;
      render();
    }
    openPanel(a, k);
    return;
  }
  close();
  switch (a) {
    case 'read':
      state={...state,readLetters:[...new Set([...(state.readLetters??[]),k])]};save();
      activeLetter = k;
      firstDispatch = false;
      letterPolicy = {};
      visit('contract');
      render();
      root.querySelector('.letter-well')?.scrollTo(0,0);
      break;
    case 'first':
      firstDispatch = !firstDispatch;
      render();
      break;
    case 'accept':
      activeLetter = k;
      const accepted=acceptContract(state,k); announce(accepted===state?'Offer has expired or is unavailable.':'Booking accepted and filed in Letters.');update(accepted);
      break;
    case 'away':
      update({ ...state, awayEnabled: !state.awayEnabled }); announce('Away work '+(state.awayEnabled?'enabled':'disabled'));
      break;
    case 'cedar-first':
    case 'service-lane': {
      const draft = pending.key === 'letter' ? letterPolicy : policyDraft;
      draft[a === 'cedar-first' ? 'cedarFirst' : 'serviceLane'] = k;
      openPanel('policy', pending.key);
      break;
    }
    case 'trial': {
      const [market, cargo] = k.split('/');
      update(toggleTrial(state, market, cargo)); announce(short[market]+' '+cargo+' trial updated');
      break;
    }
    case 'tab':
      visit(k);
      break;
    case 'roster-truck': {
      fleetFrom = Number(k);
      visit('fleet');
      const target = document.querySelector(`.fleet-page .roster-row[data-key="${k}"]`);
      target?.scrollIntoView({ block: 'center' });
      target?.focus({ preventScroll: true });
      break;
    }
    case 'cash':
      visit('ledger');
      break;
    case 'fold':
      alertKey = null;
      laneId = null;
      visit('map');
      render();
      break;
    case 'alerts': {
      alertKey = gapKey(nextGap(forecast, alertKey));
      visit('map');
      render();
      break;
    }
    case 'lane':
      drawer = 'peek';
      alertKey = null;
      laneId = k;
      visit('map');
      render();
      root.querySelector('.lane-paper h2, .lane-peek button')?.focus({ preventScroll: true });
      break;
    case 'speed':
      announce(Number(k)?'Clock running at '+k+'×':'Clock paused');
      update({ ...state, stopCard:null, speed: Number(k), liveRate: Number(k) || state.liveRate });
      break;
    case 'step':
      update(advanceDay({ ...state, elapsed: 0,stopCard:null }));
      announce('Day ' + state.day);
      break;
    case 'sound':
      sound = !sound;
      update({ ...state, dispatchSound: sound });announce('Office sound '+(sound?'on':'off'));
      break;
    case 'nominate':
      donorId = Number(k);
      render();
      break;

  }
  if (!opener?.isConnected) {
    const target = [...root.querySelectorAll('button[data-act]')].find(
      (el) => el.dataset.act === a && el.dataset.key === k,
    );
    target?.focus({ preventScroll: true });
  }
}
// Keep taps native. A deliberate sideways swipe scrolls the rack, while a
// diagonal pull can carry the truck to the atlas without browser cancellation.
let unitDrag, suppressRackClick = false;
document.addEventListener('pointerdown', e => {
  const chip = e.target.closest('.unit-chip');
  if (!e.isPrimary || e.button !== 0) return;
  suppressRackClick = false;
  if (!draft || !chip) return;
  const rack = chip.closest('.unit-rack');
  unitDrag = {rack, truck:truckById(chip.dataset.key), id:e.pointerId,
    x:e.clientX, y:e.clientY, scroll:rack.scrollLeft};
  chip.setPointerCapture(e.pointerId);
});
function dropTarget(e) {
  const target = document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-act="plan-town"],[data-act="plan-map-route"],.park-unit');
  return target?.matches('.road-hit') ? nearestRoad(target,e.clientX,e.clientY) : target;
}
function previewDrop(drag,target) {
  drag.target?.classList.remove('drop-target');
  drag.target = target;
  target?.classList.add('drop-target');
  const unit = 'No. '+no(drag.truck.id);
  if (!target) return unit;
  const {act,key} = target.dataset;
  const routes = key === 'idle' ? [key] : mapRouteIds(act,key);
  const options = rankedMoves(state,forecast,drag.truck).filter(o => routes.includes(o.lane.id));
  const place = act === 'plan-town' ? names[key] : routeName(key);
  if (!options.length) {
    const reason = drag.truck.shopDays ? 'In workshop' : key === 'idle' ? 'Already in reserve' :
      routes.length === 1 && truckLane(state,drag.truck.id) === routes[0] ? 'Already assigned' : 'No eligible route';
    return unit+' · '+place+' — '+reason;
  }
  const best = options[0];
  const choice = options.length > 1 ? options.length+' routes · Best: ' : '';
  const base = decisionLens(state);
  const profit = best.lens.profit-base.profit;
  const lines = [unit+' · '+choice+(key === 'idle' ? 'Park in reserve' : routeName(best.lane.id))];
  if (key !== 'idle') lines.push((best.blocked === 'closed' ? 'Road closed · ' : '')+
    best.loaded+'/'+best.capacity+' '+loadUnit(best.lane.cargo,best.capacity)+' loaded');
  lines.push('2 days · '+delta(best.lens.pallets-base.pallets)+' plt delivered · '+(profit>0?'+':'')+money(profit)+' profit');
  const donor = laneById(truckLane(state,drag.truck.id));
  if (donor) lines.push(routeName(donor.id)+' tomorrow: '+delta(0-best.sourceLoss)+' '+loadUnit(donor.cargo,Math.abs(best.sourceLoss)));
  return lines.join('\n');
}
document.addEventListener('pointermove', e => {
  const drag = unitDrag;
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX-drag.x, dy = e.clientY-drag.y;
  if (!drag.mode) {
    if (Math.hypot(dx,dy) < 8) return;
    drag.mode = e.pointerType === 'touch' && Math.abs(dx) > 2*Math.abs(dy) ? 'scroll' : 'drag';
  }
  if (drag.mode === 'scroll') {
    drag.rack.scrollLeft = drag.scroll-dx;
    return;
  }
  if (!drag.badge) {
    drag.badge = document.createElement('span');
    drag.badge.className = 'drag-unit';
    drag.badge.textContent = 'No. '+no(drag.truck.id);
    document.body.append(drag.badge);
  }
  const target = dropTarget(e);
  if (target !== drag.target) drag.badge.textContent = previewDrop(drag,target);
  const x = Math.max(4,Math.min(e.clientX+8,innerWidth-drag.badge.offsetWidth-4));
  const above = e.clientY-drag.badge.offsetHeight-12;
  const y = above >= 4 ? above : Math.min(e.clientY+16,innerHeight-drag.badge.offsetHeight-4);
  drag.badge.style.transform = `translate(${x}px,${y}px)`;
});
function endUnitDrag(e) {
  const drag = unitDrag;
  if (!drag || drag.id !== e.pointerId) return;
  unitDrag = null;
  drag.badge?.remove();
  drag.target?.classList.remove('drop-target');
  if (!drag.mode || e.type !== 'pointerup') return;
  suppressRackClick = true;
  if (!draft || drag.mode !== 'drag') return;
  const target = dropTarget(e);
  if (!target) return;
  planUnit = drag.truck.id;
  take(target.dataset.act,target.dataset.key);
}
document.addEventListener('pointerup',endUnitDrag);
document.addEventListener('pointercancel',endUnitDrag);
document.addEventListener('lostpointercapture',endUnitDrag);

// Truck chips in the route popup: tap one, or drag it onto the route forecast, to assign it.
let chipDrag;
document.addEventListener('pointerdown', e => {
  const chip = e.target.closest('.truck-chip');
  if (!chip || !e.isPrimary || e.button !== 0 || chip.getAttribute('aria-disabled') === 'true') return;
  chipDrag = { chip, id: Number(chip.dataset.truck), pointer: e.pointerId, x: e.clientX, y: e.clientY };
  chip.setPointerCapture(e.pointerId);
});
const chipTarget = e => document.elementFromPoint(e.clientX, e.clientY)?.closest('.route-drop');
document.addEventListener('pointermove', e => {
  const drag = chipDrag;
  if (!drag || drag.pointer !== e.pointerId) return;
  if (!drag.badge) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
    drag.badge = drag.chip.cloneNode(true);
    drag.badge.classList.add('chip-ghost');
    // The popup is in the top layer, so the ghost rides inside it to stay visible.
    (drag.chip.closest('dialog') ?? document.body).append(drag.badge);
    drag.chip.classList.add('lifted');
  }
  drag.badge.style.transform = `translate(${e.clientX - 25}px,${e.clientY - 28}px)`;
  drag.at = [e.clientX, e.clientY];
  // Near the top or bottom of the popup, keep scrolling so the forecast can be reached.
  drag.scroll ??= setInterval(() => {
    const body = drag.chip.closest('dialog')?.querySelector('.panel-body');
    if (!body || !drag.at) return;
    const box = body.getBoundingClientRect(), y = drag.at[1];
    if (y < box.top + 48) body.scrollTop -= 10;
    else if (y > box.bottom - 48) body.scrollTop += 10;
  }, 16);
  const target = chipTarget(e);
  if (target !== drag.target) {
    drag.target?.classList.remove('drop-ready');
    target?.classList.add('drop-ready');
    drag.target = target;
  }
});
function endChipDrag(e) {
  const drag = chipDrag;
  if (!drag || drag.pointer !== e.pointerId) return;
  chipDrag = null;
  clearInterval(drag.scroll);
  drag.badge?.remove();
  drag.chip.classList.remove('lifted');
  drag.target?.classList.remove('drop-ready');
  // A tap assigns straight away; a drag assigns only if it ends on the forecast.
  if (e.type === 'pointerup' && (!drag.badge || chipTarget(e))) assignToRoute(drag.id);
}
document.addEventListener('pointerup', endChipDrag);
document.addEventListener('pointercancel', endChipDrag);
// A cargo label in the truck chips opens a small note anchored to it: the room that
// route's trucks have over its order (or what is on hand, if less).
function closeCargoPeek() { document.querySelector('.cargo-pop')?.remove(); }
document.addEventListener('click', e => {
  const label = e.target.closest?.('.cargo-peek');
  const open = document.querySelector('.cargo-pop');
  if (open && (!label || open.dataset.lane === label.dataset.lane)) { closeCargoPeek(); if (label) return; }
  if (!label) return;
  closeCargoPeek();
  const l = laneById(label.dataset.lane), run = forecast.lanes[l.id];
  const [word, n] = run.stock < run.remaining ? ['On-hand', run.stock] : ['Ordered', run.remaining];
  const pop = document.createElement('div');
  pop.className = 'cargo-pop cargo-' + l.cargo;
  pop.dataset.lane = l.id;
  pop.setAttribute('role', 'status');
  pop.setAttribute('aria-label', `Truck capacity ${run.truckCapacity}, ${word.toLowerCase()} ${n}`);
  pop.textContent = `${run.truckCapacity}/${n}`;
  (label.closest('dialog') ?? document.body).append(pop);
  const box = label.getBoundingClientRect(), w = pop.offsetWidth;
  const left = Math.max(8, Math.min(innerWidth - w - 8, box.left + box.width / 2 - w / 2));
  pop.style.left = left + 'px';
  pop.style.setProperty('--arrow', box.left + box.width / 2 - left - 5 + 'px');
  pop.style.top = box.bottom + 6 + 'px';
});
document.addEventListener('scroll', closeCargoPeek, true);
dialog.addEventListener('close', closeCargoPeek);
// Without a pointer, Enter or Space on a chip assigns it.
document.addEventListener('keydown', e => {
  const chip = e.target.closest?.('.truck-chip');
  if (!chip || !['Enter', ' '].includes(e.key)) return;
  e.preventDefault();
  if (chip.getAttribute('aria-disabled') !== 'true') assignToRoute(Number(chip.dataset.truck));
});

let assignmentPress;
function rememberAssignment(e) {
  const el = e.target.closest('[data-act="allocate"]');
  assignmentPress = el && {day:state.day,lane:laneId,key:el.dataset.key};
}
document.addEventListener('pointerdown', rememberAssignment, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') rememberAssignment(e);
}, true);
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled || (suppressRackClick && e.detail)) return;
  const intent = assignmentPress;
  assignmentPress = null;
  const advanced = !suspended && tick(Date.now());
  if (el.dataset.act === 'allocate' && (advanced || details && details.day !== state.day ||
      intent && (intent.day !== state.day || intent.lane !== laneId || intent.key !== el.dataset.key))) {
    if (details) openPanel(details.kind,details.key);
    announce('The dispatch forecast changed. Review the new load before assigning.');
    return;
  }
  const key =
    el.matches('.road-hit') && e.detail
      ? nearestRoad(el, e.clientX, e.clientY).dataset.key
      : el.dataset.key;
  const lane=el.matches('.road-hit') && laneById(key);
  if(!draft && lane && window.innerWidth<=480 && activeLanes(state).some(l=>l.id!==key && l.from===lane.from && l.to===lane.to)) take('bundle',key);
  else take(el.dataset.act, key);
});
let swipeStart;
document.addEventListener('touchstart', e=>{swipeStart=e.target.closest('.letter-well')?[e.touches[0].clientX,e.touches[0].clientY]:null;},{passive:true});
document.addEventListener('touchend',e=>{
  if(!swipeStart)return;
  const dx=e.changedTouches[0].clientX-swipeStart[0],dy=e.changedTouches[0].clientY-swipeStart[1];
  swipeStart=null;if(Math.abs(dx)<65||Math.abs(dx)<2*Math.abs(dy))return;
  const files=mail(state),i=files.findIndex(f=>f.id===currentFile()?.id);
  const next=files[i+(dx<0?1:-1)];if(next)take('read',next.id);
},{passive:true});
document.addEventListener('keydown', (e) => {
  if (draft && dialog.open && !dialog.matches(':modal') && e.key==='Escape') {
    e.preventDefault(); requestDraftClose(); return;
  }
  if(e.target.id==='notice' && ['Enter',' '].includes(e.key)){e.preventDefault();take('receipt');return;}
  if (e.target.matches('.road-hit') && ['Enter', ' '].includes(e.key)) {
    e.preventDefault();
    take(e.target.dataset.act, e.target.dataset.key);
  }
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog && !draft) take('close');
});
function requestDraftClose() {
  if (!draft.steps.length) finishDraft(false);
  else openPanel(details?.kind==='discard-plan'?'planner':'discard-plan');
}
dialog.addEventListener('cancel', e => {
  // All dismissals go through take(). Changing the presentation can safely
  // close and reopen the native dialog without changing the active draft.
  e.preventDefault();
  take('close');
});
window.addEventListener('hashchange', () => {
  const to = location.hash.slice(1);
  if (allowedView(to) && to !== current) {
    if (draft) {
      history.replaceState(null,'','#'+current);
      requestDraftClose();
      return;
    }
    close();
    current = to;
    render();
  }
});
function save(now = Date.now()) {
  state.savedAt = lastSave = now;
  if(draft) draft.base.savedAt=now;
  if (!session.save) return;
  try {
    session.save(draft?.base ?? state);
    saveFailed = false;
  } catch {
    if (!saveFailed) announce('Device storage unavailable. This session is still playable.');
    saveFailed = true;
  }
}
function tick(now) {
  state.elapsed += Math.max(0, now - last) * state.speed;
  last = now;
  const advanced = state.elapsed >= DAY_MS;
  while (state.elapsed >= DAY_MS) {
    state = advanceDay({ ...state, elapsed: state.elapsed - DAY_MS });
    const event=interruption(state,forecastDay(state))??{level:'note',text:'Day '+state.day+' deliveries posted'};
    if(pausesFor(state,event.level,state.speed)) {
      state={...state,elapsed:0,speed:0,stopCard:event.text}; announce('Clock stopped · '+event.text); noise(event.level==='stop'?560:1100,event.level==='stop'?.3:.16); break;
    }
  }
  if (advanced) {
    forecast = forecastDay(state);
    render();
    if(!dialog.open && state.stopCard){ current='map';location.hash='map';render(); }
    if (dialog.open && details && !draft) {
      dialog.querySelector('.stale')?.remove();
      dialog.querySelector('.modal-head').after(Object.assign(document.createElement('div'), {className:'stale',innerHTML:button('refresh','Day '+state.day+' · Showing day '+details.day+' · Refresh','','control')}));
    }
  }
  if (advanced || now - lastSave >= 2000) save(now);
  return advanced;
}
function frame() {
  if (!suspended && !document.hidden) {
    tick(Date.now());
    if(state.speed) root.querySelector('.day')?.style.setProperty('--progress', (100*state.elapsed/DAY_MS)+'%');
    if (state.speed && !reduced.matches) root.querySelector('.roads')?.setCurrentTime(2 + state.elapsed / 1000);
  }
  requestAnimationFrame(frame);
}
function suspend() {
  if (suspended) return;
  tick(Date.now());
  save();
  suspended = true;
}
function resume() {
  if (!suspended || document.hidden) return;
  last = Date.now();
  let caughtReturn=false;
  if (session.save) {
    const caught = catchUp(draft?.base ?? state, last);
    if(draft && caught.away.blocks) {
      // Away freight changes the depot baseline. Reopen the live board for a fresh plan.
      draft=null;
      close();
    }
    if(draft) {
      draft.base=caught.state;
      state={...state,awayElapsed:caught.state.awayElapsed};
    } else state=caught.state;
    if (caught.away.blocks) { awayReport = caught.away; caughtReturn=true; state.speed=0; }
  }
  suspended = false;
  update(state);
  if (awayReport?.blocks && !draft && caughtReturn) openPanel('return');
  else if (dialog.open && details) refreshPanel();
}
export function startDispatch(initial, options = {}) {
  session = options;
  state = { ...initial, speed: initial.dispatchEdition === 3 && !options.away?.blocks ? initial.speed : 0, dispatchEdition: 3 };
  sound = state.dispatchSound ?? true;
  forecast = forecastDay(state);
  current = allowedView(location.hash.slice(1)) ? location.hash.slice(1) : 'map';
  alertKey = null;
  laneId = null;
  donorId = roster(state, 'idle')[0]?.id ?? state.fleet[0].id;
  awayReport = options.away;
  last = Date.now();
  save(last);
  document.addEventListener('visibilitychange', () => (document.hidden ? suspend() : resume()));
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', resume);
  render();
  if (awayReport?.blocks) openPanel('return');
  requestAnimationFrame(frame);
}
