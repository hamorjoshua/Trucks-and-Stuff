// Fleet mast illustrations use a broadside outline, two inks and one identifying detail per body.
const bodies = {
  standard: '<path d="M48 11h88v23H48z"/><path class="trim" d="M51 27h82v3H51z"/><path class="cut" d="M54 14v10m76-10v10"/>',
  refrigerated: '<path d="M53 10h82v24H53zm-7 3h5v14h-5zM58 6h21v3H58z"/><path class="cut" d="M58 16h71m-71 5h71m-71 5h71"/>',
  flatbed: '<path d="M48 29h90v5H48zM48 17h3v12h-3zm22 3h2v9h-2zm22 0h2v9h-2zm22 0h2v9h-2zm21-3h3v12h-3z"/><path class="trim" d="M49 24h88v3H49z"/>',
};
export function vehicleProfile(type) {
  return `<svg class="vehicle-profile" viewBox="0 0 144 52" aria-hidden="true">
    <g fill="currentColor">${bodies[type]}
      <path d="M4 34v-6q0-3 4-4l10-2 4-10q2-5 9-5h8q5 0 5 5v22h94v5h-4a9 9 0 0 0-17-2 9 9 0 0 0-17 2H32v-3h-7a10 10 0 0 0-19 1H2v-3z"/>
      <path class="window" d="m21 22 4-10h4v10zm11-10h6q2 0 2 3v7h-8z"/>
      <path class="trim" d="M5 27h14v2H5zm26-2h7v2h-7zM34 31h7v4h-7z"/>
      <circle cx="16" cy="39" r="7.5"/><circle cx="109" cy="39" r="7"/><circle cx="126" cy="39" r="7"/>
      <g class="hubs"><circle cx="16" cy="39" r="3"/><circle cx="109" cy="39" r="3"/><circle cx="126" cy="39" r="3"/></g>
    </g></svg>`;
}
