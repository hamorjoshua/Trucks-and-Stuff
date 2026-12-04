// Run against the live game, with UI_URL pointing at the dev server.
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { reviewSave } from './review-save.mjs';
import assert from 'node:assert/strict';

const directory = new URL('./live-review/',import.meta.url).pathname;
const browser = await chromium.launch({executablePath:process.env.CHROMIUM ?? '/usr/bin/chromium',args:['--no-sandbox']});
const tabs = ['Network','Fleet','Contracts','Logbook','Rules'];
try {
  for (const [day,tended] of [[2,false],[30,false],[30,true]]) {
    const save = reviewSave(day,tended);
    const dir = directory+'day-'+day+(tended ? '-tended/' : '/');
    await mkdir(dir,{recursive:true});
    for (const scale of [1,3]) {
      const page = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:scale,reducedMotion:'reduce'});
      page.on('pageerror',error => {throw error;});
      await page.addInitScript(state => localStorage.setItem('trucks-and-stuff-v1',JSON.stringify({...state,speed:0,savedAt:Date.now()})),save);
      await page.goto(process.env.UI_URL ?? 'http://localhost:3173');
      await page.addStyleTag({content:'* {content-visibility:visible!important;contain-intrinsic-size:none!important}'});
      for (const name of tabs) {
        await page.getByRole('button',{name,exact:true}).click();
        if (name === 'Rules') {
          await page.addStyleTag({content:`#app {display:none} .live-office dialog.rules-sheet[open] {position:absolute;inset:0 auto auto 50%;translate:-50% 0;margin:0;height:auto;max-height:none;overflow:visible} dialog::backdrop {background:#626747} .rules-sheet > header {position:static}`});
          await page.evaluate(() => {const sheet=document.querySelector('dialog');sheet.scrollTop=0;document.body.style.height=sheet.offsetHeight+'px';});
        }
        await page.evaluate(async () => {window.scrollTo(0,0);await document.fonts.ready;});
        await page.waitForLoadState('networkidle');
        assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), name+' overflow');
        const path = dir+name+'-'+scale+'x.jpg';
        await page.screenshot({path,fullPage:true,type:'jpeg',quality:83,animations:'disabled'});
        if (scale === 1) execFileSync('python',['-c','from PIL import Image; import sys; Image.open(sys.argv[1]).convert("L").save(sys.argv[2],quality=86)',path,dir+name+'-gray.jpg']);
        console.log(path);
      }
      await page.close();
    }
  }
} finally { await browser.close(); }
