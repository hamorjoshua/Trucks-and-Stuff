import { catchUp, newGame, MAP } from './sim.js';
import { SAVE_KEY } from './maps/index.js';
import { startDispatch } from './dispatch/dispatch.js';
import './dispatch/dispatch.css';
import './dispatch/sheet.css';

const key = SAVE_KEY;
let fresh;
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
  // A new game on another map is saved as a placeholder naming the map, then the page reloads
  // so the whole game loads with that map (src/maps/index.js reads mapId from the save).
  if (saved?.fresh) {
    fresh = newGame();
    fresh.gameId = gameId;
    fresh.dispatchSound = saved.dispatchSound;
  } else if (saved?.version === 1 && saved.nodes && saved.lanes && Number.isFinite(saved.savedAt)) {
    restored = catchUp(saved, Date.now());
  }
} catch {
  // A fresh posting is also playable when device storage is unavailable.
}
startDispatch(restored?.state ?? fresh ?? newGame(), {
  away: restored?.away,
  restart(sound, mapId = MAP.id) {
    const id = crypto.randomUUID();
    if (mapId !== MAP.id) {
      localStorage.setItem(key, JSON.stringify({ fresh: true, mapId, gameId: id, dispatchSound: sound }));
    } else {
      const fresh = newGame();
      fresh.gameId = id;
      fresh.dispatchSound = sound;
      localStorage.setItem(key, JSON.stringify(fresh));
    }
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
    localStorage.setItem(key, JSON.stringify({...state, mapId: MAP.id, gameId}));
  },
});
