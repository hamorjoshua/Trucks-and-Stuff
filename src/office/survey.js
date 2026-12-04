import { activeLanes, allNodes, DISRUPTIONS } from "../sim.js";
const names = {
  northmarket: "Northmarket",
  crossroads: "Crossroads",
  steelworks: "Steelworks",
  cedar: "Cedar Farms",
  bayport: "Bayport",
  lakeside: "Lakeside",
};
export function districtMap(state, delivery, selected) {
  const sites = allNodes.filter((n) => state.nodes[n.id]);
  const nodes = Object.fromEntries(sites.map((n) => [n.id, n]));
  const roads = new Map();
  for (const l of activeLanes(state)) {
    const key = l.from + "/" + l.to;
    const road = roads.get(key) ?? {
      a: nodes[l.from],
      b: nodes[l.to],
      busy: false,
      closed: false,
      lanes: [],
    };
    road.lanes.push(l.id);
    road.busy ||= Boolean(state.report.lanes[l.id]?.quantity);
    road.closed ||= state.report.disruptions.some(
      (d) => DISRUPTIONS[d.kind]?.lane === l.id,
    );
    roads.set(key, road);
  }
  const rivalLanes = new Set([...(state.report.rival?.routes ?? []).filter(r => r.booked), ...(state.report.rival?.specials ?? [])].map(r => r.lane));
  const routes = [...roads.values()].map(({a,b,busy,closed,lanes}) => {
    const coords = `x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"`;
    const current = lanes.indexOf(selected);
    const next = lanes[(current+1) % lanes.length];
    return `<line ${coords} class="${busy ? 'busy' : ''} ${current >= 0 ? 'selected-road' : ''}"/>
      ${selected && lanes.some(l => rivalLanes.has(l)) ? `<line ${coords} class="rival-road"/>` : ''}
      ${selected ? `<line ${coords} data-action="lane" data-value="${next}" class="road-target"/>` : ''}
      ${closed ? `<text class="closure-mark" x="${(a.x+b.x)/2}" y="${(a.y+b.y)/2}" fill="#873321" font-size="7">×</text>` : ''}`;
  }).join('');
  return `<section class="wall-map"><survey-print><div class="survey-margin"><div class="map-face"><div class="acetate">
  <svg class="roads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${routes}</svg>
  ${sites.map((n) => `<button type="button" data-action="node" data-value="${n.id}" aria-label="${n.name}" class="place-pin" data-site="${n.id}" style="left:${n.x}%;top:${n.y}%"><b>${names[n.id] ?? n.name}</b></button>`).join("")}
  <span class="freight-tag">${delivery}</span><span class="trip" hidden>▰</span></div></div>
  <div class="survey-index"><svg viewBox="0 0 40 23" width="40" height="23" aria-label="North"><path d="M8 1l6 18-6-4-6 4z" fill="#413d2e"/><text x="20" y="17">N</text></svg><span class="km-bar">25 km</span></div></div>
  <footer class="survey-cartouche"><h2>Crossroads District</h2><span>Aerial survey · Sheet 01</span></footer></survey-print>
  <p class="map-key"><span><i class="pin-sample"></i>Site</span><span><i class="road-sample"></i>Road</span><span><i class="haul-sample"></i>Hauling</span><span><b>×</b> Closed</span><span><i class="load-sample">12</i>Pallet count</span>${selected ? '<span><i class="selected-road-sample"></i>Selected</span>' : ''}${selected && rivalLanes.size ? '<span><i class="rival-road-sample"></i>Tideway</span>' : ''}</p></section>`;
}
