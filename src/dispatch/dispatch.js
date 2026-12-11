import { goals, contracts, commitments, memos, interruption, seasonDial, pausesFor } from './office.js';
import { fleetMismatches, rankedMoves, decisionLens, reconcile } from './planning.js';
import {
  activeLanes,
  allLanes,
  TRUCK_TYPES,
  DAY_MS,
  FAIRHAVEN_COST,
  LOADING_DOCK_COST,
  roster,
  truckLane,
  weatherOf, truckPayload,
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
  openSite, buyRegion, fitChains, CHAIN_COST, regionOf, depotLoadingLimit,
  buyReliefFood,
  firstCedarPickup,
  DEFAULT_SERVICE_LANE,
  CEDAR_ORDER,
  networkNotices,
  DISRUPTIONS,
  CONDITIONS,
  FUEL_RATE,
  FUEL_SPIKE,
  CARGOS,
  iceSpaces,
  LONG_HAUL_KM,
  LOADING_DOCK_PALLETS,
  allNodes,
  isDepot,
  DEPOT_IDS,
  MAP,
  REGIONS,
  openRegion,
  CARGO_ORDER,
  cargosInPlay,
  truckCapacity,
} from '../sim.js';
import { condition, overhaulTruck, wearKm, OVERHAUL_COST } from '../upkeep.js';
import { unlockEverything, jumpTo, addCash } from '../debug.js';
import { icon } from '../icons.js';
import { alertChain, gapKey, nextGap, shortageCause } from './alerts.js';
import { loadNote } from './docket.js';
import { routeBanner } from './route-art.js';
import { mark } from './marks.js';
import { toggleTrial } from '../rival.js';
import { SITES, growthProgress, siteOpen } from '../growth.js';
import {
  rules,
  dailyForecast, sparkline,
  marketHistory,
  weekSummary,
  priorityReport,
  rivalDispatch,
} from './reports.js';
import fleetPoster from '../art/print/fleet-poster.webp';
import { atlas, stationDetails, depotNextDay, stationNow, forecastBox, routeLoadCargo, marker, shortageAlert } from './map.js';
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
  unitShort,
  unitWord,
} from './paper.js';

const locationBanners = import.meta.glob('../art/banners/locations/*.webp', { eager: true, import: 'default' });
const routeBanners = import.meta.glob('../art/banners/routes/*.webp', { eager: true, import: 'default' });
// Each map names its painted atlas in src/art/print; the stylesheet paints whichever is set here.
const atlasArt = import.meta.glob('../art/print/*.webp', { eager: true, import: 'default' });

function sheetBanner(content, stock = '') {
  return `<figure class="sheet-banner${stock ? ' has-stock' : ''}">${content}${stock ? `<div class="banner-stock">${stock}</div>` : ''}</figure>`;
}

// A place without painted banner art yet (a new map) gets a plain paper band in its place.
function bannerImage(src, label) {
  if (!src) return `<div class="banner-blank" role="img" aria-label="${label}"></div>`;
  return `<img src="${src}" width="1600" height="400" alt="${label}">`;
}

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
const assignDialog = document.querySelector('#assign');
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
const cargoOrder = CARGO_ORDER;
function roadLanes(lane) {
  return activeLanes(state).filter(l=>l.from===lane.from && l.to===lane.to)
    .sort((a,b)=>cargoOrder.indexOf(a.cargo)-cargoOrder.indexOf(b.cargo));
}
function tapDestination(truck, lane, lanes) {
  if (truckLane(state,truck.id) !== lane.id) return lane;
  return lanes.find(l=>l.id!==lane.id && truckPayload(truck.type,l,weatherOf(forecast, l.from),state.loadingDock, truck.chains)) ?? lane;
}

// Every truck as a small chip: body silhouette, number, and what it would carry on this route.
// Group each physical road once, with a separate tray for each commodity.
// Each chip carries a stripe in the colour of the cargo it is on now, so a lifted chip still says
// what it leaves behind. Trucks that cannot work this route stay visible but faded.
function truckChips(lane) {
  const lanes = roadLanes(lane);
  const chip = t => {
    const home = truckLane(state, t.id);
    const here = home === lane.id;
    const target = tapDestination(t,lane,lanes);
    const payload = truckPayload(t.type,target,weatherOf(forecast, target.from),state.loadingDock, t.chains);
    const unit = unitShort(target.cargo);
    const movable = !t.shopDays && lanes.some(l=>l.id!==home && truckPayload(t.type,l,weatherOf(forecast, l.from),state.loadingDock, t.chains));
    const hint = t.shopDays ? 'In workshop' : target.id === home ? 'Already assigned' : 'Tap to assign to '+cargoName[target.cargo];
    return `<button type="button" class="truck-chip cargo-${laneById(home)?.cargo ?? 'idle'}${here ? ' here' : ''}${!movable ? ' blocked' : ''}" data-truck="${t.id}" ${movable?'':'aria-disabled="true"'}
      aria-label="No. ${no(t.id)}, ${TRUCK_TYPES[t.type].label}, ${payload} ${unit}. ${hint}.">
      ${mark(t.type)}<b>${no(t.id)}</b><small>${payload} ${unit}</small></button>`;
  };
  const byLane = new Map();
  for (const t of state.fleet) {
    const home = truckLane(state, t.id);
    if (!byLane.has(home)) byLane.set(home, []);
    byLane.get(home).push(t);
  }
  const tray = list => `<div class="chip-tray">${list.map(chip).join('')}</div>`;
  const reserve = byLane.get('idle');
  const reserveClump = reserve ? `<div class="chip-road reserve"><div class="chip-road-head"><span class="shelf-road">Reserve</span></div><div class="chip-road-cargos"><div class="chip-cargo cargo-idle"><span class="cargo-tag">Idle</span>${tray(reserve)}</div></div></div>` : '';
  const roads = new Map();
  const roadKey = l => l.from + '-' + l.to;
  for (const l of activeLanes(state)) {
    if (!byLane.has(l.id)) continue;
    const key = roadKey(l);
    if (!roads.has(key)) roads.set(key, []);
    roads.get(key).push(l);
  }
  const ordered = [...roads.values()]
    .sort(([a],[b]) => Number(roadKey(b) === roadKey(lane)) - Number(roadKey(a) === roadKey(lane)) || roadName(a).localeCompare(roadName(b)));
  const clumps = ordered.map(group => {
    const lanes = group.sort((a,b)=>Number(b.id===lane.id)-Number(a.id===lane.id));
    const first = lanes[0];
    const blocks = lanes.map(l => `<div class="chip-cargo cargo-${l.cargo}${l.id===lane.id?' this-route':''}"><button type="button" class="cargo-peek" data-lane="${l.id}" aria-haspopup="dialog"><i class="dot"></i>${CARGOS[l.cargo].short}</button>${tray(byLane.get(l.id))}</div>`).join('');
    return `<div class="chip-road"><div class="chip-road-head">${button('route',roadName(first),first.id,'road-link shelf-road')}</div><div class="chip-road-cargos">${blocks}</div></div>`;
  });
  return `<section class="truck-chips"><div class="chips-head"><span class="kicker">Fleet assignment</span><small>Tap or drag onto the forecast</small></div><div class="chip-grid">${reserveClump}${clumps.join('')}</div></section>`;
}
function routeRoster(lane) {
  const trucks = state.fleet.filter(t => truckLane(state, t.id) === lane.id);
  return trucks.length ? `<div class="roster route-roster">${trucks.map(t => row(t, state, 'unassign-truck', forecast)).join('')}</div>` : '';
}
// Put a dragged truck on the open route, keeping the route popup open.
function assignToRoute(id, targetLaneId = laneId) {
  const truck = truckById(id), lane = laneById(targetLaneId);
  if (!truck || !lane) return;
  if (truckLane(state, id) === lane.id) {
    if (laneId !== lane.id) take('focus-cargo',lane.id);
    announce('No. ' + no(id) + ' is already on this route.');
    return;
  }
  if (truck.shopDays) { announce('No. ' + no(id) + ' is in the workshop.'); return; }
  if (!truckPayload(truck.type, lane, weatherOf(forecast, lane.from), state.loadingDock, truck.chains)) {
    announce('No. ' + no(id) + ' cannot carry ' + cargoName[lane.cargo].toLowerCase() + '.'); return;
  }
  // Keep the trucks where they were on screen, so several can be tapped in a row.
  const body = () => document.querySelector('#panel .panel-body');
  const top = body()?.scrollTop ?? 0;
  laneId = details.key = details.lane = lane.id;
  update(moveTruck(state, id, lane.id));
  refreshPanel();
  if (body()) body().scrollTop = top;
  announce('No. ' + no(id) + ' → ' + roadName(lane)+' · '+cargoName[lane.cargo], 2400, .16);
}
// What changes this route tomorrow, as a bar at the top of its screen: weather and ice that
// take truck space, the loading dock that adds it, fuel prices, closures, loading limits and
// supply cut at the route's source. Nothing shows on an ordinary day.
function routeConditions(lane, run) {
  const w = weatherOf(forecast, lane.from), day = forecast.day, unit = lane.cargo === 'beams' ? 'beams' : 'pallets';
  const notices = networkNotices(state).filter(n => n.start <= day && n.end >= day);
  const items = [], pills = [];
  const add = (glyph, name, effect, kind = 'warn') => items.push(`<li class="${kind}">${icon(glyph)}<b>${name}</b><span>${effect}</span></li>`);
  // Closures, rain and heat show as pills that explain themselves when tapped.
  if (run.blocked === 'closed') {
    const notice = notices.find(n => DISRUPTIONS[n.kind].lane === lane.id);
    pills.push(condPill('CLOSED', notice ? `${DISRUPTIONS[notice.kind].name}: closed through day ${notice.end}.`
      : lane.cargo === 'beams' ? 'Bridge weight limit: no beam runs tomorrow.' : 'Road closed tomorrow.'));
  }
  if (regionOf(lane.from).conditions?.[w]) pills.push(condPill(w.replaceAll('-', ' ').toUpperCase(), CONDITIONS[w].detail));
  if (w === 'rain' && CARGOS[lane.cargo].stocked) pills.push(condPill('RAIN', 'Heavy rain: trucks carry 2 fewer pallets per run (−2 plt/truck).'));
  const ice = iceSpaces('standard', lane, w);
  // A long run's ice is marked by the LONG pill beside the distance instead.
  if (ice && !iceSpaces('standard', lane, 'clear'))
    pills.push(condPill('HEAT', `Heatwave: standard and flatbed trucks carrying food reserve ${ice} spaces for ice (−${ice} plt/truck).`));
  if (state.loadingDock && isDepot(lane.from) && CARGOS[lane.cargo].stocked)
    add('warehouse', 'Loading dock', `+${LOADING_DOCK_PALLETS} plt/truck`, 'good');
  if (w === 'fuel-spike') add('fuel', 'Fuel spike', '+35% fuel');
  const crew = notices.find(n => DISRUPTIONS[n.kind].limit);
  if (crew && lane.from === DEPOT_IDS[0]) add('boxes', 'Loading crew short', `${short[lane.from]} loads ${DISRUPTIONS[crew.kind].limit} plt/day in all`);
  if (w === 'heatwave' && lane.from === 'cedar') add('thermometer', 'Heatwave', 'Cedar Farms −8 plt/day');
  if (w === 'port-backlog' && lane.from === 'bayport') add('anchor', 'Port backlog', 'Bayport −8 plt/day');
  const rival = forecast.rival?.routes.find(r => r.lane === lane.id);
  if (rival?.booked) add('truck', 'Tideway', `carries ${rival.booked} of ${short[lane.to]}’s ${cargoName[lane.cargo].toLowerCase()}/day`, 'rival');
  for (const n of notices) {
    const d = DISRUPTIONS[n.kind];
    if (d.supplier === lane.from && d.loss) add('circle-alert', d.name, `−${d.loss} ${unitShort(lane.cargo)}/day through day ${n.end}`);
  }
  return { items, pills };
}
// A dark pill naming a condition; tapping it opens a note anchored beneath. The figure in
// brackets never splits from its unit when the note wraps.
function condPill(word, note) {
  const text = note.replace(/ \(/g, '\u00a0(').replace(/ (plt|bm)\//g, '\u00a0$1/');
  return `<button type="button" class="long-pill cond-pill stock-peek" data-note="${escapeText(text)}" aria-label="${escapeText(note)}">${word}</button>`;
}
const pillRow = pills => pills.length ? `<div class="cond-pills">${pills.join('')}</div>` : '';
// Supplier towns: the heat at Cedar and any crew shortage, strike or stoppage running tomorrow.
function townPills(id) {
  const day = forecast.day, pills = [];
  const w = weatherOf(forecast, id);
  if (regionOf(id).conditions?.[w]) pills.push(condPill(w.replaceAll('-', ' ').toUpperCase(), CONDITIONS[w].detail));
  if (id === 'cedar' && forecast.weather === 'heatwave')
    pills.push(condPill('HEAT', 'Heatwave: Cedar packs 8 fewer food pallets (−8 plt/day), and food spoils faster in storage.'));
  for (const n of networkNotices(state).filter(n => n.start <= day && n.end >= day)) {
    const d = DISRUPTIONS[n.kind];
    if (d.supplier !== id || !d.loss) continue;
    if (n.kind === 'harvest') pills.push(condPill('CREW SHORTAGE', `Harvest crew shortage: Cedar packs ${d.loss} fewer food pallets a day (−${d.loss} plt/day) through day ${n.end}.`));
    else if (n.kind === 'port') pills.push(condPill('STRIKE', `Dock strike: Bayport receives ${d.loss} fewer materials pallets a day (−${d.loss} plt/day) through day ${n.end}.`));
    else if (n.kind.startsWith('strike-')) pills.push(condPill('LABOR STOPPAGE', `Labor stoppage: ${names[id]} loses up to ${d.loss} pallets a day (−${d.loss} plt/day) through day ${n.end}. ${names[d.relief]} offers ${d.loss} extra materials pallets for pickup.`));
  }
  return pills;
}
// What the route earns tomorrow, worked out: revenue from the forecast load, the fuel to
// carry it, and what is left. Supply legs into the Crossroads depot are paid nothing
// themselves; their freight earns when it goes on to a market.
function laneEarnings(lane) {
  const run = forecast.lanes[lane.id];
  const unit = unitShort(lane.cargo);
  const weather = weatherOf(forecast, lane.from);
  const rate = FUEL_RATE * (weather === 'fuel-spike' ? FUEL_SPIKE : CONDITIONS[weather].fuel ?? 1);
  const trucks = run.dispatched;
  const fuelWork = trucks ? `${trucks} ${trucks === 1 ? 'truck' : 'trucks'} × ${lane.km * 2} km round trip × $${rate.toFixed(2)}/km` :
    'No truck loads, so none drives';
  const depot = isDepot(lane.to);
  const premium = lane.cargo === 'beams' || depot ? 1 : regionOf(lane.to).tariff?.multiplier ?? (0.85 + state.nodes[lane.to].reputation / 400);
  const revenue = depot ? 0 : Math.round(run.quantity * CARGOS[lane.cargo].rate * premium);
  const payWork = depot ? 'Paid at the market, not the depot · earns when it goes on to a market' :
    regionOf(lane.to).tariff ? `${run.quantity} ${unit} × $${(CARGOS[lane.cargo].rate * premium).toFixed(2)} government rate` :
    premium === 1 ? `${run.quantity} ${unit} × $${CARGOS[lane.cargo].rate}` :
    `${run.quantity} ${unit} × $${(CARGOS[lane.cargo].rate * premium).toFixed(2)} · $${CARGOS[lane.cargo].rate} at ${short[lane.to]}’s confidence of ${state.nodes[lane.to].reputation}`;
  return { revenue, fuel: run.fuel, work: `<p><b>${cargoName[lane.cargo]}</b> · ${payWork} = ${money(revenue)}<br>${fuelWork} = ${money(run.fuel)}</p>` };
}
function routeMoney(lanes) {
  const results = lanes.map(laneEarnings);
  const revenue = results.reduce((n,r)=>n+r.revenue,0), fuel = results.reduce((n,r)=>n+r.fuel,0);
  return `<footer class="road-earnings">Day ${forecast.day} earnings · Rev ${money(revenue)} − Fuel ${money(fuel)} = <b class="${revenue<fuel?'negative':''}">${money(revenue-fuel)}</b>
    <details class="eq-work"><summary>Rate &amp; fuel breakdown</summary>${results.map(r=>r.work).join('')}</details></footer>`;
}

// Long roads: unrefrigerated trucks hauling food give up room to ice. Tapping the pill explains.
function longPill() {
  const n = iceSpaces('standard', { cargo: 'food', km: LONG_HAUL_KM }, 'clear');
  return `<button type="button" class="long-pill stock-peek" data-note="Standard and flatbed trucks carrying food reserve ${n} spaces for\u00a0ice (−${n}\u00a0plt/truck)." aria-label="Long run: standard and flatbed trucks carrying food reserve ${n} spaces for ice">LONG</button>`;
}
function roadForecast(lanes) {
  const gap = forecast.shortage.find(g=>gapKey(g)===alertKey);
  const cause = gap && shortageCause(state,forecast,gap);
  const conds = lanes.map(l=>routeConditions(l,forecast.lanes[l.id]));
  const notices = conds.map(c=>c.items), pills = conds.map(c=>c.pills);
  const shared = notices[0].filter(item=>notices.every(list=>list.includes(item)));
  const sharedPills = pills[0].filter(p=>pills.every(list=>list.includes(p)));
  const list = items => items.length ? '<ul class="route-conditions">'+items.join('')+'</ul>' : '';
  const boxes = lanes.map((l,i)=>{
    const chain = cause?.lane.id===l.id ? `<p class="alert-chain">${alertChain(gap,l)}</p>` : '';
    return routeLoadCargo(l,forecast,{
      focused: l.id===laneId, priority: state.priority===l.id,
      content: pillRow(pills[i].filter(p=>!sharedPills.includes(p)))+list(notices[i].filter(item=>!shared.includes(item)))+chain,
    }) + routeRoster(l);
  }).join('');
  return forecastBox(forecast.day,pillRow(sharedPills)+list(shared)+boxes,'road-forecast');
}
// Debug mode: the red Debug button beside Board, shown in every copy of the game while it is in
// development. Set SHOW_DEBUG to false before release; ?debug still turns it on for one device.
const SHOW_DEBUG = true;
const debugMode = SHOW_DEBUG || (() => {
  const flag = new URLSearchParams(location.search).get('debug');
  try {
    if (flag === 'off') localStorage.removeItem('trucks-debug');
    else if (flag !== null) localStorage.setItem('trucks-debug', '1');
    return localStorage.getItem('trucks-debug') === '1';
  } catch { return flag !== null && flag !== 'off'; }
})();
// The regions this company has opened, left to right, and the one the atlas is showing.
let regionIndex = 0;
const openRegions = () => REGIONS.filter(r => r.nodes.some(n => state.nodes[n.id]));
function regionArrows(list, i) {
  if (list.length < 2) return '';
  const arrow = (dir, to, glyph) => to ? button('flip-region', `<svg aria-hidden="true" viewBox="0 0 12 20" width="12" height="20"><path d="${glyph}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`, String(i + dir),
    'region-arrow ' + (dir < 0 ? 'prev' : 'next'), `aria-label="Show ${to.name}"`) : '';
  return arrow(-1, list[i - 1], 'M9 2 L3 10 L9 18') + arrow(1, list[i + 1], 'M3 2 L9 10 L3 18');
}
function mapScreen() {
  const regions = openRegions();
  regionIndex = Math.min(regionIndex, regions.length - 1);
  const region = regions[regionIndex];
  const notices = networkNotices(state).length;
  const boardLabel = state.stopCard ? 'Clock stopped' : notices ? 'Board · '+notices : 'Board';
  return `<main class="map-page"><header class="atlas-title">
    <div class="atlas-pill"><small class="atlas-date" aria-label="Day ${forecast.day} forecast: ${CONDITIONS[weatherOf(forecast, region.nodes[0].id)].name}">Day ${forecast.day} · ${CONDITIONS[weatherOf(forecast, region.nodes[0].id)].name}</small><h1 class="sr-only">Freight atlas</h1></div>
    <div class="atlas-tools">${debugMode ? button('debug', 'Debug', '', 'frame-button debug-button') : ''}${button('board',boardLabel,'','frame-button'+(state.stopCard?' caution':'')+(notices?' has-notices':''),'aria-label="Dispatch board, '+(state.stopCard?'clock stopped: '+escapeText(state.stopCard)+', ':'')+notices+' road notices"')}
    </div></header>
    ${atlas(state,forecast,laneId,region,region.atlas.image ? atlasArt[`../art/print/${region.atlas.image}`] : null)}${regionArrows(regions, regionIndex)}</main>`;
}
function fleetScreen() {
  const idle = roster(state, 'idle').length;
  const mismatches = fleetMismatches(state,forecast);
  const recommendations = new Map();
  const slugs = {'Needs attention':'attention','Spare capacity':'spare',Mismatched:'mismatched',Working:'working',Reserve:'reserve'};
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
  <div class="roster-labels"><span>Unit</span><span>Route &amp; load</span><span>Wear</span></div>
  <div class="roster">${[...groups].filter(([,ts])=>ts.length).map(([name,ts])=>'<h3 class="group-head group-'+slugs[name]+'"><span>'+name+'</span><b>'+ts.length+'</b></h3>'+ts.sort((a,b)=>truckLane(state,a.id).localeCompare(truckLane(state,b.id))).map(t=>row(t,state,'truck',forecast,recommendations.get(t.id),t.id===fleetFocus?'focus-truck':'')).join('')).join('')}</div></main>`;
}
function ledger() {
  const report = state.report;
  const entries=[...state.history,...(state.awayEntry?[state.awayEntry]:[])].sort((a,b)=>b.day-a.day || Number(b===state.awayEntry)-Number(a===state.awayEntry)).slice(0,8);
  // The account as a ledger card: lines, a strong rule, operating profit with its trend, cash as the footer.
  const account = `<article class="account-card"><header><h2>Operating account</h2><b>Day ${state.day}</b></header>
    <dl>${line('Freight revenue', money(report.revenue))}${line('Fuel', money(-report.fuel))}${line('Depot & service', money(-report.service))}${line('Contract balance', money(report.contracts))}</dl>
    <div class="account-profit"><span>Operating profit</span>${sparkline((state.dispatchHistory??[]).map(d=>d.profit),'Daily profit')}<b class="${report.profit<0?'neg':''}">${money(report.profit)}</b></div>
    <div class="account-cash"><span>Cash on hand</span><b>${money(state.cash)}</b></div></article>`;
  const tiles = [
    ['history', 'Dispatch history', 'ledger'],
    ['week', '7-day forecast', 'calendar'],
    ['market-history', 'Market service', 'northmarket'],
    ['region', 'Regional report', 'route'],
    ['lane-results','Lane results','route'],
  ].map(([k, n, i]) => button(k, mark(i) + '<span>' + n + '</span>', '', 'report-tile')).join('') +
    button('away', mark('ledger') + '<span>Away work</span><i class="switch' + (state.awayEnabled ? ' on' : '') + '">' + (state.awayEnabled ? 'On' : 'Off') + '</i>', '', 'report-tile away-tile', `aria-pressed="${state.awayEnabled}"`);
  // Each day ahead in a fixed three-line card: the day, pallets, one-word flags that never clip.
  const week = forecastWeek(state).map(d => {
    const flags = [d.disruptions.length ? 'Notice' : '', d.shop.length ? 'Shop' : '', d.deadlines.length ? 'Due' : ''].filter(Boolean);
    const title = [d.disruptions.length ? 'Road notice' : '', d.shop.length ? 'Workshop' : '', d.deadlines.length ? 'Deadline' : ''].filter(Boolean).join(' / ');
    return button('week', `<small>Day ${d.day}</small><b>${Math.round(d.delivered)} plt</b><span class="flags">${(flags.length ? flags : ['Clear']).map(f => `<i class="${f.toLowerCase()}">${f}</i>`).join('')}</span>`, d.day, 'week-card', title ? `title="${title}"` : '');
  }).join('');
  const log = entries.map(e => `<div class="log-row"><div><small>Day ${e.day}</small><i class="cat ${escapeText(e.type)}">${escapeText(e.type)}</i></div><p>${escapeText(displayNames(e.title))}</p></div>`).join('');
  return `<main class="ledger-page"><div class="paper-title"><h1>Day ledger</h1></div>
    <div class="ledger-content">${account}
    <div class="report-grid">${tiles}</div>
    <h3 class="section-head">Week ahead</h3><div class="week-strip">${week}</div>
    <h3 class="section-head">Recent entries</h3><div class="log-list">${log}</div>
    ${awayReport?.blocks ? `<p class="away-report">Away work · ${awayReport.blocks} ${awayReport.blocks === 1 ? 'batch' : 'batches'} · ${Object.values(awayReport.moved).reduce((a, b) => a + b, 0)} pallets consolidated${awayReport.capped ? ' · 8-hour limit' : ''}</p>` : ''}
    ${saveFailed ? '<p>Device storage unavailable · session only</p>' : ''}</div></main>`;
}
// Raw ids that reach the page in event text read as names: northmarket → Northmarket.
const PLACE = allNodes.map(n => n.id).join('|');
function displayNames(text) {
  return String(text).replace(new RegExp(`\\b(${PLACE})-(${PLACE})\\b`, 'g'), (_, a, b) => short[a] + ' → ' + short[b]).replace(new RegExp(`\\b(${PLACE})\\b`, 'g'), id => short[id] ?? id);
}
function samples() {
  const risk = { ...state.fleet[0], wear: 5500 },
    warn = { ...risk, wear: 4500 };
  return `<main class="standards paper">${title('Regional dispatch', 'Control sheet')}
   <section><h2>Atlas controls</h2><div class="sample-map">${shortageAlert(1, 'Lakeside')}${marker(DEPOT_IDS[0], names[DEPOT_IDS[0]], 48, 36)}</div></section>
   <section><h2>Dispatch actions</h2><div class="sample-line">${ctl('workshop', 'Workshop', 'wrench', '')}${button('none', 'Booked', '', 'control', 'disabled')}</div></section>
   <section><h2>Contract marks</h2><div class="sample-line">${stamp(false, state.day, Boolean(state.nodes.fairhaven))}${stamp(true, 30)}</div></section>
   <section><h2>Truck entry &amp; condition</h2>${row(state.fleet[0], state)}<div class="sample-line conditions">${wear(state.fleet[0])}${wear(warn)}${wear(risk)}${wear({ shopDays: 1 })}</div></section>
   <section><h2>Lane figures &amp; notices</h2><div class="sample-line">${button('short-note', '<small>Distance</small><b>113 km</b>', '', 'figure')}${button('alerts', icon('circle-alert') + ' 15 food short', '', 'control caution')}</div></section>
   <section><h2>Document entry</h2><dl class="terms">${line('Opening cost', money(FAIRHAVEN_COST))}${line('Nominated vehicle', button('donor', 'No. ' + no(donorId) + ' ' + icon('chevron-right'), '', 'entry-button'))}</dl></section></main>`;
}
function render() {
  const active = document.activeElement;
  const focus = root.contains(active) ? active.closest('[data-act]') : null;
  const scroller = root.querySelector('.fleet-page, .ledger-content, .letter-well');
  const scroll = scroller?.scrollTop ?? 0;
  const oldCash = root.querySelector('.cash b')?.textContent,
    oldDay = root.querySelector('.day b')?.textContent;
  reconcile(root, `<div class="machine ${state.quietBoard?'quiet-board':''}">${header(state, sound, forecast)}${{ map: mapScreen, contract: () => correspondence(state, currentFile(), donorId, firstDispatch), fleet: fleetScreen, ledger, controls: samples }[current]()}${nav(current, state, contracts(state), mail(state))}</div>`);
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
  applyMapView();
  root.querySelector('.day')?.style.setProperty('--progress', (100*state.elapsed/DAY_MS)+'%');
  for (const svg of root.querySelectorAll('.roads')) {
    svg.setCurrentTime(2 + state.elapsed / 1000);
    svg.pauseAnimations();
  }
}
function announce(message, frequency = 1400, volume = .08) {
  clearTimeout(receiptTimer);
  const notice = document.querySelector('#notice');
  notice.classList.remove('visible');
  notice.tabIndex = -1;
  const panelStatus = (assignDialog.open && assignDialog.querySelector('.panel-status')) || (dialog.open && dialog.querySelector('.panel-status'));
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
// The truck a route-sheet row sent the player to, marked on the fleet screen until they leave it.
let fleetFocus = null;
function showInFleet(id) {
  fleetFocus = Number(id);
  close();
  if (current === 'fleet') render(); else visit('fleet');
  requestAnimationFrame(() => root.querySelector('.roster-row.focus-truck')?.scrollIntoView({ block: 'center' }));
}
function visit(to) {
  if (to === current) return;
  if (to !== 'fleet') fleetFocus = null;
  current = to;
  if (to==='ledger' && state.awayUnread) {state={...state,awayUnread:false};save();}
  if (to==='contract') {
    const id=currentFile()?.id;
    if (id && !state.readLetters?.includes(id)) {state={...state,readLetters:[...(state.readLetters??[]),id]};save();}
  }
  location.hash = to;
  render();
}
function pick(action, key, label, value, disabled = false, cls = '') {
  return button(action, `<span>${label}</span><b>${value}</b>`, key, 'pick' + (cls ? ' ' + cls : ''), disabled ? 'disabled' : '');
}
const bodyTraits = {
  tanker: 'A dedicated tank body for heating fuel. Carries 22 pallets per trip in clear weather.',
  standard: 'The all-rounder. Loses space to ice on long or hot food runs.',
  refrigerated: 'Keeps its full food load on long and hot runs. Carries less of everything else.',
  flatbed: 'Open deck: best for materials and the only body that carries beams. Poor for fresh food.',
};
const loadUnit = (cargo, n) => CARGOS[cargo]?.unit ? unitWord(cargo, n) : 'plt';
// What a body carries of each cargo on a short run in clear weather.
function specSheet(type) {
  const cell = (cargo) => { const n = truckCapacity(type, cargo);
    return `<div class="spec${n ? '' : ' none'}">${icon(cargoIcon[cargo])}<b>${n ? n + ' ' + loadUnit(cargo, n) : '—'}</b><small>${cargoName[cargo]}</small></div>`; };
  return `<div class="spec-sheet">${cargosInPlay(state).map(cell).join('')}</div><p class="spec-trait">${bodyTraits[type]}</p>`;
}
const specLine = (type) => cargosInPlay(state)
  .filter((cargo) => truckCapacity(type, cargo))
  .map((cargo) => `${cargoName[cargo]} ${truckCapacity(type, cargo)}`).join(' · ');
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
let receiptTimer;
// True while a route popup is open: the route stays highlighted on the map without its docket.
let routeView = false;
// Whether the route popup holds its forecast at the top; kept from one route to the next.
// The assignment popup over a route sheet: one commodity's forecast pinned on top, the fleet's chips below.
let assignLane = null;
const delta = n => (n > 0 ? '+' : '') + number(n);
function lensRow(before, after) {
  return '<small>' + delta(after.pallets-before.pallets) + ' pallets · ' + money(after.profit-before.profit) + ' profit</small>';
}
// The depot's working parts in one list: who is in the shop, what the crew loads, then the
// away-work switch and the loading dock.
function depotOps(id) {
  const outbound=activeLanes(state).filter(l=>l.from===id);
  const loaded=outbound.reduce((v,l)=>v+forecast.lanes[l.id].quantity,0);
  const limit = Math.min(depotLoadingLimit(forecast, id), id === DEPOT_IDS[0] ? forecast.disruptions.map(d => DISRUPTIONS[d.kind].limit).find(Boolean) ?? Infinity : Infinity);
  const fact=(label,value)=>`<div class="pick fact"><span>${label}</span><b>${value}</b></div>`;
  return '<section class="depot-ops"><h3>Depot operations</h3>'+
    fact('Shop',forecast.shop.length?forecast.shop.map(t=>'No. '+t.id).join(', '):'None')+
    fact('Loading crew',loaded+(Number.isFinite(limit)?' of '+limit:'')+' plt'+(state.loadingDock?' · Dock +2':''))+
    pick('away','','Away work',state.awayEnabled?'On':'Off')+pick('buy','','Loading dock',state.loadingDock?'Built':money(LOADING_DOCK_COST))+'</section>';
}
function routeName(id) {
  const lane = laneById(id);
  return lane ? short[lane.from] + ' → ' + short[lane.to] + ' · ' + lane.cargo : 'Reserve';
}
function routeRows(truck, action) {
  if (truck.shopDays) return '<p>No. '+no(truck.id)+' is booked into the workshop.</p>';
  const current = decisionLens(state);
  const moves = rankedMoves(state, forecast, truck);
  // What the truck's own route loses if it leaves is the same for every row: say it once, above the table.
  const loss = Math.max(0, ...moves.map(o => o.sourceLoss ?? 0));
  const rows = moves.map(option => {
    const { lane, lens } = option;
    const notes = [];
    if (lane.id !== 'idle') {
      if (option.blocked === 'closed') notes.push('<em class="tag stop">Road closed</em>');
      const adjustment = loadNote(truck.type, lane, weatherOf(forecast, lane.from), state.loadingDock, truck.chains);
      if (adjustment) notes.push('<em class="tag">' + adjustment + '</em>');
    }
    const profit = lens.profit - current.profit, delivered = lens.pallets - current.pallets;
    return button(action,
      '<strong><i class="dot cargo-'+(lane.cargo ?? 'idle')+'"></i>'+routeName(lane.id)+'</strong><span>'+ (lane.id==='idle'?'—':option.loaded+'/'+option.capacity)+'</span>'+
      '<b class="'+(delivered<0?'neg':delivered>0?'pos':'')+'">'+delta(delivered)+'</b><span class="'+(profit<0?'neg':profit>0?'pos':'')+'">'+money(profit)+'</span>'+
      (notes.length?'<small>'+notes.join(' ')+'</small>':''),lane.id,'move-row');
  });
  return '<p class="ranking-note">Two-day change · most delivered first, then most profit.</p>'+
    (loss ? '<p class="loss-note">Moving off '+routeName(truckLane(state,truck.id))+' loses '+loss+' pallets tomorrow</p>' : '')+
    '<div class="move-columns"><span>Route</span><span>Load</span><span>Deliv.</span><span>Profit</span></div>'+rows.join('');
}
function panelContent(kind, key) {
  if (kind === 'spend') {
    return ['Confirm spending','<p>'+escapeText(key.label)+'</p><dl>'+line('Cost',money(key.cost))+
      line('Cash after purchase',money(state.cash-key.cost))+'</dl><div class="spend-actions">'+
      button('cancel-spend','Cancel','','control')+button('confirm-spend','Confirm · '+money(key.cost),'','control solid')+'</div>'];
  }
  if (kind === 'board') {
    const memo=memos.find(([id,,,applies])=>!state.readMemos?.includes(id)&&applies(state,forecast));
    const stops = state.stopCard ? '<p>'+escapeText(state.stopCard)+'</p>'+button('clear-stop','Acknowledge','','control') : '';
    const note = memo ? '<details><summary>Office memo · '+memo[1]+'</summary><p>'+memo[2]+'</p>'+
      button('memo','File memo',memo[0],'quiet')+'</details>' : '';
    const section = (heading,content) => content ? '<section class="board-section"><h3>'+heading+'</h3>'+content+'</section>' : '';
    const notices = networkNotices(state).length;
    return ['Dispatch board',
      section('Needs attention',stops+(notices?pick('incidents','','Road notices',notices):''))+
      section('Commitments & openings',commitments(state)||pick('goals','','Expansion goals','View'))+
      section('From the office',note)];

  }
  if (kind === 'goals') return ['Expansion goals', goals(state)];
  if (kind === 'return') return ['Away dispatch', '<p>'+Math.floor((awayReport.duration??awayReport.blocks*300000)/60000)+' minutes away'+(awayReport.capped?' · eight-hour limit':'')+'</p>'+Object.entries(awayReport.moved).map(([c,q])=>line(c,q+' pallets to Crossroads')).join('')+'<p>'+Object.entries(awayReport.limits??{}).map(([l,v])=>l+' · '+v).join('<br>')+'</p><p>The operating day, accounts and deadlines held.</p>'+button('back-board','Back to the board','','control solid')];
  if (kind==='clock-settings') return ['Clock and board',[1,4,10].map(rate=>'<h3>'+rate+'×</h3>'+['stop','notice','note'].map(level=>pick('clock-setting',rate+'/'+level,'Pause for '+level+' events',pausesFor(state,level,rate)?'On':'Off')).join('')).join('')+pick('quiet-board','','Quiet board',state.quietBoard?'On':'Off')];
  if (kind === 'tray')
    return [
      'Correspondence tray',
      mail(state)
        .map((f) => {
          const unread = !state.readLetters?.includes(f.id) && (f.order ? f.order.status === 'open' : f.note !== 'Filed agreement');
          return button('read', `<i class="unread-dot${unread ? ' on' : ''}"></i><span><b>${f.title}</b><small>${f.note}</small></span>`, f.id, 'pick tray-row', unread ? 'aria-label="Unread: ' + f.title + ', ' + f.note + '"' : '');
        })
        .join('') || '<p>No current offers.</p>',
    ];
  if (kind === 'incidents')
    return [
      'Road notices',
      networkNotices(state)
        .map((notice) => {
          const info = DISRUPTIONS[notice.kind];
          return `<article class="log-entry notice-entry"><header><h3>${info.name}</h3><span class="date-pill">Day ${notice.start}–${notice.end}</span></header><p>${info.detail}</p></article>`;
        })
        .join('') || '<p>No active road notices.</p>',
    ];
  if (kind === 'dispatch-order') return ['Dispatch priority', '<b>Next two days</b>'+lensRow(decisionLens(state),decisionLens(setPriority(state,currentLane().id)))+priorityReport(state, currentLane(), forecast)];
  if (kind === 'lane-results') {
    const days = state.dispatchHistory ?? [];
    const headers = days.map(d => '<span>'+d.day+'</span>').join('');
    const rows = activeLanes(state).map(l => {
      const quantities = days.map(d => d.lanes[l.id]?.quantity);
      const maxQ = Math.max(0, ...quantities.filter(Number.isFinite));
      const cells = quantities.map((q,i) => {
        const cue = q === 0 ? 'zero' : q === maxQ ? 'peak' : '';
        return `<span class="${cue}" aria-label="Day ${days[i].day}: ${q ?? 'no record'}">${q ?? '—'}</span>`;
      });
      return `<div class="lr-row cargo-${l.cargo}"><div class="lr-name"><i class="dot"></i><b>${short[l.from]} → ${short[l.to]} · ${cargoName[l.cargo]}</b>${sparkline(quantities,'Daily loads')}</div><div class="lr-days">${cells.join('')}</div></div>`;
    });
    return ['Lane results', `<div class="lane-results" style="--days:${Math.max(1,days.length)}"><div class="lr-head" aria-hidden="true">${headers}</div>${rows.join('')}</div>`];
  }
  if (kind === 'history')
    return [
      'Dispatch history',
      [...state.history,...(state.awayEntry?[state.awayEntry]:[])].sort((a,b)=>b.day-a.day)
        .map(
          (e) =>
            `<article class="log-row history-row"><div><small>Day ${e.day}</small>${e.type ? `<i class="cat ${escapeText(e.type)}">${escapeText(e.type)}</i>` : ''}${state.lanes[e.laneId] ? button('route', 'Open route ›', e.laneId, 'row-link') : ''}</div><h3>${escapeText(displayNames(e.title))}</h3><p>${escapeText(displayNames(e.detail))}</p></article>`,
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
          policy === l.id ? '<i class="sel-pill">Selected</i>' : cargoName[l.cargo],
          policy === l.id,
          'policy-row',
        ),
      )
      .join('');
    const cedar = plan.nodes.fairhaven
      ? '<h3 class="kicker">First pickup at Cedar</h3>' +
        CEDAR_ORDER.map((id) =>
          pick(
            'cedar-first',
            id,
            short[laneById(id).to],
            firstCedarPickup(plan) === id ? '<i class="sel-pill">Selected</i>' : 'Set first ›',
            firstCedarPickup(plan) === id,
            'policy-row',
          ),
        ).join('')
      : '';
    const changed = base.serviceLane !== plan.serviceLane || base.cedarFirst !== plan.cedarFirst;
    const preview = changed ? weekSummary(forecastWeek(base), forecastWeek(plan), false) : '';
    const apply =
      key === 'letter'
        ? pick('comparison', '', 'Return to outlook', 'Review')
        : button('apply-policy', 'Apply policy', '', 'control solid apply-wide', changed ? '' : 'disabled');
    return [
      'Dispatch policy',
      '<h3 class="kicker">First lane to release a truck for service</h3>' + list + cedar + preview + apply,
    ];
  }
  if (kind === 'region')
    return [
      'Regional report',
      '<section class="report-sec"><h3 class="kicker">Season</h3><p>'+seasonDial(state.day)+'</p></section>'+
        '<section class="report-sec"><h3 class="kicker">Incidents</h3>'+(networkNotices(state)
        .map(
          (n) =>
            `<article class="log-entry notice-entry"><header><h3>${DISRUPTIONS[n.kind].name}</h3><span class="date-pill">Day ${n.start}–${n.end}</span></header><p>${DISRUPTIONS[n.kind].detail}</p></article>`,
        )
        .join('') || '<p class="empty">No active road notices.</p>') + '</section>' +
        '<section class="report-sec"><h3 class="kicker">Expansions</h3>' + Object.entries(SITES).filter(([, site]) => openRegions().some(r => r.id === site.region))
          .map(
            ([id, site]) =>
              `<div class="site-row"><b>${site.node?.name ?? site.name}</b><p>${siteOpen(state, id) ? '<i class="status-pill">Open for dispatch</i>' : growthProgress(state, id)}</p></div>${state.growth?.offers[id] && !siteOpen(state, id) ? pick('read', id, 'Review invitation', money(site.cost)) : ''}`,
          )
          .join('') + '</section>' +
        '<section class="report-sec"><h3 class="kicker">Construction orders</h3>' +
        Object.entries(forecast.beams)
          .map(([id, b]) =>
            pick('route', 'steelworks-' + id, names[id], b.delivered + ' / ' + b.ordered + ' beams'),
          )
          .join('') + '</section>' +
        rivalDispatch(forecast.rival),
    ];
  if (kind === 'route') {
    const lane = laneById(key), lanes = roadLanes(lane);
    const from = lane.from==='cedar'?'Cedar Farms':short[lane.from];
    const url = routeBanners[`../art/banners/routes/${lane.from}-${lane.to}.webp`];
    const banner = sheetBanner(url ? bannerImage(url, roadName(lane)) : routeBanner(lane, roadName(lane)));
    return [roadName(lane),`<div class="route-sheet">${banner}<div class="route-kicker"><span class="route-endpoints">${button('town',from,lane.from,'town-link')} <i aria-hidden="true">→</i> ${button('town',short[lane.to],lane.to,'town-link')}</span><span class="route-length">${lane.km>=LONG_HAUL_KM?longPill():''}<small>${lane.km} km</small></span></div>
      ${roadForecast(lanes)}${routeMoney(lanes)}</div>`];
  }
  if (kind === 'town') {
    const rep = state.nodes[key].reputation;
    // Each confidence threshold is a button; tapping it opens an anchored note on what it does.
    const milestone = (level,name,at,note) => `<button type="button" class="stock-peek ${rep>=at?'cleared':''}" data-note="${escapeText(note)}" aria-label="${escapeText(name+' at '+level+' confidence. '+note)}"><b>${rep>=at?'✓ ':''}${level}</b><small>${name}</small></button>`;
    const risk = (level,name,active,note) => `<button type="button" class="stock-peek${active?' active':''}" data-note="${escapeText(note)}" aria-label="${escapeText(name+', '+level+' confidence. '+note)}"><b>${active?'⚠ ':''}${level}</b><small>${name}</small></button>`;
    const pay = r => (0.85 + r / 400).toFixed(2);
    const fewer = r => -Math.floor((r - 60) / 16);
    const tideway = MAP.story ? ' Once Tideway is bidding, it takes this freight after 3 short days instead of 5.' : '';
    const risks = `<div class="thresholds risks" aria-label="Confidence risks">${
      risk('Below 60','Wary',rep<60,`Below 60 confidence this customer orders 1 pallet less of each cargo for every 16 points down, and pays less per pallet: ×1.00 at 60, ×${pay(40)} at 40${rep<60?`, ×${pay(rep)} now (${fewer(rep)} fewer pallets)`:''}.${tideway}`)}${
      risk('25','At risk',rep<=25,`At 25 or below the customer is at risk: it orders ${fewer(25)} fewer pallets of each cargo and pays ×${pay(25)} per pallet. A full day of deliveries earns back 3 confidence.`)}</div>`;
    const art = bannerImage(locationBanners[`../art/banners/locations/${key}.webp`], names[key]);
    const banner = sheetBanner(art, stationNow(state,forecast,key));
    const regionalConfidence = forecast.demand[key] && !regionOf(key).story;
    const confidence = regionalConfidence
      ? '<section class="conf-card"><div class="conf-head"><span class="kicker">Confidence</span><b>' + rep + ' / 100</b></div>' +
        (key === 'field-hospital' ? '<p>Missing the medical order costs three additional confidence points.</p>' : '') + '</section>'
      : forecast.demand[key]
      ? `<section class="conf-card" aria-label="Customer confidence and unlocks"><div class="conf-head"><span class="kicker">Confidence</span><span class="conf-score"><b>${rep}</b> / 100</span></div><div class="conf-bar" aria-hidden="true"><i style="width:${rep}%"></i></div><div class="thresholds" aria-label="Confidence unlocks">${
      milestone('40/70','Beams',70,'From day 15, at 40 confidence this market orders a steel beam after receiving 18 materials over three days. At 70 it orders two after 33 (27 in a strong materials season).')}${
      milestone(65,'Westbank',65,'Westbank’s route invitation needs Lakeside at 65 confidence and 620 materials delivered to Northmarket and Lakeside.')}${
      milestone(80,'Site orders',80,'At 80 confidence, with two or three optional sites open, this market adds 3 or 6 daily pallets of each cargo it orders, and new special bookings grow.')}${
      milestone(82,'Expansion',82,'At 82 confidence this market adds 4 daily food pallets (materials at Westbank) until its confidence falls below 70.')}</div>${risks}</section>`
      : '';
    const shortfalls=forecast.shortage.filter(g=>g.nodeId===key).map(g=>button('focus-gap','<span>'+icon('circle-alert')+cargoName[g.cargo]+' shortage</span><b>Inspect route ›</b>',gapKey(g),'alert-foot short')).join('');
    const notice=forecast.disruptions.map(d=>DISRUPTIONS[d.kind]).find(d=>d.supplier===key);
    const noticeFoot=notice?'<p class="alert-foot notice"><span>'+icon('circle-alert')+notice.name+'</span></p>':'';
    const depot = isDepot(key);
    const pills = townPills(key);
    const projection = pillRow(pills)+stationDetails(state,forecast,key)+shortfalls+(pills.length?'':noticeFoot);
    const direction = depot ? '' : forecast.demand[key] ? 'receiving' : 'dispatch';
    return [names[key],banner+confidence+forecastBox(forecast.day,projection,'',direction)+(depot?depotNextDay(state,forecast,key)+depotOps(key):'')];
  }
  if (kind === 'truck') {
    const truck = truckById(key),
      at = truckLane(state, truck.id);
    const km = wearKm(truck), risk = km >= 7000 ? 'wear-high' : km >= 5400 ? 'wear-risk' : 'wear-ok';
    return ['Dispatch No. '+no(truck.id),
      '<div class="truck-profile">'+truckArt(truck.type)+'<div><strong>'+TRUCK_TYPES[truck.type].label+'</strong><small>'+routeName(at)+'</small>'+
      '<small class="lifetime">'+number(truck.odometer ?? wearKm(truck))+' km lifetime</small></div></div>'+
      (state.nodes.summit ? pick('chains',truck.id,'Snow chains · restore 3 pallets in snow',truck.chains?'Fitted':money(CHAIN_COST),Boolean(truck.chains)||state.cash<CHAIN_COST) : '')+
      pick('repair',truck.id,'Overhaul · '+number(km)+' km wear',truck.shopDays?'<span class="status-pill">Booked</span>':money(OVERHAUL_COST),overhaulTruck(state,truck.id)===state).replace('class="pick"','class="pick overhaul '+risk+'"')+
      routeRows(truck,'move')+'<details><summary>Body specifications</summary>'+specSheet(truck.type)+'</details>'];
  }
  if (kind === 'donor')
    return [
      'Nominate vehicle',
      state.fleet
        .map((t) => {
          const at = laneById(truckLane(state, t.id));
          return pick('nominate', t.id, `No. ${no(t.id)} · ${TRUCK_TYPES[t.type].label}<small>${at ? short[at.from] + ' → ' + short[at.to] : 'Idle reserve'}</small>`, 'Select');
        })
        .join(''),
    ];
  if (kind === 'workshop') {
    const atRisk = [], booked = [], sound = [];
    for (const t of [...state.fleet].sort((a,b)=>wearKm(b)-wearKm(a))) {
      const risk = forecast.breakdownRisks[t.id] ?? 0;
      const group = t.shopDays ? booked : wearKm(t)>=5400 || risk>=.15 ? atRisk : sound;
      group.push(t);
    }
    const rows = trucks => trucks.map(t => {
      const planned = overhaulTruck(state, t.id);
      const risk = Math.round(100 * (forecast.breakdownRisks[t.id] ?? 0));
      const km = wearKm(t);
      const accent = t.shopDays ? 'booked' : km >= 7000 ? 'wear-high' : km >= 5400 || risk >= 15 ? 'wear-risk' : '';
      const coverage =
        planned === state
          ? ''
          : `<small class="shop-line"><em>${risk}% breakdown risk</em>${lensRow(decisionLens(state),decisionLens(planned))}</small>`;
      return pick(
        'repair',
        t.id,
        `<strong>No. ${no(t.id)} · ${number(km)} km wear</strong>${coverage}`,
        t.shopDays ? '<i class="status-pill">Booked</i>' : money(OVERHAUL_COST),
        planned === state,
        'shop-row ' + accent,
      );
    }).join('');
    return ['Workshop','<p class="shop-note">Overhaul · one operating day in shop.</p>'+
      (atRisk.length ? '<h3 class="group-head group-attention">At risk</h3>'+rows(atRisk) : '')+
      (booked.length ? '<h3 class="group-head">Booked</h3>'+rows(booked) : '')+
      (sound.length ? `<details class="shop-sound"${atRisk.length?'':' open'}><summary>Sound trucks (${sound.length})</summary>${rows(sound)}</details>` : '')];
  }
  if (kind === 'buy') {
    const dock = buyLoadingDock(state);
    const baseline=decisionLens(state);
    const currentWeek=forecastWeek(state);
    const investment=(proposed)=>{
      const week=forecastWeek(proposed);
      return '<small>Seven days · '+delta(Math.round(week.reduce((n,d,i)=>n+d.delivered-currentWeek[i].delivered,0)))+' pallets · '+money(Math.round(week.reduce((n,d,i)=>n+d.operatingProfit-currentWeek[i].operatingProfit,0)))+' profit</small>';
    };
    const catalogue=Object.entries(TRUCK_TYPES).filter(([type]) => type !== 'tanker' || state.nodes.oilworks).map(([type,body])=>{
      const bought=buyTruck(state,type);
      let outlook='';
      if(bought!==state){
        const id=bought.fleet.at(-1).id;
        const options=activeLanes(bought).filter(l=>truckPayload(type,l,weatherOf(forecast, l.from),bought.loadingDock)).map(l=>{
          const proposed=moveTruck(bought,id,l.id);
          return {l,proposed,lens:decisionLens(proposed)};
        }).sort((a,b)=>b.lens.pallets-a.lens.pallets||b.lens.profit-a.lens.profit);
        const best=options[0];
        outlook='<small>Best lane · '+short[best.l.from]+' → '+short[best.l.to]+' · '+best.l.cargo+'</small>'+lensRow(baseline,best.lens)+investment(best.proposed);
      }
      return `<article class="buy-card"><header>${mark(type)}<h3>${body.label}</h3>${button('order', money(truckPrice(state,type)) + ' ›', type, 'price-pill', bought===state ? 'disabled' : '')}</header>${specSheet(type)}${outlook ? '<footer>' + outlook + '</footer>' : ''}</article>`;
    });
    const dockCard = `<article class="buy-card dock-card"><header>${icon('warehouse')}<h3>Loading dock</h3>${button('dock', state.loadingDock ? 'Built' : money(LOADING_DOCK_COST) + ' ›', '', 'price-pill', dock===state ? 'disabled' : '')}</header>${dock===state ? '' : '<footer>' + lensRow(baseline,decisionLens(dock)) + investment(dock) + '</footer>'}</article>`;
    return ['Purchases',catalogue.join('')+dockCard];
  }
  if (kind === 'debug')
    return ['Debug', `<section class="depot-ops debug-panel"><p class="debug-note">Playtest shortcuts. Jumping runs every day in between with the fleet as it stands.</p>
      <label class="pick fact debug-day"><span>Jump to day</span><input id="debug-day" type="number" min="${state.day + 1}" value="${Math.max(112, state.day + 1)}" inputmode="numeric"></label>`+
      pick('debug-jump','','Unlock everything and jump','Go')+
      pick('debug-week','','Jump ahead 7 days','Go')+
      pick('debug-unlock','','Unlock every region and site','Go')+
      pick('debug-cash','','Add $10,000',money(state.cash))+'</section>'];
  if (kind === 'rules')
    return [
      'Dispatch rules',
      (session.restart ? ctl('new-game', 'Start a new game', 'plus', '', 'danger-outline') : '') + Object.entries(rules)
        .map(
          ([id,rule]) =>
            `<details class="rule-chapter"><summary>${rule.title}</summary>${rule.paragraphs.map((p) => '<p>' + p + '</p>').join('')}${id==='sites'?pick('goals','','Expansion goals','Open ›',false,'jump'):id==='workshop'?pick('workshop','','Workshop','Open ›',false,'jump'):pick('town',id==='confidence'||id==='tideway'?'northmarket':DEPOT_IDS[0],'View on board','Open ›',false,'jump')}</details>`,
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
  return ['', ''];
}
// The route screen, over the atlas with its road picked out. A shortage key, when given,
// writes the shortage's cause at the top.
function showRoute(id, shortage = null) {
  alertKey = shortage;
  laneId = id;
  routeView = true;
  render();
  openPanel('route', id);
}
// A shortage opens on the route that causes it.
function openShortage(key) {
  const gap = forecast.shortage.find(g => gapKey(g) === key);
  const cause = gap && shortageCause(state, forecast, gap);
  if (!cause) { announce('This shortage has cleared.'); return; }
  showRoute(cause.lane.id, key);
}
function syncDialogBounds() {
  const stage = (root.querySelector('.survey') ?? root.querySelector('main'))?.getBoundingClientRect();
  if (!stage) return;
  dialog.style.setProperty('--map-top', stage.top + 'px');
  dialog.style.setProperty('--map-bottom', (innerHeight - stage.bottom) + 'px');
  dialog.style.setProperty('--map-left', stage.left + 'px');
  dialog.style.setProperty('--map-right', (innerWidth - stage.right) + 'px');
  // On the atlas, popups start just below the floating forecast bar; elsewhere at the top of the page.
  const bar = root.querySelector('.map-page .atlas-title')?.getBoundingClientRect();
  dialog.style.setProperty('--sheet-top', (bar ? bar.bottom : stage.top) + 'px');
  for (const v of ['--map-top', '--map-bottom', '--map-left', '--map-right', '--sheet-top']) assignDialog?.style.setProperty(v, dialog.style.getPropertyValue(v));
}
function openAssign(id) {
  assignLane = laneId = id;
  if (details) details.key = details.lane = id;
  syncDialogBounds();
  refreshAssign(true);
  if (!assignDialog.open) assignDialog.showModal();
}
function refreshAssign(reset = false) {
  if (!assignLane) return;
  const lane = laneById(assignLane);
  if (!lane || !state.lanes[lane.id]) { closeAssign(); return; }
  const scroll = reset ? 0 : (assignDialog.querySelector('.panel-body')?.scrollTop ?? 0);
  assignDialog.innerHTML = `<div class="modal-head"><h2 id="assign-title">${roadName(lane)} · ${cargoName[lane.cargo]}</h2>${closeButton('close-assign')}</div>
    <div class="panel-status" role="status" aria-live="polite"></div>
    <div class="assign-pinned"><div class="station-detail">${routeLoadCargo(lane, forecast, { focused: true, sheet: false })}</div></div>
    <div class="panel-body">${truckChips(lane)}</div>`;
  assignDialog.querySelector('.panel-body').scrollTop = scroll;
}
function closeAssign(refresh = true) {
  if (!assignLane) return;
  assignLane = null;
  if (assignDialog.open) assignDialog.close();
  if (refresh && details && dialog.open) refreshPanel();
}
window.addEventListener('resize', syncDialogBounds);
function openPanel(kind, key) {
  closeAssign(false);
  syncDialogBounds();
  details = { kind, key, lane:laneId, day:state.day };
  refreshPanel(true);
  if (!dialog.open) dialog.showModal();
}
function refreshPanel(reset = false) {
  const { kind, key } = details;
  const scroll = reset ? 0 : (dialog.querySelector('.panel-body')?.scrollTop ?? 0);
  const opened = reset ? [] : [...dialog.querySelectorAll('details[open] summary')].map((el) => el.textContent);
  const focused = document.activeElement?.closest('[data-act]');
  let [heading, body] = panelContent(kind, key);
  if(kind==='rules') body=pick('clock-settings','','Clock and board','Settings')+'<details><summary>Office memos</summary>'+memos.filter(([id])=>state.readMemos?.includes(id)).map(([,name,copy])=>'<h3>'+name+'</h3><p>'+copy+'</p>').join('')+'</details>'+body;
  dialog.innerHTML = `<div class="modal-head"><h2 id="panel-title">${heading}</h2>${closeButton()}</div><div class="panel-status" role="status" aria-live="polite"></div><div class="panel-body">${body}</div>`;
  for (const el of dialog.querySelectorAll('details'))
    if (opened.includes(el.querySelector('summary').textContent)) el.open = true;
  if (focused)
    [...dialog.querySelectorAll('button')]
      .find((el) => el.dataset.act === focused.dataset.act && el.dataset.key === focused.dataset.key)
      ?.focus({ preventScroll: true });
  dialog.querySelector('.panel-body').scrollTop = scroll;
  refreshAssign();
}
function close() {
  closeAssign(false);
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
  } else if (action === 'move') {
    announce(message,2400,.16);
  } else if (cost) announce(message,750,.25);
  else announce(message);
}
function take(a, k) {
  if (['focus-cargo','dispatch-order'].includes(a) && details?.kind==='route') {
    laneId = details.key = details.lane = k;
    if (a==='focus-cargo') { refreshPanel(); return; }
  }
  if (a === 'assign' && details?.kind === 'route') { openAssign(k); return; }
  // From a town's route list: the route screen, with truck assignment open over it.
  if (a === 'assign-lane') { showRoute(k); openAssign(k); return; }
  if (a === 'close-assign') { closeAssign(); return; }
  if (a === 'fleet-truck') { showInFleet(k); return; }
  const pending = details;
  if (a === 'unassign-truck' && pending?.kind === 'route') {
    const id = Number(k);
    const lane = laneById(truckLane(state, id));
    if (!lane || !roadLanes(laneById(pending.key)).some(l => l.id === lane.id)) return;
    update(moveTruck(state, id, 'idle'));
    refreshPanel();
    dialog.querySelector(`[data-act="focus-cargo"][data-key="${lane.id}"]`)?.focus({ preventScroll: true });
    announce('No. ' + no(id) + ' → Reserve', 2400, .16);
    return;
  }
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
    if (quote.action === 'open-region') {
      regionIndex = openRegions().findIndex(r => r.id === quote.actionKey);
      Object.assign(mapView, { s: 1, x: 0, y: 0 });
      close();
      visit('map');
    } else if (quote.action === 'open-site') {
      visit('map');
      showRoute(SITES[quote.actionKey].lane.id);
    } else if (quote.action === 'order') {
      openPanel('truck', next.fleet.at(-1).id);
    } else restoreSpendingOrigin(quote);
    directFeedback(quote.action,quote.label,quote.cost);
    return;
  }
  if (a === 'debug') { openPanel('debug'); return; }
  if (a.startsWith('debug-')) {
    const target = Math.max(state.day + 1, Number(document.getElementById('debug-day')?.value) || 112);
    const next = a === 'debug-jump' ? jumpTo(unlockEverything(state), target) : a === 'debug-week' ? jumpTo(state, state.day + 7)
      : a === 'debug-unlock' ? unlockEverything(state) : addCash(state, 10000);
    update(next);
    refreshPanel();
    announce(a === 'debug-cash' ? 'Added $10,000' : a === 'debug-unlock' ? 'Every region and site is open' : 'Now on day ' + state.day);
    return;
  }
  if (a === 'flip-region') { regionIndex = Number(k); Object.assign(mapView, { s: 1, x: 0, y: 0 }); close(); render(); return; }
  if (a === 'board') { openPanel(a); return; }
  const stale = pending && pending.day < state.day;
  if (stale && a === 'move') {
    const id = pending.key;
    if (truckById(id)?.shopDays) {
      announce('No. '+no(id)+' is in the workshop on day '+state.day+'.');
      return;
    }
  }
  if (a === 'focus-gap') { openShortage(k); return; }
  // A trial bid is made in the market's own screen, which stays open.
  if (a === 'trial') {
    const [market, cargo] = k.split('/');
    const bid = !state.nodes[market]?.tideway?.[cargo]?.bid;
    update(toggleTrial(state, market, cargo));
    if (details) refreshPanel();
    announce((bid ? 'Trial bid for ' : 'Trial withdrawn at ') + short[market] + ' · ' + cargo);
    return;
  }
  if (a === 'refresh' && pending) {
    if (pending.kind==='spend') restoreSpendingOrigin(pending.key);
    else openPanel(pending.kind,pending.key);
    return;
  }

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
  if(a==='receipt') {openPanel(a,k);return;}
  if (a==='goals') {openPanel('goals');return;}
  const donor=donorId, first=firstDispatch;
  const policy={...policyDraft}, agreement={...letterPolicy};
  const priority=state.priority===k?null:k;
  const actions = {
    'apply-policy': [s=>({...s,...policy}),'Update pickup and shop cover policy'],
    move: [s=>moveTruck(s,Number(pending?.key),k),'No. '+no(pending?.key)+' → '+routeName(k)],
    priority: [s=>s.priority===priority?s:setPriority(s,priority),priority?'First dispatch · '+routeName(priority):'Clear first dispatch'],
    chains: [s=>fitChains(s, Number(k)), 'Fit snow chains'],
    repair: [s=>overhaulTruck(s,Number(k)),'Overhaul No. '+no(k)],
    order: [s=>buyTruck(s,k),'Purchase '+k+' truck'],
    dock: [buyLoadingDock,'Build loading dock'],
    relief: [buyReliefFood,'Purchase wholesale food'],
    'open-region': [s => buyRegion(s,k), 'Open ' + REGIONS.find(r => r.id === k)?.name],
    'open-site': [s=>openSite(s,k,donor,first),'Open '+(SITES[k]?.node ? short[SITES[k].node.id] : SITES[k]?.name)],
    sign: [s=>{
      const next=signFairhaven(s,truckLane(s,donor),donor);
      return next===s?s:{...next,...agreement,fairhavenAgreement:{day:s.day,truck:donor}};
    },'Sign Fairhaven agreement'],
  };
  if(actions[a]) {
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
  if (a === 'close') {
    close();
    return;
  }
  if (
    [
      'incidents',
      'dispatch-order',
      'tray',
      'history',
      'lane-results',
      'market-history',
      'week',
      'comparison',
      'region',
      'policy',
      'town',
      'truck',
      'workshop',
      'buy',
      'rules',
      'short-note',
      'donor',
      'route',
    ].includes(a)
  ) {
    if (a === 'route') showRoute(k);
    else openPanel(a, k);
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
    case 'tab':
      visit(k);
      break;
    case 'cash':
      visit('ledger');
      break;
    case 'alerts':
      openShortage(gapKey(nextGap(forecast, alertKey)));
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

// Pinch to zoom the atlas (two fingers, or a trackpad pinch), drag to pan once zoomed in.
// The view survives re-renders: it lives here and is written back after each render.
const mapView = { s: 1, x: 0, y: 0 };
const MAP_MAX_ZOOM = 2.5;
const mapPointers = new Map();
let mapGesture = null, mapPanned = false;
function clampMapView() {
  const survey = root.querySelector('.survey'), surface = survey?.querySelector('.map-surface');
  if (!surface) return;
  mapView.s = Math.min(MAP_MAX_ZOOM, Math.max(1, mapView.s));
  const mx = Math.max(0, (surface.offsetWidth * mapView.s - survey.clientWidth) / 2);
  const my = Math.max(0, (surface.offsetHeight * mapView.s - survey.clientHeight) / 2);
  mapView.x = Math.min(mx, Math.max(-mx, mapView.x));
  mapView.y = Math.min(my, Math.max(-my, mapView.y));
}
function applyMapView() {
  const survey = root.querySelector('.survey');
  if (!survey) return;
  clampMapView();
  survey.style.setProperty('--zs', mapView.s);
  survey.style.setProperty('--zx', mapView.x + 'px');
  survey.style.setProperty('--zy', mapView.y + 'px');
  survey.classList.toggle('zoomed', mapView.s > 1.01);
  const surface = survey.querySelector('.map-surface');
  if (surface?.offsetWidth) survey.style.setProperty('--lorry-unit', 900 / surface.offsetWidth);
}
// Scale by factor f about a screen point, keeping that point of the map under it.
function zoomMapAt(f, cx, cy) {
  const box = root.querySelector('.survey').getBoundingClientRect();
  const px = cx - box.left - box.width / 2, py = cy - box.top - box.height / 2;
  const s = Math.min(MAP_MAX_ZOOM, Math.max(1, mapView.s * f)), k = s / mapView.s;
  mapView.x = px - k * (px - mapView.x);
  mapView.y = py - k * (py - mapView.y);
  mapView.s = s;
}
const mapMid = () => {
  const [a, b] = [...mapPointers.values()];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
};
document.addEventListener('pointerdown', e => {
  if (!e.target.closest?.('.survey') || e.target.closest('.truck-chip')) return;
  mapPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (mapPointers.size === 1) { mapPanned = false; mapGesture = { x: e.clientX, y: e.clientY, vx: mapView.x, vy: mapView.y }; }
  if (mapPointers.size === 2) { mapGesture = { pinch: true, ...mapMid() }; mapPanned = true; }
});
document.addEventListener('pointermove', e => {
  const p = mapPointers.get(e.pointerId);
  if (!p || !mapGesture) return;
  p.x = e.clientX; p.y = e.clientY;
  if (mapGesture.pinch && mapPointers.size >= 2) {
    const m = mapMid();
    mapView.x += m.x - mapGesture.x;
    mapView.y += m.y - mapGesture.y;
    if (mapGesture.d > 0) zoomMapAt(m.d / mapGesture.d, m.x, m.y);
    mapGesture = { pinch: true, ...m };
  } else if (!mapGesture.pinch) {
    const dx = e.clientX - mapGesture.x, dy = e.clientY - mapGesture.y;
    if (!mapPanned && Math.hypot(dx, dy) < 8) return;
    mapPanned = true;
    mapView.x = mapGesture.vx + dx;
    mapView.y = mapGesture.vy + dy;
  }
  applyMapView();
});
const endMapPointer = e => {
  if (!mapPointers.delete(e.pointerId)) return;
  // One finger left after a pinch: carry on as a pan from where it is.
  const [rest] = mapPointers.values();
  mapGesture = rest ? { x: rest.x, y: rest.y, vx: mapView.x, vy: mapView.y } : null;
};
document.addEventListener('pointerup', endMapPointer);
document.addEventListener('pointercancel', endMapPointer);
// A drag or pinch is not a tap on whatever was under the finger.
document.addEventListener('click', e => {
  if (mapPanned && e.target.closest?.('.survey')) { e.preventDefault(); e.stopImmediatePropagation(); mapPanned = false; }
}, true);
// Trackpad pinch (ctrl + wheel) on desktop.
document.addEventListener('wheel', e => {
  if (!e.ctrlKey || !e.target.closest?.('.survey')) return;
  e.preventDefault();
  zoomMapAt(Math.exp(-e.deltaY / 100), e.clientX, e.clientY);
  applyMapView();
}, { passive: false });
// iOS Safari's own page pinch, kept off the map.
document.addEventListener('gesturestart', e => { if (e.target.closest?.('.survey')) e.preventDefault(); });
window.addEventListener('resize', applyMapView);

// Truck chips in the route popup: tap one, or drag it onto the route forecast, to assign it.
let chipDrag;
document.addEventListener('pointerdown', e => {
  const chip = e.target.closest('.truck-chip');
  if (!chip || !e.isPrimary || e.button !== 0 || chip.getAttribute('aria-disabled') === 'true') return;
  chipDrag = { chip, id: Number(chip.dataset.truck), pointer: e.pointerId, x: e.clientX, y: e.clientY };
  chip.setPointerCapture(e.pointerId);
});
const chipTarget = e => document.elementFromPoint(e.clientX, e.clientY)?.closest('.route-drop[data-lane]');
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
  if (e.type !== 'pointerup') return;
  if (!drag.badge) tapAssign(drag.id);
  else {
    const target = chipTarget(e);
    if (target) assignToRoute(drag.id,target.dataset.lane);
  }
}
function tapAssign(id) {
  const lane = currentLane();
  if (assignLane && truckLane(state, id) === assignLane) { take('unassign-truck', String(id)); return; }
  const target = tapDestination(truckById(id),lane,roadLanes(lane));
  assignToRoute(id,target.id);
}
document.addEventListener('pointerup', endChipDrag);
document.addEventListener('pointercancel', endChipDrag);
// A cargo label in the truck chips opens a small note anchored to it: the room that
// route's trucks have over its order (or what is on hand, if less).
function closeCargoPeek() { document.querySelector('.cargo-pop')?.remove(); }
document.addEventListener('click', e => {
  const label = e.target.closest?.('.cargo-peek, .stock-peek');
  const open = document.querySelector('.cargo-pop');
  const peekKey = el => el.dataset.lane ?? el.dataset.note;
  if (open && (!label || open.dataset.lane === peekKey(label))) { closeCargoPeek(); if (label) return; }
  if (!label) return;
  closeCargoPeek();
  if (label.matches('.stock-peek')) {
    const pop = document.createElement('div');
    pop.className = 'cargo-pop stock-note ' + ([...label.classList].find(c => c.startsWith('cargo-')) ?? 'plain-note');
    pop.dataset.lane = label.dataset.note;
    pop.setAttribute('role', 'status');
    pop.textContent = label.dataset.note;
    anchorPeek(pop, label);
    return;
  }
  const l = laneById(label.dataset.lane), run = forecast.lanes[l.id];
  const [word, n] = ['Ordered & On-hand', Math.min(run.stock, run.remaining)];
  const pop = document.createElement('div');
  pop.className = 'cargo-pop cargo-' + l.cargo;
  pop.dataset.lane = l.id;
  pop.setAttribute('role', 'status');
  pop.setAttribute('aria-label', `Truck capacity ${run.truckCapacity}, ${word.toLowerCase()} ${n}`);
  pop.textContent = `${run.truckCapacity}/${n}`;
  anchorPeek(pop, label);
});
function anchorPeek(pop, label) {
  (label.closest('dialog') ?? document.body).append(pop);
  const box = label.getBoundingClientRect(), w = pop.offsetWidth;
  const frame = label.closest('dialog')?.getBoundingClientRect() ?? { left: 0, right: innerWidth };
  const left = Math.max(frame.left + 8, Math.min(frame.right - w - 8, box.left + box.width / 2 - w / 2));
  pop.style.left = left + 'px';
  pop.style.setProperty('--arrow', box.left + box.width / 2 - left - 5 + 'px');
  pop.style.top = box.bottom + 6 + 'px';
}
document.addEventListener('scroll', closeCargoPeek, true);
dialog.addEventListener('close', closeCargoPeek);
// Without a pointer, Enter or Space on a chip assigns it.
document.addEventListener('keydown', e => {
  const chip = e.target.closest?.('.truck-chip');
  if (!chip || !['Enter', ' '].includes(e.key)) return;
  e.preventDefault();
  if (chip.getAttribute('aria-disabled') !== 'true') tapAssign(Number(chip.dataset.truck));
});

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled || false) return;
  if (!suspended) tick(Date.now());
  const key =
    el.matches('.road-hit') && e.detail
      ? nearestRoad(el, e.clientX, e.clientY).dataset.key
      : el.dataset.key;
  take(el.dataset.act, key);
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
  if(e.target.id==='notice' && ['Enter',' '].includes(e.key)){e.preventDefault();take('receipt');return;}
  if (e.target.matches('.road-hit, .load-open') && ['Enter', ' '].includes(e.key)) {
    e.preventDefault();
    take(e.target.dataset.act, e.target.dataset.key);
  }
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) take('close');
});
assignDialog.addEventListener('click', e => { if (e.target === assignDialog) closeAssign(); });
assignDialog.addEventListener('cancel', e => { e.preventDefault(); closeAssign(); });
assignDialog.addEventListener('close', closeCargoPeek);
dialog.addEventListener('cancel', e => {
  // All dismissals go through take(). Changing the presentation can safely
  // close and reopen the native dialog safely.
  e.preventDefault();
  take('close');
});
window.addEventListener('hashchange', () => {
  const to = location.hash.slice(1);
  if (allowedView(to) && to !== current) {
    if (to !== 'fleet') fleetFocus = null;
    close();
    current = to;
    render();
  }
});
function save(now = Date.now()) {
  state.savedAt = lastSave = now;
  if (!session.save) return;
  try {
    session.save(state);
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
    if (dialog.open && details) {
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
    if (state.speed && !reduced.matches) for (const svg of root.querySelectorAll('.roads')) svg.setCurrentTime(2 + state.elapsed / 1000);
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
    const caught = catchUp(state, last);
    state=caught.state;
    if (caught.away.blocks) { awayReport = caught.away; caughtReturn=true; state.speed=0; }
  }
  suspended = false;
  update(state);
  if (awayReport?.blocks && caughtReturn) openPanel('return');
  else if (dialog.open && details) refreshPanel();
}
// The stylesheets colour food, materials and beams by hand. Any cargo a region adds gets the same
// set of colour variables from its CARGOS colour, so its bands, silos and dots read correctly.
const STYLED_CARGOS = ['food', 'materials', 'beams'];
function cargoStyles() {
  const rules = Object.entries(CARGOS).filter(([id]) => !STYLED_CARGOS.includes(id)).map(([id, c]) =>
    `.cargo-${id}{--cargo-edge:${c.color};--cargo-fill:${c.color};--cargo-fill-alt:color-mix(in srgb,${c.color} 75%,white);` +
    `--cargo-tint:color-mix(in srgb,${c.color} 22%,white);--cargo-head:color-mix(in srgb,${c.color} 35%,white);--cargo-ink:color-mix(in srgb,${c.color} 80%,black)}` +
    `.lr-row.cargo-${id} .dot{background:${c.color}}`).join('');
  if (!rules) return;
  const style = document.createElement('style');
  style.dataset.cargos = '';
  style.textContent = rules;
  document.head.append(style);
}
export function startDispatch(initial, options = {}) {
  session = options;
  const atlasUrl = atlasArt[`../art/print/${MAP.atlas.image}`];
  if (atlasUrl) document.documentElement.style.setProperty('--atlas-art', `url("${atlasUrl}")`);
  cargoStyles();
  state = { ...initial, speed: initial.dispatchEdition === 3 && !options.away?.blocks ? initial.speed : 0, dispatchEdition: 3 };
  // Preview: ?regions=all opens every region in this game (normal play opens them later).
  if (new URLSearchParams(location.search).get('regions') === 'all') for (const r of REGIONS) state = openRegion(state, r.id);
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
