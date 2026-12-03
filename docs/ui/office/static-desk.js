import "./survey.js";
import { play, setSound } from "./sound.js";
import { fitForms } from "./office-assembly.js";
import { gestures } from "../../../src/office-motion.js";
import { clock, speedBox, pointSelector, mark } from "./desk-parts.js";

document.querySelector("office-clock").outerHTML = clock(2);
document.querySelector("office-speed").outerHTML = speedBox(1);
for (const element of document.querySelectorAll("[data-mark]"))
  element.outerHTML = mark(element.dataset.mark);
for (const [selector, symbol] of [
  [".keytag:not(.flatbed):not(.refrigerated)", "truck"], [".keytag.flatbed", "flatbed"],
  [".keytag.refrigerated", "reefer"], [".warn b", "warning"], [".risk b", "risk"],
  [".crest", "quarry"], [".memo", "vessel"], [".route .ticket-head span", "food"],
]) document.querySelector(selector)?.insertAdjacentHTML("afterbegin", mark(symbol));

document.addEventListener("click", event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  if (button.dataset.action.startsWith("speed-")) {
    pointSelector(button.parentElement, Number(button.dataset.action.slice(6)));
    setSound(true).then(() => play("click")).catch(() => {});
  } else if (button.dataset.action === "accept") {
    const stamp = document.createElement("strong");
    stamp.className = "stamp good";
    stamp.setAttribute("role", "status");
    stamp.textContent = "Accepted";
    button.replaceWith(stamp);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      stamp.animate(Array.from({ length: 13 }, (_, i) => ({ transform: gestures.stamp(i / 12) })), 220);
  }
});

fitForms(document);
