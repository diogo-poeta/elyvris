// Draws the five illustrations of the home page doors (index.html) as inline SVG. Each one shows what its tool does.
// Everything physical is computed, not drawn by hand:
//   Coatings: the designer's default four-layer anti-reflection coating on N-BK7, deposited layer by layer;
//             each stage's reflectance from coating-engine.js, the interface marks from coating-processes.json.
//   Atlas: a resonance map (wavelength against radius) of a sphere with n = 3.5 in air, and its spectra,
//          from atlas-mie.js; the map is a small PNG made here.
// Motion: CSS in home.css (classes da-*) plus SMIL <animate> where a shape changes (curves, layer heights).
// home-doors.js pauses it off screen and, with reduced motion, shows the frame at data-still (seconds).
// Run: node website/scripts/make_home_art.mjs --write   (replaces the five drawings in index.html)
//      node website/scripts/make_home_art.mjs           (prints them)
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { sphere } from '../atlas-mie.js';

const require = createRequire(import.meta.url);
const E = require('../coating-engine.js');
const lib = E.library(require('../coating-materials.json'));
globalThis.self = globalThis;
require('../coating-processes.js');
const fab = self.CoatingProcesses.create(require('../coating-processes.json'));

const f = x => +x.toFixed(1);
const poly = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join(' ');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// A SMIL animation of one attribute through values at key times (a loop of dur seconds).
const keys = times => times.map(t => +t.toFixed(4)).join(';');
const anim = (attr, values, times, dur, extra = '') => `<animate attributeName="${attr}" values="${values.join(';')}" keyTimes="${keys(times)}" dur="${dur}s" repeatCount="indefinite"${extra}/>`;
const svg = (body, label, still) => `<svg class="door-art" viewBox="0 0 240 132" aria-hidden="true" data-art="${label}"${still != null ? ` data-still="${+still.toFixed(2)}"` : ''}>\n${body.map(s => '  ' + s).join('\n')}\n</svg>`;

// ---------- Studio: build a structure in 3D, get the gdsfactory and Meep code ----------
function studio() {
  const s = 8, cx = 58, cy = 30;
  const iso = (x, y, z) => [cx + (x - y) * 0.866 * s, cy + (x + y) * 0.5 * s - z * s];
  const face = pts => poly(pts.map(p => iso(...p))) + ' Z';
  const out = [];
  const L = 7, T = 1.4;
  out.push(`<path class="da-faint" d="${face([[-1.2, -1.2, -T], [L + 1.2, -1.2, -T], [L + 1.2, L + 1.2, -T], [-1.2, L + 1.2, -T]])}"/>`);
  out.push(`<path class="da-slab-side" d="${face([[L, 0, 0], [L, L, 0], [L, L, -T], [L, 0, -T]])}"/>`);
  out.push(`<path class="da-slab-side da-dark" d="${face([[0, L, 0], [L, L, 0], [L, L, -T], [0, L, -T]])}"/>`);
  out.push(`<path class="da-slab" d="${face([[0, 0, 0], [L, 0, 0], [L, L, 0], [0, L, 0]])}"/>`);
  const w = 0.8, h = 1.3, at = [1.6, 3.5, 5.4];
  const pillars = [];
  at.forEach((x, i) => at.forEach((y, j) => pillars.push([x, y, i + j])));
  pillars.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
  // Each pillar is a group, so it can rise on its own: a ripple runs across the array (k = its diagonal).
  for (const [x, y, k] of pillars) {
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y - w / 2, y1 = y + w / 2;
    out.push(`<g class="da-p" style="--k:${k}">`);
    out.push(`  <path class="da-pillar da-dark" d="${face([[x0, y1, 0], [x1, y1, 0], [x1, y1, h], [x0, y1, h]])}"/>`);
    out.push(`  <path class="da-pillar da-mid" d="${face([[x1, y0, 0], [x1, y1, 0], [x1, y1, h], [x1, y0, h]])}"/>`);
    out.push(`  <path class="da-pillar" d="${face([[x0, y0, h], [x1, y0, h], [x1, y1, h], [x0, y1, h]])}"/>`);
    out.push(`</g>`);
  }
  out.push(`<text class="da-text" x="${cx}" y="122" text-anchor="middle">3D view</text>`);
  // Export: the structure flows into the code.
  out.push(`<path class="da-beam" d="M108 66 H124"/><path class="da-head" d="M120 62 L125 66 L120 70"/>`);
  // The code panel: gdsfactory, then Meep, typed line by line (home.css alternates them).
  const X = 130, Y = 10, W = 104, H = 112;
  out.push(`<path class="da-panel" d="M${X + 4} ${Y} H${X + W - 4} Q${X + W} ${Y} ${X + W} ${Y + 4} V${Y + H - 4} Q${X + W} ${Y + H} ${X + W - 4} ${Y + H} H${X + 4} Q${X} ${Y + H} ${X} ${Y + H - 4} V${Y + 4} Q${X} ${Y} ${X + 4} ${Y} Z"/>`);
  out.push(`<path class="da-faint" d="M${X} ${Y + 14} H${X + W}"/>`);
  out.push(`<text class="da-tabname da-tab-a" x="${X + 8}" y="${Y + 10}">layout.py</text><text class="da-tabname da-tab-b" x="${X + 58}" y="${Y + 10}">sim.py</text>`);
  out.push(`<path class="da-tabline" d="M${X + 6} ${Y + 14} H${X + 46}"/>`);
  const kw = t => `<tspan class="da-kw">${esc(t)}</tspan>`, st = t => `<tspan class="da-str">${esc(t)}</tspan>`, pl = t => esc(t);
  const code = {
    a: [[0, kw('import') + pl(' gdsfactory ') + kw('as') + pl(' gf')], [0, pl('c = gf.Component()')], [0, kw('for') + pl(' x, y ') + kw('in') + pl(' grid:')],
        [2, pl('ref = c << pillar')], [2, pl('ref.move((x, y))')], [0, pl('c.write_gds(') + st('"meta.gds"') + pl(')')]],
    b: [[0, kw('import') + pl(' meep ') + kw('as') + pl(' mp')], [0, pl('geometry = [mp.Block(')], [2, pl('size=(0.3, 0.3, 0.5),')],
        [2, pl('center=(x, y, 0),')], [2, pl('material=TiO2)]')], [0, pl('sim = mp.Simulation(')]],
  };
  for (const g of ['a', 'b']) {
    out.push(`<g class="da-code da-code-${g}">`);
    code[g].forEach(([indent, t], l) => out.push(`  <text class="da-ln" style="--l:${l}" x="${X + 8 + indent * 4}" y="${Y + 28 + l * 12}">${t}</text>`));
    out.push(`</g>`);
  }
  out.push(`<rect class="da-caret" x="${X + 8}" y="${Y + 94}" width="3.5" height="7"/>`);
  return svg(out, 'studio');
}

// ---------- Coatings: layers deposited one by one, the reflectance at each stage, the fabrication evidence ----------
function coatings() {
  const out = [];
  const design = [['MgF2', 94.6], ['Ta2O5', 127.8], ['MgF2', 33.1], ['Ta2O5', 14.3]];    // from the air side
  const grown = design.slice().reverse();                                                 // from the glass up
  const x0 = 14, x1 = 100, yg = 92, k = 0.16, H = grown.map(([, t]) => Math.max(3, t * k)), top = yg - H.reduce((a, b) => a + b, 0);
  const states = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4];
  const frac = (s, j) => clamp(s - j, 0, 1);
  // Loop: grow over 62 % of the time, hold, then back to bare glass.
  const seq = [...states, 4, 0], times = [...states.map((_, i) => i * 0.62 / (states.length - 1)), 0.92, 1], dur = 11;
  const still = 0.8 * dur;
  out.push(`<path class="da-glass" d="M${x0} ${yg} H${x1} V122 H${x0} Z"/>`);
  out.push(`<text class="da-text" x="${x0 + 4}" y="117">N-BK7</text>`);
  out.push(`<text class="da-text" x="${x0}" y="30">MgF₂ / Ta₂O₅</text>`);
  grown.forEach(([m], j) => {
    const ys = [], hs = [];
    for (const s of seq) {
      const below = grown.slice(0, j).reduce((a, _, i) => a + H[i] * frac(s, i), 0), hj = H[j] * frac(s, j);
      ys.push(f(yg - below - hj)); hs.push(f(hj));
    }
    out.push(`<rect class="da-L ${m === 'Ta2O5' ? 'da-hi' : 'da-lo'}" style="--i:${j + 1}" x="${x0}" y="${ys[8]}" width="${x1 - x0}" height="${hs[8]}">${anim('y', ys, times, dur)}${anim('height', hs, times, dur)}</rect>`);
  });
  // Reflectance of the stack at each stage, from the engine.
  const X0 = 124, X1 = 232, Y0 = 26, Y1 = 110, l0 = 400, l1 = 760, rMax = 0.26;   // half-grown stacks reflect up to ~25 %
  const X = l => X0 + (l - l0) / (l1 - l0) * (X1 - X0), Y = r => Y1 - Math.min(r, rMax) / rMax * (Y1 - Y0);
  const stackAt = s => ({ layers: grown.map(([m, t], j) => ({ material: lib[m], thickness: t * frac(s, j) })).filter(l => l.thickness > 0).reverse(), substrate: lib.NBK7 });
  const curves = [], mean = [];
  for (const s of seq) {
    const d = E.spectrum(stackAt(s), { from: l0, to: l1, step: 6 });
    curves.push(poly(d.map(p => [X(p.nm), Y(p.R)])));
    const band = d.filter(p => p.nm >= 420 && p.nm <= 680);
    mean.push(band.reduce((a, p) => a + p.R, 0) / band.length);
  }
  const bare = E.spectrum({ layers: [], substrate: lib.NBK7 }, { from: l0, to: l1, step: 6 });
  out.push(`<path class="da-band" d="M${f(X(420))} ${Y0} H${f(X(680))} V${Y1} H${f(X(420))} Z"/>`);
  out.push(`<path class="da-faint" d="M${X0} ${Y0 - 4} V${Y1} H${X1}"/>`);
  out.push(`<path class="da-form da-dash" d="${poly(bare.map(p => [X(p.nm), Y(p.R)]))}"/>`);
  out.push(`<path class="da-curve" d="${curves[8]}">${anim('d', curves, times, dur)}</path>`);
  out.push(`<text class="da-text" x="${X0 + 4}" y="${Y0 - 6}">R</text><text class="da-text" x="${X1}" y="${Y1 + 11}" text-anchor="end">λ</text>`);
  out.push(`<text class="da-text" x="${X1}" y="${f(Y(bare[0].R) - 5)}" text-anchor="end">bare glass</text>`);
  // Light in; the reflected part fades as the coating grows.
  out.push(`<path class="da-beam" d="M70 4 L88 ${f(top)} L94 122"/>`);
  const op = mean.map(r => f(clamp(0.12 + r / 0.045 * 0.85, 0.12, 1)));
  out.push(`<path class="da-beam da-reflect" d="M88 ${f(top)} L106 8" opacity="${op[8]}">${anim('opacity', op, times, dur)}</path>`);
  // Fabrication evidence for each interface, as the designer grades it, shown once that layer is down.
  const r = fab.check(design.map(([m]) => m), 'NBK7');
  const ym = [];                                    // beside each layer, at least 6 apart so thin layers stay readable
  grown.forEach((_, j) => { const c = yg - H.slice(0, j).reduce((a, b) => a + b, 0) - H[j] / 2; ym.push(j ? Math.min(c, ym[j - 1] - 6) : c); });
  grown.forEach((_, j) => {
    const level = r.interfaces[design.length - 1 - j].level;
    const y = ym[j];
    const vis = seq.map((s, i) => (i === seq.length - 1 ? 0 : s >= j + 1 ? 1 : 0));
    const mark = level === 'direct' || level === 'stack' ? `<path class="da-check" d="M104 ${f(y)} l2 2 l4 -4"/>` : level === 'film' ? `<circle class="da-ring-s" cx="107" cy="${f(y)}" r="2"/>` : `<path class="da-faint" d="M105 ${f(y)} h4"/>`;
    out.push(`<g class="da-mark" data-level="${level}">${mark}${anim('opacity', vis, times, dur, ' calcMode="discrete"')}</g>`);
  });
  return svg(out, 'coatings', still);
}

// ---------- Atlas: a resonance map (wavelength against radius), a cursor on the radius, the spectrum there ----------
function png(w, h, rgb) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const chunk = (type, data) => { const t = Buffer.from(type), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(data.length); c.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([l, t, data, c]); };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w * 3; x++) raw[y * (w * 3 + 1) + 1 + x] = rgb[y * w * 3 + x];
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]).toString('base64');
}
function atlas() {
  const out = [], n = [3.5, 0], l0 = 400, l1 = 900, r0 = 40, r1 = 160;
  const MX0 = 14, MX1 = 108, MY0 = 16, MY1 = 104;                     // map: λ across, radius up
  const mx = l => MX0 + (l - l0) / (l1 - l0) * (MX1 - MX0), my = r => MY1 - (r - r0) / (r1 - r0) * (MY1 - MY0);
  const W = 94, H = 44, rgb = [], grid = [];
  let qMax = 0;
  for (let j = 0; j < H; j++) { const r = r1 - (j + 0.5) / H * (r1 - r0), row = []; for (let i = 0; i < W; i++) { const q = sphere(l0 + (i + 0.5) / W * (l1 - l0), r, n, 1).Q_sca; row.push(q); qMax = Math.max(qMax, q); } grid.push(row); }
  const stops = [[17, 23, 31], [52, 44, 84], [163, 140, 217], [239, 182, 83], [255, 236, 200]];
  for (const row of grid) for (const q of row) {
    const v = Math.pow(q / qMax, 0.8) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(v)), t = v - i;
    for (let c = 0; c < 3; c++) rgb.push(Math.round(stops[i][c] + (stops[i + 1][c] - stops[i][c]) * t));
  }
  out.push(`<image class="da-map" href="data:image/png;base64,${png(W, H, rgb)}" x="${MX0}" y="${MY0}" width="${MX1 - MX0}" height="${MY1 - MY0}" preserveAspectRatio="none"/>`);
  out.push(`<path class="da-faint" d="M${MX0} ${MY0} H${MX1} V${MY1} H${MX0} Z"/>`);
  // The dipole ridges: where the magnetic and electric dipoles peak, at each radius.
  const ridge = key => {
    const pts = [];
    for (let r = r0; r <= r1; r += 4) {
      let best = null;
      for (let l = l0; l <= l1; l += 2) { const q = sphere(l, r, n, 1)[key][0]; if (!best || q > best.q) best = { l, q }; }
      if (best.l > l0 + 4 && best.l < l1 - 4) pts.push([mx(best.l), my(r)]);
    }
    return poly(pts);
  };
  out.push(`<path class="da-ridge-v" d="${ridge('Q_sca_b')}"/><path class="da-ridge-a" d="${ridge('Q_sca_a')}"/>`);
  out.push(`<text class="da-text" x="${MX0 - 4}" y="${MY0 + 6}" text-anchor="end">r</text><text class="da-text" x="${MX1}" y="${MY1 + 11}" text-anchor="end">λ</text>`);
  // The cursor sweeps the radius; the spectrum at that radius is on the right.
  const radii = [60, 70, 80, 90, 100, 110, 120, 130, 140, 130, 120, 110, 100, 90, 80, 70, 60], dur = 12;
  const times = radii.map((_, i) => i / (radii.length - 1));
  const SX0 = 126, SX1 = 234, SY0 = 20, SY1 = 104;
  const sx = l => SX0 + (l - l0) / (l1 - l0) * (SX1 - SX0);
  const spectra = radii.map(r => { const p = []; for (let l = l0; l <= l1; l += 8) { const q = sphere(l, r, n, 1); p.push({ l, tot: q.Q_sca, md: q.Q_sca_b[0], ed: q.Q_sca_a[0] }); } return p; });
  const sMax = Math.max(...spectra.flat().map(p => p.tot));
  const sy = q => SY1 - q / sMax * (SY1 - SY0);
  const curve = key => spectra.map(p => poly(p.map(x => [sx(x.l), sy(x[key])])));
  const still = 3 / 16 * dur;   // the still frame: r = 90 nm
  out.push(`<path class="da-cursor" d="M${MX0} ${f(my(90))} H${MX1 + 4}"><animateTransform attributeName="transform" type="translate" values="${radii.map(r => `0 ${f(my(r) - my(90))}`).join(';')}" keyTimes="${keys(times)}" dur="${dur}s" repeatCount="indefinite"/></path>`);
  out.push(`<circle class="da-sphere" cx="117" cy="${f(my(90))}" r="${f(90 / 17)}">${anim('cy', radii.map(r => f(my(r))), times, dur)}${anim('r', radii.map(r => f(r / 17)), times, dur)}</circle>`);
  out.push(`<path class="da-faint" d="M${SX0} ${SY0 - 4} V${SY1} H${SX1}"/>`);
  const [tot, md, ed] = ['tot', 'md', 'ed'].map(curve);
  out.push(`<path class="da-form" d="${tot[3]}">${anim('d', tot, times, dur)}</path>`);
  out.push(`<path class="da-curve-v" d="${md[3]}">${anim('d', md, times, dur)}</path>`);
  out.push(`<path class="da-curve" d="${ed[3]}">${anim('d', ed, times, dur)}</path>`);
  out.push(`<text class="da-text" x="${SX0 + 4}" y="${SY0 - 6}">Q</text><text class="da-text" x="${SX1}" y="${SY1 + 11}" text-anchor="end">λ</text>`);
  out.push(`<text class="da-text da-v" x="${SX1}" y="${SY0 - 6}" text-anchor="end">MD</text><text class="da-text da-a" x="${SX1 - 18}" y="${SY0 - 6}" text-anchor="end">ED</text>`);
  return svg(out, 'atlas', still);
}

// ---------- Research: light at ω into a TiO₂ membrane, its third harmonic 3ω out; the paper beside it ----------
function research() {
  const out = [];
  const wave = (x0, x1, y, lambda, amp) => { const pts = []; for (let x = x0 - lambda; x <= x1; x += lambda / 16) pts.push([x, y - amp * Math.sin(2 * Math.PI * (x - x0) / lambda)]); return poly(pts); };
  out.push(`<clipPath id="da-clip-in"><rect x="4" y="40" width="58" height="50"/></clipPath><clipPath id="da-clip-out"><rect x="76" y="40" width="58" height="50"/></clipPath>`);
  out.push(`<g clip-path="url(#da-clip-in)"><path class="da-wave-in" d="${wave(4, 62, 64, 18, 7)}"/></g>`);
  out.push(`<g clip-path="url(#da-clip-out)"><path class="da-wave-out" d="${wave(76, 134, 64, 6, 5)}"/></g>`);
  out.push(`<path class="da-membrane" d="M64 32 L74 24 L74 96 L64 104 Z"/>`);
  out.push(`<text class="da-text da-a" x="30" y="48" text-anchor="middle">ω</text><text class="da-text da-v" x="104" y="48" text-anchor="middle">3ω</text>`);
  out.push(`<text class="da-text" x="69" y="117" text-anchor="middle">TiO₂</text>`);
  out.push(`<g class="da-float da-late"><path class="da-paper da-back" d="M164 18 H226 V124 H164 Z"/></g>`);
  out.push(`<g class="da-float"><g class="da-front">`);
  out.push(`<path class="da-paper" d="M148 8 H210 V114 H148 Z"/>`);
  out.push(`<path class="da-form" d="M155 18 H196 M155 24 H184"/>`);
  out.push(`<path class="da-faint" d="M155 32 H177 M155 36 H177 M155 40 H175 M181 32 H203 M181 36 H203 M181 40 H201"/>`);
  out.push(`<path class="da-fig" d="M155 48 H203 V78 H155 Z"/>`);
  const peak = [];
  for (let i = 0; i <= 40; i++) { const x = i / 40; peak.push([157 + x * 44, 75 - 22 / (1 + ((x - 0.55) / 0.08) ** 2) - 3 * x]); }
  out.push(`<path class="da-curve da-draw" pathLength="1" d="${poly(peak)}"/>`);
  out.push(`<path class="da-faint" d="M155 86 H203 M155 90 H203 M155 94 H197 M155 98 H203 M155 102 H189"/>`);
  out.push(`<path class="da-read" d="M155 86 H203"/>`);
  out.push(`</g></g>`);
  return svg(out, 'research');
}

// ---------- Grid: a private space behind a key; inside, the curved wall of your entries ----------
function grid() {
  const out = [];
  const screen = 'M56 8 H184 Q192 8 192 16 V92 Q192 100 184 100 H56 Q48 100 48 92 V16 Q48 8 56 8 Z';
  out.push(`<clipPath id="da-clip-crt"><path d="${screen}"/></clipPath>`);
  out.push(`<path class="da-screen" d="${screen}"/>`);
  out.push(`<path class="da-form" d="M106 100 L100 116 H140 L134 100 M88 120 H152"/>`);
  // The gate: name, invitation, the key typed in.
  out.push(`<g class="da-gate">`);
  out.push(`  <text class="da-term da-a" x="62" y="30">ELYVRIS GRID</text>`);
  out.push(`  <text class="da-term" x="62" y="42">invitation only</text>`);
  out.push(`  <path class="da-faint" d="M62 56 H160 V70 H62 Z"/>`);
  out.push(`  <text class="da-term da-key" x="66" y="65.5">KEY ••••••••••••</text>`);
  out.push(`  <text class="da-term da-enter" x="62" y="86">ENTER ▸</text>`);
  out.push(`</g>`);
  // Inside: a curved wall of entries (one of them the coating lab), the selected one lit.
  out.push(`<g class="da-wall">`);
  for (let i = -3; i <= 3; i++) {
    const a = i * 17 * Math.PI / 180, x = 120 + 66 * Math.sin(a), w = 15 * Math.cos(a);
    for (const [row, y] of [[0, 30], [1, 52]]) out.push(`  <path class="da-tile${i === 1 && row === 0 ? ' da-tile-hi' : ''}" d="M${f(x - w / 2)} ${y} h${f(w)} v17 h${f(-w)} Z"/>`);
    if (i === -1) out.push(`  <path class="da-tile-art" d="M${f(x - w / 2 + 3)} 58 h${f(w - 6)} M${f(x - w / 2 + 3)} 61 h${f(w - 6)} M${f(x - w / 2 + 3)} 64 h${f(w - 6)}"/>`);
  }
  out.push(`  <text class="da-term" x="62" y="86">PRIVATE SECTOR</text>`);
  out.push(`</g>`);
  // The lock: closed at the gate, open inside.
  out.push(`<g class="da-lock"><path class="da-shackle" d="M177.5 18 V15 A3 3 0 0 1 183.5 15 V18"/><path class="da-lockbody" d="M176 18 H185 V25 H176 Z"/></g>`);
  out.push(`<g clip-path="url(#da-clip-crt)"><path class="da-scan" d="M48 8 H192"/></g>`);
  return svg(out, 'grid');
}

const drawings = [studio, coatings, atlas, research, grid].map(draw => draw());
if (process.argv.includes('--write')) {
  const url = new URL('../index.html', import.meta.url);
  let html = readFileSync(url, 'utf8'), k = 0;
  html = html.replace(/( *)<svg class="door-art"[\s\S]*?<\/svg>/g, (m, pad) => drawings[k++].split('\n').map(l => pad + l).join('\n'));
  if (k !== drawings.length) throw new Error(`index.html has ${k} door drawings, expected ${drawings.length}`);
  writeFileSync(url, html);
  console.log(`Wrote ${k} drawings to index.html`);
} else for (const d of drawings) console.log(d + '\n');
