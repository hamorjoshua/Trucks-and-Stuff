// Prefer positions along the lane, moving perpendicular only to clear a marker or another chip.
export function placeMapChips(map) {
  const bounds = map.getBoundingClientRect();
  const occupied = [
    ...map.querySelectorAll(".map-pin, .map-tag, .map-day"),
  ].map((el) => el.getBoundingClientRect());
  for (const chip of map.querySelectorAll(".shipment, .lane-glyphs")) {
    const style = chip.style;
    const coord = (key) => Number(style.getPropertyValue(key));
    const dx = (coord("--dx") * bounds.width) / 100;
    const dy = (coord("--dy") * bounds.height) / 100;
    const length = Math.hypot(dx, dy);
    const width = chip.offsetWidth,
      height = chip.offsetHeight;
    let best;
    for (const offset of [
      0,
      height,
      -height,
      2 * height,
      -2 * height,
      3 * height,
      -3 * height,
    ]) {
      for (const fraction of [0.5, 0.35, 0.65, 0.25, 0.75]) {
        const x = Math.max(
          width / 2,
          Math.min(
            bounds.width - width / 2,
            (coord("--sx") * bounds.width) / 100 +
              dx * fraction -
              (dy / length) * offset,
          ),
        );
        const y = Math.max(
          height / 2,
          Math.min(
            bounds.height - height / 2,
            (coord("--sy") * bounds.height) / 100 +
              dy * fraction +
              (dx / length) * offset,
          ),
        );
        const left = bounds.left + x - width / 2,
          top = bounds.top + y - height / 2;
        const rect = { left, top, right: left + width, bottom: top + height };
        const overlap = occupied.reduce(
          (sum, r) =>
            sum +
            Math.max(
              0,
              Math.min(rect.right, r.right) - Math.max(left, r.left) + 2,
            ) *
              Math.max(
                0,
                Math.min(rect.bottom, r.bottom) - Math.max(top, r.top) + 2,
              ),
          0,
        );
        if (!best || overlap < best.overlap) best = { x, y, rect, overlap };
        if (!overlap) break;
      }
      if (!best.overlap) break;
    }
    style.left = best.x + "px";
    style.top = best.y + "px";
    occupied.push(best.rect);
  }
}
