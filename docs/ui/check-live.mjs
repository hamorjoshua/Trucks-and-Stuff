import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { AWAY_BLOCK_MS, DAY_MS } from '../../src/sim.js';
import { reviewSave } from './review-save.mjs';

const url = process.env.UI_URL ?? 'http://localhost:3173';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM ?? '/usr/bin/chromium',args:['--no-sandbox']});
try {
  for (const reduced of [false,true]) for (const rate of [1,10]) {
    const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:reduced ? 'reduce' : 'no-preference'});
    await page.clock.install({time:new Date('2026-01-01T00:00:00Z')});
    await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
    await page.addInitScript(({state,away}) => {
      localStorage.setItem('trucks-and-stuff-v1',JSON.stringify({...state,awayEnabled:true,savedAt:Date.now()-away,speed:0}));
      window.starts=[];
      document.addEventListener('office-motion-start',e=>window.starts.push(e.detail));
    },{state:reviewSave(2),away:AWAY_BLOCK_MS*2});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    assert(await page.getByText('2 away-work batches completed').isVisible());
    await page.getByRole('button',{name:'Fleet',exact:true}).click();
    const tag = page.locator('.truck-set[data-truck="5"]');
    const original = await tag.elementHandle();
    const clock = await page.locator('.timeclock').elementHandle();
    await page.getByRole('button',{name:'Run at '+rate+'×'}).click();
    await page.waitForLoadState('networkidle');
    const repeated=[];
    page.on('request',req=>{if(req.resourceType()==='image') repeated.push(req.url());});
    await page.clock.runFor(Math.ceil(DAY_MS/rate)+450);
    assert.equal(await clock.evaluate(el=>el.isConnected && el.querySelector('strong').textContent),'03');
    assert(await original.evaluate(el=>el.isConnected));
    const starts = await page.evaluate(()=>window.starts);
    for (const key of ['clock','odometer-5']) {
      assert.equal(starts.filter(e=>e.key===key).length,1,key+' event count');
      assert.equal(starts.find(e=>e.key===key).mode,reduced ? 'fade' : 'motion');
    }
    assert.deepEqual(repeated,[],'Art requested again while the office was running');
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(rate+'×, '+(reduced ? 'reduced' : 'full')+' motion, one punch and odometer event, stable plates, two away batches.');
  }
  for (const width of [360,375,390,414,430]) {
    const page = await browser.newPage({viewport:{width,height:844}});
    await page.addInitScript(state=>localStorage.setItem('trucks-and-stuff-v1',JSON.stringify({...state,speed:0,savedAt:Date.now()})),reviewSave(30));
    await page.goto(url);
    await page.addStyleTag({content:'* {content-visibility:visible!important}'});
    for (const tab of ['Network','Fleet','Contracts','Logbook','Rules']) {
      await page.getByRole('button',{name:tab,exact:true}).click();
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tab+' overflows at '+width);
      const undersized = await page.evaluate(()=>[...document.querySelectorAll('button,summary,input,a')].filter(el=>el.checkVisibility() && el.offsetHeight && (el.offsetWidth<44 || el.offsetHeight<44)).map(el=>el.textContent));
      assert.deepEqual(undersized,[],tab+' tap targets at '+width);
    }
    await page.close();
    console.log(width+' px, all four tabs and Rules fit, 44 px targets.');
  }
} finally {await browser.close();}
