import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { fileURLToPath } from "node:url";
const url =
  (process.env.UI_URL ?? "http://localhost:3173") + "/docs/ui/compositions/";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  for (const scale of [1, 3]) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: scale,
    });
    page.on("pageerror", (e) => {
      throw e;
    });
    for (const [name, query] of [
      ["route", "?sheet=route"],
      ["contract", "?view=contracts"],
      ["fleet", "?view=fleet"],
      ["controls", "?view=controls"],
    ]) {
      await page.goto(url + query);
      await page.waitForSelector("main");
      await page.evaluate(() => document.fonts.ready);
      if (name === "contract") {
        await page
          .getByRole("button", { name: "Sound off", exact: true })
          .click();
        await page.waitForLoadState("networkidle");
        await page
          .getByRole("button", { name: "Accept agreement", exact: true })
          .click();
        assert.equal(await page.locator(".accepted").innerText(), "ACCEPTED");
        // Hold the instant after contact; the actual accepted transaction is on screen.
        await page.locator(".impression").evaluate((el) => {
          for (const animation of el.getAnimations({ subtree: true })) {
            animation.pause();
            animation.currentTime = 285;
          }
        });
      }
      await page.waitForLoadState("networkidle");
      const sizes = await page.evaluate(() => ({
        height: document.documentElement.scrollHeight,
        width: document.documentElement.scrollWidth,
        header: document.querySelector("nav").getBoundingClientRect().bottom,
        sheet: document.querySelector("dialog[open]")?.clientHeight,
      }));
      assert.equal(sizes.width, 390);
      console.log(name, scale, sizes);
      await page.screenshot({
        path: fileURLToPath(
          new URL(name + "-" + scale + "x.png", import.meta.url),
        ),
      });
    }
    await page.close();
  }
} finally {
  await browser.close();
}
