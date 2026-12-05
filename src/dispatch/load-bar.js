import { mark } from './marks.js';

export function loadBar(lane, run) {
  const unit = lane.cargo === 'beams' ? 'bm' : 'plt';
  const order = run.remaining;
  const short = order - run.quantity;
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
  const term = lane.to === 'crossroads' ? 'Depot space' : 'Order';
  return `<button class="load-chart" data-act="figure" data-key="Short" aria-label="Open load and shortfall details. ${term} ${order} ${unit}, due out ${run.quantity}, capacity ${run.truckCapacity}, short ${short}.">
    <span class="load-heading"><strong>${term} <b>${order} ${unit}</b></strong><span>${short ? `<em class="short-flag">!</em> ${short} short` : 'Short 0'} ›</span></span>
    <span class="order-rule" aria-hidden="true">${run.quantity ? `<i class="order-shipped" style="width:${width(run.quantity)}"></i>` : ''}${short ? `<i class="order-missing" style="width:${width(short)}"></i>` : ''}</span>
    <span class="load-track" aria-hidden="true">${segments}${uncovered ? `<span class="load-gap" style="width:${width(uncovered)}"></span>` : ''}</span>
    <span class="load-caption"><span><i></i>${run.quantity} ${unit} due out</span>${unused ? `<span class="unused-key"><i></i>${unused} ${unit} unused</span>` : ''}</span>
  </button>`;
}
