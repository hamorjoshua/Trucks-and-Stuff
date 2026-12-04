import { chromium } from 'playwright-core';
import { mkdtemp, rm, mkdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { reviewSave } from './review-save.mjs';
const dir = await mkdtemp(join(tmpdir(),'dispatch-day-'));
const output = new URL('./live-review/',import.meta.url);
await mkdir(output,{recursive:true});
const browser = await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
try {
  const page = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1.5});
  await page.addInitScript(save => localStorage.setItem('trucks-and-stuff-v1',JSON.stringify({...save,speed:0,savedAt:Date.now()})),reviewSave(2));
  await page.addInitScript(() => {
    window.cues = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(when,...args) {
      window.cues.push({time:performance.now()/1000 + when-this.context.currentTime,duration:this.buffer.duration});
      return start.call(this,when,...args);
    };
  });
  await page.goto(process.env.UI_URL ?? 'http://localhost:3173');
  await page.evaluate(()=>document.fonts.ready);
  await page.getByRole('button',{name:'Sound off'}).click();
  await page.waitForLoadState('networkidle');
  const start = new Date();
  await page.clock.install({time:start});
  await page.clock.pauseAt(new Date(start.getTime()+1000));
  const center = loc => loc.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  let frame=0;
  const begin = await page.evaluate(()=>performance.now()/1000);
  async function hold(frames) {
    for (let i=0;i<frames;i++) {
      await page.clock.runFor(50);
      await page.screenshot({path:join(dir,String(frame++).padStart(4,'0')+'.jpg'),quality:85});
    }
  }
  const click = selector => page.locator(selector).first().evaluate(el=>el.click());
  await hold(14);
  await click('[data-action=tab][data-value=fleet]');
  const tag = page.locator('[data-lane=idle] .truck-set').first();
  const id = await tag.getAttribute('data-truck');
  await center(tag); await hold(12); await tag.evaluate(el=>el.click()); await hold(10);
  const plate = page.locator('[data-destination=crossroads-northmarket-food]');
  await center(plate); await hold(8); await plate.evaluate(el=>el.click());
  assert.equal(await page.locator(`.hook-row[data-lane=crossroads-northmarket-food] [data-truck="${id}"]`).count(),1);
  await hold(22);
  await click('[data-action=tab][data-value=contracts]');
  const accept=page.locator('[data-action=accept]').first();
  await center(accept); await hold(16); await accept.evaluate(el=>el.click()); await hold(24);
  assert(await page.locator('.strike[data-inked]').count());
  await click('[data-action=tab][data-value=fleet]');
  await page.evaluate(()=>scrollTo(0,0)); await hold(14);
  await click('.punch-day'); await hold(5);
  await center(page.locator(`.truck-set[data-truck="${id}"]`)); await hold(24);
  assert.equal(await page.locator('.timeclock strong').textContent(),'03');
  const samples = await Promise.all(['punch','stamp','click','ratchet','slide'].map(async name => {
    const path = new URL('../../public/office/'+name+'.wav',import.meta.url).pathname;
    const pcm = await readFile(path);
    return {path,name,duration:(pcm.length-44)/48000};
  }));
  const inputs = [];
  const tracks = [];
  const heard = new Set();
  for (const cue of await page.evaluate(()=>window.cues)) {
    const sample = samples.find(s=>Math.abs(s.duration-cue.duration)<.001);
    if (!sample) throw Error('Unknown audio sample');
    inputs.push('-i',sample.path);
    heard.add(sample.name);
    const delay = Math.max(0,Math.round((cue.time-begin)*1000));
    tracks.push(`[${tracks.length+1}:a]adelay=${delay}:all=1[a${tracks.length}]`);
  }
  for (const effect of ['slide','stamp','punch']) assert(heard.has(effect),effect+' missing from recording');
  const mix = tracks.join(';')+';'+tracks.map((_,i)=>`[a${i}]`).join('')+`amix=inputs=${tracks.length}:normalize=0[audio]`;
  execFileSync('ffmpeg',['-loglevel','error','-y','-framerate','20','-i',join(dir,'%04d.jpg'),...inputs,
    '-filter_complex',mix,'-map','0:v','-map','[audio]','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2',
    '-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-crf','18','-movflags','+faststart',new URL('played-day.mp4',output).pathname]);
} finally {await browser.close();await rm(dir,{recursive:true,force:true});}
