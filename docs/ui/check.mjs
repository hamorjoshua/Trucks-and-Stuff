import { checkVisuals } from './visual-checks.mjs';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { newGame, advanceDay, openSite, moveTruck, forecastDay } from '../../src/sim.js';
import { overhaulTruck, wearKm, WEAR_WARNING } from '../../src/upkeep.js';

async function openSave(browser, state) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await page.addInitScript(save => localStorage.setItem('trucks-and-stuff-v1', JSON.stringify({ ...save, speed: 0, savedAt: Date.now() })), state);
  await page.clock.install();
  await page.goto(process.env.UI_URL ?? 'http://localhost:3173');
  return page;
}

async function checkSharedMarketShortage(browser) {
  let state = newGame(0);
  while (state.day < 21) state = advanceDay(state, { breakdownRoll: () => 1 });
  const bypass = 'cedar-lakeside';
  const depot = 'crossroads-lakeside-food';
  state = moveTruck(moveTruck(state, 1, bypass), 2, bypass);
  state.nodes.cedar.stock.food = 0;
  state.disruptions = ['bridge', 'harvest'].map(kind => ({kind, start: 22, end: 23}));
  assert.equal(state.lanes[bypass].trucks, 2);
  assert.equal(state.lanes[depot].trucks, 1);
  const gap = forecastDay(state).shortage.find(item => item.nodeId === 'lakeside' && item.cargo === 'food');
  assert(gap?.quantity > 0);

  const page = await openSave(browser, state);
  const attention = page.locator('.attention');
  const more = attention.locator('summary');
  if (await more.count()) await more.click();
  const foodAlerts = attention.locator(`button[data-value="${bypass}"], button[data-value="${depot}"]`).filter({hasText: 'short tomorrow'});
  assert.equal(await foodAlerts.count(), 1, 'Two food lanes into Lakeside should produce one shortage entry');
  assert.equal(await foodAlerts.textContent(), `Lakeside · ${gap.quantity} food pallets short tomorrow`);
  assert.equal(await foodAlerts.getAttribute('data-value'), bypass);
  await foodAlerts.click();
  assert.equal(await page.locator('.dispatch-actions button').getAttribute('data-value'), bypass);
  assert(await page.getByRole('button', {name: 'No change with this priority'}).isDisabled());
  assert.equal(await page.locator('details[data-key="tideway"]').count(), 1);
  await page.close();
}

const phase = process.argv[2] ?? 'after';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  if (phase === 'after') await checkSharedMarketShortage(browser);
  console.log('Save                   Network   Fleet   Contracts   Logbook');
  for (const [day, tended] of [[2, false], [30, false], [30, true]]) {
    const saveName = 'day-' + day + (tended ? '-tended' : '');
    const heights = [];
    let state = newGame();
    while (state.day < day) {
      if (state.day === 24) {
        state.growth.offers.quarry = state.day;
        state.cash = Math.max(5000, state.cash);
        state = openSite(state, 'quarry', state.fleet[0].id);
      }
      if (tended) {
        for (const truck of state.fleet.filter(t => wearKm(t) > WEAR_WARNING)) {
          state = overhaulTruck(state, truck.id);
        }
      }
      state = advanceDay(state, { breakdownRoll: () => 1 });
    }
    if (tended) assert(state.fleet.every(t => wearKm(t) <= WEAR_WARNING || t.shopJob === 'overhaul'));
    if (day === 30) assert(state.nodes.quarry && state.report.rival);
    const page = await openSave(browser, state);
    const dir = new URL('./visual/' + phase + '/' + saveName + '/', import.meta.url);
    if (phase !== 'measure') await mkdir(dir, { recursive: true });
    for (const tab of ['Network', 'Fleet', 'Contracts', 'Logbook']) {
      await page.getByRole('button', { name: tab, exact: true }).click();
      await page.evaluate(() => document.fonts.ready);
      heights.push(await page.evaluate(() => document.documentElement.scrollHeight));
      if (phase === 'measure') continue;
      await page.screenshot({ path: dir.pathname + tab + '.png', fullPage: true });
      if (phase === 'before') continue;
      await checkVisuals(page, saveName + ' ' + tab);
      const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      assert(await fits(), tab + ' overflows');
      for (const panel of await page.locator('.panel').all()) {
        const links = panel.locator('button[data-action="rules"]');
        assert(await links.count() <= 1, tab + ' repeated rule links');
        if (await links.count()) assert(await links.evaluate(el => !!el.closest('.panel-header')));
      }
      if (tab === 'Network') {
        const attention = page.locator('.attention');
        const entries = attention.locator('li button');
        const total = await entries.count();
        assert.equal(await attention.locator('li button:visible').count(), Math.min(5, total));
        if (total > 5) {
          const more = attention.getByText('and ' + (total - 5) + ' more', {exact:true});
          await more.click();
          assert.equal(await attention.locator('li button:visible').count(), total);
          await more.click();
        }
        if (day === 30) {
          const offer = page.locator('.route-plan').filter({hasText:'Supply Fairhaven Foods'});
          assert(await offer.getByRole('columnheader', {name:'Sign',exact:true}).isVisible());
          assert.equal(await offer.locator('.shop-schedule li:visible').count(), 0);
        }
      }
      if (tab === 'Fleet') {
        const roster = page.locator('.fleet-lanes .truck-row');
        const ids = await roster.evaluateAll(rows => rows.map(row => Number(row.dataset.truck)));
        assert.deepEqual(ids.sort((a,b) => a-b), state.fleet.map(t => t.id).sort((a,b) => a-b));
        assert(await page.getByRole('button', {name:'No change over the next 7 days'}).isDisabled());
        assert(await roster.evaluateAll(rows => rows.every(row => {
          const name = row.querySelector('strong');
          const label = row.querySelector('.wear > span:last-child');
          const range = document.createRange();
          range.selectNodeContents(label);
          return range.getClientRects().length === 1 && label.offsetTop >= name.offsetTop + name.offsetHeight &&
            row.scrollWidth <= row.clientWidth;
        })), 'Wear row wraps or overflows');
        if (tended) assert(heights.at(-1) < 5744);
      }
      await page.getByRole('button', { name: 'Rules', exact: true }).click();
      assert(await fits(), tab + ' overflows with Rules open');
      if (tab === 'Network') await checkVisuals(page, saveName + ' Rules');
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
      if (tab === 'Network') {
        const sheetHeight = await page.locator('dialog').evaluate(el => el.scrollHeight);
        await page.screenshot({
          path: dir.pathname + 'Rules.png', fullPage: true,
          // Expand the scrollable modal for the capture. The live dialog is checked above.
          style: `body > :not(dialog) {display:none} body {min-height:${sheetHeight + 32}px} dialog[open] {position:absolute;inset:0 0 auto;max-height:none;margin:1rem auto;overflow:visible}`,
        });
      }
      await page.getByRole('button', { name: 'Close rules' }).click();
    }
    console.log([saveName.padEnd(19), ...heights.map(n => String(n).padStart(8))].join(' '));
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
