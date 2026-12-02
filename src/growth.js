const MILL_TARGET = 230;
const REGIONAL_TARGET = 620;
const CONFIDENCE_TARGET = 65;

export const SITES = {
  quarry: {
    node: { id: 'quarry', name: 'Slate Quarry', kind: 'mill', icon: 'factory', x: 88, y: 74 },
    lane: { id: 'quarry-lakeside', from: 'quarry', to: 'lakeside', cargo: 'materials', km: 58 },
    cost: 3400,
    terms: 'The quarry reserves 12 materials a day for your trucks and stores up to 36. Its direct road to Lakeside bypasses Crossroads. Both routes fill the same Lakeside order.',
  },
  westbank: {
    node: { id: 'westbank', name: 'Westbank', kind: 'market', icon: 'store', x: 14, y: 48 },
    lane: { id: 'crossroads-westbank-materials', from: 'crossroads', to: 'westbank', cargo: 'materials', km: 76 },
    cost: 5200,
    terms: 'Westbank starts with a base order of 14 materials a day. Its trucks load from Crossroads alongside the existing markets and share the depot crew during shortages.',
  },
};

export function growthProgress(state, id) {
  const growth = state.growth;
  if (id === 'quarry') return `${growth?.mill ?? 0}/${MILL_TARGET} pallets collected at Steelworks`;
  return `${growth?.regional ?? 0}/${REGIONAL_TARGET} materials delivered to Northmarket and Lakeside · Lakeside confidence ${state.nodes.lakeside.reputation}/${CONFIDENCE_TARGET}`;
}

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
  const eligible = { quarry: growth.mill >= MILL_TARGET, westbank: growth.regional >= REGIONAL_TARGET && state.nodes.lakeside.reputation >= CONFIDENCE_TARGET };
  for (const [id, ready] of Object.entries(eligible)) {
    if (!ready || growth.offers[id]) continue;
    growth.offers[id] = state.day;
    state.report.events.push({ day: state.day, type: 'contract', title: SITES[id].node.name + ' invites a carrier',
      detail: growthProgress(state, id) + '. Review the opening cost and seven-day comparison in Contracts.' });
  }
}
