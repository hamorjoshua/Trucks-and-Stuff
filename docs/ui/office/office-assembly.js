// All positions are in CSS pixels. The peg centers are also the raster tile's
// drilling coordinates. A tag rotates about its eyelet when the game swings it.
const pitch = 24;
const fobs = [
  { width: 303, ratio: 884/366, eye: [.094,.511], column: 0, row: 3, angle: -.8 },
  { width: 270, ratio: 1210/330, eye: [.07,.516], column: 1, row: 9, angle: 1.1 },
  { width: 273, ratio: 1212/302, eye: [.077,.518], column: 0, row: 14, angle: -1.5 },
];

class PegField extends HTMLElement {
  connectedCallback() {
    if (this.observer) return;
    this.tags = [...this.querySelectorAll(".keytag")];
    this.querySelectorAll(".wire-hook").forEach(hook => hook.remove());
    this.tags.forEach(tag => {
      const eye = tag.querySelector(".eyelet");
      eye.innerHTML = '<i class="ring"></i><i class="key"></i>';
      const hook = document.createElement("i");
      hook.className = "wire-hook";
      hook.setAttribute("aria-hidden", "true");
      this.append(hook);
    });
    this.observer = new ResizeObserver(() => this.fit());
    this.observer.observe(this);
    this.fit();
  }
  disconnectedCallback() {
    this.observer?.disconnect();
    this.observer = null;
  }
  fit() {
    const width = this.clientWidth;
    if (!width) return;
    let bottom = 0;
    this.tags.forEach((tag, i) => {
      const fob = fobs[i];
      const rootX = pitch * (fob.column + .5);
      const rootY = pitch * (fob.row + .5);
      const eyeX = rootX + 30, eyeY = rootY + 2;
      const w = Math.min(fob.width, (width-eyeX-7)/(1-fob.eye[0]));
      const h = w/fob.ratio;
      Object.assign(tag.style, {
        width: w+"px", height: h+"px", left: (eyeX-w*fob.eye[0])+"px",
        top: (eyeY-h*fob.eye[1])+"px", rotate: fob.angle+"deg",
      });
      tag.style.setProperty("--eye-x", 100*fob.eye[0]+"%");
      tag.style.setProperty("--eye-y", 100*fob.eye[1]+"%");
      tag.style.setProperty("--key-length", w*.32+"px");
      const hook = this.querySelectorAll(".wire-hook")[i];
      hook.style.left = rootX+"px";
      hook.style.top = rootY+"px";
      bottom = Math.max(bottom,eyeY+h*(1-fob.eye[1]),eyeY+w*.32+12);
    });
    this.style.height = Math.ceil((bottom+5)/pitch)*pitch+"px";
  }
}
customElements.define("peg-field", PegField);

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
      form.style.maskImage = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
    }
    const observer = new ResizeObserver(punch);
    formObservers.set(form, observer);
    observer.observe(form);
    punch();
  }
}
