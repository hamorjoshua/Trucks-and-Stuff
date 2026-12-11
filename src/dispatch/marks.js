import { allNodes } from '../sim.js';
// Solid field marks keep distinctive rooflines and truck bodies legible at 20 px.
const shapes = {
  'field-hospital': '<path d="M8 2h8v6h6v8h-6v6H8v-6H2V8h6z"/>',
  garrison: '<path d="M2 6h4v3h3V6h6v3h3V6h4v15H2z"/><path class="cut" d="M10 21v-6h4v6"/>',
  railhead: '<path d="M4 4h16v13H4zM2 22l4-5h3l-2 3h10l-2-3h3l4 5z"/><path class="cut" d="M7 8h10M7 13h2m6 0h2"/>',
  tanker: '<rect x="1" y="6" width="14" height="10" rx="5"/><path d="M15 9h5l3 5v4h-8z"/><circle cx="5" cy="18" r="3"/><circle cx="18" cy="18" r="3"/>',
  calendar: '<path d="M2 5h20v17H2zM5 2h3v5H5zm11 0h3v5h-3z"/><path class="cut" d="M4 10h16m-14 4h4m3 0h4m-11 4h4"/>',
  route: '<path d="m12 5 3-4 3 4-3 4zm-10 12 3-4 3 4-3 4zm14 2 3-4 3 4-3 4z"/><path fill="none" stroke="currentColor" stroke-width="2" d="m5 17 5-11h4m-4 0 9 13"/>',
  map: '<path d="m2 5 6-3 8 3 6-3v16l-6 3-8-3-6 3z"/><path class="cut" d="M8 5v10m8-8v11M4 14l6-5 4 4 6-6"/>',
  contract: '<path d="M2 5h20v15H2z"/><path class="cut" d="m3 7 9 7 9-7m-18 11 6-6m12 6-6-6"/>',
  ledger: '<path d="M4 2h16v20H4z"/><path class="cut" d="M8 4v16m2-14h7m-7 4h7m-7 4h7m-7 4h7"/>',
  cedar: '<path d="m2 12 6-7 6 7v8H2zM16 8l3-3 3 3v12h-6z"/><path class="cut" d="M6 20v-6h4v6M17 11h4"/>',
  steelworks: '<path d="M2 20V11l6-4v4l6-4v4h1l1-9h3l1 9h2v9z"/><path class="cut" d="M5 15h3m3 0h3m3 0h2"/>',
  crossroads:
    '<path d="m1 12 8-7 8 7h-2v8H3v-8zm15-8 3-2 4 2v5h-1v11h-2V10h-2v10h-2z"/><path class="cut" d="M7 20v-6h4v6"/>',
  northmarket:
    '<path d="M2 10 5 5h14l3 5-2 3H4zM4 14h3v4h10v-4h3v7H4z"/><path class="cut" d="m9 6-1 4m6-4 1 4"/>',
  bayport: '<path d="M3 20h13v-2h-5V7l8-2v5h2V2L7 5l-3 4h4v9H3z"/><path d="M16 12h7v5h-7z"/>',
  lakeside:
    '<path d="m2 12 9-7 9 7h-2v6H5v-6z"/><path class="cut" d="M9 18v-5h5v5"/><path d="M2 20q3 2 6 0 4 2 8 0 4 2 6 0v2H2z"/>',
  quarry: '<path d="M2 19v-4h5v-4h5V7h5V3h5v18H2z"/><path class="cut" d="M12 15h7m-4-4h4m-13 7h8"/>',
  fairhaven:
    '<path d="m2 12 8-7 8 7h-2v8H4v-8zM9 3h2v3H9z"/><circle cx="18" cy="16" r="5"/><path class="cut" d="M15 16h6m-3-3v6"/>',
  westbank: '<path d="m1 9 11-6 11 6v2H1zm2 4h18v5h-2v4h-2v-4H7v4H5v-4H3z"/>',
  standard:
    '<path d="M1 5h13v11H1zm14 3h5l3 6v4h-3a3 3 0 0 0-6 0H8a3 3 0 0 0-6 0H1v-1h14z"/><path class="cut" d="M17 10h2l2 4h-4"/><circle cx="5" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  refrigerated:
    '<path d="M4 3h7v2H4zM1 6h13v10H1zm14 2h5l3 6v4h-3a3 3 0 0 0-6 0H8a3 3 0 0 0-6 0H1v-1h14z"/><path class="cut" d="M7 8v6m-3-5 6 4m0-4-6 4"/><circle cx="5" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  flatbed:
    '<path d="M1 13h14V7h5l3 6v5h-3a3 3 0 0 0-6 0H8a3 3 0 0 0-6 0H1z"/><path class="cut" d="M17 9h2l2 4h-4"/><circle cx="5" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
};

// A place without its own mark borrows the mark of its kind (a new map's second depot looks
// like Crossroads, a new farm like Cedar).
const byKind = { farm: 'cedar', mill: 'steelworks', port: 'bayport', depot: 'crossroads', market: 'northmarket' };
export function mark(key) {
  const shape = shapes[key] ?? shapes[byKind[allNodes.find(n => n.id === key)?.kind]] ?? '';
  return `<svg class="field-mark" viewBox="0 0 24 24" aria-hidden="true">${shape}</svg>`;
}

// Overhead trucks face +x so their cabs follow the motion path.
export function truckMark(type) {
  const body =
    type === 'refrigerated'
      ? '<rect x="-7" y="-3.2" width="9.2" height="6.4" rx="1" fill="#f7f4ec" stroke="#1e2428" stroke-width=".9"/><rect x="0.2" y="-2.2" width="1.4" height="4.4" rx=".4" fill="#6d8798"/>'
      : type === 'flatbed'
      ? '<rect x="-7" y="-3.2" width="9.2" height="6.4" rx=".8" fill="#c79e6b" stroke="#1e2428" stroke-width=".9"/><path d="M-5.2 -2.6v5.2M-2.6 -2.6v5.2M0 -2.6v5.2" stroke="#5b3f22" stroke-width=".8"/>'
      : '<rect x="-7" y="-3.2" width="9.2" height="6.4" rx="1" fill="#d4a348" stroke="#1e2428" stroke-width=".9"/>';
  const cab =
    '<rect x="2.6" y="-2.7" width="3.8" height="5.4" rx="1.1" fill="#2b3f4a" stroke="#1e2428" stroke-width=".9"/>' +
    '<rect x="4.3" y="-2.0" width="1.2" height="4.0" rx=".4" fill="#d9e5ec"/>';
  return body + cab;
}
