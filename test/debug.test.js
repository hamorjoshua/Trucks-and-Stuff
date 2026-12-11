// The playtest shortcuts open everything and skip ahead without breaking the game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, forecastWeek } from '../src/sim.js';
import { unlockEverything, jumpTo, addCash } from '../src/debug.js';

test('unlock everything, then jump to day 112', () => {
  const start = Date.now();
  const state = jumpTo(unlockEverything(newGame(0)), 112);
  assert.equal(state.day, 112);
  for (const id of ['summit', 'hollow', 'fairhaven', 'quarry', 'westbank']) assert.ok(state.nodes[id], id + ' open');
  assert.ok(state.debug);
  assert.ok(Number.isFinite(state.cash));
  forecastWeek(state, 2);
  assert.ok(Date.now() - start < 20000, 'the jump finishes in a few seconds');
  assert.equal(addCash(state, 10000).cash, state.cash + 10000);
});
