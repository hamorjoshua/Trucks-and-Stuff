import { decisionLens } from './planning.js';
import { goals, contracts } from './office.js';
import {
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
import { SITES } from '../growth.js';
import { icon } from '../icons.js';
import { button, cargoName, money, names, no, short } from './paper.js';
const billboards = import.meta.glob('../art/billboards/*.webp', { eager: true, import: 'default' });
const headlines = {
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
  order.kind === 'rush'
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
  const files = [];
  if (state.day >= FAIRHAVEN_DAY || state.nodes.fairhaven)
    files.push({
      id: 'fairhaven',
      title: 'Fairhaven Foods',
      note: state.nodes.fairhaven ? 'Filed agreement' : 'Carrier agreement',
    });
  for (const [id, site] of Object.entries(SITES)) {
    if (!state.nodes[id] && state.growth?.offers[id])
      files.push({ id, title: site.node.name, note: 'Route invitation' });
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
      : `<footer class="sign-actions">${button('comparison', '7-day outlook', '', 'quiet')}${button(fair ? 'sign' : 'open-site', 'Accept', file.id, 'stamp', state.cash < cost ? 'disabled' : '')}</footer>`);
  return letter(
    descriptor,
    file.title,
    from + ' / ' + short[file.id],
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
    ? 'Carry the materials on any one operating day by the deadline.'
    : surplus
      ? 'Fill Lakeside’s regular food order first. Only the extra fair deliveries count toward this booking.'
      : 'Deliver the stated quantity by the due day to earn the completion bonus.';
  const plan = open ? acceptContract(state, order.id) : state;
  const due = contractPallets(forecastDay(plan), order);
  const lane = surplus ? 'cedar-lakeside' : 'crossroads-' + order.nodeId + '-' + order.cargo;
  const base=decisionLens(state), candidate=decisionLens(plan);
  const fields =
    (open?line('Two-day pallets · wait / accept',base.pallets+' / '+candidate.pallets)+line('Operating profit',money(base.profit)+' / '+money(candidate.profit)):'')+
    line(rush ? 'One-day target' : 'Order', order.quantity + ' pallets') +
    line('Due by', 'Day ' + order.dueDay) +
    line('Completion bonus', money(order.reward)) +
    line('Missed deadline', money(-order.penalty)) +
    line(
      open ? 'Offer expires' : 'Delivered',
      open ? 'Day ' + order.expiresDay : (order.delivered ?? 0) + ' / ' + order.quantity,
    );
  const foot = `<footer class="sign-actions">${state.lanes[lane] ? button('lane', 'Review route', lane, 'quiet') : ''}${open ? button('accept', 'Accept', order.id, 'stamp') : `<strong class="status-mark">${status[order.status]}</strong>`}</footer>`;
  return letter(
    orderTitle(order),
    names[order.nodeId],
    'Freight booking',
    `<p>${term}</p>${open || order.status === 'active' ? `<p class="forecast-note">Tomorrow · ${due} ${surplus ? 'extra ' : ''}pallets forecast.</p>` : ''}`,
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
  else if (file?.id === 'relief') {
    const lot = reliefLot(state);
    const proposal = buyReliefFood(state);
    const before = forecastDay(state);
    const after = proposal === state ? null : forecastDay(proposal);
    const estimate = after ? line('Food due tomorrow', before.delivered.food + ' → ' + after.delivered.food + ' pallets') +
      line('Closing cash', money(state.cash + before.profit) + ' → ' + money(proposal.cash + after.profit)) : '';

    body = letter(
      'Wholesale offer',
      file.title,
      'Depot delivery',
      '<p>One food lot is available for immediate delivery to Crossroads during the harvest shortage.</p>',
      line('Quantity', lot + ' pallets') + line('Price', money(lot * RELIEF_PRICE)) + estimate,
      `<footer class="sign-actions">${button('relief', 'Buy food', '', 'stamp', proposal === state ? 'disabled' : '')}</footer>`,
      file.id,
    );
  } else if (file) body = regional(state, file, donor, first);
  const active=contracts(state);
  const trays=[['Promised',files.filter(f=>f.order?.status==='active')],['Offered',files.filter(f=>f.order?.status==='open' || !f.order && f.note!=='Filed agreement').sort((a,b)=>(b.order?.expiresDay??state.day)-(a.order?.expiresDay??state.day))]];
  const tray=([name,items])=>`<section class="desk-tray"><h2>${name}</h2><div class="desk-list">${items.map(f=>{
    const c=active.find(c=>c.id===f.id);
    return button('read',`<strong>${f.title}</strong><small>${c?c.delivered+'/'+c.quantity+' pallets · '+(c.dueDay-state.day)+'d · '+c.outlook:f.note}</small>`+
      (c?`<progress value="${c.delivered}" max="${c.quantity}"></progress><small>${money(c.reward)} reward · ${money(c.penalty)} penalty</small>`:f.order?`<small>Expires day ${f.order.expiresDay}</small>`:''),f.id,'desk-card',`aria-pressed="${f.id===file?.id}"`);
  }).join('')||'<small>Tray empty</small>'}</div>${items.some(f=>f.id===file?.id)?body:''}</section>`;
  const filed=files.filter(f=>!trays.some(([,items])=>items.includes(f)));
  return `<main class="contract-page"><div class="tray-head"><h1>Letters</h1></div><div class="letter-well desk">${trays.map(tray).join('')}<section class="desk-tray"><h2>Goals</h2>${goals(state)}</section>${filed.length?tray(['Filed',filed]):''}</div></main>`;
}
