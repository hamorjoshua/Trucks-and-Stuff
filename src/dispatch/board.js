import { FAIRHAVEN_COST, FAIRHAVEN_DAY, DEPOT_LIMIT, activeLanes, networkNotices, DISRUPTIONS } from '../sim.js';
import { SITES, MILL_TARGET, REGIONAL_TARGET, CONFIDENCE_TARGET } from '../growth.js';
import { daysUntilTransfer } from '../rival.js';
import { docketLimit, laneTarget } from './docket.js';
import { button, short, money, names, cargoName } from './paper.js';
import { icon } from '../icons.js';

const ratio = (value, max) => Math.max(0, Math.min(100, value / Math.max(1, max) * 100));
export const gauge = (value, max, added = 0) =>
  `<span class="dispatch-gauge" aria-hidden="true"><span style="width:${ratio(value, max)}%"></span><i style="width:${ratio(Math.min(added, Math.max(0, max - value)), max)}%"></i></span>`;

export function goals(state) {
  const growth = state.growth;
  return [
    { id: 'fairhaven', bars: state.day < FAIRHAVEN_DAY ? [['Days to offer', state.day, FAIRHAVEN_DAY]] :
      [['Cash for opening', state.cash, FAIRHAVEN_COST]], ready: state.day >= FAIRHAVEN_DAY },
    { id: 'quarry', bars: [['Steelworks collections', growth?.mill ?? 0, MILL_TARGET],
      ['Lakeside service days in the last seven', growth?.lakeService ?? 0, 3]], ready: Boolean(growth?.offers.quarry) },
    { id: 'westbank', bars: [['Regional materials delivered', growth?.regional ?? 0, REGIONAL_TARGET],
      ['Lakeside confidence', state.nodes.lakeside.reputation, CONFIDENCE_TARGET]],
      ready: Boolean(growth?.offers.westbank), samples: growth?.samples },
  ].filter(goal => !state.nodes[goal.id]);
}

export function goalProgress(goal) {
  return Math.min(...goal.bars.map(([, value, max]) => ratio(value, max)));
}

export function goalCards(state) {
  return goals(state).map(goal => `<article class="dispatch-goal" data-row="${goal.id}">
    <h3>${names[goal.id]}</h3>
    ${goal.bars.map(([label, value, max]) => `<div>${label} <strong>${value} / ${max}</strong>${gauge(value, max)}</div>`).join('')}
    ${goal.id === 'westbank' && goal.ready ? `<p>Tideway samples ${goal.samples ?? 0} / 3</p>` : ''}
    ${goal.ready ? button('read', 'Review offer', goal.id, 'quiet') : ''}</article>`).join('');
}

const riskClass = status => status.toLowerCase().replaceAll(' ', '-');
export function contractCard(order, day) {
  return button('read', `<b>${short[order.nodeId]} · ${cargoName[order.cargo]}</b>
    <span>${order.delivered} / ${order.quantity} pallets · due in ${Math.max(0, order.dueDay - day)}d</span>
    ${gauge(order.delivered, order.quantity)}<span>${order.status} · ${money(order.reward)} bonus / ${money(order.penalty)} penalty</span>`,
    order.id, 'dispatch-contract ' + riskClass(order.status));
}

export function commitmentsStrip(state, orders, transfers) {
  const next = goals(state)[0];
  const items = [
    ...orders.map(order => button('read',
      `${short[order.nodeId]} ${order.cargo} · ${order.quantity - order.delivered} left · ${order.dueDay - state.day}d`,
      order.id, 'commitment ' + riskClass(order.status))),
    ...transfers.map(route => button('town',
      `${short[route.market]} ${route.cargo} · Tideway in ${route.days}d`, route.market, 'commitment will-miss')),
    ...(next ? [button('goal', `${short[next.id]} · ${next.ready ? 'Offer ready' : Math.round(goalProgress(next)) + '% toward opening'}`, next.id, 'commitment')] : []),
  ];
  return items.length ? `<div class="commitments" aria-label="Commitments">${items.join('')}</div>` : '';
}

export function depotFacts(state, report) {
  const depot = state.nodes.crossroads.stock;
  const preview = report.depot;
  return ['food', 'materials'].map(cargo => {
    const inbound = preview.inbound[cargo];
    return `<span class="plaque-row"><span>${cargo === 'food' ? 'Food' : 'Materials'}</span>
      <strong>${depot[cargo]}/${DEPOT_LIMIT[cargo]}${inbound ? ' +' + inbound : ''}</strong>
      ${gauge(preview.remainingStock[cargo], DEPOT_LIMIT[cargo], inbound)}</span>`;
  }).join('') +
    `<span class="plaque-row"><span>Crew${state.loadingDock ? ' · Dock +2' : ''}</span>
      <strong>${preview.loaded}${preview.loadingLimit === null ? ' out' : '/' + preview.loadingLimit}</strong>
      ${preview.loadingLimit === null ? '' : gauge(preview.loaded, preview.loadingLimit)}</span>`;
}

const causeIcons = { capacity: 'truck', stock: 'boxes', crew: 'warehouse', closed: 'circle-alert' };
export function marketCause(state, report, market, cargo) {
  const routes = activeLanes(state).filter(lane => lane.to === market && lane.cargo === cargo);
  const limits = routes.filter(lane => laneTarget(lane, report.lanes[lane.id]).gap > 0)
    .map(lane => ({ road: 'closed', trucks: 'capacity' })[docketLimit(lane, report.lanes[lane.id])] ?? docketLimit(lane, report.lanes[lane.id]));
  const cause = ['crew', 'stock', 'capacity', 'closed'].find(value => limits.includes(value));
  return cause || (routes.every(lane => report.lanes[lane.id].blocked === 'closed') ? 'closed' : 'capacity');
}

export function streak(state, route) {
  const account = state.nodes[route.market]?.tideway?.[route.cargo];
  if (!account) return null;
  if (account.full) return { value: account.full, target: account.opening ? 3 : 5, action: 'reclaim' };
  const left = daysUntilTransfer(state, route);
  return account.misses && left !== null ? { value: account.misses, target: account.misses + left, action: 'transfer' } : null;
}

export function streakPips(record) {
  return record ? `<span class="streak-pips" aria-label="${record.action}: ${record.value} of ${record.target} days">
    ${Array.from({length: record.target}, (_, index) => `<i class="${index < record.value ? 'filled' : ''}"></i>`).join('')}</span>` : '';
}

export function marketFacts(state, report, market, orders) {
  const demand = report.demand[market];
  const deliveries = report.marketDeliveries[market];
  const rows = Object.entries(demand).flatMap(([cargo, due]) => {
    const rival = report.rival?.routes.find(route => route.market === market && route.cargo === cargo);
    if (!due && !rival?.booked) return [];
    const load = Math.min(due, deliveries[cargo]);
    const gap = due - load;
    const cause = gap ? marketCause(state, report, market, cargo) : '';
    const explanation = { crew: 'Crew limit', stock: 'Stock limit', capacity: 'Truck space', closed: 'Road closed' }[cause];
    return [`<span class="plaque-row ${gap ? 'short' : ''}"><span>${cargo === 'food' ? 'Food' : 'Materials'}</span>
      <strong>${gap ? `<span title="${explanation}" aria-label="${explanation}">${icon(causeIcons[cause])}</span> −${gap}` : load + '/' + due}</strong>
      ${gauge(load, due + (rival?.booked ?? 0), rival?.delivered)}
      ${rival?.booked ? `<small>Tideway ${rival.delivered}/${rival.booked}${rival.trial ? ' · Trial' : ''}</small>` : ''}
      ${rival ? streakPips(streak(state, rival)) : ''}</span>`];
  });
  const beams = report.beams[market];
  if (beams?.ordered) rows.push(`<span class="plaque-row"><span>${icon('beam')} Beams</span><strong>${beams.delivered}/${beams.ordered}</strong></span>`);
  const contracts = orders.filter(order => order.nodeId === market);
  if (contracts.length) rows.push(`<span class="plaque-row contract-days"><span>Due</span><strong>${contracts.map(order => (order.dueDay - state.day) + 'd').join(' / ')}</strong></span>`);
  return rows.join('');
}

export function supplierFacts(state, report, id) {
  const cargo = id === 'cedar' ? 'food' : 'materials';
  const notice = networkNotices({ disruptions: report.disruptions }).find(n => {
    const info = DISRUPTIONS[n.kind];
    return n.start <= report.day && info.supplier === id;
  });
  return `<span class="plaque-row"><span>Stock ready</span><strong>${state.nodes[id].stock[cargo]}</strong></span>` +
    (notice ? '<span class="plaque-note">Supply notice</span>' : '');
}
