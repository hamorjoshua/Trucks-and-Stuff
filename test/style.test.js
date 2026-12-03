import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import postcss from "postcss";
import colors from "color-name";

test("component styles use root tokens for colors, type, spacing, radii and elevation", () => {
  const css = postcss.parse(
    readFileSync(new URL("../src/style.css", import.meta.url), "utf8"),
  );
  const names = new Set([
    ...Object.keys(colors),
    "transparent",
    "currentcolor",
  ]);
  const errors = [];
  css.walkDecls((decl) => {
    if (decl.parent.selector === ":root") return;
    const value = decl.value
      .replace(/var\(--[\w-]+\)/g, "")
      .replace(/url\([^)]*\)/g, "");
    const literal =
      /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|color|oklch|lab|hwb)\(|\d(?:px|r?em|[ds]?vh|[ds]?vw|%|pt|ch|fr|cqw|cqh)/i.test(
        value,
      );
    const named = (value.match(/[\w-]+/g) ?? []).some((word) =>
      names.has(word.toLowerCase()),
    );
    const tokenOnly =
      /^(?:(?:padding|margin)(?:-|$)|.*gap$|.*radius$|font-size$|.*shadow$)/.test(
        decl.prop,
      );
    const raw = tokenOnly && value.replace(/calc\(|\)|[\s+*/-]/g, "") !== "";
    if (literal || named || raw) errors.push(decl.toString());
  });
  assert.deepEqual(errors, []);
});
