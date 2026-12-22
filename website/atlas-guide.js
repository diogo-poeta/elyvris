// Atlas guide: the far field of one multipole alone, in the plane of E (vertical) and k (to the right).
// a_n alone gives S2 ∝ tau_n(theta), b_n alone gives S2 ∝ pi_n(theta) (Bohren & Huffman eqs. 4.47 and 4.74).
import { mieCoefficients, efficiencies } from "./atlas-mie.js";
import { pattern, wavelengthColour } from "./atlas-sphere.js";
import { reducedMotion } from "./atlas-fx.js";

const NS = "http://www.w3.org/2000/svg";

// pi_n and tau_n of one order at cos(theta) = mu.
export function angular(order, mu) {
  let piPrev = 0, piN = 1;
  for (let n = 2; n <= order; n++) { const next = ((2 * n - 1) * mu * piN - n * piPrev) / (n - 1); piPrev = piN; piN = next; }
  return { pi: piN, tau: order * mu * piN - (order + 1) * piPrev };
}

export function drawModes(root) {
  for (const svg of root.querySelectorAll(".mode-art:not([data-drawn])")) {
    const order = Number(svg.dataset.order), magnetic = svg.dataset.kind === "b", steps = 360;
    const I = [];
    for (let s = 0; s <= steps; s++) { const a = angular(order, Math.cos(2 * Math.PI * s / steps)); I.push((magnetic ? a.pi : a.tau) ** 2); }
    const top = Math.max(...I), R = 46, pts = I.map((v, s) => {
      const th = 2 * Math.PI * s / steps, rho = R * v / top;
      return `${(60 + rho * Math.cos(th)).toFixed(1)} ${(60 - rho * Math.sin(th)).toFixed(1)}`;
    });
    const add = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); svg.append(e); };
    for (const r of [R / 2, R]) add("circle", { cx: 60, cy: 60, r, class: "mode-ring" });
    add("path", { d: "M8 60H112M60 8V112", class: "mode-axis" });
    add("path", { d: "M" + pts.join("L") + "Z", class: "mode-lobe" });
    add("circle", { cx: 60, cy: 60, r: 1, class: "mode-ball" });
    svg.dataset.drawn = "";
  }
}

// ---------------------------------------------------------------- the spectrum that follows the text
// A silicon sphere in air, calculated here with atlas-mie.js from the same optical constants as the Atlas.
// The A and K marks are read from the stored Atlas labels, so they appear only where the Atlas places them.

const DATA = "atlas-data/Si_Green2008__air.json";
const W0 = 400, W1 = 1000, QMAX = 11;
const LINES = ["hi", "eq", "mq", "ed", "md", "sca"];   // drawn in this order, the total last
const LABELS = { ed: "ED", md: "MD", eq: "EQ", mq: "MQ" };
const WORDS = { ed: "electric dipole", md: "magnetic dipole", eq: "electric quadrupole", mq: "magnetic quadrupole", hi: "higher orders" };
const byId = (id) => document.getElementById(id);
const make = (tag, attrs, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.append(e);
  return e;
};

// Channel efficiencies at one wavelength. "hi" is everything from the octupoles up, so the five add up to the total.
function pointAt(d, wl, r) {
  const u = Math.min(d.n.length - 1, Math.max(0, wl - d.wavelength_nm.start)), i = Math.min(d.n.length - 2, Math.floor(u)), f = u - i;
  const nk = [d.n[i] + f * (d.n[i + 1] - d.n[i]), d.k[i] + f * (d.k[i + 1] - d.k[i])];
  const c = mieCoefficients(2 * Math.PI * r / wl, nk), e = efficiencies(c);
  const ed = e.Q_sca_a[0], md = e.Q_sca_b[0], eq = e.Q_sca_a[1] || 0, mq = e.Q_sca_b[1] || 0;
  return { nk, sca: e.Q_sca, ed, md, eq, mq, hi: Math.max(0, e.Q_sca - ed - md - eq - mq), a1: Math.hypot(...c.a[0]), back: e.Q_back / e.Q_sca };
}

export function numbersAt(d, wl, r) { return pointAt(d, wl, r); }   // used by scripts/check-atlas-guide.mjs

let scan = null;   // { d, wl, r, spec, specR, stop, raf }

export async function startGuide(root) {
  drawModes(root);
  drawFano();
  if (scan) { layoutScan(); followText(true); return; }
  scan = { wl: 771, r: 100, stop: null };
  byId("fano-q").addEventListener("input", drawFano);
  try {
    const res = await fetch(DATA);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    scan.d = await res.json();
  } catch (error) {
    console.error(error);
    scan = null;
    byId("scan").classList.add("is-empty");
    byId("scan-error").hidden = false;
    return;
  }
  byId("scan").classList.remove("is-empty");
  byId("scan-error").hidden = true;
  buildDial();
  layoutScan();
  followText(true);

  new ResizeObserver(layoutScan).observe(byId("scan-spec"));
  const visible = () => !root.hidden;
  let queued = false;
  const onScroll = () => {
    if (queued || !visible()) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; followText(false); });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  byId("scan-range").addEventListener("input", (e) => { cancelAnimationFrame(scan.raf); scan.wl = +e.target.value; if (!Number.isInteger(scan.r)) scan.r = scan.goalR; drawScan(); });
  for (const b of root.querySelectorAll("button.wl")) b.addEventListener("click", () => moveTo(+b.dataset.wl, +(b.dataset.r || b.closest(".stop").dataset.r)));
  // Drag anywhere on the plot. Vertical swipes still scroll the page (touch-action: pan-y).
  const svg = byId("scan-spec");
  const point = (e) => {
    const box = svg.getBoundingClientRect(), g = scan.g;
    cancelAnimationFrame(scan.raf);
    if (!Number.isInteger(scan.r)) scan.r = scan.goalR;
    scan.wl = Math.round(Math.min(W1, Math.max(W0, W0 + (e.clientX - box.left - g.l) / g.w * (W1 - W0))));
    drawScan();
  };
  svg.addEventListener("pointerdown", (e) => { svg.setPointerCapture(e.pointerId); point(e); });
  svg.addEventListener("pointermove", (e) => { if (svg.hasPointerCapture(e.pointerId)) point(e); });
}

// The section being read: the last one whose heading has passed the reading line.
function followText(jump) {
  const stops = [...document.querySelectorAll("#resonances .stop")];
  const fig = byId("scan").getBoundingClientRect(), stacked = getComputedStyle(byId("scan")).getPropertyValue("--stacked").trim() === "1";
  const top = stacked ? Math.max(0, fig.bottom) : 0, line = top + (innerHeight - top) * (stacked ? .4 : .5);
  let now = stops[0];
  for (const s of stops) if (s.getBoundingClientRect().top <= line) now = s;
  if (now === scan.stop) return;
  scan.stop = now;
  for (const s of stops) s.classList.toggle("is-now", s === now);
  moveTo(+now.dataset.wl, +now.dataset.r, jump);
}

function moveTo(wl, r, jump = false) {
  cancelAnimationFrame(scan.raf);
  scan.goalR = r;
  if (jump || reducedMotion()) { scan.wl = wl; scan.r = r; drawScan(); return; }
  const from = { wl: scan.wl, r: scan.r }, start = performance.now(), ms = from.r === r ? 550 : 900;
  const step = (now) => {
    const p = Math.min(1, Math.max(0, (now - start) / ms)), s = p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2;
    scan.wl = p < 1 ? from.wl + s * (wl - from.wl) : wl;
    scan.r = p < 1 ? from.r + s * (r - from.r) : r;
    drawScan();
    if (p < 1) scan.raf = requestAnimationFrame(step);
  };
  scan.raf = requestAnimationFrame(step);
}

const X = (wl) => scan.g.l + (wl - W0) / (W1 - W0) * scan.g.w;
const Y = (q) => scan.g.t + scan.g.h * (1 - q / QMAX);

// Axes and empty curves, redrawn when the figure changes size.
function layoutScan() {
  if (!scan?.d) return;
  const svg = byId("scan-spec"), w = svg.clientWidth, h = svg.clientHeight;
  if (!w || !h || (scan.g && scan.g.W === w && scan.g.H === h)) return;
  const g = scan.g = { W: w, H: h, l: 34, t: 8, w: w - 34 - 18, h: h - 8 - 46 };
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.textContent = "";
  for (const q of [0, 5, 10]) {
    make("path", { d: `M${g.l} ${Y(q)}H${g.l + g.w}`, class: "sc-grid" }, svg);
    make("text", { x: g.l - 8, y: Y(q) + 4, class: "sc-num", "text-anchor": "end" }, svg).textContent = q;
  }
  const small = w < 480;
  for (let v = W0; v <= W1; v += small ? 200 : 100) make("text", { x: X(v), y: g.t + g.h + 25, class: "sc-num", "text-anchor": "middle" }, svg).textContent = v;
  make("text", { x: g.l + g.w / 2, y: g.t + g.h + 42, class: "sc-axis", "text-anchor": "middle" }, svg).textContent = "Vacuum wavelength (nm)";
  const y = make("text", { x: g.l + 8, y: g.t + 11, class: "sc-axis" }, svg);
  y.textContent = "Scattering efficiency";
  // The axis itself shows the colour of the light; outside the visible range it is grey.
  const grad = make("linearGradient", { id: "sc-light" }, make("defs", {}, svg));
  for (let v = W0; v <= W1; v += 10) {
    const c = wavelengthColour(v);
    make("stop", { offset: (v - W0) / (W1 - W0), "stop-color": c.visible ? c.rgb : "#3a3f47" }, grad);
  }
  make("rect", { x: g.l, y: g.t + g.h, width: g.w, height: 4, rx: 2, fill: "url(#sc-light)" }, svg);
  scan.lines = {};
  for (const k of LINES) scan.lines[k] = make("path", { class: `sc-line c-${k}` }, svg);
  scan.marks = make("g", {}, svg);
  scan.cursor = make("path", { class: "sc-cursor" }, svg);
  scan.tags = {};
  for (const k in LABELS) { scan.tags[k] = make("text", { class: `sc-tag c-${k}`, "text-anchor": "middle" }, svg); scan.tags[k].textContent = LABELS[k]; }
  scan.dot = make("circle", { r: 4.5, class: "sc-dot" }, svg);
  const range = byId("scan-range");
  range.style.left = `${g.l - 9}px`; range.style.width = `${g.w + 18}px`; range.style.top = `${g.t + g.h + 2 - 12}px`;
  scan.specR = null;
  drawScan();
}

function drawSpectrum() {
  if (scan.specR === scan.r) return;
  scan.specR = scan.r;
  const { d, r } = scan, spec = [];
  for (let wl = W0; wl <= W1; wl++) spec.push(pointAt(d, wl, r));
  scan.spec = spec;
  for (const k of LINES) scan.lines[k].setAttribute("d", "M" + spec.map((p, i) => `${X(W0 + i).toFixed(1)} ${Y(p[k]).toFixed(1)}`).join("L"));
  for (const k in LABELS) {   // each label sits over the total, at the tallest peak of its channel
    let top = 0;
    spec.forEach((p, i) => { if (p[k] > spec[top][k]) top = i; });
    const near = spec.slice(Math.max(0, top - 6), top + 7).map((p) => p.sca);
    scan.tags[k].setAttribute("x", X(W0 + top)); scan.tags[k].setAttribute("y", Y(Math.max(...near)) - 9);
  }
  scan.marks.textContent = "";
  if (!Number.isInteger(r)) return;   // the Atlas stores labels at whole radii
  for (const [kind, list] of [["a", d.anapole], ["k", d.kerker]]) for (const m of list) {
    if (m[1] !== r || m[0] < W0 + 12 || m[0] > W1 - 12) continue;
    const x = X(m[0]), q = pointAt(d, m[0], r).sca;
    let y = scan.g.t + 34;
    for (const k in LABELS) {   // on narrow screens a badge can meet a channel label: move it just clear, up or down
      const tx = +scan.tags[k].getAttribute("x"), ty = +scan.tags[k].getAttribute("y");
      if (Math.abs(x - tx) < 21 && Math.abs(y - (ty - 4)) < 18) y = y < ty - 4 ? ty - 23 : ty + 15;
    }
    make("path", { d: `M${x} ${y + 10}V${Y(q) - 5}`, class: `sc-stem mark-${kind}` }, scan.marks);
    if (kind === "a") make("circle", { cx: x, cy: y, r: 9, class: "sc-badge mark-a" }, scan.marks);
    else make("path", { d: `M${x} ${y - 11}l11 11l-11 11l-11-11z`, class: "sc-badge mark-k" }, scan.marks);
    make("text", { x, y: y + 4, class: "sc-letter", "text-anchor": "middle" }, scan.marks).textContent = kind.toUpperCase();
  }
}

function buildDial() {
  const svg = byId("scan-dial");
  for (const r of [35, 70]) make("circle", { cx: 110, cy: 95, r, class: "mode-ring" }, svg);
  make("path", { d: "M34 95H186M110 19V171", class: "mode-axis" }, svg);
  scan.lobe = make("path", { class: "dial-lobe" }, svg);
  make("circle", { cx: 110, cy: 95, r: 2, class: "mode-ball" }, svg);
  make("path", { d: "M8 172h24m-5-4l5 4l-5 4M8 172v-24m-4 5l4-5l4 5", class: "dial-arrow" }, svg);
  make("text", { x: 38, y: 176, class: "dial-sym" }, svg).textContent = "k";
  make("text", { x: 17, y: 153, class: "dial-sym" }, svg).textContent = "E";
  make("text", { x: 30, y: 88, class: "dial-word", "text-anchor": "end" }, svg).textContent = "back";
  make("text", { x: 188, y: 88, class: "dial-word" }, svg).textContent = "fwd";
}

function drawScan() {
  if (!scan.g) return;
  drawSpectrum();
  const { d, wl, r, g } = scan, p = pointAt(d, wl, r), x = X(wl);
  scan.cursor.setAttribute("d", `M${x} ${g.t}V${g.t + g.h}`);
  scan.dot.setAttribute("cx", x); scan.dot.setAttribute("cy", Y(p.sca));

  const I = pattern(wl, r, p.nk, 1), top = Math.max(...I), n = I.length - 1, pts = [];
  for (let s = 0; s <= 2 * n; s++) {
    const th = Math.PI * s / n, rho = 70 * I[s <= n ? s : 2 * n - s] / top;
    pts.push(`${(110 + rho * Math.cos(th)).toFixed(1)} ${(95 - rho * Math.sin(th)).toFixed(1)}`);
  }
  scan.lobe.setAttribute("d", "M" + pts.join("L") + "Z");

  byId("scan-wl").textContent = `${Math.round(wl)} nm`;
  byId("scan-r").textContent = `${Math.round(r)} nm`;
  byId("scan-q").textContent = p.sca.toFixed(2);
  byId("scan-a1").textContent = p.a1.toFixed(2);
  byId("scan-back").textContent = p.back.toFixed(2);
  let best = "ed";
  for (const li of byId("scan-share").children) {
    const k = li.className.slice(2, 4), share = p[k] / p.sca;
    if (p[k] > p[best]) best = k;
    li.querySelector("em").textContent = share >= .0005 && share < .01 ? `${(100 * share).toFixed(1)}%` : `${Math.round(100 * share)}%`;
    li.querySelector("i").style.transform = `scaleX(${share.toFixed(4)})`;
  }
  const range = byId("scan-range");
  range.value = Math.round(wl);
  range.setAttribute("aria-valuetext", `${Math.round(wl)} nanometres, largest channel ${WORDS[best]}, ${Math.round(100 * p[best] / p.sca)} percent`);
  if (Number.isInteger(r)) byId("scan-open").href = "atlas.html#d=" + encodeURIComponent(JSON.stringify({ p: "Si_Green2008", m: "air", r }));
}

// ---------------------------------------------------------------- Fano line shape
// sigma ∝ (q + eps)^2 / (1 + eps^2), divided by its maximum 1 + q^2 (Fano 1961, eqs. 19 and 21).
export const fano = (q, eps) => (q + eps) ** 2 / (1 + eps * eps) / (1 + q * q);

function drawFano() {
  const svg = byId("fano-plot"), q = +byId("fano-q").value, E = 8, L = 34, R = 508, T = 30, B = 230;
  const x = (e) => L + (e + E) / (2 * E) * (R - L), y = (s) => B - s * (B - T);
  svg.textContent = "";
  for (const s of [0, .5, 1]) {
    make("path", { d: `M${L} ${y(s)}H${R}`, class: "sc-grid" }, svg);
    make("text", { x: L - 8, y: y(s) + 4, class: "sc-num", "text-anchor": "end" }, svg).textContent = s;
  }
  for (const e of [-8, -4, 0, 4, 8]) make("text", { x: x(e), y: B + 40, class: "sc-num", "text-anchor": "middle" }, svg).textContent = String(e).replace("-", "−");
  make("text", { x: (L + R) / 2, y: B + 62, class: "sc-axis", "text-anchor": "middle" }, svg).textContent = "Detuning ε (half-widths)";
  const pts = [];
  for (let i = 0; i <= 640; i++) { const e = -E + 2 * E * i / 640; pts.push(`${x(e).toFixed(1)} ${y(fano(q, e)).toFixed(1)}`); }
  make("path", { d: "M" + pts.join("L"), class: "sc-line c-sca" }, svg);
  const mark = (e, s, text, dy) => {
    make("circle", { cx: x(e), cy: y(s), r: 4.5, class: "sc-dot" }, svg);
    make("text", { x: x(e), y: y(s) + dy, class: "fano-lab", "text-anchor": "middle" }, svg).textContent = text;
  };
  if (q > 0 && 1 / q <= E) mark(1 / q, 1, `peak at 1/q = ${(1 / q).toFixed(2)}`, -13);
  mark(-q, 0, q > 0 ? `dip at −q = −${q.toFixed(1)}` : "dip at 0", 20);
  byId("fano-out").textContent = q.toFixed(1);
}
