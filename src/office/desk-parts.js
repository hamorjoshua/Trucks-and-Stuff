import { art } from "./art.js";
// Grain is confined to an eroded interior. SourceGraphic supplies the continuous outline.
document.body.insertAdjacentHTML("afterbegin", `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs><filter id="printed-mark" x="0%" y="0%" width="100%" height="100%">
    <feMorphology in="SourceAlpha" operator="erode" radius="0.85" result="inside"/>
    <feTurbulence type="fractalNoise" baseFrequency=".72" numOctaves="2" seed="12"/>
    <feColorMatrix values="0 0 0 0 1  0 0 0 0 .96  0 0 0 0 .8  0 0 0 .24 -.06"/>
    <feComposite in2="inside" operator="in"/>
    <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode/></feMerge>
  </filter></defs></svg>`);
export function mark(name) {
  return `<svg class="ink-mark" viewBox="0 0 24 24" aria-hidden="true"><use href="${art("marks.svg")}#${name}"/></svg>`;
}

export function clock(day) {
  return `<div class="timeclock"><div class="slot"><div class="card"><span>Day</span><strong>${String(day).padStart(2,"0")}</strong></div></div><i class="clock-lip" aria-hidden="true"></i><button class="punch-day" data-action="day" aria-label="Punch the next day"><span>Punch day</span></button></div>`;
}

export function speedBox(speed) {
  return `<div class="speed-box" role="group" aria-label="Simulation speed" data-rate="${speed}">
    <i class="selector-knob" aria-hidden="true"></i>
    ${[1,4,10].map(rate => `<button type="button" data-action="speed-${rate}" aria-pressed="${rate === speed}" aria-label="Run at ${rate}×"></button>`).join("")}
  </div>`;
}

export function pointSelector(box, rate) {
  box.dataset.rate = rate;
  for (const button of box.querySelectorAll("button"))
    button.setAttribute("aria-pressed", Number(button.dataset.action.slice(6)) === rate);
}

export function acceptedStamp() {
  return '<span class="strike"><span class="stamp-box" aria-hidden="true">ACCEPTED<br>stamp here</span><b class="stamp good" role="status">Accepted</b></span>';
}

// Milliseconds from pick-up to release. The die makes contact halfway through.
export const strikeDuration = 400;
export function paintStrike(holder, t) {
  holder.toggleAttribute("data-finished", t >= 1);
  const contact = t >= .5;
  holder.toggleAttribute("data-inked", contact);
  const travel = Math.min(1, t / .43, (1-t) / .32);
  const lift = t < .5 ? Math.sin(Math.PI*t/.5)*9 : t < .66 ? 0 : Math.sin(Math.PI*(t-.66)/.34)*9;
  const style = holder.style;
  style.setProperty("--travel", (travel*64)+"px");
  style.setProperty("--lift", -lift+"px");
  style.setProperty("--blur", (1+lift*.45)+"px");
  style.setProperty("--turn", (-68*(1-travel))+"deg");
  style.setProperty("--side", 1-travel);
  style.setProperty("--top", travel);
}
