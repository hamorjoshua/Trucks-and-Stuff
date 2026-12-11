// Expansions: places and roads that join an open region later, offered by letter once their
// condition is met. They are defined in each region's map file (`expansions`); this file runs the
// offers for all of them, plus the valley story's own counters that its expansions read.
import { EXPANSIONS, REGIONS } from './maps/index.js';

export const SITES = EXPANSIONS;
export const growthProgress = (state, id) => EXPANSIONS[id]?.offer?.progress?.(state) ?? '';

// An expansion is open once its place (or, for a road-only expansion, its first road) is in the game.
export const siteOpen = (state, id) => {
  const site = EXPANSIONS[id];
  return site.node ? Boolean(state.nodes[site.node.id]) : Boolean(state.lanes[site.lane.id]);
};
const regionOpen = (state, regionId) => REGIONS.find(r => r.id === regionId)?.nodes.some(n => state.nodes[n.id]);
// Roads whose deliveries some expansion's offer counts (see `carried` in src/maps/offers.js).
const TRACKED = [...new Set(Object.values(EXPANSIONS).flatMap(e => e.offer?.tracks ?? []))];

// Makes each expansion's offer the first day its condition holds, while its region is open. An
// offer stays until it is taken.
export function reviewExpansions(state) {
  const growth = state.growth ??= { offers: {} };
  growth.offers ??= {};
  if (TRACKED.length) {
    state.carried ??= {};
    for (const id of TRACKED) state.carried[id] = (state.carried[id] ?? 0) + (state.report.lanes[id]?.quantity ?? 0);
  }
  for (const [id, site] of Object.entries(EXPANSIONS)) {
    if (growth.offers[id] || siteOpen(state, id) || !regionOpen(state, site.region) || !site.offer?.ready(state)) continue;
    growth.offers[id] = state.day;
    const progress = growthProgress(state, id);
    state.report.events.push({ day: state.day, type: 'contract', title: (site.node?.name ?? site.name) + ' invites a carrier',
      detail: (progress ? progress + '. ' : '') + 'Review the opening cost and seven-day comparison in Letters.' });
  }
}

// The valley story's counters, which its expansion offers read; then the offers themselves.
export function reviewGrowth(state) {
  // Older saves retain seven days of dispatch receipts. Credit those on first load.
  const past = state.dispatchHistory ?? [];
  const records = state.growth ? [state.report] : [...past, state.report];
  const growth = state.growth ??= { mill: 0, regional: 0, offers: {}, samples: 0 };
  for (const record of records) {
    growth.mill += record.lanes['steelworks-crossroads']?.quantity ?? 0;
    growth.regional += ['crossroads-northmarket-materials', 'crossroads-lakeside-materials', 'quarry-lakeside']
      .reduce((n, id) => n + (record.lanes[id]?.quantity ?? 0), 0);
  }
  growth.lakeService = (state.marketHistory?.lakeside ?? []).slice(-7).filter(day => {
    const due = (day.demand?.materials ?? 0) + (day.rival?.find(r => r.cargo === 'materials')?.booked ?? 0);
    const runs = day.day === state.day ? state.report.lanes : past.find(r => r.day === day.day)?.lanes;
    return due > 0 && (runs?.['crossroads-lakeside-materials']?.quantity ?? 0) >= 0.8 * due;
  }).length;
  reviewExpansions(state);
}
