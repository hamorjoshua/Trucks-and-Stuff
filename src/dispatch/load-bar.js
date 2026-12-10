import { mark } from './marks.js';
import { laneTarget } from './docket.js';

export function loadBar(lane, run, sourceName = '') {
  const unit = lane.cargo === 'beams' ? 'bm' : 'plt';
  const { feeder, target: order, gap: short } = laneTarget(lane, run);
  const unused = run.truckCapacity - run.quantity;
  // The order rule and the truck bodies share one scale, even when capacity
  // extends beyond the order or vacant truck space coexists with a shortfall.
  const scale = Math.max(order, run.truckCapacity, 1);
  const width = n => (100 * n / scale) + '%';
  const segments = run.trucks.filter(t => t.capacity > 0).map(t => {
    const label = `Truck ${t.id}: ${t.loaded} of ${t.capacity} ${unit}`;
    return `<span class="load-truck${t.loaded ? '' : ' empty'}" style="width:${width(t.capacity)}" title="${label}">
      <span class="load-ink" style="width:${100 * t.loaded / t.capacity}%"></span>
      <span class="load-label">${mark(t.type)}<b>${t.loaded}</b></span></span>`;
  }).join('');
  const uncovered = Math.max(0, order - run.truckCapacity);
  // Both sides of the load: what the far end ordered and what the sending end has on hand.
  const term = 'Ordered';
  const missing = feeder ? 'left behind' : 'short';
  return `<button class="load-chart${feeder ? ' feeder' : ''}" data-act="figure" data-key="Short" aria-label="Open load and shortfall details. Ordered ${run.remaining} ${unit}, on hand ${run.stock} ${unit}, due out ${run.quantity}, capacity ${run.truckCapacity}, ${missing} ${short}.">
    <span class="load-heading"><strong>${term} <b>${run.remaining} ${unit}</b> · On hand <b>${run.stock} ${unit}</b></strong><span>${short ? `<em class="short-flag">!</em> ${short} ${missing}` : (feeder ? 'All shipping' : 'Short 0')} ›</span></span>
    <span class="order-rule" aria-hidden="true">${run.quantity ? `<i class="order-shipped" style="width:${width(run.quantity)}"></i>` : ''}${short ? `<i class="order-missing" style="width:${width(short)}"></i>` : ''}</span>
    <span class="load-track" aria-hidden="true">${segments}${uncovered ? `<span class="load-gap" style="width:${width(uncovered)}"></span>` : ''}</span>
    <span class="load-caption"><span><i></i>${run.quantity} ${unit} due out</span>${unused ? `<span class="unused-key"><i></i>${unused} ${unit} unused</span>` : ''}</span>
  </button>`;
}
