import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { DAY_MS } from "../../../src/sim.js";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  for (const reduced of [false, true])
    for (const speed of [1, 10]) {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        reducedMotion: reduced ? "reduce" : "no-preference",
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
      await page.goto(
        process.env.MOTION_URL ??
          "http://localhost:3194/docs/ui/office/motion.html",
      );
      await page.waitForSelector("#wear .digit-window");
      await page.clock.pauseAt(new Date("2026-01-01T00:01:00Z"));
      await page.evaluate(() => {
        window.starts = [];
        document.addEventListener("office-motion-start", (e) =>
          window.starts.push(e.detail),
        );
      });
      const carries = await page.evaluate(async () => {
        const { drums } = await import("../../../src/office-motion.js");
        const meter = document.createElement("div");
        const paint = drums(meter, 10000, 9999, 5);
        paint(0.5, 9999.5);
        const moving = [...meter.querySelectorAll(".digit-reel")].map(
          (reel) => reel.style.transform,
        );
        paint(1, 10000);
        return {
          moving,
          digits: [...meter.querySelectorAll(".digit-reel")]
            .map((reel) => reel.dataset.digit)
            .join(""),
        };
      });
      assert.deepEqual(carries, {
        moving: Array(5).fill("translateY(-0.5em)"),
        digits: "10000",
      });
      const act = (action) =>
        page.locator(`[data-action="${action}"]`).evaluate((el) => el.click());
      await act("assign");
      await act("accept");
      await page.clock.runFor(32);
      const before = await page.evaluate(() => window.starts.length);
      const repaint = () =>
        page.evaluate(async () => {
          const { render } = await import("../../../src/office/motion.js");
          render();
          render();
        });
      await repaint();
      assert.equal(await page.evaluate(() => window.starts.length), before);
      if (reduced)
        assert(
          await page.evaluate(() =>
            [...document.querySelectorAll("#scene [style]")].every(
              (el) =>
                !el.style.transform ||
                ["translateY(0em)", "scaleY(0)", "scaleY(1)"].includes(
                  el.style.transform,
                ),
            ),
          ),
        );
      await page.clock.runFor(650);
      await act("speed-" + speed);
      const startDay = Number(
        await page.locator(".timeclock strong").textContent(),
      );
      for (let i = 1; i <= 3; i++) {
        const previousCount = await page.evaluate(() => window.starts.length);
        // The previous observation already consumed 550 ms of this day.
        await page.clock.fastForward(DAY_MS / speed - (i === 1 ? 0 : 550));
        await page.clock.runFor(550);
        assert.equal(
          Number(await page.locator(".timeclock strong").textContent()),
          startDay + i,
        );
        const events = await page.evaluate(() => window.starts);
        const keys = events.slice(previousCount).map((event) => event.key);
        assert.equal(
          new Set(keys).size,
          keys.length,
          "One response per object per day",
        );
        const daily = events.filter(
          (e) => e.key === (speed === 1 ? "clock" : "fast-day"),
        );
        assert.deepEqual(
          daily.map((e) => e.value),
          Array.from({ length: i }, (_, j) => startDay + j + 1),
        );
        await repaint();
        assert.equal(
          await page.evaluate(() => window.starts.length),
          events.length,
        );
      }
      const events = await page.evaluate(() => window.starts);
      assert.equal(
        events.filter(
          (e) => e.key === "contract" && e.value.endsWith("/accepted"),
        ).length,
        1,
      );
      assert(events.some((e) => e.key === "pallets"));
      if (reduced) assert(events.every((e) => e.mode === "fade"));
      if (speed === 1) {
        assert(events.some((e) => e.key === "wear"));
        assert(events.some((e) => e.key === "confidence"));
      } else assert(!events.some((e) => e.key === "clock"));
      assert.deepEqual(errors, []);
      await page.close();
      console.log(`Passed ${speed}× · ${reduced ? "reduced" : "full"} motion`);
    }
} finally {
  await browser.close();
}
