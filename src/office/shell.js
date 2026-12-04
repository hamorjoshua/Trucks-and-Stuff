import { clock, speedBox } from './desk-parts.js';

export const sections = [['network','Network'],['fleet','Fleet'],['contracts','Contracts'],['logbook','Logbook']];

export function wall(day, rate, rules, transport = '') {
  return `<header class="wall" data-plane="wall"><div class="wall-inner">
    <h1>Trucks <em>&amp;</em> Stuff${transport ? '<button class="home-sign" data-action="tab" data-value="network" aria-label="Trucks &amp; Stuff home"></button>' : ''}</h1>${clock(day)}${speedBox(rate)}${rules}${transport}
  </div></header>`;
}

export function drawer(active, specimen = false) {
  return `<nav class="file-drawer" aria-label="Game views">${sections.map(([id,name]) => {
    if (specimen) return `<a href="#${id}" ${active === id ? 'aria-current="location"' : ''}>${name}</a>`;
    return `<button type="button" data-action="tab" data-value="${id}" ${active === id ? 'aria-current="page"' : ''}>${name}</button>`;
  }).join('')}</nav>`;
}

export function band(plane, content, id = '') {
  return `<div class="surface-band" data-plane="${plane}" ${id ? 'id="'+id+'"' : ''}><div class="band-inner">${content}</div></div>`;
}
