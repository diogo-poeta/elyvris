// Checks for the Coating designer engine (website/coating-engine.js). Run: node --test website/scripts/check-coating-engine.cjs
const assert = require('node:assert/strict');
const test = require('node:test');
const E = require('../coating-engine.js');
const O = require('../coating-own.js');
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

test('a band outside the data is reported, never calculated: HfO2 is used from 300 nm', () => {
  assert.deepEqual(lib.HfO2.range, [300, 2000]);
  assert.equal(lib.HfO2.covers(255, 285), false);
  const uvc = [lib.FusedSilica, lib.SiO2, lib.HfO2, lib.HfO2];
  assert.deepEqual(E.gaps(uvc, 255, 285).map(m => m.id), ['HfO2']); // named once
  assert.deepEqual(E.gaps(uvc, 290, 400).map(m => m.id), ['HfO2']); // part of the band is not enough
  assert.deepEqual(E.gaps(uvc, 345, 365), []);
  assert.match(E.gapText(E.gaps(uvc, 255, 285), 255, 285), /HfO₂ has data only from 300 to 2000 nm\. The band is 255 to 285 nm/);
});

test('the Alam 2023 record: with the indices of the paper at 355 nm the coating meets its design target', () => {
  const rec = require('../coating-processes.json').records.find(r => r.id === 'alam2023-hfo2-sio2');
  const r355 = (sio2, hfo2) => ['s', 'p'].reduce((sum, pol) => sum + E.solve({ substrate: lib.FusedSilica,
    layers: rec.design.layers_from_air.map(([m, d]) => ({ material: m === 'HfO2' ? hfo2 : sio2, thickness: d })) }, 355, 6, pol).R / 2, 0);
  close(r355(E.constant(1.47), E.constant(2.01)), 0.00153, 1e-5, 'indices of the paper, one face'); // both faces: about 0.31 %, target 0.35 %
  close(r355(lib.SiO2, lib.HfO2), 0.00426, 1e-5, 'library constants, one face');
});

test('the UV-C case study: the page link holds the design, and the engine gives the numbers on the page', () => {
  const page = require('node:fs').readFileSync(require('node:path').join(__dirname, '../case-uvc-coating.html'), 'utf8');
  const links = [...page.matchAll(/coating(?:-report)?\.html#d=([^"]+)/g)].map(m => JSON.parse(decodeURIComponent(m[1])));
  assert.equal(links.length, 2);
  for (const d of links) {
    assert.deepEqual(d.l, [['SiO2', 57.3], ['HfO2_ALD', 13.2]]);
    assert.deepEqual(E.gaps([lib[d.s], ...d.l.map(l => lib[l[0]])], d.f, d.t), []);
    const sp = E.spectrum(stackOf(d.l, lib[d.s]), { from: d.f, to: d.t, angle: d.a, pol: d.p, step: 1 });
    close(sp.reduce((a, p) => a + p.R, 0) / sp.length, 0.001477, 1e-6, 'mean R'); assert.match(page, /<td>0\.148%<\/td>/);
    close(Math.max(...sp.map(p => p.R)), 0.004127, 1e-6, 'highest R'); assert.match(page, /<td>0\.413%<\/td>/);
  }
});

test('calculated against measured: the data file, the page and its links hold what the engine gives', () => {
  const { calculate, page } = require('./make_coating_validation.cjs'), data = require('../coating-validation.json');
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '../coating-validation.html'), 'utf8').replace(/\r\n/g, '\n');
  for (const c of data.coatings) calculate(c).forEach((r, i) => { for (const k of Object.keys(r)) r[k] === null ? assert.equal(c.measured[i][k], null) : close(c.measured[i][k], r[k], 2e-4, `${c.id} ${k}`); });
  assert.equal(page(html, data), html, 'run make_coating_validation.cjs again');
  // The mirrors: with the thesis's indices the engine repeats the thesis's own simulation (Lapp 2016, Table 5.12, nominal layers).
  for (const [id, R] of [['lapp-2', 83.28], ['lapp-4', 97.06], ['lapp-6', 99.51], ['lapp-8', 99.92]]) close(data.coatings.find(c => c.id === id).measured[0].paperIndex, R, 0.025, id);
  // The counts in the text.
  const first = data.coatings.map(c => c.measured[0]).filter(m => !m.limit), both = first.filter(m => m.paperIndex !== null), off = (m, k) => Math.abs(m[k] - m.value);
  assert.deepEqual([data.coatings.length, Object.keys(data.papers).length, first.length, both.length, both.filter(m => off(m, 'paperIndex') < off(m, 'library')).length], [18, 9, 17, 15, 12]);
  const links = [...html.matchAll(/coating\.html#d=([^"]+)/g)].map(m => JSON.parse(decodeURIComponent(m[1])));
  assert.equal(links.length, 18 + data.coatings.filter(c => c.paper_n).length); // library index, and the index of the publication where it is stated
  for (const d of links) { const all = O.merge(lib, O.fromLink(d, lib)); assert.deepEqual(E.gaps([all[d.s], ...d.l.map(l => all[l[0]])], d.f, d.t), []); }
});

test('own materials: the index a publication states, entered as one value, gives the published comparison again', () => {
  const { ownFilms, sample, stackOf: stack } = require('./make_coating_validation.cjs'), data = require('../coating-validation.json');
  let n = 0;
  for (const c of data.coatings.filter(x => x.paper_n)) {
    const films = ownFilms(c, data), sub = c.substrate === 'PMMA' ? O.make(O.spec('PMMA', 's', '', [[550, 1.49, 0]]), lib) : lib[c.substrate];
    const layers = stack(c).map(([m, thickness]) => ({ material: films[m] || lib[c.lib[m]], thickness }));
    for (const m of c.measured) {
      const v = (m.band ? E.grid(...m.band, 1) : [m.at]).map(nm => sample(layers, sub, c.faces, nm, c.angle));
      close(100 * (m.q === 'Rmin' ? Math.min(...v.map(x => x.R)) : v.reduce((a, x) => a + x[m.q], 0) / v.length), m.paperIndex, 1e-4, `${c.id} ${m.q}`); n++;
    }
  }
  assert.ok(n >= 16, `${n} values`);
});

test('own materials: a pasted table of a library film gives the reflectance of that film, after shortening and through a link', () => {
  const table = id => { const rows = []; for (let nm = 380; nm <= 800; nm++) { const q = lib[id].nk(nm); rows.push(`${nm}\t${q.n}\t${q.k}`); } return rows.join('\n'); };
  const own = id => { const t = O.thin(O.read(table(id)).rows); assert.ok(t.rows.length <= O.MAX_VALUES && t.dn <= 1.01e-4, `${id}: ${t.rows.length} rows, ${t.dn}`); return O.make(O.spec('Measured ' + id, 'l', id, t.rows), lib); };
  const a = own('TiO2'), b = own('MgF2'), link = { s: 'NBK7', m: [a.id, b.id], l: [[b.id, 94.6], [a.id, 110], [b.id, 33.1], [a.id, 12]], o: [a.spec, b.spec] };
  const all = O.merge(lib, O.fromLink(JSON.parse(decodeURIComponent(encodeURIComponent(JSON.stringify(link)))), lib));
  const mine = stackOf(link.l.map(([id, d]) => [all[id], d]), lib.NBK7), site = stackOf([['MgF2', 94.6], ['TiO2', 110], ['MgF2', 33.1], ['TiO2', 12]], lib.NBK7);
  for (let nm = 400; nm <= 780; nm += 5) close(E.at(mine, nm, 30).R, E.at(site, nm, 30).R, 1e-4, `R at ${nm} nm`);
  assert.deepEqual(E.gaps([a], 380, 800), []); assert.equal(E.gaps([a], 379, 800).length, 1); // no result outside the values
});

test('own materials: the usual ways to write a table are read, and unclear ones are refused', () => {
  const want = [[500, 2.35, 0.001], [600, 2.3, 0]];
  for (const text of ['500 2.35 0.001\n600 2.3 0', '600\t2,3\t0\r\n500\t2,35\t0,001', '500;2,35;0,001\n600;2,3;0', '500 2,35 0,001\n600 2,3 0', '500, 2.35, 1e-3\n600, 2.3, 0', '\ufeffWavelength (nm), n, k\n500,2.35,0.001\n600,2.3,0', '# film A\n0.5 2.35 0.001\n0.6 2.3 0', 'wl,n\n0.5,2.35\n0.6,2.3\n\nwl,k\n0.5,0.001\n0.6,0'])
    assert.deepEqual(O.read(text).rows, want, text);
  for (const text of ['', '1.49', '500,2,35', '500 2.3\n500 2.4', '500 2.3 0 7', '500 2.3\nabc', 'eV n\n2 2.3', '500 2.3x']) assert.throws(() => O.read(text), RangeError, text);
  const film = (rows, base = '', role = 'l') => () => O.make(O.spec('x', role, base, rows), lib);
  assert.throws(film([[500, 0.13, 3]]), /outside 1 to 5/); assert.throws(film([[500, 2, 3]]), /Metal films/); assert.throws(film([[500, 2.3, 0]], 'Ag'), /not known/);
  assert.throws(film([[500, 2.3, 0]], 'constructor'), /not known/); assert.throws(film([[50000, 1.4, 0]]), /outside 100/); assert.throws(film([[1064, 1.4, 0]], 'NBK7'), /not known/);
  assert.throws(film([[100, 2.3, 0]], 'TiO2'), /has data from/); assert.equal(film([[550, 1.49, 0]], '', 's')().role, 'substrate');
});

test('own materials: faults found in review stay fixed', () => {
  // One value: a stated k = 0 is used; without k the library's absorption is.
  const one = row => O.make(O.spec('x', 'l', 'TiO2', [row]), lib);
  assert.equal(one([400, 2.2, 0]).nk(350).k, 0); assert.equal(one([400, 2.2]).nk(350).k, lib.TiO2.nk(350).k); assert.ok(lib.TiO2.nk(350).k > 0.01);
  assert.equal(O.make(one([400, 2.2, 0]).spec, lib).nk(350).k, 0);
  // Noisy data are averaged, not thinned to a few single values.
  const r = E.rng(5), clean = w => 2.1 + 3e4 / w / w, rows = []; for (let w = 300; w <= 1000; w++) rows.push([w, clean(w) + (r() - 0.5) * 0.02, 0.002]);
  const t = O.thin(rows), m = O.make(O.spec('noisy', 'l', '', t.rows), lib);
  assert.ok(t.averaged && t.rows.length === O.MAX_VALUES); assert.deepEqual(m.range, [300, 1000]);
  let sum = 0; for (let w = 320; w <= 980; w += 20) { close(m.nk(w).n, clean(w), 0.01, `n at ${w}`); sum += m.nk(w).n - clean(w); } close(sum / 34, 0, 0.002, 'mean offset');
  // Lines and columns that would have been misread in silence.
  for (const text of ['4OO 2.5\n500 2.4', 'wl k n\n500 0.6 2.3', 'wl e1 e2\n500 4.8 0.01', '500 2.3 0.001\n600 2.2']) assert.throws(() => O.read(text), RangeError, text);
  assert.deepEqual(O.read('500 2.3 # first').rows, [[500, 2.3, 0]]);
  for (const s of [null, 3, { l: 'x' }, { l: [3] }, { f: 700, t: 400 }, { f: 'a', t: 500 }, { f: 1, t: 1e9 }, { s: 'BK8' }, { s: 'MgF2' }, { l: [['TiO3', 50]] }, { l: [['NBK7', 50]] }, { l: [['TiO2', -5]] }, { l: [['TiO2', null]] }, { l: [['constructor', 5]] }, { l: Array(61).fill(['TiO2', 5]) }]) assert.throws(() => O.fromLink(s, lib), RangeError);
});

test('every ticked material can be used by the design search', () => {
  const ids = ['MgF2', 'TiO2', 'Al2O3', 'Y2O3', 'HfO2'], used = new Set();
  for (let seed = 1; seed <= 24; seed++) for (const l of E.design({ layers: [], substrate: lib.NBK7 }, { kind: 'ar', from: 420, to: 680 }, { materials: ids.map(x => lib[x]), layers: 4, starts: 6, seed }).stack.layers) used.add(l.material.id);
  assert.deepEqual([...used].sort(), [...ids].sort());
});

test('the anti-reflection goal counts reflected and absorbed light', () => {
  const g = { kind: 'ar', from: 255, to: 285, angle: 0, pol: 'avg' }, mean = (s, k) => { const sp = E.spectrum(s, g); return sp.reduce((a, p) => a + p[k], 0) / sp.length; };
  const made = (...m) => E.design({ layers: [], substrate: lib.FusedSilica }, g, { materials: m.map(x => lib[x]), layers: 4, starts: 10, seed: 1 }).stack, nms = E.grid(255, 285, 5);
  // R alone gave 0.012 % here, with 68 % absorbed. Nb2O5 absorbs at every wavelength of the band, so one MgF2 film is the best there is.
  const two = made('MgF2', 'Nb2O5'); assert.deepEqual(two.layers.map(l => l.material.id), ['MgF2']); assert.ok(mean(two, 'T') > 0.982); assert.ok(E.absorbs(lib.Nb2O5, g) && !E.absorbs(lib.HfO2_ALD, g));
  const three = made('MgF2', 'Nb2O5', 'HfO2_ALD'); assert.ok(mean(three, 'T') > 0.9995); assert.ok(!three.layers.some(l => l.material.id === 'Nb2O5'));
  close(E.cost(three, g, nms), 1 - nms.reduce((a, nm) => a + E.at(three, nm).T, 0) / nms.length, 1e-12, 'the goal is 1 - T');
  const clear = { layers: [{ material: lib.MgF2, thickness: 90 }], substrate: lib.NBK7 }, v = { kind: 'ar', from: 420, to: 680 }; // no absorption: the goal is the mean R, as before
  close(E.cost(clear, v, E.grid(420, 680, 5)), E.meanR(clear, v, 5), 1e-12, 'a clear film');
});

test('an anti-reflection design that absorbs says so; a clear one and a mirror do not', () => {
  const g = { kind: 'ar', from: 255, to: 285 }, of = (...l) => ({ layers: l.map(([m, d]) => ({ material: lib[m], thickness: d })), substrate: lib.FusedSilica });
  const dark = of(['MgF2', 43.2], ['Nb2O5', 8.3], ['MgF2', 17.8], ['Nb2O5', 12.2]), s = E.spectrum(dark, g), mean = k => s.reduce((a, p) => a + p[k], 0) / s.length;
  assert.ok(mean('R') < 0.001 && mean('A') > 0.5); assert.match(E.lossText(dark, g), new RegExp(`${(100 * mean('A')).toFixed(0)} % on average.*${(100 * mean('T')).toFixed(0)} % on average enters`));
  assert.equal(E.lossText(of(['MgF2', 71.2], ['HfO2_ALD', 6.5], ['MgF2', 55.4], ['HfO2_ALD', 65.2]), g), ''); assert.equal(E.lossText(dark, { ...g, kind: 'hr' }), ''); assert.equal(E.lossText({ layers: [], substrate: lib.Si }, g), '');
});

test('opaque metal layers give a number: several thick layers reflect like one', () => {
  const al = n => E.solve(stackOf(Array(n).fill(['Al', 2000]), lib.NBK7), 550, 40, 'p'), one = al(1);
  for (const n of [4, 20]) { const r = al(n); close(r.R, one.R, 1e-12, `${n} layers`); assert.equal(r.T, 0); }
  close(E.solve(stackOf([['Al', 1e6]], lib.NBK7), 550, 40, 'p').R, one.R, 1e-12, 'one millimetre');
});

test('own materials: a link that is damaged or leaves one out is refused; names cannot pass for library data', () => {
  const m = O.make(O.spec('Film', 'l', '', [[500, 2, 0]]), lib);
  assert.throws(() => O.fromLink({ s: 'NBK7', m: [], l: [[m.id, 100]] }, lib), /does not carry/);
  assert.throws(() => O.fromLink({ s: 'NBK7', m: [], l: [[m.id, 100]], o: [{ ...m.spec, d: '500~2.1' }] }, lib), /does not carry/); // other values, other name
  for (const o of ['x', [null], [{ r: 'l' }], [{ n: 'a', r: 'l', d: '500~2!400~2' }], Array(13).fill(m.spec)]) assert.throws(() => O.fromLink({ s: 'NBK7', l: [], o }, lib), RangeError);
  assert.equal(O.make({ n: 'TiO\u2082\n\u202e x', r: 'l', d: '500~2.3' }, lib).label, 'TiO\u2082 x (own)');
  assert.deepEqual(O.fromLink({ s: 'NBK7', l: [] }, lib), []);
});

test('own materials: fabrication records follow the closest library material, and are absent without one', () => {
  const ctx = {}; new Function('self', require('node:fs').readFileSync(require.resolve('../coating-processes.js'), 'utf8')).call(ctx, ctx);
  const fab = ctx.CoatingProcesses.create(require('../coating-processes.json')), row = base => {
    const m = O.make(O.spec('Mine', 'l', base, [[550, 2.3, 0]]), lib), all = O.merge(lib, [m]); return fab.check([m.id, 'SiO2'], 'NBK7', id => all[id].like || id); };
  const site = fab.check(['TiO2', 'SiO2'], 'NBK7'), near = row('TiO2'), none = row('');
  assert.deepEqual(near.interfaces.map(x => [x.level, x.records.length]), site.interfaces.map(x => [x.level, x.records.length])); assert.ok(near.interfaces[0].top.startsWith('own-'));
  assert.equal(none.interfaces[0].level, 'none'); assert.deepEqual(none.common, []);
});

// ---------- filters, beam splitters, thick stacks (engine 1.4) ----------
const quarter = (n, nm) => nm / (4 * n);
test('quarter-wave mirrors transmit what the textbook formula gives, up to 59 layers', () => {
  // T = 4 Y / (1 + Y)^2 with Y = (nH/nL)^(2N) nH^2 / nS for air | (HL)^N H | substrate (Macleod, Thin-Film Optical Filters)
  const H = E.constant(2.35), L = E.constant(1.45);
  for (const N of [3, 8, 15, 29]) {
    const layers = [...Array.from({ length: 2 * N }, (_, i) => i % 2 ? { material: L, thickness: quarter(1.45, 550) } : { material: H, thickness: quarter(2.35, 550) }), { material: H, thickness: quarter(2.35, 550) }];
    const Y = (2.35 / 1.45) ** (2 * N) * 2.35 ** 2 / 1.52, want = 4 * Y / (1 + Y) ** 2;
    assert.ok(Math.abs(E.at({ layers, substrate: E.constant(1.52) }, 550).T / want - 1) < 1e-9);
  }
});
test('the fast solver gives the numbers of the plain one: any angle, light, absorbing films and metals', () => {
  const films = [lib.MgF2, lib.TiO2, lib.Ta2O5, lib.Ag], random = E.rng(3); let compared = 0;
  for (let i = 0; i < 300; i++) {
    const layers = Array.from({ length: Math.floor(random() * 30) }, () => { const material = films[Math.floor(random() * 4)]; return { material, thickness: random() * 200, dn: material.role === 'metal' ? 0 : 0.01 }; });
    const stack = { layers, substrate: i % 2 ? lib.NBK7 : lib.Si }, angle = [0, 30, 45, 70][i % 4], pol = ['avg', 's', 'p'][i % 3], nms = [500, 633.3, 800];
    const fast = E.kernel(stack, nms, angle, pol)(layers.map(l => l.thickness), layers.map(l => l.dn));
    nms.forEach((nm, j) => { const p = E.at(stack, nm, angle, pol); assert.ok(Math.abs(p.R - fast.R[j]) < 1e-10 && Math.abs(p.T - fast.T[j]) < 1e-10); compared++; });
  }
  assert.equal(compared, 900);
});
const bare = { layers: [], substrate: lib.NBK7 };
const longPass = { kind: 'filter', from: 550, to: 750, block: { from: 420, to: 500 }, angle: 0, pol: 'avg' };
test('an edge filter passes one band and blocks the other, and more layers block more', () => {
  const made = [16, 32].map(layers => E.bandR(E.design(bare, longPass, { materials: [lib.SiO2, lib.TiO2], layers, starts: 4, seed: 1 }).stack, longPass, 0.25));
  assert.ok(made[0].mean > 0.98 && made[1].mean > 0.99, JSON.stringify(made));
  assert.ok(made[1].worst < 0.005 && made[1].worst < made[0].worst, JSON.stringify(made));
});
test('a beam splitter reaches the wanted share, and R + T + A stays 1', () => {
  for (const share of [0.3, 0.5]) {
    const goal = { kind: 'split', share, from: 520, to: 545, angle: 45, pol: 'avg' }, { stack } = E.design(bare, goal, { materials: [lib.MgF2, lib.Ta2O5], layers: 6, starts: 6, seed: 1 });
    const b = E.bandR(stack, goal, 1); assert.ok(Math.abs(b.worst - share) < 0.01, `${share}: ${b.worst}`);
    for (const p of E.spectrum(stack, { ...goal, step: 5 })) assert.ok(Math.abs(p.R + p.T + p.A - 1) < 1e-9);
  }
});
test('more layers never give a clearly worse anti-reflection design', () => {
  const goal = { kind: 'ar', from: 400, to: 1100, angle: 0, pol: 'avg' };
  const T = [8, 12, 16].map(layers => E.cost(E.design(bare, goal, { materials: [lib.MgF2, lib.TiO2], layers, starts: 4, seed: 1 }).stack, goal, E.grid(400, 1100, 2)));
  assert.ok(T[1] < T[0] * 1.05 && T[2] < T[1] * 1.05, T.join(', '));
});
test('tolerance and yield know the new goals', () => {
  const stack = { layers: Array.from({ length: 21 }, (_, i) => i % 2 ? { material: lib.SiO2, thickness: 80 } : { material: lib.TiO2, thickness: 48 }), substrate: lib.NBK7 };
  const n = E.bandR(stack, longPass, 0.25), t = E.tolerance(stack, longPass, { spread: 0, samples: 5 });
  assert.ok(Math.abs(t.p50 - n.mean) < 2e-3 && t.worst.p50 <= n.worst + 1e-9 && n.worst - t.worst.p50 < 0.01);
  assert.ok(t.band[0].nm === 420 && t.band[t.band.length - 1].nm === 750); // both bands and the gap
  assert.equal(E.yieldOf(t, { mean: n.mean - 0.01, worst: n.worst + 0.001 }, longPass), 1);
  assert.equal(E.yieldOf(t, { mean: null, worst: n.worst - 0.02 }, longPass), 0);
  const split = { kind: 'split', share: 0.5 }, uneven = { kind: 'split', share: 0.3 }, near = { mean: 0.01, worst: 0.03 };
  assert.ok(E.meets(split, { mean: 0.49, worst: 0.53 }, { mean: 0.01, worst: 0.03 }) && !E.meets(split, { mean: 0.49, worst: 0.46 }, { mean: 0.01, worst: 0.03 }));
  assert.ok(E.meets(uneven, { mean: 0.305, worst: 0.32 }, near) && !E.meets(uneven, { mean: 0.5, worst: 0.5 }, near) && !E.meets(uneven, { mean: 0.7, worst: 0.7 }, near));
  assert.equal(E.yieldOf({ means: [0.3, 0.5], worsts: [0.32, 0.5] }, near, uneven), 0.5); // judged against its own share, not against 50 %
});
test('links carry the new goals, and a damaged goal is refused', () => {
  const link = { g: 'filter', f: 550, t: 750, b: [420, 500], s: 'NBK7', m: ['SiO2'], l: [['SiO2', 90]] };
  assert.deepEqual(E.readGoal(link), longPass); assert.deepEqual(O.fromLink(link, lib), []);
  for (const b of [undefined, null, [], [420], [500, 420], [420, 600], [420, 548], ['a', 'b'], [NaN, 5], 'x', { 0: 420, 1: 500 }]) assert.throws(() => O.fromLink({ ...link, b }, lib), /goal in this link/);
  for (const r of [undefined, null, 0, 1, -1, 50, 'x', NaN]) assert.throws(() => O.fromLink({ ...link, g: 'split', r }, lib), /goal in this link/);
  assert.equal(E.readGoal({ g: 'toString' }).kind, 'ar');
  const layers = n => Array.from({ length: n }, () => ['SiO2', 10]);
  O.fromLink({ ...link, l: layers(60) }, lib); assert.throws(() => O.fromLink({ ...link, l: layers(61) }, lib), /more than 60/);
});
test('the slope of the cost is that of small steps, for every goal', () => {
  const random = E.rng(4), films = [lib.MgF2, lib.TiO2, lib.Ta2O5];
  for (const goal of [{ kind: 'ar', from: 310, to: 400, angle: 50, pol: 'avg' }, { kind: 'hr', from: 450, to: 600, angle: 30, pol: 's' }, { kind: 'target', target: 0.3, from: 450, to: 600, angle: 0, pol: 'avg' },
    { kind: 'split', share: 0.3, from: 450, to: 650, angle: 45, pol: 'avg' }, { ...longPass, angle: 20, pol: 'p' }]) for (const n of [1, 9]) {
    const stack = { layers: Array.from({ length: n }, (_, i) => ({ material: films[i % 3], thickness: 5 + 200 * random() })), substrate: lib.NBK7 }, nms = E.goalGrid(goal, 10), f = E.slope(stack, goal, nms);
    const t = stack.layers.map(l => l.thickness), g = new Float64Array(n), at = x => E.cost({ ...stack, layers: stack.layers.map((l, i) => ({ ...l, thickness: x[i] })) }, goal, nms);
    assert.ok(Math.abs(f(t, g) - at(t)) < 1e-12);
    t.forEach((_, i) => { const d = (at(t.map((x, k) => k === i ? x + 1e-3 : x)) - at(t.map((x, k) => k === i ? x - 1e-3 : x))) / 2e-3; assert.ok(Math.abs(d - g[i]) < 1e-9 + 1e-5 * Math.abs(d), `${goal.kind} ${i}: ${d} ${g[i]}`); });
  }
  assert.equal(E.slope({ layers: [{ material: lib.Ag, thickness: 20 }], substrate: lib.NBK7 }, longPass, [500]), null); // metals: the older search
});
test('the cost of many points is the same the fast and the slow way', () => {
  const stack = { layers: Array.from({ length: 30 }, (_, i) => ({ material: i % 2 ? lib.SiO2 : lib.TiO2, thickness: 40 + 3 * i })), substrate: lib.NBK7 }, nms = E.goalGrid({ ...longPass, angle: 40 }, 2), goal = { ...longPass, angle: 40 };
  const slow = nms.filter(x => x >= 550).reduce((s, x) => s + 1 - E.at(stack, x, 40, 'avg').T, 0) / nms.filter(x => x >= 550).length + nms.filter(x => x < 550).reduce((s, x) => s + E.at(stack, x, 40, 'avg').T, 0) / nms.filter(x => x < 550).length;
  assert.ok(nms.length * 30 > 2000 && Math.abs(E.cost(stack, goal, nms) - slow) < 1e-10);
});
test('the search reaches the best known designs, and always the same one', () => {
  // Limits just above the best values found by this search and by an independent optimiser (gradients, thousands of starts). The search before engine 1.5 gave the numbers in brackets.
  const split = share => ({ kind: 'split', share, from: 450, to: 650, angle: 45, pol: 'avg' }), low = [lib.MgF2, lib.Ta2O5], high = [lib.MgF2, lib.TiO2];
  const make = (goal, materials, layers, more) => E.design(bare, goal, { materials, layers, starts: 6, seed: 1, ...more }).stack, merit = (s, goal) => E.cost(s, goal, E.goalGrid(goal, 1));
  for (const [goal, films, layers, most] of [[split(0.5), high, 4, 5.3e-4 /* 2.1e-3 */], [split(0.8), high, 10, 2.8e-4 /* 2.1e-3 */], [longPass, low, 12, 2.95e-2 /* 3.3e-2 */], [{ kind: 'ar', from: 400, to: 1100, angle: 0, pol: 'avg' }, high, 6, 8.1e-3 /* 1.3e-2 */]]) {
    const s = make(goal, films, layers), c = merit(s, goal); assert.ok(c < most, `${goal.kind} ${layers}: ${c}`);
    assert.ok(s.layers.length <= layers && s.layers.every((l, i) => l.thickness >= 5 && l.thickness <= 600 && (!i || s.layers[i - 1].material !== l.material)));
  }
  const ids = s => s.layers.map(l => [l.material.id, l.thickness]); assert.deepEqual(ids(make(split(0.5), high, 4)), ids(make(split(0.5), high, 4)));
  assert.ok(make(split(0.5), high, 6, { minLayer: 40 }).layers.every(l => l.thickness >= 40));
  const one = { kind: 'ar', from: 500, to: 600, angle: 0, pol: 'avg' }, s = make(one, [lib.MgF2], 4); // four layers of one material are one layer
  assert.ok(s.layers.length === 1 && merit(s, one) <= merit(make(one, [lib.MgF2], 1), one) * 1.0001);
});
test('the suggested beam splitter specification is neither too strict nor useless', () => {
  const at = (share, mean, worst) => E.suggestSpec({ kind: 'split', share }, { mean, worst });
  assert.deepEqual(at(0.5, 0.5, 0.503), { mean: 0.03, worst: 0.075 }); assert.deepEqual(at(0.5, 0.5, 0.455), { mean: 0.03, worst: 0.1 });
  assert.deepEqual(at(0.3, 0.3, 0.304), { mean: 0.03, worst: 0.075 }); assert.deepEqual(at(0.1, 0.1, 0.101), { mean: 0.02, worst: 0.05 }); assert.deepEqual(at(0.9, 0.9, 0.901), at(0.1, 0.1, 0.101));
  assert.deepEqual(at(0.5, 0.26, 0.24), { mean: 0.05, worst: 0.1 }); // a useless splitter misses its own suggestion
  assert.ok(!E.meets({ kind: 'split', share: 0.5 }, { mean: 0.26, worst: 0.24 }, at(0.5, 0.26, 0.24)));
  for (let s = 0.01; s < 0.995; s += 0.01) for (const d of [0, 0.004, 0.1, 0.9]) { const q = at(s, s + d, s - d); assert.ok(q.mean >= 0.005 && q.mean <= 0.05 && q.worst >= 0.015 && q.worst <= 0.1, JSON.stringify([s, d, q])); }
});
test('a beam splitter that absorbs fails when T is too low, although R is right', () => {
  const goal = { kind: 'split', share: 0.5, from: 540, to: 560, angle: 0, pol: 'avg' }, limits = { mean: 0.03, worst: 0.075 };
  let metal; for (let t = 10; t < 60; t += 0.25) { const s = { layers: [{ material: lib.Au, thickness: t }], substrate: lib.NBK7 }; if (!metal || Math.abs(E.bandR(s, goal).mean - 0.5) < Math.abs(E.bandR(metal, goal).mean - 0.5)) metal = s; }
  const b = E.bandR(metal, goal), t = E.tolerance(metal, goal, { spread: 0.005, samples: 60 });
  assert.ok(E.meets(goal, { mean: b.mean, worst: b.worst }, limits) && b.meanT < 0.35); // R alone looks fine
  assert.ok(!E.meets(goal, b, limits)); assert.equal(E.yieldOf(t, limits, goal), 0);
  assert.match(E.missText(goal, b, limits), /absorb light and T is not/);
  assert.deepEqual(E.suggestSpec(goal, b), { mean: 0.05, worst: 0.1 }); assert.ok(!E.meets(goal, b, E.suggestSpec(goal, b)));
  // Without absorption T = 1 - R, so the verdict of every run is the same with and without T.
  const wide = { ...goal, share: 0.7, from: 450, to: 650, angle: 45 }, { stack } = E.design(bare, wide, { materials: [lib.MgF2, lib.Al2O3_ALD], layers: 4, starts: 4, seed: 1 }), u = E.tolerance(stack, wide, { spread: 0.03, samples: 100 });
  for (const m of [0.02, 0.1, 0.3]) assert.equal(E.yieldOf(u, { mean: m, worst: 2 * m }, wide), u.means.filter((x, i) => E.meets(wide, { mean: x, worst: u.worsts[i] }, { mean: m, worst: 2 * m })).length / 100);
  const j = E.judge({ kind: 'split', share: 0.7 }, [1, 2, 3], [0.7, 0.5, 0.7], [0.3, 0.45, 0.25]); assert.ok(j.worst === 0.5 && j.farT === 0.45 && Math.abs(j.meanT - 1 / 3) < 1e-12); // T is compared with 30 %
  assert.equal(E.missText(goal, { mean: 0.5, worst: 0.5, meanT: 0.5, farT: 0.5 }, limits), '');
});
test('the first-run range adds the doubt about the index, and says what it is based on', () => {
  const D = E.INDEX_DOUBT, own = { ...lib.TiO2, own: true };
  assert.deepEqual([lib.SiO2, lib.TiO2, own, lib.Ag].map(m => E.indexDoubt(m, 550)), [D.low, D.high, D.own, 0]);
  const goal = { kind: 'split', share: 0.5, from: 450, to: 650, angle: 45, pol: 'avg' }, spec = { mean: 0.03, worst: 0.075 }, errors = { spread: 0.02, run: 0.01, index: 0.01 };
  const { stack } = E.design(bare, goal, { materials: [lib.MgF2, lib.TiO2], layers: 8, starts: 4, seed: 1 }), mine = { ...stack, layers: stack.layers.map(l => ({ ...l, material: { ...l.material, own: true } })) };
  const f = E.firstRun(stack, goal, spec, errors), g = E.firstRun(mine, goal, spec, errors), y = E.yieldOf(E.tolerance(stack, goal, { ...errors, samples: 400 }), spec, goal), wide = r => r.mean[1] - r.mean[0];
  assert.ok(f.pass < g.pass && g.pass < y && wide(f) > wide(g)); // library data tell less than your own index, and both less than a known index
  assert.deepEqual(E.firstRun(stack, goal, spec, errors), f); // the same every time
  const exact = E.bandR(stack, goal, 2); assert.ok(f.mean[0] <= exact.mean && exact.mean <= f.mean[1] && f.worst[0] <= exact.worst); // a design at its best still lies in its range
  const wide4 = { kind: 'ar', from: 420, to: 680, angle: 0, pol: 'avg' }, best = E.design(bare, wide4, { materials: [lib.MgF2, lib.Ta2O5], layers: 4, starts: 12, seed: 1 }).stack; // every error makes it worse
  assert.equal(E.firstRun(best, wide4, { mean: 0.005 }, { spread: 0.05, run: 0.03, index: 0 }).mean[0], E.bandR(best, wide4, 2).mean);
  // No thickness error and one film: the range is that of the index alone, here from a direct calculation.
  const one = { layers: [{ material: lib.SiO2, thickness: 100 }], substrate: lib.Si }, ar = { kind: 'ar', from: 545, to: 555, angle: 0, pol: 'avg' }, r = E.firstRun(one, ar, { mean: 1 }, { spread: 0, run: 0, index: 0, samples: 2000 });
  const at = d => E.bandR({ ...one, layers: [{ ...one.layers[0], dn: d }] }, ar, 2).mean, ends = [at(1.645 * D.low), at(-1.645 * D.low)].sort((a, b) => a - b);
  assert.ok(Math.abs(r.mean[0] - ends[0]) < 0.004 && Math.abs(r.mean[1] - ends[1]) < 0.004, `${r.mean} ${ends}`);
  const metal = { layers: [{ material: lib.Ag, thickness: 30 }], substrate: lib.NBK7 }; assert.equal(E.firstRun(metal, ar, { mean: 1 }), null);
  assert.match(E.firstRunText(stack, goal), /14 of 17.*narrower.*No filter or beam splitter/); assert.match(E.firstRunText(mine, { ...goal, kind: 'ar' }), /13 of 15/); assert.doesNotMatch(E.firstRunText(mine, { ...goal, kind: 'ar' }), /library|narrower|No filter/);
  assert.match(E.firstRunText({ ...stack, layers: [...stack.layers, metal.layers[0]] }, goal), /Metal films keep/);
});
test('the loss text says where the loss comes from, but not for metals or for own films only', () => {
  const g = { kind: 'filter', from: 400, to: 450, block: { from: 500, to: 600 }, angle: 0, pol: 'avg' }, many = own => ({ layers: Array.from({ length: 60 }, (_, i) => ({ material: { ...(i % 2 ? lib.SiO2 : lib.Ta2O5), own }, thickness: 300 })), substrate: lib.NBK7 });
  assert.match(E.lossText(many(false), g), /published films.*your own n and k/); assert.ok(E.lossText(many(true), g) && !/published/.test(E.lossText(many(true), g)));
  assert.doesNotMatch(E.lossText({ layers: [{ material: lib.Au, thickness: 20 }], substrate: lib.NBK7 }, { ...g, kind: 'ar' }), /published/);
});
test('a tilted beam splitter says that the split is for unpolarised light only', () => {
  const goal = { kind: 'split', share: 0.5, from: 450, to: 650, angle: 45, pol: 'avg' }, { stack } = E.design(bare, goal, { materials: [lib.MgF2, lib.TiO2], layers: 6, starts: 4, seed: 1 });
  const [s, p] = ['s', 'p'].map(pol => E.bandR(stack, { ...goal, pol }, 1).mean); assert.ok(s - p > 0.1 && Math.abs((s + p) / 2 - E.bandR(stack, goal, 1).mean) < 1e-12);
  assert.ok(E.polText(stack, goal).includes(`${(100 * s).toFixed(0)} % of s-polarised and ${(100 * p).toFixed(0)} % of p-polarised`));
  for (const other of [{ ...goal, angle: 0 }, { ...goal, pol: 's' }, { ...goal, kind: 'ar' }]) assert.equal(E.polText(stack, other), '');
});
test('the suggested filter specification stays between 98 % passed, 2 % leaked and 90 % passed, 10 % leaked', () => {
  assert.deepEqual(E.suggestSpec(longPass, { mean: 0.9996, worst: 0.0037 }), { mean: 0.98, worst: 0.02 });
  assert.deepEqual(E.suggestSpec(longPass, { mean: 0.96, worst: 0.03 }), { mean: 0.9, worst: 0.075 }); // a weaker filter: about twice its losses
  const weak = { mean: 0.8, worst: 0.21 }; // misses its own suggestion
  assert.deepEqual(E.suggestSpec(longPass, weak), { mean: 0.9, worst: 0.1 }); assert.ok(!E.meets(longPass, weak, E.suggestSpec(longPass, weak)));
  assert.deepEqual(E.suggestSpec({ kind: 'hr' }, { mean: 0.9988, worst: 0.9951 }), { mean: 0.997, worst: 0.99 }); // a mirror: as before
});
