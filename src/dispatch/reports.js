import {
  TRUCK_TYPES,
  STEEL_PER_BEAM,
  CARGOS,
  CONDITIONS, REGIONS,
  DISRUPTIONS,
  CEDAR_ORDER,
  LOADING_DOCK_PALLETS,
  seasonalChange,
  allNodes,
  allLanes,
  setPriority,
  forecastDay,
  regularPallets,
  projectedProgress,
  isDepot,
  CARGO_IDS,
  MAP,
} from '../sim.js';
import { SITES } from '../growth.js';
import { OVERHAUL_COST } from '../upkeep.js';
import { icon } from '../icons.js';
import { money as dollars, number as count, laneLabel as laneDescription, button, short } from './paper.js';

const NODE_NAMES = Object.fromEntries(allNodes.map((node) => [node.id, node]));
const LANE_NAMES = Object.fromEntries(allLanes.map((lane) => [lane.id, lane]));
const plural = (n, unit) => count(n) + ' ' + unit + (n === 1 ? '' : 's');

const truckName = (t) => `${TRUCK_TYPES[t.type].label} #${t.id}`;
const cargoUnit = (lane) => (lane.cargo === 'beams' ? 'beam' : 'pallet');
const foodHandling =
  'Standards and flatbeds reserve five food spaces for ice on runs of 100 km or more, including the Cedar–Lakeside bypass. Shorter runs need four spaces only in heatwaves. Refrigerated trucks need no ice.';
const handling = `Steelworks uses ${STEEL_PER_BEAM} materials per beam. A beam earns ${dollars(CARGOS.beams.rate)} and fills a whole flatbed. Only flatbeds can load beams. First dispatch gets first access to the mill’s stock.`;
const beamReasons = {
  specialistService: 'flatbed in service; no compatible cover',
  flatbed: 'no available flatbed',
  capacity: 'one beam per available flatbed',
  stock: 'insufficient steel at loading',
  closed: 'bridge weight limit',
};

const rivalryRules =
  'From day 16, Tideway bids for neglected freight. Below 75% service on a cargo for five straight days moves up to six daily pallets to Tideway, or three days at 60 confidence or less. Misses at other customers on two of three days add three days to the transfer threshold. Tideway must have an open road and fill its existing allocation there to gain more. The customer keeps three pallets with you when possible. Bid to carry up to three extra trial pallets daily. Fill the whole allocation five days straight to win freight back, or three if Tideway misses during that streak.';

// The short form for tight rows: Cedar → Crossroads · food.
const laneShort = (id) => id === 'idle' ? 'Idle' : short[LANE_NAMES[id].from] + ' → ' + short[LANE_NAMES[id].to] + ' · ' + LANE_NAMES[id].cargo;
function laneName(id) {
  return id === 'idle' ? 'Idle' : laneDescription(LANE_NAMES[id]);
}

function laneResult(id, run) {
  if (!run) return 'Opens tomorrow';
  if (run.remaining === undefined) return `${plural(run.quantity, 'pallet')} moved`;
  const unit = cargoUnit(LANE_NAMES[id]);
  const parts = [];
  const working = run.trucks?.filter((t) => run.drivers?.includes(t.id));
  if (working?.length) parts.push(working.map(truckName).join(', '));
  if (
    run.coolingLoss &&
    run.quantity === run.capacity &&
    run.capacity < Math.min(run.stock, run.remaining) &&
    !run.blocked
  )
    parts.push(
      `${run.longHaulIce ? 'long-haul' : 'heatwave'} ice used ${run.coolingLoss} food spaces on uncooled trucks`,
    );
  if (run.blocked === 'flatbed') parts.push('no available flatbed');
  if (run.blocked === 'closed') parts.push(unit === 'beam' ? 'bridge weight limit' : 'road closed');
  if (run.blocked === 'crew') parts.push(`${short[LANE_NAMES[id].from]} loading limit reached`);
  if (run.inShop) parts.push(`${plural(run.inShop, 'truck')} lost to service`);
  if (run.blocked === 'stock') parts.push('no freight at loading');
  if (!run.assigned) parts.push('no assigned truck');
  if (!run.remaining) parts.push(isDepot(LANE_NAMES[id].to) ? 'depot full' : 'order filled');
  if (!run.blocked && run.remaining > run.quantity && run.assigned > run.inShop) {
    if (run.quantity === run.stock) parts.push(`stock for ${plural(run.stock, unit)}`);
    if (run.quantity === run.capacity) parts.push(`available truck capacity ${run.capacity}`);
  }
  return [`${plural(run.quantity, unit)} moved`, ...parts].join(' · ');
}

function weekSummary(current, proposed, signing) {
  const ids = Object.keys(proposed[0].markets);
  const plans = [current, proposed];
  let changed = false;
  const row = (label, fn) => {
    const [before, after] = plans.map(fn);
    changed ||= before !== after;
    return `<tr><th scope="row">${label}</th><td>${before}</td><td>${after}</td></tr>`;
  };
  const sum = (days, fn) => Math.round(days.reduce((total, day) => total + fn(day), 0));
  const table = `<div class="priority-outlook"><table><caption>Next 7 days</caption>
    <thead><tr><th>Estimated outcome</th><th>${signing ? 'Wait' : 'Current'}</th><th>${signing ? 'Sign' : 'Proposed'}</th></tr></thead><tbody>
    ${row('Pallets delivered', days=>sum(days,d=>d.delivered))}
    ${row('Operating profit', days=>dollars(sum(days,d=>d.operatingProfit)))}
    ${ids
      .map(
        (id) =>
          row(NODE_NAMES[id].name + ' · regular pallets', (days) =>
            days[0].markets[id]
              ? sum(days, (d) => d.markets[id].delivered) + ' / ' + sum(days, (d) => d.markets[id].ordered)
              : '—',
          ) +
          row('Closing confidence', (days) =>
            days[0].markets[id] ? Math.round(days.at(-1).markets[id].confidence) : '—',
          ),
      )
      .join('')}
    ${CEDAR_ORDER.filter((id) => plans.some((days) => days.some((d) => d.pickups[id])))
      .map((id) =>
        row('Cedar → ' + NODE_NAMES[LANE_NAMES[id].to].name + ' · pickups', (days) =>
          sum(days, (d) => d.pickups[id]),
        ),
      )
      .join('')}
    ${['northmarket', 'lakeside'].map((id) => row(NODE_NAMES[id].name + ' · beams', (days) => sum(days, (d) => d.beams[id].delivered) + ' / ' + sum(days, (d) => d.beams[id].ordered))).join('')}
    ${row('Food spoiled', (days) => sum(days, (d) => d.spoiled))}
    ${row('Days a lane loses a truck', (days) => days.reduce((n, d) => n + d.laneLoss, 0).toFixed(1))}
    ${row('Closing cash', (days) => dollars(days.at(-1).cash))}</tbody></table></div>`;
  return changed ? table : '<p>No change over the next 7 days.</p>';
}

const weekAssumptions =
  'Tomorrow uses known loads, weather and shop bookings. Repair costs and later coverage are estimates across 16 scenarios. Later weather uses the usual regional conditions and includes announced disruptions.';
// The shop visits as compact pairs: the truck number, then where it was working and who covers.
function shopItems(shop) {
  return (shop ?? []).map(({ id, type, home, laneId, slot, cover, job, chance = 1 }) => {
    const odds = chance < 1 ? ' · ' + Math.round(chance * 100) + '%' : '';
    if (type) {
      const released = laneId === 'idle' ? 'lanes covered' : laneShort(laneId) + ' short';
      return `<li><span class="pill">#${id}</span>${TRUCK_TYPES[type].label}${job && job !== 'routine service' ? ' · ' + job : ''} · ${home === 'idle' ? 'idle' : laneShort(home)} · ${released}${cover ? ' · #' + cover + ' covers' : ''}${odds}</li>`;
    }
    const label = laneId === 'idle' ? `Spare truck ${slot}` : `${laneShort(laneId)} · truck ${slot}`;
    return `<li><span class="pill">Shop</span>${label}${chance < 1 ? ' · ' + Math.round(chance * 100) + '% of forecasts' : ''}</li>`;
  }).join('');
}
// Each day as a card: day and totals in the header, labelled rows for what shapes it.
function dailyForecast(days, title) {
  const cards = days.map(d => {
    const regional = REGIONS.filter(r => Object.hasOwn(d.regionWeather ?? {}, r.id))
      .map(r => r.name + ' · ' + (CONDITIONS[d.regionWeather[r.id]]?.name ?? 'Variable'));
    const conditions = [CONDITIONS[d.weather]?.name ?? 'Variable', ...regional, ...d.disruptions.map(n => DISRUPTIONS[n.kind].name), ...d.deadlines.map(id => NODE_NAMES[id].name + ' deadline')].join(' · ');
    const risks = Object.entries(d.breakdownRisks ?? {}).map(([id, r]) => `<span class="pill amber">#${id} · ${Math.max(1, Math.round(r * 100))}%</span>`).join('');
    const beams = Object.entries(d.beams).filter(([, m]) => m.ordered).map(([id, m]) => `${NODE_NAMES[id].name} ${count(m.delivered)}/${count(m.ordered)}${Object.keys(m.reasons).length ? ' <small>(' + Object.keys(m.reasons).map(k => beamReasons[k] ?? k).join(', ') + ')</small>' : ''}`).join(' · ');
    const row = (label, value) => value ? `<div><dt>${label}</dt><dd>${value}</dd></div>` : '';
    return `<article class="day-card"><header><b>Day ${d.day}</b><span>${Math.round(d.delivered)} plt · ${dollars(Math.round(d.operatingProfit))}</span></header><dl>${row('Conditions', conditions)}${row('Shop', d.shop.length ? `<ul class="shop-list">${shopItems(d.shop)}</ul>` : '')}${row('Risk', risks)}${row('Beams', beams)}</dl></article>`;
  }).join('');
  return `<details class="week-detail day-cards"><summary>${title}</summary>${cards}</details>`;
}

export function sparkline(values,label) {
  const vals=values.filter(Number.isFinite);
  if(!vals.length)return '';
  const low=Math.min(...vals), high=Math.max(...vals);
  const points=vals.map((v,i)=>[3+i*84/Math.max(1,vals.length-1),21-18*(v-low)/Math.max(1,high-low)].join(',')).join(' ');
  return `<svg class="spark" viewBox="0 0 90 24" role="img" aria-label="${label}: ${vals.join(', ')}"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
}
// One card per market: a stat bar for the span, the service trend, then the day-by-day record.
function marketHistory(state) {
  return Object.entries(state.marketHistory ?? {})
    .map(([id, days]) => {
      const missed = days.reduce((sum, day) => sum + day.missed, 0);
      const withheld = days.reduce((sum, day) => sum + (day.withheld ?? 0), 0);
      const cargos = id === 'fairhaven' ? ['food'] : id === 'westbank' ? ['materials'] : CARGO_IDS.filter((c) => Object.hasOwn(MAP.orders[id] ?? {}, c));
      const seasonal = cargos.some((c) => seasonalChange(state.day + 7, id, c) !== seasonalChange(state.day, id, c));
      const trend = cargos
        .map((cargo) => {
          const delta = seasonalChange(state.day + 7, id, cargo) - seasonalChange(state.day, id, cargo);
          return `${cargo} ${delta > 0 ? '+' : ''}${delta}`;
        })
        .join(', ');
      const records = days
        .filter((d) => d.demand)
        .map((d) => {
          const contract = d.after - d.before - d.serviceChange;
          const runs = state.dispatchHistory?.find((row) => row.day === d.day)?.lanes ?? {};
          const shortLanes = d.missed
            ? cargos.flatMap((cargo) => {
                const lanes = Object.entries(runs).filter(
                  ([lane]) => LANE_NAMES[lane].to === id && LANE_NAMES[lane].cargo === cargo,
                );
                if (lanes.reduce((n, [, run]) => n + run.quantity, 0) >= d.demand[cargo]) return [];
                return lanes.map(([lane, run]) => laneName(lane) + ' · ' + laneResult(lane, run));
              })
            : [];
          const diff = d.after - d.before;
          const signed = n => (n >= 0 ? '+' : '') + n;
          const terms = [d.terms !== 'regular' && d.terms, d.withheld && d.withheld+' plt outside allocation',d.pausedThrough>=d.day && 'Resumes day '+(d.pausedThrough+1)].filter(Boolean);
          const rivals = (d.rival ?? []).filter(r=>r.booked || r.reason || r.trial);
          return `<div class="history-day"><div class="hd-top"><b>Day ${d.day}</b><span>${cargos.map(c=>d.demand[c]+' '+c).join(', ')} ordered</span><em class="tag ${d.missed?'stop':'ok'}">${d.missed?'−'+d.missed+' short':'Filled'}</em><b class="hd-confidence" title="Service ${signed(d.serviceChange)}, bookings and rival bids ${signed(contract)}">Confidence ${d.before} → ${d.after} (${signed(diff)})</b></div>
            ${terms.length?'<small>'+terms.join(' · ')+'</small>':''}
            ${rivals.map(r=>`<small>${r.cargo} · You ${r.player} · Tideway ${r.delivered}/${r.booked}${r.reason?' · '+r.reason:''}</small>`).join('')}
            ${shortLanes.length?'<small class="short-lanes">'+shortLanes.join('<br>')+'</small>':''}</div>`;

        })
        .join('');
      const charts=cargos.map(c=>{
        const fills=days.filter(d=>d.demand?.[c]).map(d=>{
          const runs=state.dispatchHistory?.find(r=>r.day===d.day)?.lanes??{};
          const loaded=Object.entries(runs).reduce((v,[id2,l])=>v+(LANE_NAMES[id2]?.to===id && LANE_NAMES[id2].cargo===c?l.quantity:0),0);
          return Math.min(100,Math.round(100*loaded/d.demand[c]));
        });
        return '<span>'+c+' '+sparkline(fills,'Percent served')+'</span>';
      }).join(' ');
      const stat = (label, value) => `<div><small>${label}</small><b>${value}</b></div>`;
      return `<section class="market-card"><header><h3>${NODE_NAMES[id].name}</h3><span>Days ${days[0].day}–${days.at(-1).day}</span></header>
      <div class="stat-bar">${stat('Unfilled', count(missed) + ' plt')}${stat('Outside alloc.', withheld ? count(withheld) + ' plt' : '—')}${stat('Confidence', days[0].before + ' → ' + days.at(-1).after)}${stat('Seasonal Δ', seasonal ? trend.split(', ').join('<br>') : '—')}</div>
      <div class="service-charts"><small>Served</small>${charts}</div>
      ${seasonal ? `<p class="market-note">Seasonal change by day ${state.day + 7} · ${trend} pallets per day.</p>` : ''}
      <details class="week-detail"><summary>Order history</summary>${records || '<p>Detailed orders begin next day.</p>'}</details></section>`;
    })
    .join('');
}

// Tideway as a two-column table: route and cargo, then your order against what Tideway delivered.
function rivalDispatch(rival, routes = rival?.routes) {
  if (!rival) return '';
  const trend = rival.trend ?? 0;
  const tr = (name, notes, value) => `<tr><th scope="row">${name}${notes.length ? '<small>' + notes.join(' · ') + '</small>' : ''}</th><td>${value}</td></tr>`;
  return `<details class="week-detail tideway" data-key="tideway"><summary>Tideway · ${rival.used}/${rival.capacity} spaces used · base ${rival.base ?? 24} (${trend > 0 ? '+' : ''}${trend} over five days)</summary>
    <table class="tideway-table"><thead><tr><th scope="col">Route &amp; cargo</th><th scope="col">Order · Tideway</th></tr></thead><tbody>
    ${routes.map((r) => tr(laneShort(r.lane), [r.trial ? `includes ${r.trial} trial pallets` : '', r.reason ?? '', r.wary ? 'customer wary of misses elsewhere' : '', r.change ? Math.abs(r.change) + ' daily pallets shift to ' + (r.change > 0 ? 'Tideway' : 'you') + ' tomorrow' : ''].filter(Boolean), `${r.player} · ${r.delivered}/${r.booked}`)).join('')}
    ${rival.westbank ? tr('Westbank · materials', [rival.westbank.signed ? 'standing order' : 'qualifying sample'], `— · ${rival.westbank.delivered}/${rival.westbank.ordered}`) : ''}
    ${rival.specials.map((s) => tr(NODE_NAMES[s.market].name + ' · ' + s.label, [], s.size + ' spaces')).join('')}</tbody></table>
    <p class="table-note">Order is your daily pallets · Tideway is delivered / booked.</p></details>`;
}

export const rules = {
  loading: {
    title: 'Loading and ice',
    paragraphs: [
      foodHandling,
      `${icon('truck')} Standard · 12 food or 14 materials. ${icon('flatbed')} Flatbed · 8 food, 18 materials or one beam. ${icon('snowflake')} Refrigerated · 10 food or 10 materials.`,
      'Trucks load in assignment order.',
    ],
  },
  weather: {
    title: 'Weather',
    paragraphs: [
      Object.values(CONDITIONS)
        .map((w) => w.name + ' · ' + w.detail)
        .join('<br>'),
    ],
  },
  workshop: {
    title: 'Workshop and wear',
    paragraphs: [
      `The starting trucks have different service histories. Wear follows distance hauled. From 5,400 km a loaded run has a 15% breakdown risk, rising to 35% at 7,000 km. A breakdown costs $1,350 and two shop days, then returns wear to 4,400 km. An overhaul costs ${dollars(OVERHAUL_COST)} and one shop day and resets wear.`,
      `Shop visits use spare trucks first, then trucks from your chosen lane. Remaining cover comes from the longest staffed routes first, with food before materials on equal-length routes.`,
    ],
  },
  depot: {
    title: 'Depot, dock and away work',
    paragraphs: [
      `Stage pallets before dispatch. Every ready truck leaving Crossroads can carry up to ${LOADING_DOCK_PALLETS} extra pallets when stock and orders support it.`,
      `Inbound standards and refrigerated trucks move 2 pallets per truck and flatbeds move 1 food or 3 materials into Crossroads every 5 minutes away, for up to 8 hours. Live days resume on return.`,
    ],
  },
  confidence: {
    title: 'Customer confidence',
    paragraphs: [
      'Reliable service grows demand and the rate this customer pays.',
      `Filling every regular order earns 3 confidence. Filling at least 90% earns 1, and falling below 85% costs 2. At 80 confidence, markets served by a network with two or three optional sites add three or six daily pallets of each ordered cargo. New specials grow by four or eight pallets with larger bonuses and penalties. At 82 confidence a market adds four daily food pallets (materials at Westbank) until confidence falls below 70.`,
    ],
  },
  tideway: {
    title: 'Tideway',
    paragraphs: [
      rivalryRules,
      `Tideway reserves space for one special, then serves the lowest-confidence customer first. Ties use market ID, then food before materials. Regular deliveries averaging 10 or 20 pallets over five operating days fund six more spaces each. Below 16 or 6, the larger fleets contract. From 30 spaces Tideway can bid for Lakeside beams, use the Lakeside bypass in a closure and reserve Westbank sample space before regular runs. Rain removes four spaces. A fuel spike buys about three quarters of normal capacity.`,
      `From day 16, an unaccepted fair or bridge crew booking goes to Tideway if it can carry the whole job when the offer expires. On deadline day, it first bids to finish a missed booking. Next it tries expired crew and fair offers, then one unfilled beam. Tideway can cover eight pallets of steel for a beam. A successful bid costs one customer confidence point. Consecutive beam wins at the same market cost one point at the start of the run.`,
    ],
  },
  beams: {
    title: 'Construction beams',
    paragraphs: [
      handling,
      `These orders pay separately from regular pallet orders. Tideway can bid for one beam left unfilled each day.`,
      `From day 15, a market orders one beam at 40 confidence after receiving 18 materials in the last three days. At 70 confidence it orders two after 33 materials, or 27 during strong seasonal materials demand.`,
    ],
  },
  sites: {
    title: 'Sites',
    paragraphs: [
      'First dispatch replaces the current priority. With the current priority, existing depot market lanes load ahead of this route.',
      'While you wait, Tideway can earn eight daily pallets by delivering three four-pallet samples. Expanded Tideway reserves samples ahead of regular runs.',
      Object.values(SITES)
        .map((site) => (site.node?.name ?? site.name) + ' · ' + site.terms)
        .join('<br>'),
      'A qualifying day means your trucks delivered at least 80% of Lakeside’s total materials order.',
    ],
  },
  forecast: { title: 'Forecast assumptions', paragraphs: [weekAssumptions] },
};

function priorityReport(state, lane, current) {
  const candidate = setPriority(state, lane.id);
  const proposed = forecastDay(candidate);
  let changed = false;
  function row(label, before, after, format = count) {
    changed ||= before !== after;
    const change = after > before ? 'gain' : after < before ? 'loss' : '';
    return `<tr><th scope="row">${label}</th><td>${format(before)}</td><td class="${change}">${format(after)}</td></tr>`;
  }
  const markets = Object.keys(current.demand).map((id) =>
    row(`${NODE_NAMES[id].name} regular pallets`, regularPallets(current, id), regularPallets(proposed, id)),
  );
  const orders = state.contracts
    .filter((order) => order.status === 'active')
    .map((order) => {
      const label =
        order.kind === 'rush'
          ? 'Bridge crew · best day'
          : order.kind === 'surplus'
            ? 'Lakeside fair · extra food'
            : `${NODE_NAMES[order.nodeId].name} · ${CARGOS[order.cargo].name}`;
      return row(
        `${label} · due day ${count(order.dueDay)}`,
        projectedProgress(current, order),
        projectedProgress(proposed, order),
        (value) => `${count(value)} / ${count(order.quantity)}`,
      );
    });
  const beamRows = Object.keys(current.beams)
    .filter((id) => current.beams[id].ordered)
    .map((id) =>
      row(NODE_NAMES[id].name + ' beams', current.beams[id].delivered, proposed.beams[id].delivered),
    );
  const profitRow = row('Operating profit', current.profit, proposed.profit, dollars);
  const firstLane = LANE_NAMES[state.priority];
  const outlook = `<div class="priority-outlook">
    <table><caption>Tomorrow</caption>
      <thead><tr><th scope="col">Outcome</th><th scope="col">Current</th><th scope="col">${candidate.priority ? 'With this lane prioritized' : 'Priority cleared'}</th></tr></thead>
      <tbody>${markets.join('')}${beamRows.join('')}${profitRow}${orders.join('')}</tbody>
    </table>
    ${firstLane && firstLane.id !== lane.id ? `<p>${laneDescription(firstLane)} currently goes first.</p>` : ''}
  </div>`;
  const active = state.priority === lane.id;
  const disabled = !active && !changed;
  const label = active
    ? 'Clear lane priority'
    : disabled
      ? 'No change with this priority'
      : 'Prioritize this lane';
  const preview = changed ? outlook : active ? '<p>Tomorrow · No change if cleared.</p>' : '';
  return preview + button('priority', label, lane.id, 'control', disabled ? 'disabled' : '');
}

export { dailyForecast, marketHistory, weekSummary, priorityReport, rivalDispatch, laneResult };
