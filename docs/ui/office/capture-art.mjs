// Serve the repository root and set OFFICE_URL to that origin before running.
import { checkAssembly } from "./assembly-check.mjs";
import { chromium } from "playwright-core";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const origin = process.env.OFFICE_URL ?? "http://localhost:3194";
const dir = fileURLToPath(new URL("./", import.meta.url));
const temp = await mkdtemp(join(tmpdir(), "dispatch-capture-"));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
  });
  await page.goto(origin + "/docs/ui/office/specimen.html");
  await page.evaluate(() => document.fonts.ready);
  if (
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  )
    throw new Error("The specimen exceeds its 390 px viewport");
  await page.screenshot({ path: join(dir, "round9-390-3x.png") });
  await page.screenshot({
    path: join(dir, "round9-full-3x.png"),
    fullPage: true,
  });

  // Capture at the phone's native layout and device scale, including the
  // hook above the tag. A locator alone would clip overhanging hardware.
  async function detail(selector, name, padding = 6, below = 0) {
    const target = page.locator(selector).first();
    await target.evaluate(el => el.scrollIntoView({ block: "center" }));
    const clip = await target.evaluate((el, [pad, extra]) => {
      const box = el.getBoundingClientRect();
      const x = Math.max(0, box.left - pad);
      const y = Math.max(0, box.top - pad);
      return { x, y, width: Math.min(innerWidth, box.right + pad) - x,
        height: Math.min(innerHeight, box.bottom + pad + extra) - y };
    }, [padding, below]);
    await page.screenshot({ path: join(dir, "round9-" + name + "-3x.png"), clip });
  }
  await detail(".wall-map","map",6);
  await detail(".board","board",6);
  await detail(".timeclock","clock",6);
  await detail('[data-action="accept"]',"stamp-rest",10);
  await detail(".stamp-box","stamp-box",6);
  const board = page.locator(".clipboard");
  await board.evaluate(el => el.scrollIntoView({block:"center"}));
  const rect = await board.boundingBox();
  await page.screenshot({path:join(dir,"round9-clipboard-clip-3x.png"), clip:{
    x:rect.x+rect.width*.23, y:rect.y, width:rect.width*.54, height:rect.height*.37}});
  for(const [selector,name] of [
    ['[data-truck="5"]',"closed-ring"],['[data-truck="9"]',"thread-flatbed"],['[data-truck="5"]',"thread-standard"],
    ['[data-lane="idle"]',"idle"],['[data-lane="crossroads-northmarket-food"]',"lane"],
    [".bill","filled-form"],[".adding","tally"],[".spike","spike"],[".map-face","pins"],[".map-key","legend"],
    [".dispatch-letter","quarry-letter"],[".tideway","tideway-letter"],[".book-tabs","binder-tabs"],[".binder","binder"]
  ]) await detail(selector,name,6);
  await page.locator(".assignments").screenshot({path:join(dir,"round9-board-3x.png")});
  for(const id of ["network","fleet","contracts","logbook"]){
    await page.locator('.file-drawer a[href="#'+id+'"]').click();
    await page.waitForSelector('.file-drawer a[href="#'+id+'"][aria-current]');
    await page.locator(".file-drawer").screenshot({path:join(dir,"round9-nav-"+id+"-3x.png")});
  }
  async function boundaries(prefix) {
    const bands = page.locator(".surface-band");
    for(let i=0;i<await bands.count();i++){
      const band=bands.nth(i);
      const y=await band.evaluate(el=>{
        const seam=el.getBoundingClientRect().top+scrollY;
        scrollTo(0,seam-innerHeight/2);
        return el.getBoundingClientRect().top;
      });
      await page.screenshot({path:join(dir,`round9-${prefix}-boundary-${i+1}-3x.png`),
        clip:{x:0,y:Math.round(y)-32,width:390,height:72}});
    }
  }
  await boundaries("static");
  // Exposed material beside the phone-width composition. One source texel
  // maps to one CSS pixel and one output pixel in this viewport.
  const samples=await browser.newPage({viewport:{width:1000,height:844},deviceScaleFactor:1});
  await samples.goto(origin+"/docs/ui/office/specimen.html");
  for(const plane of ["wall","desk"]){
    const band=samples.locator(`[data-plane="${plane}"]`).first();
    await band.evaluate(el=>el.scrollIntoView({block:"start"}));
    const box=await band.boundingBox();
    await samples.screenshot({path:join(dir,`round9-${plane}-1x.png`),
      clip:{x:18,y:box.y+25,width:210,height:130}});
  }
  // The opening fleet contains no reefer. Buy one with day-two cash in
  // an isolated review roster to verify the third tag at the same scale.
  const reefer = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:3});
  await reefer.goto(origin+"/docs/ui/office/specimen.html");
  await reefer.evaluate(async()=>{
    const sim=await import("../../../src/sim.js");
    const {keyBoard}=await import("../../../src/office/stations.js");
    const state=sim.buyTruck(sim.advanceDay(sim.newGame(0)),"refrigerated");
    document.querySelector(".board").outerHTML=keyBoard(state,null);
  });
  await reefer.evaluate(()=>document.fonts.ready);
  await reefer.locator('[data-truck="10"]').screenshot({path:join(dir,"round9-thread-reefer-3x.png")});
  await reefer.close();
  await samples.close();
  async function checkPhone() {
    for (const width of [360, 430, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await checkAssembly(page);
    }
    const issues = await page.evaluate(() => {
      const issues = [];
      if (document.documentElement.scrollWidth > innerWidth) issues.push("overflow");
      for (const el of document.querySelectorAll("button, a")) {
        if (el.offsetWidth < 44 || el.offsetHeight < 44) issues.push(el.textContent);
      }
      const press = document.querySelector('[data-action="accept"]');
      if (!press || !getComputedStyle(press,"::before").backgroundImage.includes("/press-side.webp"))
        issues.push("Contract press is missing its painted face");
      for (const sticker of document.querySelectorAll(".sticker")) {
        const box = sticker.getBoundingClientRect();
        for (const line of sticker.children) {
          const range = document.createRange();
          range.selectNodeContents(line);
          const text = range.getBoundingClientRect();
          if (text.left < box.left + 6 || text.right > box.right - 6 ||
              text.top < box.top + 5 || text.bottom > box.bottom - 5)
            issues.push("Sticker padding: " + line.textContent);
        }
      }
      const labels = [...document.querySelectorAll(".pin, .freight-tag")];
      for (const [i, el] of labels.entries()) {
        const a = el.getBoundingClientRect();
        for (const other of labels.slice(i + 1)) {
          const b = other.getBoundingClientRect();
          if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
            issues.push(el.textContent + " overlaps " + other.textContent);
        }
      }
      return issues;
    });
    if (issues.length) throw new Error(issues.join(", "));
  }
  await checkPhone();

  // Follow the approved action sequence. Record sound starts on the same
  // virtual clock and mix the original PCM at those offsets for the video.
  const sounds = await Promise.all(
    ["punch", "stamp", "click", "ratchet", "slide"].map(async (name) => {
      const wav = await readFile(
        new URL("../../../public/office/" + name + ".wav", import.meta.url),
      );
      return { name, pcm: wav.subarray(44) };
    }),
  );
  await page.addInitScript(() => {
    window.cues = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when, ...args) {
      window.cues.push({
        duration: this.buffer.duration,
        time: performance.now() / 1000 + (when - this.context.currentTime),
      });
      return start.call(this, when, ...args);
    };
  });
  await page.clock.install({ time: new Date("2026-12-03") });
  await page.goto(origin + "/docs/ui/office/motion.html");
  await page.evaluate(() => document.fonts.ready);
  await checkPhone();
  await boundaries("motion");
  await page.clock.pauseAt(new Date("2026-12-03T00:01:00Z"));
  await page.locator('[data-action="sound"]').click();
  await page.waitForFunction(() => window.cues.length > 0);
  const begin = await page.evaluate(() => {
    scrollTo(0, 0);
    window.cues = [];
    return performance.now() / 1000;
  });

  let frame = 0;
  async function frames(count) {
    for (let i = 0; i < count; i++) {
      await page.clock.runFor(40);
      const shot = await page.screenshot({
        type: "jpeg",
        quality: 89,
        scale: "device",
      });
      await writeFile(
        join(temp, String(frame++).padStart(4, "0") + ".jpg"),
        shot,
      );
    }
  }
  // Move a working truck between staffed lanes; keep both plates in shot.
  await page.locator('[data-truck="5"]').evaluate(el=>el.closest(".board").scrollIntoView({block:"start"}));
  await frames(18);
  await page.locator('[data-truck="5"]').evaluate(el=>el.click());
  await frames(18);
  await page.locator('[data-destination="bayport-crossroads"]').evaluate(el=>el.click());
  await frames(43);
  if (!await page.locator('[data-lane="bayport-crossroads"] [data-truck="5"]').count())
    throw new Error("Recorded move did not reach its destination");
  execFileSync("ffmpeg",["-loglevel","error","-y","-framerate","25","-i",join(temp,"%04d.jpg"),"-frames:v",String(frame),"-c:v","libx264","-threads","2","-pix_fmt","yuv420p","-movflags","+faststart",join(dir,"round9-reassignment.mp4")]);
  await frames(12);
  for (const [action, hold] of [
    ["speed-1", 6], ["speed-4", 6], ["speed-10", 6], ["speed-10", 6],
    ["assign", 18],
    ["accept", 20],
    ["day", 22],
    ["assign", 18],
    ["day", 18],
  ]) {
    const control = page.locator('[data-action="' + action + '"]');
    await control.evaluate(el => el.scrollIntoView({ block: "center" }));
    await frames(4);
    await control.evaluate(el => el.click());
    if(action === "accept") {
      await frames(6);
      const pressing = await page.locator(".strike").evaluate(el =>
        !el.hasAttribute("data-finished") && Number(el.style.getPropertyValue("--top")) === 1 &&
        Math.abs(parseFloat(el.style.getPropertyValue("--lift"))) < 1);
      if (!pressing) throw new Error("Capture missed stamp contact");
      await detail(".strike","stamp-pressing",12);
      await frames(hold-6);
      await detail(".strike","stamp-imprint",12);
    } else await frames(hold);
  }
  const cues = await page.evaluate(() => window.cues);
  // Hold still on the full board, mounted print and manual after the approved
  // event sequence so the review recording also shows the physical objects.
  await page.goto(origin + "/docs/ui/office/specimen.html");
  await page.evaluate(() => document.fonts.ready);
  for (const selector of [".board", ".wall-map", ".binder"]) {
    await page
      .locator(selector)
      .evaluate((el) => el.scrollIntoView({ block: "start" }));
    const still = await page.screenshot({
      type: "jpeg",
      quality: 89,
      scale: "device",
    });
    for (let i = 0; i < 35; i++) {
      await writeFile(
        join(temp, String(frame++).padStart(4, "0") + ".jpg"),
        still,
      );
    }
  }
  const rate = 24000;
  const track = new Float32Array((frame / 25) * rate);
  const heard = new Set();
  for (const cue of cues) {
    // The five generated takes have unique durations. Decoding can resample
    // by one frame, so match within a millisecond.
    const sample = sounds.find(
      (s) => Math.abs(s.pcm.length / (2 * rate) - cue.duration) < 0.001,
    );
    if (!sample) throw new Error("Unrecognized sound in recording");
    heard.add(sample.name);
    const offset = Math.round((cue.time - begin) * rate);
    for (
      let i = 0;
      i < sample.pcm.length / 2 && offset + i < track.length;
      i++
    ) {
      if (offset + i >= 0)
        track[offset + i] += sample.pcm.readInt16LE(2 * i) * 0.72;
    }
  }
  if (heard.size !== sounds.length)
    throw new Error("Missing sound. Recorded " + [...heard].join(", "));
  const pcm = Buffer.alloc(track.length * 2);
  track.forEach((v, i) =>
    pcm.writeInt16LE(Math.round(Math.max(-32768, Math.min(32767, v))), i * 2),
  );
  await writeFile(join(temp, "audio.pcm"), pcm);
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-y",
    "-framerate",
    "25",
    "-i",
    join(temp, "%04d.jpg"),
    "-f",
    "s16le",
    "-ar",
    "24000",
    "-ac",
    "1",
    "-i",
    join(temp, "audio.pcm"),
    "-c:v",
    "libx264",
    "-threads",
    "2",
    "-crf",
    "21",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "64k",
    "-movflags",
    "+faststart",
    join(dir, "round9-motion.mp4"),
  ]);
} finally {
  await browser.close();
  await rm(temp, { recursive: true, force: true });
}
