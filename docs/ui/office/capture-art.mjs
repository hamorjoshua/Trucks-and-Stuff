// Serve the repository root and set OFFICE_URL to that origin before running.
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
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(origin + "/docs/ui/office/specimen.html");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(dir, "art-390.png") });
  await page.screenshot({ path: join(dir, "art-full.png"), fullPage: true });

  // Keep the exact approved frame sequence. Record sound starts on the same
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
  await page.clock.pauseAt(new Date("2026-12-03T00:01:00Z"));
  await page.locator('[data-action="sound"]').click();
  await page.waitForFunction(() => window.cues.length > 0);
  const begin = await page.evaluate(() => {
    scrollTo(0, 0);
    window.cues = [];
    return performance.now() / 1000;
  });
  const cdp = await page.context().newCDPSession(page);
  let frame = 0;
  async function frames(count) {
    for (let i = 0; i < count; i++) {
      await page.clock.runFor(40);
      const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
      await writeFile(
        join(temp, String(frame++).padStart(4, "0") + ".png"),
        Buffer.from(shot.data, "base64"),
      );
    }
  }
  await frames(12);
  for (const [action, hold] of [
    ["assign", 18],
    ["accept", 20],
    ["day", 22],
    ["assign", 18],
    ["day", 18],
  ]) {
    await page
      .locator('[data-action="' + action + '"]')
      .evaluate((el) => el.click());
    await frames(hold);
  }
  const rate = 24000;
  const track = new Float32Array((frame / 25) * rate);
  const cues = await page.evaluate(() => window.cues);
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
    join(temp, "%04d.png"),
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
    join(dir, "office-art-motion.mp4"),
  ]);
} finally {
  await browser.close();
  await rm(temp, { recursive: true, force: true });
}
