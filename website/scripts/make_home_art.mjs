// Draws the five illustrations of the home page doors (index.html) and prints them as inline SVG.
// The Atlas and Coatings curves are computed, not drawn by hand:
//   Atlas: exact Mie scattering of a sphere, n = 3.5 (silicon-like, lossless), radius 90 nm, in air (atlas-mie.js).
//   Coatings: the designer's default four-layer anti-reflection coating on N-BK7 against bare N-BK7 (coating-engine.js).
// The motion is CSS in home.css (classes da-*): it runs on its own and changes on hover.
// Run: node website/scripts/make_home_art.mjs --write   (replaces the five drawings in index.html)
//      node website/scripts/make_home_art.mjs           (prints them)
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { sphere } from '../atlas-mie.js';

const require = createRequire(import.meta.url);
const E = require('../coating-engine.js');
const lib = E.library(require('../coating-materials.json'));

const f = x => +x.toFixed(1);
const poly = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join(' ');
// A copy of a curve that carries a moving glint of light (pathLength 1 makes the dash a fraction of the curve).
const glint = (d, extra = '') => `<path class="da-glint${extra}" pathLength="1" d="${d}"/>`;
const svg = (body, label) => `<svg class="door-art" viewBox="0 0 240 132" aria-hidden="true" data-art="${label}">\n${body.map(s => '  ' + s).join('\n')}\n</svg>`;

// ---------- Studio: a TiO2 pillar metasurface on a silica slab, as the Studio draws it ----------
function studio() {
  const s = 10.5, cx = 128, cy = 24;
  const iso = (x, y, z) => [cx + (x - y) * 0.866 * s, cy + (x + y) * 0.5 * s - z * s];
  const face = pts => poly(pts.map(p => iso(...p))) + ' Z';
  const out = [];
  const L = 7, T = 1.4;
  out.push(`<path class="da-faint" d="${face([[-1.5, -1.5, -T], [L + 1.5, -1.5, -T], [L + 1.5, L + 1.5, -T], [-1.5, L + 1.5, -T]])}"/>`);
  out.push(`<path class="da-slab-side" d="${face([[L, 0, 0], [L, L, 0], [L, L, -T], [L, 0, -T]])}"/>`);
  out.push(`<path class="da-slab-side da-dark" d="${face([[0, L, 0], [L, L, 0], [L, L, -T], [0, L, -T]])}"/>`);
  out.push(`<path class="da-slab" d="${face([[0, 0, 0], [L, 0, 0], [L, L, 0], [0, L, 0]])}"/>`);
  const w = 0.8, h = 1.1, at = [1.6, 3.5, 5.4];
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
  // Axes, as in the Studio viewport corner.
  const o = [26, 108];
  out.push(`<path class="da-axis" d="M${o[0]} ${o[1]} V${o[1] - 16} M${o[0]} ${o[1]} L${o[0] + 12} ${o[1] + 6} M${o[0]} ${o[1]} L${o[0] - 11} ${o[1] + 6}"/>`);
  out.push(`<text class="da-text" x="${o[0] + 3}" y="${o[1] - 14}">z</text><text class="da-text" x="${o[0] + 13}" y="${o[1] + 11}">x</text><text class="da-text" x="${o[0] - 18}" y="${o[1] + 11}">y</text>`);
  const hit = iso(3.5, 3.5, h);
  out.push(`<path class="da-beam" d="M4 16 L${f(hit[0])} ${f(hit[1])} L236 14"/>`);
  // Where the light lands: rings spread over the surface (flattened, as the surface is seen at an angle).
  for (const n of [0, 1]) out.push(`<ellipse class="da-ring${n ? ' da-late' : ''}" cx="${f(hit[0])}" cy="${f(hit[1])}" rx="7" ry="4"/>`);
  out.push(`<circle class="da-spark" cx="${f(hit[0])}" cy="${f(hit[1])}" r="1.8"/>`);
  return svg(out, 'studio');
}

// ---------- Coatings: the layer stack and its computed reflectance ----------
function coatings() {
  const out = [];
  const layers = [['MgF2', 94.6], ['Ta2O5', 127.8], ['MgF2', 33.1], ['Ta2O5', 14.3]];
  // Stack cross-section, light from the top. Heights follow the physical thicknesses (thin layers kept visible).
  const x0 = 14, x1 = 100, top = 46, k = 0.16;
  let y = top;
  layers.forEach(([m, t], i) => {
    const hgt = Math.max(3, t * k);
    // On hover the layers lift apart, the top one most, to show the stack.
    out.push(`<path class="da-L ${m === 'Ta2O5' ? 'da-hi' : 'da-lo'}" style="--i:${layers.length - i}" d="M${x0} ${f(y)} H${x1} V${f(y + hgt)} H${x0} Z"/>`);
    y += hgt;
  });
  out.push(`<path class="da-glass" d="M${x0} ${f(y)} H${x1} V122 H${x0} Z"/>`);
  out.push(`<text class="da-text" x="${x0}" y="${top - 13}">MgF₂ / Ta₂O₅</text>`);  // clear of the layers when they lift apart
  out.push(`<text class="da-text" x="${x0 + 4}" y="117">N-BK7</text>`);
  // Light in, almost nothing reflected, the rest through.
  out.push(`<path class="da-beam" d="M70 4 L90 ${top} L96 122"/>`);
  out.push(`<path class="da-faint da-dash da-reflect" d="M90 ${top} L108 10"/>`);
  // Reflectance against wavelength: bare glass and the coating.
  const X0 = 124, X1 = 232, Y0 = 28, Y1 = 110, l0 = 400, l1 = 760, rMax = 0.055;
  const X = l => X0 + (l - l0) / (l1 - l0) * (X1 - X0), Y = r => Y1 - Math.min(r, rMax) / rMax * (Y1 - Y0);
  const stack = { layers: layers.map(([m, t]) => ({ material: lib[m], thickness: t })), substrate: lib.NBK7 };
  const d = E.spectrum(stack, { from: l0, to: l1, step: 4 }), b = E.spectrum({ layers: [], substrate: lib.NBK7 }, { from: l0, to: l1, step: 4 });
  out.push(`<path class="da-band" d="M${f(X(420))} ${Y0} H${f(X(680))} V${Y1} H${f(X(420))} Z"/>`);
  out.push(`<path class="da-faint" d="M${X0} ${Y0 - 4} V${Y1} H${X1}"/>`);
  out.push(`<path class="da-form da-dash" d="${poly(b.map(p => [X(p.nm), Y(p.R)]))}"/>`);
  const curve = poly(d.map(p => [X(p.nm), Y(p.R)]));
  out.push(`<path class="da-curve" d="${curve}"/>`);
  out.push(glint(curve));
  out.push(`<text class="da-text" x="${X0 + 4}" y="${Y0 - 6}">R</text><text class="da-text" x="${X1}" y="${Y1 + 11}" text-anchor="end">λ</text>`);
  out.push(`<text class="da-text" x="${X1}" y="${f(Y(b[0].R) - 5)}" text-anchor="end">bare glass</text>`);
  return svg(out, 'coatings');
}

// ---------- Atlas: a sphere and its exact Mie spectrum, split into multipoles ----------
function atlas() {
  const out = [];
  const c = [50, 68], r = 25;
  out.push(`<path class="da-beam" d="M4 50 H${c[0] - 18} M4 68 H${c[0] - r} M4 86 H${c[0] - 18}"/>`);
  // Scattered waves: arcs that leave the sphere and fade (they scale about its centre).
  const R = 31, a = 50 * Math.PI / 180, arc = `M${f(c[0] + R * Math.cos(a))} ${f(c[1] - R * Math.sin(a))} A${R} ${R} 0 0 1 ${f(c[0] + R * Math.cos(a))} ${f(c[1] + R * Math.sin(a))}`;
  for (const n of [0, 1, 2]) out.push(`<path class="da-wave" style="--n:${n}" d="${arc}"/>`);
  out.push(`<circle class="da-sphere-glow" cx="${c[0]}" cy="${c[1]}" r="${r}"/>`);
  out.push(`<circle class="da-sphere" cx="${c[0]}" cy="${c[1]}" r="${r}"/>`);
  out.push(`<ellipse class="da-faint" cx="${c[0]}" cy="${c[1]}" rx="${r}" ry="8"/>`);
  out.push(`<text class="da-text" x="${c[0]}" y="${c[1] + r + 14}" text-anchor="middle">r 90 nm</text>`);
  const X0 = 112, X1 = 234, Y0 = 22, Y1 = 108, l0 = 400, l1 = 900;
  const pts = [];
  for (let l = l0; l <= l1; l += 4) { const q = sphere(l, 90, [3.5, 0], 1); pts.push({ l, tot: q.Q_sca, md: q.Q_sca_b[0], ed: q.Q_sca_a[0] }); }
  const qMax = Math.max(...pts.map(p => p.tot));
  const X = l => X0 + (l - l0) / (l1 - l0) * (X1 - X0), Y = q => Y1 - q / qMax * (Y1 - Y0);
  out.push(`<path class="da-faint" d="M${X0} ${Y0 - 4} V${Y1} H${X1}"/>`);
  const tot = poly(pts.map(p => [X(p.l), Y(p.tot)])), mdc = poly(pts.map(p => [X(p.l), Y(p.md)])), edc = poly(pts.map(p => [X(p.l), Y(p.ed)]));
  out.push(`<path class="da-form" d="${tot}"/>`);
  out.push(`<path class="da-curve-v" d="${mdc}"/>`);
  out.push(`<path class="da-curve" d="${edc}"/>`);
  out.push(glint(tot, ' da-late'));
  const peak = key => pts.reduce((a, p) => (p[key] > a[key] ? p : a));
  const md = peak('md'), ed = peak('ed');
  out.push(`<text class="da-text da-v" x="${f(X(md.l) + 6)}" y="${f(Y(md.md) + 4)}">MD</text>`);
  out.push(`<text class="da-text da-a" x="${f(X(ed.l) - 6)}" y="${f(Y(ed.ed) + 4)}" text-anchor="end">ED</text>`);
  out.push(`<text class="da-text" x="${X0 + 4}" y="${Y0 - 6}">Q</text><text class="da-text" x="${X1}" y="${Y1 + 11}" text-anchor="end">λ</text>`);
  return svg(out, 'atlas');
}

// ---------- Research: an article page with a figure ----------
function research() {
  const out = [];
  out.push(`<g class="da-float da-late"><path class="da-paper da-back" d="M104 14 H170 V124 H104 Z"/></g>`);
  out.push(`<g class="da-float"><g class="da-front">`);
  out.push(`<path class="da-paper" d="M88 6 H154 V116 H88 Z"/>`);
  out.push(`<path class="da-form" d="M96 16 H140 M96 22 H128"/>`);
  out.push(`<path class="da-faint" d="M96 30 H119 M96 34 H119 M96 38 H117 M96 42 H119 M123 30 H146 M123 34 H146 M123 38 H144 M123 42 H146"/>`);
  out.push(`<path class="da-fig" d="M96 50 H146 V80 H96 Z"/>`);
  const peak = [];
  for (let i = 0; i <= 40; i++) { const x = i / 40; peak.push([98 + x * 46, 77 - 22 / (1 + ((x - 0.55) / 0.08) ** 2) - 3 * x]); }
  out.push(`<path class="da-curve da-draw" pathLength="1" d="${poly(peak)}"/>`);
  out.push(`<path class="da-faint" d="M96 88 H146 M96 92 H146 M96 96 H140 M96 100 H146 M96 104 H132"/>`);
  out.push(`<path class="da-read" d="M96 88 H146"/>`);
  out.push(`</g></g>`);
  out.push(`<path class="da-beam" d="M4 96 L88 72 M154 44 L236 24"/>`);
  return svg(out, 'research');
}

// ---------- Grid: a screen with the grid inside ----------
function grid() {
  const out = [];
  out.push(`<path class="da-screen" d="M56 8 H184 Q192 8 192 16 V92 Q192 100 184 100 H56 Q48 100 48 92 V16 Q48 8 56 8 Z"/>`);
  out.push(`<path class="da-form" d="M106 100 L100 116 H140 L134 100 M88 120 H152"/>`);
  const hz = 46, vx = 120, sx0 = 56, sx1 = 184, sy1 = 92;
  const lines = [`M${sx0} ${sy1} H${sx1}`];
  for (let i = -6; i <= 6; i++) {
    // Rays from the vanishing point, cut at the screen's sides.
    let ex = vx + i * 22, ey = sy1;
    const edge = ex < sx0 ? sx0 : ex > sx1 ? sx1 : null;
    if (edge !== null) { ey = hz + (sy1 - hz) * (edge - vx) / (ex - vx); ex = edge; }
    lines.push(`M${vx} ${hz} L${f(ex)} ${f(ey)}`);
  }
  out.push(`<path class="da-gridline" d="${lines.join(' ')}"/>`);
  // The floor runs toward the viewer: lines leave the horizon and speed up as they come closer.
  for (let n = 0; n < 6; n++) out.push(`<path class="da-run" style="--n:${n}" d="M${sx0} ${hz} H${sx1}"/>`);
  out.push(`<path class="da-curve" d="M${sx0} ${hz} H${sx1}"/>`);
  out.push(`<g class="da-sunrise"><circle class="da-halo" cx="${vx}" cy="${hz - 12}" r="9"/><circle class="da-sun" cx="${vx}" cy="${hz - 12}" r="9"/></g>`);
  out.push(`<path class="da-beam" d="M4 24 L${vx} ${hz} L236 24"/>`);
  return svg(out, 'grid');
}

const drawings = [studio, coatings, atlas, research, grid].map(draw => draw());
if (process.argv.includes('--write')) {
  const url = new URL('../index.html', import.meta.url);
  let html = readFileSync(url, 'utf8'), n = 0;
  html = html.replace(/( *)<svg class="door-art"[\s\S]*?<\/svg>/g, (m, pad) => drawings[n++].split('\n').map(l => pad + l).join('\n'));
  if (n !== drawings.length) throw new Error(`index.html has ${n} door drawings, expected ${drawings.length}`);
  writeFileSync(url, html);
  console.log(`Wrote ${n} drawings to index.html`);
} else for (const d of drawings) console.log(d + '\n');
