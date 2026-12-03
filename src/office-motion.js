// The desk owns the clock and the last resolved values. Replacing a physical
// object in the DOM only changes where the current frame is painted.
export class OfficeMotion {
  constructor(root) {
    this.root = root;
    this.records = new Map();
    this.running = new Set();
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)");
    this.frame = 0;
    this.reduced.addEventListener("change", () => {
      if (this.reduced.matches) this.finish();
    });
  }

  bind(key, value, node, paint, { duration = 420, instant = false } = {}) {
    const before = this.records.get(key);
    if (before?.value === value) {
      before.node = node;
      before.paint = paint;
      this.draw(before, performance.now());
      return;
    }
    const from = before?.shown ?? value;
    const animate = Boolean(before && node && !instant);
    const record = {
      key,
      value,
      from,
      shown: value,
      node,
      paint,
      start: performance.now(),
      duration: animate ? (this.reduced.matches ? 100 : duration) : 0,
      fade: this.reduced.matches,
    };
    this.records.set(key, record);
    this.running.delete(key);
    if (animate) {
      this.running.add(key);
      this.root.dispatchEvent(
        new CustomEvent("office-motion-start", {
          bubbles: true,
          detail: { key, from, value, mode: record.fade ? "fade" : "motion" },
        }),
      );
    }
    this.draw(record, record.start);
    if (this.running.size && !this.frame)
      this.frame = requestAnimationFrame((t) => this.tick(t));
  }

  draw(r, now) {
    const t = r.duration
      ? Math.max(0, Math.min(1, (now - r.start) / r.duration))
      : 1;
    const p = r.fade ? 1 : t;
    r.shown =
      typeof r.value === "number" ? r.from + (r.value - r.from) * p : r.value;
    if (r.node) {
      r.paint(p, r.shown, r.from);
      if (r.fade) r.node.style.opacity = t < 1 ? String(0.45 + 0.55 * t) : "";
    }
    if (t === 1) this.running.delete(r.key);
  }

  tick(now) {
    this.frame = 0;
    for (const key of this.running) this.draw(this.records.get(key), now);
    if (this.running.size)
      this.frame = requestAnimationFrame((t) => this.tick(t));
  }

  finish() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    for (const key of this.running) {
      const r = this.records.get(key);
      r.duration = 0;
      this.draw(r, performance.now());
    }
  }
}

// Higher drums move only as the next lower decade carries through nine.
// Interpolating the actual mileage also works in reverse after an overhaul.
export function drums(el, value, previous, minDigits = 1, money = false) {
  const places = Math.max(
    minDigits,
    String(Math.floor(Math.max(Math.abs(value), Math.abs(previous)))).length,
  );
  el.textContent = "";
  const sign = document.createElement("span");
  el.append(sign);
  const reels = [];
  for (let i = places - 1; i >= 0; i--) {
    const window = document.createElement("span");
    window.className = "digit-window";
    const reel = document.createElement("span");
    reel.className = "digit-reel";
    reel.append(document.createElement("b"), document.createElement("b"));
    window.append(reel);
    el.append(window);
    reels.push({ reel, power: 10 ** i });
    if (money && i && i % 3 === 0) el.append(",");
  }
  el.setAttribute("aria-label", (money ? "$" : "") + value);
  return (_, reading) => {
    sign.textContent = (reading < 0 ? "−" : "") + (money ? "$" : "");
    const n = Math.abs(reading);
    for (const { reel, power } of reels) {
      const digit = Math.floor(n / power) % 10;
      const carry = Math.max(0, (n % power) - (power - 1));
      if (reel.dataset.digit !== String(digit)) {
        reel.firstChild.textContent = digit;
        reel.lastChild.textContent = (digit + 1) % 10;
        reel.dataset.digit = digit;
      }
      reel.style.transform = `translateY(${-carry}em)`;
    }
  };
}

export const gestures = {
  punch: (t) =>
    `translateY(${Math.sin(Math.PI * t) * 8}px) rotateX(${Math.sin(2 * Math.PI * t) * 30}deg)`,
  stamp: (t) =>
    `translateY(${-16 * (1 - t) ** 3}px) scale(${1 + 0.38 * (1 - t) ** 3 - 0.09 * Math.sin(Math.PI * t)} ) rotate(-3deg)`,
  slip: (t) =>
    `translate(${-18 * (1 - t) ** 2}px,${-10 * (1 - t) ** 2}px) rotate(${-4 * (1 - t)}deg)`,
  jolt: (t) =>
    `translateX(${Math.sin(t * 6 * Math.PI) * (1 - t) * 10}px) rotate(${(1 - t) * -9}deg)`,
  swing: (t) => `rotate(${Math.sin(t * 3 * Math.PI) * (1 - t) * 8}deg)`,
  peel: (t) =>
    `rotateY(${(1 - t) ** 2 * 65}deg) scale(${1 - 0.07 * Math.sin(Math.PI * t)})`,
  pin: (t) =>
    `translateY(${-24 * (1 - t) ** 2}px) scale(${1 + 0.15 * (1 - t)})`,
};
