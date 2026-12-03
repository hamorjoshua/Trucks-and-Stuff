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
    await page.clock.install();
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
      const misplaced = await page.evaluate(async () => {
        const { rules } = await import(document.querySelector('script[src*="/src/app.js"]').src);
        const fragment = document.createElement('div');
        return Object.entries(rules).flatMap(([key, section]) => section.paragraphs.filter(html => {
          fragment.innerHTML = html;
          const text = fragment.textContent;
          return document.body.textContent.split(text).length !== 2 ||
            !document.querySelector('#rule-' + key).textContent.includes(text);
        }));
      });
      assert.deepEqual(misplaced, [], tab + ' rule placement');
      if (tab === 'Network') await page.screenshot({ path: dir.pathname + 'Rules.png' });
      await page.getByRole('button', { name: 'Close rules' }).click();
    }
    if (phase === 'after') {
      await page.getByRole('button', {name:'Run at 10×'}).click();
      await page.getByRole('button', {name:'Rules',exact:true}).click();
      const sheet = page.locator('dialog');
      await sheet.evaluate(el => { el.scrollTop = 200; });
      const offset = await sheet.evaluate(el => el.scrollTop);
      await page.clock.fastForward(2000);
      assert(await sheet.isVisible());
      assert.equal(await sheet.evaluate(el => el.scrollTop), offset);
      await page.getByRole('button', {name:'Close rules'}).click();
      await page.getByRole('button', {name:'Fleet',exact:true}).click();
      const picker = page.locator('#overhaul-truck');
      await picker.focus();
      const original = await picker.elementHandle();
      await page.clock.fastForward(2000);
      assert(await original.evaluate(el => el.isConnected && document.activeElement === el));
      await picker.blur();
      await page.getByRole('button', {name:'Logbook',exact:true}).click();
      const disclosure = page.locator('details').first();
      const summary = await disclosure.locator('summary').textContent();
      await disclosure.locator('summary').click();
      const scroll = await page.evaluate(() => scrollY);
      await page.clock.fastForward(2000);
      assert(await page.locator('details[open] > summary').filter({hasText:summary}).count());
      assert.equal(await page.evaluate(() => scrollY), scroll);
    }
    await page.close();
  }
} finally { await browser.close(); }
