// Building blocks for an expansion's offer condition (see README: Expansions). Each returns
// { ready(state), progress(state) }: ready says whether the letter goes out today, progress is the
// line shown in the regional report and the invitation. A map may also write its own object of that
// shape for any rule these don't cover.

export const day = (n) => ({
  ready: (s) => s.day >= n,
  progress: (s) => `Day ${Math.min(s.day, n)}/${n}`,
});

export const cash = (n) => ({
  ready: (s) => s.cash >= n,
  progress: (s) => `$${Math.max(0, Math.round(s.cash)).toLocaleString('en-US')}/$${n.toLocaleString('en-US')} cash`,
});

export const confidence = (nodeId, n, label = nodeId) => ({
  ready: (s) => (s.nodes[nodeId]?.reputation ?? 0) >= n,
  progress: (s) => `${label} confidence ${s.nodes[nodeId]?.reputation ?? 0}/${n}`,
});

// Pallets carried on these roads since the condition started counting. `tracks` tells the game
// which roads to count (src/growth.js keeps the tally in state.carried).
export const carried = (laneIds, n, label = 'pallets carried') => {
  const total = (s) => laneIds.reduce((sum, id) => sum + (s.carried?.[id] ?? 0), 0);
  return { tracks: laneIds, ready: (s) => total(s) >= n, progress: (s) => `${Math.min(total(s), n)}/${n} ${label}` };
};

// Another expansion (or a region's place) is open.
export const opened = (nodeId, label = nodeId) => ({
  ready: (s) => Boolean(s.nodes[nodeId]),
  progress: (s) => `${label} ${s.nodes[nodeId] ? 'open' : 'not yet open'}`,
});

// Every condition at once.
export const all = (...conditions) => ({
  tracks: conditions.flatMap((c) => c.tracks ?? []),
  ready: (s) => conditions.every((c) => c.ready(s)),
  progress: (s) => conditions.map((c) => c.progress(s)).join(' · '),
});
