import "./composition.css";
import morphdom from "morphdom";
import { letterhead, signature } from "./stations.js";
import {
  activeLanes,
  allNodes,
  CARGOS,
  DAY_MS,
  TRUCK_TYPES,
  advanceDay,
  forecastDay,
  roster,
  truckLane,
  moveTruck,
  truckPayload,
  buyTruck,
  truckPrice,
  buyLoadingDock,
  LOADING_DOCK_COST,
  DISRUPTIONS,
  FAIRHAVEN_COST,
  FAIRHAVEN_ROUTE,
  signFairhaven,
  forecastWeek,
} from "../sim.js";
import { condition, wearKm, overhaulTruck, OVERHAUL_COST } from "../upkeep.js";
import { art } from "./art.js";
import { mark } from "./desk-parts.js";
import { play, setSound } from "./sound.js";

const money = (n) =>
  (n < 0 ? "−$" : "$") + Math.round(Math.abs(n)).toLocaleString("en-US");
const number = (n) => n.toLocaleString("en-US");
const place = (id) =>
  allNodes
    .find((n) => n.id === id)
    ?.name.replace(" Depot", "")
    .replace(" Farms", "") ?? "Idle";
const routeName = (lane) =>
  lane ? place(lane.from) + " → " + place(lane.to) : "Idle";
const cargo = (lane) => CARGOS[lane.cargo].name;
const button = (action, label, cls = "", attrs = "") =>
  `<button type="button" class="${cls}" data-do="${action}" ${attrs}>${label}</button>`;
const typed = (label, value) =>
  `<div class="entry"><dt>${label}</dt><dd>${value}</dd></div>`;
const truckArt = (t) =>
  `<img class="truck-art" alt="" src="${art("truck-" + t + ".webp")}">`;
const names = {
  network: "Network",
  fleet: "Fleet",
  contracts: "Contracts",
  logbook: "Logbook",
};
const warningLane = "crossroads-lakeside-food";

export function openOffice(initial) {
  let state = initial;
  let forecast = forecastDay(state);
  let view = new URLSearchParams(location.search).get("view") || "network";
  let documentId = "";
  let donor =
    initial.fleet.find((t) => truckLane(initial, t.id) === warningLane)?.id ??
    initial.fleet[0].id;
  let signedDay;
  let filing = false;
  let speed = 0,
    sound = false,
    elapsed = 0,
    last = performance.now();
  const root = document.querySelector("#office"),
    sheet = document.querySelector("#document");
  const lanes = () => activeLanes(state);
  const laneById = (id) => lanes().find((l) => l.id === id);
  const latest = () => (forecast = forecastDay(state));
  const shortage = (l) =>
    l.cargo === "beams"
      ? Math.max(
          0,
          (forecast.beams[l.to]?.ordered || 0) -
            (forecast.beams[l.to]?.delivered || 0),
        )
      : forecast.shortage.find((s) => s.nodeId === l.to && s.cargo === l.cargo)
          ?.quantity || 0;
  const link = (id, text, cls = "") => button("doc:" + id, text, cls);

  function header() {
    return `<header class="mast"><div class="topline"><div class="brand"><h1>Trucks <i>&amp;</i> Stuff</h1></div>
      ${link("accounts", `<span aria-hidden="true">▤</span> ${money(state.cash)}`, "cash")}
      ${button("sound", sound ? "Sound on" : "Sound off", "quiet", `aria-label="Sound ${sound ? "on" : "off"}" title="Toggle sound" aria-pressed="${sound}"`)}${link("rules", "Rules", "quiet")}</div>
      <div class="transport"><b class="day">Day <span>${state.day}</span></b><div class="rates" aria-label="Game speed">${[0, 1, 4, 10].map((n) => button("rate:" + n, n ? n + "×" : '<i class="pause-mark" aria-hidden="true"></i>', "rate", `aria-label="${n ? "Run at " + n + "×" : "Pause"}" aria-pressed="${speed === n}"`)).join("")}</div>${button("step", "Step ›", "step", 'aria-label="Advance one day"')}</div></header>`;
  }
  function nav() {
    return `<nav aria-label="Game views">${Object.entries(names)
      .map(([id, name]) =>
        button(
          "view:" + id,
          name,
          "file-tab",
          `${id === view ? 'aria-current="page"' : ""} ${id === "logbook" ? 'disabled title="Scheduled after composition review"' : ""}`,
        ),
      )
      .join("")}</nav>`;
  }
  function map() {
    const sites = allNodes.filter((n) => state.nodes[n.id]);
    const chips = Object.fromEntries(
      forecast.shortage.map((s) => [
        s.nodeId,
        "−" + s.quantity + " " + s.cargo,
      ]),
    );
    for (const [id, beams] of Object.entries(forecast.beams))
      if (!chips[id] && beams.ordered > beams.delivered)
        chips[id] = "−" + (beams.ordered - beams.delivered) + " beams";
    const roads = new Map();
    for (const lane of lanes()) {
      const k = lane.from + "/" + lane.to;
      if (!roads.has(k)) roads.set(k, []);
      roads.get(k).push(lane);
    }
    const lines = [...roads.values()]
      .map((group) => {
        const l = group[0],
          a = sites.find((n) => n.id === l.from),
          b = sites.find((n) => n.id === l.to);
        const blocked = group.some(
          (l) => forecast.lanes[l.id].blocked === "closed",
        );
        const path = `M${a.x} ${a.y}L${b.x} ${b.y}`;
        return `<g><path d="${path}" class="road-halo"/><path d="${path}" class="road ${blocked ? "closed" : ""}"/><path d="${path}" class="road-hit" data-do="doc:route:${group.find((l) => forecast.lanes[l.id].blocked === "closed")?.id || l.id}"/></g>`;
      })
      .join("");
    return `<section class="map-frame"><div class="map-print">
      <div class="map-title"><h2>Crossroads District</h2><span>Freight survey</span></div>
      <div class="terrain" data-running="${Boolean(speed)}"><svg class="routes" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>
      ${sites.map((n) => button("doc:site:" + n.id, `<i></i><b>${place(n.id)}${chips[n.id] ? `<em>${chips[n.id]}</em>` : ""}</b>`, "map-pin " + n.id, `style="left:${n.x}%;top:${n.y}%" aria-label="Routes at ${place(n.id)}"`)).join("")}
      ${forecast.lanes[warningLane]?.blocked === "closed" ? link("route:" + warningLane, "×", "map-cross") : ""}
      ${(state.report.shipments ?? [])
        .filter((r) => r.quantity > 0)
        .slice(0, 3)
        .map((r, i) => {
          const a = sites.find((n) => n.id === r.from),
            b = sites.find((n) => n.id === r.to);
          return `<span aria-hidden="true" class="map-truck" style="--ax:${a.x}%;--ay:${a.y}%;--bx:${b.x}%;--by:${b.y}%;animation-delay:-${2 + i}s">${truckArt("standard")}</span>`;
        })
        .join("")}
      <span class="compass" aria-label="North">N<br>↑</span></div>
      <div class="map-foot"><span><i class="sample"></i> Haul road</span><span><b>×</b> Closure</span><span class="scale">25 km</span></div></div></section>`;
  }
  function attention() {
    const entries = forecast.shortage.map((s) => ({
      lane: lanes()
        .filter((l) => l.to === s.nodeId && l.cargo === s.cargo)
        .sort(
          (a, b) =>
            Number(forecast.lanes[b.id].blocked === "closed") -
            Number(forecast.lanes[a.id].blocked === "closed"),
        )[0],
      qty: s.quantity,
    }));
    for (const [id, b] of Object.entries(forecast.beams))
      if (b.ordered > b.delivered)
        entries.push({
          lane: lanes().find((l) => l.to === id && l.cargo === "beams"),
          qty: b.ordered - b.delivered,
        });
    return `<section class="slips"><h2>Needs attention</h2><div class="spiked">${
      entries
        .filter((e) => e.lane)
        .map(({ lane, qty }) =>
          link(
            "route:" + lane.id,
            `<span><b>${mark(lane.cargo)} ${place(lane.to)}</b><small>${qty} ${lane.cargo === "beams" ? "beams unfilled" : cargo(lane).toLowerCase() + " short"} tomorrow</small></span><i>›</i>`,
            "slip",
          ),
        )
        .join("") || "<p>All orders covered.</p>"
    }</div></section>`;
  }
  function network() {
    return `<section class="map-wall">${map()}<div class="map-alerts">${attention()}</div></section>`;
  }
  function wear(t) {
    const text = condition(t);
    return `<span class="wear ${text === "sound" ? "good" : "caution"}"><i aria-hidden="true"></i>${text}</span>`;
  }
  function row(t) {
    const lane = laneById(truckLane(state, t.id));
    return link(
      "choose:" + t.id,
      `${truckArt(t.type)}<span class="vehicle"><b>№ ${t.id} · ${TRUCK_TYPES[t.type].label}</b><small>${routeName(lane)}${lane ? " · " + cargo(lane) : ""}</small></span><span class="reading">${number(t.odometer ?? wearKm(t))} km${wear(t)}</span><i aria-hidden="true">›</i>`,
      "roster-row",
    );
  }
  function fleet() {
    const idle = roster(state, "idle");
    return `<section class="roster-stock"><div class="station-title"><h2>Fleet roster</h2><span>${state.fleet.length} trucks · ${idle.length} idle</span></div>
      <div class="roster">${state.fleet.map(row).join("")}</div><div class="fleet-tools">${link("workshop", "Workshop")}${link("catalogue", "Purchases")}${link("dock", "Loading dock")}</div></section>`;
  }
  function route(l) {
    const run = forecast.lanes[l.id],
      beam = l.cargo === "beams",
      unit = beam ? "beams" : "pallets";
    const target = beam
      ? forecast.beams[l.to].ordered
      : (forecast.demand[l.to]?.[l.cargo] ?? run.remaining);
    const market = state.nodes[l.to].reputation != null;
    const covered = market ? Math.max(0, target - shortage(l)) : run.quantity;
    const crew = roster(state, l.id);
    const closure = state.disruptions.find(
      (d) =>
        DISRUPTIONS[d.kind]?.lane === l.id &&
        d.start <= state.day + 1 &&
        d.end >= state.day + 1,
    );
    const idle = roster(state, "idle")[0];
    const proposed = idle ? forecastDay(moveTruck(state, idle.id, l.id)) : null;
    const note =
      run.blocked === "closed"
        ? `Road closed${closure ? " through day " + closure.end : ""}. Another truck would add 0 pallets tomorrow.`
        : proposed
          ? `Adding truck № ${idle.id} would change tomorrow’s load from ${run.quantity} to ${proposed.lanes[l.id].quantity} ${unit}.`
          : "All trucks have assignments. Moving one here takes it off its current lane.";
    return doc(
      "Route sheet",
      routeName(l),
      `<div class="subhead">${mark(l.cargo)} ${cargo(l)} · ${l.km} km</div>
      <div class="load-line"><span>Tomorrow’s load</span><b>${run.quantity} / ${target} ${unit}</b></div>
      <div class="pallets" aria-hidden="true">${Array.from({ length: target }, (_, i) => `<i class="${i < covered ? "filled" : ""}"></i>`).join("")}</div>
      <p class="dispatch-note">${note}</p>
      <dl class="ruled summary-grid">${typed("Capacity", run.capacity + " " + unit)}${market ? typed("Confidence", state.nodes[l.to].reputation + " / 100") : ""}</dl>
      <div class="crew-line"><span>${crew.length ? crew.map((t) => truckArt(t.type) + " № " + t.id).join(" · ") : "No trucks assigned"}</span>${link("assign:" + l.id, "Choose truck", "action")}</div>`,
      "manila",
    );
  }
  function doc(kind, title, html, stock = "bond") {
    return `<article class="sheet ${stock}"><header class="doc-top"><span>${kind} · Day ${state.day}</span>${button("close", "Close ×", "quiet")}</header><h2>${title}</h2>${html}</article>`;
  }
  function truckCard(id) {
    const t = state.fleet.find((t) => t.id === Number(id));
    return doc(
      "Service record",
      TRUCK_TYPES[t.type].label + " № " + id,
      `<div class="truck-study">${truckArt(t.type)}${wear(t)}</div><dl class="ruled">${typed("Lifetime distance", number(t.odometer ?? wearKm(t)) + " km")}${typed("Since overhaul", number(wearKm(t)) + " km")}${typed("Assignment", routeName(laneById(truckLane(state, t.id))))}</dl>
      ${link("choose:" + id, "Change lane", "action")}${button("overhaul:" + id, "Book overhaul · " + money(OVERHAUL_COST), "secondary", overhaulTruck(state, t.id) === state ? "disabled" : "")}`,
    );
  }
  function choice(action, name, entry) {
    return button(
      action,
      `<span>${name}</span><small>${entry}</small>`,
      "choice",
    );
  }
  function contract() {
    const accepted = Boolean(state.nodes.fairhaven);
    const driver = state.fleet.find((t) => t.id === donor);
    return `<section class="contracts"><div class="file-heading">${accepted ? "Filed agreements" : "Incoming agreement"}</div>
      <article class="agreement">${letterhead("fairhaven")}<div class="letter-date">Crossroads Depot <span>Day ${signedDay ?? state.day}</span></div>
      <h3>Direct haulage agreement</h3><p>Please enter Fairhaven Foods on your daily dispatch from Cedar. We require a permanent farm-direct service for fresh food.</p>
      <dl class="ruled">${typed("Route", "Cedar → Fairhaven")}${typed("Distance", FAIRHAVEN_ROUTE.km + " km")}${typed("Opening cost", money(FAIRHAVEN_COST))}</dl>
      ${signature("fairhaven")}<div class="endorsement"><span class="form-label">Carrier endorsement</span>
      ${accepted ? `<span class="impression"><b class="accepted">Accepted</b><i class="stamp-tool" aria-hidden="true"></i></span><p>Truck № ${donor} assigned.</p>` : `${link("donor", "Truck № " + donor + " · " + routeName(laneById(truckLane(state, driver.id))) + " ›", "donor")}${button("sign", "Accept agreement", "action", state.cash < FAIRHAVEN_COST ? "disabled" : "")}`}</div></article>
      ${accepted ? "" : link("schedule", "Attachment · Wait / sign forecast ›", "attachment")}</section>`;
  }
  function schedule() {
    const signed = signFairhaven(state, truckLane(state, donor), donor);
    if (signed === state)
      return doc("Forecast", "Direct service", "<p>Agreement unavailable.</p>");
    const plans = [state, signed].map((s) => forecastWeek(s));
    const values = (name, get) =>
      `<tr><th>${name}</th>${plans.map((days) => `<td>${get(days)}</td>`).join("")}</tr>`;
    return doc(
      "Attachment",
      "Seven-day schedule",
      `<table><thead><tr><th>Estimate</th><th>Wait</th><th>Sign</th></tr></thead><tbody>${values("Fairhaven pallets", (days) => Math.round(days.reduce((n, d) => n + (d.markets.fairhaven?.delivered ?? 0), 0)))}${values("Closing confidence", (days) => (days.at(-1).markets.fairhaven ? Math.round(days.at(-1).markets.fairhaven.confidence) : "—"))}${values("Closing cash", (days) => money(days.at(-1).cash))}</tbody></table>`,
    );
  }
  function controls() {
    return `<section class="proof"><div class="station-title"><h2>Control sheet</h2></div>
      <h3>Order actions</h3><div class="action-pair">${button("stamp", filing ? "Accepted" : "Accept order", filing ? "accepted" : "action", filing ? "disabled" : "")}${link("route:" + warningLane, "Review route", "secondary")}</div>
      ${button("disabled", "File receipt", "secondary", "disabled")}<small class="reason">Accept an order before filing its receipt.</small>
      <h3>Route selector</h3>${choice("doc:route:" + warningLane, "Crossroads → Lakeside", "Food · 60 km")}
      <h3>Fleet entry</h3>${row(state.fleet[0])}
      <h3>Service marks</h3><div class="swatches"><span class="wear good">● Sound</span><span class="wear caution">▲ Warning</span><span class="ink-note">× At risk</span></div>
      <h3>Schedule &amp; figures</h3><table class="proof-table"><thead><tr><th>Food · Lakeside</th><th>Ordered</th><th>Covered</th></tr></thead><tbody><tr><th>Tomorrow</th><td>${forecast.demand.lakeside.food}</td><td>${forecast.demand.lakeside.food - shortage(laneById(warningLane))}</td></tr></tbody></table>
      ${link("accounts", `<span>Register tape</span><b>${money(state.cash)} ›</b>`, "proof-register")}<div class="doc-top"><span>Document controls</span>${button("view:network", "Close ×", "quiet")}</div></section>`;
  }
  function content(id) {
    const [kind, key] = id.split(":");
    const lane = laneById(key);
    if (kind === "donor")
      return doc(
        "Motor pool",
        "Choose contract truck",
        state.fleet
          .map((t) =>
            choice(
              "donor:" + t.id,
              "№ " + t.id + " · " + TRUCK_TYPES[t.type].label,
              routeName(laneById(truckLane(state, t.id))),
            ),
          )
          .join(""),
      );
    if (kind === "schedule") return schedule();
    if (kind === "route") return route(lane);
    if (kind === "truck") return truckCard(key);
    if (kind === "site")
      return doc(
        "Survey index",
        place(key),
        lanes()
          .filter((l) => l.from === key || l.to === key)
          .map((l) =>
            choice(
              "doc:route:" + l.id,
              routeName(l),
              cargo(l) + " · " + l.km + " km",
            ),
          )
          .join(""),
      );
    if (kind === "choose") {
      const t = state.fleet.find((t) => t.id === Number(key));
      return doc(
        "Assignment",
        "Assign № " + key,
        link("truck:" + key, "Service record ›", "service-link") +
          lanes()
            .map((l) =>
              choice(
                "move:" + key + ":" + l.id,
                routeName(l),
                cargo(l) +
                  " · " +
                  truckPayload(t.type, l, forecast.weather, state.loadingDock) +
                  " per run",
              ),
            )
            .join("") +
          choice("move:" + key + ":idle", "Idle", "Release from lane"),
      );
    }
    if (kind === "assign")
      return doc(
        "Assignment",
        routeName(lane),
        state.fleet
          .map((t) =>
            choice(
              "move:" + t.id + ":" + key,
              "№ " + t.id + " · " + TRUCK_TYPES[t.type].label,
              truckPayload(t.type, lane, forecast.weather, state.loadingDock) +
                " per run · " +
                routeName(laneById(truckLane(state, t.id))),
            ),
          )
          .join(""),
      );
    if (kind === "workshop")
      return doc(
        "Repair register",
        "Workshop",
        state.fleet
          .map((t) =>
            choice(
              "doc:truck:" + t.id,
              "№ " + t.id + " · " + TRUCK_TYPES[t.type].label,
              number(wearKm(t)) + " km · " + condition(t),
            ),
          )
          .join(""),
      );
    if (kind === "catalogue")
      return doc(
        "Supplier catalogue",
        "Purchases",
        Object.entries(TRUCK_TYPES)
          .map(([k, t]) =>
            button(
              "buy:" + k,
              truckArt(k) + t.label + " · " + money(truckPrice(state, k)),
              "purchase",
              state.cash < truckPrice(state, k) ? "disabled" : "",
            ),
          )
          .join(""),
      );
    if (kind === "dock")
      return doc(
        "Contractor’s quotation",
        "Loading dock",
        `<p>Crossroads Depot</p><dl class="ruled">${typed("Construction", money(LOADING_DOCK_COST))}</dl>${button("build", state.loadingDock ? "Installed" : "Authorize construction", "action", state.loadingDock || state.cash < LOADING_DOCK_COST ? "disabled" : "")}`,
      );
    if (kind === "accounts")
      return doc(
        "Register tape",
        "Daily accounts",
        `<dl class="ruled">${[
          ["Haulage", state.report.revenue],
          ["Fuel", -state.report.fuel],
          ["Workshop", -state.report.service],
          ["Orders", state.report.contracts],
          ["Net", state.report.profit],
          ["Balance", state.cash],
        ]
          .map(([k, v]) => typed(k, money(v)))
          .join("")}</dl>`,
        "register-tape",
      );
    return doc(
      "Dispatch manual",
      "Operating rules",
      "<p>Tap a route to inspect tomorrow’s load. Choose a truck from the roster to see its service record or change its lane.</p><p>Distance since overhaul determines wear. The odometer records the truck’s lifetime distance.</p>",
    );
  }
  function render() {
    const scene =
      view === "fleet"
        ? fleet()
        : view === "contracts"
          ? contract()
          : view === "controls"
            ? controls()
            : network();
    const next = root.cloneNode(false);
    next.innerHTML = header() + nav() + "<main>" + scene + "</main>";
    morphdom(root, next, {
      childrenOnly: true,
      onBeforeElUpdated: (a, b) => !a.isEqualNode(b),
    });
    if (documentId) {
      const nextSheet = sheet.cloneNode(false);
      nextSheet.innerHTML = content(documentId);
      morphdom(sheet, nextSheet, {
        childrenOnly: true,
        onBeforeElUpdated: (a, b) => !a.isEqualNode(b),
      });
    }
  }
  function open(id) {
    documentId = id;
    sheet.innerHTML = content(id);
    if (!sheet.open) sheet.showModal();
    sheet.setAttribute("aria-label", sheet.querySelector("h2").textContent);
    sheet.scrollTop = 0;
  }
  sheet.addEventListener("close", () => {
    documentId = "";
  });
  function day() {
    state = advanceDay(state);
    latest();
    render();
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      root.querySelector(".day span").animate(
        [
          { opacity: 0.4, transform: "translateY(-4px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 180 },
      );
  }
  document.addEventListener("click", async (e) => {
    const el = e.target.closest("[data-do]");
    if (!el || el.disabled) return;
    const [action, key, dest] = el.dataset.do.split(":");
    if (action === "view") {
      view = key;
      render();
      scrollTo(0, 0);
    }
    if (action === "doc") open(el.dataset.do.slice(4));
    if (action === "close") sheet.close();
    if (action === "rate") {
      speed = Number(key);
      last = performance.now();
      render();
      play("click");
    }
    if (action === "step") {
      elapsed = 0;
      day();
    }
    if (action === "sound") {
      sound = !sound;
      try {
        await setSound(sound);
      } catch {
        sound = false;
      }
      render();
    }
    if (action === "move") {
      state = moveTruck(state, Number(key), dest);
      latest();
      render();
      open("truck:" + key);
      play("slide");
    }
    if (action === "donor") {
      donor = Number(key);
      sheet.close();
      render();
    }
    if (action === "sign") {
      const signed = signFairhaven(state, truckLane(state, donor), donor);
      if (signed !== state) {
        state = signed;
        signedDay = state.day;
        latest();
        render();
        const impression = root.querySelector(".impression");
        impression.classList.add("striking");
        play(
          "stamp",
          matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 0.14,
        );
      }
    }
    if (action === "overhaul") {
      state = overhaulTruck(state, Number(key));
      latest();
      render();
    }
    if (action === "buy" || action === "build") {
      state = action === "buy" ? buyTruck(state, key) : buyLoadingDock(state);
      latest();
      render();
    }
    if (action === "stamp") {
      filing = true;
      play("stamp");
      render();
    }
  });
  setInterval(() => {
    const now = performance.now();
    if (!document.hidden) elapsed += (now - last) * speed;
    last = now;
    if (elapsed >= DAY_MS) {
      elapsed %= DAY_MS;
      day();
    }
  }, 100);
  render();
  if (new URLSearchParams(location.search).get("sheet") === "route")
    open("route:" + warningLane);
}
