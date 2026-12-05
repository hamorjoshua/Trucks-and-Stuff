// Run against the game root on a Vite server or a production preview.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { advanceDay, forecastDay, moveTruck, newGame, truckLane } from '../../src/sim.js';
import { tendedPosting } from '../design/dispatch/posting.js';

const url = process.env.UI_URL ?? 'http://localhost:3000';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium' });
const saveKey = 'trucks-and-stuff-v1';
const errors = [];
const saved = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), saveKey);
const action = (page, name, key) =>
  page.locator(`[data-act="${name}"]${key == null ? '' : `[data-key="${key}"]`}`);
const close = (page) => page.locator('dialog [data-act="close"]').click();

async function game(state, awayMs = 0) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
    hasTouch: true,
  });
  page.on('pageerror', (error) => errors.push(error.message));
  if (state)
    await page.addInitScript(
      ({ key, posting }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(posting));
      },
      { key: saveKey, posting: { ...state, savedAt: Date.now() - awayMs, speed: 0 } },
    );
  await page.goto(url);
  await page.locator('.lane-paper').waitFor();
  return page;
}

async function checkSheets(page) {
  for (const view of ['map', 'contract', 'fleet', 'ledger']) {
    await action(page, 'tab', view).click();
    for (const [width, height] of [[320, 568], [360, 844], [390, 844], [430, 844], [844, 390], [1024, 844]]) {
      await page.setViewportSize({ width, height });
      assert(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth === innerWidth &&
            document.documentElement.scrollHeight === innerHeight,
        ),
        view + ' overflow',
      );
      assert.equal(await page.locator('select').count(), 0);
      assert(
        await page.evaluate(() =>
          [...document.querySelectorAll('button')]
            .filter((b) => b.checkVisibility())
            .every((b) => b.offsetWidth >= 44 && b.offsetHeight >= 44),
        ),
        view + ' target',
      );
    }
    await page.setViewportSize({ width: 390, height: 844 });
  }
}
try {
  const fresh = await game();
  await action(fresh, 'speed', '0').click();
  assert.equal((await saved(fresh)).day, 1);
  await checkSheets(fresh);
  await action(fresh, 'tab', 'contract').click();
  const offerId = (await saved(fresh)).offers[0].id;
  await action(fresh, 'accept', offerId).click();
  assert.equal((await saved(fresh)).contracts[0].id, offerId);
  await fresh.reload();
  await fresh.locator('.letter').waitFor();
  assert((await saved(fresh)).contracts.some((c) => c.id === offerId));
  await action(fresh, 'tab', 'ledger').click();
  await action(fresh, 'away').click();
  assert.equal((await saved(fresh)).awayEnabled, false);
  await action(fresh, 'step').click();
  assert.equal((await saved(fresh)).day, 2);
  await fresh.close();

  // Expose each sender in one posting, including the temporary wholesale offer.
  const letters = newGame();
  letters.day = 30;
  letters.growth.offers = { quarry: 30, westbank: 30 };
  letters.disruptions = [{ kind: 'harvest', announced: 29, start: 30, end: 32 }];
  letters.nodes.crossroads.stock.food = 0;
  const office = await game(letters);
  await action(office, 'tab', 'contract').click();
  const senders = [
    ...letters.offers.map((o) => [o.id, o.nodeId === 'northmarket' ? 'Northmarket' : 'Lakeside']),
    ['fairhaven', 'Fairhaven Foods'], ['quarry', 'Slate Quarry'],
    ['westbank', 'Westbank'], ['relief', 'Crossroads Wholesale'],
  ];
  const artwork = new Set();
  for (const [id, sender] of senders) {
    await action(office, 'tray').click();
    await action(office, 'read', id).click();
    const image = office.getByRole('heading', { name: sender, exact: true }).locator('img');
    artwork.add(await image.evaluate(async (el) => { await el.decode(); return el.currentSrc; }));
  }
  assert.equal(artwork.size, senders.length);
  await office.close();

  const legacy = newGame();
  delete legacy.fleet;
  for (const lane of Object.values(legacy.lanes)) delete lane.ids;
  const restored = await game(legacy, 5 * 60 * 1000);
  const migrated = await saved(restored);
  assert.equal(migrated.fleet.length, legacy.trucks);
  assert(migrated.fleet.every(t => t.type === 'standard'));
  assert.equal(migrated.day, legacy.day);
  await action(restored, 'tab', 'ledger').click();
  assert.match(await restored.locator('.away-report').innerText(), /1 batch/);
  await restored.close();

  const posting = tendedPosting();
  const live = await game(posting);
  assert.equal(await live.locator('.road-hit[aria-pressed="true"]').getAttribute('data-key'), 'cedar-lakeside');
  assert.match(await live.locator('.load-chart').getAttribute('aria-label'), /Order 15 plt, due out 0, capacity 0, short 15/);
  assert.equal(await live.locator('.lane-paper .body-capacity').count(), 0);
  await action(live, 'figure', 'Short').tap();
  const atLoading = await live.locator('dialog .terms').first().locator('dd').allTextContents();
  assert.equal(parseInt(atLoading[0]), parseInt(atLoading[2]) + parseInt(atLoading[3]));
  assert.match(await live.locator('dialog .body-capacity').innerText(), /Capacity per truck/);
  assert.match(await live.locator('dialog').innerText(), /short of truck space/);
  assert.doesNotMatch(await live.locator('dialog').innerText(), /road is closed|enough food for both towns/i);
  await close(live);
  assert.equal(await live.locator('.place.endpoint').count(), 2);
  await action(live, 'figure', 'Short').click();
  const forecast = await live.locator('dialog .loading-forecast').innerText();
  await close(live);
  await live.setViewportSize({ width: 1024, height: 768 });
  assert.equal(await live.locator('.lane-paper .loading-forecast').innerText(), forecast);
  await live.setViewportSize({ width: 390, height: 844 });
  await action(live, 'routes').click();
  await live.locator('dialog [data-act="lane"][data-key="crossroads-northmarket-food"]').click();
  assert.equal(await live.locator('.short-flag').count(), 0);
  assert.match(await live.locator('.load-caption').innerText(), /unused/);
  assert.equal(await live.locator('.load-truck').count(), 1);
  await action(live, 'figure', 'Short').tap();
  assert.match(await live.locator('dialog').innerText(), /order is covered/i);
  await close(live);
  assert.match(await live.locator('.allocation').innerText(), /orders are already covered/i);
  assert.equal(await action(live, 'allocate').count(), 0);
  await action(live, 'choices').click();
  await action(live, 'lane-pick').click();
  assert.equal(await action(live, 'allocate', 9).isEnabled(), true);
  await close(live);
  await action(live, 'routes').click();
  await live.locator('dialog [data-act="lane"][data-key="crossroads-lakeside-food"]').click();
  assert.match(await live.locator('.allocation').innerText(), /closed tomorrow/i);
  assert.equal(await action(live, 'allocate').count(), 0);
  await action(live, 'routes').click();
  await live.locator('dialog [data-act="lane"][data-key="cedar-lakeside"]').click();
  assert.match(await live.locator('.allocation').innerText(), /\+3 pallets/);
  assert.equal(await action(live, 'allocate', 9).count(), 1);
  await action(live, 'choices').tap();
  const ranked = live.locator('dialog [data-act="transfer"], dialog [data-act="allocate"]');
  const netGains = (await ranked.allTextContents()).map(text => Number(text.match(/total shortage −(\d+)/)[1]));
  assert(netGains.length >= 2 && netGains.every(gain => gain > 0));
  assert.deepEqual(netGains, [...netGains].sort((a,b) => b-a));
  await live.locator('dialog [data-act="allocate"][data-key="9"]').tap();
  assert.equal(truckLane(await saved(live), 9), 'cedar-lakeside');
  await action(live, 'tab', 'fleet').tap();
  assert.equal(await live.locator('.fleet-mast h1').innerText(), 'Fleet roster');
  const lineup = live.locator('.fleet-plate img');
  await lineup.evaluate((img) => img.decode());
  assert.equal(await lineup.evaluate((img) => img.naturalWidth), 1280);
  await action(live, 'truck', 9).tap();
  await action(live, 'move', 'idle').tap();
  assert.equal(truckLane(await saved(live), 9), 'idle');
  await action(live, 'tab', 'map').click();
  await action(live, 'town', 'lakeside').click();
  assert.equal(await live.locator('.town-entry img').count(), 1);
  await close(live);
  await action(live, 'town', 'northmarket').click();
  await action(live, 'trial', 'northmarket/food').click();
  assert((await saved(live)).nodes.northmarket.tideway.food.bid);
  await action(live, 'dispatch-order').click();
  assert.equal(await action(live, 'priority').count(), 1);
  await close(live);
  await action(live, 'tab', 'contract').click();
  await action(live, 'comparison').click();
  assert.equal(
    await live
      .locator('th')
      .filter({ hasText: /^Sign$/ })
      .count(),
    1,
  );
  await action(live, 'policy', 'letter').click();
  await action(live, 'cedar-first', 'cedar-fairhaven').click();
  await close(live);
  await action(live, 'sign').tap();
  assert.equal((await saved(live)).cash, posting.cash - 4200);
  assert.equal((await saved(live)).cedarFirst, 'cedar-fairhaven');
  assert.equal(truckLane(await saved(live), 9), 'cedar-fairhaven');
  await live.reload();
  await action(live, 'tray').click();
  await action(live, 'read', 'fairhaven').click();
  assert.match(await live.locator('.impression').innerText(), /30/);
  await action(live, 'tab', 'fleet').click();
  await action(live, 'workshop').click();
  await action(live, 'repair', 9).click();
  assert.equal((await saved(live)).fleet.find((t) => t.id === 9).shopDays, 1);
  const shop = action(live, 'truck', 9).locator('.wear.in-shop');
  assert.equal(await shop.innerText(), 'In shop');
  assert.equal(await shop.locator('svg').count(), 1);
  await action(live, 'tab', 'ledger').click();
  for (const section of ['week', 'region', 'history', 'market-history']) {
    await action(live, section).click();
    assert((await live.locator('.panel-body').innerText()).length > 10);
    await close(live);
  }
  await live.close();

  // The first compatible spare adds nothing during service. The second can load twelve.
  const service = moveTruck(moveTruck(posting, 6, 'idle'), 8, 'idle');
  service.serviceDue = 4;
  const pickup = 'cedar-crossroads';
  const baseline = forecastDay(service).lanes[pickup].quantity;
  assert.equal(forecastDay(moveTruck(service, 6, pickup)).lanes[pickup].quantity, baseline);
  const reserve = await game(service);
  await action(reserve, 'routes').click();
  await reserve.locator(`dialog [data-act="lane"][data-key="${pickup}"]`).click();
  assert.equal(await reserve.locator('.allocation [data-act="allocate"]').count(), 0);
  await action(reserve, 'choices').tap();
  assert.equal(await reserve.locator('dialog [data-act="transfer"], dialog [data-act="allocate"]').count(), 0);
  assert.match(await reserve.locator('dialog').innerText(), /No move here reduces/);
  await reserve.close();

  let heatwave = newGame();
  while (heatwave.day < 7) heatwave = advanceDay(heatwave);
  heatwave = moveTruck(heatwave, 9, 'crossroads-northmarket-food');
  heatwave.nodes.northmarket.reputation = 78;
  heatwave.nodes.lakeside.reputation = 58;
  heatwave.nodes.crossroads.stock.food = 13;
  const heatAtlas = await game(heatwave);
  await action(heatAtlas, 'alerts').tap();
  await action(heatAtlas, 'figure', 'Short').tap();
  const explanation = await heatAtlas.locator('dialog').innerText();
  assert.match(explanation, /Northmarket · 6 food short/);
  assert.doesNotMatch(explanation, /enough food for both towns/);
  assert.match(explanation, /Move truck .* from .*loses/);
  assert.match(explanation, /direct Lakeside run frees depot food for Northmarket/);
  assert.match(await heatAtlas.locator('.body-capacity').innerText(), /Refrigerated 10.*Standard 7/);
  await close(heatAtlas);
  await action(heatAtlas, 'routes').click();
  await heatAtlas.locator('dialog [data-act="lane"][data-key="crossroads-lakeside-food"]').click();
  await action(heatAtlas, 'figure', 'Short').tap();
  const stockLimit = await heatAtlas.locator('dialog').innerText();
  assert.equal(await heatAtlas.locator('.order-missing').count(), 1);
  assert.equal(await heatAtlas.locator('.unused-key').count(), 1);
  assert.match(stockLimit, /too little food at Crossroads/i);
  assert.match(stockLimit, /won't have enough food for both towns/);
  assert.match(stockLimit, /Heatwave: ice takes 4 pallets per standard/);
  await close(heatAtlas);
  await action(heatAtlas, 'routes').click();
  await heatAtlas.locator('dialog [data-act="lane"][data-key="cedar-crossroads"]').click();
  assert.match(await heatAtlas.locator('.load-heading strong').innerText(), /^DEPOT SPACE/);
  await heatAtlas.close();

  const noIdle = await game(moveTruck(posting, 9, 'quarry-lakeside'));
  await action(noIdle, 'routes').click();
  await noIdle.locator('dialog [data-act="lane"][data-key="cedar-lakeside"]').click();
  assert.match(await noIdle.locator('.allocation').innerText(), /No idle trucks/);
  assert.equal(await noIdle.locator('.allocation [data-act="allocate"]').count(), 0);
  await action(noIdle, 'choices').tap();
  assert.match(await noIdle.locator('dialog [data-act="transfer"]').first().innerText(), /Move truck .* from .*keeps shipping/);
  await noIdle.close();

  let parked = posting;
  for (const truck of parked.fleet) parked = moveTruck(parked, truck.id, 'idle');
  const alerts = await game(parked);
  const gaps = forecastDay(parked).shortage;
  async function alertDetail() {
    await action(alerts, 'figure', 'Short').tap();
    const label = await alerts.locator('dialog').innerText();
    await close(alerts);
    return label;
  }
  const labels = [await alertDetail()];
  for (const gap of gaps) {
    await action(alerts, 'alerts').tap();
    labels.push(await alertDetail());
  }
  assert.equal(new Set(labels).size, gaps.length);
  assert.equal(labels.at(-1), labels[0]);
  await alerts.close();

  const growth = advanceDay(posting);
  growth.growth.offers.westbank = growth.day;
  growth.cash = 15000;
  const late = await game(growth);
  await action(late, 'tab', 'contract').click();
  await action(late, 'tray').click();
  await action(late, 'read', 'westbank').click();
  await action(late, 'first').click();
  await action(late, 'open-site', 'westbank').click();
  const expanded = await saved(late);
  assert(expanded.nodes.westbank);
  assert.equal(expanded.priority, 'crossroads-westbank-materials');
  await action(late, 'tab', 'fleet').click();
  await action(late, 'buy').click();
  await action(late, 'order', 'refrigerated').click();
  assert.equal((await saved(late)).fleet.at(-1).type, 'refrigerated');
  const units = (await saved(late)).fleet;
  assert.equal(await late.locator('.roster-row .truck-art').count(), units.length);
  for (const type of ['standard', 'flatbed', 'refrigerated']) {
    const unit = units.find((t) => t.type === type);
    const src = await action(late, 'truck', unit.id).locator('img').getAttribute('src');
    assert.match(src, new RegExp('/' + type + '[-.]'));
  }
  await action(late, 'buy').click();
  await action(late, 'dock').click();
  assert((await saved(late)).loadingDock);
  await late.close();
  assert.deepEqual(errors, []);
  console.log(
    'Live atlas, bookings, route agreements, expansion, roster, purchases, maintenance, policy, accounts and reload checks passed.',
  );
} finally {
  await browser.close();
}
