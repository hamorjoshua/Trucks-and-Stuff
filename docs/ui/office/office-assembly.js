// A single silhouette punches through paper, ink and the carbon edge. Ending
// the loop before the lower margin prevents half-holes on variable-height forms.
const formObservers = new WeakMap();
export function fitForms(root) {
  for (const form of root.querySelectorAll(".sheet,.bill,.receipt,.away-stack")) {
    if (formObservers.has(form)) continue;
    function punch() {
      if (!form.isConnected) { observer.disconnect(); return; }
      const w = form.offsetWidth, h = form.offsetHeight;
      let path = `M0 0h${w}v${h}H0z`;
      for (let y=9; y<h-5; y+=16)
        for (const x of [8,w-8])
          path += `M${x-2.5} ${y}a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0z`;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><path fill-rule="evenodd" d="${path}"/></svg>`;
      form.style.maskRepeat = "no-repeat";
      form.style.maskImage = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
    }
    const observer = new ResizeObserver(punch);
    formObservers.set(form, observer);
    observer.observe(form);
    punch();
  }
}
