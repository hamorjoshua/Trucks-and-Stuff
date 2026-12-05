import { CONDITIONS, iceSpaces } from '../sim.js';

export function docketLimit(lane, run) {
  if (run.blocked === 'closed') return 'road';
  if (run.quantity === run.remaining) return lane.to === 'crossroads' ? 'space' : 'order';
  if (run.quantity === run.truckCapacity) return 'trucks';
  if (run.blocked === 'crew') return 'crew';
  return 'stock';
}

export function bottleneckText(lane, run, sourceName) {
  switch (docketLimit(lane, run)) {
    case 'road': return 'The road is closed tomorrow.';
    case 'space': return 'All available depot space for this cargo is booked.';
    case 'order': return 'The order is covered. There is no more freight ordered on this run.';
    case 'trucks': return 'This lane is short of truck space.' + (run.inShop ? ' A truck is in service.' : '');
    case 'crew': return 'The Crossroads loading crew is at capacity.';
    case 'stock': return `There is too little ${lane.cargo} at ${sourceName} to load the available trucks.`;
  }
}

// A word or two on why this truck carries more or less than its body's usual
// load on this lane today.
export function loadNote(type, lane, weather, dock) {
  if (lane.cargo === 'beams') return '';
  const parts = [];
  const ice = iceSpaces(type, lane, weather);
  if (ice) parts.push(`ice −${ice}${iceSpaces(type, lane, 'clear') ? ' on the long run' : ' in the heat'}`);
  if (weather === 'rain') parts.push('rain −2');
  if (dock && lane.from === 'crossroads') parts.push('dock +2');
  return parts.join(', ');
}

export function conditionsNote(lane, weather, dock) {
  const parts = [];
  const ice = iceSpaces('standard', lane, weather);
  if (ice) parts.push(`${iceSpaces('standard', lane, 'clear') > 0 ? 'Long-haul cooling' : CONDITIONS[weather].name}: ice takes ${ice} pallets per standard or flatbed truck. Refrigerated trucks need no ice.`);
  if (weather === 'rain' && lane.cargo !== 'beams') parts.push('Rain reduces capacity by 2 pallets per truck.');
  if (weather === 'fuel-spike') parts.push('The fuel spike increases fuel cost by 35%.');
  if (dock && lane.from === 'crossroads' && lane.cargo !== 'beams') parts.push('The loading dock increases outbound truck capacity.');
  return parts.join(' ') || `${CONDITIONS[weather].name}. No weather adjustment to truck capacity.`;
}
