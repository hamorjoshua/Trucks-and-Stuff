import {
  advanceDay,
  newGame,
  forecastDay,
  acceptContract,
  moveTruck,
  roster,
  truckLane,
  catchUp,
  openSite,
  DISRUPTIONS,
  DAY_MS,
  AWAY_BLOCK_MS,
} from "../../../src/sim.js";
import {
  condition,
  overhaulTruck,
  wearKm,
  WEAR_WARNING,
  WEAR_RISK,
} from "../../../src/upkeep.js";
import { OfficeMotion, drums, gestures } from "../../../src/office-motion.js";

import "./survey.js";
import { fitForms } from "./office-assembly.js";
import { clock as timeClock, speedBox, pointSelector, mark, acceptedStamp, paintStrike, strikeDuration } from "./desk-parts.js";
import { play, setSound } from "./sound.js";

const scene = document.querySelector("#scene");
const manual = document.querySelector("#manual");
const motion = new OfficeMotion(scene);
const lane = "crossroads-northmarket-food";
let state = advanceDay(newGame(0));
const truckId = 5,
  spareId = roster(state, "idle")[0].id;
const initialSpeed = Number(new URLSearchParams(location.search).get("speed"));
let speed = [1, 4, 10].includes(initialSpeed) ? initialSpeed : 0,
  elapsed = 0,
  last = performance.now(),
  away = null;
let dialRate = speed || 1;
let form = state.offers[0],
  status = "open",
  muted = true;
let outlookState,
  outlook,
  summarize = false;

scene.addEventListener("office-motion-start", ({ detail: { key } }) => {
  switch (key) {
    case "clock":
    case "fast-day":
      play("punch");
      break;
    case "contract":
      play("stamp", strikeDuration / 2 / 1000);
      break;
    case "log-0":
      play("stamp", 0.045);
      break;
    case "wear":
      play("click", 0.11);
      break;
    case "cash":
      play("ratchet", 0.16);
      break;
    case "pallets":
    case "return":
    case "memo":
      play("slide");
      break;
  }
});

const esc = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
const button = (action, label, attrs = "") =>
  `<button data-action="${action}" ${attrs}>${label}</button>`;
const stampFor = (e) =>
  e.title.includes("broke down")
    ? "Broke down"
    : /spoil/i.test(e.title)
      ? "Spoiled"
      : e.type === "shortage"
        ? "Short"
        : e.type === "shipment" || e.type === "delivery"
          ? "Delivered"
          : "";

export function render() {
  const focus = scene.contains(document.activeElement)
    ? document.activeElement.dataset.action
    : null;
  if (state !== outlookState) {
    outlook = forecastDay(state);
    outlookState = state;
  }
  const truck = state.fleet.find((t) => t.id === truckId);
  const target = outlook.demand.northmarket.food;
  const short =
    outlook.shortage.find(
      (s) => s.nodeId === "northmarket" && s.cargo === "food",
    )?.quantity ?? 0;
  const covered = target - short;
  const confidence = state.nodes.northmarket.reputation;
  const wear = wearKm(truck),
    service = condition(truck);
  const assigned = truckLane(state, spareId) === lane;
  const events = state.report.events.filter((e) => stampFor(e)).slice(0, 3);
  const bid = state.report.rival?.specials[0];
  const visit = state.report.shop.find((t) => t.id === truckId);
  const delivery = state.report.lanes[lane]?.quantity ?? 0;
  const disruption = state.report.disruptions.find(
    (d) => DISRUPTIONS[d.kind]?.lane === "crossroads-lakeside-food",
  );
  const fast = speed >= 4 || summarize;
  const wall = document.querySelector(".wall");
  if (wall.querySelector("office-clock")) {
    wall.querySelector("office-clock").outerHTML = timeClock(state.day);
    wall.querySelector("office-speed").outerHTML = speedBox(dialRate);
  }
  pointSelector(wall.querySelector(".speed-box"), dialRate);
  scene.innerHTML = `<div class="surface-band" data-plane="desk"><div class="band-inner"><dl class="tape"><div><dt>Cash</dt><dd id="cash"></dd></div><div><dt>Profit</dt><dd id="profit" class="${state.report.profit < 0 ? "ink-loss" : ""}"></dd></div></dl>
    <div class="day-control"><span>${speed ? "Running" : "Paused"}</span>${button("day", "Next day")}</div>
    <article class="route sheet"><header class="ticket-head"><h2>Dispatch</h2><span>${mark("food")}Fresh food</span></header>
      <h3 class="destination">Crossroads → Northmarket</h3><div class="gap"><strong>${covered} of ${target} pallets</strong><span class="pencil">${short} short</span></div>
      <div class="pallets" aria-hidden="true" style="grid-template-columns:repeat(${Math.max(1, target)},1fr)">${Array.from({ length: target }, (_, i) => `<i class="empty"><b></b></i>`).join("")}</div>
      <footer class="confidence"><div>Customer confidence <strong>${confidence}/100</strong></div><div class="ruler"><i style="--at:${confidence}%"></i></div><div class="ticks"><span>60</span><span>70</span><span>80</span></div></footer>
      ${button("assign", (assigned ? "Release" : "Assign") + " #" + spareId)}</article>
    </div></div><div class="surface-band" data-plane="wall"><div class="band-inner">
    <section class="board"><h2>${truck.shopDays ? "Workshop hook" : "Lane assignments"}</h2><peg-field><div class="keytag ${truck.shopDays ? "workshop-hook" : ""}"><i class="eyelet"></i>${mark("truck")}<div><h3>Standard #5</h3><p>Crossroads <span class="route-end">→ Northmarket</span></p></div>
      <div class="service"><strong class="odometer"><span id="wear"></span> <small>km</small></strong><span class="sticker ${truck.shopJob === "breakdown repair" || wear >= WEAR_RISK ? "risk" : wear >= WEAR_WARNING ? "warn" : ""}"><b title="${esc(service)}">${wear >= WEAR_WARNING ? mark(wear >= WEAR_RISK ? "risk" : "warning") : ""}${esc(service.replace("high breakdown risk", "high risk").replace("breakdown repair", "repair"))}</b><span>${wear < WEAR_WARNING ? "Warn 4,400 km" : wear < WEAR_RISK ? "Risk 5,400 km" : "High at 7,000 km"}</span></span></div></div></peg-field></section>
    </div></div><div class="surface-band" data-plane="desk"><div class="band-inner">
    <div class="form-tray"><h2 class="in-plate" aria-label="Incoming orders">IN</h2>${status === "expired" ? '<span class="filed">Expired order filed</span>' : ""}<article class="bill"><header class="ticket-head"><h2>Order form</h2><span>${esc(form.nodeId)}</span></header><div class="bill-foot"><span>${form.quantity} ${esc(form.cargo)} pallets</span>${status === "open" ? button("accept", '<span class="stamp-box">ACCEPTED<br>stamp here</span>') : status === "accepted" ? acceptedStamp() : `<b class="stamp bad">${status}</b>`}</div></article></div>
    <section class="ledger"><h2>Dispatch history</h2><ul class="ledger-events">${events.map((e) => `<li>${esc(e.title)}<b class="stamp ${stampFor(e) === "Delivered" ? "good" : "bad"}">${stampFor(e)}</b></li>`).join("")}</ul></section>
    </div></div><div class="surface-band" data-plane="wall"><div class="band-inner">
    <section class="wall-map"><survey-print><div class="map-face"><svg class="map-lines" viewBox="0 0 320 250" preserveAspectRatio="none"><path d="M152 118L263 130 M152 118L208 202"/></svg>
    <span class="pin cedar">Cedar Farms</span><span class="pin steel">Steelworks</span><span class="pin bayport">Bayport</span><span class="pin depot">Crossroads</span><span class="pin market">Northmarket</span><span class="pin lake">Lakeside</span><span class="freight-tag">${delivery}</span><span class="trip" hidden>${mark("truck")}</span>${state.nodes.quarry ? '<span class="pin quarry">Slate Quarry</span>' : ""}${state.nodes.westbank ? '<span class="pin westbank">Westbank</span>' : ""}${state.nodes.fairhaven ? '<span class="pin fairhaven">Fairhaven</span>' : ""}${disruption ? '<span class="map-cross" aria-label="Road closed"><i></i><i></i></span>' : ""}</div></survey-print><p class="map-key">Dispatch lanes ${disruption ? "· × Closed" : ""}</p></section>
    </div></div><div class="surface-band" data-plane="desk"><div class="band-inner">
    ${short ? `<div class="slip">${short} food pallets short tomorrow</div>` : ""}
    ${bid ? `<div class="memo">${mark("vessel")}Tideway · ${esc(bid.label)}</div>` : ""}
    <div class="bench-tools">${button("overhaul", "Overhaul #5", truck.shopDays || state.cash < 900 ? "disabled" : "")}${button("away", "Sample away return")}${!state.nodes.quarry && state.growth?.offers.quarry ? button("quarry", "Open Slate Quarry", state.cash < 3400 ? "disabled" : "") : ""}</div>
    ${away ? `<div class="away-stack">Depot consolidation · ${away.blocks} batches<br>${away.moved.food} food · ${away.moved.materials} materials</div>` : ""}</div></div>`;
  scene.lastElementChild.firstElementChild.append(manual);
  fitForms(scene);
  if (focus)
    scene
      .querySelector(`[data-action="${focus}"]`)
      ?.focus({ preventScroll: true });
  const el = (selector) => scene.querySelector(selector);
  function bind(key, value, node, paint, options = {}) {
    motion.bind(key, value, node, paint, { instant: fast, ...options });
  }
  function gesture(key, id, node, kind) {
    bind(key, id, node, (t) => {
      node.style.transform = t === 1 ? "" : gestures[kind](t);
    });
  }
  function number(key, value, digits, money) {
    const node = el("#" + key);
    bind(
      key,
      value,
      node,
      drums(
        node,
        value,
        motion.records.get(key)?.shown ?? value,
        digits,
        money,
      ),
    );
  }
  number("cash", state.cash, 1, true);
  number("profit", state.report.profit, 1, true);
  number("wear", wear, 5, false);
  const clock = wall.querySelector(".timeclock"),
    dayNumber = clock.querySelector("strong");
  bind("clock", state.day, clock, (t, _, from) => {
    clock.querySelector(".card").style.transform =
      t === 1 ? "" : `translateY(${Math.sin(t * Math.PI) * 36}%)`;
    dayNumber.textContent = String(
      t < 0.5 ? Math.round(from) : state.day,
    ).padStart(2, "0");
  });
  gesture("sticker", service, el(".sticker"), "peel");
  gesture(
    "hook",
    truck.shopJob ?? visit?.job ?? "lane",
    el(".hang-set"),
    truck.shopJob === "breakdown repair" ? "jolt" : "swing",
  );
  const sheet = el(".bill");
  bind(
    "offer",
    form.id + "/" + (status === "expired" ? "filed" : "visible"),
    sheet,
    (t) => {
      const exit = status === "expired" ? Math.max(0, (t - 0.6) / 0.4) : 0;
      sheet.style.transform = exit
        ? `translateX(${exit * 105}%)`
        : status === "expired" || t === 1
          ? ""
          : gestures.slip(t);
      sheet.style.visibility = exit >= 1 ? "hidden" : "";
    },
    { duration: 580 },
  );
  const strike = el(".bill .strike");
  if (strike) bind("contract", form.id + "/" + status, strike, t => paintStrike(strike,t),
    { duration: strikeDuration });
  else gesture("contract", form.id + "/" + status, el(".bill .stamp"), "stamp");
  gesture("slip", short ? "short-" + short : "", el(".slip"), "slip");
  gesture("memo", bid ? state.day + "/" + bid.label : "", el(".memo"), "stamp");
  gesture("site-quarry", Boolean(state.nodes.quarry), el(".quarry"), "pin");
  const cross = el(".map-cross");
  bind("cross", disruption?.start ?? "", cross, (t) => {
    [...cross.children].forEach((stroke, i) => {
      stroke.style.transform = `rotate(${i ? "-" : ""}45deg) scaleX(${Math.min(1, Math.max(0, 2 * t - i))})`;
    });
  });
  const stack = el(".away-stack");
  bind(
    "return",
    away?.id ?? "",
    stack,
    (t) => {
      stack.style.transform = t === 1 ? "" : gestures.slip(t);
    },
    { instant: false, duration: 200 },
  );
  for (let i = 0; i < 3; i++) {
    const row = el(`.ledger-events li:nth-child(${i + 1})`);
    gesture(
      "log-" + i,
      events[i] ? state.day + "/" + events[i].title : "",
      row?.querySelector("b"),
      "stamp",
    );
  }
  const squares = [...scene.querySelectorAll(".pallets i")];
  bind("pallets", covered, el(".pallets"), (t, _, from) => {
    const level = from + (covered - from) * t;
    squares.forEach((square, i) => {
      square.firstChild.style.transform = `scaleY(${Math.min(1, Math.max(0, level - i))})`;
    });
  });
  const needle = el(".ruler i"),
    width = needle.parentElement.offsetWidth;
  bind("confidence", confidence, needle, (t, _, from) => {
    const spring = Math.exp(-6 * t) * Math.cos(6 * t);
    needle.style.transform =
      t === 1
        ? ""
        : `translateX(${((width * (from - confidence)) / 100) * spring}px)`;
  });
  const trip = el(".trip"),
    map = trip.parentElement;
  const dx = map.clientWidth * 0.35,
    dy = map.clientHeight * 0.05;
  bind(
    "trip",
    delivery ? state.day : 0,
    trip,
    (t) => {
      trip.hidden = !delivery || t === 1;
      trip.style.transform =
        t === 1 ? "" : `translate(${dx * t}px,${dy * t}px)`;
    },
    { duration: 550 },
  );
  motion.bind(
    "fast-day",
    state.day,
    el(".ledger"),
    (t) => {
      el(".ledger").style.opacity = t === 1 ? "" : String(0.55 + 0.45 * t);
    },
    { instant: !fast, duration: 120 },
  );
}

function resolveDay(count = 1) {
  for (let i = 0; i < count; i++) state = advanceDay(state);
  if (status === "open" && !state.offers.some((o) => o.id === form.id))
    status = "expired";
  else if (status !== "open" && state.offers.length) {
    form = state.offers[0];
    status = "open";
  }
  summarize = count > 1;
  render();
  summarize = false;
}
document.addEventListener("click", (e) => {
  const buttonEl = e.target.closest("[data-action]");
  if (!buttonEl) return;
  const action = buttonEl.dataset.action;
  if (action === "sound") {
    muted = !muted;
    setSound(!muted)
      .then(() => {
        if (!muted) play("click");
      })
      .catch(() => {
        muted = true;
        buttonEl.textContent = "Sound unavailable";
        buttonEl.setAttribute("aria-pressed", "false");
      });
    buttonEl.textContent = muted ? "Sound off" : "Sound on";
    buttonEl.setAttribute("aria-pressed", String(muted));
    return;
  }
  if (action.startsWith("speed-")) {
    const rate = Number(action.split("-")[1]);
    dialRate = rate;
    speed = speed === rate ? 0 : rate;
    play("click");
    last = performance.now();
    if (speed >= 4) motion.finish();
  } else if (action === "day") {
    elapsed = 0;
    resolveDay();
    return;
  } else if (action === "assign")
    state = moveTruck(
      state,
      spareId,
      truckLane(state, spareId) === lane ? "idle" : lane,
    );
  else if (action === "accept") {
    state = acceptContract(state, form.id);
    if (state.contracts.some((c) => c.id === form.id)) status = "accepted";
  } else if (action === "overhaul") state = overhaulTruck(state, truckId);
  else if (action === "quarry") state = openSite(state, "quarry", spareId);
  else if (action === "away") {
    const result = catchUp(
      { ...state, awayEnabled: true, savedAt: 0 },
      3 * AWAY_BLOCK_MS,
    );
    state = result.state;
    away = { ...result.away, id: (away?.id ?? 0) + 1 };
  }
  summarize = action === "away";
  render();
  summarize = false;
});
document.addEventListener("visibilitychange", () => {
  last = performance.now();
});
setInterval(() => {
  const now = performance.now();
  if (speed && !document.hidden) elapsed += (now - last) * speed;
  last = now;
  const days = Math.floor(elapsed / DAY_MS);
  if (days) {
    elapsed %= DAY_MS;
    resolveDay(days);
  }
}, 100);
render();
