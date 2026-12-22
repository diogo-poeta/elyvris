// Atlas explorer (atlas.html): resonance maps from the Elyvris Resonance Atlas, and the exact
// Mie spectrum of any chosen sphere, calculated here with atlas-mie.js.
// Data: atlas-data/<block>.json, written by resonance-atlas/tools/export_explorer.py from the
// stored, hash-checked Atlas (atlas-v1) and its labels (v1.5).
//
// Features: map zoom (drag a box), wavelength or photon-energy axis, curve choice, log scale,
// a second sphere B to compare, CSV of the spectrum, PNG of each figure (with title and legend),
// and a validation table: published reference spheres recalculated live (atlas-validation.js).
// Effects: plots sweep in from left to right after a big change (a thin line of light), linked
// cursors on the plots, optional interface sounds (atlas-fx.js). No effect changes a value.

import { sphere } from "./atlas-mie.js";
import { sfx, decode, soundOn, setSound, reducedMotion } from "./atlas-fx.js";
import { runCases, runTier2, significantDigits } from "./atlas-validation.js";
import { render as renderSphere, wavelengthColour } from "./atlas-sphere.js";
import { drawModes } from "./atlas-guide.js?v=2";

const HC = 1239.841984;   // h c in eV nm: photon energy E (eV) = HC / wavelength (nm)
const DATASET_NAMES = {
  JohnsonChristy1972: "Johnson & Christy 1972", McPeak2015: "McPeak 2015", Rakic1995: "Rakić 1995",
  Green2008: "Green 2008", AspnesStudna1983: "Aspnes & Studna 1983", Jolivet2023: "Jolivet 2023",
};
const MEDIUM_NAMES = { air: "air", water: "water", silica: "silica glass" };
// Multipole channels: ED a1, MD b1, EQ a2, MQ b2, EO a3, MO b3, all orders n >= 4 together.
const PAL = ["#4aa3ff", "#ff8a3d", "#3ee07f", "#ffd447", "#ff6fd8", "#b18cff", "#9aa7ad"];
// Plot colours. Data (keep: they carry meaning and appear in the legends and captions):
// cyan, amber, red, white, grey, medium. Chrome (the shared Elyvris theme, theme.css):
// text, dim, frame, grid, bg, cursor, select, beam, title.
const C = {
  cyan: "#38f2ff", red: "#ff3d57", amber: "#ffb547", white: "#f2fffd", grey: "#8d9aa0", medium: "#c29a97",
  text: "#ECE7DC", dim: "#B4B8BF", title: "#ECE7DC", frame: "rgba(236,231,220,.16)", grid: "rgba(236,231,220,.055)",
  bg: "#11161D", cursor: "rgba(236,231,220,.6)", select: "#A38CD9", beam: "#EFB653",
};
const MONO = 'ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, "Liberation Mono", monospace';
const FONT = `12px ${MONO}`;
const TOTALS = [
  { key: "Q_sca", name: "Q_sca · total scattering", colour: C.white, width: 2.4, dash: [], swatch: "", on: true },
  { key: "Q_ext", name: "Q_ext · extinction", colour: "#7fd8cc", width: 1.6, dash: [6, 4], swatch: "dashed", on: false },
  { key: "Q_abs", name: "Q_abs · absorption", colour: "#c9c9c9", width: 1.6, dash: [2, 3], swatch: "dotted", on: false },
  { key: "Q_back", name: "Q_back · back-scattering", colour: "#8f9bff", width: 1.6, dash: [8, 3, 2, 3], swatch: "dashdot", on: false },
];
// Short names of the seven channels, in the order of the Atlas's "channels" field.
const CH_SHORT = ["ED", "MD", "EQ", "MQ", "EO", "MO", "n≥4"];
const CH_CSV = ["ED", "MD", "EQ", "MQ", "EO", "MO", "n4plus"];
const chName = (c) => c.replace("order n >= 4", "all orders n ≥ 4");

const $ = (id) => document.getElementById(id);
const state = {
  index: null, A: null, B: null, specA: null, specB: null, radius: 100, unit: "nm", log: false,
  chart: "spec", tags: false, view: null, drag: null, cache: new Map(), curves: [], mapGeom: null, specGeom: null,
  reveal: 1,      // 0..1: how much of each plot is drawn (the left-to-right sweep)
  hover: null,    // shared cursor: { wl, r, src: "map" | "spec" }
};

// ---------------------------------------------------------------- data

function particleName(id) {
  const [mat, ds] = id.split("_");
  return `${mat} (${DATASET_NAMES[ds] || ds})`;
}

function setStatus(text, isError = false) {
  $("status").textContent = text;
  $("status-line").classList.toggle("error", isError);
  if (isError) sfx.error();
}

async function loadJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
}

async function loadBlock(name) {
  if (!state.cache.has(name)) {
    const d = await loadJSON(`atlas-data/${name}.json`);
    const W = d.wavelength_nm.count, R = d.map_rle.length;
    d.wl = Array.from({ length: W }, (_, i) => d.wavelength_nm.start + i * d.wavelength_nm.step);
    // Run-length map -> one image pixel per grid point (radius increasing upward).
    const rgb = PAL.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
    const img = new ImageData(W, R);
    d.grid = d.map_rle.map((row, i) => {
      const out = new Uint8Array(W);
      let j = 0;
      for (let k = 0; k < row.length; k += 2) out.fill(row[k], j, (j += row[k + 1]));
      const y = R - 1 - i;
      for (let x = 0; x < W; x++) {
        const p = 4 * (y * W + x), c = rgb[out[x]];
        img.data[p] = c[0]; img.data[p + 1] = c[1]; img.data[p + 2] = c[2]; img.data[p + 3] = 255;
      }
      return out;
    });
    d.image = document.createElement("canvas");
    d.image.width = W; d.image.height = R;
    d.image.getContext("2d").putImageData(img, 0, 0);
    state.cache.set(name, d);
  }
  return state.cache.get(name);
}

function computeSpectrum(d, r) {
  const s = { Q_ext: [], Q_sca: [], Q_abs: [], Q_back: [], ch: PAL.map(() => []) };
  d.wl.forEach((wl, i) => {
    const q = sphere(wl, r, [d.n[i], d.k[i]], d.n_medium[i]);
    s.Q_ext.push(q.Q_ext); s.Q_sca.push(q.Q_sca); s.Q_abs.push(q.Q_abs); s.Q_back.push(q.Q_back);
    const A = q.Q_sca_a, B = q.Q_sca_b, sum = (v) => v.reduce((x, y) => x + y, 0);
    [A[0], B[0], A[1] || 0, B[1] || 0, A[2] || 0, B[2] || 0, sum(A.slice(3)) + sum(B.slice(3))]
      .forEach((v, c) => s.ch[c].push(v));
  });
  return s;
}

const curveValue = (s, key, i) => (key.startsWith("ch") ? s.ch[+key.slice(2)][i] : s[key][i]);

// Multipole tag -> words. ED/MD dipole, EQ/MQ quadrupole, EO/MO octupole; E4, M5 ... = order n.
const POLE = { D: "dipole", Q: "quadrupole", O: "octupole" };
const CHANNELS = CH_SHORT.map((tag, i) => i === 6 ? "Orders ≥ 4" : multipoleWords(tag));
function multipoleWords(tag) {
  const kind = tag[0] === "E" ? "electric" : "magnetic";
  return POLE[tag[1]] ? `${kind} ${POLE[tag[1]]}` : `${kind}, order ${tag.slice(1)}`;
}

function labelsAtRadius(d, r) {
  const out = [];
  for (const m of d.resonance) if (m[1] === r) out.push({ wl: m[0], kind: "res", tag: m[2], text: `${m[2]} · ${multipoleWords(m[2])} · ${d.label_names[m[3]]}` });
  for (const m of d.not_plasmon) if (m[1] === r) out.push({ wl: m[0], kind: "np", tag: m[2], text: `${m[2]} · ${multipoleWords(m[2])} · ${d.label_names[m[3]]}` });
  for (const m of d.anapole) if (m[1] === r) out.push({ wl: m[0], kind: "ana", tag: "A", text: "electric anapole (B1)" });
  for (const m of d.kerker) if (m[1] === r) out.push({ wl: m[0], kind: "ker", tag: "K", text: "first Kerker point (B4)" });
  return out.sort((a, b) => a.wl - b.wl);
}

// ---------------------------------------------------------------- units and view

const toAxis = (wl) => (state.unit === "nm" ? wl : HC / wl);
const fromAxis = (u) => (state.unit === "nm" ? u : HC / u);
const axisLabel = () => (state.unit === "nm" ? "Vacuum wavelength (nm)" : "Photon energy (eV)");
function fmtX(wl) {
  return state.unit === "nm" ? `${Number.isInteger(wl) ? wl : wl.toFixed(2)} nm` : `${(HC / wl).toFixed(3)} eV`;
}

function viewRange() {
  const d = state.A, wl = d.wl;
  const full = { w0: wl[0], w1: wl[wl.length - 1], r0: d.radius_nm.start, r1: d.radius_nm.stop };
  if (!state.view) return full;
  return {
    w0: Math.max(full.w0, state.view.w0), w1: Math.min(full.w1, state.view.w1),
    r0: Math.max(full.r0, state.view.r0), r1: Math.min(full.r1, state.view.r1),
  };
}

// ---------------------------------------------------------------- canvas helpers

// CSS sizes the plot independently of its backing canvases.
function setupCanvas(canvas, overlay = null) {
  const { clientWidth: w, clientHeight: h } = canvas.parentElement;
  const dpr = window.devicePixelRatio || 1;
  for (const c of overlay ? [canvas, overlay] : [canvas]) {
    if (c.width !== Math.round(w * dpr)) c.width = Math.round(w * dpr);
    if (c.height !== Math.round(h * dpr)) c.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, w, h);
  return { ctx, w, h };
}

// A clean transparent overlay (cursor lines, zoom box) on top of a plot.
function overlayContext(ov) {
  const dpr = window.devicePixelRatio || 1;
  const ctx = ov.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ov.width, ov.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

// The sweep: while state.reveal < 1 only the left part of a plot is drawn, with a thin amber edge.
function clipData(ctx, box) {
  ctx.beginPath(); ctx.rect(box.l, box.t, box.w * state.reveal, box.h); ctx.clip();
}
function drawScanEdge(ctx, box) {
  if (state.reveal >= 1) return;
  const x = box.l + box.w * state.reveal;
  const grad = ctx.createLinearGradient(x - 40, 0, x, 0);
  grad.addColorStop(0, "rgba(239,182,83,0)"); grad.addColorStop(1, "rgba(239,182,83,.12)");
  ctx.fillStyle = grad; ctx.fillRect(x - 40, box.t, 40, box.h);
  ctx.strokeStyle = C.beam; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(x, box.t); ctx.lineTo(x, box.t + box.h); ctx.stroke();
}

// Sweep the active plot in from left to right (after a new material, axis or zoom).
function sweepIn(sound = true) {
  cancelAnimationFrame(state.sweepRaf || 0);
  if (reducedMotion()) { state.reveal = 1; drawPlots(); return; }
  if (sound) sfx.sweep();
  const start = performance.now(), ms = 650;
  const step = (now) => {
    const p = Math.min(1, (now - start) / ms);
    state.reveal = 1 - (1 - p) ** 3;   // ease-out
    drawPlots();
    if (p < 1) state.sweepRaf = requestAnimationFrame(step);
  };
  state.reveal = 0;
  state.sweepRaf = requestAnimationFrame(step);
}

function niceTicks(lo, hi, target) {
  const raw = (hi - lo) / Math.max(1, target), p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((f) => f * p).find((s) => s >= raw);
  const ticks = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9 * step; v += step) ticks.push(+v.toPrecision(12));
  return ticks;
}

function logTicks(lo, hi) {
  const out = [];
  for (let e = Math.ceil(Math.log10(lo) - 1e-9); e <= Math.floor(Math.log10(hi) + 1e-9); e++) out.push(10 ** e);
  return out;
}

const fmtTick = (v) => (Math.abs(v) >= 1e4 || (v !== 0 && Math.abs(v) < 1e-2) ? v.toExponential(0) : String(+v.toPrecision(6)));

// Grid under the data, frame and labels over it.
function drawGrid(ctx, box, xs, ys) {
  ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.setLineDash([]);
  for (const x of xs) { ctx.beginPath(); ctx.moveTo(Math.round(x) + .5, box.t); ctx.lineTo(Math.round(x) + .5, box.t + box.h); ctx.stroke(); }
  for (const y of ys) { ctx.beginPath(); ctx.moveTo(box.l, Math.round(y) + .5); ctx.lineTo(box.l + box.w, Math.round(y) + .5); ctx.stroke(); }
}

function drawFrame(ctx, box, xt, yt, xLabel, yLabel) {
  ctx.setLineDash([]);
  ctx.strokeStyle = C.frame; ctx.lineWidth = 1;
  ctx.strokeRect(box.l + .5, box.t + .5, box.w, box.h);
  ctx.fillStyle = C.dim; ctx.font = FONT;
  ctx.textAlign = "center"; ctx.textBaseline = "top";
  for (const [x, v] of xt) { ctx.beginPath(); ctx.moveTo(x, box.t + box.h); ctx.lineTo(x, box.t + box.h + 5); ctx.stroke(); ctx.fillText(fmtTick(v), x, box.t + box.h + 8); }
  ctx.fillStyle = C.text; ctx.fillText(xLabel, box.l + box.w / 2, box.t + box.h + 26);
  ctx.fillStyle = C.dim; ctx.textAlign = "right"; ctx.textBaseline = "middle";
  for (const [y, v] of yt) { ctx.beginPath(); ctx.moveTo(box.l - 5, y); ctx.lineTo(box.l, y); ctx.stroke(); ctx.fillText(fmtTick(v), box.l - 8, y); }
  ctx.save(); ctx.translate(14, box.t + box.h / 2); ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(yLabel, 0, 0); ctx.restore();
}

// ---------------------------------------------------------------- resonance map

function mapGeometry(w, h) {
  const box = { l: 64, t: 12, w: w - 64 - 16, h: h - 12 - 52 };
  const v = viewRange();
  const xr = [Math.min(toAxis(v.w0), toAxis(v.w1)), Math.max(toAxis(v.w0), toAxis(v.w1))];
  const X = (wl) => box.l + ((toAxis(wl) - xr[0]) / (xr[1] - xr[0])) * box.w;
  const Y = (r) => box.t + box.h - ((r - v.r0) / (v.r1 - v.r0)) * box.h;
  const inv = (px, py) => ({
    wl: fromAxis(xr[0] + ((px - box.l) / box.w) * (xr[1] - xr[0])),
    r: v.r0 + ((box.t + box.h - py) / box.h) * (v.r1 - v.r0),
  });
  return { box, v, xr, X, Y, inv };
}

function drawMap() {
  const d = state.A; if (!d) return;
  const { ctx, w, h } = setupCanvas($("map"), $("map-ov"));
  const g = mapGeometry(w, h), { box, v, X, Y } = g;
  state.mapGeom = g;
  const W = d.wl.length, R = d.grid.length, wl0 = d.wl[0], rs = d.radius_nm.start;

  ctx.save();
  clipData(ctx, box);
  // Colour image: one cell per grid point (1 nm x 1 nm). On the wavelength axis it is one stretched
  // image; on the energy axis (not linear in wavelength) it is drawn column by column.
  ctx.imageSmoothingEnabled = false;
  const iMin = Math.max(0, Math.floor(v.r0 - rs - 0.5)), iMax = Math.min(R - 1, Math.ceil(v.r1 - rs + 0.5));
  const sy = R - 1 - iMax, sh = iMax - iMin + 1;
  const yTop = Y(rs + iMax + 0.5), yBot = Y(rs + iMin - 0.5);
  const jMin = Math.max(0, Math.floor(v.w0 - wl0 - 0.5)), jMax = Math.min(W - 1, Math.ceil(v.w1 - wl0 + 0.5));
  if (state.unit === "nm") {
    const xa = X(d.wl[jMin] - 0.5), xb = X(d.wl[jMax] + 0.5);
    ctx.drawImage(d.image, jMin, sy, jMax - jMin + 1, sh, xa, yTop, xb - xa, yBot - yTop);
  } else {
    for (let j = jMin; j <= jMax; j++) {
      const xa = X(d.wl[j] - 0.5), xb = X(d.wl[j] + 0.5);
      ctx.drawImage(d.image, j, sy, 1, sh, Math.min(xa, xb), yTop, Math.abs(xb - xa) + 0.6, yBot - yTop);
    }
  }
  // Dim the colours a little so the marks on top stay readable.
  ctx.fillStyle = "rgba(17,22,29,.16)"; ctx.fillRect(box.l, box.t, box.w, box.h);

  const xt = niceTicks(g.xr[0], g.xr[1], Math.max(3, Math.floor(box.w / 95)));
  const yt = niceTicks(v.r0, v.r1, Math.max(3, Math.floor(box.h / 60)));
  const xPix = (u) => box.l + ((u - g.xr[0]) / (g.xr[1] - g.xr[0])) * box.w;
  drawGrid(ctx, box, xt.map(xPix), yt.map(Y));

  const inView = (m) => m[0] >= v.w0 - 1 && m[0] <= v.w1 + 1 && m[1] >= v.r0 - 1 && m[1] <= v.r1 + 1;
  const big = state.view ? 1.6 : 1;   // larger marks when zoomed in
  if ($("show-res").checked) {
    ctx.fillStyle = "rgba(242,255,253,.85)";
    for (const m of d.resonance) if (inView(m)) { ctx.beginPath(); ctx.arc(X(m[0]), Y(m[1]), 1.3 * big, 0, 2 * Math.PI); ctx.fill(); }
  }
  if ($("show-np").checked) {
    ctx.strokeStyle = C.grey; ctx.lineWidth = 1;
    for (const m of d.not_plasmon) if (inView(m)) {
      const x = X(m[0]), y = Y(m[1]), s = 2 * big;
      ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s); ctx.moveTo(x - s, y + s); ctx.lineTo(x + s, y - s); ctx.stroke();
    }
  }
  if ($("show-ana").checked) {
    ctx.strokeStyle = C.cyan; ctx.lineWidth = 1.3;
    for (const m of d.anapole) if (inView(m)) { ctx.beginPath(); ctx.arc(X(m[0]), Y(m[1]), 2.2 * big, 0, 2 * Math.PI); ctx.stroke(); }
  }
  if ($("show-ker").checked) {
    ctx.fillStyle = C.amber;
    for (const m of d.kerker) if (inView(m)) {
      const x = X(m[0]), y = Y(m[1]), s = 2.3 * big;
      ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s, y); ctx.fill();
    }
  }
  // Chosen radius: red dashed line with a dark halo.
  const ys = Y(state.radius);
  ctx.strokeStyle = "rgba(0,0,0,.75)"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(box.l, ys); ctx.lineTo(box.l + box.w, ys); ctx.stroke();
  ctx.strokeStyle = C.red; ctx.lineWidth = 2.2; ctx.setLineDash([9, 5]);
  ctx.beginPath(); ctx.moveTo(box.l, ys); ctx.lineTo(box.l + box.w, ys); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  drawScanEdge(ctx, box);
  drawFrame(ctx, box, xt.map((u) => [xPix(u), u]), yt.map((r) => [Y(r), r]), axisLabel(), "Sphere radius (nm)");
  drawMapOverlay();
}

// Map overlay: the zoom box while dragging, otherwise the cursor (a crosshair when pointing at the
// map, a wavelength line when pointing at the spectrum).
function drawMapOverlay() {
  const g = state.mapGeom; if (!g) return;
  const ctx = overlayContext($("map-ov")), { box } = g;
  if (state.drag && state.drag.zoom) {
    const { x0, y0, x1, y1 } = state.drag;
    const x = Math.min(x0, x1), y = Math.min(y0, y1), w = Math.abs(x1 - x0), h = Math.abs(y1 - y0);
    ctx.fillStyle = "rgba(163,140,217,.14)"; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = C.select; ctx.lineWidth = 1; ctx.setLineDash([4, 3]); ctx.strokeRect(x + .5, y + .5, w, h); ctx.setLineDash([]);
    return;
  }
  const hv = state.hover; if (!hv) return;
  const x = g.X(hv.wl);
  if (x < box.l || x > box.l + box.w) return;
  ctx.save(); ctx.beginPath(); ctx.rect(box.l, box.t, box.w, box.h); ctx.clip();
  ctx.strokeStyle = C.cursor; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(Math.round(x) + .5, box.t); ctx.lineTo(Math.round(x) + .5, box.t + box.h); ctx.stroke();
  if (hv.src === "map") {
    const y = g.Y(hv.r);
    ctx.beginPath(); ctx.moveTo(box.l, Math.round(y) + .5); ctx.lineTo(box.l + box.w, Math.round(y) + .5); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = C.text; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, 6, 0, 2 * Math.PI); ctx.stroke();
    tagBox(ctx, `${fmtX(hv.wl)} · r ${Math.round(hv.r)} nm`, x, y, box);
  }
  ctx.restore();
}

// A label in a dark box next to a cursor point, kept inside the plot.
function tagBox(ctx, text, x, y, box) {
  ctx.font = `11.5px ${MONO}`;
  const w = ctx.measureText(text).width + 16, h = 22;
  let bx = x + 12, by = y - h - 10;
  if (bx + w > box.l + box.w) bx = x - 12 - w;
  if (by < box.t) by = y + 10;
  ctx.fillStyle = "rgba(23,29,38,.94)"; ctx.strokeStyle = C.frame; ctx.lineWidth = 1;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(bx + .5, by + .5, w - 1, h - 1, 6); else ctx.rect(bx + .5, by + .5, w - 1, h - 1);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = C.text; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillText(text, bx + 8, by + h / 2 + 1);
}

function canvasPoint(canvas, ev) {
  const rect = canvas.getBoundingClientRect();
  return { px: ev.clientX - rect.left, py: ev.clientY - rect.top };
}

function insideBox(box, px, py) {
  return px >= box.l && px <= box.l + box.w && py >= box.t && py <= box.t + box.h;
}

function mapReadout(px, py) {
  const g = state.mapGeom, d = state.A;
  if (!g || !d || !insideBox(g.box, px, py)) return;
  const p = g.inv(px, py);
  const j = Math.min(d.wl.length - 1, Math.max(0, Math.round(p.wl - d.wl[0])));
  const r = Math.round(p.r), i = r - d.radius_nm.start;
  if (i < 0 || i >= d.grid.length) return;
  $("map-readout").textContent = `${fmtX(d.wl[j])} · r ${r} nm · ${CHANNELS[d.grid[i][j]]} · n ${d.n[j].toFixed(3)} + ${d.k[j].toFixed(3)}i`;
}

function onMapDown(ev) {
  const g = state.mapGeom; if (!g) return;
  const { px, py } = canvasPoint($("map"), ev);
  if (!insideBox(g.box, px, py) || (ev.pointerType === "mouse" && ev.button !== 0)) return;
  state.drag = { x0: px, y0: py, x1: px, y1: py, zoom: ev.pointerType !== "touch" };
  $("map").setPointerCapture(ev.pointerId);
}

function onMapMove(ev) {
  const g = state.mapGeom; if (!g) return;
  const { px, py } = canvasPoint($("map"), ev);
  mapReadout(px, py);
  if (state.drag && state.drag.zoom) {
    const b = g.box;
    state.drag.x1 = Math.min(b.l + b.w, Math.max(b.l, px));
    state.drag.y1 = Math.min(b.t + b.h, Math.max(b.t, py));
  }
  const p = insideBox(g.box, px, py) ? g.inv(px, py) : null;
  state.hover = p ? { wl: Math.round(p.wl), r: p.r, src: "map" } : null;   // wavelength on the 1 nm grid
  if (!p) mapHint();
  drawMapOverlay();
}

function mapHint() {
  $("map-readout").textContent = `Colour shows the strongest multipole. The dashed line marks ${state.radius} nm.`;
}

function onLeave() {
  if (state.drag) return;
  state.hover = null;
  if (state.chart === "map") { drawMapOverlay(); mapHint(); }
  if (state.chart === "spec" && state.specA) { drawSpecOverlay(); specReadout(); sphereArt(); }
}

function onMapUp() {
  const dr = state.drag; if (!dr) return;
  state.drag = null;
  const g = state.mapGeom;
  if (dr.zoom && Math.abs(dr.x1 - dr.x0) > 8 && Math.abs(dr.y1 - dr.y0) > 8) {
    const a = g.inv(dr.x0, dr.y0), b = g.inv(dr.x1, dr.y1);
    let w0 = Math.min(a.wl, b.wl), w1 = Math.max(a.wl, b.wl), r0 = Math.min(a.r, b.r), r1 = Math.max(a.r, b.r);
    if (w1 - w0 < 6) { const c = (w0 + w1) / 2; w0 = c - 3; w1 = c + 3; }
    if (r1 - r0 < 6) { const c = (r0 + r1) / 2; r0 = c - 3; r1 = c + 3; }
    state.view = { w0, w1, r0, r1 };
    $("zoom-reset").disabled = false;
    redrawAll(true, false);   // sweep, but no sound: the map stays silent
  } else {
    // Remember the radius before a click, so that a double-click (reset zoom) can put it back.
    const now = performance.now();
    if (!state.lastClick || now - state.lastClick.t > 500) state.lastClick = { t: now, prev: state.radius };
    else state.lastClick.t = now;
    const p = g.inv(dr.x0, dr.y0);
    setRadius(Math.round(p.r));
  }
}

function resetZoom() {
  if (!state.view) return;
  state.view = null;
  $("zoom-reset").disabled = true;
  redrawAll(true, false);
}

function onMapDoubleClick() {
  const lc = state.lastClick;
  const restored = lc && performance.now() - lc.t < 600;
  if (restored) { state.radius = lc.prev; $("radius").value = lc.prev; $("radius-num").value = lc.prev; }
  state.lastClick = null;
  if (state.view) resetZoom(); else redrawAll();
  if (restored) writeLink();   // the first click wrote its radius into the link: put the restored one back
}

// ---------------------------------------------------------------- optical constants panel

function drawNK() {
  const d = state.A; if (!d) return;
  const { ctx, w, h } = setupCanvas($("nk"));
  const box = { l: 46, t: 10, w: w - 46 - 12, h: h - 10 - 44 };
  const v = viewRange();
  const xr = [Math.min(toAxis(v.w0), toAxis(v.w1)), Math.max(toAxis(v.w0), toAxis(v.w1))];
  const X = (wl) => box.l + ((toAxis(wl) - xr[0]) / (xr[1] - xr[0])) * box.w;
  const sets = [{ d: state.A, main: true }];
  if (state.B) sets.push({ d: state.B, main: false });
  let yMax = 0;
  for (const { d: s } of sets) s.wl.forEach((wl, i) => { if (wl >= v.w0 && wl <= v.w1) yMax = Math.max(yMax, s.n[i], s.k[i], s.n_medium[i]); });
  yMax = yMax * 1.1 || 1;
  const Y = (q) => box.t + box.h - (q / yMax) * box.h;
  const xt = niceTicks(xr[0], xr[1], Math.max(3, Math.floor(box.w / 80)));
  const yt = niceTicks(0, yMax, 4);
  const xPix = (u) => box.l + ((u - xr[0]) / (xr[1] - xr[0])) * box.w;
  drawGrid(ctx, box, xt.map(xPix), yt.map(Y));
  ctx.save(); clipData(ctx, box);
  const line = (s, arr, colour, width, dash) => {
    ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.beginPath();
    let first = true;
    s.wl.forEach((wl, i) => { if (wl < v.w0 - 1 || wl > v.w1 + 1) return; const x = X(wl), y = Y(arr[i]); if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y); });
    ctx.stroke(); ctx.setLineDash([]);
  };
  for (const { d: s, main } of sets) {
    line(s, s.n_medium, main ? C.medium : "rgba(255,61,87,.6)", 1.2, [2, 3]);
    line(s, s.n, main ? C.cyan : C.red, main ? 2 : 1.4, []);
    line(s, s.k, main ? C.amber : C.red, main ? 2 : 1.4, main ? [] : [5, 3]);
  }
  ctx.restore();
  drawScanEdge(ctx, box);
  drawFrame(ctx, box, xt.map((u) => [xPix(u), u]), yt.map((q) => [Y(q), q]), axisLabel(), "n, k");
}

function nkLegend() {
  const ml = $("nk-legend");
  ml.textContent = "";
  const tag = state.B ? " (A)" : "";
  const items = [[`— n particle${tag}`, "k-n"], [`— k particle${tag}`, "k-k"], [`··· n medium${tag}`, "k-m"]];
  if (state.B) items.push(["red: sphere B (solid n, dashed k, dotted n medium)", "k-b"]);
  for (const [t, c] of items) { const s = document.createElement("span"); s.className = c; s.textContent = t; ml.append(s); }
}

// ---------------------------------------------------------------- spectrum

function specGeometry(w, h) {
  const top = state.tags ? 46 : 14;
  const box = { l: 64, t: top, w: w - 64 - 16, h: h - top - 48 };
  const v = viewRange();
  const xr = [Math.min(toAxis(v.w0), toAxis(v.w1)), Math.max(toAxis(v.w0), toAxis(v.w1))];
  const X = (wl) => box.l + ((toAxis(wl) - xr[0]) / (xr[1] - xr[0])) * box.w;
  return { box, v, xr, X };
}

function visibleCurves() { return state.curves.filter((c) => c.on); }

function drawSpectrum() {
  const d = state.A, s = state.specA; if (!d || !s) return;
  const { ctx, w, h } = setupCanvas($("spectrum"), $("spec-ov"));
  const g = specGeometry(w, h), { box, v, X } = g;
  const curves = visibleCurves();
  const series = curves.map((c) => ({ c, d, s }));
  const bSeries = [];
  if (state.B && state.specB) {
    bSeries.push({ c: { key: "Q_sca", colour: C.red, width: 2, dash: [] }, d: state.B, s: state.specB });
    bSeries.push({ c: { key: "Q_ext", colour: C.red, width: 1.3, dash: [6, 4] }, d: state.B, s: state.specB });
  }
  let yMax = 0;
  for (const { c, d: dd, s: ss } of [...series, ...bSeries]) {
    dd.wl.forEach((wl, i) => { if (wl >= v.w0 && wl <= v.w1) yMax = Math.max(yMax, curveValue(ss, c.key, i)); });
  }
  yMax = (yMax || 1) * (state.log ? 2 : 1.08);
  const yLo = yMax * 1e-4;
  const Y = state.log
    ? (q) => box.t + box.h - ((Math.log10(Math.max(q, yLo)) - Math.log10(yLo)) / (Math.log10(yMax) - Math.log10(yLo))) * box.h
    : (q) => box.t + box.h - (q / yMax) * box.h;
  const xt = niceTicks(g.xr[0], g.xr[1], Math.max(3, Math.floor(box.w / 95)));
  const yt = state.log ? logTicks(yLo, yMax) : niceTicks(0, yMax, Math.max(3, Math.floor(box.h / 55)));
  const xPix = (u) => box.l + ((u - g.xr[0]) / (g.xr[1] - g.xr[0])) * box.w;
  drawGrid(ctx, box, xt.map(xPix), yt.map(Y));

  // Label lines at this radius (sphere A).
  const labels = state.tags ? labelsAtRadius(d, state.radius).filter((L) => L.wl >= v.w0 && L.wl <= v.w1) : [];
  const kindColour = { res: "rgba(242,255,253,.28)", np: "rgba(141,154,160,.45)", ana: "rgba(56,242,255,.7)", ker: "rgba(255,181,71,.7)" };
  ctx.save(); clipData(ctx, box);
  for (const L of labels) {
    const x = X(L.wl);
    ctx.strokeStyle = kindColour[L.kind]; ctx.lineWidth = 1; ctx.setLineDash(L.kind === "ker" ? [3, 3] : []);
    ctx.beginPath(); ctx.moveTo(x, box.t); ctx.lineTo(x, box.t + box.h); ctx.stroke();
  }
  ctx.setLineDash([]);
  // Curves: channels first, totals on top, B last.
  const order = [...series.filter((x) => x.c.key.startsWith("ch")), ...series.filter((x) => !x.c.key.startsWith("ch")), ...bSeries];
  for (const { c, d: dd, s: ss } of order) {
    ctx.strokeStyle = c.colour; ctx.lineWidth = c.width; ctx.setLineDash(c.dash);
    ctx.beginPath();
    let first = true;
    dd.wl.forEach((wl, i) => {
      if (wl < v.w0 - 1 || wl > v.w1 + 1) return;
      const x = X(wl), y = Y(curveValue(ss, c.key, i));
      if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
    });
    ctx.stroke(); ctx.setLineDash([]);
  }
  if (curves.some(c => c.key === "Q_sca")) {
    const x = X(d.wl[state.peak]), y = Y(s.Q_sca[state.peak]);
    ctx.fillStyle = C.beam; ctx.lineWidth = 2; ctx.strokeStyle = C.bg;
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  drawScanEdge(ctx, box);
  // Tags above the plot, in up to three rows; a tag with no free place is left out (the list has them all).
  ctx.font = `11px ${MONO}`; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
  const tagColour = { res: C.white, np: C.grey, ana: C.cyan, ker: C.amber };
  const rowEnd = [-1e9, -1e9, -1e9];
  const edge = box.l + box.w * state.reveal;
  for (const { L, x } of labels.map((L) => ({ L, x: X(L.wl) })).sort((a, b) => a.x - b.x)) {
    if (x > edge) continue;
    const half = ctx.measureText(L.tag).width / 2;
    const row = rowEnd.findIndex((end) => x - half > end + 3);
    if (row < 0) continue;
    rowEnd[row] = x + half;
    ctx.fillStyle = tagColour[L.kind];
    ctx.fillText(L.tag, x, box.t - 4 - row * 12);
  }
  drawFrame(ctx, box, xt.map((u) => [xPix(u), u]), yt.map((q) => [Y(q), q]), axisLabel(), state.log ? "Efficiency Q (log)" : "Efficiency Q");
  state.specGeom = { ...g, Y, series: [...series, ...bSeries] };
  drawSpecOverlay();
}

// Spectrum overlay: a wavelength cursor with a marker on every curve shown (from either plot).
function drawSpecOverlay() {
  const g = state.specGeom; if (!g) return;
  const ctx = overlayContext($("spec-ov")), { box } = g, hv = state.hover;
  if (!hv) return;
  const x = g.X(hv.wl);
  if (x < box.l || x > box.l + box.w) return;
  ctx.strokeStyle = C.cursor; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(Math.round(x) + .5, box.t); ctx.lineTo(Math.round(x) + .5, box.t + box.h); ctx.stroke();
  ctx.setLineDash([]);
  for (const { c, d, s } of g.series) {
    const i = Math.round(hv.wl - d.wl[0]);
    if (i < 0 || i >= d.wl.length) continue;
    const y = g.Y(curveValue(s, c.key, i));
    ctx.fillStyle = C.bg; ctx.strokeStyle = c.colour; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 3.6, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
  }
  tagBox(ctx, fmtX(hv.wl), x, box.t + 26, box);
}

function fillLabelList(labels) {
  const ul = $("spec-labels"); ul.textContent = "";
  const count = `${labels.length} feature${labels.length === 1 ? "" : "s"}`;
  $("labels-tag").textContent = count;
  decode($("st-labels"), count);
  if (!labels.length) { const li = document.createElement("li"); li.className = "none"; li.textContent = "None found by the label rules at this radius."; ul.append(li); return; }
  for (const L of labels) {
    const li = document.createElement("li"); li.className = `k-${L.kind}`;
    const a = document.createElement("span"); a.className = "wl"; a.textContent = fmtX(L.wl);
    const b = document.createElement("span"); b.textContent = L.text;
    li.append(a, b); ul.append(li);
  }
}

function onSpecMove(ev) {
  const g = state.specGeom; if (!g || !state.specA) return;
  const { px, py } = canvasPoint($("spectrum"), ev);
  if (!insideBox(g.box, px, py)) { if (state.hover) onLeave(); return; }
  const wl = fromAxis(g.xr[0] + ((px - g.box.l) / g.box.w) * (g.xr[1] - g.xr[0]));
  state.hover = { wl: Math.round(wl), src: "spec" };
  drawSpecOverlay();
  sphereArt();
  specReadout(wl);
}

function lineSwatch(c) {
  const sw = document.createElement("span");
  sw.className = `line-swatch ${c.swatch}`.trim();
  sw.style.borderColor = c.colour; sw.style.color = c.colour;
  return sw;
}

// Keep the legend in place as the pointer moves. Reserve space for its values.
function spectrumLegend() {
  const row = $("spec-readout");
  row.replaceChildren();
  const curves = visibleCurves();
  if (state.B) for (const c of TOTALS.slice(0, 2)) {
    curves.push({ ...c, short: c.key, colour: C.red, comparison: true });
  }
  for (const c of curves) {
    const item = document.createElement("span"), value = document.createElement("b");
    const name = curves.length > 4 ? c.short : c.label || c.name.split(" · ")[1];
    item.append(lineSwatch(c), (c.comparison ? "B " : "") + name[0].toUpperCase() + name.slice(1), value);
    item.title = c.name;
    row.append(item);
    c.display = value;
  }
  state.legend = curves;
  specReadout();
}

function specReadout(wl) {
  for (const c of state.legend) {
    const d = c.comparison ? state.B : state.A, s = c.comparison ? state.specB : state.specA;
    const i = Math.round(wl - d.wl[0]);
    c.display.textContent = i >= 0 && i < d.wl.length ? curveValue(s, c.key, i).toFixed(3) : "";
  }
}

// ---------------------------------------------------------------- readout, legends, captions

function updateStats() {
  const d = state.A, s = state.specA;
  let im = 0;
  s.Q_sca.forEach((q, i) => { if (q > s.Q_sca[im]) im = i; });
  let ic = 0;
  s.ch.forEach((arr, c) => { if (arr[im] > s.ch[ic][im]) ic = c; });
  decode($("st-peak"), fmtX(d.wl[im]));
  decode($("st-q"), s.Q_sca[im].toFixed(2));
  const mode = CHANNELS[ic];
  decode($("st-dom"), mode[0].toUpperCase() + mode.slice(1));
  $("st-dom").title = d.channels[ic];
  decode($("readout-tag"), `${state.radius} nm`);
  $("selected-radius").textContent = `${state.radius} nm`;
  $("particle-summary").textContent = `${d.particle.split("_")[0]} in ${MEDIUM_NAMES[d.medium]}` + (state.B ? " + B" : "");
  state.peak = im;
  sphereArt();
}

// The drawing of the sphere: at the wavelength under the pointer on the spectrum, otherwise at the
// strongest scattering. Colour of the sphere and its pattern: the strongest multipole there.
function sphereArt() {
  const d = state.A, s = state.specA, svg = $("sphere-art");
  if (!d || !s || !svg) return;
  const hv = state.hover && state.hover.src === "spec" ? state.hover.wl : null;
  const i = hv == null ? state.peak : Math.min(d.wl.length - 1, Math.max(0, Math.round(hv - d.wl[0])));
  const key = `${d.block}|${state.radius}|${i}|${state.unit}`;
  if (svg.dataset.key === key) return;
  svg.dataset.key = key;
  let ic = 0;
  s.ch.forEach((arr, c) => { if (arr[i] > s.ch[ic][i]) ic = c; });
  const top = Math.max(...s.Q_sca) || 1;
  renderSphere(svg, { wl: d.wl[i], r: state.radius, nk: [d.n[i], d.k[i]], nMed: d.n_medium[i], colour: PAL[ic], strength: s.Q_sca[i] / top, still: reducedMotion() });
  const band = wavelengthColour(d.wl[i]).band;
  $("sphere-cap").textContent = `${hv == null ? "Strongest scattering" : "Under the pointer"} at ${fmtX(d.wl[i])} (${band}), ${CHANNELS[ic]} strongest, ` +
    `Q_sca ${s.Q_sca[i].toFixed(2)}. The sphere and wavelength are to scale. The lobe shows scattered intensity in the plane of E and k.`;
}

function buildLegends() {
  const d = state.A;
  const ml = $("map-legend"); ml.textContent = "";
  $("map-key").replaceChildren();
  d.channels.forEach((c, k) => {
    const li = document.createElement("li"), sw = document.createElement("span");
    sw.className = "swatch"; sw.style.background = PAL[k]; sw.style.color = PAL[k];
    li.append(sw, CH_SHORT[k]); li.title = CHANNELS[k]; ml.append(li);
    const key = document.createElement("li");
    key.append(sw.cloneNode(), k === 6 ? CHANNELS[k] : `${chName(c)} · ${CHANNELS[k]}`); $("map-key").append(key);
  });
  if (!state.curves.length) {
    state.curves = [
      ...TOTALS.map((t) => ({ ...t, short: t.key })),
      ...d.channels.map((name, k) => ({ key: `ch${k}`, name: `${chName(name)}`, label: CHANNELS[k], short: CH_SHORT[k], colour: PAL[k], width: 1.8, dash: [], swatch: "", on: k < 2 })),
    ];
  }
  const cl = $("curve-list"); cl.textContent = "";
  for (const c of state.curves) {
    const li = document.createElement("li"), lab = document.createElement("label"), box = document.createElement("input");
    box.type = "checkbox"; box.checked = c.on;
    box.addEventListener("change", () => {
      c.on = box.checked;
      if (!visibleCurves().length) { c.on = box.checked = true; return; }
      spectrumLegend(); drawPlots(); captions();
    });
    lab.append(box, lineSwatch(c), c.label && c.key !== "ch6" ? `${c.name} · ${c.label}` : c.name);
    li.append(lab); cl.append(li);
  }
}

function captions() {
  const d = state.A, med = MEDIUM_NAMES[d.medium], v = viewRange();
  const zoom = state.view ? ` Zoomed to ${v.w0.toFixed(0)}–${v.w1.toFixed(0)} nm and radius ${v.r0.toFixed(0)}–${v.r1.toFixed(0)} nm.` : "";
  const mc = $("map-caption"); mc.textContent = "";
  const mb = document.createElement("strong");
  mb.textContent = `Resonance map of a homogeneous sphere of ${particleName(d.particle)} in ${med}. `;
  mc.append(mb, `Colour: the multipole with the largest partial scattering efficiency at each grid point ` +
    `(exact Mie theory, radius ${d.radius_nm.start}–${d.radius_nm.stop} nm and wavelength ${d.wl[0]}–${d.wl[d.wl.length - 1]} nm, both in 1 nm steps; ` +
    `horizontal axis in ${state.unit === "nm" ? "vacuum wavelength" : "photon energy, E = 1239.84 eV nm / λ"}).${zoom} ` +
    `White dots: ${d.resonance.length} resonance peaks (plasmons and Mie resonances, family A); grey crosses: ${d.not_plasmon.length} metallic features that are not plasmons (rule A2); ` +
    `cyan rings: ${d.anapole.length} electric anapoles (B1); amber diamonds: ${d.kerker.length} first Kerker points (B4, Q_back/Q_sca ≤ 0.01); one mark per radius where the rules found the feature. ` +
    `The red dashed line marks the selected radius. Use Key to choose which markers to show. The labels follow the Elyvris rules v${d.label_version} applied to the stored Atlas data. ` +
    `Particle optical constants: ${d.particle_reference}. Medium: ${d.medium_reference}. Simulation only, not measured. Atlas ${d.atlas_version}, block ${d.block}.`);

  const sp = $("spec-caption"); sp.textContent = "";
  const b = document.createElement("strong");
  b.textContent = `Spectrum of a ${state.radius} nm radius sphere of ${particleName(d.particle)} in ${med}` +
    (state.B ? `, compared with sphere B: ${particleName(state.B.particle)} in ${MEDIUM_NAMES[state.B.medium]}, same radius. ` : ". ");
  sp.append(b, `Q is a cross-section divided by the geometric cross-section πr². Curves shown: ${visibleCurves().map((c) => c.name).join("; ")}` +
    `${state.B ? "; sphere B in red (solid Q_sca, dashed Q_ext)" : ""}. Multipole curves are partial scattering efficiencies ` +
    `(electric/magnetic dipole ED/MD, quadrupole EQ/MQ, octupole EO/MO, all orders n ≥ 4 together). ${state.log ? "Logarithmic vertical axis over four decades. " : ""}` +
    `Turn on Markers to see the features for sphere A. Multipole codes mark peaks, A marks an electric anapole and K marks a first Kerker point. The features list includes overlapping markers. ` +
    `Label positions are refined between grid points. Calculated in this browser with exact Mie theory (Bohren & Huffman 1983) on a 1 nm wavelength grid. ` +
    `Particle optical constants: ${d.particle_reference}. Medium: ${d.medium_reference}. Simulation only, not measured. Atlas ${d.atlas_version}, labels v${d.label_version}.`);
}

// ---------------------------------------------------------------- downloads

function save(name, blob, sound = true) {
  if (sound) sfx.transfer();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function slug() { return `${state.A.block}_r${state.radius}nm`; }

function downloadCSV() {
  const d = state.A, s = state.specA, B = state.B, sb = state.specB;
  const head = [
    "# Elyvris Atlas explorer: exact Mie spectrum of a homogeneous sphere (simulation, not measurement)",
    `# Sphere A: ${particleName(d.particle)} in ${MEDIUM_NAMES[d.medium]}, radius ${state.radius} nm. Block ${d.block}, Atlas ${d.atlas_version}.`,
    `# Particle optical constants: ${d.particle_reference.replace(/\s+/g, " ")}`,
    `# Medium: ${d.medium_reference.replace(/\s+/g, " ")}`,
    B ? `# Sphere B: ${particleName(B.particle)} in ${MEDIUM_NAMES[B.medium]}, same radius (columns B_*; empty where B has no optical data). Rows follow A's wavelength grid.` : null,
    "# Method: Bohren & Huffman (1983) Mie theory, float64, orders to n_stop = x + 4 x^(1/3) + 2. Q = cross-section / (pi r^2).",
    "# Columns Qsca_<channel>: partial scattering efficiency of that multipole (n4plus = all orders n >= 4).",
    `# Exported ${new Date().toISOString()} from atlas.html.`,
    "# Licence: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Credit: Elyvris Resonance Atlas, D. Poeta, https://diogo-poeta.github.io/elyvris/atlas.html",
    "# The optical constants come from the refractiveindex.info database (CC0); please also cite the original papers named above.",
  ].filter(Boolean);
  const chCols = CH_CSV.map((c) => `Qsca_${c}`);
  const cols = ["wavelength_nm", "energy_eV", "n", "k", "n_medium", "Q_ext", "Q_sca", "Q_abs", "Q_back", ...chCols];
  if (B) cols.push("B_n", "B_k", "B_n_medium", "B_Q_ext", "B_Q_sca", "B_Q_abs", "B_Q_back");
  const f = (x) => (x === "" ? "" : Number(x).toPrecision(10));
  const rows = d.wl.map((wl, i) => {
    const r = [String(wl), ...[HC / wl, d.n[i], d.k[i], d.n_medium[i], s.Q_ext[i], s.Q_sca[i], s.Q_abs[i], s.Q_back[i], ...s.ch.map((a) => a[i])].map(f)];
    if (B) {
      const j = Math.round(wl - B.wl[0]);
      const ok = j >= 0 && j < B.wl.length;
      r.push(...(ok ? [B.n[j], B.k[j], B.n_medium[j], sb.Q_ext[j], sb.Q_sca[j], sb.Q_abs[j], sb.Q_back[j]] : Array(7).fill("")).map(f));
    }
    return r.join(",");
  });
  save(`elyvris-atlas_${slug()}${B ? `_vs_${B.block}` : ""}.csv`, new Blob([[...head, cols.join(","), ...rows].join("\n") + "\n"], { type: "text/csv" }));
}

// PNG: the figure as shown, with a title band above and a legend band below (legend outside the data).
function downloadPNG(canvas, title, items, name, sound = true) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.width / dpr, h = canvas.height / dpr;
  const tmp = document.createElement("canvas").getContext("2d");
  tmp.font = FONT;
  // lay out legend items in rows
  const rowsOut = []; let row = [], x = 12;
  for (const it of items) {
    const iw = 34 + tmp.measureText(it.text).width + 18;
    if (x + iw > w - 12 && row.length) { rowsOut.push(row); row = []; x = 12; }
    row.push({ ...it, x }); x += iw;
  }
  if (row.length) rowsOut.push(row);
  const top = 34, bottom = 14 + rowsOut.length * 20 + 18;
  const out = document.createElement("canvas");
  out.width = Math.round(w * dpr); out.height = Math.round((h + top + bottom) * dpr);
  const ctx = out.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, w, h + top + bottom);
  ctx.fillStyle = C.title; ctx.font = `600 13px ${MONO}`; ctx.textBaseline = "middle";
  ctx.fillText(title, 12, top / 2);
  ctx.drawImage(canvas, 0, top, w, h);
  ctx.font = FONT;
  rowsOut.forEach((r, ri) => {
    const y = top + h + 14 + ri * 20 + 6;
    for (const it of r) {
      if (it.fill) { ctx.fillStyle = it.colour; ctx.fillRect(it.x, y - 6, 14, 12); }
      else if (it.mark) { drawMark(ctx, it.mark, it.x + 12, y); }
      else { ctx.strokeStyle = it.colour; ctx.lineWidth = 2; ctx.setLineDash(it.dash || []); ctx.beginPath(); ctx.moveTo(it.x, y); ctx.lineTo(it.x + 26, y); ctx.stroke(); ctx.setLineDash([]); }
      ctx.fillStyle = C.text; ctx.fillText(it.text, it.x + 34, y);
    }
  });
  ctx.fillStyle = C.dim; ctx.font = `11px ${MONO}`;
  // Credit line (data licence CC BY 4.0, decision D-020); a shorter one when the figure is narrow.
  const credit = ["Elyvris Resonance Atlas · D. Poeta · CC BY 4.0 · exact Mie theory · simulation, not measurement",
    "Elyvris Resonance Atlas · D. Poeta · CC BY 4.0 · simulation", "Elyvris Resonance Atlas · D. Poeta · CC BY 4.0"]
    .find((t, i, all) => ctx.measureText(t).width <= w - 24 || i === all.length - 1);
  ctx.fillText(credit, 12, top + h + bottom - 10);
  out.toBlob((b) => save(name, b, sound), "image/png");
}

function drawMark(ctx, kind, x, y) {
  if (kind === "res") { ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 2 * Math.PI); ctx.fill(); }
  if (kind === "np") { ctx.strokeStyle = C.grey; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x - 3, y - 3); ctx.lineTo(x + 3, y + 3); ctx.moveTo(x - 3, y + 3); ctx.lineTo(x + 3, y - 3); ctx.stroke(); }
  if (kind === "ana") { ctx.strokeStyle = C.cyan; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 2 * Math.PI); ctx.stroke(); }
  if (kind === "ker") { ctx.fillStyle = C.amber; ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 4); ctx.lineTo(x - 4, y); ctx.fill(); }
  if (kind === "sel") { ctx.strokeStyle = C.red; ctx.lineWidth = 2; ctx.setLineDash([6, 3]); ctx.beginPath(); ctx.moveTo(x - 12, y); ctx.lineTo(x + 12, y); ctx.stroke(); ctx.setLineDash([]); }
}

function mapPNG() {
  const d = state.A;
  const items = d.channels.map((c, k) => ({ text: chName(c), colour: PAL[k], fill: true }));
  if ($("show-res").checked) items.push({ text: "resonance peak", mark: "res" });
  if ($("show-np").checked) items.push({ text: "metallic, not plasmon", mark: "np" });
  if ($("show-ana").checked) items.push({ text: "electric anapole", mark: "ana" });
  if ($("show-ker").checked) items.push({ text: "first Kerker point", mark: "ker" });
  items.push({ text: `chosen radius ${state.radius} nm`, mark: "sel" });
  downloadPNG($("map"), `Resonance map · ${particleName(d.particle)} in ${MEDIUM_NAMES[d.medium]} · labels v${d.label_version}`, items, `elyvris-atlas-map_${d.block}.png`, false);
}

function specPNG() {
  const d = state.A;
  const items = visibleCurves().map((c) => ({ text: c.name, colour: c.colour, dash: c.dash }));
  if (state.B) items.push({ text: `B ${particleName(state.B.particle)} in ${MEDIUM_NAMES[state.B.medium]}: Q_sca`, colour: C.red }, { text: "B: Q_ext", colour: C.red, dash: [6, 4] });
  downloadPNG($("spectrum"), `Spectrum · ${particleName(d.particle)} in ${MEDIUM_NAMES[d.medium]} · r = ${state.radius} nm`, items, `elyvris-atlas-spectrum_${slug()}.png`);
}

// ---------------------------------------------------------------- wiring

function drawPlots() {
  if (!state.A || $("prediction").hidden) return;
  if (state.chart === "map") drawMap();
  else if (state.chart === "nk") drawNK();
  else drawSpectrum();
}

// Recalculate and redraw everything; sweep = true plays the left-to-right sweep
// (with its sound unless sound = false).
function redrawAll(sweep = false, sound = true) {
  if (!state.A) return;
  state.specA = computeSpectrum(state.A, state.radius);
  state.specB = state.B ? computeSpectrum(state.B, state.radius) : null;
  fillLabelList(labelsAtRadius(state.A, state.radius));
  spectrumLegend();
  mapHint();
  $("zoom-line").hidden = !state.view;
  if (state.view) {
    const v = viewRange();
    $("zoom-range").textContent = `Map zoom · ${fmtX(Math.round(v.w0))} – ${fmtX(Math.round(v.w1))}`;
  }
  nkLegend();
  updateStats();
  captions();
  if (sweep) sweepIn(sound); else drawPlots();
}

// Before saving a figure, finish any sweep so the PNG shows the whole plot.
function finishSweep() {
  if (state.reveal >= 1) return;
  cancelAnimationFrame(state.sweepRaf || 0);
  state.reveal = 1;
  drawPlots();
}

// ---------------------------------------------------------------- shareable link
// Links use #d={"p":..,"m":..,"r":..}, with optional "bp", "bm" for sphere B and "v" for the chart,
// like the coating designer's links. Every value is checked against the Atlas index before it is used.

function blockExists(particle, medium) {
  return !!state.index && state.index.blocks.some((b) => b.particle === particle && b.medium === medium);
}

function readLink() {
  const h = location.hash.match(/^#d=(.+)$/);
  if (!h || !state.index) return false;
  let s;
  try { s = JSON.parse(decodeURIComponent(h[1])); } catch (_) { return false; }
  if (!s || typeof s !== "object") return false;
  if (blockExists(s.p, s.m)) { $("particle").value = s.p; $("medium").value = s.m; }
  const r = Math.round(+s.r);
  if (Number.isFinite(r) && r >= 5 && r <= 300) state.radius = r;
  const withB = blockExists(s.bp, s.bm);
  $("cmp-on").checked = withB;
  if (withB) { $("particle-b").value = s.bp; $("medium-b").value = s.bm; }
  showChart(s.v === "map" || s.v === "nk" ? s.v : "spec");
  return true;
}

function linkState() {
  const s = { p: $("particle").value, m: $("medium").value, r: state.radius };
  if ($("cmp-on").checked) { s.bp = $("particle-b").value; s.bm = $("medium-b").value; }
  if (state.chart !== "spec") s.v = state.chart;
  return s;
}

// The address is written once the controls rest: a slider drag would otherwise write it many times a
// second, and browsers ignore (Chrome) or refuse (Safari) writes that come too fast, which could leave
// the link one value behind. It is read again when written, so it is always the latest state.
function writeLink() {
  $("predict-link").hash = "#d=" + encodeURIComponent(JSON.stringify(linkState()));
  clearTimeout(state.linkTimer);
  state.linkTimer = setTimeout(() => {
    if ($("prediction").hidden) return;   // another section is open: its own address stays
    const hash = "#d=" + encodeURIComponent(JSON.stringify(linkState()));
    try { history.replaceState(null, "", hash); } catch (_) { /* the page works without it */ }
  }, 250);
}

async function selectA() {
  const name = `${$("particle").value}__${$("medium").value}`;
  const wanted = () => name === `${$("particle").value}__${$("medium").value}`;
  setStatus("Loading sphere data…");
  try {
    const block = await loadBlock(name);
    if (!wanted()) return;
    state.A = block;
  } catch (e) {
    if (!wanted()) return;
    if (state.A) {
      $("particle").value = state.A.particle;
      $("medium").value = state.A.medium;
      redrawAll();
      writeLink();
    }
    setStatus(`Could not load ${name}. ${e.message}`, true);
    return;
  }
  state.view = null; $("zoom-reset").disabled = true;
  buildLegends();
  redrawAll(true);
  setStatus("");
  sfx.ready();
  writeLink();
}

async function selectB() {
  writeLink();
  if (!$("cmp-on").checked) { state.B = null; redrawAll(); return; }
  const name = `${$("particle-b").value}__${$("medium-b").value}`;
  const wanted = () => $("cmp-on").checked && name === `${$("particle-b").value}__${$("medium-b").value}`;
  try {
    const block = await loadBlock(name);
    if (!wanted()) return;
    state.B = block;
  } catch (e) {
    if (!wanted()) return;
    setStatus(`Could not load sphere B (${name}). ${e.message}`, true);
    if (state.B) {
      $("particle-b").value = state.B.particle;
      $("medium-b").value = state.B.medium;
    } else {
      $("cmp-on").checked = false;
    }
    writeLink();
  }
  redrawAll(true);
}

function setRadius(r) {
  const lo = state.A ? state.A.radius_nm.start : 5, hi = state.A ? state.A.radius_nm.stop : 300;
  r = Math.min(hi, Math.max(lo, Math.round(r)));
  if (!Number.isFinite(r)) return;
  state.radius = r;
  $("radius").value = r; $("radius-num").value = r;
  redrawAll();
  writeLink();
}

// ---------------------------------------------------------------- validation
// Tier 1: published reference spheres, recalculated with the same sphere() that draws the
// spectrum. Tier 2: features of two published simulations (atlas-validation.js, runTier2).
// Runs on first opening the validation details, and again on "Run again".

const fmtIndex = ([n, k]) => (k ? `${n} + ${k}i` : `${n}`);

// The page's value with two more digits than the source prints, and the source's value as printed
// (exponents written the same way for both, e.g. 7.417859e-6).
function fmtPair(k) {
  const sig = significantDigits(k.text);
  const sci = /e/i.test(k.text);
  return {
    page: sci ? k.page.toExponential(sig + 1) : k.page.toPrecision(sig + 2),
    ref: sci ? k.ref.toExponential(sig - 1) : k.text,
  };
}

function cell(text, cls = "") {
  const td = document.createElement("td");
  td.textContent = text;
  if (cls) td.className = cls;
  return td;
}

function buildValidationRows(rows) {
  const body = $("valid-rows");
  body.replaceChildren();
  for (const r of rows) {
    const tr = document.createElement("tr");
    tr.className = "wait";
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = r.src === "bh" ? "BH 1983" : `Du ${r.id}`;
    tr.append(th, cell(fmtIndex(r.m)), cell(r.src === "bh" ? r.x.toFixed(4) : String(r.x)));
    for (const key of ["Q_ext", "Q_sca", "Q_back"]) {
      const k = r.checks.find((c) => c.key === key);
      if (!k) { tr.append(cell("–", "v-none")); continue; }
      const f = fmtPair(k);
      const td = cell("", k.ok ? "" : "bad");
      const page = document.createElement("span");
      page.className = "v-page"; page.textContent = f.page; page.dataset.final = f.page;
      const ref = document.createElement("span");
      ref.className = "v-ref"; ref.textContent = `ref ${f.ref}`;
      td.append(page, ref);
      tr.append(td);
    }
    tr.append(cell(r.ok ? "✓ agrees" : "✗ differs", r.ok ? "v-res" : "v-res bad"));
    body.append(tr);
  }
}

// Tier 2 rows: published feature, this page's value, the rule, the result.
function buildTier2Rows(t2) {
  const body = $("valid2-rows");
  body.replaceChildren();
  for (const r of t2.rows) {
    const tr = document.createElement("tr");
    tr.className = "wait";
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = r.src === "fu" ? "Fu 2013" : "Miroshnichenko 2015";
    const page = cell("", r.ok ? "" : "bad");
    const span = document.createElement("span");
    span.className = "v-page"; span.textContent = r.page; span.dataset.final = r.page;
    page.append(span);
    tr.append(th, cell(r.what, "wrap"), cell(r.published), page, cell(r.rule),
      cell(r.ok ? "✓ consistent" : "✗ differs", r.ok ? "v-res" : "v-res bad"));
    body.append(tr);
  }
}

// One summary line: the visible text for the eye, screen readers get the sentence once.
function summary(prefix, text, fail) {
  $(`${prefix}-status`).textContent = text;
  $(`${prefix}-line`).classList.toggle("fail", fail);
  decode($(`${prefix}-typed`), text);
}

let validBusy = false;
async function runValidation(withSound = false) {
  if (validBusy) return;
  validBusy = true;
  $("valid-run").disabled = true;

  // Tier 1: exact maths.
  const t0 = performance.now();
  const rows = runCases(sphere);
  const ms = performance.now() - t0;
  buildValidationRows(rows);
  const passed = rows.filter((r) => r.ok).length;
  const worst = Math.max(...rows.flatMap((r) => r.checks.map((k) => k.rel)));
  const text1 = `${passed} / ${rows.length} cases agree with the published values to every printed digit · ` +
    `largest difference ${worst.toExponential(1)} (relative) · recalculated in your browser in ${Math.max(1, Math.round(ms))} ms`;

  // Tier 2: published simulations. Needs the stored silicon data (Green 2008, in air).
  let t2 = null, text2;
  try {
    t2 = runTier2(await loadBlock("Si_Green2008__air"));
    buildTier2Rows(t2);
    const ok2 = t2.rows.filter((r) => r.ok).length;
    text2 = `${ok2} / ${t2.rows.length} features consistent with the published simulations · ` +
      `front + back halves = total scattering to ${t2.fu.sumCheck.toExponential(0)} · recalculated in ${Math.max(1, Math.round(t2.ms))} ms`;
  } catch (e) {
    $("valid2-rows").replaceChildren();
    text2 = `could not load the silicon data for tier 2: ${e.message}`;
  }
  const passed2 = t2 ? t2.rows.filter((r) => r.ok).length : 0;
  const total = rows.length + (t2 ? t2.rows.length : 6);
  const allOk = passed === rows.length && t2 !== null && t2.ok;

  const finish = () => {
    summary("valid", text1, passed < rows.length);
    summary("valid2", text2, !(t2 && t2.ok));
    $("valid-tag").textContent = `${passed + passed2}/${total} pass`;
    validBusy = false;
    $("valid-run").disabled = false;
    if (withSound) (allOk ? sfx.ready : sfx.error)();
  };
  const trs = [...$("valid-rows").children, ...$("valid2-rows").children];
  if (reducedMotion()) { trs.forEach((tr) => tr.classList.remove("wait")); finish(); return; }
  for (const [p, n] of [["valid", `${rows.length} reference spheres`], ["valid2", "6 published features"]]) {
    $(`${p}-typed`)._target = null;
    $(`${p}-typed`).textContent = `Recalculating ${n}…`;
  }
  trs.forEach((tr, i) => setTimeout(() => {
    tr.classList.remove("wait");
    tr.classList.add("flash");
    for (const s of tr.querySelectorAll(".v-page")) decode(s, s.dataset.final);
    if (i === trs.length - 1) setTimeout(finish, 300);
  }, 70 * i));
  if (!trs.length) finish();
}

function showChart(chart) {
  state.chart = chart;
  state.hover = state.drag = null;
  for (const btn of document.querySelectorAll("[data-view]")) {
    const active = btn.dataset.view === chart;
    btn.setAttribute("aria-pressed", String(active));
    $(btn.getAttribute("aria-controls")).hidden = !active;
  }
}

function chooseChart(chart) {
  showChart(chart);
  if (state.A) { onLeave(); drawPlots(); writeLink(); }
}

function wireTools() {
  for (const btn of document.querySelectorAll("[data-view]")) {
    btn.addEventListener("click", () => chooseChart(btn.dataset.view));
  }
  $("see-spectrum").addEventListener("click", () => { chooseChart("spec"); $("chart-spec").focus(); });
  $("edit-sphere").addEventListener("click", (e) => {
    const open = e.currentTarget.getAttribute("aria-expanded") !== "true";
    e.currentTarget.setAttribute("aria-expanded", String(open));
    $("edit-action").textContent = open ? "Done" : "Edit";
  });
  for (const btn of document.querySelectorAll(".examples .views button")) {
    btn.addEventListener("click", () => {
      for (const item of btn.parentElement.children) {
        item.setAttribute("aria-pressed", String(item === btn));
        $(item.getAttribute("aria-controls")).hidden = item !== btn;
      }
    });
  }
  for (const btn of document.querySelectorAll("[data-open]")) {
    btn.addEventListener("click", () => $(btn.dataset.open).showModal());
  }
  for (const dialog of document.querySelectorAll(".atlas-dialog")) {
    dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  }
  $("valid-run").addEventListener("click", () => runValidation(true));
  $("validation").addEventListener("toggle", () => {
    if ($("validation").open && !$("valid-rows").children.length) runValidation();
  });
}

// Interface sounds for every control (atlas-fx.js); sounds never change what is calculated.
function wireSounds() {
  const page = $("main");
  // Silent by Diogo's choice (29 Nov 2026): the resonance-map panel and the radius controls.
  const silent = (el) => el.closest(".p-map, .radius-row, #markers, #zoom-reset");
  page.addEventListener("click", (e) => {
    const b = e.target.closest("button:not(:disabled)");
    if (b && !silent(b) && !["spec-png", "spec-csv", "sfx-toggle"].includes(b.id)) sfx.click();
  });
  page.addEventListener("change", (e) => {
    const t = e.target;
    if (silent(t)) return;
    if (t.matches('input[type="checkbox"]')) sfx.toggle(t.checked);
    // Material and medium of sphere A answer with the "ready" chime once loaded, so no note here.
    else if (t.matches('select, input[type="radio"]') && !["particle", "medium"].includes(t.id)) sfx.select();
  });
  const btn = $("sfx-toggle");
  const show = () => { btn.setAttribute("aria-pressed", String(soundOn())); btn.querySelector(".sfx-state").textContent = soundOn() ? "on" : "off"; };
  btn.addEventListener("click", () => { setSound(!soundOn()); show(); sfx.toggle(true); });
  show();
}

async function initPrediction() {
  try {
    state.index = await loadJSON("atlas-data/index.json");
  } catch (e) {
    setStatus(`could not load the Atlas index: ${e.message}`, true);
    return;
  }
  const particles = [...new Set(state.index.blocks.map((b) => b.particle))];
  for (const sel of [$("particle"), $("particle-b")]) for (const p of particles) sel.append(new Option(particleName(p), p));
  $("particle").value = particles.includes("Si_Green2008") ? "Si_Green2008" : particles[0];
  $("particle-b").value = particles.includes("Au_JohnsonChristy1972") ? "Au_JohnsonChristy1972" : particles[0];

  $("particle").addEventListener("change", selectA);
  $("medium").addEventListener("change", selectA);
  $("particle-b").addEventListener("change", selectB);
  $("medium-b").addEventListener("change", selectB);
  $("cmp-on").addEventListener("change", () => {
    if ($("cmp-on").checked && state.chart === "map") chooseChart("spec");
    selectB();
  });
  $("radius").addEventListener("input", (e) => setRadius(+e.target.value));
  $("radius-num").addEventListener("change", (e) => setRadius(+e.target.value));
  for (const r of document.querySelectorAll('input[name="unit"]')) r.addEventListener("change", (e) => { state.unit = e.target.value; redrawAll(true); });
  for (const id of ["show-res", "show-np", "show-ana", "show-ker"]) $(id).addEventListener("change", drawMap);
  $("zoom-reset").addEventListener("click", resetZoom);
  $("log-toggle").addEventListener("click", (e) => {
    state.log = !state.log;
    e.currentTarget.setAttribute("aria-pressed", String(state.log));
    drawPlots();
    if (state.A) captions();
  });
  $("tags-toggle").addEventListener("click", (e) => {
    state.tags = !state.tags;
    e.currentTarget.setAttribute("aria-pressed", String(state.tags));
    drawPlots();
  });
  window.AccountExports.bind($("map-png"), () => { finishSweep(); mapPNG(); });
  window.AccountExports.bind($("spec-png"), () => { finishSweep(); specPNG(); });
  window.AccountExports.bind($("spec-csv"), downloadCSV);
  const map = $("map");
  map.addEventListener("pointerdown", onMapDown);
  map.addEventListener("pointermove", onMapMove);
  map.addEventListener("pointerup", onMapUp);
  map.addEventListener("pointercancel", () => { state.drag = null; drawMapOverlay(); });
  map.addEventListener("pointerleave", onLeave);
  map.addEventListener("dblclick", onMapDoubleClick);
  $("spectrum").addEventListener("pointermove", onSpecMove);
  $("spectrum").addEventListener("pointerleave", onLeave);
  wireSounds();
  const resize = new ResizeObserver(drawPlots);
  for (const plot of document.querySelectorAll(".plot")) resize.observe(plot);
  // Signed in with saving turned on: "Save to account" and "From account" (account-work.js).
  if (window.AccountWork) window.AccountWork.attach({
    tool: "atlas", mount: $("account-work"), status: (text, bad) => setStatus(text, !!bad),
    get: () => {
      const s = linkState(), name = (v) => $(v).selectedOptions[0] ? $(v).selectedOptions[0].textContent.trim() : "";
      return { name: `${name("particle")} in ${name("medium")}, r = ${s.r} nm${s.bp ? `, with ${name("particle-b")} in ${name("medium-b")}` : ""}`, data: s, formatVersion: 1 };
    },
    open: (data) => { location.hash = "#d=" + encodeURIComponent(JSON.stringify(data)); return true; },
  });
  await loadPrediction();
}

async function loadPrediction() {
  readLink();
  $("radius").value = state.radius; $("radius-num").value = state.radius;
  state.B = null;
  await selectA();
  if ($("cmp-on").checked) await selectB();
}

// The package guide works independently, even if Atlas data is unavailable.
// The prediction link remembers the sphere, comparison and chart while away.
let loading = false;
async function route() {
  const analysis = location.hash === "#multipoles";
  const guide = location.hash === "#resonances";
  for (const dialog of document.querySelectorAll(".atlas-dialog[open]")) dialog.close();
  $("prediction").hidden = $("predict-tools").hidden = analysis || guide;
  $("analysis").hidden = !analysis;
  $("resonances").hidden = !guide;
  $("guide-link").setAttribute("aria-current", guide ? "page" : "false");
  $("predict-link").setAttribute("aria-current", analysis || guide ? "false" : "page");
  $("multipoles").setAttribute("aria-current", analysis ? "page" : "false");
  if (guide) { drawModes($("resonances")); return; }
  if (analysis || loading) return;
  if (!state.index) {
    loading = true;
    try { await initPrediction(); } finally { loading = false; }
  } else if (location.hash.startsWith("#d=") && (!state.A || location.hash !== $("predict-link").hash)) {
    await loadPrediction();
  } else {
    drawPlots();
  }
}

wireTools();
window.addEventListener("hashchange", route);
route();
