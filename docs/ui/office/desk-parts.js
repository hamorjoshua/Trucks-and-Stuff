export function mark(name) {
  return `<svg class="ink-mark" viewBox="0 0 24 24" aria-hidden="true"><use href="../../../public/office/marks.svg#${name}"/></svg>`;
}

export function clock(day) {
  return `<div class="timeclock"><div class="slot"><div class="card"><span>Day</span><strong>${String(day).padStart(2,"0")}</strong></div></div></div>`;
}

export function speedBox(speed) {
  return `<div class="speed-box" role="group" aria-label="Simulation speed">${[1,4,10].map(rate =>
    `<button type="button" data-action="speed-${rate}" aria-pressed="${rate === speed}" aria-label="${rate} times speed"><span class="notch">${rate}×</span></button>`).join("")}${speed ? "" : '<span class="stop-window">Stop</span>'}</div>`;
}
