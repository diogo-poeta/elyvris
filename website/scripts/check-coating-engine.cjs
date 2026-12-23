// Checks for the Coating designer engine (website/coating-engine.js). Run: node --test website/scripts/check-coating-engine.cjs
const assert = require('node:assert/strict');
const test = require('node:test');
const E = require('../coating-engine.js');
const data = require('../coating-materials.json');
const gridOptics = require('../grid-optics.js');
const reference = require('./fixtures/coating-reference.json');

const lib = E.library(data);
const close = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} (tolerance ${tol})`);
const stackOf = (layers, substrate) => ({ layers: layers.map(([m, d]) => ({ material: typeof m === 'string' ? lib[m] : m, thickness: d })), substrate });

test('matches the independent Rouard reference (240 cases: absorbing layers and metals, absorbing substrates, 0 to 75 degrees, s and p)', () => {
  assert.equal(reference.cases.length, 240);
  for (const c of reference.cases) {
    const r = E.solve(stackOf(c.layers, lib[c.substrate]), c.nm, c.angle, c.pol);
    close(r.R, c.R, 1e-12, `R at ${c.nm} nm, ${c.angle} deg, ${c.pol}`);
    close(r.T, c.T, 1e-12, `T at ${c.nm} nm, ${c.angle} deg, ${c.pol}`);
  }
});

test('bare substrate at normal incidence gives the Fresnel reflectance', () => {
  for (const n of [1.38, 1.52, 2.35, 4]) {
    const r = E.at({ layers: [], substrate: E.constant(n) }, 550);
    close(r.R, ((1 - n) / (1 + n)) ** 2, 1e-15, `n = ${n}`);
    close(r.R + r.T, 1, 1e-15, `energy, n = ${n}`);
  }
});

test('p-polarised light at the Brewster angle is not reflected', () => {
  const n = 1.52, angle = Math.atan(n) * 180 / Math.PI;
  assert.ok(E.solve({ layers: [], substrate: E.constant(n) }, 633, angle, 'p').R < 1e-28);
  assert.ok(E.solve({ layers: [], substrate: E.constant(n) }, 633, angle, 's').R > 0.1);
});

test('an ideal quarter-wave layer with n = sqrt(n_s) removes reflection at its design wavelength', () => {
  const ns = 1.52, nl = Math.sqrt(ns), l0 = 550;
  const s = { layers: [{ material: E.constant(nl), thickness: l0 / (4 * nl) }], substrate: E.constant(ns) };
  assert.ok(E.at(s, l0).R < 1e-28);
  assert.ok(E.at(s, 450).R > 1e-4);
});

test('lossless stacks conserve energy at any angle and polarisation', () => {
  const random = E.rng(11);
  const ns = [1.38, 1.46, 1.63, 2.35].map(n => E.constant(n));
  for (let i = 0; i < 200; i++) {
    const layers = Array.from({ length: Math.floor(random() * 9) }, () => [ns[Math.floor(random() * 4)], random() * 400]);
    const angle = random() * 85, pol = random() < 0.5 ? 's' : 'p';
    const r = E.solve(stackOf(layers, E.constant(1.52)), 350 + random() * 900, angle, pol);
    close(r.R + r.T, 1, 1e-12, 'R + T');
    assert.ok(r.R >= 0 && r.T >= 0);
  }
});

test('agrees with the Grid coating engine for its constant indices at normal incidence', () => {
  const random = E.rng(5);
  const keys = Object.keys(gridOptics.MATERIALS);
  for (let i = 0; i < 200; i++) {
    const layers = Array.from({ length: Math.floor(random() * 9) }, () => ({ material: keys[Math.floor(random() * 4)], thickness: random() * 400 }));
    const nm = 380 + random() * 700;
    const mine = E.at({ layers: layers.map(l => ({ material: E.constant(gridOptics.MATERIALS[l.material].index), thickness: l.thickness })), substrate: E.constant(gridOptics.SUBSTRATE_INDEX) }, nm);
    close(mine.R, gridOptics.reflectance(layers, nm), 1e-12, 'R');
  }
});

test('the material data carry references and give the catalogue indices of the substrates', () => {
  for (const m of Object.values(lib)) {
    assert.ok(m.reference && m.source && m.note, `${m.id} has its source`);
    for (let nm = m.range[0]; nm <= m.range[1]; nm += 25) {
      const { n, k } = m.nk(nm);
      // Dielectrics: 1 < n < 4 and small k. Metals: large k. Silicon: n up to about 7 and k up to about 5 in the UV.
      const ok = m.role === 'metal' ? n > 0 && n < 6 && k > 0.2 && k < 20
        : m.id === 'Si' ? n > 1 && n < 7.5 && k >= 0 && k < 6
        : n > 1 && n < 4 && k >= 0 && k < 2;
      assert.ok(Number.isFinite(n) && Number.isFinite(k) && ok, `${m.id} at ${nm} nm: ${n}, ${k}`);
    }
  }
  close(lib.NBK7.nk(587.56).n, 1.5168, 5e-5, 'N-BK7 nd (SCHOTT catalogue)');
  close(lib.FusedSilica.nk(587.56).n, 1.4585, 5e-5, 'fused silica nd (Malitson)');
  close(lib.Si.nk(633).n, 3.88, 0.02, 'silicon n at 633 nm');
  close(lib.CaF2.nk(587.56).n, 1.4338, 5e-4, 'CaF2 nd');
  close(lib.Sapphire.nk(587.56).n, 1.768, 1e-3, 'sapphire no at nd');
});

test('designing an anti-reflection coating beats bare glass and is reproducible', () => {
  const goal = { kind: 'ar', from: 420, to: 680, angle: 0, pol: 'avg' };
  const base = { layers: [], substrate: lib.NBK7 };
  const bare = E.meanR(base, goal, 5);
  const opts = { materials: [lib.MgF2, lib.Ta2O5], layers: 4, starts: 4, seed: 3 };
  const a = E.design(base, goal, opts), b = E.design(base, goal, opts);
  const mean = E.meanR(a.stack, goal, 5);
  assert.ok(mean < bare / 4, `mean R ${mean} against bare ${bare}`);
  assert.ok(a.stack.layers.every(l => l.thickness >= 5), 'every layer is at least 5 nm, so it can be deposited');
  assert.deepEqual(a.stack.layers.map(l => [l.material.id, l.thickness]), b.stack.layers.map(l => [l.material.id, l.thickness]));
});

test('tolerance with no error reproduces the nominal spectrum; errors widen it', () => {
  const goal = { kind: 'ar', from: 420, to: 680 };
  const s = stackOf([['Ta2O5', 15], ['MgF2', 30], ['Ta2O5', 60], ['MgF2', 95]], lib.NBK7);
  const zero = E.tolerance(s, goal, { spread: 0, samples: 5 });
  for (const p of zero.band) { close(p.p10, p.p90, 1e-15, 'no spread'); close(p.p50, E.at(s, p.nm).R, 1e-15, 'nominal'); }
  const wide = E.tolerance(s, goal, { spread: 0.05, samples: 100 });
  assert.ok(wide.p90 > wide.p10);
});

test('yield and the largest tolerable thickness error are consistent', () => {
  const goal = { kind: 'ar', from: 420, to: 680 };
  const s = stackOf([['MgF2', 94.6], ['Ta2O5', 127.8], ['MgF2', 33.1], ['Ta2O5', 14.3]], lib.NBK7);
  const nominal = E.meanR(s, goal, 2);
  assert.equal(E.passRate([0.001, 0.002, 0.003, 0.004], 0.0025, 'ar'), 0.5);
  assert.equal(E.passRate([0.98, 0.99, 0.995], 0.99, 'hr'), 2 / 3);
  // A spec the design itself misses gives 0; a loose spec allows larger errors than a tight one.
  assert.equal(E.maxSpread(s, goal, nominal * 0.5, { samples: 60 }), 0);
  const tight = E.maxSpread(s, goal, 0.002, { samples: 100 }), loose = E.maxSpread(s, goal, 0.005, { samples: 100 });
  assert.ok(tight > 0.001 && tight < loose && loose < 0.2, `tight ${tight}, loose ${loose}`);
  // At the returned error, at least 90 % of runs pass; at 1.2 times it, fewer do.
  const pass = spread => E.passRate(E.tolerance(s, goal, { spread, samples: 100 }).means, 0.002, 'ar');
  assert.ok(pass(tight) >= 0.9 && pass(tight * 1.2) < 0.9);
});

test('single-layer errors: no error reproduces the design; the result moves away from an optimum either way', () => {
  const goal = { kind: 'ar', from: 420, to: 680, angle: 0, pol: 'avg' };
  const d = E.design({ layers: [], substrate: lib.NBK7 }, goal, { materials: [lib.MgF2, lib.Ta2O5], layers: 4, starts: 4, seed: 3 }).stack;
  const nominal = E.meanR(d, goal, 2);
  for (const x of E.layerImpact(d, goal, { delta: 0 })) { close(x.thinner, nominal, 1e-15, 'thinner'); close(x.thicker, nominal, 1e-15, 'thicker'); }
  for (const x of E.layerImpact(d, goal, { delta: 0.02 })) assert.ok(Math.max(x.thinner, x.thicker) >= nominal - 1e-9);
});

// ---------- fabrication errors and design for yield ----------
const AR4 = () => stackOf([['MgF2', 94.6], ['Ta2O5', 127.8], ['MgF2', 33.1], ['Ta2O5', 14.3]], lib.NBK7);
const VIS = { kind: 'ar', from: 420, to: 680, angle: 0, pol: 'avg' };

test('links made before version 1.3 keep their numbers: layer errors alone give the values of version 1.2', () => {
  const t = E.tolerance(AR4(), VIS, { spread: 0.02, samples: 300 });
  close(t.p10, 0.001044782442492459, 1e-14, 'p10'); close(t.p50, 0.001246608078759929, 1e-14, 'p50'); close(t.p90, 0.001835040964805646, 1e-14, 'p90');
  close(E.maxSpread(AR4(), VIS, 0.002, { samples: 100 }), 0.022160833592392976, 1e-14, 'largest error');
});

test('fabrication errors match the independent NumPy simulation within the statistics of the runs', () => {
  const ref = require('./fixtures/coating-tolerance-reference.json'), samples = 2000;
  assert.equal(ref.cases.length, 5);
  for (const c of ref.cases) {
    const goal = { kind: c.kind, from: c.from, to: c.to, angle: c.angle, pol: 'avg' }, name = `${c.kind} ${c.spread} ${c.run} ${c.index}`;
    const t = E.tolerance(stackOf(c.layers, lib[c.substrate]), goal, { spread: c.spread, run: c.run, index: c.index, samples, step: ref.step_nm });
    const p = c.result.pass, se = Math.sqrt(p * (1 - p) * (1 / samples + 1 / ref.runs));
    close(E.yieldOf(t, c.spec, c.kind), p, 4 * se, `${name}: share in specification`);
    // Percentiles: compare ranks, which do not depend on the shape of the distribution.
    [0.1, 0.5, 0.9].forEach((q, i) => {
      const tol = 4 * Math.sqrt(q * (1 - q) * (1 / samples + 1 / ref.runs));
      close(t.means.filter(x => x <= c.result.mean[i]).length / samples, q, tol, `${name}: mean R, rank ${q}`);
      close(t.worsts.filter(x => x <= c.result.worst[i]).length / samples, q, tol, `${name}: worst R, rank ${q}`);
    });
  }
});

test('an error of the whole run shifts the spectrum: layers f times thicker at f times the wavelength reflect the same', () => {
  const make = f => ({ layers: [[1.38, 95], [2.1, 128], [1.38, 33], [2.1, 14]].map(([n, d]) => ({ material: E.constant(n), thickness: d * f })), substrate: E.constant(1.52) });
  for (const f of [0.95, 1.02, 1.1]) for (const nm of [430, 550, 670]) close(E.at(make(f), nm * f, 30, 'p').R, E.at(make(1), nm, 30, 'p').R, 1e-13, `f = ${f}, ${nm} nm`);
});

test('an index error changes n of the films it is given to, and never of metals', () => {
  const a = { layers: [{ material: E.constant(1.38), thickness: 95, dn: 0.02 }], substrate: lib.NBK7 }, b = { layers: [{ material: E.constant(1.40), thickness: 95 }], substrate: lib.NBK7 };
  close(E.at(a, 550, 20, 's').R, E.at(b, 550, 20, 's').R, 1e-15, 'R');
  const metal = stackOf([['Ag', 30]], lib.NBK7), t = E.tolerance(metal, VIS, { spread: 0, index: 0.05, samples: 20 });
  close(t.p10, t.p90, 1e-15, 'silver alone does not change');
});

test('a run passes only when it meets both limits', () => {
  const t = { means: [0.001, 0.001, 0.009, 0.001], worsts: [0.005, 0.02, 0.005, 0.01] };
  assert.equal(E.yieldOf(t, { mean: 0.005, worst: 0.01 }, 'ar'), 0.5);
  assert.equal(E.yieldOf(t, { mean: 0.005, worst: null }, 'ar'), 0.75);
  assert.equal(E.yieldOf({ means: [0.99, 0.99], worsts: [0.98, 0.9] }, { mean: 0.985, worst: 0.95 }, 'hr'), 0.5);
});

test('design for yield keeps more runs in specification, measured with random errors the search has not seen', () => {
  const spec = { mean: 0.005, worst: 0.01 }, errors = { spread: 0.02, run: 0.02, index: 0.02 };
  const share = s => E.yieldOf(E.tolerance(s, VIS, { ...errors, samples: 2000, seed: 4242 }), spec, 'ar');
  const made = E.designForYield(AR4(), VIS, spec, errors), before = share(AR4()), after = share(made);
  assert.ok(after > before + 0.2, `before ${before}, after ${after}`); // the GPU study found 53 % before and 82 % after
  assert.deepEqual(made.layers.map(l => l.material.id), ['MgF2', 'Ta2O5', 'MgF2', 'Ta2O5']);
  assert.ok(made.layers.every(l => l.thickness >= 5));
  assert.deepEqual(made.layers.map(l => l.thickness), E.designForYield(AR4(), VIS, spec, errors).layers.map(l => l.thickness), 'reproducible');
});

test('design for yield respects the thinnest layer and leaves metal films as they are', () => {
  const s = stackOf([['SiO2', 90], ['Ta2O5', 60], ['Ag', 40]], lib.NBK7), goal = { kind: 'hr', from: 500, to: 600, angle: 0, pol: 'avg' };
  const made = E.designForYield(s, goal, { mean: 0.95, worst: 0.94 }, { spread: 0.02, minLayer: 20, starts: 3, samples: 32 });
  assert.equal(made.layers[2].thickness, 40);
  assert.ok(made.layers.slice(0, 2).every(l => l.thickness >= 20));
});

test('the thinnest layer is respected when designing, without giving up more reflectance than needed', () => {
  const run = minLayer => E.design({ layers: [], substrate: lib.NBK7 }, VIS, { materials: [lib.MgF2, lib.Ta2O5], layers: 4, starts: 10, seed: 1, minLayer }).stack;
  const thick = run(15);
  assert.ok(thick.layers.every(l => l.thickness >= 15));
  assert.ok(E.meanR(thick, VIS) < 0.00105, 'the GPU search found 0.101 % with every layer at least 15 nm');
});
