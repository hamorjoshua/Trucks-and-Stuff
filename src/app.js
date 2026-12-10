import { catchUp, newGame } from './sim.js';
import { startDispatch } from './dispatch/dispatch.js';
import './dispatch/dispatch.css';
import './dispatch/sheet.css';

const key = 'trucks-and-stuff-v1';
let restored;
let gameId;
let restarting = false;
function readSave() {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
try {
  const saved = readSave();
  gameId = saved?.gameId;
  if (saved?.version === 1 && saved.nodes && saved.lanes && Number.isFinite(saved.savedAt)) {
    restored = catchUp(saved, Date.now());
  }
} catch {
  // A fresh posting is also playable when device storage is unavailable.
}
startDispatch(restored?.state ?? newGame(), {
  away: restored?.away,
  restart(sound) {
    const fresh = newGame();
    fresh.gameId = crypto.randomUUID();
    fresh.dispatchSound = sound;
    localStorage.setItem(key, JSON.stringify(fresh));
    restarting = true;
    history.replaceState(null, '', '#map');
    location.reload();
  },
  save(state) {
    // A previous tab or its pagehide handler must not overwrite a replacement save.
    if (restarting) return;
    if (readSave()?.gameId !== gameId) {
      restarting = true;
      location.reload();
      return;
    }
    localStorage.setItem(key, JSON.stringify({...state, gameId}));
  },
});
