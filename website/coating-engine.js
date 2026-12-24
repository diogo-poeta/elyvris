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

  const VERSION = '1.3.1';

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
  // The materials whose data do not cover the whole band, and a sentence that says so. Outside its range a formula would still give a
  // number, so the pages check this before they show a result.
  const gaps = (materials, from, to) => [...new Set(materials)].filter(m => !m.covers(from, to));
  const gapText = (missing, from, to) => missing.map(m => `${m.label} has data only from ${Math.round(m.range[0])} to ${Math.round(m.range[1])} nm`).join('; ') + `. The band is ${from} to ${to} nm, so its reflectance is not calculated.`;

  const constant = (n, k = 0) => Object.freeze({ id: 'n=' + n, label: String(n), nk: () => ({ n, k }), covers: () => true, range: [0, Infinity] });

  // ---------- one wavelength ----------
  // stack: { layers: [{ material, thickness /* nm */, dn? }], substrate, ambient? }, materials resolved to objects.
  // dn is an optional change of the layer's refractive index n, used for fabrication errors.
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
    let scale = 1, m11 = [1, 0], m12 = [0, 0], m21 = [0, 0], m22 = [1, 0];
    for (const layer of stack.layers) {
      const q = layer.material.nk(nm), N = [q.n + (layer.dn || 0), -q.k];
      const { cos, eta } = admittance(N);
      const delta = mul([2 * Math.PI * layer.thickness / nm, 0], mul(N, cos));
      if (delta[1] < -300) delta[1] = -300; // nothing passes such a layer (e^-600); a larger number would overflow
      const c = ccos(delta), s = csin(delta), is = [-s[1], s[0]]; // i sin
      const a12 = div(is, eta), a21 = mul(is, eta);
      // M = M * [[c, i s / eta], [i eta s, c]]
      const n11 = add(mul(m11, c), mul(m12, a21)), n12 = add(mul(m11, a12), mul(m12, c));
      const n21 = add(mul(m21, c), mul(m22, a21)), n22 = add(mul(m21, a12), mul(m22, c));
      m11 = n11; m12 = n12; m21 = n21; m22 = n22;
      if (Math.max(Math.abs(m11[0]), Math.abs(m11[1])) > 1e100) { // several opaque layers: R depends only on ratios, and T is 0 to any precision
        for (const m of [m11, m12, m21, m22]) { m[0] *= 1e-100; m[1] *= 1e-100; }
        scale *= 1e-100;
      }
    }
    const B = add(m11, mul(m12, etaS)), C = add(m21, mul(m22, etaS));
    const e0B = mul(eta0, B), den = add(e0B, C);
    const R = abs2(div(sub(e0B, C), den));
    const T = 4 * eta0[0] * etaS[0] / abs2(den) * scale * scale;
    return { R, T, A: Math.max(0, 1 - R - T) };
  }
  function at(stack, nm, angle = 0, pol = 'avg') {
    if (pol === 'avg' && angle === 0) return solve(stack, nm, 0, 's'); // s and p are the same at normal incidence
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
  // Anti-reflection counts all light that does not enter the substrate: reflected and absorbed in the films, R + A = 1 - T.
  // Without absorption this is R. A mirror counts 1 - R, which includes both transmitted and absorbed light.
  function cost(stack, goal, nms) {
    let sum = 0;
    for (const nm of nms) {
      const { R, A } = at(stack, nm, goal.angle || 0, goal.pol || 'avg');
      sum += goal.kind === 'hr' ? (1 - R) * (1 - R) : goal.kind === 'target' ? (R - goal.target) ** 2 : R + A;
    }
    return sum / nms.length;
  }
  function meanR(stack, goal, step = 1) {
    return bandR(stack, goal, step).mean;
  }
  // Mean R in the band, and the worst R in it: the highest for an anti-reflection coating, the lowest for a mirror.
  function bandR(stack, goal, step = 1) {
    const R = spectrum(stack, { ...goal, step }).map(p => p.R);
    return { mean: R.reduce((a, r) => a + r, 0) / R.length, worst: worstOf(R, goal.kind) };
  }
  // An absorbing film can make R small without letting the light through. For an anti-reflection goal: the light lost in the films, as a
  // sentence, when it reaches 1 % anywhere in the band; otherwise an empty text. A mirror's R already counts this loss.
  function lossText(stack, goal, step = 1) {
    if (goal.kind === 'hr' || !stack.layers.length) return '';
    const s = spectrum(stack, { ...goal, step }), mean = k => s.reduce((a, p) => a + p[k], 0) / s.length, worst = Math.max(...s.map(p => p.A));
    const pc = x => (100 * x).toFixed(x < 0.0995 ? 1 : 0) + ' %';
    return worst < 0.01 ? '' : `These films absorb light: ${pc(mean('A'))} on average and up to ${pc(worst)} in the band. Low reflectance does not mean high transmission here: ${pc(mean('T'))} on average enters the substrate.`;
  }
  const worstOf = (R, kind) => kind === 'hr' ? Math.min(...R) : Math.max(...R);

  // ---------- design ----------
  // Seeded random numbers, so the same inputs give the same design.
  function rng(seed) {
    let x = (seed >>> 0) || 0x9E3779B9;
    return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; };
  }
  // Pattern search on the thicknesses: try each layer up and down, shrink the step when nothing improves.
  // Changes the layers in place; f() gives the cost of their current thicknesses.
  function descend(layers, f, { step = 16, stop = 0.05, budget = 3000, min = 0, max = 600 } = {}) {
    let best = f(), evals = 0;
    while (step > stop && evals < budget) {
      let improved = false;
      for (const layer of layers) {
        for (const dir of [1, -1]) {
          const old = layer.thickness;
          layer.thickness = Math.min(max, Math.max(min, old + dir * step));
          if (layer.thickness === old) continue;
          const c = f(); evals++;
          if (c < best - 1e-14) { best = c; improved = true; } else layer.thickness = old;
        }
      }
      if (!improved) step /= 2;
    }
    return { cost: best, evals };
  }
  // Layers thinner than minLayer (nm) are removed at the end: real deposition cannot control them well.
  function refine(stack, goal, nms, { maxThickness = 600, minThickness = 0, budget = 3000, minLayer = 0.5 } = {}) {
    const layers = stack.layers.map(l => ({ ...l }));
    const s = { ...stack, layers };
    const { evals } = descend(layers, () => cost(s, goal, nms), { budget, min: minThickness, max: maxThickness });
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
    const search = (minThickness, tries) => {
      let best = null;
      for (let i = 0; i < tries; i++) {
        // layers[0] is next to the air and is the low-index one; the list runs down to the substrate.
        const ls = [];
        for (let j = 0; j < layers; j++) {
          const m = j % 2 === 0 ? lo : (sorted.length > 2 && random() < 0.3 ? sorted[sorted.length > 3 ? 1 + Math.floor(random() * (sorted.length - 2)) : 1] : hi);
          const qw = centre / (4 * m.nk(centre).n);
          ls.push({ material: m, thickness: Math.max(minThickness, qw * (0.2 + 1.6 * random())) });
        }
        const r = refine({ ...base, layers: ls }, goal, nms, { minThickness });
        if (!best || r.cost < best.cost) best = r;
      }
      return best;
    };
    const attempt = tries => {
      let best = search(0, tries);
      // Every layer must be thick enough to deposit. Two ways to get there: drop the layers thinner than minLayer and refine
      // the rest, or search again with minLayer as a floor. Keep the better one.
      if (best.stack.layers.some(l => l.thickness < minLayer)) {
        const fewer = refine({ ...base, layers: best.stack.layers.filter(l => l.thickness >= minLayer) }, goal, nms, { minThickness: minLayer, minLayer });
        const held = search(minLayer, tries);
        best = held.cost < fewer.cost ? held : fewer;
      }
      return best;
    };
    const best = attempt(starts);
    if (goal.kind === 'hr' || best.stack.layers.length >= layers) return best;
    // Fewer layers than asked for can be right (every other film absorbs) or a sign of too few starts: search again from new ones.
    const more = attempt(starts);
    return more.cost < best.cost ? more : best;
  }
  // Does a film of this material absorb in the band? A quarter-wave film loses about pi k / n of the light: 0.1 % or more counts.
  const absorbs = (material, goal) => grid(goal.from, goal.to, 5).some(nm => { const q = material.nk(nm); return Math.PI * q.k / q.n >= 0.001; });

  // ---------- tolerance ----------
  // Three kinds of fabrication error, each normal with the given 1 sigma:
  //   spread  relative thickness error of each layer on its own (0.02 = 2 %)
  //   run     relative thickness error shared by all layers of one coating run, such as a calibration (tooling) error
  //   index   change of n, the same for every layer of one material in a run (0.01); metals keep their n
  const normal = random => () => Math.sqrt(-2 * Math.log(Math.max(random(), 1e-12))) * Math.cos(2 * Math.PI * random());
  // The random numbers for a set of simulated runs. The layer errors have their own sequence, so adding the other two leaves them unchanged.
  function errorDraws(stack, samples, seed) {
    const own = normal(rng(seed)), shared = normal(rng(Math.imul(seed, 0x9E3779B1) ^ 0x5BD1E995));
    const mats = [...new Set(stack.layers.map(l => l.material))];
    const which = stack.layers.map(l => l.material.role === 'metal' ? -1 : mats.indexOf(l.material));
    return Array.from({ length: samples }, () => {
      const layer = stack.layers.map(() => own()), run = shared(), n = mats.map(() => shared());
      return { layer, run, index: which.map(i => i < 0 ? 0 : n[i]) };
    });
  }
  const withErrors = (stack, d, { spread, run, index }) => ({ ...stack, layers: stack.layers.map((l, i) => (
    { material: l.material, thickness: Math.max(0, l.thickness * (1 + spread * d.layer[i] + run * d.run)), dn: index * d.index[i] })) });
  // Returns the spread of the spectrum (10th, 50th, 90th percentile of R per wavelength), of the mean R and of the worst R in the band.
  function tolerance(stack, goal, { spread = 0.02, run = 0, index = 0, samples = 200, seed = 7, step = 2 } = {}) {
    const nms = grid(goal.from, goal.to, step);
    const curves = [], means = [], worsts = [];
    for (const d of errorDraws(stack, samples, seed)) {
      const s = withErrors(stack, d, { spread, run, index });
      const R = nms.map(nm => at(s, nm, goal.angle || 0, goal.pol || 'avg').R);
      curves.push(R); means.push(R.reduce((a, b) => a + b, 0) / R.length); worsts.push(worstOf(R, goal.kind));
    }
    const pct = (arr, p) => { const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
    const three = arr => ({ p10: pct(arr, 0.1), p50: pct(arr, 0.5), p90: pct(arr, 0.9) });
    const band = nms.map((nm, j) => ({ nm, ...three(curves.map(c => c[j])) }));
    return { band, means, worsts, ...three(means), worst: three(worsts), spread, run, index, samples };
  }

  // How often a simulated run meets a spec on the mean reflectance in the band.
  // Anti-reflection: mean R at most spec. Mirror: mean R at least spec.
  function passRate(means, spec, kind) {
    return means.filter(m => kind === 'hr' ? m >= spec : m <= spec).length / means.length;
  }

  // The same for a specification with two limits, spec = { mean, worst }: a run passes when it meets both. A limit left out is not tested.
  function yieldOf(t, spec, kind) {
    const ok = (x, limit) => limit == null || (kind === 'hr' ? x >= limit : x <= limit);
    return t.means.filter((m, i) => ok(m, spec.mean) && ok(t.worsts[i], spec.worst)).length / t.means.length;
  }

  // The largest thickness error (1 sigma, relative) at which a share `yieldTarget` of runs still meets the spec.
  // Bisection on the spread with the same random draws each time, so the answer is reproducible.
  // Returns 0 when the spec is missed even with perfect layers, and `hi` when it holds even at `hi`.
  // spec: a limit on the mean R, or { mean, worst }. run and index are errors that stay fixed while the layer error grows.
  function maxSpread(stack, goal, spec, { yieldTarget = 0.9, run = 0, index = 0, samples = 200, seed = 7, step = 2, lo = 0.0005, hi = 0.2, iterations = 9 } = {}) {
    const limits = typeof spec === 'number' ? { mean: spec } : spec;
    const ok = spread => yieldOf(tolerance(stack, goal, { spread, run, index, samples, seed, step }), limits, goal.kind) >= yieldTarget;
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

  // ---------- design for yield ----------
  // Change the thicknesses so that as many simulated runs as possible meet spec = { mean, worst } with the given errors.
  // Materials, their order and the number of layers stay as they are. Several starting points (the design itself, and random
  // ones brought to a low mean R) are ranked by their yield, and the best few are improved with a pattern search.
  // Yield itself moves in steps, so the search lowers a smooth stand-in: how close each run comes to its limits, averaged over
  // the runs. The search uses its own random errors (seed); measure the result with others, as tolerance() does by default.
  function designForYield(stack, goal, spec, { spread = 0.02, run = 0, index = 0, minLayer = 5, maxLayer = 600, starts = 8, keep = 3, samples = 64, seed = 1001 } = {}) {
    const memo = new Map(); // indices are looked up many times at the same few wavelengths
    const cached = m => { if (!memo.has(m)) { const seen = new Map(); memo.set(m, { ...m, nk: nm => { let q = seen.get(nm); if (!q) seen.set(nm, q = m.nk(nm)); return q; } }); } return memo.get(m); };
    const films = stack.layers.map(l => l.material), base = { ...stack, substrate: cached(stack.substrate) };
    const floor = stack.layers.map(l => l.material.role === 'metal' ? 0 : minLayer);
    const make = ts => ts.map((t, i) => ({ material: cached(films[i]), thickness: Math.max(floor[i], t) }));
    const nms = grid(goal.from, goal.to, Math.max(1, (goal.to - goal.from) / 40)), errors = { spread, run, index };
    const draws = errorDraws(stack, samples, seed), hr = goal.kind === 'hr';
    const used = (x, limit) => limit == null ? 0 : hr ? (1 - x) / Math.max(1e-9, 1 - limit) : x / Math.max(1e-9, limit); // 1 = exactly at the limit
    const miss = layers => {
      let sum = 0;
      for (const d of draws) {
        const s = withErrors({ ...base, layers }, d, errors);
        let total = 0, worst = hr ? 1 : 0;
        for (const nm of nms) { const { R } = at(s, nm, goal.angle || 0, goal.pol || 'avg'); total += R; if (hr ? R < worst : R > worst) worst = R; }
        const y = 12 * (Math.max(used(total / nms.length, spec.mean), used(worst, spec.worst)) - 1);
        sum += y > 30 ? y : Math.log1p(Math.exp(y));
      }
      return sum / draws.length;
    };
    const random = rng(seed), centre = (goal.from + goal.to) / 2, coarse = grid(goal.from, goal.to, Math.max(5, (goal.to - goal.from) / 40));
    const metal = i => films[i].role === 'metal'; // metal films keep their thickness: a thicker one absorbs, it does not tune the interference
    const tune = (layers, f, opt) => descend(layers.filter((_, i) => !metal(i)), f, { min: minLayer, max: maxLayer, ...opt });
    const tries = [make(stack.layers.map(l => l.thickness))];
    for (let i = 1; i < starts; i++) {
      const layers = make(stack.layers.map((l, j) => metal(j) ? l.thickness : centre / (4 * films[j].nk(centre).n) * (0.2 + 1.6 * random())));
      tune(layers, () => cost({ ...base, layers }, goal, coarse), { stop: 0.5, budget: 1500 });
      tries.push(layers);
    }
    const ranked = tries.map(layers => ({ layers, miss: miss(layers) })).sort((a, b) => a.miss - b.miss);
    const chosen = [];
    for (const c of ranked) if (chosen.length < keep && !chosen.some(o => o.layers.every((l, i) => Math.abs(l.thickness - c.layers[i].thickness) < 3))) chosen.push(c);
    let best = null;
    for (const c of chosen) {
      const left = tune(c.layers, () => miss(c.layers), { step: 8, stop: 0.2, budget: 600 }).cost;
      const s = { ...stack, layers: c.layers.map((l, i) => ({ material: films[i], thickness: metal(i) ? stack.layers[i].thickness : Math.round(l.thickness * 10) / 10 })) };
      const pass = yieldOf(tolerance(s, goal, { ...errors, samples: 600, seed: seed + 1, step: 4 }), spec, goal.kind); // fresh errors choose between the finalists
      if (!best || pass > best.pass || (pass === best.pass && left < best.left)) best = { pass, left, stack: s };
    }
    return best.stack;
  }

  return Object.freeze({ VERSION, library, makeMaterial, gaps, gapText, constant, AIR, at, solve, spectrum, grid, cost, meanR, bandR, lossText, absorbs, refine, design, designForYield, tolerance, passRate, yieldOf, maxSpread, layerImpact, rng,
    _complex: { add, sub, mul, div, abs2, csqrt, ccos, csin } });
});
