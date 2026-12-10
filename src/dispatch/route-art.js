// Placeholder banner art for a route popup: a wide engraved strip with the road, its sign,
// a truck on the way, and each end's scenery. Drawn in SVG until real plates exist.
const INK = '#1c303b';
const PAPER = '#f3ead2';
const SHADE = '#e2d4b0';

const hatch = (id, angle = 45, gap = 4, opacity = 0.35) =>
  `<pattern id="${id}" width="${gap}" height="${gap}" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})">` +
  `<line x1="0" y1="0" x2="0" y2="${gap}" stroke="${INK}" stroke-width="0.7" opacity="${opacity}"/></pattern>`;

// Scenery for each stop, drawn around x (its centre) with the ground at y = 62.
const scenes = {
  cedar: (x, p) => `
    <rect x="${x - 26}" y="38" width="22" height="24" fill="#b8573f" stroke="${INK}"/>
    <path d="M${x - 29} 39 L${x - 15} 27 L${x - 1} 39 Z" fill="${SHADE}" stroke="${INK}"/>
    <rect x="${x - 19}" y="48" width="8" height="14" fill="${PAPER}" stroke="${INK}"/>
    <rect x="${x + 2}" y="30" width="10" height="32" rx="5" fill="${SHADE}" stroke="${INK}"/>
    <path d="M${x + 16} 62 q8 -6 16 0 q8 -6 16 0" fill="none" stroke="${INK}" opacity=".5"/>
    <rect x="${x - 40}" y="56" width="90" height="6" fill="url(#${p}-rows)"/>`,
  steelworks: (x, p) => `
    <rect x="${x - 28}" y="40" width="40" height="22" fill="${SHADE}" stroke="${INK}"/>
    <path d="M${x - 28} 40 l10 -6 l10 6 l10 -6 l10 6" fill="none" stroke="${INK}"/>
    <rect x="${x + 16}" y="18" width="5" height="44" fill="#8c5a44" stroke="${INK}"/>
    <rect x="${x + 25}" y="24" width="5" height="38" fill="#8c5a44" stroke="${INK}"/>
    <path d="M${x + 18} 16 q6 -8 14 -6 q8 -6 16 0" fill="none" stroke="${INK}" opacity=".45"/>
    <rect x="${x - 28}" y="40" width="40" height="22" fill="url(#${p}-hatch)"/>`,
  bayport: (x, p) => `
    <rect x="${x - 40}" y="54" width="80" height="8" fill="#9fb6bc"/>
    <path d="M${x - 40} 56 q6 -2 12 0 t12 0 t12 0 t12 0 t12 0 t12 0" fill="none" stroke="${INK}" opacity=".4"/>
    <path d="M${x - 6} 54 V22 H${x + 22} M${x - 6} 26 L${x + 16} 22" fill="none" stroke="${INK}" stroke-width="1.6"/>
    <line x1="${x + 18}" y1="22" x2="${x + 18}" y2="36" stroke="${INK}"/>
    <rect x="${x + 13}" y="36" width="10" height="7" fill="#b8573f" stroke="${INK}"/>
    <path d="M${x - 34} 54 l6 -8 h20 l4 8 Z" fill="${SHADE}" stroke="${INK}"/>`,
  crossroads: (x, p) => `
    <rect x="${x - 30}" y="38" width="36" height="24" fill="#b8573f" stroke="${INK}"/>
    <path d="M${x - 33} 39 L${x - 12} 28 L${x + 9} 39 Z" fill="${SHADE}" stroke="${INK}"/>
    <rect x="${x - 20}" y="48" width="14" height="14" fill="${PAPER}" stroke="${INK}"/>
    <line x1="${x + 14}" y1="62" x2="${x + 14}" y2="34" stroke="${INK}"/><line x1="${x + 26}" y1="62" x2="${x + 26}" y2="34" stroke="${INK}"/>
    <rect x="${x + 11}" y="20" width="18" height="15" rx="3" fill="${SHADE}" stroke="${INK}"/>
    <rect x="${x + 11}" y="20" width="18" height="15" rx="3" fill="url(#${p}-hatch)"/>`,
  northmarket: (x, p) => town(x, p, true),
  lakeside: (x, p) => `
    <ellipse cx="${x + 10}" cy="60" rx="34" ry="5" fill="#9fb6bc" stroke="${INK}" stroke-width=".6"/>
    ${town(x - 8, p, false)}`,
  westbank: (x, p) => town(x, p, false),
  fairhaven: (x, p) => town(x, p, false),
  quarry: (x, p) => `
    <path d="M${x - 34} 62 L${x - 22} 34 L${x - 4} 30 L${x + 6} 44 L${x + 22} 38 L${x + 34} 62 Z" fill="${SHADE}" stroke="${INK}"/>
    <path d="M${x - 34} 62 L${x - 22} 34 L${x - 4} 30 L${x + 6} 44 L${x + 22} 38 L${x + 34} 62 Z" fill="url(#${p}-hatch)"/>
    <path d="M${x - 14} 44 h16 M${x - 18} 52 h28" stroke="${INK}" opacity=".5"/>`,
};

// A small market town: a row of fronts and, for the larger towns, a spire.
function town(x, p, spire) {
  const fronts = [[-30, 14, 18], [-15, 12, 24], [-2, 14, 16], [13, 12, 21]]
    .map(([dx, w, h]) => `<rect x="${x + dx}" y="${62 - h}" width="${w}" height="${h}" fill="${SHADE}" stroke="${INK}"/>` +
      `<rect x="${x + dx + 3}" y="${62 - h + 4}" width="${w - 6}" height="3" fill="${INK}" opacity=".35"/>`).join('');
  const church = spire ? `<path d="M${x + 27} 62 V38 L${x + 31} 24 L${x + 35} 38 V62 Z" fill="${PAPER}" stroke="${INK}"/>` : '';
  return fronts + church;
}

// The road's sign: a US shield, a state route circle, or a county pentagon.
function shield(name, x, y) {
  const number = (name.match(/\d+/) ?? [''])[0];
  const label = `<text x="${x}" y="${y + 4}" text-anchor="middle" font-family="Barlow, Arial Narrow, sans-serif" font-weight="700" font-size="11" fill="${INK}">${number}</text>`;
  if (name.startsWith('US')) {
    return `<path d="M${x - 11} ${y - 11} h22 q0 4 -1 6 q3 8 -1 13 q-5 5 -9 6 q-4 -1 -9 -6 q-4 -5 -1 -13 q-1 -2 -1 -6 Z" fill="${PAPER}" stroke="${INK}" stroke-width="1.4"/>` +
      `<text x="${x}" y="${y - 4}" text-anchor="middle" font-family="Barlow, Arial Narrow, sans-serif" font-weight="700" font-size="5" fill="${INK}">US</text>` +
      label.replace(`y="${y + 4}"`, `y="${y + 7}"`);
  }
  if (name.startsWith('State')) {
    return `<rect x="${x - 12}" y="${y - 11}" width="24" height="22" fill="${PAPER}" stroke="${INK}" stroke-width="1.4"/>` +
      `<circle cx="${x}" cy="${y}" r="9" fill="none" stroke="${INK}"/>` + label;
  }
  if (name.startsWith('County')) {
    return `<path d="M${x - 11} ${y - 8} L${x} ${y - 12} L${x + 11} ${y - 8} L${x + 9} ${y + 11} H${x - 9} Z" fill="#d7b25c" stroke="${INK}" stroke-width="1.4"/>` + label;
  }
  return '';
}

export function routeBanner(lane, name) {
  const p = 'rb-' + lane.id;
  const from = scenes[lane.from]?.(52, p) ?? '';
  const to = scenes[lane.to]?.(308, p) ?? '';
  const flatbed = lane.cargo === 'beams';
  // A truck partway along, heading from the left-hand stop to the right-hand one.
  const truck = `<g transform="translate(168 58)">
      <rect x="0" y="-12" width="${flatbed ? 30 : 26}" height="${flatbed ? 4 : 12}" fill="${flatbed ? '#8c5a44' : SHADE}" stroke="${INK}"/>
      ${flatbed ? `<rect x="2" y="-16" width="26" height="4" fill="#8c5a44" stroke="${INK}"/>` : ''}
      <path d="M${flatbed ? 30 : 26} -12 h7 l5 5 v7 h-12 Z" fill="#b8573f" stroke="${INK}"/>
      <circle cx="7" cy="1" r="3" fill="${INK}"/><circle cx="34" cy="1" r="3" fill="${INK}"/></g>`;
  return `<svg class="route-banner" viewBox="0 0 360 90" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${name}, ${lane.from} to ${lane.to}">
    <defs>${hatch(p + '-hatch')}${hatch(p + '-hills', -30, 5, 0.25)}${hatch(p + '-rows', 0, 3, 0.5)}</defs>
    <rect width="360" height="90" fill="${PAPER}"/>
    <path d="M0 50 q40 -22 90 -10 q50 -18 100 -4 q60 -20 110 -2 q30 -8 60 0 V62 H0 Z" fill="${SHADE}" stroke="${INK}" stroke-width=".6"/>
    <path d="M0 50 q40 -22 90 -10 q50 -18 100 -4 q60 -20 110 -2 q30 -8 60 0 V62 H0 Z" fill="url(#${p}-hills)"/>
    ${from}${to}
    <rect x="0" y="62" width="360" height="28" fill="#cdbb92"/>
    <path d="M0 64 Q180 58 360 64 V76 Q180 70 0 76 Z" fill="#8f8a7a" stroke="${INK}" stroke-width=".8"/>
    <path d="M0 70 Q180 64 360 70" fill="none" stroke="${PAPER}" stroke-width="1.2" stroke-dasharray="8 7"/>
    ${truck}
    <g transform="translate(180 18)">${shield(name, 0, 0)}</g>
    <rect width="360" height="90" fill="none" stroke="${INK}" stroke-width="1.5"/>
  </svg>`;
}
