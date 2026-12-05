// Elyvris Coating designer engine: thin-film optics with real, dispersive, absorbing materials.
// Characteristic-matrix method (H. A. Macleod, Thin-Film Optical Filters, ch. 2), complex index N = n - ik,
// oblique incidence, s and p polarisation. One coherent stack on a semi-infinite, non-absorbing substrate
// (the back face of the substrate is not included). Runs the same in the browser and in Node (tests).
(function expose(root, build) {
  'use strict';
  const engine = build();
  if (typeof module === 'object' && module.exports) module.exports = engine;
  else root.CoatingEngine = engine;
})(globalThis, function build() {
  'use strict';

  const VERSION = '1.2.0';

  // ---------- complex numbers as [re, im] ----------
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  const div = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
  const abs2 = a => a[0] * a[0] + a[1] * a[1];
  // Principal square root, written to avoid cancellation when the imaginary part is tiny (weak absorption).
  function csqrt(a) {
    if (a[0] === 0 && a[1] === 0) return [0, 0];
    const r = Math.hypot(a[0], a[1]);
    if (a[0] >= 0) { const re = Math.sqrt((r + a[0]) / 2); return [re, a[1] / (2 * re)]; }
    const im = Math.sqrt((r - a[0]) / 2) * (a[1] < 0 ? -1 : 1);
    return [a[1] / (2 * im), im];
  }
  const ccos = a => [Math.cos(a[0]) * Math.cosh(a[1]), -Math.sin(a[0]) * Math.sinh(a[1])];
  const csin = a => [Math.sin(a[0]) * Math.cosh(a[1]), Math.cos(a[0]) * Math.sinh(a[1])];

  // ---------- materials ----------
  // A material record comes from coating-materials.json. nk(nm) gives { n, k } (k >= 0 means absorption).
  function interp(rows, x) {
    if (x <= rows[0][0]) return rows[0][1];
    if (x >= rows[rows.length - 1][0]) return rows[rows.length - 1][1];
    let lo = 0, hi = rows.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (rows[mid][0] <= x) lo = mid; else hi = mid; }
    const [x0, y0] = rows[lo], [x1, y1] = rows[hi];
    return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  function formula(f, nm) {
    const L = nm / 1000, L2 = L * L, c = f.c;
    if (f.formula === 1 || f.formula === 2) {
      let s = 1 + c[0];
      for (let i = 1; i + 1 < c.length; i += 2) s += c[i] * L2 / (L2 - (f.formula === 1 ? c[i + 1] * c[i + 1] : c[i + 1]));
      return Math.sqrt(s);
    }
    if (f.formula === 5) {
      let n = c[0];
      for (let i = 1; i + 1 < c.length; i += 2) n += c[i] * Math.pow(L, c[i + 1]);
      return n;
    }
    throw new RangeError('Unsupported formula ' + f.formula);
  }
  function makeMaterial(rec) {
    const n = rec.n.formula ? nm => formula(rec.n, nm) : nm => interp(rec.n.table, nm);
    const k = rec.k ? nm => Math.max(0, interp(rec.k.table, nm)) : () => 0;
    return Object.freeze({ ...rec, nk: nm => ({ n: n(nm), k: k(nm) }), covers: (a, b) => a >= rec.range[0] - 1e-9 && b <= rec.range[1] + 1e-9 });
  }
  function library(json) {
    const map = {};
    for (const rec of json.materials) map[rec.id] = makeMaterial(rec);
    return Object.freeze(map);
  }
  // A fixed index, for tests and for the ambient medium.
  const constant = (n, k = 0) => Object.freeze({ id: 'n=' + n, label: String(n), nk: () => ({ n, k }), covers: () => true, range: [0, Infinity] });

  // ---------- one wavelength ----------
  // stack: { layers: [{ material, thickness /* nm */ }], substrate, ambient? }, materials resolved to objects.
  // layers[0] faces the incoming light (air side); the last layer sits on the substrate.
  // Returns { R, T, A } for polarisation 's' or 'p' at angle (degrees, in the ambient medium).
  function solve(stack, nm, angle, pol) {
    const n0 = (stack.ambient || AIR).nk(nm).n;           // the ambient is taken as transparent
    const s0 = n0 * Math.sin(angle * Math.PI / 180);       // invariant n sin(theta)
    const s02 = [s0 * s0, 0];
    const admittance = N => {                              // N = n - ik
      const cos = csqrt(sub([1, 0], div(s02, mul(N, N))));
      let c = cos;
      // Choose the root whose wave decays into the medium: Im(N cos) <= 0 for N = n - ik.
      if (mul(N, c)[1] > 1e-15) c = [-c[0], -c[1]];
      return { cos: c, eta: pol === 'p' ? div(N, c) : mul(N, c) };
    };
    const eta0 = admittance([n0, 0]).eta;
    const sub_ = stack.substrate.nk(nm);
    const etaS = admittance([sub_.n, -(sub_.k || 0)]).eta; // absorbing substrates (silicon) keep their k; T is the light entering the substrate
    let m11 = [1, 0], m12 = [0, 0], m21 = [0, 0], m22 = [1, 0];
    for (const layer of stack.layers) {
      const q = layer.material.nk(nm), N = [q.n, -q.k];
      const { cos, eta } = admittance(N);
      const delta = mul([2 * Math.PI * layer.thickness / nm, 0], mul(N, cos));
      const c = ccos(delta), s = csin(delta), is = [-s[1], s[0]]; // i sin
      const a12 = div(is, eta), a21 = mul(is, eta);
      // M = M * [[c, i s / eta], [i eta s, c]]
      const n11 = add(mul(m11, c), mul(m12, a21)), n12 = add(mul(m11, a12), mul(m12, c));
      const n21 = add(mul(m21, c), mul(m22, a21)), n22 = add(mul(m21, a12), mul(m22, c));
      m11 = n11; m12 = n12; m21 = n21; m22 = n22;
    }
    const B = add(m11, mul(m12, etaS)), C = add(m21, mul(m22, etaS));
    const e0B = mul(eta0, B), den = add(e0B, C);
    const R = abs2(div(sub(e0B, C), den));
    const T = 4 * eta0[0] * etaS[0] / abs2(den);
    return { R, T, A: Math.max(0, 1 - R - T) };
  }
  function at(stack, nm, angle = 0, pol = 'avg') {
    if (pol === 'avg') {
      const s = solve(stack, nm, angle, 's'), p = solve(stack, nm, angle, 'p');
      return { R: (s.R + p.R) / 2, T: (s.T + p.T) / 2, A: (s.A + p.A) / 2 };
    }
    return solve(stack, nm, angle, pol);
  }

  const AIR = constant(1);
  function grid(from, to, step) {
    const out = [];
    for (let x = from; x <= to + 1e-9; x += step) out.push(Math.round(x * 1e6) / 1e6);
    return out;
  }
  function spectrum(stack, { from, to, step = 1, angle = 0, pol = 'avg' }) {
    return grid(from, to, step).map(nm => ({ nm, ...at(stack, nm, angle, pol) }));
  }

  // ---------- goals ----------
  // goal: { kind: 'ar' | 'hr' | 'target', from, to, angle, pol, target? (R, 0..1) }. Cost is lower = better.
  function cost(stack, goal, nms) {
    let sum = 0;
    for (const nm of nms) {
      const { R } = at(stack, nm, goal.angle || 0, goal.pol || 'avg');
      sum += goal.kind === 'hr' ? (1 - R) * (1 - R) : goal.kind === 'target' ? (R - goal.target) ** 2 : R;
    }
    return sum / nms.length;
  }
  function meanR(stack, goal, step = 1) {
    const s = spectrum(stack, { ...goal, step });
    return s.reduce((a, p) => a + p.R, 0) / s.length;
  }

  // ---------- design ----------
  // Seeded random numbers, so the same inputs give the same design.
  function rng(seed) {
    let x = (seed >>> 0) || 0x9E3779B9;
    return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; };
  }
  // Pattern search on the thicknesses: try each layer up and down, shrink the step when nothing improves.
  // Layers thinner than minLayer (nm) are removed at the end: real deposition cannot control them well.
  function refine(stack, goal, nms, { maxThickness = 600, minThickness = 0, budget = 3000, minLayer = 0.5 } = {}) {
    const layers = stack.layers.map(l => ({ ...l }));
    const s = { ...stack, layers };
    let best = cost(s, goal, nms), step = 16, evals = 0;
    while (step > 0.05 && evals < budget) {
      let improved = false;
      for (const layer of layers) {
        for (const dir of [1, -1]) {
          const old = layer.thickness;
          layer.thickness = Math.min(maxThickness, Math.max(minThickness, old + dir * step));
          if (layer.thickness === old) continue;
          const c = cost(s, goal, nms); evals++;
          if (c < best - 1e-14) { best = c; improved = true; } else layer.thickness = old;
        }
      }
      if (!improved) step /= 2;
    }
    // Layers that went to zero are removed; equal neighbours are merged.
    const out = [];
    for (const l of layers) {
      if (l.thickness < minLayer) continue;
      const last = out[out.length - 1];
      if (last && last.material === l.material) last.thickness += l.thickness; else out.push(l);
    }
    for (const l of out) l.thickness = Math.round(l.thickness * 10) / 10;
    const finalStack = { ...stack, layers: out };
    return { stack: finalStack, cost: cost(finalStack, goal, nms), evals };
  }
  // Start from alternating high and low index layers, quarter-wave at the band centre, with random spread,
  // and keep the best of several starts. materials: the chosen layer materials, highest index first.
  function design(base, goal, { materials, layers = 4, starts = 12, seed = 1, coarse = 5, minLayer = 5 } = {}) {
    const nms = grid(goal.from, goal.to, coarse);
    const centre = (goal.from + goal.to) / 2;
    const random = rng(seed);
    const sorted = [...materials].sort((a, b) => b.nk(centre).n - a.nk(centre).n);
    const hi = sorted[0], lo = sorted[sorted.length - 1];
    let best = null;
    for (let i = 0; i < starts; i++) {
      // layers[0] is next to the air and is the low-index one; the list runs down to the substrate.
      const ls = [];
      for (let j = 0; j < layers; j++) {
        const m = j % 2 === 0 ? lo : (sorted.length > 2 && random() < 0.3 ? sorted[1] : hi);
        const qw = centre / (4 * m.nk(centre).n);
        ls.push({ material: m, thickness: qw * (0.2 + 1.6 * random()) });
      }
      const r = refine({ ...base, layers: ls }, goal, nms);
      if (!best || r.cost < best.cost) best = r;
    }
    // Drop layers thinner than minLayer and refine what is left, so every layer can be deposited.
    if (best.stack.layers.some(l => l.thickness < minLayer)) {
      best = refine({ ...base, layers: best.stack.layers.filter(l => l.thickness >= minLayer) }, goal, nms, { minLayer });
    }
    return best;
  }

  // ---------- tolerance ----------
  // Each layer's thickness gets an independent relative error, Gaussian with sigma = spread (e.g. 0.02 = 2 %).
  // Returns the spread of the spectrum (10th, 50th, 90th percentile of R per wavelength) and of the mean R.
  function tolerance(stack, goal, { spread = 0.02, samples = 200, seed = 7, step = 2 } = {}) {
    const random = rng(seed);
    const gauss = () => Math.sqrt(-2 * Math.log(Math.max(random(), 1e-12))) * Math.cos(2 * Math.PI * random());
    const nms = grid(goal.from, goal.to, step);
    const curves = [], means = [];
    for (let i = 0; i < samples; i++) {
      const layers = stack.layers.map(l => ({ ...l, thickness: Math.max(0, l.thickness * (1 + spread * gauss())) }));
      const s = { ...stack, layers };
      const R = nms.map(nm => at(s, nm, goal.angle || 0, goal.pol || 'avg').R);
      curves.push(R); means.push(R.reduce((a, b) => a + b, 0) / R.length);
    }
    const pct = (arr, p) => { const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
    const band = nms.map((nm, j) => { const col = curves.map(c => c[j]); return { nm, p10: pct(col, 0.1), p50: pct(col, 0.5), p90: pct(col, 0.9) }; });
    return { band, means, p10: pct(means, 0.1), p50: pct(means, 0.5), p90: pct(means, 0.9), spread, samples };
  }

  // How often a simulated run meets a spec on the mean reflectance in the band.
  // Anti-reflection: mean R at most spec. Mirror: mean R at least spec.
  function passRate(means, spec, kind) {
    return means.filter(m => kind === 'hr' ? m >= spec : m <= spec).length / means.length;
  }

  // The largest thickness error (1 sigma, relative) at which a share `yieldTarget` of runs still meets the spec.
  // Bisection on the spread with the same random draws each time, so the answer is reproducible.
  // Returns 0 when even the design itself fails the spec, and `hi` when the spec holds even at `hi`.
  function maxSpread(stack, goal, spec, { yieldTarget = 0.9, samples = 200, seed = 7, step = 2, lo = 0.0005, hi = 0.2, iterations = 9 } = {}) {
    const ok = spread => passRate(tolerance(stack, goal, { spread, samples, seed, step }).means, spec, goal.kind) >= yieldTarget;
    if (!ok(0)) return 0;
    if (ok(hi)) return hi;
    if (!ok(lo)) return lo / 2;
    for (let i = 0; i < iterations; i++) { const mid = Math.sqrt(lo * hi); if (ok(mid)) lo = mid; else hi = mid; }
    return lo;
  }

  // What a thickness error in one layer alone does: mean R with that layer `delta` too thin and too thick.
  function layerImpact(stack, goal, { delta = 0.02, step = 2 } = {}) {
    const g = { ...goal, step };
    const mean = s => { const sp = spectrum(s, g); return sp.reduce((a, p) => a + p.R, 0) / sp.length; };
    return stack.layers.map((_, i) => {
      const shift = f => ({ ...stack, layers: stack.layers.map((l, j) => j === i ? { ...l, thickness: l.thickness * f } : l) });
      return { thinner: mean(shift(1 - delta)), thicker: mean(shift(1 + delta)) };
    });
  }

  return Object.freeze({ VERSION, library, makeMaterial, constant, AIR, at, solve, spectrum, grid, cost, meanR, refine, design, tolerance, passRate, maxSpread, layerImpact, rng,
    _complex: { add, sub, mul, div, abs2, csqrt, ccos, csin } });
});
