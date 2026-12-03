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
} from "../../../src/upkeep.js";
import { OfficeMotion, drums, gestures } from "../../../src/office-motion.js";

import { districtMap } from "./survey.js";
import {
  addingTape,
  keyBoard,
  spike,
  gauge,
  binder,
  mail,
  place,
  freight,
} from "./stations.js";
import { fitForms } from "./office-assembly.js";
import {
  clock as timeClock,
  speedBox,
  pointSelector,
  acceptedStamp,
  paintStrike,
  strikeDuration,
} from "./desk-parts.js";
import { play, setSound } from "./sound.js";

const scene = document.querySelector("#scene");
let selectedTruck = null;
let topic = "Dispatch";
const motion = new OfficeMotion(scene);
const lane = "crossroads-northmarket-food";
let state = advanceDay(newGame(0));
let closingCash = state.cash;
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
  wall.querySelector(".speed-box").dataset.transport = speed
    ? "Running"
    : "Paused";
  const notices = outlook.shortage.map((n) => ({
    section: "fleet",
    text:
      place(n.nodeId) +
      " · " +
      n.quantity +
      " " +
      freight(n.cargo).toLowerCase() +
      " short",
  }));
  if (status === "open" && form.expiresDay <= state.day)
    notices.push({
      section: "contracts",
      text: place(form.nodeId) + " booking expires today",
    });
  for (const t of state.fleet) {
    if (t.shopDays || wearKm(t) >= WEAR_WARNING)
      notices.push({
        section: "fleet",
        text: `Truck #${t.id} · ${condition(t)}`,
      });
  }
  for (const incident of state.disruptions) {
    const entry = DISRUPTIONS[incident.kind];
    if (entry)
      notices.push({
        section: "network",
        text: `${entry.name} · days ${incident.start}–${incident.end}`,
      });
  }
  const band = (plane, content, id = "") =>
    `<div class="surface-band" data-plane="${plane}" ${id ? 'id="' + id + '"' : ""}><div class="band-inner">${content}</div></div>`;
  const filing = state.contracts
    .map(
      (c) =>
        `<p>${place(c.nodeId)} · ${freight(c.cargo)}<br>${c.delivered} / ${c.quantity} pallets · due day ${c.dueDay}</p>`,
    )
    .join("");
  scene.innerHTML =
    band(
      "desk",
      `<div class="morning">${addingTape(state, closingCash)}${spike(notices)}</div>
    <article class="route sheet"><header class="ticket-head"><h2>Dispatch ticket</h2><span>Fresh food</span></header>
    <h3 class="destination">Crossroads → Northmarket</h3><div class="gap"><strong>${covered} of ${target} pallets</strong><span class="pencil">${short} short</span></div>
    <div class="pallets" aria-hidden="true" style="grid-template-columns:repeat(${Math.max(1, target)},1fr)">${Array.from({ length: target }, () => '<i class="empty"><b></b></i>').join("")}</div>
    ${gauge(confidence)}${button("assign", (assigned ? "Release" : "Assign") + " #" + spareId)}</article>
`,
      "network",
    ) +
    band(
      "wall",
      districtMap(state, delivery) + keyBoard(state, selectedTruck),
    ) +
    band(
      "desk",
      `<div class="order-stack"><div class="form-tray"><h2 class="in-plate">IN</h2><article class="bill"><header class="ticket-head"><h2>Order form</h2><span>Freight booking</span></header>
    <dl class="entries"><div><dt>Consignee</dt><dd>${place(form.nodeId)}</dd></div><div><dt>Freight</dt><dd>${freight(form.cargo)}</dd></div><div><dt>Order</dt><dd>${form.quantity} pallets</dd></div><div><dt>Due day</dt><dd>${form.dueDay}</dd></div><div><dt>Bonus</dt><dd>$${form.reward}</dd></div></dl>
    <div class="bill-foot"><span>Expires day ${form.expiresDay}</span>${status === "open" ? button("accept", '<span class="stamp-box">ACCEPTED<br>stamp here</span>') : status === "accepted" ? acceptedStamp() : `<b class="stamp bad">${status}</b>`}</div></article></div>
    <section class="clipboard"><article class="receipt"><h2>Accepted contracts</h2><div class="file-rule"><small>Consignee / commodity / delivery</small>${filing || "<p>No bookings filed.</p>"}</div></article></section></div>${mail(state)}`,
      "contracts",
    ) +
    band(
      "desk",
      `<section class="ledger"><header class="ticket-head"><h2>Daily accounts</h2><span>Day ${state.day}</span></header>
    <dl class="entries">${[
      ["Haulage", state.report.revenue],
      ["Fuel", -state.report.fuel],
      ["Service", -state.report.service],
      ["Net profit", state.report.profit],
    ]
      .map(([l, n]) => `<div><dt>${l}</dt><dd>$${n}</dd></div>`)
      .join("")}</dl><h3>Dispatch history</h3>
    <ul class="ledger-events">${events.map((e) => `<li>${esc(e.title)}<b class="stamp ${stampFor(e) === "Delivered" ? "good" : "bad"}">${stampFor(e)}</b></li>`).join("")}</ul></section>
    ${binder(topic)}<div class="bench-tools">${button("overhaul", "Overhaul #5", truck.shopDays || state.cash < 900 ? "disabled" : "")}${button("away", "Sample away return")}${!state.nodes.quarry && state.growth?.offers.quarry ? button("quarry", "Open Slate Quarry", state.cash < 3400 ? "disabled" : "") : ""}</div>
    ${away ? `<div class="away-stack">Depot consolidation · ${away.blocks} batches<br>${away.moved.food} food · ${away.moved.materials} materials</div>` : ""}`,
      "logbook",
    );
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
  for (const [id, amount] of [
    ["cash", state.cash],
    ["profit", state.report.profit],
  ]) {
    const output = el("#" + id);
    bind(id, amount, output, (_t, reading) => {
      output.textContent = Math.round(reading).toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      });
    });
  }
  number("wear", truck.odometer ?? wear, 5, false);
  const clock = wall.querySelector(".timeclock"),
    dayNumber = clock.querySelector("strong");
  bind("clock", state.day, clock, (t, _, from) => {
    clock.querySelector(".card").style.transform =
      t === 1 ? "" : `translateY(${Math.sin(t * Math.PI) * 36}%)`;
    dayNumber.textContent = String(
      t < 0.5 ? Math.round(from) : state.day,
    ).padStart(2, "0");
  });
  gesture("sticker", service, el('[data-truck="5"] .condition'), "peel");
  gesture(
    "hook",
    truck.shopJob ?? visit?.job ?? "lane",
    el('[data-truck="5"]'),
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
  if (strike)
    bind(
      "contract",
      form.id + "/" + status,
      strike,
      (t) => paintStrike(strike, t),
      { duration: strikeDuration },
    );
  else gesture("contract", form.id + "/" + status, el(".bill .stamp"), "stamp");
  gesture("slip", short ? "short-" + short : "", el(".spiked-slip"), "slip");
  gesture(
    "memo",
    bid ? state.day + "/" + bid.label : "",
    el(".tideway"),
    "stamp",
  );
  gesture(
    "site-quarry",
    Boolean(state.nodes.quarry),
    el('[data-site="quarry"]'),
    "pin",
  );
  gesture("cross", disruption?.start ?? "", el(".closure-mark"), "stamp");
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
  const needle = el(".dial-needle");
  bind("confidence", confidence, needle, (t, _, from) => {
    needle.setAttribute(
      "transform",
      `rotate(${(from + (confidence - from) * t) * 1.8} 80 76)`,
    );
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

function assignedDestination() {
  return truckLane(state, spareId) === lane ? "idle" : lane;
}
function rehang(id, destination) {
  const selector = `[data-truck="${id}"]`;
  const old = scene.querySelector(selector).getBoundingClientRect();
  state = moveTruck(state, id, destination);
  selectedTruck = null;
  render();
  const key = scene.querySelector(selector);
  const next = key.getBoundingClientRect();
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    key.style.zIndex = "8";
    const flight = key.animate(
      [
        {
          transform: `translate(${old.left - next.left}px,${old.top - next.top}px)`,
        },
        {
          transform: `translate(${(old.left - next.left) * 0.6}px,${(old.top - next.top) * 0.6 - 20}px) rotate(-7deg)`,
        },
        { transform: "rotate(4deg)", offset: 0.84 },
        { transform: "rotate(0deg)" },
      ],
      { duration: 670, easing: "ease-in-out" },
    );
    flight.onfinish = () => (key.style.zIndex = "");
  }
  if (old.bottom > 0 && old.top < innerHeight)
    key.focus({ preventScroll: true });
  play("slide");
}

function resolveDay(count = 1) {
  for (let i = 0; i < count; i++) state = advanceDay(state);
  closingCash = state.cash;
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
  const tag = e.target.closest("[data-truck]");
  if (tag) {
    selectedTruck =
      selectedTruck === Number(tag.dataset.truck)
        ? null
        : Number(tag.dataset.truck);
    render();
    scene
      .querySelector(`[data-truck="${tag.dataset.truck}"]`)
      .focus({ preventScroll: true });
    return;
  }
  const plate = e.target.closest("[data-destination]");
  if (plate && selectedTruck !== null) {
    rehang(selectedTruck, plate.dataset.destination);
    return;
  }
  const divider = e.target.closest("[data-topic]");
  if (divider) {
    topic = divider.dataset.topic;
    render();
    scene
      .querySelector(`[data-topic="${topic}"]`)
      .focus({ preventScroll: true });
    return;
  }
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
  } else if (action === "assign") {
    rehang(spareId, assignedDestination());
    return;
  } else if (action === "accept") {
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
    closingCash = state.cash;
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
