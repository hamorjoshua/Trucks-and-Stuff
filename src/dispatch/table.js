import {
  activeLanes, allLanes, CEDAR_ORDER, firstCedarPickup, LOADING_DOCK_COST, RELIEF_PRICE,
  reliefLot, TRUCK_TYPES, truckLane, truckPayload, truckPrice,
} from '../sim.js';
import { OVERHAUL_COST, wearKm } from '../upkeep.js';
import { applyDispatchChange, dispatchLens, draftStakes } from './planning.js';
import { loadNote } from './docket.js';
import { mark } from './marks.js';
import { button, closeButton, money, names, no, number, short } from './paper.js';

export const routeName = id => {
  const lane = allLanes.find(candidate => candidate.id === id);
  return lane ? short[lane.from] + ' → ' + short[lane.to] : 'Reserve';
};
const signed = (value, format) => value > 0 ? '+' + format(value) : format(value);

export function lensFigures(before, after, days = 2) {
  return `<dl class="lens-figures"><div><dt>Delivered · ${days} days</dt>
    <dd>${number(after.delivered)} pallets <small>${signed(after.delivered - before.delivered, number)}</small></dd>
    <span>Tomorrow ${after.tomorrow.delivered}</span></div>
    <div><dt>Operating profit · ${days} days</dt>
    <dd>${money(after.profit)} <small>${signed(after.profit - before.profit, money)}</small></dd>
    <span>Tomorrow ${money(after.tomorrow.profit)}</span></div></dl>`;
}

export function changeLabel(change, draft) {
  const { type, truck, lane, body, offer } = change;
  const reference = truck < 0 ? draft.purchased.get(truck) : truck;
  const unit = reference ? 'No. ' + no(reference) : 'New truck';
  switch (type) {
    case 'move': return unit + ' to ' + routeName(lane);
    case 'priority': return lane ? 'First dispatch · ' + routeName(lane) : 'Clear first dispatch';
    case 'overhaul': return 'Overhaul ' + unit;
    case 'purchase': return 'Buy ' + TRUCK_TYPES[body].label + ' truck';
    case 'dock': return 'Build the loading dock';
    case 'relief': return 'Buy the wholesale food lot';
    case 'contract': return 'Accept the freight booking';
    case 'opening': return 'Open ' + names[offer] + ' with ' + unit;
    case 'cover': return 'First vehicle released for service · ' + routeName(lane);
    case 'pickup': return 'First Cedar pickup · ' + routeName(lane);
  }
}

const unitName = truck => mark(truck.type) + ' No. ' + no(truck.id) + ' ' + TRUCK_TYPES[truck.type].label;
const routeDetails = lane => `<span class="cargo-pattern ${lane.cargo}"></span>${routeName(lane.id)}<small>${lane.cargo} · ${lane.km} km</small>`;

function selector(action, label, entries, selected) {
  return `<label>${label}<select data-select="${action}">${entries.map(([id, text]) =>
    `<option value="${id}" ${String(id) === String(selected) ? 'selected' : ''}>${text}</option>`).join('')}</select></label>`;
}

function optionRow(option, baseline) {
  const { change, label, load, note, lens, after, source } = option;
  const donor = source && source !== 'idle' ? baseline.report.lanes[source]?.quantity - lens.report.lanes[source]?.quantity : 0;
  const stakes = draftStakes(option.state, after).map(flag => flag.label + ' · ' + flag.status);
  const details = [note, source && source !== 'idle' ? routeName(source) + (donor > 0 ? ' loses ' + donor + ' tomorrow' : ' keeps its load') : '', ...stakes].filter(Boolean);
  return button('stage', optionContent(label, load, lens, baseline, details), JSON.stringify(change), 'plan-option');
}

function optionContent(label, load, lens, baseline, details) {
  return `<span>${label}</span><b>${load}</b><b>${signed(lens.delivered - baseline.delivered, number)}</b>
    <b>${signed(lens.profit - baseline.profit, money)}</b>${details.length ? `<small>${details.join(' · ')}</small>` : ''}`;
}

function rankedMoves(state, lens, laneId, truckId) {
  const active = activeLanes(state);
  const lanes = laneId ? active.filter(lane => lane.id === laneId) : active;
  const trucks = truckId ? state.fleet.filter(truck => truck.id === truckId) : state.fleet;
  return trucks.flatMap(truck => {
    const source = truckLane(state, truck.id);
    return [...lanes, ...(!laneId ? [{ id: 'idle' }] : [])].flatMap(lane => {
      if (source === lane.id) return [];
      const capacity = lane.id === 'idle' ? 0 : truckPayload(truck.type, lane, lens.report.weather, state.loadingDock);
      if (lane.id !== 'idle' && !capacity) return [];
      const change = { type: 'move', truck: truck.id, lane: lane.id };
      const after = applyDispatchChange(state, change);
      const proposed = dispatchLens(after);
      const run = proposed.report.lanes[lane.id];
      const loaded = run?.trucks.find(unit => unit.id === truck.id)?.loaded ?? 0;
      return [{
        change, source, state, after, lens: proposed, label: laneId ? unitName(truck) : lane.id === 'idle' ? 'Park in reserve' : routeDetails(lane),
        load: lane.id === 'idle' ? '—' : loaded + '/' + capacity,
        note: lane.id === 'idle' ? '' : [loadNote(truck.type, lane, lens.report.weather, state.loadingDock), run.blocked === 'closed' ? 'Road closed' : truck.shopDays ? 'In shop' : ''].filter(Boolean).join(' · '),
      }];
    });
  }).sort((a, b) => b.lens.delivered - a.lens.delivered || b.lens.profit - a.lens.profit);
}

function stagingButton(state, lens, change, label, extra = '') {
  const after = applyDispatchChange(state, change);
  const disabled = after === state;
  const proposed = disabled ? lens : dispatchLens(after);
  const cost = state.cash - after.cash;
  const details = extra ? [extra] : [];
  if (disabled) details.push('Unavailable with this draft');
  return button('stage', optionContent(label, cost ? money(cost) : '—', proposed, lens, details),
    JSON.stringify(change), 'plan-option', disabled ? 'disabled' : '');
}

export function planningTable(base, draft, planner) {
  const state = draft.state;
  const baseline = dispatchLens(base);
  const lens = dispatchLens(state);
  const tabs = [['lanes', 'By lane'], ['trucks', 'By truck'], ['priority', 'Dispatch order'], ['shop', 'Workshop'], ['purchases', 'Purchases']];
  const active = activeLanes(state);
  const lane = active.find(candidate => candidate.id === planner.lane) ?? active[0];
  const truck = state.fleet.find(candidate => candidate.id === planner.truck) ?? state.fleet[0];
  const mode = planner.mode;
  let body;
  if (mode === 'lanes' || mode === 'trucks') {
    const select = mode === 'lanes'
      ? selector('plan-lane', 'Route', active.map(route => [route.id, routeName(route.id) + ' · ' + route.cargo]), lane.id)
      : selector('plan-truck', 'Vehicle', state.fleet.map(unit => [unit.id, 'No. ' + no(unit.id) + ' ' + TRUCK_TYPES[unit.type].label]), truck.id);
    const moves = mode === 'lanes' ? rankedMoves(state, lens, lane.id) : rankedMoves(state, lens, null, truck.id);
    body = `${select}<p class="table-note">Ranked by delivered pallets, then operating profit.</p>
      <div class="plan-columns"><span>Option</span><span>Load</span><span>Delivered</span><span>Profit</span></div>
      ${moves.map(option => optionRow(option, lens)).join('') || '<p>No compatible moves for this route.</p>'}
      ${mode === 'trucks' ? `<p class="table-note">Lifetime distance ${number(truck.odometer ?? wearKm(truck))} km</p>` : ''}`;
  } else {
    body = '<div class="plan-columns"><span>Option</span><span>Cost</span><span>Delivered</span><span>Profit</span></div>';
    if (mode === 'priority') {
      body += [null, ...active.map(route => route.id)].map(id =>
        stagingButton(state, lens, { type: 'priority', lane: id }, id ? routeName(id) : 'Clear first dispatch',
          id === state.priority ? 'Already first' : '')).join('');
      if (state.nodes.fairhaven) {
        body += '<h3>Cedar pickup order</h3>' + CEDAR_ORDER.map(id => stagingButton(state, lens,
          { type: 'pickup', lane: id }, routeName(id), id === firstCedarPickup(state) ? 'Already first' : 'Load first at Cedar')).join('');
      }
    } else if (mode === 'shop') {
      body += state.fleet.map(unit => stagingButton(state, lens, { type: 'overhaul', truck: unit.id }, unitName(unit),
        unit.shopDays ? unit.shopJob + ' · ' + unit.shopDays + 'd' : number(wearKm(unit)) + ' km wear · one day in shop · ' + money(OVERHAUL_COST))).join('');
    } else {
      body += Object.entries(TRUCK_TYPES).map(([type, descriptor]) => {
        const change = { type: 'purchase', body: type };
        const bought = applyDispatchChange(state, change);
        const best = bought === state ? null : rankedMoves(bought, dispatchLens(bought), null, bought.fleet.at(-1).id)[0];
        const outlook = best ? ' · Best route ' + routeName(best.change.lane) + ' · ' +
          signed(best.lens.delivered - lens.delivered, number) + ' pallets / ' +
          signed(best.lens.profit - lens.profit, money) + ' over two days' : '';
        return stagingButton(state, lens, change, mark(type) + ' ' + descriptor.label,
          `${money(truckPrice(state, type))} · Food ${descriptor.food} / materials ${descriptor.materials} / beams ${descriptor.beams}. Adds a reserve unit${outlook}.`);
      }).join('');
      const dock = applyDispatchChange(state, { type: 'dock' });
      body += stagingButton(state, lens, { type: 'dock' }, 'Crossroads loading dock',
        state.loadingDock ? 'Built' : money(LOADING_DOCK_COST) + ' · +2 outbound per truck' +
        (dock === state ? '' : ' · 7-day profit ' + signed(dispatchLens(dock, 7).profit - dispatchLens(state, 7).profit, money)));
      if (reliefLot(state)) body += stagingButton(state, lens, { type: 'relief' }, 'Wholesale food lot', reliefLot(state) + ' pallets · ' + money(reliefLot(state) * RELIEF_PRICE));
    }
  }
  const flags = draftStakes(base, state);
  const longView = planner.changes.some(change => ['opening', 'dock', 'purchase'].includes(change.type));
  const investment = longView ? lensFigures(dispatchLens(base, 7), dispatchLens(state, 7), 7) : '';
  const count = planner.changes.length;
  const footer = draft.rejected.length ? 'Resolve unavailable changes' : draft.cost ? 'Commit · ' + money(draft.cost) : 'Commit plan';
  return `<section class="planning-table" aria-label="Planning table"><header><h2>Planning table</h2><span>${count ? count + ' staged' : 'Day ' + baseline.report.day + ' draft'}</span>
    ${closeButton('plan-close')}</header>
    <div class="plan-body">
      ${lensFigures(baseline, lens)}${investment}
      ${flags.length ? `<ul class="stakes">${flags.map(flag => `<li>${short[flag.node] ?? ''} ${flag.label} · ${flag.status}</li>`).join('')}</ul>` : ''}
      <nav aria-label="Planning options">${tabs.map(([key, label]) => button('plan-mode', label, key, 'plan-tab', `aria-pressed="${mode === key}"`)).join('')}</nav>
      ${body}
      <h3>Staged changes</h3>
      ${count ? `<ol class="draft-changes">${planner.changes.map((change, index) => `<li data-row="${index}">${changeLabel(change, draft)}
        ${draft.rejected.includes(index) ? '<strong> · Unavailable</strong>' : ''}
        ${button('plan-remove', 'Remove', index, 'quiet', `aria-label="Remove change ${index + 1}"`)}</li>`).join('')}</ol>` : '<p class="table-note">Nothing staged. Choose an option above to preview it.</p>'}
    </div>
    <footer>${button('plan-undo', 'Undo', '', 'quiet', planner.past.length ? '' : 'disabled')}
      ${button('plan-redo', 'Redo', '', 'quiet', planner.future.length ? '' : 'disabled')}
      ${button('plan-step', 'Commit &amp; step' + (draft.cost ? ' · ' + money(draft.cost) : ''), '', 'control', count && !draft.rejected.length ? '' : 'disabled')}
      ${button('plan-commit', footer, '', 'control solid', count && !draft.rejected.length ? '' : 'disabled')}</footer></section>`;
}
