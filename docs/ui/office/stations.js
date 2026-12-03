import { activeLanes, allNodes, CARGOS, roster } from "../../../src/sim.js";
import {
  condition,
  wearKm,
  WEAR_WARNING,
  WEAR_RISK,
} from "../../../src/upkeep.js";
import { growthProgress } from "../../../src/growth.js";
import { mark } from "./desk-parts.js";

export const place = (id) =>
  allNodes.find((n) => n.id === id)?.name.replace(" Depot", "") ?? id;
export const freight = (id) => CARGOS[id]?.name ?? "Beams";
const currency = (value) =>
  (value < 0 ? "−" : "") + "$" + Math.abs(value).toLocaleString("en-US");
export function addingTape(state, closingCash) {
  const r = state.report;
  let balance = closingCash - r.profit;
  const rows = [
    ["Haulage", r.revenue],
    ["Fuel", -r.fuel],
    ["Shop", -r.service],
    ["Orders", r.contracts],
  ];
  if (state.cash !== closingCash)
    rows.push(["Cash desk", state.cash - closingCash]);
  return `<section class="adding" aria-label="Adding-machine tape"><h2>Cash register</h2>
    <table><thead><tr><th>Item</th><th>Entry</th><th>Total</th></tr></thead><tbody>
    <tr><th>Open</th><td></td><td>${currency(balance)}</td></tr>
    ${rows
      .map(([label, n]) => {
        balance += n;
        return `<tr><th>${label}</th><td>${currency(n)}</td><td>${currency(balance)}</td></tr>`;
      })
      .join("")}
    </tbody></table><div class="sum"><span>Net</span><b id="profit"></b></div><div class="sum"><span>Balance</span><b id="cash"></b></div></section>`;
}
export function spike(items) {
  const slips = items
    .map(
      (
        { section, text },
        i,
      ) => `<p class="spiked-slip" style="grid-row:1 / span ${i + 1};z-index:${items.length - i}">
    <a href="#${section}">${text}</a></p>`,
    )
    .join("");
  return `<aside class="spike"><h2>Needs attention</h2><div class="slip-stack">${slips || "<p>File clear</p>"}</div></aside>`;
}
function tag(truck, selected) {
  const wear = wearKm(truck);
  const km = String(truck.odometer ?? wear).padStart(5, "0");
  return `<div class="peg-seat"><button type="button" class="truck-set" data-truck="${truck.id}" aria-pressed="${selected === truck.id}" aria-label="Select ${truck.type} truck ${truck.id}">
    <i class="key-wire back"></i><i class="truck-key ${truck.type}"></i><span class="service-tag">
    <i class="bore"></i><b>No. ${truck.id}</b><span>${truck.type}</span>
    <strong class="tag-meter">${truck.id === 5 ? '<span id="wear"></span>' : km} km</strong>
    <small class="condition ${wear >= WEAR_RISK ? "risk" : wear >= WEAR_WARNING ? "warn" : ""}">${condition(truck)}</small></span>
    <i class="key-wire front"></i></button><i class="hook-nose" aria-hidden="true"></i></div>`;
}
export function keyBoard(state, selected) {
  const lanes = activeLanes(state);
  const first = lanes.find((l) => l.id === "crossroads-northmarket-food");
  const rows = [first, { id: "idle" }, ...lanes.filter((l) => l !== first)];
  return `<section class="board assignments" id="fleet"><h2>Lane assignments</h2>
    <p class="board-instruction" role="status">${selected ? "Truck #" + selected + " · choose its destination plate" : "Lift a key tag, then tap its destination plate."}</p>
    <div class="lane-grid">${rows
      .map((lane) => {
        const trucks = roster(state, lane.id);
        return `<div class="hook-row" data-lane="${lane.id}"><button class="lane-plate" data-destination="${lane.id}" ${selected ? "" : "disabled"}>
        ${lane.from ? `${place(lane.from)} → ${place(lane.to)}<small>${freight(lane.cargo)}</small>` : "Idle<small>Motor pool</small>"}</button>
        <div class="keys">${trucks.map((t) => tag(t, selected)).join("") || '<i class="bare-hook" aria-label="Empty hook"></i>'}</div></div>`;
      })
      .join(
        "",
      )}</div><aside class="wear-card"><b>Shop reference · since overhaul</b><br>4,400 km · wear warning<br>5,400 km · breakdown risk<br>7,000 km · high risk</aside></section>`;
}
export function gauge(value) {
  return `<footer class="confidence"><div>Customer confidence <strong>${value}/100</strong></div>
  <svg class="dial" viewBox="0 0 160 88" aria-hidden="true"><path d="M12 76a68 68 0 0 1 136 0" fill="none" stroke="#a59976" stroke-width="5"/>
  ${[0, 20, 40, 60, 70, 80, 100]
    .map((n) => {
      const a = (n * Math.PI) / 100;
      const at = (r) => [80 - r * Math.cos(a), 76 - r * Math.sin(a)];
      const [x, y] = at(51);
      return `<line x1="${at(63)[0]}" y1="${at(63)[1]}" x2="${at(70)[0]}" y2="${at(70)[1]}" stroke="#392e22"/><text x="${x}" y="${y + 3}" text-anchor="middle" font-size="9">${n}</text>`;
    })
    .join("")}
  <g class="dial-needle" transform="rotate(${value * 1.8} 80 76)"><path d="M80 73L16 76l64 3z" fill="#8c3125"/></g><circle cx="80" cy="76" r="4" fill="#483e30"/></svg></footer>`;
}
export function mail(state) {
  const rival = state.report.rival;
  return `<div class="mail-stack"><article class="dispatch-letter"><header>${mark("quarry")}<h2>Slate Quarry</h2><address>8 Mill Road · Lakeside<br>Telephone LAkeside 241</address></header>
  <p>To the dispatch superintendent,</p><p>Our haulage file shows ${growthProgress(state, "quarry").replace(" · ", " and ")}.</p>
  <p>${state.nodes.quarry ? "The quarry road is open." : "Please retain this statement with your application."}</p><footer>E. Shaw<br><small>Shipping superintendent</small></footer></article>
  <article class="dispatch-letter tideway"><header>${mark("vessel")}<h2>Tideway Freight</h2><address>Pier 3 · Bayport<br>Telephone BAyport 630</address></header>
  <p>Traffic memorandum · Day ${state.day}</p><p>${rival ? `${rival.capacity} spaces available. ${rival.specials.map((b) => b.label).join(", ") || "No special bids today."}` : "No competing bids on file."}</p>
  <footer>R. Ellis<br><small>Traffic office</small></footer></article></div>`;
}
export const topics = {
  Dispatch:
    "Lift a truck tag. Tap a lane plate to hang it there. The next dispatch uses the new roster.",
  Loading:
    "On food runs of 100 km or more, standards and flatbeds reserve five spaces for ice. Refrigerated trucks need no ice.",
  Service:
    "Read wear on the service sticker. Book an overhaul before a truck breaks down. Lifetime mileage stays on the tag.",
};
export function binder(topic) {
  return `<section class="binder" id="manual"><div class="book-tabs">${Object.keys(
    topics,
  )
    .map(
      (t) =>
        `<button data-topic="${t}" aria-pressed="${t === topic}">${t}</button>`,
    )
    .join(
      "",
    )}</div><div class="binder-leaf"><div><h2>Operations manual</h2><p>Dispatcher’s copy</p><p>Crossroads Depot</p></div><div class="manual-page"><h2>${topic}</h2><p>${topics[topic]}</p></div></div></section>`;
}
