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

  const VERSION = '1.6.0';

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

  // at() for many versions of one stack over the same wavelengths, about ten times faster: kernel(stack, nms, angle, pol) looks the indices
  // up once and returns run(thickness, dn) -> { R, T }, two arrays over nms. thickness and dn hold one value per layer; layers of one
  // material must share their dn. The physics is that of solve(); the checks compare the two.
  function kernel(stack, nms, angle = 0, pol = 'avg') {
    const mats = [...new Set(stack.layers.map(l => l.material))], which = stack.layers.map(l => mats.indexOf(l.material)), L = which.length;
    const nk = mats.map(m => nms.map(nm => m.nk(nm))), subs = nms.map(nm => stack.substrate.nk(nm)), n0s = nms.map(nm => (stack.ambient || AIR).nk(nm).n);
    const pols = pol !== 'avg' ? [pol] : angle === 0 ? ['s'] : ['s', 'p'], sin = Math.sin(angle * Math.PI / 180);
    const q = new Float64Array(4 * (mats.length + 1)), out = [0, 0];
    // Writes N cos (0, 1) and the admittance (2, 3) of a medium n - ik at place `o`: the root whose wave decays into the medium.
    const medium = (o, n, k, s02, p) => {
      const re = n * n - k * k, im = -2 * n * k, x = re - s02;
      let a, b;
      if (im === 0) { a = x >= 0 ? Math.sqrt(x) : 0; b = x >= 0 ? 0 : -Math.sqrt(-x); }
      else { const r = Math.hypot(x, im); if (x >= 0) { a = Math.sqrt((r + x) / 2); b = im / (2 * a); } else { b = -Math.sqrt((r - x) / 2); a = im / (2 * b); } }
      q[o] = a; q[o + 1] = b;
      if (p) { const d = a * a + b * b; q[o + 2] = (re * a + im * b) / d; q[o + 3] = (im * a - re * b) / d; } else { q[o + 2] = a; q[o + 3] = b; }
    };
    const one = (w, p, thickness, dnOf) => {
      const nm = nms[w], n0 = n0s[w], s02 = (n0 * sin) ** 2, cos0 = Math.sqrt(n0 * n0 - s02), eta0 = p ? n0 * n0 / cos0 : cos0, f = 2 * Math.PI / nm, S = 4 * mats.length;
      for (let m = 0; m < mats.length; m++) medium(4 * m, nk[m][w].n + dnOf[m], nk[m][w].k || 0, s02, p);
      medium(S, subs[w].n, subs[w].k || 0, s02, p);
      const etaS = q[S + 2]; let Br = 1, Bi = 0, Cr = etaS, Ci = q[S + 3], scale = 1; // from the substrate up: [B, C] = M [B, C]
      for (let i = L - 1; i >= 0; i--) {
        const o = 4 * which[i], er = q[o + 2], ei = q[o + 3], dr = f * thickness[i] * q[o], di = Math.max(-300, f * thickness[i] * q[o + 1]);
        const cr0 = Math.cos(dr), sr0 = Math.sin(dr);
        if (q[o + 1] === 0) { // a transparent layer
          const x = sr0 / er, y = sr0 * er, b = Br * cr0 - x * Ci, bi = Bi * cr0 + x * Cr, c = Cr * cr0 - y * Bi, ci = Ci * cr0 + y * Br;
          Br = b; Bi = bi; Cr = c; Ci = ci; continue;
        }
        const ch = Math.cosh(di), sh = Math.sinh(di), cr = cr0 * ch, ci = -sr0 * sh, ir = -cr0 * sh, ii = sr0 * ch; // cos(delta) and i sin(delta)
        const d = er * er + ei * ei, ar = (ir * er + ii * ei) / d, ai = (ii * er - ir * ei) / d, gr = ir * er - ii * ei, gi = ir * ei + ii * er; // i sin / eta and i sin eta
        const b = Br * cr - Bi * ci + ar * Cr - ai * Ci, bi = Br * ci + Bi * cr + ar * Ci + ai * Cr, c = gr * Br - gi * Bi + Cr * cr - Ci * ci, c2 = gr * Bi + gi * Br + Cr * ci + Ci * cr;
        Br = b; Bi = bi; Cr = c; Ci = c2;
        if (Math.max(Math.abs(Br), Math.abs(Bi)) > 1e100) { Br *= 1e-100; Bi *= 1e-100; Cr *= 1e-100; Ci *= 1e-100; scale *= 1e-100; }
      }
      const ur = eta0 * Br - Cr, ui = eta0 * Bi - Ci, vr = eta0 * Br + Cr, vi = eta0 * Bi + Ci, den = vr * vr + vi * vi;
      out[0] = (ur * ur + ui * ui) / den; out[1] = 4 * eta0 * etaS / den * scale * scale;
    };
    return (thickness, dn = null) => {
      const R = new Float64Array(nms.length), T = new Float64Array(nms.length), dnOf = mats.map((_, m) => dn ? dn[which.indexOf(m)] : 0);
      for (let w = 0; w < nms.length; w++) { for (const p of pols) { one(w, p === 'p', thickness, dnOf); R[w] += out[0] / pols.length; T[w] += out[1] / pols.length; } }
      return { R, T };
    };
  }

  // ---------- goals ----------
  // goal: { kind: 'ar' | 'hr' | 'target', from, to, angle, pol, target? (R, 0..1) }. Cost is lower = better.
  // Anti-reflection counts all light that does not enter the substrate: reflected and absorbed in the films, R + A = 1 - T.
  // Without absorption this is R. A mirror counts 1 - R, which includes both transmitted and absorbed light.
  // Two more kinds:
  //   'split'   a beam splitter: goal.share is the wanted R (0..1). Counts (R - share)^2 + (T - (1 - share))^2, so absorbed light is an error too.
  //   'filter'  passes from..to and blocks goal.block = { from, to }. Counts the mean of 1 - T in the pass band plus the mean of T in the blocked one.
  const MAX_LAYERS = 60;
  const inPass = (goal, nm) => nm >= goal.from - 1e-6 && nm <= goal.to + 1e-6;
  // The wavelengths a goal is judged at: its band, or both bands of a filter.
  const goalGrid = (goal, step) => goal.kind === 'filter' ? [...grid(goal.from, goal.to, step), ...grid(goal.block.from, goal.block.to, step)] : grid(goal.from, goal.to, step);
  // What one wavelength adds to the cost; the weights make the sum a mean.
  function term(goal, R, T, A, pass) {
    switch (goal.kind) {
      case 'hr': return (1 - R) * (1 - R);
      case 'target': return (R - goal.target) ** 2;
      case 'split': return (R - goal.share) ** 2 + (T - 1 + goal.share) ** 2;
      case 'filter': return pass ? 1 - T : T;
      default: return R + A;
    }
  }
  function weights(goal, nms) {
    if (goal.kind !== 'filter') return nms.map(() => 1 / nms.length);
    const n = nms.filter(nm => inPass(goal, nm)).length;
    return nms.map(nm => inPass(goal, nm) ? 1 / n : 1 / (nms.length - n));
  }
  function cost(stack, goal, nms) {
    const w = goal.kind === 'filter' ? weights(goal, nms) : null;
    if (nms.length * stack.layers.length > 2000 && !stack.layers.some(l => l.dn)) { // many points: the fast way to the same number
      const { R, T } = kernel(stack, nms, goal.angle || 0, goal.pol || 'avg')(stack.layers.map(l => l.thickness)), v = w || weights(goal, nms);
      return nms.reduce((sum, nm, i) => sum + v[i] * term(goal, R[i], T[i], Math.max(0, 1 - R[i] - T[i]), w && inPass(goal, nm)), 0);
    }
    let sum = 0;
    nms.forEach((nm, i) => {
      const { R, T, A } = at(stack, nm, goal.angle || 0, goal.pol || 'avg'), t = term(goal, R, T, A, w && inPass(goal, nm));
      sum += w ? t * w[i] : t;
    });
    return w ? sum : sum / nms.length;
  }
  function meanR(stack, goal, step = 1) {
    return bandR(stack, goal, step).mean;
  }
  // Two numbers that say how well a spectrum meets a goal, from its values at nms:
  //   anti-reflection  mean R, highest R      mirror  mean R, lowest R      beam splitter  mean R, the R farthest from the wanted share
  //   filter           mean T in the pass band, highest T in the blocked band
  // For a beam splitter also the same two numbers of T, as meanT and farT.
  function judge(goal, nms, R, T) {
    if (goal.kind === 'filter') {
      let sum = 0, n = 0, leak = 0;
      nms.forEach((nm, i) => { if (inPass(goal, nm)) { sum += T[i]; n++; } else if (inBlock(goal, nm) && T[i] > leak) leak = T[i]; });
      return { mean: sum / n, worst: leak };
    }
    const mean = R.reduce((a, r) => a + r, 0) / R.length;
    if (goal.kind !== 'split') return { mean, worst: worstOf(R, goal.kind) };
    // A splitter also has to transmit its share: films that absorb can give the right R and too little T.
    const far = (X, share) => X.reduce((a, x) => Math.abs(x - share) > Math.abs(a - share) ? x : a);
    return { mean, worst: far(R, goal.share), meanT: T.reduce((a, t) => a + t, 0) / T.length, farT: far(T, 1 - goal.share) };
  }
  const inBlock = (goal, nm) => nm >= goal.block.from - 1e-6 && nm <= goal.block.to + 1e-6;
  // From the shortest to the longest wavelength of a goal; for a filter this includes the gap between its bands.
  const goalSpan = goal => goal.kind === 'filter' ? { from: Math.min(goal.from, goal.block.from), to: Math.max(goal.to, goal.block.to) } : { from: goal.from, to: goal.to };
  function bandR(stack, goal, step = 1) {
    const nms = goalGrid(goal, step), { R, T } = kernel(stack, nms, goal.angle || 0, goal.pol || 'avg')(stack.layers.map(l => l.thickness), stack.layers.map(l => l.dn || 0));
    return judge(goal, nms, R, T);
  }
  // Sampling step in nm that shows the narrow features of a stack: 1 nm for few layers, finer for filters and more than 16 layers.
  const fineStep = (stack, goal) => goal.kind === 'filter' || stack.layers.length > 16 ? Math.max(0.05, Math.min(1, Math.round((goal.from + goal.to) / 40) / 100)) : 1;

  // What each goal is called and which two numbers of judge() describe it. Used by the designer and the report.
  // help: what usually brings a design that misses its specification closer. key: the quantity shown; least: whether a specification is a lower limit, for the mean and for the worst value.
  const GOALS = Object.freeze({
    ar: { name: 'Anti-reflection', title: 'Anti-reflection coating', key: 'R', mean: 'mean R', worst: 'highest R', least: [false, false] },
    hr: { name: 'Mirror', title: 'Mirror', key: 'R', mean: 'mean R', worst: 'lowest R', least: [true, true] },
    split: { name: 'Beam splitter', title: 'Beam splitter', key: 'R', mean: 'mean R', worst: 'R farthest from target', least: [false, false],
      help: 'More layers or a narrower band usually help.' },
    filter: { name: 'Edge filter', title: 'Edge filter', key: 'T', mean: 'mean T, pass band', worst: 'highest T, blocked band', least: [true, false],
      help: 'More layers or a wider gap between the two bands usually help.' },
  });
  // The goal in a design link; older links and unknown goals are read as before, as anti-reflection.
  function readGoal(s) {
    const goal = { kind: Object.hasOwn(GOALS, s.g) ? s.g : 'ar', from: +s.f || 420, to: +s.t || 680, angle: Math.min(70, Math.max(0, +s.a || 0)), pol: ['avg', 's', 'p'].includes(s.p) ? s.p : 'avg' };
    if (goal.kind === 'filter') goal.block = Array.isArray(s.b) ? { from: s.b[0], to: s.b[1] } : null;
    if (goal.kind === 'split') goal.share = s.r;
    return goal;
  }
  // Why a goal cannot be used, as a sentence; empty when it can.
  function goalProblem(goal) {
    const real = x => typeof x === 'number' && Number.isFinite(x);
    if (!(goal.to - goal.from >= 10)) return 'The band needs to be at least 10 nm wide.';
    if (goal.kind === 'split' && !(real(goal.share) && goal.share >= 0.01 && goal.share <= 0.99)) return 'The reflected share needs to be 1 to 99 %.';
    if (goal.kind === 'filter') {
      const b = goal.block;
      if (!b || !real(b.from) || !real(b.to) || b.from < 100 || b.to > 30000 || !(b.to - b.from >= 10)) return 'The blocked band needs to be at least 10 nm wide.';
      if (!(b.from - goal.to >= 5 || goal.from - b.to >= 5)) return 'Leave at least 5 nm between the pass band and the blocked band.';
    }
    return '';
  }
  // A starting specification for a design with these two numbers: about twice its losses, rounded to a usual value.
  // For a filter it stays between two pairs of limits. Never stricter than 98 % passed and 2 % leaked: twice the tiny losses of perfect layers is
  // a limit that hardly any real run meets. Never looser than 90 % passed and 10 % leaked: a weak filter should miss it, not pass a useless limit.
  // For a beam splitter the same, as distances from the wanted share: the mean within 3 to 5 points and the whole band within 7.5 to 10 points at
  // 50/50. Suppliers quote about 10 points over the visible. An uneven split changes less with the same errors, and 7.5 points would mean nothing for
  // a 5 % share, so the limits shrink with 2 sqrt(R (1 - R)): 1 at 50/50, 0.6 at 10/90. This is a simple rule of ours, not an exact law.
  function suggestSpec(goal, b) {
    const nice = [0.001, 0.002, 0.003, 0.005, 0.0075, 0.01, 0.015, 0.02, 0.03, 0.05, 0.075, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5];
    const up = x => nice.find(s => s >= 2 * x) || 0.5, off = (r, t = 1 - r) => Math.max(Math.abs(r - goal.share), Math.abs(t - 1 + goal.share));
    if (goal.kind === 'ar') return { mean: 0.005, worst: 0.01 };
    if (goal.kind === 'split') {
      const k = 2 * Math.sqrt(goal.share * (1 - goal.share)), held = (d, least, most) => nice.find(s => s >= Math.min(most * k, Math.max(least * k, 2 * d)) - 1e-9);
      return { mean: held(off(b.mean, b.meanT), 0.03, 0.05), worst: held(Math.max(off(b.worst), b.farT == null ? 0 : off(1 - b.farT)), 0.075, 0.1) };
    }
    if (goal.kind === 'filter') { const held = x => Math.min(0.1, Math.max(0.02, up(x))); return { mean: +(1 - held(1 - b.mean)).toFixed(4), worst: held(b.worst) }; }
    return { mean: +(1 - up(1 - b.mean)).toFixed(4), worst: +(1 - up(1 - b.worst)).toFixed(4) };
  }
  // The limits on the worst value as lines for the chart: [{ from, to, value }].
  function limitLines(goal, worst) {
    if (worst == null) return [];
    if (goal.kind === 'filter') return [{ ...goal.block, value: worst }];
    return (goal.kind === 'split' ? [goal.share - worst, goal.share + worst].filter(x => x > 0 && x < 1) : [worst]).map(value => ({ from: goal.from, to: goal.to, value }));
  }
  // An absorbing film can make R small without letting the light through. For an anti-reflection goal: the light lost in the films, as a
  // sentence, when it reaches 1 % anywhere in the band; otherwise an empty text. A mirror's R already counts this loss.
  function lossText(stack, goal, step = 1) {
    if (goal.kind === 'hr' || !stack.layers.length) return '';
    const s = spectrum(stack, { ...goal, step }), mean = k => s.reduce((a, p) => a + p[k], 0) / s.length, worst = Math.max(...s.map(p => p.A));
    const pc = x => (100 * x).toFixed(x < 0.0995 ? 1 : 0) + ' %';
    if (worst < 0.01) return '';
    // The k of a published film can be larger than that of a low-loss process, and a thick stack adds it up.
    const from = stack.layers.some(l => l.material.role === 'metal') || stack.layers.every(l => l.material.own) ? '' : ' The loss is calculated from published films. Films from your process can absorb less or more, and a thick stack adds this up, so use your own n and k if you have them.';
    if (goal.kind === 'split') return `These films absorb light: ${pc(mean('A'))} on average and up to ${pc(worst)} in the band. This light is neither reflected nor transmitted.${from}`;
    if (goal.kind === 'filter') return `These films absorb light in the pass band: ${pc(mean('A'))} on average and up to ${pc(worst)}.${from}`;
    return `These films absorb light: ${pc(mean('A'))} on average and up to ${pc(worst)} in the band. Low reflectance does not mean high transmission here: ${pc(mean('T'))} on average enters the substrate.${from}`;
  }
  // A tilted beam splitter treats s- and p-polarised light differently. When the two mean reflectances are more than 5 points apart and the goal is
  // for unpolarised light: a sentence that says so; otherwise an empty text.
  function polText(stack, goal, step = 1) {
    if (goal.kind !== 'split' || !goal.angle || (goal.pol || 'avg') !== 'avg') return '';
    const [s, p] = ['s', 'p'].map(pol => 100 * bandR(stack, { ...goal, pol }, step).mean);
    return Math.abs(s - p) > 5 ? `This split is for unpolarised light only: ${s.toFixed(0)} % of s-polarised and ${p.toFixed(0)} % of p-polarised light is reflected on average.` : '';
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
  // The same search, with the same trials in the same order, for stacks of transparent or weakly absorbing films. The product of the layers
  // above and the field below the layer being tried are kept, so a trial takes the same time whatever the number of layers.
  // runs and score are for designs that must survive errors: each run is the stack with its own errors, { scale: factor on every layer's
  // thickness, dn: index change of every layer }, and score(R, T) turns the spectra of all runs, one after the other, into the cost.
  // Returns null when it does not apply (metals, or numbers too large to hold); descend() is used then.
  function descendFast(stack, goal, list, { step = 16, stop = 0.05, budget = 3000, min = 0, max = 600, runs = null, score = null } = {}) {
    const nms = runs ? runs.flatMap(() => list) : list, runOf = k => runs ? runs[Math.floor(k / list.length)] : null;
    const layers = stack.layers, n = layers.length, angle = goal.angle || 0, pol = goal.pol || 'avg';
    if (!n || layers.some(l => l.material.role === 'metal' || l.dn)) return null;
    const pols = pol !== 'avg' ? [pol] : angle === 0 ? ['s'] : ['s', 'p'], np = pols.length, M = nms.length * np;
    const mats = [...new Set(layers.map(l => l.material))], which = layers.map(l => mats.indexOf(l.material));
    const er = mats.map(() => new Float64Array(M)), ei = mats.map(() => new Float64Array(M)), kr = mats.map(() => new Float64Array(M)), ki = mats.map(() => new Float64Array(M));
    const e0 = new Float64Array(M), sr = new Float64Array(M), si = new Float64Array(M);
    nms.forEach((nm, i) => pols.forEach((p, q) => {
      const j = i * np + q, n0 = (stack.ambient || AIR).nk(nm).n, s0 = n0 * Math.sin(angle * Math.PI / 180), s02 = [s0 * s0, 0];
      const medium = (m, dn = 0) => { // the same choice of root as solve()
        const x = m.nk(nm), N = [x.n + dn, -(x.k || 0)]; let c = csqrt(sub([1, 0], div(s02, mul(N, N)))); if (mul(N, c)[1] > 1e-15) c = [-c[0], -c[1]];
        return { kz: mul(N, c), eta: p === 'p' ? div(N, c) : mul(N, c) };
      };
      e0[j] = medium({ nk: () => ({ n: n0, k: 0 }) }).eta[0];
      const b = medium(stack.substrate).eta; sr[j] = b[0]; si[j] = b[1];
      mats.forEach((m, a) => { const x = medium(m, runs ? runOf(i).dn[which.indexOf(a)] : 0), f = 2 * Math.PI / nm; er[a][j] = x.eta[0]; ei[a][j] = x.eta[1]; kr[a][j] = x.kz[0] * f; ki[a][j] = x.kz[1] * f; });
    }));
    const scale = runs && layers.map((_, i) => Float64Array.from({ length: M }, (_, j) => runOf(Math.floor(j / np)).scale[i]));
    const all = score && [new Float64Array(nms.length), new Float64Array(nms.length)];
    const w = weights(goal, nms), pass = nms.map(nm => goal.kind === 'filter' && inPass(goal, nm));
    const V = Array.from({ length: n + 1 }, () => new Float64Array(4 * M)), P = new Float64Array(8 * M), o = new Float64Array(8);
    // The layer matrix [[c, i s / eta], [i eta s, c]] at point j: o = [c, i s / eta, i eta s] as real and imaginary parts.
    const matrix = (a, t, j) => {
      const x = kr[a][j] * t, y = ki[a][j] * t, cx = Math.cos(x), sx = Math.sin(x), ur = er[a][j], ui = ei[a][j];
      if (y === 0 && ui === 0) { o[0] = cx; o[1] = 0; o[2] = 0; o[3] = sx / ur; o[4] = 0; o[5] = sx * ur; return; }
      const ch = Math.cosh(y), sh = Math.sinh(y), r = -cx * sh, i = sx * ch, d = ur * ur + ui * ui; // i sin(x + iy) = r + i i
      o[0] = cx * ch; o[1] = -sx * sh; o[2] = (r * ur + i * ui) / d; o[3] = (i * ur - r * ui) / d; o[4] = r * ur - i * ui; o[5] = r * ui + i * ur;
    };
    const below = i => { // V[i] = matrix of layer i times V[i + 1]
      const v = V[i + 1], u = V[i];
      for (let j = 0; j < M; j++) {
        matrix(which[i], scale ? layers[i].thickness * scale[i][j] : layers[i].thickness, j); const q = 4 * j, a = v[q], b = v[q + 1], c = v[q + 2], d = v[q + 3];
        u[q] = o[0] * a - o[1] * b + o[2] * c - o[3] * d; u[q + 1] = o[0] * b + o[1] * a + o[2] * d + o[3] * c;
        u[q + 2] = o[4] * a - o[5] * b + o[0] * c - o[1] * d; u[q + 3] = o[4] * b + o[5] * a + o[0] * d + o[1] * c;
      }
    };
    const trial = (i, t) => {
      const v = V[i + 1], a = which[i]; let sum = 0;
      for (let k = 0; k < nms.length; k++) {
        let R = 0, T = 0;
        for (let q = 0; q < np; q++) {
          const j = k * np + q, g = 4 * j, h = 8 * j; matrix(a, scale ? t * scale[i][j] : t, j);
          const a1 = v[g], b1 = v[g + 1], c1 = v[g + 2], d1 = v[g + 3];
          const x = o[0] * a1 - o[1] * b1 + o[2] * c1 - o[3] * d1, y = o[0] * b1 + o[1] * a1 + o[2] * d1 + o[3] * c1;
          const z = o[4] * a1 - o[5] * b1 + o[0] * c1 - o[1] * d1, s = o[4] * b1 + o[5] * a1 + o[0] * d1 + o[1] * c1;
          const Br = P[h] * x - P[h + 1] * y + P[h + 2] * z - P[h + 3] * s, Bi = P[h] * y + P[h + 1] * x + P[h + 2] * s + P[h + 3] * z;
          const Cr = P[h + 4] * x - P[h + 5] * y + P[h + 6] * z - P[h + 7] * s, Ci = P[h + 4] * y + P[h + 5] * x + P[h + 6] * s + P[h + 7] * z;
          const f = e0[j], ur = f * Br - Cr, ui = f * Bi - Ci, dr = f * Br + Cr, di = f * Bi + Ci, den = dr * dr + di * di;
          R += (ur * ur + ui * ui) / den; T += 4 * f * sr[j] / den;
        }
        R /= np; T /= np;
        if (all) { all[0][k] = R; all[1][k] = T; } else sum += w[k] * term(goal, R, T, Math.max(0, 1 - R - T), pass[k]);
      }
      return all ? score(all[0], all[1]) : sum;
    };
    const down = i => { // P = P times the matrix of layer i
      for (let j = 0; j < M; j++) {
        matrix(which[i], scale ? layers[i].thickness * scale[i][j] : layers[i].thickness, j); const h = 8 * j;
        for (const r of [h, h + 4]) {
          const a = P[r], b = P[r + 1], c = P[r + 2], d = P[r + 3];
          P[r] = a * o[0] - b * o[1] + c * o[4] - d * o[5]; P[r + 1] = a * o[1] + b * o[0] + c * o[5] + d * o[4];
          P[r + 2] = a * o[2] - b * o[3] + c * o[0] - d * o[1]; P[r + 3] = a * o[3] + b * o[2] + c * o[1] + d * o[0];
        }
      }
    };
    const start = () => { for (let i = n - 1; i >= 0; i--) below(i); P.fill(0); for (let j = 0; j < M; j++) { P[8 * j] = 1; P[8 * j + 6] = 1; } };
    for (let j = 0; j < M; j++) { const q = 4 * j, v = V[n]; v[q] = 1; v[q + 1] = 0; v[q + 2] = sr[j]; v[q + 3] = si[j]; }
    start();
    let best = trial(0, layers[0].thickness), evals = 0;
    if (!Number.isFinite(best)) return null;
    while (step > stop && evals < budget) {
      let improved = false;
      for (let i = 0; i < n; i++) {
        const layer = layers[i];
        for (const dir of [1, -1]) {
          const old = layer.thickness, t = Math.min(max, Math.max(min, old + dir * step));
          if (t === old) continue;
          const c = trial(i, t); evals++;
          if (c < best - 1e-14) { best = c; improved = true; layer.thickness = t; }
        }
        down(i);
      }
      start();
      if (!improved) step /= 2;
    }
    return { cost: best, evals };
  }
  // The cost of a stack and its slope: how the cost changes with every thickness, all layers in one pass. slope(stack, goal, nms) returns
  // f(thickness, g), which fills g with d cost / d thickness (per nm) and returns the cost. With M the matrix of a layer of thickness t,
  // dM/dt = K M, K = kz [[0, i / eta], [i eta, 0]]; so the change of [B, C] needs only the product of the layers above and the field below.
  // Returns null for stacks with metal films, whose fields can grow too large to hold.
  function slope(stack, goal, nms) {
    const layers = stack.layers, n = layers.length, angle = goal.angle || 0, pol = goal.pol || 'avg';
    if (!n || layers.some(l => l.material.role === 'metal' || l.dn)) return null;
    const pols = pol !== 'avg' ? [pol] : angle === 0 ? ['s'] : ['s', 'p'], np = pols.length, mats = [...new Set(layers.map(l => l.material))], which = layers.map(l => mats.indexOf(l.material)), nm4 = 4 * mats.length;
    const M = nms.length * np, q = new Float64Array(M * nm4), e0 = new Float64Array(M), sr = new Float64Array(M), si = new Float64Array(M);
    nms.forEach((nm, i) => pols.forEach((p, a) => {
      const j = i * np + a, n0 = (stack.ambient || AIR).nk(nm).n, s0 = n0 * Math.sin(angle * Math.PI / 180), s02 = [s0 * s0, 0];
      const medium = m => { // the same choice of root as solve()
        const x = m.nk(nm), N = [x.n, -(x.k || 0)]; let c = csqrt(sub([1, 0], div(s02, mul(N, N)))); if (mul(N, c)[1] > 1e-15) c = [-c[0], -c[1]];
        return { kz: mul(N, c), eta: p === 'p' ? div(N, c) : mul(N, c) };
      };
      e0[j] = medium({ nk: () => ({ n: n0, k: 0 }) }).eta[0];
      const b = medium(stack.substrate).eta; sr[j] = b[0]; si[j] = b[1];
      mats.forEach((m, k) => { const x = medium(m), o = j * nm4 + 4 * k, f = 2 * Math.PI / nm; q[o] = x.eta[0]; q[o + 1] = x.eta[1]; q[o + 2] = x.kz[0] * f; q[o + 3] = x.kz[1] * f; });
    }));
    const w = weights(goal, nms), pass = nms.map(nm => goal.kind === 'filter' && inPass(goal, nm)), m = new Float64Array(6 * n), v = new Float64Array(4 * (n + 1)), dR = new Float64Array(n), dT = new Float64Array(n);
    return (t, g) => {
      let sum = 0; g.fill(0);
      for (let i = 0; i < nms.length; i++) {
        let R = 0, T = 0; dR.fill(0); dT.fill(0);
        for (let j = i * np; j < (i + 1) * np; j++) {
          v[4 * n] = 1; v[4 * n + 1] = 0; v[4 * n + 2] = sr[j]; v[4 * n + 3] = si[j];
          for (let l = n - 1; l >= 0; l--) { // the field below each layer; the matrices are kept in m
            const o = j * nm4 + 4 * which[l], er = q[o], ei = q[o + 1], x = q[o + 2] * t[l], y = q[o + 3] * t[l], cx = Math.cos(x), sx = Math.sin(x), h = 6 * l, u = 4 * l;
            if (y === 0 && ei === 0) { m[h] = cx; m[h + 1] = 0; m[h + 2] = 0; m[h + 3] = sx / er; m[h + 4] = 0; m[h + 5] = sx * er; }
            else {
              const ch = Math.cosh(y), sh = Math.sinh(y), r = -cx * sh, s = sx * ch, d = er * er + ei * ei;
              m[h] = cx * ch; m[h + 1] = -sx * sh; m[h + 2] = (r * er + s * ei) / d; m[h + 3] = (s * er - r * ei) / d; m[h + 4] = r * er - s * ei; m[h + 5] = r * ei + s * er;
            }
            const a = v[u + 4], b = v[u + 5], c = v[u + 6], d = v[u + 7];
            v[u] = m[h] * a - m[h + 1] * b + m[h + 2] * c - m[h + 3] * d; v[u + 1] = m[h] * b + m[h + 1] * a + m[h + 2] * d + m[h + 3] * c;
            v[u + 2] = m[h + 4] * a - m[h + 5] * b + m[h] * c - m[h + 1] * d; v[u + 3] = m[h + 4] * b + m[h + 5] * a + m[h] * d + m[h + 1] * c;
          }
          const f = e0[j], ur = f * v[0] - v[2], ui = f * v[1] - v[3], vr = f * v[0] + v[2], vi = f * v[1] + v[3], den = vr * vr + vi * vi, r = (ur * ur + ui * ui) / den, tt = 4 * f * sr[j] / den;
          R += r / np; T += tt / np;
          // The rows [f, -1] and [f, 1] times the layers above: a for the numerator u of r = u / v, b for v.
          let a0 = f, a1 = 0, a2 = -1, a3 = 0, b0 = f, b1 = 0, b2 = 1, b3 = 0;
          for (let l = 0; l < n; l++) {
            const o = j * nm4 + 4 * which[l], er = q[o], ei = q[o + 1], kr = q[o + 2], ki = q[o + 3], u = 4 * l, h = 6 * l, d = er * er + ei * ei;
            // K [B, C] = i kz [C / eta, eta B]
            const zr = (v[u + 2] * er + v[u + 3] * ei) / d, zi = (v[u + 3] * er - v[u + 2] * ei) / d, yr = er * v[u] - ei * v[u + 1], yi = er * v[u + 1] + ei * v[u];
            const x0 = -(kr * zi + ki * zr), x1 = kr * zr - ki * zi, x2 = -(kr * yi + ki * yr), x3 = kr * yr - ki * yi;
            const pr = a0 * x0 - a1 * x1 + a2 * x2 - a3 * x3, pi = a0 * x1 + a1 * x0 + a2 * x3 + a3 * x2, sr1 = b0 * x0 - b1 * x1 + b2 * x2 - b3 * x3, si1 = b0 * x1 + b1 * x0 + b2 * x3 + b3 * x2;
            const dv = 2 * (vr * sr1 + vi * si1) / den;
            dR[l] += (2 * (ur * pr + ui * pi) / den - r * dv) / np; dT[l] -= tt * dv / np;
            const c0 = m[h], c1 = m[h + 1], p0 = m[h + 2], p1 = m[h + 3], s0 = m[h + 4], s1 = m[h + 5];
            const A0 = a0 * c0 - a1 * c1 + a2 * s0 - a3 * s1, A1 = a0 * c1 + a1 * c0 + a2 * s1 + a3 * s0, A2 = a0 * p0 - a1 * p1 + a2 * c0 - a3 * c1; a3 = a0 * p1 + a1 * p0 + a2 * c1 + a3 * c0; a0 = A0; a1 = A1; a2 = A2;
            const B0 = b0 * c0 - b1 * c1 + b2 * s0 - b3 * s1, B1 = b0 * c1 + b1 * c0 + b2 * s1 + b3 * s0, B2 = b0 * p0 - b1 * p1 + b2 * c0 - b3 * c1; b3 = b0 * p1 + b1 * p0 + b2 * c1 + b3 * c0; b0 = B0; b1 = B1; b2 = B2;
          }
        }
        sum += w[i] * term(goal, R, T, Math.max(0, 1 - R - T), pass[i]);
        let byR = 0, byT = 0; // the slope of term()
        switch (goal.kind) {
          case 'hr': byR = -2 * (1 - R); break;
          case 'target': byR = 2 * (R - goal.target); break;
          case 'split': byR = 2 * (R - goal.share); byT = 2 * (T - 1 + goal.share); break;
          case 'filter': byT = pass[i] ? -1 : 1; break;
          default: byT = -1;
        }
        for (let l = 0; l < n; l++) g[l] += w[i] * (byR * dR[l] + byT * dT[l]);
      }
      return sum;
    };
  }
  // Brings all thicknesses to the nearest minimum together (BFGS, a quasi-Newton method, with every thickness kept from min to max). descend()
  // moves one layer at a time and gets stuck where two layers must change together. Changes the layers in place; returns null when slope() does not apply.
  function slide(stack, goal, nms, { min = 0, max = 600, rounds = 60, tolerance = 1e-7 } = {}) {
    const f = slope(stack, goal, nms), n = stack.layers.length; if (!f) return null;
    const hold = x => Math.min(max, Math.max(min, x));
    let t = Float64Array.from(stack.layers, l => hold(l.thickness)), g = new Float64Array(n), c = f(t, g), next = new Float64Array(n), g2 = new Float64Array(n), fresh = true, small = 0, evals = 1;
    if (!Number.isFinite(c)) return null;
    const H = new Float64Array(n * n), d = new Float64Array(n), y = new Float64Array(n), s = new Float64Array(n), Hy = new Float64Array(n);
    for (let round = 0; round < rounds; round++) {
      const free = t.map((x, i) => (x <= min && g[i] > 0) || (x >= max && g[i] < 0) ? 0 : 1);
      if (fresh) { let top = 0; for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(g[i] * free[i])); if (!(top > 0)) break; H.fill(0); for (let i = 0; i < n; i++) H[i * n + i] = 8 / top; } // the first step: 8 nm at most
      let down = 0, far = 0;
      for (let i = 0; i < n; i++) { let x = 0; if (free[i]) for (let k = 0; k < n; k++) if (free[k]) x -= H[i * n + k] * g[k]; d[i] = x; down += x * g[i]; far = Math.max(far, Math.abs(x)); }
      if (!(down < 0)) { if (fresh) break; fresh = true; continue; }
      let step = Math.min(1, 40 / far), c2 = Infinity, tries = 0;
      for (; tries < 12; tries++, step /= tries > 2 ? 4 : 2) { for (let i = 0; i < n; i++) next[i] = hold(t[i] + step * d[i]); c2 = f(next, g2); evals++; if (c2 <= c + 1e-4 * step * down) break; }
      if (tries === 12) { if (fresh) break; fresh = true; continue; }
      let sy = 0; for (let i = 0; i < n; i++) { s[i] = next[i] - t[i]; y[i] = g2[i] - g[i]; sy += s[i] * y[i]; }
      if (fresh && sy > 0) { let yy = 0; for (let i = 0; i < n; i++) yy += y[i] * y[i]; H.fill(0); for (let i = 0; i < n; i++) H[i * n + i] = sy / yy; }
      if (sy > 1e-18) {
        let yHy = 0; for (let i = 0; i < n; i++) { let x = 0; for (let k = 0; k < n; k++) x += H[i * n + k] * y[k]; Hy[i] = x; yHy += x * y[i]; }
        const u = (1 + yHy / sy) / sy; for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) H[i * n + k] += u * s[i] * s[k] - (Hy[i] * s[k] + s[i] * Hy[k]) / sy;
        fresh = false;
      } else fresh = true;
      small = c - c2 < tolerance * c ? small + 1 : 0;
      [t, next] = [next, t]; [g, g2] = [g2, g]; c = c2;
      if (small >= 3) break;
    }
    stack.layers.forEach((l, i) => { l.thickness = t[i]; });
    return { cost: c, evals };
  }
  // Layers thinner than minLayer (nm) are removed at the end: real deposition cannot control them well.
  function refine(stack, goal, nms, { maxThickness = 600, minThickness = 0, budget = 3000, minLayer = 0.5 } = {}) {
    const layers = stack.layers.map(l => ({ ...l }));
    const s = { ...stack, layers };
    const limits = { budget, min: minThickness, max: maxThickness };
    const { evals } = descendFast(s, goal, nms, limits) || descend(layers, () => cost(s, goal, nms), limits);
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
  // Many starts, each brought down with slide(); then the best few are shaken and brought down again, and a shake is kept when it helps (known as
  // basin hopping). Returns a short list of designs for design() to choose from; an empty one with metals, which slide() does not take.
  // The search ends after a fixed amount of work, not after a time, so the same inputs always give the same design.
  function explore(base, goal, { materials, layers = 4, seed = 1, minLayer = 5 } = {}) {
    if (materials.length < 2) layers = Math.min(layers, 1); // layers of one material are one layer
    if (materials.some(m => m.role === 'metal') || base.substrate.role === 'metal') return [];
    const filter = goal.kind === 'filter', reflects = filter ? goal.block : goal, centre = (reflects.from + reflects.to) / 2, fine = filter || layers > 16;
    const nms = goalGrid(goal, fine ? Math.max(1, Math.round(centre / 130)) : Math.max(1, Math.min(5, (goal.to - goal.from) / 12))), close = goalGrid(goal, fine ? centre / 600 : Math.max(0.5, Math.min(2, (goal.to - goal.from) / 40)));
    const both = (goal.pol || 'avg') === 'avg' && goal.angle ? 2 : 1, one = nms.length * both * layers, tries = Math.max(12, Math.min(100, Math.round(175000 / one)));
    let work = 0; const spent = share => work > share * 5e7; // in layers times wavelengths; 5e7 is a few seconds
    const random = rng(seed ^ 0x2F6E2B1), sorted = [...materials].sort((a, b) => b.nk(centre).n - a.nk(centre).n), lo = sorted[sorted.length - 1], sin2 = Math.sin((goal.angle || 0) * Math.PI / 180) ** 2;
    const limits = { min: minLayer, max: 600 }, copy = ls => ls.map(l => ({ ...l }));
    const lower = (ls, list, rounds) => { const r = slide({ ...base, layers: ls }, goal, list, { ...limits, rounds }); if (!r) return null; work += r.evals * list.length * both * ls.length; return { cost: r.cost, layers: ls }; };
    const start = i => {
      const first = i % 2, kind = goal.kind === 'hr' || filter ? i % 6 : 4 + i % 3, blur = 0.1 + 0.6 * random(); // kind < 2: quarter waves; 2 and 3: the same, running through the band; else anywhere
      return Array.from({ length: layers }, (_, j) => {
        const m = (j + first) % 2 === 0 ? lo : sorted[sorted.length > 2 ? Math.floor(random() * (sorted.length - 1)) : 0], x = layers > 1 ? j / (layers - 1) : 0.5;
        const nm = kind === 2 || kind === 3 ? reflects.from + (reflects.to - reflects.from) * (kind === 2 ? x : 1 - x) : centre, quarter = nm / (4 * Math.sqrt(Math.max(1, m.nk(nm).n ** 2 - sin2)));
        return { material: m, thickness: Math.max(minLayer, quarter * (kind < 4 ? 1 + blur * (2 * random() - 1) : 0.1 + (kind === 4 ? 1.8 : 2.8) * random())) };
      });
    };
    const halfWave = m => centre / (2 * Math.sqrt(Math.max(1, m.nk(centre).n ** 2 - sin2)));
    // Three kinds of shake: many thicknesses a little; one or two layers anew; one layer taken out and put inside another one.
    const shake = (ls, kind) => {
      const out = copy(ls), pick = () => Math.floor(random() * out.length), any = m => Math.max(minLayer, 1.2 * halfWave(m) * random());
      if (kind === 0) { const size = 0.05 + 0.5 * random(); for (const l of out) if (random() < 0.5) l.thickness = Math.max(minLayer, l.thickness * (1 + size * (2 * random() - 1))); return out; }
      if (kind === 1 || out.length < 4) { for (let i = random() < 0.5 ? 1 : 2; i > 0; i--) { const l = out[pick()]; l.thickness = any(l.material); } return out; }
      const i = pick(), film = out.splice(i, 1)[0].material;
      if (i > 0 && i < out.length && out[i - 1].material === out[i].material) { out[i - 1].thickness += out[i].thickness; out.splice(i, 1); }
      const j = pick(), host = out[j]; if (host.material === film || out.length + 2 > layers) { out.splice(random() < 0.5 ? 0 : out.length, 0, { material: film, thickness: any(film) }); return merged(out); }
      const x = random(); out.splice(j, 1, { ...host, thickness: Math.max(minLayer, x * host.thickness) }, { material: film, thickness: Math.max(minLayer, 0.5 * any(film)) }, { ...host, thickness: Math.max(minLayer, (1 - x) * host.thickness) });
      return out;
    };
    const merged = ls => { const out = []; for (const l of ls) { const last = out[out.length - 1]; if (last && last.material === l.material) last.thickness += l.thickness; else out.push(l); } return out; };
    // A half wave more or less changes nothing at one wavelength but does change the rest of the spectrum, and no small step gets there: try it on
    // every layer of the best design, for as long as it helps.
    const jump = r => {
      for (let i = 0, still = 0; still < r.layers.length && !spent(1); i = (i + 1) % r.layers.length, still++) for (const way of [1, -1]) {
        const t = r.layers[i].thickness + way * halfWave(r.layers[i].material); if (t < minLayer || t > limits.max) continue;
        const next = lower(copy(r.layers).map((l, k) => k === i ? { ...l, thickness: t } : l), nms, 40);
        if (next && next.cost < r.cost * (1 - 1e-4)) { r = next; still = -1; }
      }
      return r;
    };
    const found = [];
    for (let i = 0; i < tries; i++) { const r = lower(start(i), nms, 25); if (r) found.push(r); } // a short run shows which starts are worth finishing
    found.sort((a, b) => a.cost - b.cost).splice(Math.ceil(tries * 0.4));
    for (const r of found) r.cost = lower(r.layers, nms, 80).cost;
    found.sort((a, b) => a.cost - b.cost);
    const best = found.filter((r, i) => !i || r.cost > found[i - 1].cost * (1 + 1e-4)).slice(0, layers > 24 ? 2 : 4);
    best.forEach((r, k) => {
      for (let i = 0; i < tries * 0.6 && !spent(0.35 + 0.35 * (k + 1) / best.length); i++) {
        const next = lower(shake(r.layers, i % 3), nms, 60);
        if (next && next.cost < r.cost) best[k] = r = next;
      }
    });
    best.sort((a, b) => a.cost - b.cost); for (let k = 0; k < Math.min(layers > 24 ? 1 : 2, best.length); k++) best[k] = jump(best[k]);
    return best.map(r => {
      let now = lower(copy(r.layers), close, 200);
      // A film at the thinnest allowed thickness may be there only because the number of layers asks for it: leave it out when that is no worse.
      for (let i = 0; i < now.layers.length && now.layers.length > 1; i++) {
        if (now.layers[i].thickness > minLayer + 0.05) continue;
        const ls = copy(now.layers); ls.splice(i, 1);
        if (i > 0 && i < ls.length && ls[i - 1].material === ls[i].material) { ls[i - 1].thickness += ls[i].thickness; ls.splice(i, 1); }
        const less = lower(ls, close, 200); if (less && less.cost <= now.cost) { now = less; i = -1; }
      }
      return { ...base, layers: now.layers.map(l => ({ ...l, thickness: Math.round(l.thickness * 10) / 10 })) };
    });
  }
  // Start from alternating high and low index layers, quarter-wave at the band centre, with random spread,
  // and keep the best of several starts. materials: the chosen layer materials, highest index first.
  function design(base, goal, options = {}) {
    const first = steps(base, goal, options), minLayer = options.minLayer ?? 5, fine = goal.kind === 'filter' || (options.layers || 4) > 16;
    const nms = goalGrid(goal, fine ? (goal.from + goal.to) / 10000 : 1), all = [first.stack, ...explore(base, goal, options)];
    // The design found one layer at a time, brought down with all layers together, competes too: the result is never worse than it.
    const polished = first.stack.layers.map(l => ({ ...l }));
    if (polished.length && slide({ ...base, layers: polished }, goal, goalGrid(goal, fine ? (goal.from + goal.to) / 2000 : 1), { min: minLayer, rounds: 200 }) != null) all.push({ ...base, layers: polished.map(l => ({ ...l, thickness: Math.round(l.thickness * 10) / 10 })) });
    // Of the designs within 5 % of the lowest cost, the one with the best worst wavelength: a mean that is hardly better is not worth a higher peak, which costs yield.
    const ranked = all.map(stack => ({ stack, cost: cost(stack, goal, nms) })), least = Math.min(...ranked.map(r => r.cost));
    const off = r => { const w = bandR(r.stack, goal, nms[1] - nms[0]).worst; return goal.kind === 'hr' ? -w : goal.kind === 'split' ? Math.abs(w - goal.share) : w; };
    return ranked.filter(r => r.cost <= least * 1.05).map(r => ({ ...r, off: off(r) })).reduce((a, b) => b.off < a.off ? b : a);
  }
  function steps(base, goal, options) {
    const { layers = 4 } = options;
    if (goal.kind === 'filter' || goal.kind === 'hr' || layers <= 4) return search(base, goal, options);
    // With many layers the random starts rarely end in a good design. The designs with fewer layers are therefore grown to the number
    // asked for, and the best of all is kept.
    const nms = goalGrid(goal, Math.max(1, Math.round((goal.from + goal.to) / 260)));
    const found = [4, 8, 12, 16].filter(n => n < layers).concat(layers <= 16 ? layers : []).map(n => search(base, goal, { ...options, layers: n }));
    return [...found, ...found.map(r => grow(r, base, goal, { ...options, layers }))]
      .map(r => ({ stack: r.stack, cost: cost(r.stack, goal, nms) })).reduce((a, b) => b.cost < a.cost * (1 - 1e-6) ? b : a);
  }
  function search(base, goal, { materials, layers = 4, starts = 12, seed = 1, coarse = 5, minLayer = 5 } = {}) {
    const filter = goal.kind === 'filter', many = layers > 16, budget = many ? 200 * layers : 3000;
    const centre = filter ? (goal.block.from + goal.block.to) / 2 : (goal.from + goal.to) / 2;
    // Thick stacks have fine fringes, so filters and stacks of more than 16 layers are judged at closer wavelengths.
    const nms = goalGrid(goal, filter || many ? Math.max(1, Math.round(centre / 130)) : coarse);
    // A thick stack can hold a resonance narrower than that step. The best few are therefore refined and ranked on a much finer grid.
    const close = filter || many ? goalGrid(goal, centre / 1000) : null, finest = filter || many ? goalGrid(goal, centre / 5000) : null;
    const random = rng(seed);
    const sorted = [...materials].sort((a, b) => b.nk(centre).n - a.nk(centre).n);
    const hi = sorted[0], lo = sorted[sorted.length - 1];
    // Filters and thick mirrors start from quarter-wave stacks, which reflect one band and pass the next: at the centre of the band to
    // reflect, or with that wavelength running from one end of the band to the other through the stack, to cover a wide band.
    const reflects = filter ? goal.block : goal, sin2 = Math.sin((goal.angle || 0) * Math.PI / 180) ** 2;
    const middle = 2 / (1 / reflects.from + 1 / reflects.to); // the centre in frequency
    const quarterWaves = (i, minThickness) => {
      const high = sorted[(i >> 2) % Math.max(1, sorted.length - 1)], blur = 0.5 * i / starts, run = i % 4 < 2 ? 0 : 1;
      return Array.from({ length: layers }, (_, j) => {
        const m = (j + i) % 2 === 0 ? lo : high, x = layers > 1 ? j / (layers - 1) : 0.5;
        const nm = run ? reflects.from + (reflects.to - reflects.from) * x : middle;
        return { material: m, thickness: Math.max(minThickness, nm / (4 * Math.sqrt(m.nk(nm).n ** 2 - sin2)) * (1 + blur * (2 * random() - 1))) };
      });
    };
    const tryAll = (minThickness, tries) => {
      let best = null; const all = [];
      const keep = ls => { const r = refine({ ...base, layers: ls }, goal, nms, { minThickness, budget }); if (close) all.push(r); else if (!best || r.cost < best.cost) best = r; };
      for (let i = 0; i < tries; i++) {
        if (filter || (many && goal.kind === 'hr')) { keep(quarterWaves(i, minThickness)); continue; }
        // layers[0] is next to the air and is the low-index one; the list runs down to the substrate.
        const ls = [];
        for (let j = 0; j < layers; j++) {
          const m = j % 2 === 0 ? lo : (sorted.length > 2 && random() < 0.3 ? sorted[sorted.length > 3 ? 1 + Math.floor(random() * (sorted.length - 2)) : 1] : hi);
          const qw = centre / (4 * m.nk(centre).n);
          ls.push({ material: m, thickness: Math.max(minThickness, qw * (0.2 + 1.6 * random())) });
        }
        keep(ls);
      }
      if (goal.kind === 'hr' && !many) for (let i = 0; i < tries; i++) keep(quarterWaves(i, minThickness));
      return close ? finish(all, minThickness) : best;
    };
    const finish = (all, minThickness) => all.sort((a, b) => a.cost - b.cost).slice(0, 3).map(r => {
      const s = refine(r.stack, goal, close, { minThickness, budget }).stack;
      return { stack: s, cost: cost(s, goal, finest) };
    }).reduce((a, b) => b.cost < a.cost ? b : a);
    const attempt = tries => {
      let best = tryAll(0, tries);
      // Every layer must be thick enough to deposit. Two ways to get there: drop the layers thinner than minLayer and refine
      // the rest, or search again with minLayer as a floor. Keep the better one.
      if (best.stack.layers.some(l => l.thickness < minLayer)) {
        const fewer = refine({ ...base, layers: best.stack.layers.filter(l => l.thickness >= minLayer) }, goal, close || nms, { minThickness: minLayer, minLayer, budget });
        if (finest) fewer.cost = cost(fewer.stack, goal, finest);
        const held = tryAll(minLayer, tries);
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
  // More layers for a design that has a good shape already: insert a film of the thinnest allowed thickness where it lowers the cost most
  // (inside a layer, or on either face), refine, and repeat while the cost falls. Known as the needle method (Tikhonravov and co-workers).
  function grow(made, base, goal, { materials, layers, minLayer = 5 }) {
    const nms = goalGrid(goal, Math.max(1, Math.round((goal.from + goal.to) / 260))), limits = { minThickness: minLayer, minLayer, budget: 200 * layers };
    let best = refine(made.stack, goal, nms, limits);
    for (;;) {
      const now = best.stack.layers; let pick = null;
      const consider = ls => { if (ls.length > layers) return; const c = cost({ ...base, layers: ls }, goal, nms); if (!pick || c < pick.c) pick = { c, ls }; };
      for (const m of materials) {
        const thin = { material: m, thickness: minLayer };
        if (!now.length || now[0].material !== m) consider([thin, ...now]);
        if (now.length && now[now.length - 1].material !== m) consider([...now, thin]);
        now.forEach((l, i) => { if (l.material !== m && l.thickness > 2 * minLayer) for (const x of [0.25, 0.5, 0.75]) {
          consider([...now.slice(0, i), { ...l, thickness: Math.max(minLayer, l.thickness * x) }, thin, { ...l, thickness: Math.max(minLayer, l.thickness * (1 - x)) }, ...now.slice(i + 1)]);
        } });
      }
      const next = pick && refine({ ...base, layers: pick.ls }, goal, nms, limits);
      if (!next || !(next.cost < best.cost * 0.995)) return best;
      best = next;
    }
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
    { material: l.material, thickness: Math.max(0, l.thickness * (1 + spread * d.layer[i] + run * d.run)), dn: (Array.isArray(index) ? index[i] : index) * d.index[i] })) });
  // Returns the spread of the spectrum (10th, 50th, 90th percentile per wavelength of R, or of T for a filter) and of the two numbers of judge().
  function tolerance(stack, goal, { spread = 0.02, run = 0, index = 0, samples = 200, seed = 7, step = 2 } = {}) {
    // A filter is simulated over both bands and the gap between them, so its curve is complete; only the bands count.
    const filter = goal.kind === 'filter', span = goalSpan(goal);
    const nms = filter ? [...new Set([...grid(span.from, span.to, Math.max(step, Math.round((span.to - span.from) / 180))), goal.from, goal.to, goal.block.from, goal.block.to])].sort((a, b) => a - b) : grid(span.from, span.to, step);
    const curves = [], means = [], worsts = [], meanTs = [], farTs = [], calc = kernel(stack, nms, goal.angle || 0, goal.pol || 'avg');
    for (const d of errorDraws(stack, samples, seed)) {
      const s = withErrors(stack, d, { spread, run, index });
      const { R, T } = calc(s.layers.map(l => l.thickness), s.layers.map(l => l.dn)), j = judge(goal, nms, R, T);
      curves.push(filter ? T : R); means.push(j.mean); worsts.push(j.worst);
      if (goal.kind === 'split') { meanTs.push(j.meanT); farTs.push(j.farT); }
    }
    const pct = (arr, p) => { const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
    const three = arr => ({ p10: pct(arr, 0.1), p50: pct(arr, 0.5), p90: pct(arr, 0.9) });
    const band = nms.map((nm, j) => ({ nm, ...three(curves.map(c => c[j])) }));
    return { band, means, worsts, meanTs, farTs, ...three(means), worst: three(worsts), spread, run, index, samples };
  }

  // ---------- first run ----------
  // How far the index of a real film can be from the one used here (1 sigma), learnt from published coatings (coating-validation.html).
  // low, high: the RMS gap between the index that authors state for their films and our library, for films below and above n = 1.8.
  // own: the index is known, but not exactly; it also covers what the model leaves out. held: how many measured coatings lay inside a
  // 5 to 95 % range made with sizes that were chosen without their own publication. scripts/check-coating-range.cjs repeats the test.
  const INDEX_DOUBT = Object.freeze({ limit: 1.8, low: 0.04, high: 0.16, own: 0.03, held: Object.freeze({ library: Object.freeze([14, 17]), own: Object.freeze([13, 15]) }) });
  const indexDoubt = (material, nm) => material.role === 'metal' ? 0 : material.own ? INDEX_DOUBT.own : material.nk(nm).n < INDEX_DOUBT.limit ? INDEX_DOUBT.low : INDEX_DOUBT.high;
  // Where a real coating can lie when the index of its films has not been confirmed on the machine. The yield above asks another question: how
  // many runs pass when the index is right. A wrong index is the same in every run, and a calibration run removes it.
  // Returns the 5 to 95 % range of the two numbers of judge() and the share that meets the specification; null for metal films alone. A good design
  // sits near its best, where nearly every error makes it worse; so the range is widened, if needed, to hold the value without errors.
  function firstRun(stack, goal, spec, { spread = 0.02, run = 0.01, index = 0, samples = 1000, seed = 7, step = 2 } = {}) {
    const films = stack.layers.map(l => l.material), middle = (goal.from + goal.to) / 2;
    if (films.every(m => m.role === 'metal')) return null;
    const t = tolerance(stack, goal, { spread, run, index: films.map(m => m.role === 'metal' ? 0 : Math.hypot(index, indexDoubt(m, middle))), samples, seed, step });
    const exact = bandR(stack, goal, step), range = (a, x) => { const s = [...a].sort((p, q) => p - q); return [Math.min(x, s[Math.floor(0.05 * s.length)]), Math.max(x, s[Math.ceil(0.95 * s.length) - 1])]; };
    return { mean: range(t.means, exact.mean), worst: range(t.worsts, exact.worst), pass: yieldOf(t, spec, goal), samples };
  }
  // What the range is based on, in plain sentences.
  function firstRunText(stack, goal) {
    const films = stack.layers.map(l => l.material).filter(m => m.role !== 'metal'), own = films.some(m => m.own), site = films.some(m => !m.own), D = INDEX_DOUBT, say = ([a, b]) => `${a} of ${b}`;
    return [site ? `The index of a real film can differ from the library, typically by ${D.low} below n = ${D.limit} and by ${D.high} above it. In a test, ranges like this held ${say(D.held.library)} measured coatings.` : '',
      own ? `For your own index the range assumes an error of ${D.own}. ${site ? 'With' : 'In a test with'} the authors’ own index, ranges like this held ${say(D.held.own)} measured coatings.` : 'Your own n and k make the range narrower.',
      goal.kind === 'filter' || goal.kind === 'split' ? 'No filter or beam splitter was in the test.' : '',
      films.length < stack.layers.length ? 'Metal films keep their index here, so the real range is wider.' : ''].filter(Boolean).join(' ');
  }

  // How often a simulated run meets a spec on the mean reflectance in the band.
  // Anti-reflection: mean R at most spec. Mirror: mean R at least spec.
  function passRate(means, spec, kind) {
    return means.filter(m => kind === 'hr' ? m >= spec : m <= spec).length / means.length;
  }

  // Does a pair of numbers from judge() meet a specification with two limits, spec = { mean, worst }? A limit left out is not tested.
  // For a beam splitter the limits are the largest allowed distances from the wanted share, and T has to keep them too (when x has its numbers).
  function meets(goal, x, spec) {
    const { kind, share } = typeof goal === 'string' ? { kind: goal } : goal;
    const ok = (v, limit, least) => limit == null || (kind === 'split' ? Math.abs(v - share) <= limit + 1e-12 : least ? v >= limit : v <= limit);
    return ok(x.mean, spec.mean, kind === 'hr' || kind === 'filter') && ok(x.worst, spec.worst, kind === 'hr') &&
      (kind !== 'split' || x.meanT == null || (ok(1 - x.meanT, spec.mean) && ok(1 - x.farT, spec.worst)));
  }
  // What to try when a design misses its specification without any errors, as a sentence; empty when it meets it.
  function missText(goal, x, spec) {
    if (meets(goal, x, spec)) return '';
    if (goal.kind === 'split' && meets(goal, { mean: x.mean, worst: x.worst }, spec)) return 'R is within the limits, but the films absorb light and T is not. Use materials that absorb less in this band.';
    return GOALS[goal.kind].help || '';
  }
  // The share of simulated runs that meet it. goal: the goal, or its kind alone for anti-reflection and mirrors.
  function yieldOf(t, spec, goal) {
    return t.means.filter((mean, i) => meets(goal, { mean, worst: t.worsts[i], ...(t.meanTs?.length && { meanT: t.meanTs[i], farT: t.farTs[i] }) }, spec)).length / t.means.length;
  }

  // The largest thickness error (1 sigma, relative) at which a share `yieldTarget` of runs still meets the spec.
  // Bisection on the spread with the same random draws each time, so the answer is reproducible.
  // Returns 0 when the spec is missed even with perfect layers, and `hi` when it holds even at `hi`.
  // spec: a limit on the mean R, or { mean, worst }. run and index are errors that stay fixed while the layer error grows.
  function maxSpread(stack, goal, spec, { yieldTarget = 0.9, run = 0, index = 0, samples = 200, seed = 7, step = 2, lo = 0.0005, hi = 0.2, iterations = 9 } = {}) {
    const limits = typeof spec === 'number' ? { mean: spec } : spec;
    const ok = spread => yieldOf(tolerance(stack, goal, { spread, run, index, samples, seed, step }), limits, goal) >= yieldTarget;
    if (!ok(0)) return 0;
    if (ok(hi)) return hi;
    if (!ok(lo)) return lo / 2;
    for (let i = 0; i < iterations; i++) { const mid = Math.sqrt(lo * hi); if (ok(mid)) lo = mid; else hi = mid; }
    return lo;
  }

  // What a thickness error in one layer alone does: mean R (for a filter, mean T in the pass band) with that layer `delta` too thin and too thick.
  // For a filter also the highest T in the blocked band, as leakThinner and leakThicker.
  function layerImpact(stack, goal, { delta = 0.02, step = 2 } = {}) {
    const nms = goalGrid(goal, step), calc = kernel(stack, nms, goal.angle || 0, goal.pol || 'avg');
    const both = t => { const { R, T } = calc(t); return judge(goal, nms, R, T); };
    return stack.layers.map((_, i) => {
      const shift = f => stack.layers.map((l, j) => j === i ? l.thickness * f : l.thickness);
      const a = both(shift(1 - delta)), b = both(shift(1 + delta));
      return { thinner: a.mean, thicker: b.mean, ...(goal.kind === 'filter' && { leakThinner: a.worst, leakThicker: b.worst }) };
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
    const filter = goal.kind === 'filter', many = filter || films.length > 16, middle = (goal.from + goal.to) / 2;
    const nms = many ? goalGrid(goal, Math.max(1, Math.round(middle / 200))) : grid(goal.from, goal.to, Math.max(1, (goal.to - goal.from) / 40)), errors = { spread, run, index };
    const draws = errorDraws(stack, samples, seed), hr = goal.kind === 'hr';
    // How much of its limit a number uses: 1 = exactly at the limit.
    const used = (x, limit, least) => limit == null ? 0 : goal.kind === 'split' ? Math.abs(x - goal.share) / Math.max(1e-9, limit) : least ? (1 - x) / Math.max(1e-9, 1 - limit) : x / Math.max(1e-9, limit);
    const away = (R, T) => { const x = judge(goal, nms, R, T), inT = x.meanT == null ? 0 : Math.max(used(1 - x.meanT, spec.mean), used(1 - x.farT, spec.worst)), y = 12 * (Math.max(used(x.mean, spec.mean, hr || filter), used(x.worst, spec.worst, hr), inT) - 1); return y > 30 ? y : Math.log1p(Math.exp(y)); };
    const miss = layers => {
      let sum = 0;
      for (const d of draws) {
        const s = withErrors({ ...base, layers }, d, errors), p = nms.map(nm => at(s, nm, goal.angle || 0, goal.pol || 'avg'));
        sum += away(p.map(x => x.R), p.map(x => x.T));
      }
      return sum / draws.length;
    };
    const runs = draws.map(d => ({ scale: films.map((_, i) => 1 + spread * d.layer[i] + run * d.run), dn: films.map((_, i) => index * d.index[i]) }));
    const score = (R, T) => { let sum = 0; for (let i = 0, n = nms.length; i < draws.length; i++) sum += away(R.subarray(i * n, i * n + n), T.subarray(i * n, i * n + n)); return sum / draws.length; };
    const random = rng(seed), centre = middle, coarse = many ? nms : grid(goal.from, goal.to, Math.max(5, (goal.to - goal.from) / 40));
    const metal = i => films[i].role === 'metal'; // metal films keep their thickness: a thicker one absorbs, it does not tune the interference
    const tune = (layers, f, opt) => descend(layers.filter((_, i) => !metal(i)), f, { min: minLayer, max: maxLayer, ...opt });
    const fast = (layers, list, opt) => descendFast({ ...base, layers }, goal, list, { min: minLayer, max: maxLayer, ...opt });
    const tries = [make(stack.layers.map(l => l.thickness))];
    for (let i = 1; i < starts; i++) {
      // A few layers: anywhere. A filter or a thick stack: near the design, because a random one would hardly ever be good.
      const layers = make(stack.layers.map((l, j) => metal(j) ? l.thickness : many ? l.thickness * (1 + 0.5 * (random() - 0.5)) : centre / (4 * films[j].nk(centre).n) * (0.2 + 1.6 * random())));
      fast(layers, coarse, { stop: 0.5, budget: many ? 100 * films.length : 1500 }) || tune(layers, () => cost({ ...base, layers }, goal, coarse), { stop: 0.5, budget: 1500 });
      tries.push(layers);
    }
    const ranked = tries.map(layers => ({ layers, miss: miss(layers) })).sort((a, b) => a.miss - b.miss);
    const chosen = [];
    for (const c of ranked) if (chosen.length < keep && !chosen.some(o => o.layers.every((l, i) => Math.abs(l.thickness - c.layers[i].thickness) < 3))) chosen.push(c);
    let best = null;
    for (const c of chosen) {
      const how = { step: 8, stop: 0.2, budget: many ? 40 * films.length : 600 };
      const left = (fast(c.layers, nms, { ...how, runs, score }) || tune(c.layers, () => miss(c.layers), how)).cost;
      const s = { ...stack, layers: c.layers.map((l, i) => ({ material: films[i], thickness: metal(i) ? stack.layers[i].thickness : Math.round(l.thickness * 10) / 10 })) };
      const pass = yieldOf(tolerance(s, goal, { ...errors, samples: 600, seed: seed + 1, step: 4 }), spec, goal); // fresh errors choose between the finalists
      if (!best || pass > best.pass || (pass === best.pass && left < best.left)) best = { pass, left, stack: s };
    }
    return best.stack;
  }

  return Object.freeze({ VERSION, library, makeMaterial, gaps, gapText, constant, AIR, at, solve, spectrum, kernel, grid, fineStep, GOALS, readGoal, goalProblem, suggestSpec, limitLines, goalGrid, goalSpan, judge, meets, missText, MAX_LAYERS, cost, descend, descendFast, slope, slide, meanR, bandR, lossText, polText, absorbs, refine, design, designForYield, tolerance, INDEX_DOUBT, indexDoubt, firstRun, firstRunText, passRate, yieldOf, maxSpread, layerImpact, rng,
    _complex: { add, sub, mul, div, abs2, csqrt, ccos, csin } });
});
