import { mark } from "./desk-parts.js";
// The print carries the survey grid. All marks made by dispatch sit on the
// clear sheet above it, including the motion specimen's resolved truck trip.
class SurveyPrint extends HTMLElement {
  connectedCallback() {
    if (this.querySelector(".acetate")) return;
    const face = this.querySelector(".map-face");
    if (!face) return;
    const film = document.createElement("div");
    film.className = "acetate";
    const symbols = { cedar: "farm", steel: "mill", depot: "depot", market: "market",
      lake: "lake", bayport: "port", quarry: "quarry", westbank: "bridge", fairhaven: "grain" };
    for (const pin of face.querySelectorAll(".pin")) {
      const place = [...pin.classList].find(name => symbols[name]);
      pin.insertAdjacentHTML("afterbegin", mark(symbols[place]));
    }
    film.append(...face.childNodes);
    face.append(film);
    const margin = document.createElement("div");
    margin.className = "survey-margin";
    face.before(margin);
    margin.append(face);
    margin.insertAdjacentHTML(
      "afterbegin",
      '<div class="survey-columns" aria-hidden="true"><span>A</span><span>B</span><span>C</span><span>D</span></div><div class="survey-rows" aria-hidden="true"><span>1</span><span>2</span><span>3</span></div>',
    );
    margin.insertAdjacentHTML(
      "beforeend",
      '<div class="survey-index"><span class="compass">▲ N</span><span class="survey-scale">1 grid division</span></div>',
    );
    this.insertAdjacentHTML(
      "beforeend",
      '<footer class="survey-cartouche"><strong>Crossroads District</strong><span>Aerial survey · Sheet 01</span><span>Surveyed 14 Jun 1952</span></footer>',
    );
  }
}
customElements.define("survey-print", SurveyPrint);
