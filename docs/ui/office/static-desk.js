import "./survey.js";
import { play, setSound } from "./sound.js";
import { fitForms } from "./office-assembly.js";
import { clock, speedBox, pointSelector, mark, acceptedStamp, paintStrike, strikeDuration } from "./desk-parts.js";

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
    button.insertAdjacentHTML("afterend",acceptedStamp());
    const holder = button.nextElementSibling;
    button.remove();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    setSound(true).then(() => play("stamp", reduced ? 0 :
      Math.max(0,(start + strikeDuration*.5 - performance.now())/1000))).catch(() => {});
    function frame(now) {
      const t = reduced ? 1 : Math.min(1,(now-start)/strikeDuration);
      paintStrike(holder,t);
      if (t < 1) requestAnimationFrame(frame);
    }
    frame(start);
  }
});

fitForms(document);
