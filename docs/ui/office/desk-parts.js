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
  return `<svg class="ink-mark" viewBox="0 0 24 24" aria-hidden="true"><use href="../../../public/office/marks.svg#${name}"/></svg>`;
}

export function clock(day) {
  return `<div class="timeclock"><div class="slot"><div class="card"><span>Day</span><strong>${String(day).padStart(2,"0")}</strong></div></div><i class="clock-lip" aria-hidden="true"></i></div>`;
}

export function speedBox(speed) {
  return `<div class="speed-box" role="group" aria-label="Simulation speed" data-rate="${speed}">
    <i class="selector-knob" aria-hidden="true"></i>
    ${[1,4,10].map(rate => `<button type="button" data-action="speed-${rate}" aria-pressed="${rate === speed}" aria-label="${rate} times speed"></button>`).join("")}
  </div>`;
}

export function pointSelector(box, rate) {
  box.dataset.rate = rate;
  for (const button of box.querySelectorAll("button"))
    button.setAttribute("aria-pressed", Number(button.dataset.action.slice(6)) === rate);
}
