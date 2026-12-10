import { engraving } from '../art.js';
import {
  activeLanes,
  CONDITIONS,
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
  catchUp,
  forecastWeek,
  openSite,
  firstCedarPickup,
  DEFAULT_SERVICE_LANE,
  CEDAR_ORDER,
  DEPOT_LIMIT,
  OFFLINE_LIMIT,
  networkNotices,
  seasonalChange,
  DISRUPTIONS,
} from '../sim.js';
import { wearKm, WEAR_WARNING, WEAR_RISK } from '../upkeep.js';
import { icon } from '../icons.js';
import { alertChain, depotSupply, gapKey, nextGap, shortageCause } from './alerts.js';
import { laneChoices, bodyCapacities, transferText } from './choices.js';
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
  rivalDispatch,
  laneResult,
} from './reports.js';
import fleetPoster from '../art/print/fleet-poster.webp';
import { atlas, marker, shortageAlert, positionTrucks } from './map.js';
import { commitmentsStrip, contractCard, depotFacts, goalCards, gauge, streak, streakPips } from './board.js';
import { approachingTransfers, applyDispatchChange, commitments, dispatchLens, dispatchWeek, replayDraft } from './planning.js';
import { changeLabel, lensFigures, planningTable, routeName } from './table.js';
import { patchMarkup } from './dom.js';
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
  row,
  wear,
  stamp,
} from './paper.js';

let state, forecast, current, laneId, donorId, session;
let alertKey, planner, draft, interruption, returnCard;
let drawer = 'peek';
let tallies = {};
let nextUnit = -1;
let receiptTimer;
let handledSignals = new Set();
let ledgerUnread = false;
let activityDay;
let receiptTarget;
let readLetters = new Set();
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
function addedLoad(lane, gain) {
  return '+' + gain + ' ' + (lane.cargo === 'beams' ? 'beam' : 'pallet') + (gain === 1 ? '' : 's');
}
function allocation(lane, run) {
  const { options } = laneChoices(state, forecast, lane);
  const limit = docketLimit(lane, run);
  const idle = options.find(option => option.from === 'idle');
  if (idle) {
    const { truck, gain } = idle;
    return `<div><b>${bottleneckText(lane, run, names[lane.from])}</b><small>Idle No. ${no(truck.id)} adds ${addedLoad(lane, gain)}${loadNote(truck.type, lane, forecast.weather, state.loadingDock) ? ' · ' + loadNote(truck.type, lane, forecast.weather, state.loadingDock) : ''}.</small></div>${ctl('plan', 'Options', 'clipboard-list', lane.id)}${ctl('allocate', 'Assign', 'plus', lane.id + '/' + truck.id, 'solid')}`;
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
  return `<div><b>${reason}</b><small>${bottleneckText(lane, run, names[lane.from])}</small></div>${ctl('plan', 'Compare moves', 'clipboard-list', lane.id)}`;
}
function laneSheet(l, gap = null, cause = null) {
  const run = forecast.lanes[l.id];
  const chain = gap ? `<p class="alert-chain">${icon('circle-alert')}<span>${alertChain(gap, l)} ${cause?.reason ?? ''}</span></p>` : '';
  const heading = `<h2 tabindex="-1">${routeName(l.id)}</h2>`;
  const target = laneTarget(l, run);
  const peek = `<div class="docket-peek">${heading}<span class="cargo-pattern ${l.cargo}"></span><span>${l.cargo}</span>
    <strong>${run.assigned} trucks · ${run.quantity}/${target.target}</strong>
    ${ctl('plan', 'Plan', 'clipboard-list', l.id, 'solid')}${button('drawer', 'Details', 'half', 'quiet')}${closeButton('fold')}</div>
    <p class="docket-cause">${gap ? alertChain(gap, l) + ' ' + (cause?.reason ?? '') : bottleneckText(l, run, names[l.from])}</p>`;
  return `<article class="lane-paper paper drawer-${drawer}">${drawer === 'peek' ? peek : `
    <div class="docket-top"><span>${icon('route')} Lane docket</span>
    ${button('plan-priority', state.priority === l.id ? 'First dispatch' : 'Dispatch order', l.id, 'priority-link')}
    ${button('drawer', 'Minimize', 'peek', 'quiet')}${closeButton('fold')}</div>
    ${heading}<div class="lane-kind"><span class="cargo-pattern ${l.cargo}"></span>${cargoName[l.cargo]} · ${l.km} km</div>
    ${chain}${loadBar(l, run, names[l.from])}
    <div class="allocation">${allocation(l, run)}</div>
    ${gap && !cause?.truckId ? button('plan-help', 'Try a coordinated plan', gapKey(gap), 'quiet') : ''}
    ${loadingForecast(l, run)}
    ${button('figure', 'Full lane detail', 'Short', 'quiet')}
  `}</article>`;
}

function officeMemo() {
  const seen = state.dispatchMemos ?? [];
  const notice = networkNotices(state).find(item => item.start >= state.day + 1);
  const crew = forecast.depot.loadingLimit !== null;
  const atRisk = state.fleet.find(truck => wearKm(truck) >= WEAR_WARNING);
  const streak = approachingTransfers(state, forecast)[0];
  const beam = Object.entries(forecast.beams).find(([, order]) => order.ordered);
  const notes = [
    [crew, 'crew', 'The loading queue', 'First dispatch gets first use of the depot crew. Cedar’s direct run uses its own crew.', 'crossroads-northmarket-food'],
    [notice, 'roads', 'Road notice', notice ? DISRUPTIONS[notice.kind].detail : '', notice ? DISRUPTIONS[notice.kind].lane : ''],
    [atRisk, 'wear', 'Shop time', 'Wear warning starts at 4,400 km. An overhaul takes a truck out for one operating day. Stage a replacement in the same plan.', atRisk ? truckLane(state, atRisk.id) : ''],
    [beam, 'beams', 'Construction order', 'A flatbed carries one beam. Steelworks uses eight materials pallets per beam, so check what’s left for the depot run.', beam ? 'steelworks-' + beam[0] : ''],
    [streak, 'tideway', 'Tideway watching', 'A streak of short deliveries can hand standing orders to Tideway. Use a trial when you can cover the whole order.', streak?.lane],
    [forecast.weather === 'rain', 'rain', 'Wet roads', 'Rain takes two pallet spaces off every food and materials truck. Check the loads before moving a spare.', 'crossroads-northmarket-food'],
    [state.day >= 4, 'staging', 'Crossroads staging', 'A truck arriving at Crossroads fills the bins for the following day. Compare two days of deliveries when you change an inbound run.', 'cedar-crossroads'],
  ];
  const note = notes.find(([condition, id]) => condition && !seen.includes(id));
  return note ? { id: note[1], title: note[2], body: note[3], lane: note[4] } : null;
}

function rememberMemo(id) {
  update({ ...state, dispatchMemos: [...new Set([...(state.dispatchMemos ?? []), id])] });
}

function mapScreen() {
  const gap = forecast.shortage.find(g => gapKey(g) === alertKey);
  const cause = gap && shortageCause(state, forecast, gap);
  const board = planner ? draft.state : state;
  const preview = planner ? dispatchLens(board).report : forecast;
  const notices = networkNotices(state);
  const orders = commitments(board);
  const transfers = approachingTransfers(board, preview);
  const noticeLink = notices.length ? button('incidents', 'Notices · ' + notices.length, '', 'frame-button') : '';
  const selected = planner?.lane ?? laneId;
  const openingMemo = state.day === 1 && !state.dispatchIntroduced && !planner;
  const firstGap = openingMemo && forecast.shortage[0];
  const firstCause = firstGap && shortageCause(state, forecast, firstGap);
  const tutorial = openingMemo ? { id: 'opening', title: 'First dispatch', lane: firstCause?.lane.id,
    body: firstGap ? `${names[firstGap.nodeId]} is short ${firstGap.quantity} ${firstGap.cargo}. ${firstCause?.reason ?? CONDITIONS[forecast.weather].detail} Compare the dispatch with the direct Cedar → Lakeside run.`
      : 'Check the depot and tomorrow’s truck loads. Try a move on the planning table.' } : planner ? null : officeMemo();
  return `<main data-row="atlas" class="map-page ${laneId && !planner ? 'with-docket' : ''} ${planner ? 'with-plan' : ''}">
    <div class="atlas-title"><h1>Freight atlas</h1><div class="atlas-tools">${noticeLink}
      ${button('routes', 'Routes', '', 'frame-button')}${button('plan', 'Plan dispatch', selected ?? '', 'frame-button plan-launch')}</div></div>
    ${commitmentsStrip(board, orders, transfers)}
    ${tutorial ? `<aside class="opening-memo"><div><b>${tutorial.title}</b><p>${tutorial.body}</p></div>
      ${button('memo-plan', openingMemo ? 'Compare' : 'Review', tutorial.id + '/' + (tutorial.lane ?? ''), 'quiet')}
      ${button('dismiss-memo', icon('x'), tutorial.id, 'square close', 'aria-label="Dismiss memo"')}</aside>` : ''}
    ${atlas(board, preview, selected, { alertKey, orders, tallies, baseline: planner ? { report: forecast, state } : null })}
    ${interruption && !planner ? `<aside class="dispatch-interruption ${interruption.level}"><div><small>${interruption.level === 'stop' ? 'Dispatch halted' : 'Office notice'}</small>
      <b>${escapeText(interruption.title)}</b><p>${escapeText(interruption.detail)}</p></div>
      ${button('review-interruption', 'Review', '', 'control solid')}${closeButton('dismiss-interruption')}</aside>` : ''}
    ${planner ? planningTable(state, draft, planner) : laneId ? laneSheet(currentLane(), gap, cause) : ''}
  </main>`;
}

function fleetScreen() {
  const idle = roster(state, 'idle').length;
  const groups = new Map(['Needs attention', 'Spare capacity', 'Mismatched', 'Working', 'Reserve'].map(label => [label, []]));
  for (const truck of state.fleet) {
    const at = truckLane(state, truck.id);
    const lane = laneById(at);
    const run = forecast.lanes[at];
    const load = run?.trucks.find(unit => unit.id === truck.id);
    const own = lane ? truckPayload(truck.type, lane, forecast.weather, state.loadingDock) : 0;
    const best = lane ? Math.max(...Object.keys(TRUCK_TYPES).map(type => truckPayload(type, lane, forecast.weather, state.loadingDock))) : 0;
    const label = truck.shopDays || wearKm(truck) >= WEAR_RISK ? 'Needs attention' :
      !lane ? 'Reserve' : own < best && (lane.km >= 100 || !own) ? 'Mismatched' :
      load && load.loaded < load.capacity ? 'Spare capacity' : 'Working';
    groups.get(label).push({ truck, at, load });
  }
  const rows = [...groups].filter(([, entries]) => entries.length).map(([label, entries]) =>
    `<section class="fleet-group" data-row="${label}"><h2>${label} <small>${entries.length}</small></h2>
    ${entries.sort((a, b) => a.at.localeCompare(b.at)).map(({truck, load}) => row(truck, state, 'truck', load)).join('')}</section>`).join('');
  return `<main data-row="fleet" class="fleet-page"><header class="fleet-mast"><div class="paper-title"><h1>Fleet dispatch</h1></div><div class="fleet-totals">${state.trucks} units <i>/</i> ${idle} in reserve</div><div class="fleet-plate"><img src="${fleetPoster}" width="1280" height="264" alt="Standard, flatbed and refrigerated trucks"></div></header>
  <div class="tools">${ctl('workshop', 'Workshop', 'wrench', '')}${ctl('buy', 'Purchases', 'plus', '')}${ctl('policy', 'Policy', 'route', '')}</div>
  <div class="roster-labels"><span>Unit</span><span>Lane / load</span><span>Wear · km</span></div><div class="roster">${rows}</div></main>`;
}

function lettersScreen() {
  const files = mail(state);
  if (activeLetter && files.some(file => file.id === activeLetter)) {
    return correspondence(state, currentFile(), donorId, firstDispatch);
  }
  const promised = commitments(state);
  const offered = files.filter(file => !file.order ? file.note !== 'Filed agreement' : file.order.status === 'open')
    .sort((a, b) => (b.order?.expiresDay ?? state.day) - (a.order?.expiresDay ?? state.day));
  const filed = files.filter(file => file.note === 'Filed agreement' || ['completed', 'failed'].includes(file.order?.status));
  return `<main data-row="letters" class="contract-page"><div class="tray-head"><h1>Letters</h1></div><div class="office-desk">
    <section><h2>Promised</h2>${promised.map(order => contractCard(order, state.day)).join('') || '<p>No active bookings.</p>'}</section>
    <section><h2>Offered</h2>${offered.map(file => pick('read', file.id, file.title + '<small>' + file.note + '</small>',
      file.order ? 'Expires in ' + (file.order.expiresDay - state.day) + 'd' : 'Review')).join('') || '<p>No open offers.</p>'}</section>
    <section><h2>Goals</h2>${goalCards(state) || '<p>All routes are open.</p>'}</section>
    ${filed.length ? `<details><summary>Filed letters</summary>${filed.map(file => pick('read', file.id, file.title, file.note)).join('')}</details>` : ''}</div></main>`;
}
function ledger() {
  const report = state.report;
  const week = dispatchWeek(state);
  const orders = commitments(state);
  const notices = networkNotices(state);
  const links = [
    ['history', 'Dispatch history', 'ledger'],
    ['week', '7-day forecast', 'calendar'],
    ['market-history', 'Market service', 'northmarket'],
    ['region', 'Regional report', 'route'],
    ['lane-results', 'Lane results', 'map'],
  ];
  return `<main data-row="ledger" class="ledger-page"><div class="paper-title"><h1>Day ledger</h1></div>
    <div class="ledger-content"><article class="tape paper"><header><h2>Operating account</h2><b>Day ${state.day}</b></header>
    <dl>${line('Freight revenue', money(report.revenue))}${line('Fuel', money(-report.fuel))}${line('Depot & service', money(-report.service))}${line('Contract balance', money(report.contracts))}${line('Operating profit', money(report.profit))}${line('Cash on hand', money(state.cash))}</dl></article>
    <div class="ledger-records"><h2>Week ahead</h2><div class="week-strip">${week.map(day => {
      const deadline = orders.some(order => order.dueDay === day.day);
      const incident = notices.some(item => day.day >= item.start && day.day <= item.end);
      return button('week-day', `<span>Day ${day.day}</span><b>${Math.round(day.delivered)} plt</b>${incident || deadline || day.shop.length ? '<small>' +
        [incident && 'Road', deadline && 'Due', day.shop.length && 'Shop'].filter(Boolean).join(' · ') + '</small>' : ''}`,
        day.day, 'forecast-day');
    }).join('')}</div>
    <h2>Recent entries</h2><ol class="ledger-entries">${state.history.slice(0, 8).map((entry, i) =>
      `<li data-row="${entry.day}-${i}"><small>Day ${entry.day}</small><span>${escapeText(entry.title)}</span></li>`).join('')}</ol>
    <h2>Reports</h2><div class="ledger-links">${links.map(([k, n, i]) => button(k, mark(i) + n, '', 'control report-link')).join('')}</div>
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
  const oldCash = root.querySelector('.cash b')?.textContent;
  const orders = commitments(state);
  const unread = mail(state).filter(file => !readLetters.has(file.id) && (file.order?.status === 'open' || !file.order && file.note !== 'Filed agreement')).length;
  const pips = { contract: orders.some(order => order.status === 'Will miss') ? 'stop' : unread || null,
    fleet: state.fleet.some(truck => truck.shopDays || wearKm(truck) >= WEAR_RISK) ? 'stop' : null,
    ledger: ledgerUnread ? 'notice' : null };
  const screen = { map: mapScreen, contract: lettersScreen, fleet: fleetScreen, ledger, controls: samples }[current]();
  patchMarkup(root, `<div class="machine">${header(state, sound)}${screen}${nav(current, pips)}${returnCard ? renderReturn() : ''}</div>`);
  const cash = root.querySelector('.cash b');
  if (oldCash && cash.textContent !== oldCash) cash.animate([{ opacity: .45 }, { opacity: 1 }], reduced.matches ? 0 : 280);
  drawClock(true);
}

function announce(message, target = null) {
  document.querySelector('#notice').textContent = message;
  const receipt = document.querySelector('#receipt');
  receipt.textContent = message;
  receiptTarget = target;
  if (target) receipt.setAttribute('data-act', 'receipt-open');
  else receipt.removeAttribute('data-act');
  receipt.hidden = false;
  // Show receipts over a modal too. Keep the live region in the main document.
  (dialog.open ? dialog : document.body).append(receipt);
  clearTimeout(receiptTimer);
  receiptTimer = setTimeout(() => { receipt.hidden = true; }, 4300);
}
function update(next) {
  state = next;
  save();
  forecast = forecastDay(state);
  render();
}
function visit(to) {
  if (to === current) return;
  if (to !== 'map' && planner) discardPlan();
  if (to === 'ledger') ledgerUnread = false;
  current = to;
  location.hash = to;
  render();
}
function pick(action, key, label, value, disabled = false) {
  return button(action, `<span>${label}</span><b>${value}</b>`, key, 'pick', disabled ? 'disabled' : '');
}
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
  if (kind === 'goal') return ['Regional goals', goalCards(state) || '<p>All routes are open.</p>'];
  if (kind === 'bundle') {
    const ids = key.split('/');
    return ['Shared corridor', ids.map(id => {
      const lane = laneById(id);
      const run = forecast.lanes[id];
      return pick('lane', id, `<span class="cargo-pattern ${lane.cargo}"></span>${cargoName[lane.cargo]}<small>${routeName(id)}</small>`,
        run ? run.assigned + ' trucks' : 'Draft route');
    }).join('')];
  }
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
  if (kind === 'week' || kind === 'week-day') {
    const week = dispatchWeek(state);
    const days = kind === 'week' ? week : week.filter(day => day.day === Number(key));
    if (!days.length) return ['Forecast updated', 'That day is outside the current week.'];
    const orders = commitments(state);
    const summary = '<table class="week-account"><thead><tr><th>Day</th><th>Delivered</th><th>Profit</th><th>Weather</th><th>Notices</th></tr></thead><tbody>' +
      days.map(day => `<tr><th>${day.day}</th><td>${Math.round(day.delivered)}</td><td>${money(Math.round(day.profit))}</td>
        <td>${day.weather ? CONDITIONS[day.weather].name : 'Mixed'}</td><td>${[
          ...day.disruptions.map(notice => DISRUPTIONS[notice.kind].name),
          ...orders.filter(order => order.dueDay === day.day).map(order => short[order.nodeId] + ' due'),
          day.shop.length ? day.shop.length + ' shop' : '',
        ].filter(Boolean).join('<br>') || '—'}</td></tr>`).join('') + '</tbody></table>';
    return [kind === 'week' ? 'Seven-day forecast' : 'Day ' + key + ' forecast',
      summary + dailyForecast(days, 'Daily details')];
  }
  if (kind === 'lane-results') {
    const past = state.dispatchHistory ?? [];
    return ['Lane results', '<table><thead><tr><th>Route</th>' + past.map(record => '<th>' + record.day + '</th>').join('') +
      '</tr></thead><tbody>' + activeLanes(state).map(lane =>
        `<tr><th><span class="cargo-pattern ${lane.cargo}"></span>${routeName(lane.id)}<small>${lane.cargo}</small></th>
        ${past.map(record => `<td>${record.lanes[lane.id]?.quantity ?? '—'}</td>`).join('')}</tr>`).join('') + '</tbody></table>'];
  }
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
      policy + lensFigures(dispatchLens(state, 7), dispatchLens(plan, 7), 7) +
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
      `<h3>Season week ${Math.floor(((forecast.day - 1) % 42) / 7) + 1} of 6</h3>
      <table><thead><tr><th>Market</th><th>Cargo</th><th>Change next week</th></tr></thead><tbody>
      ${Object.entries(forecast.demand).flatMap(([id, demand]) => Object.keys(demand).filter(cargo => demand[cargo]).map(cargo => {
        const delta = seasonalChange(forecast.day + 7, id, cargo) - seasonalChange(forecast.day, id, cargo);
        return `<tr><th>${names[id]}</th><td>${cargo}</td><td>${delta > 0 ? '+' : ''}${delta} pallets</td></tr>`;
      })).join('')}</tbody></table><h3>Road and crew notices</h3>` +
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
  if (kind === 'town' && key === 'crossroads') {
    const supply = catchUp({ ...state, savedAt: 0, awayElapsed: 0, awayEnabled: true }, OFFLINE_LIMIT).away;
    const lanes = activeLanes(state).filter(lane => lane.from === 'crossroads')
      .sort((a, b) => Number(b.id === state.priority) - Number(a.id === state.priority));
    return ['Crossroads depot', `<div class="depot-instrument">${depotFacts(state, forecast)}</div>
      <p>Arrivals wait one day before they can ship to a market.</p><h3>Tomorrow’s outbound</h3>
      <dl class="terms">${lanes.map(lane => line(routeName(lane.id) + ' · ' + lane.cargo,
        forecast.lanes[lane.id].quantity + ' pallets' + (state.priority === lane.id ? ' · First' : ''))).join('')}</dl>
      <h3>Away outlook · 8 hours</h3><dl class="terms">${Object.entries(supply.moved).map(([cargo, amount]) => line(cargoName[cargo], amount + ' pallets')).join('')}</dl>
      ${Object.entries(supply.limits).map(([id, reasons]) => `<p>${routeName(id)} · limited by ${reasons.join(' and ')}</p>`).join('')}
      ${button('away', state.awayEnabled ? 'Away work on' : 'Away work off', '', 'control', `aria-pressed="${state.awayEnabled}"`)}
      ${ctl('buy', 'Depot investment', 'warehouse', '')}`];
  }
  if (kind === 'town') {
    const lanes = activeLanes(state).filter((l) => l.from === key || l.to === key);
    const n = state.nodes[key],
      isMarket = ['lakeside', 'northmarket', 'fairhaven', 'westbank'].includes(key);
    const facts = isMarket
      ? line('Confidence', n.reputation + ' / 100') +
        line('Confidence tiers', '40 · 65 · 70 · 80 · 82') +
        (forecast.rival?.routes ?? []).filter(route => route.market === key && (route.booked || streak(state, route)))
          .map(route => line('Tideway ' + route.cargo, route.delivered + ' / ' + route.booked + ' ' + streakPips(streak(state, route)))).join('') +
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
  if (kind === 'donor') return ['Nominate vehicle', state.fleet.map(truck =>
    pick('nominate', truck.id, 'No. ' + no(truck.id) + ' · ' + TRUCK_TYPES[truck.type].label,
      routeName(truckLane(state, truck.id)))).join('')];
  if (kind === 'rules')
    return [
      'Dispatch rules',
      '<h3>Clock interruptions</h3>' +
      [['stop-1', 'Urgent at 1×'], ['stop-fast', 'Urgent at 4× and 10×'], ['notice-1', 'Notices at 1×'], ['notice-fast', 'Notices at 4× and 10×']]
        .map(([key, label]) => button('interrupt-setting', label + ' · ' + (pauses(key) ? 'Pause' : 'Keep running'),
          key, 'quiet', `aria-pressed="${pauses(key)}"`)).join('') +
      '<h3>Dispatch causes</h3><p>Truck space · Supplier stock · Loading crew · Road access</p>' +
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
  const l = currentLane();
  if (!l) return ['Route details', '<p>Select a route on the Atlas first.</p>'];
  const run = forecast.lanes[l.id];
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
function openPlan(mode = 'lanes', key = '', initial = []) {
  close();
  if (!planner) {
    state = { ...state, speed: 0 };
    forecast = forecastDay(state);
    planner = { changes: [], past: [], future: [] };
    draft = replayDraft(state, []);
  }
  planner.mode = mode;
  if (mode === 'trucks' && key) planner.truck = Number(key);
  if ((mode === 'lanes' || mode === 'priority') && key) planner.lane = key;
  if (initial.length) replaceChanges([...planner.changes, ...initial]);
  if (current !== 'map') visit('map');
  else render();
  save();
}

function discardPlan() {
  planner = null;
  draft = null;
}

function replaceChanges(changes) {
  planner.past.push(planner.changes);
  planner.future = [];
  planner.changes = changes;
  draft = replayDraft(state, changes);
}

function historyPlan(undo) {
  const from = undo ? planner.past : planner.future;
  const to = undo ? planner.future : planner.past;
  if (!from.length) return;
  to.push(planner.changes);
  planner.changes = from.pop();
  draft = replayDraft(state, planner.changes);
  render();
}

function stage(change) {
  if (!planner) return;
  if (change.type === 'purchase') change.unit = nextUnit--;
  if (change.truck) {
    for (const [ref, id] of draft.purchased) if (id === change.truck) change.truck = ref;
  }
  replaceChanges([...planner.changes, change]);
  render();
  announce('Staged: ' + changeLabel(change, draft));
}

function commitPlan(step) {
  const committed = replayDraft(state, planner.changes);
  if (!planner.changes.length || committed.rejected.length) {
    announce('Review the unavailable changes before committing.');
    return;
  }
  const count = planner.changes.length;
  const receipt = planner.changes.map(change => changeLabel(change, committed)).join('. ');
  const opening = [...planner.changes].reverse().find(change => change.type === 'opening');
  const lane = opening ? activeLanes(committed.state).find(route => route.from === opening.offer || route.to === opening.offer)?.id : planner.lane;
  if (lane && committed.state.lanes[lane]) {
    laneId = lane;
    alertKey = null;
    drawer = 'peek';
  }
  discardPlan();
  update({ ...committed.state, dispatchIntroduced: true });
  noise(750, .24);
  if (step) advanceOperatingDay();
  announce(count + (count === 1 ? ' change filed: ' : ' changes filed: ') + receipt +
    (committed.cost ? '. ' + money(committed.cost) + ' paid.' : '.'), { action: 'plan', key: laneId ?? '' });
}

function coordinatedPlan(gap, cause) {
  if (!gap || !cause) return [];
  const roads = activeLanes(state).filter(lane => lane.cargo === gap.cargo &&
    (lane.id === cause.lane.id || lane.to === gap.nodeId || lane.to === 'crossroads'));
  const base = dispatchLens(state);
  const shortage = lens => lens.report.shortage.find(item => gapKey(item) === gapKey(gap))?.quantity ?? 0;
  let best = { changes: [], relief: 0, delivered: base.delivered };
  for (const lane of roads.filter(road => forecast.lanes[road.id].blocked !== 'closed')) {
    for (const truck of state.fleet.filter(unit => !unit.shopDays && truckLane(state, unit.id) !== lane.id).slice(0, 24)) {
      const changes = [{type: 'move', truck: truck.id, lane: lane.id}, {type: 'priority', lane: lane.id}];
      if (lane.id === state.priority) continue;
      const proposed = replayDraft(state, changes);
      if (proposed.rejected.length) continue;
      const lens = dispatchLens(proposed.state);
      const relief = gap.quantity - shortage(lens);
      if (relief > 0 && lens.delivered >= base.delivered &&
        (relief > best.relief || relief === best.relief && lens.delivered > best.delivered)) {
        best = { changes, relief, delivered: lens.delivered };
      }
    }
  }
  return best.changes;
}

function renderReturn() {
  const hours = Math.floor(returnCard.duration / 3600000);
  const minutes = Math.floor(returnCard.duration / 60000) % 60;
  const elapsed = [hours ? hours + 'h' : '', minutes ? minutes + 'm' : ''].filter(Boolean).join(' ');
  const limits = Object.entries(returnCard.limits).map(([id, reasons]) =>
    `<li>${routeName(id)} · ${reasons.join(' and ')}</li>`).join('');
  return `<aside class="return-card paper" aria-label="Away work summary"><h2>Back at the office</h2>
    <p>Away for ${elapsed || 'less than a minute'}${returnCard.capped ? ' · Eight-hour limit reached' : ''}.</p>
    <dl>${Object.entries(returnCard.moved).map(([cargo, count]) =>
      line(cargoName[cargo] + ' into Crossroads', '+' + count + ' pallets') +
      gauge(state.nodes.crossroads.stock[cargo] - count, DEPOT_LIMIT[cargo], count)).join('')}</dl>
    ${limits ? `<ul>${limits}</ul>` : ''}
    <p>Operating day ${state.day}, deliveries, deadlines and accounts held while you were away.</p>
    ${button('return-close', 'Back to the board', '', 'control solid')}</aside>`;
}

function trafficSignals(previous, next) {
  const signals = [];
  const add = (level, id, title, detail, lane, letter) => signals.push({ level, id, title, detail, lane, letter });
  for (const truck of next.fleet) {
    const old = previous.fleet.find(unit => unit.id === truck.id);
    if (!old) continue;
    if (truck.shopJob === 'breakdown repair' && old.shopJob !== truck.shopJob) {
      add('stop', 'breakdown/' + truck.id + '/' + next.day, 'No. ' + no(truck.id) + ' broke down',
        'Two operating days in the shop. Check the lane’s cover.', truckLane(next, truck.id));
    }
    if (wearKm(old) < WEAR_RISK && wearKm(truck) >= WEAR_RISK) {
      add('notice', 'wear/' + truck.id + '/' + next.day, 'No. ' + no(truck.id) + ' reached risk wear',
        'Book a shop day and check which truck can cover the lane.', truckLane(next, truck.id));
    }
  }
  for (const notice of networkNotices(next)) {
    const info = DISRUPTIONS[notice.kind];
    if (notice.start === next.day + 1 && info.lane) {
      add('stop', 'closure/' + notice.kind + '/' + notice.start, info.name + ' starts tomorrow', info.detail, info.lane);
    } else if (!networkNotices(previous).some(old => old.kind === notice.kind && old.start === notice.start)) {
      add('notice', 'notice/' + notice.kind + '/' + notice.start, info.name, 'Starts day ' + notice.start + '. ' + info.detail, info.lane);
    }
  }
  for (const order of commitments(next)) {
    if (order.status === 'Will miss' && order.dueDay === next.day + 1) {
      const lane = activeLanes(next).find(route => route.to === order.nodeId && route.cargo === order.cargo);
      add('stop', 'risk/' + order.id, names[order.nodeId] + ' booking due tomorrow',
        'Current dispatch falls ' + (order.quantity - order.projected) + ' pallets short.', lane?.id, order.id);
    }
  }
  for (const route of approachingTransfers(next, forecast)) {
    if (route.days === 1 && (forecast.marketDeliveries[route.market]?.[route.cargo] ?? 0) < route.player * .75) {
      add('stop', 'transfer/' + route.market + '/' + route.cargo + '/' + next.day, 'Tideway could take ' + route.cargo + ' freight',
        names[route.market] + ' is one short-service day from transferring orders.', route.lane);
    }
  }
  for (const offer of next.offers) {
    if (!previous.offers.some(item => item.id === offer.id) || offer.expiresDay === next.day + 1) {
      add('notice', 'offer/' + offer.id + '/' + next.day, names[offer.nodeId] + ' freight offer',
        'Reply by day ' + offer.expiresDay + '.', null, offer.id);
    }
  }
  for (const file of mail(next).filter(file => !file.order && file.note !== 'Filed agreement')) {
    if (!mail(previous).some(old => old.id === file.id)) {
      add('notice', 'letter/' + file.id + '/' + next.day, file.title + ' sent a letter', file.note + '.', null, file.id);
    }
  }
  return signals.filter(signal => !handledSignals.has(signal.id))
    .sort((a, b) => Number(b.level === 'stop') - Number(a.level === 'stop'));
}

function returnReceiptToPage() {
  const receipt = document.querySelector('#receipt');
  if (receipt.parentNode === dialog) document.body.append(receipt);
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
  details.day = state.day;
  returnReceiptToPage();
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
  returnReceiptToPage();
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
function stageLetter(change) {
  if (applyDispatchChange(state, change) === state) {
    announce('This agreement is no longer available at the current balance.');
    return;
  }
  openPlan('purchases', '', [change]);
  announce('Staged: ' + changeLabel(change, draft));
}

function take(a, k) {
  const pending = details;
  const opener = document.activeElement;
  switch (a) {
    case 'plan':
    case 'choices':
    case 'lane-pick':
      openPlan('lanes', k || laneId);
      return;
    case 'truck':
      openPlan('trucks', k);
      return;
    case 'dispatch-order':
    case 'plan-priority':
      openPlan('priority', k || laneId);
      return;
    case 'workshop':
      openPlan('shop', k);
      return;
    case 'buy':
      openPlan('purchases');
      return;
    case 'plan-mode':
      openPlan(k);
      return;
    case 'stage':
      stage(JSON.parse(k));
      return;
    case 'plan-close':
      discardPlan();
      render();
      announce('Draft closed.');
      return;
    case 'plan-remove':
      replaceChanges(planner.changes.filter((_, index) => index !== Number(k)));
      render();
      return;
    case 'plan-undo':
    case 'plan-redo':
      historyPlan(a === 'plan-undo');
      return;
    case 'plan-step':
    case 'plan-commit':
      commitPlan(a === 'plan-step');
      return;
    case 'sign':
    case 'open-site': {
      const change = { type: 'opening', offer: a === 'sign' ? 'fairhaven' : k,
        truck: donorId, first: firstDispatch, policy: { ...letterPolicy } };
      stageLetter(change);
      return;
    }
    case 'accept':
      stageLetter({ type: 'contract', offer: k });
      return;
    case 'relief':
      stageLetter({ type: 'relief' });
      return;
    case 'drawer':
      drawer = k;
      render();
      return;
    case 'gap': {
      const report = planner ? dispatchLens(draft.state).report : forecast;
      const gap = report.shortage.find(item => gapKey(item) === k);
      if (!gap) {
        announce('That shortage cleared in the latest forecast.');
        return;
      }
      const cause = shortageCause(planner?.changes.length ? draft.state : state, report, gap);
      if (planner) {
        planner.lane = cause?.lane.id;
        planner.mode = 'lanes';
      } else {
        alertKey = k;
        laneId = cause?.lane.id ?? null;
        drawer = 'peek';
      }
      render();
      return;
    }
    case 'bundle':
      openPanel('bundle', k);
      return;
    case 'goal':
      openPanel('goal', k);
      return;
    case 'plan-help': {
      const gap = forecast.shortage.find(item => gapKey(item) === k);
      const cause = gap && shortageCause(state, forecast, gap);
      const changes = coordinatedPlan(gap, cause);
      openPlan('lanes', cause?.lane.id, changes);
      if (!changes.length) announce('No coordinated move found for tomorrow. Check the road and available stock.');
      return;
    }
    case 'letter-desk':
      activeLetter = null;
      render();
      return;
    case 'sheet-refresh':
      if (details) refreshPanel();
      return;
    case 'return-close':
      returnCard = null;
      visit('map');
      render();
      return;
    case 'memo-plan': {
      const [memo, lane] = k.split('/');
      if (memo !== 'opening') rememberMemo(memo);
      openPlan('lanes', lane);
      return;
    }
    case 'dismiss-memo':
      if (k === 'opening') update({ ...state, dispatchIntroduced: true });
      else rememberMemo(k);
      return;
    case 'dismiss-interruption':
      interruption = null;
      render();
      return;
    case 'review-interruption': {
      const signal = interruption;
      interruption = null;
      if (signal?.letter) take('read', signal.letter);
      else if (signal?.lane && state.lanes[signal.lane]) openPlan('lanes', signal.lane);
      else openPanel('incidents');
      render();
      return;
    }
    case 'receipt-open':
      if (receiptTarget) take(receiptTarget.action, receiptTarget.key);
      document.querySelector('#receipt').hidden = true;
      return;
    case 'interrupt-setting':
      update({ ...state, dispatchPauses: { ...state.dispatchPauses, [k]: !pauses(k) } });
      openPanel('rules');
      return;
  }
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
  if (a === 'read' && !mail(state).some(file => file.id === k)) {
    announce('That letter has closed or expired.');
    return;
  }
  if (a === 'lane' && !state.lanes[k] && !draft?.state.lanes[k]) {
    announce('This lane is unavailable in the current dispatch.');
    return;
  }
  if (a === 'close') {
    close();
    return;
  }
  if (
    [
      'incidents',
      'tray',
      'routes',
      'history',
      'market-history',
      'week',
      'week-day',
      'lane-results',
      'comparison',
      'region',
      'policy',
      'town',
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
      readLetters.add(k);
      firstDispatch = false;
      letterPolicy = {};
      visit('contract');
      render();
      break;
    case 'first':
      firstDispatch = !firstDispatch;
      render();
      break;
    case 'away':
      update({ ...state, awayEnabled: !state.awayEnabled });
      if (pending?.kind === 'town') openPanel('town', 'crossroads');
      announce('Away work ' + (state.awayEnabled ? 'enabled.' : 'paused.'));
      break;
    case 'cedar-first':
    case 'service-lane': {
      const draft = pending?.key === 'letter' ? letterPolicy : policyDraft;
      draft[a === 'cedar-first' ? 'cedarFirst' : 'serviceLane'] = k;
      openPanel('policy', pending?.key);
      break;
    }
    case 'apply-policy': {
      const pickup = policyDraft.cedarFirst;
      const serviceLane = policyDraft.serviceLane;
      policyDraft = {};
      const changes = [];
      if (pickup && pickup !== state.cedarFirst) changes.push({ type: 'pickup', lane: pickup });
      if (serviceLane && serviceLane !== state.serviceLane) changes.push({ type: 'cover', lane: serviceLane });
      if (changes.length) openPlan('priority', '', changes);
      break;
    }
    case 'trial': {
      const [market, cargo] = k.split('/');
      const next = toggleTrial(state, market, cargo);
      if (next === state) announce('The trial is no longer available.');
      else {
        const bid = next.nodes[market].tideway[cargo].bid;
        update(next);
        announce(names[market] + ' ' + cargo + ' trial ' + (bid ? 'filed.' : 'withdrawn.'),
          { action: 'town', key: market });
      }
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
      if (planner) {
        planner.lane = k;
        planner.mode = 'lanes';
      } else {
        laneId = k;
        drawer = 'peek';
      }
      visit('map');
      render();
      root.querySelector('.lane-paper h2')?.focus({ preventScroll: true });
      break;
    case 'speed':
      if (planner || returnCard) {
        announce(planner ? 'Commit or close the draft to run the clock.' : 'Close the return card to run the clock.');
        break;
      }
      update({ ...state, speed: Number(k), liveRate: Number(k) || state.liveRate });
      break;
    case 'step':
      if (planner || returnCard) {
        announce(planner ? 'Use Commit & step on the planning table.' : 'Close the return card before stepping.');
        break;
      }
      advanceOperatingDay();
      break;
    case 'sound':
      sound = !sound;
      update({ ...state, dispatchSound: sound });
      break;
    case 'nominate':
      donorId = Number(k);
      render();
      break;
    case 'allocate': {
      if (current === 'controls') {
        laneId = 'cedar-lakeside';
        visit('map');
      }
      const [route, id] = k.includes('/') ? k.split('/') : [laneId, k];
      const moved = applyDispatchChange(state, { type: 'move', truck: Number(id), lane: route });
      if (moved === state || truckById(id)?.shopDays || forecast.lanes[route]?.blocked === 'closed') {
        announce('That truck cannot be dispatched on this lane today.');
        break;
      }
      update({ ...moved, dispatchIntroduced: true });
      noise(2400, 0.16);
      announce('No. ' + no(id) + ' assigned to ' + routeName(route) + (activityDay < state.day ? ' on day ' + state.day : ''),
        { action: 'lane', key: route });
      break;
    }
    case 'release':
      openPlan('trucks', k, [{ type: 'move', truck: Number(k), lane: 'idle' }]);
      break;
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
  const action = el.dataset.act;
  const key = el.matches('.road-hit') && e.detail
    ? nearestRoad(el.ownerSVGElement, e.clientX, e.clientY) : el.dataset.key;
  activityDay = state.day;
  if (!suspended) tick(Date.now());
  if (action === 'lane' && e.detail && el.matches('.road-hit') && matchMedia('(max-width: 600px)').matches) {
    const lane = laneById(key);
    const siblings = lane && activeLanes(planner ? draft.state : state).filter(route => route.from === lane.from && route.to === lane.to);
    if (siblings?.length > 1) {
      take('bundle', siblings.map(route => route.id).join('/'));
      return;
    }
  }
  take(action, key);
});
document.addEventListener('change', event => {
  const select = event.target;
  if (!planner) return;
  if (select.dataset.select === 'plan-lane') planner.lane = select.value;
  else if (select.dataset.select === 'plan-truck') planner.truck = Number(select.value);
  else return;
  render();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && planner && !dialog.open) {
    take('plan-close');
    return;
  }
  if (e.target.matches('.road-hit') && ['Enter', ' '].includes(e.key)) {
    e.preventDefault();
    take('lane', e.target.dataset.key);
  }
});
let letterTouch;
root.addEventListener('touchstart', event => {
  if (!event.target.closest('.letter-well')) return;
  const touch = event.changedTouches[0];
  letterTouch = { x: touch.clientX, y: touch.clientY };
}, { passive: true });
root.addEventListener('touchend', event => {
  if (!letterTouch) return;
  const touch = event.changedTouches[0];
  const dx = touch.clientX - letterTouch.x;
  const dy = touch.clientY - letterTouch.y;
  letterTouch = null;
  if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
  const files = mail(state);
  const index = files.findIndex(file => file.id === activeLetter);
  const next = files[index + (dx < 0 ? 1 : -1)];
  if (next) take('read', next.id);
}, { passive: true });
root.addEventListener('touchcancel', () => { letterTouch = null; }, { passive: true });
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) close();
});
dialog.addEventListener('close', () => {
  if (!dialog.open) {
    returnReceiptToPage();
    details = null;
  }
});
window.addEventListener('hashchange', () => {
  const to = location.hash.slice(1);
  if (allowedView(to) && to !== current) {
    close();
    if (to !== 'map' && planner) discardPlan();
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
function pauses(key) {
  return state.dispatchPauses?.[key] ?? key !== 'notice-1';
}

function showStaleSheet() {
  if (!dialog.open || !details || details.day === state.day) return;
  let banner = dialog.querySelector('.sheet-stale');
  if (!banner) {
    banner = document.createElement('div');
    banner.className = 'sheet-stale';
    dialog.querySelector('.modal-head').after(banner);
  }
  banner.innerHTML = `<span>Day ${state.day} has started. Figures are from day ${details.day}.</span>` +
    button('sheet-refresh', 'Refresh', '', 'quiet');
}

function advanceOperatingDay(elapsed = 0) {
  const previous = state;
  state = advanceDay({ ...state, elapsed });
  forecast = forecastDay(state);
  const deliveries = {};
  for (const { to, cargo, quantity } of state.report.shipments) {
    const cargoes = deliveries[to] ??= {};
    cargoes[cargo] = (cargoes[cargo] ?? 0) + quantity;
  }
  tallies = Object.fromEntries(Object.entries(deliveries).map(([id, cargoes]) =>
    [id, Object.entries(cargoes).map(([cargo, quantity]) => '+' + quantity + ' ' + cargo).join(' · ')]));
  const shownDay = state.day;
  setTimeout(() => {
    if (shownDay !== state.day) return;
    tallies = {};
    if (current === 'map') render();
  }, 1450);
  const signals = trafficSignals(previous, state);
  const selected = signals.find(signal => previous.speed && pauses(signal.level + (previous.speed === 1 ? '-1' : '-fast')));
  signals.forEach(signal => handledSignals.add(signal.id));
  if (selected) {
    state = { ...state, speed: 0 };
    interruption = selected;
    current = 'map';
    location.hash = 'map';
    noise(selected.level === 'stop' ? 800 : 1500, .2);
  }
  if (state.report.events.some(event => event.type === 'contract')) ledgerUnread = true;
  render();
  showStaleSheet();
  if (!selected && elapsed === 0) announce('Day ' + state.day + ' filed · ' + reportDelivery(state.report) + ' pallets delivered.');
  save();
}

function reportDelivery(report) {
  return report.delivered.food + report.delivered.materials;
}

function tick(now) {
  state.elapsed += Math.max(0, now - last) * state.speed;
  last = now;
  while (state.elapsed >= DAY_MS) {
    advanceOperatingDay(state.elapsed - DAY_MS);
    if (!state.speed) { state.elapsed %= DAY_MS; break; }
  }
  if (now - lastSave >= 2000) save(now);
}

function drawClock(refresh = false) {
  const progress = Math.min(1, state.elapsed / DAY_MS);
  const bar = root.querySelector('.day-progress');
  if (bar) bar.style.setProperty('--progress', progress);
  const roads = root.querySelector('.roads');
  if (roads) positionTrucks(roads, progress, Boolean(state.speed && !reduced.matches), refresh);
}

function frame() {
  if (!suspended && !document.hidden) {
    tick(Date.now());
    if (state.speed) drawClock();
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
    if (caught.away.blocks) registerReturn(caught.away);
  }
  suspended = false;
  if (planner) draft = replayDraft(state, planner.changes);
  update(state);
  showStaleSheet();
}
function registerReturn(report) {
  awayReport = returnCard = report;
  ledgerUnread = true;
  const moved = Object.values(report.moved).reduce((sum, pallets) => sum + pallets, 0);
  state = { ...state, speed: 0, history: [{ day: state.day, type: 'shipment',
    title: 'Away work brought ' + moved + ' pallets to Crossroads', detail: report.blocks + ' five-minute batches. The operating day held.' },
    ...state.history].slice(0, 64) };
}

export function startDispatch(initial, options = {}) {
  session = options;
  state = { ...initial, speed: options.specimen ? initial.speed : 0 };
  sound = state.dispatchSound ?? true;
  forecast = forecastDay(state);
  current = allowedView(location.hash.slice(1)) ? location.hash.slice(1) : 'map';
  alertKey = null;
  laneId = null;
  donorId = roster(state, 'idle')[0]?.id ?? state.fleet[0].id;
  if (options.away?.blocks) registerReturn(options.away);
  last = Date.now();
  save(last);
  document.addEventListener('visibilitychange', () => (document.hidden ? suspend() : resume()));
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', resume);
  render();
  requestAnimationFrame(frame);
}
