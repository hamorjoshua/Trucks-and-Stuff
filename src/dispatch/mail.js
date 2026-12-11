import { decisionLens } from './planning.js';
import {
  REGIONS,
  FAIRHAVEN_COST,
  FAIRHAVEN_DAY,
  TRUCK_TYPES,
  allLanes,
  forecastDay,
  acceptContract,
  contractPallets,
  truckLane,
  reliefLot,
  RELIEF_PRICE,
  buyReliefFood,
} from '../sim.js';
import { SITES, siteOpen } from '../growth.js';
import { icon } from '../icons.js';
import { button, cargoName, money, names, no, short } from './paper.js';
const billboards = import.meta.glob('../art/billboards/*.webp', { eager: true, import: 'default' });
const headlines = {
  'region-north': 'Northern Freight Commission',
  'region-front': 'Office of Transport',
  garrison: 'Fort Ash Quartermaster',
  'spring-pass': 'Spring Pass Authority',
  'ridge-dump': 'Forward Supply Command',
  fairhaven: 'Fresh from Cedar Farms',
  northmarket: 'Market day, every day',
  lakeside: 'Trade by the water',
  quarry: 'Cut from solid stone',
  westbank: 'For the building trade',
  relief: 'By the crate or carload',
};

export const line = (label, value) => `<div class="formline"><dt>${label}</dt><dd>${value}</dd></div>`;
const status = { active: 'In force', completed: 'Fulfilled', failed: 'Missed deadline' };
const orderTitle = (order) =>
  order.nodeId === 'garrison' ? 'Convoy requisition' : order.kind === 'rush'
    ? 'Bridge crew booking'
    : order.kind === 'surplus'
      ? 'Lakeside fair'
      : cargoName[order.cargo] + ' order';

export function mail(state) {
  const orders = [...state.offers, ...state.contracts].map((order) => ({
    id: order.id,
    title: names[order.nodeId],
    note: status[order.status] ?? orderTitle(order),
    order,
  }));
  const files = REGIONS.filter(r => state.regionOffers?.[r.id] && !state.nodes[r.nodes[0].id])
    .map(region => ({ id: 'region-' + region.id, title: region.name, note: 'Territory invitation', region }));
  if (state.day >= FAIRHAVEN_DAY || state.nodes.fairhaven)
    files.push({
      id: 'fairhaven',
      title: 'Fairhaven Foods',
      note: state.nodes.fairhaven ? 'Filed agreement' : 'Carrier agreement',
    });
  for (const [id, site] of Object.entries(SITES)) {
    if (!siteOpen(state, id) && state.growth?.offers[id])
      files.push({ id, title: site.letter?.sender ?? site.node?.name ?? site.name, note: site.letter?.note ?? 'Route invitation' });
  }
  if (reliefLot(state)) files.push({ id: 'relief', title: 'Crossroads Wholesale', note: 'Emergency food lot' });
  return [
    ...files.filter((f) => f.note !== 'Filed agreement'),
    ...orders,
    ...files.filter((f) => f.note === 'Filed agreement'),
  ];
}

function vehicle(state, id) {
  const t = state.fleet.find((t) => t.id === id);
  const lane = allLanes.find((l) => l.id === truckLane(state, id));
  return (
    button(
      'donor',
      `No. ${no(id)} · ${TRUCK_TYPES[t.type].label} ${icon('chevron-right')}`,
      '',
      'entry-button',
      `aria-label="Change nominated truck ${id}, ${lane ? short[lane.from] + ' to ' + short[lane.to] : 'idle'}"`,
    ) +
    `<small class="donor-origin">${lane ? short[lane.from] + ' → ' + short[lane.to] : 'Idle reserve'}</small>`
  );
}
function letter(ref, sender, address, body, fields, footer, business) {
  const art = billboards[`../art/billboards/${business}.webp`];
  const heading = art
    ? `<h2 class="billboard"><img src="${art}" alt="${sender}"></h2><span class="sr-only">${headlines[business]}</span>`
    : `<h2>${sender}</h2>`;
  return `<article class="letter paper"><div class="letter-ref"><span>${ref}</span><span>${address}</span></div>
    <div class="letterhead">${heading}</div>${body}
    <dl class="terms">${fields}</dl>${footer}</article>`;
}
function regional(state, file, donor, first) {
  const fair = file.id === 'fairhaven';
  const site = SITES[file.id];
  const cost = fair ? FAIRHAVEN_COST : site.cost;
  const signed = fair && state.nodes.fairhaven;
  const record = state.fairhavenAgreement;
  const day = record?.day ?? state.history.find((e) => e.title === 'Fairhaven Foods signs with Cedar')?.day;
  const from = fair ? 'Cedar' : short[site.lane.from];
  const descriptor = signed ? 'Filed copy' : 'Carrier agreement';
  const content = fair
    ? 'We offer a standing route for fresh food from Cedar Farms. Deliveries shall run direct to Fairhaven, beginning the day after signature.'
    : site.terms;
  const nominated = signed ? (record ? 'No. ' + no(record.truck) : 'See lane roster') : vehicle(state, donor);
  const fields =
    line('Distance', (fair ? 47 : site.lane.km) + ' km') +
    line('Opening cost', money(cost)) +
    line('Vehicle', nominated);
  const priority = !fair
    ? button(
        'first',
        (first ? '✓ ' : '') + 'Give new lane first dispatch',
        '',
        'quiet',
        `aria-pressed="${first}"`,
      )
    : '';
  const signature = fair ? '<div><b>A. Green</b><small>Buyer, Fairhaven Foods</small></div>' : '';
  const impression = signed
    ? `<div class="impression" role="status"><b>Accepted</b><span>${day ? 'Dispatch · Day ' + day : 'Standing agreement'}</span></div>`
    : '';
  const foot =
    `${priority}<div class="signatures">${signature}${impression}</div>` +
    (signed
      ? `<footer class="filed">${icon('check')} Carrier’s copy${day ? ' · opens Day ' + (day + 1) : ''}</footer>`
      : `<footer class="sign-actions">${button('comparison', '7-day outlook', '', 'quiet')}${button(fair ? 'sign' : 'open-site', 'Sign · '+money(cost), file.id, 'stamp', state.cash < cost ? 'disabled' : '')}</footer>`);
  return letter(
    descriptor,
    file.title,
    from + ' / ' + short[fair ? file.id : site.node?.id ?? site.lane.to],
    `<div class="salute"><span>To the carrier</span><span>Day ${signed ? (day ?? '—') : state.day}</span></div><p>${content}</p>`,
    fields,
    foot,
    file.id,
  );
}
function booking(state, order) {
  const open = order.status === 'open';
  const rush = order.kind === 'rush',
    surplus = order.kind === 'surplus';
  const term = rush
    ? 'Carry the full consignment on any one operating day by the deadline.'
    : surplus
      ? 'Fill Lakeside’s regular food order first. Only the extra fair deliveries count toward this booking.'
      : 'Deliver the stated quantity by the due day to earn the completion bonus.';
  const plan = open ? acceptContract(state, order.id) : state;
  const due = contractPallets(forecastDay(plan), order);
  const lane = order.nodeId === 'garrison' ? 'dump-east-garrison-ammunition' : surplus ? 'cedar-lakeside' : 'crossroads-' + order.nodeId + '-' + order.cargo;
  const base=decisionLens(state), candidate=decisionLens(plan);
  // Wait against accept, two days out, as a small table: the accept column is the one in bold.
  const dp=candidate.pallets-base.pallets, dprof=candidate.profit-base.profit;
  const compare = open ? `<table class="compare"><thead><tr><th>Two-day projection</th><th>Wait</th><th>Accept</th><th>Δ</th></tr></thead><tbody>
    <tr><td>Pallets delivered</td><td>${base.pallets}</td><td><b>${candidate.pallets}</b></td><td class="${dp>=0?'pos':'neg'}">${dp>0?'+':''}${dp} plt</td></tr>
    <tr><td>Operating profit</td><td>${money(base.profit)}</td><td><b>${money(candidate.profit)}</b></td><td class="${dprof>=0?'pos':'neg'}">${dprof>0?'+':''}${money(dprof)}</td></tr></tbody></table>` : '';
  const fields =
    line(rush ? 'One-day target' : 'Order', order.quantity + ' pallets') +
    line('Due by', 'Day ' + order.dueDay) +
    line('Completion bonus', money(order.reward)) +
    line('Missed deadline', money(-order.penalty)) +
    line(
      open ? 'Offer expires' : 'Delivered',
      open ? 'Day ' + order.expiresDay : (order.delivered ?? 0) + ' / ' + order.quantity,
    );
  const foot = `<footer class="sign-actions${state.lanes[lane] && open ? ' pair' : ''}">${state.lanes[lane] ? button('route', 'Review route', lane, 'quiet') : ''}${open ? button('accept', 'Accept', order.id, 'stamp') : `<strong class="status-mark">${status[order.status]}</strong>`}</footer>`;
  return letter(
    orderTitle(order),
    names[order.nodeId],
    'Freight booking',
    `<p>${term}</p>${open || order.status === 'active' ? `<p class="forecast-note">Tomorrow · ${due} ${surplus ? 'extra ' : ''}pallets forecast.</p>` : ''}${compare}`,
    fields,
    foot,
    order.nodeId,
  );
}
export function correspondence(state, file, donor, first) {
  const files = mail(state);
  let body =
    '<div class="empty-mail"><h2>Tray empty</h2><p>New customer offers arrive as operating days pass.</p></div>';
  if (file?.order) body = booking(state, file.order);
  else if (file?.region) {
    const { id, unlock, name } = file.region;
    const front = id === 'front';
    body = letter(front ? 'Government requisition' : 'Territory invitation', name,
      front ? 'Office of Transport' : 'Summit Depot',
      front ? '<p>Your company is requisitioned to move supplies from the rear railhead. Keep the forward dumps stocked for Fort Ash, the field hospital and Millbrook civilians. The Office pays a $150 allowance on delivery days plus 85% of the listed freight rate.</p>'
        : '<p>Winter freight is piling up at Summit and Hollow. We invite your company to operate both depots and keep the northern towns supplied through the pass.</p>',
      line('Issued', 'Day ' + state.regionOffers[id]) + line('Opening cost', money(unlock.cost)),
      '<footer class="sign-actions">' + button('open-region', 'Open ' + name + ' · ' + money(unlock.cost), id, 'stamp', state.cash < unlock.cost ? 'disabled' : '') + '</footer>', file.id);
  }
  else if (file?.id === 'relief') {
    const lot = reliefLot(state);
    const proposal = buyReliefFood(state);
    const before = forecastDay(state);
    const after = proposal === state ? null : forecastDay(proposal);
    const estimate = after ? line('Food due tomorrow', before.delivered.food + ' → <b>' + after.delivered.food + ' pallets</b>') +
      line('Closing cash', money(state.cash + before.profit) + ' → <b>' + money(proposal.cash + after.profit) + '</b>') : '';

    body = letter(
      'Wholesale offer',
      file.title,
      'Depot delivery',
      '<p>One food lot is available for immediate delivery to Crossroads during the harvest shortage.</p>',
      line('Quantity', lot + ' pallets') + line('Price', money(lot * RELIEF_PRICE)) + estimate,
      `<footer class="sign-actions">${button('relief', 'Buy food · '+money(lot*RELIEF_PRICE), '', 'stamp', proposal === state ? 'disabled' : '')}</footer>`,
      file.id,
    );
  } else if (file) body = regional(state, file, donor, first);
  const index=files.findIndex(f=>f.id===file?.id);
  const turn=(direction,label) => {
    const target=files[index+direction];
    return button('read',label,target?.id??'','frame-button',target?'':'disabled');
  };
  return `<main class="contract-page"><div class="tray-head"><h1 class="sr-only">Letters</h1>
    <div class="letter-nav">${turn(-1,'‹ Prev')}${button('tray','Tray · '+files.length,'','frame-button tray-button')}${turn(1,'Next ›')}</div></div><div class="letter-well">${body}</div></main>`;
}
