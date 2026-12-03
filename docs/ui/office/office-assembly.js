// A 23 px radius circle is split at the two load points. Both bores are
// ten pixels either side of the lowest point, on the same circumference.
const bearingY = 31 + Math.sqrt(23**2 - 10**2);
const nearWire = `M26 ${bearingY} A23 23 0 1 1 46 ${bearingY}`;
const farWire = `M46 ${bearingY} A23 23 0 0 1 26 ${bearingY}`;

function wire(path, side) {
  return `<svg class="thread ${side}" viewBox="0 0 72 58" aria-hidden="true" fill="none" stroke-linecap="round">
    <path d="${path}" stroke="#3d3a30" stroke-width="3.6"/>
    <path d="${path}" stroke="#a8a696" stroke-width="2.7"/>
    <path d="${path}" transform="translate(-.35,-.55)" stroke="#e0dcc7" stroke-width=".85"/>
    ${side === "near" ? '<path d="M38 9.7 Q50 10 55 17" stroke="#69695c" stroke-width="1.3"/>' : ""}
  </svg>`;
}

class PegField extends HTMLElement {
  connectedCallback() {
    if (this.observer) return;
    for (const tag of this.querySelectorAll(":scope > .keytag")) {
      const set = document.createElement("div");
      set.className = "hang-set";
      tag.replaceWith(set);
      set.innerHTML = wire(farWire,"far") + '<i class="key" aria-hidden="true"></i>';
      set.append(tag);
      set.insertAdjacentHTML("beforeend",wire(nearWire,"near"));
      const hook = document.createElement("i");
      hook.className = "wire-hook";
      hook.setAttribute("aria-hidden","true");
      this.append(hook);
    }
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
    const sets = [...this.querySelectorAll(".hang-set")];
    const hooks = this.querySelectorAll(".wire-hook");
    const grid = value => 12 + 24 * Math.round((value-12)/24);
    let bottom = 0;
    sets.forEach((set,i) => {
      const small = i > 0;
      const narrow = width < 304;
      const x = grid(small && !narrow ? width*(i === 1 ? .14 : .63) : width/2-(small?37:65));
      const y = small ? 300+(narrow?(i-1)*192:0) : 36;
      set.style.left = x-36+"px";
      set.style.top = y+6-8+"px";
      hooks[i].style.left = x+"px";
      hooks[i].style.top = y+"px";
      bottom = Math.max(bottom,y+40+(small?132:220));
    });
    this.style.height = Math.ceil((bottom+12)/24)*24+"px";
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
