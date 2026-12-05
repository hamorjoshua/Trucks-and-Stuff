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
} from '../sim.js';
import { overhaulTruck, wearKm, OVERHAUL_COST } from '../upkeep.js';
import { icon } from '../icons.js';
import { alertChain, depotSupply, gapKey, nextGap, shortageCause } from './alerts.js';
import { laneChoices, bodyCapacities, transferText, moveOutlook } from './choices.js';
import { docketLimit, bottleneckText, conditionsNote, loadNote, laneTarget } from './docket.js';
import { loadBar } from './load-bar.js';
import { mark } from './marks.js';
import { toggleTrial } from '../rival.js';
import { SITES, growthProgress } from '../growth.js';
import {
  rules,
  dailyForecast,
  marketHistory,
  weekSummary,
  priorityReport,
  rivalDispatch,
  laneResult,
} from './reports.js';
import fleetPoster from '../art/print/fleet-poster.webp';
import { atlas, marker, shortageAlert } from './map.js';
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
} from './paper.js';

let state, forecast, current, laneId, donorId, session;
let alertKey;
let activeLetter, awayReport, details;
let firstDispatch = false;
let letterPolicy = {};
let policyDraft = {};
const totalPallets = (report) => report.delivered.food + report.delivered.materials;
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
function addedLoad(lane, gain) {
  return '+' + gain + ' ' + (lane.cargo === 'beams' ? 'beam' : 'pallet') + (gain === 1 ? '' : 's');
}
function allocation(lane, run) {
  const { options } = laneChoices(state, forecast, lane);
  const limit = docketLimit(lane, run);
  const idle = options.find(option => option.from === 'idle');
  if (idle) {
    const { truck, gain } = idle;
    return `<div><b>No. ${no(truck.id)} · ${TRUCK_TYPES[truck.type].label}</b><small>Idle · ${addedLoad(lane, gain)}</small></div>${ctl('choices', 'Options', 'clipboard-list', lane.id)}${ctl('allocate', 'Assign', 'plus', truck.id, 'solid')}`;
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
  return `<div><b>No idle trucks can help</b><small>${reason}</small></div>${ctl('choices', 'Options', 'clipboard-list', lane.id)}`;
}
function laneSheet(l, gap = null) {
  const run = forecast.lanes[l.id];
  const chain = gap ? `<p class="alert-chain">${icon('circle-alert')}<span>${alertChain(gap, l)}</span></p>` : '';
  return `<article class="lane-paper paper">
    <div class="docket-top"><span>${icon('route')} Lane docket</span>${button('dispatch-order', state.priority === l.id ? 'First dispatch' : 'Priority', l.id, 'priority-link')}${closeButton('fold')}</div>
    <h2 tabindex="-1">${short[l.from] === 'Cedar' ? 'Cedar Farms' : short[l.from]} <i>→</i> ${short[l.to]}</h2>
    <div class="lane-kind">${icon(cargoIcon[l.cargo])} ${cargoName[l.cargo]}<span>•</span>${l.km} km</div>
    ${chain}
    ${loadBar(l, run, short[l.from] === 'Cedar' ? 'Cedar Farms' : short[l.from])}
    <div class="allocation">${allocation(l, run)}</div>
    ${loadingForecast(l, run)}
  </article>`;
}
function mapScreen() {
  const gap = forecast.shortage.find(g => gapKey(g) === alertKey);
  const cause = gap && shortageCause(state, forecast, gap);
  if (cause) laneId = cause.lane.id;
  else alertKey = null;
  const notices = networkNotices(state);
  const noticeLink = notices.length
    ? button(
        'incidents',
        'Notices · ' + notices.length,
        '',
        'frame-button',
        `aria-label="Road notices, ${notices.length}"`,
      )
    : '';
  return `<main class="map-page ${laneId ? 'withdrawn' : ''}"><div class="atlas-title"><h1>Freight atlas</h1><div class="atlas-tools">${noticeLink}${button('routes', 'Routes ' + icon('clipboard-list'), '', 'frame-button')}</div></div>${atlas(state, forecast, laneId, nextGap(forecast, alertKey), Boolean(cause))}${laneId ? laneSheet(currentLane(), cause && cause.lane.id === laneId ? gap : null) : ''}</main>`;
}
function fleetScreen() {
  const idle = roster(state, 'idle').length;
  return `<main class="fleet-page"><header class="fleet-mast"><div class="paper-title"><h1>Fleet roster</h1></div><div class="fleet-totals">${state.trucks} units <i>/</i> ${idle} idle</div><div class="fleet-plate"><img src="${fleetPoster}" width="1280" height="264" alt="A freight poster showing a mustard box truck, red flatbed and cream refrigerated truck"></div></header>
  <div class="tools">${button('workshop', icon('wrench') + 'Workshop', '', 'control')}${button('buy', icon('plus') + 'Purchases', '', 'control')}${ctl('policy', 'Policy', 'route', '')}</div>
  <div class="roster-labels"><span>Unit</span><span>Lane / body</span><span>Odometer · km</span></div>
  <div class="roster">${state.fleet.map((t) => row(t, state)).join('')}</div></main>`;
}
function ledger() {
  const report = state.report;
  const entry = state.history[0];
  return `<main class="ledger-page"><div class="paper-title"><h1>Day ledger</h1></div>
    <div class="ledger-content"><article class="tape paper"><header><h2>Operating account</h2><b>Day ${state.day}</b></header>
    <dl>${line('Freight revenue', money(report.revenue))}${line('Fuel', money(-report.fuel))}${line('Depot & service', money(-report.service))}${line('Contract balance', money(report.contracts))}${line('Operating profit', money(report.profit))}${line('Cash on hand', money(state.cash))}</dl></article>
    <div class="ledger-records"><div class="ledger-links">${[
      ['history', 'Dispatch history', 'ledger'],
      ['week', '7-day forecast', 'calendar'],
      ['market-history', 'Market service', 'northmarket'],
      ['region', 'Regional report', 'route'],
    ]
      .map(([k, n, i]) => button(k, mark(i) + n, '', 'control report-link'))
      .join('')}</div>
    ${entry ? `<div class="log-summary"><small>Latest entry · Day ${entry.day}</small><p>${escapeText(entry.title)}</p></div>` : ''}
    ${awayReport?.blocks ? `<p class="away-report">Away work · ${awayReport.blocks} ${awayReport.blocks === 1 ? 'batch' : 'batches'} · ${Object.values(awayReport.moved).reduce((a, b) => a + b, 0)} pallets consolidated${awayReport.capped ? ' · 8-hour limit' : ''}</p>` : ''}
    ${button('away', icon('warehouse') + ' Away work · ' + (state.awayEnabled ? 'On' : 'Off'), '', 'quiet', `aria-pressed="${state.awayEnabled}"`)}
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
  root.innerHTML = `<div class="machine">${header(state, sound)}${{ map: mapScreen, contract: () => correspondence(state, currentFile(), donorId, firstDispatch), fleet: fleetScreen, ledger, controls: samples }[current]()}${nav(current)}</div>`;
  for (const [sel, old] of [
    ['.cash b', oldCash],
    ['.day b', oldDay],
  ]) {
    const el = root.querySelector(sel);
    if (old && el.textContent !== old) el.classList.add('rolled');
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
  const roads = root.querySelector('.roads');
  if (roads) {
    roads.setCurrentTime(2 + state.elapsed / 1000);
    roads.pauseAnimations();
  }
}
function announce(message) {
  document.querySelector('#notice').textContent = message;
}
function update(next) {
  state = next;
  save();
  forecast = forecastDay(state);
  render();
}
function visit(to) {
  if (to === current) return;
  current = to;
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
function nearestRoad(svg, x, y) {
  let best,
    min = Infinity;
  for (const road of svg.querySelectorAll('.road-hit')) {
    const length = road.getTotalLength(),
      matrix = road.getScreenCTM();
    for (let i = 0; i <= 60; i++) {
      const p = road.getPointAtLength((i * length) / 60).matrixTransform(matrix);
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < min) {
        best = road.dataset.key;
        min = d;
      }
    }
  }
  return best;
}
function panelContent(kind, key) {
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
  if (kind === 'dispatch-order') return ['Dispatch priority', priorityReport(state, currentLane(), forecast)];
  if (kind === 'history')
    return [
      'Dispatch history',
      state.history
        .map(
          (e) =>
            `<article class="log-entry"><small>Day ${e.day}</small><h3>${escapeText(e.title)}</h3><p>${escapeText(e.detail)}</p>${state.lanes[e.laneId] ? button('lane', 'Open lane', e.laneId, 'quiet') : ''}</article>`,
        )
        .join('') || '<p>No dispatches recorded.</p>',
    ];
  if (kind === 'market-history')
    return ['Market service', marketHistory(state) || '<p>Service history begins after delivery.</p>'];
  if (kind === 'week')
    return [
      'Seven-day forecast',
      dailyForecast(forecastWeek(state), 'Daily estimates').replace('<details', '<details open') +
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
      networkNotices(state)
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
  if (kind === 'town') {
    const lanes = activeLanes(state).filter((l) => l.from === key || l.to === key);
    const n = state.nodes[key],
      isMarket = ['lakeside', 'northmarket', 'fairhaven', 'westbank'].includes(key);
    const facts = isMarket
      ? line('Confidence', n.reputation + ' / 100') +
        Object.entries(forecast.demand[key] ?? {})
          .map(([cargo, qty]) => line(cargoName[cargo], qty + ' due'))
          .join('')
      : Object.entries(n.stock ?? {})
          .map(([c, v]) => line(cargoName[c], v + ' plt'))
          .join('');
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
      `<div class="town-entry">${engraving(key)}<dl class="terms">${facts}</dl></div>${bids}${lanes.map((l) => pick('lane', l.id, short[l.from] + ' → ' + short[l.to], cargoName[l.cargo])).join('')}`,
    ];
  }
  if (kind === 'truck') {
    const truck = truckById(key),
      at = truckLane(state, truck.id);
    const lanes = activeLanes(state).filter(
      (l) => truckPayload(truck.type, l, forecast.weather, state.loadingDock) > 0,
    );
    return [
      'Assign No. ' + no(truck.id),
      `<div class="truck-profile">${truckArt(truck.type)}<div><strong>${TRUCK_TYPES[truck.type].label}</strong><small>${number(truck.odometer ?? wearKm(truck))} km · ${wear(truck)}</small></div></div>${specSheet(truck.type)}<p class="picker-note">Routes · this truck's load per run</p>` +
        lanes
          .map((l) => {
            const plan = forecastDay(moveTruck(state, truck.id, l.id));
            const capacity = truckPayload(truck.type, l, forecast.weather, state.loadingDock);
            const unit = loadUnit(l.cargo, capacity);
            const note = loadNote(truck.type, l, forecast.weather, state.loadingDock);
            const estimate =
              (at === l.id
                ? cargoName[l.cargo]
                : `${cargoName[l.cargo]} · ships tomorrow ${forecast.lanes[l.id].quantity} → ${plan.lanes[l.id].quantity} · day's profit ${money(plan.profit)}`) +
              (note ? ` · ${note}` : '');
            const source = at === 'idle' || at === l.id ? '' :
              ' · Move from ' + transferText(at, moveOutlook(state, forecast, truck, l).sourceLoss);
            return pick(
              'move',
              l.id,
              `${short[l.from]} → ${short[l.to]}<small>${estimate}${source}</small>`,
              at === l.id ? 'On lane' : capacity + ' ' + unit,
              at === l.id,
            );
          })
          .join('') +
        pick('move', 'idle', 'Idle reserve', at === 'idle' ? 'Assigned' : 'Park', at === 'idle'),
    ];
  }
  if (kind === 'choices') {
    const lane = currentLane();
    const { options } = laneChoices(state, forecast, lane);
    const rows = options.map(({ truck, from, gain, kept, relief, sourceLoss }) => {
      const source = laneById(from);
      const origin = source
        ? `Move truck ${truck.id} from ${transferText(from, sourceLoss)} · keeps shipping ${kept} ${source.cargo === 'beams' ? 'beams' : 'pallets'}`
        : 'Idle reserve';
      return pick(source ? 'transfer' : 'allocate', truck.id,
        `No. ${no(truck.id)} · ${TRUCK_TYPES[truck.type].label}<small>${origin} · two-day total shortage −${relief}</small>`,
        (source ? 'Move ' : 'Assign ') + addedLoad(lane, gain));
    });
    return ['Truck options', (rows.join('') || '<p>No move here reduces the two-day total shortage.</p>') + pick('lane-pick', lane.id, 'Full roster', 'Open')];
  }
  if (kind === 'donor' || kind === 'lane-pick')
    return [
      kind === 'donor' ? 'Nominate vehicle' : 'Assign vehicle',
      state.fleet
        .map((t) => {
          const at = laneById(truckLane(state, t.id)),
            l = kind === 'lane-pick' ? currentLane() : null;
          if (l && at && at !== l) {
            const trial = moveOutlook(state, forecast, t, l);
            return pick('transfer', t.id,
              `No. ${no(t.id)} · ${TRUCK_TYPES[t.type].label}<small>Move truck ${t.id} from ${transferText(at.id, trial.sourceLoss)} · keeps shipping ${trial.next.lanes[at.id].quantity} ${at.cargo === 'beams' ? 'beams' : 'pallets'}</small>`,
              'Move', !truckPayload(t.type, l, forecast.weather, state.loadingDock));
          }
          return pick(
            kind === 'donor' ? 'nominate' : 'allocate',
            t.id,
            `No. ${no(t.id)} · ${TRUCK_TYPES[t.type].label}<small>${at ? short[at.from] + ' → ' + short[at.to] : 'Idle reserve'}</small>`,
            l
              ? truckPayload(t.type, l, forecast.weather, state.loadingDock) +
                  (l.cargo === 'beams' ? ' bm' : ' plt')
              : 'Select',
            l && (at === l || !truckPayload(t.type, l, forecast.weather, state.loadingDock)),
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
                : `<small>${Math.round(100 * (forecast.breakdownRisks[t.id] ?? 0))}% breakdown risk · ${totalPallets(forecast)} → ${totalPallets(forecastDay(planned))} plt tomorrow</small>`;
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
    const after = dock !== state ? forecastDay(dock) : null;
    return [
      'Purchases',
      Object.entries(TRUCK_TYPES)
        .map(([t, v]) =>
          pick(
            'order',
            t,
            mark(t) + v.label + ' truck' + `<small>${specLine(t)} per run · ${bodyTraits[t]}</small>`,
            money(truckPrice(state, t)),
            state.cash < truckPrice(state, t),
          ),
        )
        .join('') +
        pick(
          'dock',
          '',
          'Loading dock' +
            (after
              ? `<small>${totalPallets(forecast)} → ${totalPallets(after)} pallets · ${money(after.profit)} profit tomorrow</small>`
              : ''),
          state.loadingDock ? 'Built' : money(LOADING_DOCK_COST),
          state.loadingDock || state.cash < LOADING_DOCK_COST,
        ),
    ];
  }
  if (kind === 'rules')
    return [
      'Dispatch rules',
      (session.restart ? ctl('new-game', 'Start a new game', 'plus', '') : '') + Object.values(rules)
        .map(
          (rule) =>
            `<details><summary>${rule.title}</summary>${rule.paragraphs.map((p) => '<p>' + p + '</p>').join('')}</details>`,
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
    return [l.to === 'crossroads' ? 'Lane load' : 'Lane shortfall', `<p><b>${names[l.from]} → ${names[l.to]}</b></p><dl class="terms">${exact}</dl><p>${limitText}</p>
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
  details = { kind, key };
  refreshPanel(true);
  if (!dialog.open) dialog.showModal();
}
function refreshPanel(reset = false) {
  const { kind, key } = details;
  const scroll = reset ? 0 : (dialog.querySelector('.panel-body')?.scrollTop ?? 0);
  const opened = reset ? [] : [...dialog.querySelectorAll('details[open] summary')].map((el) => el.textContent);
  const focused = document.activeElement?.closest('[data-act]');
  const [heading, body] = panelContent(kind, key);
  dialog.innerHTML = `<div class="modal-head"><h2 id="panel-title">${heading}</h2>${closeButton()}</div><div class="panel-body">${body}</div>`;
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
function take(a, k) {
  const pending = details;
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
      'routes',
      'history',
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
    ].includes(a)
  ) {
    openPanel(a, k);
    return;
  }
  close();
  switch (a) {
    case 'read':
      activeLetter = k;
      firstDispatch = false;
      letterPolicy = {};
      visit('contract');
      render();
      break;
    case 'first':
      firstDispatch = !firstDispatch;
      render();
      break;
    case 'accept':
      activeLetter = k;
      update(acceptContract(state, k));
      noise();
      break;
    case 'open-site': {
      const opened = openSite(state, k, donorId, firstDispatch);
      if (opened === state) break;
      alertKey = null;
      laneId = SITES[k].lane.id;
      update(opened);
      visit('map');
      break;
    }
    case 'relief':
      update(buyReliefFood(state));
      break;
    case 'priority':
      update(setPriority(state, k));
      break;
    case 'away':
      update({ ...state, awayEnabled: !state.awayEnabled });
      break;
    case 'cedar-first':
    case 'service-lane': {
      const draft = pending.key === 'letter' ? letterPolicy : policyDraft;
      draft[a === 'cedar-first' ? 'cedarFirst' : 'serviceLane'] = k;
      openPanel('policy', pending.key);
      break;
    }
    case 'apply-policy':
      update({ ...state, ...policyDraft });
      policyDraft = {};
      break;
    case 'trial': {
      const [market, cargo] = k.split('/');
      update(toggleTrial(state, market, cargo));
      break;
    }
    case 'tab':
      visit(k);
      break;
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
      alertKey = null;
      laneId = k;
      visit('map');
      render();
      root.querySelector('.lane-paper h2').focus({ preventScroll: true });
      break;
    case 'speed':
      update({ ...state, speed: Number(k), liveRate: Number(k) || state.liveRate });
      break;
    case 'step':
      update(advanceDay({ ...state, elapsed: 0 }));
      announce('Day ' + state.day);
      break;
    case 'sound':
      sound = !sound;
      update({ ...state, dispatchSound: sound });
      break;
    case 'nominate':
      donorId = Number(k);
      render();
      break;
    case 'transfer':
    case 'allocate':
      if (current === 'controls') {
        laneId = 'cedar-lakeside';
        visit('map');
      }
      update(moveTruck(state, Number(k), laneId));
      root.querySelector('.lane-paper')?.classList.add('posted');
      noise(2400, 0.16);
      announce('Truck ' + k + ' assigned');
      break;
    case 'release':
      update(moveTruck(state, Number(k), 'idle'));
      announce('Truck ' + k + ' returned to reserve');
      break;
    case 'move':
      update(moveTruck(state, Number(pending.key), k));
      announce('Truck ' + pending.key + ' assigned');
      break;
    case 'repair':
      update(overhaulTruck(state, Number(k)));
      root.querySelector(`.roster-row[data-key="${Number(k)}"]`)?.classList.add('posted');
      noise(750, 0.28);
      announce('Overhaul booked for truck ' + k);
      break;
    case 'order':
      update(buyTruck(state, k));
      announce('Truck purchased');
      break;
    case 'dock':
      update(buyLoadingDock(state));
      announce('Loading dock built');
      break;
    case 'sign': {
      const next = signFairhaven(state, truckLane(state, donorId), donorId);
      if (next !== state) {
        activeLetter = 'fairhaven';
        next.fairhavenAgreement = { day: state.day, truck: donorId };
        noise();
        if (current === 'controls') visit('contract');
        update({ ...next, ...letterPolicy });
        letterPolicy = {};
        root.querySelector('.impression')?.classList.add('struck');
        announce('Fairhaven agreement accepted');
      }
      break;
    }
  }
  if (!opener?.isConnected) {
    const target = [...root.querySelectorAll('button[data-act]')].find(
      (el) => el.dataset.act === a && el.dataset.key === k,
    );
    target?.focus({ preventScroll: true });
  }
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  if (!suspended && tick(Date.now()) && !el.isConnected) {
    announce('A new operating day has started. Forecasts have been updated.');
    return;
  }
  const key =
    el.matches('.road-hit') && e.detail
      ? nearestRoad(el.ownerSVGElement, e.clientX, e.clientY)
      : el.dataset.key;
  take(el.dataset.act, key);
});
document.addEventListener('keydown', (e) => {
  if (e.target.matches('.road-hit') && ['Enter', ' '].includes(e.key)) {
    e.preventDefault();
    take('lane', e.target.dataset.key);
  }
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) close();
});
dialog.addEventListener('close', () => {
  if (!dialog.open) details = null;
});
window.addEventListener('hashchange', () => {
  const to = location.hash.slice(1);
  if (allowedView(to) && to !== current) {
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
  while (state.elapsed >= DAY_MS) state = advanceDay({ ...state, elapsed: state.elapsed - DAY_MS });
  if (advanced) {
    forecast = forecastDay(state);
    render();
    if (dialog.open && details) refreshPanel();
  }
  if (advanced || now - lastSave >= 2000) save(now);
  return advanced;
}
function frame() {
  if (!suspended && !document.hidden) {
    tick(Date.now());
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
  if (session.save) {
    const caught = catchUp(state, last);
    state = caught.state;
    if (caught.away.blocks) awayReport = caught.away;
  }
  suspended = false;
  update(state);
  if (dialog.open && details) refreshPanel();
}
export function startDispatch(initial, options = {}) {
  session = options;
  state = initial;
  sound = state.dispatchSound ?? true;
  forecast = forecastDay(state);
  current = allowedView(location.hash.slice(1)) ? location.hash.slice(1) : 'map';
  alertKey = gapKey(forecast.shortage[0]);
  laneId = activeLanes(state)[0].id;
  donorId = roster(state, 'idle')[0]?.id ?? state.fleet[0].id;
  awayReport = options.away;
  last = Date.now();
  save(last);
  document.addEventListener('visibilitychange', () => (document.hidden ? suspend() : resume()));
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', resume);
  render();
  requestAnimationFrame(frame);
}
