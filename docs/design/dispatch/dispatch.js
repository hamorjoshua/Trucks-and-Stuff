import { engraving } from '../../../src/art.js';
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
} from '../../../src/sim.js';
import { overhaulTruck, wearKm, OVERHAUL_COST } from '../../../src/upkeep.js';
import { icon } from '../../../src/icons.js';
import { tendedPosting } from './posting.js';
import { atlas, marker, shortageAlert } from './map.js';
import woodcut from './assets/fairhaven.webp';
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

let state = tendedPosting();
let forecast = forecastDay(state);
let current = ['map', 'fleet', 'contract', 'controls', 'ledger'].includes(location.hash.slice(1))
  ? location.hash.slice(1)
  : 'map';
let laneId = 'cedar-lakeside';
let signed = null;
let donorId = roster(state, 'idle')[0]?.id ?? state.fleet[0].id;
let sound = true,
  details = null,
  elapsed = 0,
  last = performance.now();
let context;
const root = document.querySelector('#dispatch');
const dialog = document.querySelector('#panel');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const laneById = (id) => allLanes.find((l) => l.id === id);
const truckById = (id) => state.fleet.find((t) => t.id === Number(id));
const currentLane = () => laneById(laneId);
const ctl = (action, label, glyph, key, cls = '') => button(action, icon(glyph) + label, key, 'control ' + cls);
const line = (label, value) => `<div class="formline"><dt>${label}</dt><dd>${value}</dd></div>`;
const title = (kicker, heading) =>
  `<div class="paper-title"><div class="eyebrow">${kicker}</div><h1>${heading}</h1></div>`;
function laneSheet(l) {
  const run = forecast.lanes[l.id];
  const shortage = forecast.shortage.find((s) => s.nodeId === l.to && s.cargo === l.cargo);
  const spare = roster(state, 'idle').find((t) => truckPayload(t.type, l, forecast.weather, state.loadingDock) > 0);
  const gain = spare ? forecastDay(moveTruck(state, spare.id, l.id)).lanes[l.id].quantity - run.quantity : 0;
  const list = roster(state, l.id);
  const closed = run.blocked === 'closed';
  let outlook = 'Day ' + forecast.day + ' · ' + run.quantity + ' scheduled';
  if (shortage) outlook = short[l.to] + ' · ' + shortage.quantity + ' ' + l.cargo + ' short tomorrow';
  if (closed)
    outlook =
      'Road closed' + (shortage ? ' · ' + shortage.quantity + ' ' + l.cargo + ' short tomorrow' : ' tomorrow');
  return `<article class="lane-paper paper">
    <div class="docket-top"><span>${icon('route')} Lane docket</span>${closeButton('fold')}</div>
    <h2 tabindex="-1">${short[l.from] === 'Cedar' ? 'Cedar Farms' : short[l.from]} <i>→</i> ${short[l.to]}</h2>
    <div class="lane-kind">${engraving(l.cargo, 'cargo-plate')} ${cargoName[l.cargo]}<span>•</span>${l.km} km</div>
    <div class="lane-stats">${[
      ['Assigned', String(list.length)],
      ['Capacity', run.capacity + ' ' + (l.cargo === 'beams' ? 'bm' : 'plt')],
      ['Due out', run.quantity + ' ' + (l.cargo === 'beams' ? 'bm' : 'plt')],
    ]
      .map(([k, v]) => button('figure', `<small>${k}</small><b>${v}</b>`, k, 'figure'))
      .join('')}</div>
    <div class="outlook ${shortage || closed ? 'shortfall' : ''}">${icon(shortage || closed ? 'circle-alert' : 'check')}${outlook}</div>
    <div class="allocation">${spare ? `${truckArt(spare.type)}<div><b>No. ${no(spare.id)} · ${TRUCK_TYPES[spare.type].label}</b><small>Idle · +${gain} ${l.cargo === 'beams' ? 'beams' : 'pallets'}</small></div>${ctl('allocate', 'Assign', 'plus', spare.id, 'solid')}` : `<div><b>${list.length ? 'On lane · ' + list.map((t) => '№ ' + no(t.id)).join(', ') : 'No truck assigned'}</b></div>${ctl('lane-pick', 'Set roster', 'truck', l.id, 'solid')}`}</div>
  </article>`;
}
function mapScreen() {
  return `<main class="map-page ${laneId ? 'withdrawn' : ''}"><div class="atlas-title">${engraving('desk', 'mast-plate')}<h1>Freight atlas</h1><span>${Object.keys(state.nodes).length} stops</span></div>${atlas(state, forecast, laneId)}${laneId ? laneSheet(currentLane()) : ''}</main>`;
}
function fleetScreen() {
  const idle = roster(state, 'idle').length;
  return `<main class="fleet-page paper"><div class="fleet-mast">${title('Transport department', 'Fleet roster')}<div class="fleet-totals">${state.trucks} units <i>/</i> ${idle} idle</div>${truckArt('standard', 'hero-truck')}</div>
  <div class="tools">${button('workshop', engraving('workshop') + 'Workshop', '', 'control')}${button('buy', truckArt('refrigerated') + 'Purchases', '', 'control')}</div>
  <div class="roster-labels"><span>Unit</span><span>Lane / body</span><span>Odometer · km</span></div>
  <div class="roster">${state.fleet.map((t) => row(t, state)).join('')}</div></main>`;
}
function agreement() {
  const truck = truckById(signed?.truck ?? donorId);
  const available = !signed && state.cash >= FAIRHAVEN_COST;
  return `<main class="contract-page"><div class="tray-head">${engraving('correspondence', 'mast-plate')}<h1>Correspondence</h1><span>${signed ? 'Filed copy' : 'Incoming'}</span></div>
  <article class="letter paper"><div class="letter-ref"><span>Carrier agreement</span><span>Cedar / Fairhaven</span></div>
  <div class="letterhead"><img src="${woodcut}" alt=""><i class="postage" aria-hidden="true">${engraving('fairhaven')}</i><h2>Fairhaven Foods</h2><div class="small-rule"><i></i> Purchasing Office <i></i></div></div>
  <div class="salute"><span>To the carrier</span><span>Day ${signed?.day ?? state.day}</span></div>
  <p>We offer a standing route for fresh food from Cedar Farms. Deliveries shall run direct to Fairhaven, beginning the day after signature.</p>
  <dl class="terms">${line('Distance', '47 km')}${line('Opening cost', money(FAIRHAVEN_COST))}${line('Vehicle', signed ? 'No. ' + no(truck.id) + ' · ' + TRUCK_TYPES[truck.type].label : button('donor', 'No. ' + no(truck.id) + ' · ' + TRUCK_TYPES[truck.type].label + ' ' + icon('chevron-right'), '', 'entry-button', `aria-label="Change nominated truck ${truck.id}"`))}</dl>
  <div class="signatures"><div><b>A. Green</b><small>Buyer, Fairhaven Foods</small></div>${signed ? stamp(true, signed.day) : ''}</div>
  ${signed ? `<footer class="filed">${icon('check')} Carrier’s copy · opens Day ${signed.day + 1}</footer>` : `<footer class="sign-actions">${button('later', 'Leave in tray', '', 'quiet')}${stamp(false, state.day, !available)}</footer>`}
  </article></main>`;
}
function ledger() {
  const report = state.report;
  return `<main class="ledger-page paper">${title('Cash office', 'Day ledger')}${engraving('office', 'office-scene')}<div class="tape">${engraving('accounts', 'tape-machine')}<h2>Operating day ${state.day}</h2><dl>${line('Freight revenue', money(report.revenue))}${line('Fuel', money(-report.fuel))}${line('Depot & service', money(-report.service))}${line('Contract balance', money(report.contracts))}${line('Operating profit', money(report.profit))}${line('Cash on hand', money(state.cash))}</dl></div></main>`;
}
function samples() {
  const risk = { ...state.fleet[0], wear: 5500 },
    warn = { ...risk, wear: 4500 };
  return `<main class="standards paper">${title('Regional dispatch', 'Control sheet')}
   <section><h2>Atlas controls</h2><div class="sample-map">${shortageAlert(1, 'Lakeside')}${marker('crossroads', 'Crossroads Depot', 48, 36)}</div></section>
   <section><h2>Dispatch actions</h2><div class="sample-line">${ctl('allocate', 'Assign', 'plus', 9, 'solid')}${ctl('workshop', 'Workshop', 'wrench', '')}${button('none', 'Booked', '', 'control', 'disabled')}${closeButton('fold')}</div></section>
   <section><h2>Contract marks</h2><div class="sample-line">${stamp(false, state.day, Boolean(signed))}${stamp(true, 30)}</div></section>
   <section><h2>Truck entry &amp; condition</h2>${row(state.fleet[0], state)}<div class="sample-line conditions">${wear(state.fleet[0])}${wear(warn)}${wear(risk)}</div></section>
   <section><h2>Lane figures &amp; notices</h2><div class="sample-line">${button('short-note', '<small>Distance</small><b>113 km</b>', '', 'figure')}${button('alerts', icon('circle-alert') + ' 15 food short', '', 'control caution')}</div></section>
   <section><h2>Document entry</h2><dl class="terms">${line('Opening cost', money(FAIRHAVEN_COST))}${line('Nominated vehicle', button('donor', 'No. ' + no(donorId) + ' ' + icon('chevron-right'), '', 'entry-button'))}</dl></section></main>`;
}
function render() {
  const oldCash = root.querySelector('.cash b')?.textContent,
    oldDay = root.querySelector('.day b')?.textContent;
  root.innerHTML = `<div class="machine">${header(state, sound)}${{ map: mapScreen, contract: agreement, fleet: fleetScreen, ledger, controls: samples }[current]()}${nav(current)}</div>`;
  for (const [sel, old] of [
    ['.cash b', oldCash],
    ['.day b', oldDay],
  ]) {
    const el = root.querySelector(sel);
    if (old && el.textContent !== old) el.classList.add('rolled');
  }
  const roads = root.querySelector('.roads');
  if (roads) {
    roads.setCurrentTime(2 + elapsed / 1000);
    roads.pauseAnimations();
  }
}
function announce(message) {
  document.querySelector('#notice').textContent = message;
}
function update(next) {
  state = next;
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
  if (kind === 'town') {
    const lanes = activeLanes(state).filter((l) => l.from === key || l.to === key);
    const n = state.nodes[key],
      isMarket = ['lakeside', 'northmarket', 'fairhaven'].includes(key);
    const facts = isMarket
      ? line('Confidence', n.reputation + ' / 100')
      : Object.entries(n.stock)
          .map(([c, v]) => line(cargoName[c], v + ' plt'))
          .join('');
    return [
      names[key],
      `<div class="town-entry">${engraving(key)}<dl class="terms">${facts}</dl></div>${lanes.map((l) => pick('lane', l.id, short[l.from] + ' → ' + short[l.to], cargoName[l.cargo])).join('')}`,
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
      `<div class="picker-note">${TRUCK_TYPES[truck.type].label} · capacity per run</div>` +
        lanes
          .map((l) =>
            pick(
              'move',
              l.id,
              `${short[l.from]} → ${short[l.to]}<small>${cargoName[l.cargo]}</small>`,
              at === l.id
                ? 'On lane'
                : truckPayload(truck.type, l, forecast.weather, state.loadingDock) +
                    ' ' +
                    (l.cargo === 'beams' ? 'beam' : 'plt'),
              at === l.id,
            ),
          )
          .join('') +
        pick('move', 'idle', 'Idle reserve', at === 'idle' ? 'Assigned' : 'Park', at === 'idle'),
    ];
  }
  if (kind === 'donor' || kind === 'lane-pick')
    return [
      kind === 'donor' ? 'Nominate vehicle' : 'Assign vehicle',
      state.fleet
        .map((t) => {
          const at = laneById(truckLane(state, t.id)),
            l = kind === 'lane-pick' ? currentLane() : null;
          return pick(
            kind === 'donor' ? 'nominate' : 'allocate',
            t.id,
            `No. ${no(t.id)} · ${TRUCK_TYPES[t.type].label}<small>${at ? short[at.from] + ' → ' + short[at.to] : 'Idle reserve'}</small>`,
            l ? truckPayload(t.type, l, forecast.weather, state.loadingDock) + ' plt' : 'Select',
            l && (at === l || !truckPayload(t.type, l, forecast.weather, state.loadingDock)),
          );
        })
        .join(''),
    ];
  if (kind === 'workshop')
    return [
      'Workshop',
      `<p class="shop-note">${engraving('workshop')} Overhaul · one operating day in shop.</p>` +
        state.fleet
          .map((t) =>
            pick(
              'repair',
              t.id,
              `No. ${no(t.id)} · ${number(wearKm(t))} km wear`,
              t.shopDays ? 'Booked' : money(OVERHAUL_COST),
              !!t.shopDays || !wearKm(t) || state.cash < OVERHAUL_COST,
            ),
          )
          .join(''),
    ];
  if (kind === 'buy')
    return [
      'Purchases',
      Object.entries(TRUCK_TYPES)
        .map(([t, v]) =>
          pick('order', t, truckArt(t) + v.label + ' truck', money(truckPrice(state, t)), state.cash < truckPrice(state, t)),
        )
        .join('') +
        pick(
          'dock',
          '',
          'Loading dock',
          state.loadingDock ? 'Built' : money(LOADING_DOCK_COST),
          state.loadingDock || state.cash < LOADING_DOCK_COST,
        ),
    ];
  if (kind === 'rules')
    return [
      'Dispatch rules',
      '<p>Choose a lane on the atlas. A truck’s capacity depends on its body, cargo, weather and distance.</p><p>Choose a unit in Fleet to post it to another lane. A stamp signs the displayed agreement. Operating days last 18 seconds at 1×.</p>',
    ];
  if (kind === 'short-note') return ['Route distance', '<p>Cedar Farms to Lakeside is 113 km each way.</p>'];
  const l = currentLane(),
    run = forecast.lanes[l.id];
  return [
    key,
    key === 'Assigned'
      ? `<p>${
          run.assigned
            ? roster(state, l.id)
                .map((t) => 'No. ' + no(t.id) + ' · ' + TRUCK_TYPES[t.type].label)
                .join('<br>')
            : 'No trucks assigned to this lane.'
        }</p>`
      : `<p>Day ${forecast.day} · ${run.assigned} assigned, ${run.capacity} spaces available, ${run.quantity} due out. ${run.blocked === 'closed' ? 'The road is closed.' : ''}</p>`,
  ];
}
function openPanel(kind, key) {
  details = { kind, key, opener: document.activeElement };
  const [heading, body] = panelContent(kind, key);
  dialog.innerHTML = `<div class="modal-head"><h2 id="panel-title">${heading}</h2>${closeButton()}</div><div class="panel-body">${body}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('.panel-body').scrollTop = 0;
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
  if (a === 'close') {
    close();
    return;
  }
  if (['town', 'truck', 'lane-pick', 'workshop', 'buy', 'rules', 'figure', 'short-note', 'donor'].includes(a)) {
    openPanel(a, k);
    return;
  }
  close();
  switch (a) {
    case 'tab':
      visit(k);
      break;
    case 'cash':
      visit('ledger');
      break;
    case 'fold':
      laneId = null;
      visit('map');
      render();
      break;
    case 'alerts': {
      const gap = forecast.shortage[0];
      if (!gap) break;
      laneId = (
        activeLanes(state)
          .filter((l) => l.to === gap.nodeId && l.cargo === gap.cargo)
          .sort(
            (x, y) =>
              Number(forecast.lanes[x.id].blocked === 'closed') - Number(forecast.lanes[y.id].blocked === 'closed'),
          )[0] || activeLanes(state)[0]
      ).id;
      visit('map');
      render();
      break;
    }
    case 'lane':
      laneId = k;
      visit('map');
      render();
      root.querySelector('.lane-paper h2').focus({ preventScroll: true });
      break;
    case 'speed':
      state = { ...state, speed: Number(k) };
      last = performance.now();
      render();
      break;
    case 'step':
      elapsed = 0;
      update(advanceDay(state));
      announce('Day ' + state.day);
      break;
    case 'sound':
      sound = !sound;
      render();
      break;
    case 'nominate':
      donorId = Number(k);
      render();
      break;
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
    case 'later':
      visit('map');
      break;
    case 'sign': {
      const next = signFairhaven(state, truckLane(state, donorId), donorId);
      if (next !== state) {
        signed = { day: state.day, truck: donorId };
        noise();
        if (current === 'controls') visit('contract');
        update(next);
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
  const key =
    el.matches('.road-hit') && e.detail ? nearestRoad(el.ownerSVGElement, e.clientX, e.clientY) : el.dataset.key;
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
  details = null;
});
window.addEventListener('hashchange', () => {
  const to = location.hash.slice(1);
  if (['map', 'contract', 'fleet', 'ledger', 'controls'].includes(to) && to !== current) {
    close();
    current = to;
    render();
  }
});
function frame(now) {
  if (state.speed && !document.hidden) {
    elapsed += (now - last) * state.speed;
    if (elapsed >= DAY_MS) {
      elapsed %= DAY_MS;
      update(advanceDay(state));
    }
    if (!reduced.matches) root.querySelector('.roads')?.setCurrentTime(2 + elapsed / 1000);
  }
  last = now;
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => {
  last = performance.now();
});
render();
requestAnimationFrame(frame);
