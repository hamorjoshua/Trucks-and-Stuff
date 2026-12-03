import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { newGame, advanceDay, openSite } from '../../src/sim.js';

const phase = process.argv[2] ?? 'after';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  for (const day of [2, 30]) {
    let state = newGame();
    while (state.day < day) {
      if (state.day === 24) {
        state.growth.offers.quarry = state.day;
        state.cash = Math.max(5000, state.cash);
        state = openSite(state, 'quarry', state.fleet[0].id);
      }
      state = advanceDay(state, { breakdownRoll: () => 1 });
    }
    if (day === 30) assert(state.nodes.quarry && state.report.rival);
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await page.addInitScript(save => localStorage.setItem('trucks-and-stuff-v1', JSON.stringify({ ...save, speed: 0, savedAt: Date.now() })), state);
    await page.goto(process.env.UI_URL ?? 'http://localhost:3173');
    const dir = new URL('./' + phase + '/day-' + day + '/', import.meta.url);
    await mkdir(dir, { recursive: true });
    for (const tab of ['Network', 'Fleet', 'Contracts', 'Logbook']) {
      await page.getByRole('button', { name: tab, exact: true }).click();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: dir.pathname + tab + '.png' });
      if (phase === 'before') continue;
      const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      assert(await fits(), tab + ' overflows');
      await page.getByRole('button', { name: 'Rules', exact: true }).click();
      assert(await fits(), tab + ' overflows with Rules open');
      if (tab === 'Network') await page.screenshot({ path: dir.pathname + 'Rules.png' });
      await page.getByRole('button', { name: 'Close rules' }).click();
    }
    await page.close();
  }
} finally { await browser.close(); }
