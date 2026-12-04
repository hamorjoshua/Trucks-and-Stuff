import { catchUp, newGame } from './sim.js';
import { startDispatch } from './dispatch/dispatch.js';
import './dispatch/dispatch.css';

const key = 'trucks-and-stuff-v1';
let restored;
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (saved?.version === 1 && saved.nodes && saved.lanes && Number.isFinite(saved.savedAt)) {
    restored = catchUp(saved, Date.now());
  }
} catch {
  // A fresh posting is also playable when device storage is unavailable.
}
startDispatch(restored?.state ?? newGame(), {
  away: restored?.away,
  save(state) {
    localStorage.setItem(key, JSON.stringify(state));
  },
});
