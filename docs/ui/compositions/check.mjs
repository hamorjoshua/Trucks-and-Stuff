import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { DAY_MS, FAIRHAVEN_COST } from "../../../src/sim.js";
import { reviewSave } from "../review-save.mjs";
const url =
  (process.env.UI_URL ?? "http://localhost:3173") + "/docs/ui/compositions/";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  for (const width of [360, 375, 390, 414, 430]) {
    const p = await browser.newPage({ viewport: { width, height: 844 } });
    p.on("pageerror", (error) => {
      throw error;
    });
    for (const query of [
      "",
      "?sheet=route",
      "?view=fleet",
      "?view=contracts",
      "?view=controls",
    ]) {
      await p.goto(url + query);
      await p.waitForSelector("main");
      await p.evaluate(() => document.fonts.ready);
      const result = await p.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
        small: [...document.querySelectorAll("button")]
          .filter(
            (el) =>
              el.checkVisibility() &&
              (el.offsetWidth < 44 || el.offsetHeight < 44),
          )
          .map((el) => el.outerHTML),
      }));
      assert.equal(result.width, width, query + " overflow");
      assert.deepEqual(result.small, [], query + " tap target");
      if (width === 390) console.log(query || "map", result.height);
    }
    await p.close();
  }
  for (const reducedMotion of ["reduce", "no-preference"])
    for (const rate of [1, 10]) {
      const p = await browser.newPage({
        viewport: { width: 390, height: 844 },
        reducedMotion,
      });
      await p.clock.install();
      await p.goto(url);
      await p
        .getByRole("button", { name: "Run at " + rate + "×", exact: true })
        .click();
      await p.clock.runFor(DAY_MS / rate + 120);
      assert.equal(await p.locator(".day span").textContent(), "31");
      if (reducedMotion === "reduce")
        assert.equal(
          await p
            .locator(".map-truck")
            .first()
            .evaluate((el) => el.getAnimations().length),
          0,
        );
      await p.close();
    }
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await p.goto(url + "?view=contracts");
  await p.getByRole("button", { name: /Attachment/ }).click();
  assert.equal(await p.locator("dialog tbody tr").count(), 3);
  await p.getByRole("button", { name: "Close ×" }).click();
  await p.getByRole("button", { name: "Accept agreement" }).click();
  assert(await p.locator(".accepted").isVisible());
  assert.equal(
    await p.getByRole("button", { name: "Accept agreement" }).count(),
    0,
  );
  assert(
    (await p.locator(".cash").innerText()).includes(
      (reviewSave(30, true).cash - FAIRHAVEN_COST).toLocaleString("en-US"),
    ),
  );
  await p.getByRole("button", { name: "Fleet", exact: true }).click();
  const assigned = p.locator(".roster-row").filter({ hasText: "№ 7" });
  assert((await assigned.innerText()).includes("Fairhaven"));
  await assigned.click();
  await p.locator('[data-do="move:7:crossroads-lakeside-food"]').click();
  assert(
    (await p.locator("dialog").innerText()).includes("Crossroads → Lakeside"),
  );
  await p.close();
  console.log(
    "Phone geometry, rates, reduced motion, forecast, acceptance and reassignment passed.",
  );
} finally {
  await browser.close();
}
