import assert from "node:assert/strict";
import axe from "axe-core";

export async function checkVisuals(page, context) {
  if (!(await page.evaluate(() => Boolean(window.axe))))
    await page.addScriptTag({ content: axe.source });
  const result = await page.evaluate(async () => {
    const bounds = (el) => el.getBoundingClientRect();
    const visible = (el) =>
      el.checkVisibility() && bounds(el).width > 0 && bounds(el).height > 0;
    const text = [...document.body.querySelectorAll("*")].filter(
      (el) =>
        visible(el) &&
        [...el.childNodes].some(
          (node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim(),
        ),
    );
    const tiny = text.filter(
      (el) => parseFloat(getComputedStyle(el).fontSize) < 12,
    );
    const short = [
      ...document.querySelectorAll("button, a[href], select, input, summary"),
    ].filter((el) => visible(el) && bounds(el).height < 44);
    const chips = [...document.querySelectorAll(".network-map .lane-glyphs")];
    const obstacles = [
      ...document.querySelectorAll(".map-pin, .map-tag, .map-day"),
    ];
    const collisions = [];
    for (const chip of chips) {
      const a = bounds(chip);
      if (
        obstacles.some((el) => {
          const b = bounds(el);
          return (
            a.left < b.right &&
            a.right > b.left &&
            a.top < b.bottom &&
            a.bottom > b.top
          );
        })
      )
        collisions.push(chip.outerHTML.slice(0, 120));
      obstacles.push(chip);
    }
    const audit = await window.axe.run(document, {
      runOnly: ["color-contrast"],
    });
    return {
      tiny: tiny.map((el) => el.tagName + "." + el.className),
      short: short.map((el) => el.outerHTML.slice(0, 160)),
      collisions,
      contrast: audit.violations.flatMap((v) =>
        v.nodes.map((n) => n.failureSummary + " " + n.target),
      ),
    };
  });
  assert.deepEqual(
    result,
    { tiny: [], short: [], collisions: [], contrast: [] },
    context + ": " + JSON.stringify(result),
  );
}
