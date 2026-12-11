import { CARGOS, CONDITIONS, iceSpaces, isDepot } from '../sim.js';

// What a lane is trying to move tomorrow. A town's route serves its order. A
// route into the depot has no order: it can only move what the supplier has,
// up to the room left in the depot, and empty depot space is no shortage.
export function laneTarget(lane, run) {
  const feeder = isDepot(lane.to);
  const target = feeder ? Math.min(run.remaining, run.stock) : run.remaining;
  return { feeder, target, gap: Math.max(0, target - run.quantity) };
}

export function docketLimit(lane, run) {
  if (run.blocked === 'closed') return 'road';
  if (run.quantity === run.remaining) return isDepot(lane.to) ? 'space' : 'order';
  if (isDepot(lane.to) && run.quantity === run.stock) return 'supplied';
  if (run.quantity === run.truckCapacity) return 'trucks';
  if (run.blocked === 'crew') return 'crew';
  return 'stock';
}

export function bottleneckText(lane, run, sourceName) {
  switch (docketLimit(lane, run)) {
    case 'road': return 'The road is closed tomorrow.';
    case 'space': return 'All available depot space for this cargo is booked.';
    case 'supplied': return `Everything ${sourceName} has ready is shipping. The depot has room for more, but nothing is short.`;
    case 'order': return 'The order is covered. There is no more freight ordered on this run.';
    case 'trucks': return 'This lane is short of truck space.' + (run.inShop ? ' A truck is in service.' : '');
    case 'crew': return 'The ' + sourceName + ' loading crew is at capacity.';
    case 'stock': return `There is too little ${lane.cargo} at ${sourceName} to load the available trucks.`;
  }
}

// A word or two on why this truck carries more or less than its body's usual
// load on this lane today.
export function loadNote(type, lane, weather, dock, chains = false) {
  if (!CARGOS[lane.cargo].stocked) return '';
  const parts = [];
  const ice = iceSpaces(type, lane, weather);
  if (ice) parts.push(`ice −${ice}${iceSpaces(type, lane, 'clear') ? ' on the long run' : ' in the heat'}`);
  if (CONDITIONS[weather]?.payloadLoss && !(chains && weather === 'snow')) parts.push(CONDITIONS[weather].name + ' −' + CONDITIONS[weather].payloadLoss);
  if (weather === 'rain') parts.push('rain −2');
  if (dock && isDepot(lane.from)) parts.push('dock +2');
  return parts.join(', ');
}

export function conditionsNote(lane, weather, dock) {
  const parts = [];
  const ice = iceSpaces('standard', lane, weather);
  if (ice) parts.push(`${iceSpaces('standard', lane, 'clear') > 0 ? 'Long-haul cooling' : CONDITIONS[weather].name}: ice takes ${ice} pallets per standard or flatbed truck. Refrigerated trucks need no ice.`);
  if (weather === 'rain' && CARGOS[lane.cargo].stocked) parts.push('Rain reduces capacity by 2 pallets per truck.');
  if (weather === 'fuel-spike') parts.push('The fuel spike increases fuel cost by 35%.');
  if (dock && isDepot(lane.from) && CARGOS[lane.cargo].stocked) parts.push('The loading dock increases outbound truck capacity.');
  return parts.join(' ') || `${CONDITIONS[weather].name}. No weather adjustment to truck capacity.`;
}
