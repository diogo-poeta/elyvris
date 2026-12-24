'use strict';
// Checks of coating-compare.js: node --test website/scripts/check-coating-compare.cjs
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const site = path.resolve(__dirname, '..'), E = require('../coating-engine.js'), C = require('../coating-compare.js');
const core = E.library(JSON.parse(fs.readFileSync(path.join(site, 'coating-materials.json'), 'utf8')));
const base = { g: 'ar', f: 420, t: 680, a: 0, p: 'avg', s: 'NBK7', m: ['MgF2', 'Ta2O5'], c: 4, l: [['MgF2', 94.6], ['Ta2O5', 127.8], ['MgF2', 33.1], ['Ta2O5', 14.3]] };
const read = more => C.read({ ...base, ...more }, core);

test('a saved design gives the same numbers as the engine', () => {
  const d = read();
  assert.equal(C.line(d), 'Anti-reflection, 420 to 680 nm, 4 layers on N-BK7');
  // Independent of bandR: a plain mean over the spectrum, 1 nm steps, with the engine's single-wavelength solver.
  let sum = 0, worst = 0; for (let x = 420; x <= 680; x++) { const R = E.at(d.stack, x).R; sum += R / 261; worst = Math.max(worst, R); }
  assert.ok(Math.abs(d.result.mean - sum) < 1e-12 && Math.abs(d.result.worst - worst) < 1e-12);
  assert.equal(C.percent(d.result.mean, d.goal), '0.098 %');
  assert.ok(Math.abs(d.total - 269.8) < 1e-9);
});
test('changes are named, and the result comes last', () => {
  assert.deepEqual(C.changes(read(), read()), []);
  const l = base.l.map(x => [...x]); l[1][1] = 130.9;
  const one = C.changes(read(), read({ l }));
  assert.equal(one.length, 3); assert.match(one[2], /^Highest R: 0\.706 % → \d\.\d+ %$/); assert.equal(one[0], 'Layer 2, Ta₂O₅: 127.8 → 130.9 nm'); assert.match(one[1], /^Mean R: 0\.098 % → 0\.\d{3} %$/);
  const wide = C.changes(read(), read({ f: 400, t: 700, a: 30, p: 's' }));
  assert.deepEqual(wide.slice(0, 3), ['Band: 420 to 680 nm → 400 to 700 nm', 'Angle: 0° → 30°', 'Light: unpolarised → s-polarised']);
  assert.equal(C.changes(read(), read({ l: base.l.slice(0, 2) }))[0], 'Layers: 4 → 2');
  assert.match(C.changes(read(), read({ l: base.l.map(([m, t]) => [m === 'MgF2' ? 'SiO2' : m, t]) }))[0], /^Films: MgF₂ and Ta₂O₅ → SiO₂ and Ta₂O₅$/);
  assert.equal(C.changes(read(), read({ l: [base.l[1], base.l[0], base.l[2], base.l[3]] }))[0], 'The order of the films');
  const many = Array.from({ length: 10 }, (_, i) => [i % 2 ? 'Ta2O5' : 'MgF2', 50]), moved = many.map(([m, t], i) => [m, t + i]);
  const list = C.changes(read({ l: many }), read({ l: moved }));
  assert.deepEqual(list.slice(0, 4), ['Layer 8, Ta₂O₅: 50.0 → 57.0 nm', 'Layer 9, MgF₂: 50.0 → 58.0 nm', 'Layer 10, Ta₂O₅: 50.0 → 59.0 nm', 'and 6 smaller thickness changes']);
});
test('a design the data do not cover says so instead of giving a number', () => {
  const d = read({ f: 200, t: 300 });
  assert.equal(d.covered, false); assert.equal(d.result, null); assert.ok(d.problem.length > 10);
  assert.doesNotMatch(C.changes(read(), d).join(), /Mean R/);
  assert.throws(() => read({ s: 'nothing' })); assert.throws(() => read({ l: [['MgF2', 'x']] })); assert.throws(() => C.read(null, core));
});
test('the layer table is plain, complete and safe to open in a spreadsheet', () => {
  const rows = C.table(read()).split('\r\n');
  assert.equal(rows[0], 'layer_from_air,material,thickness_nm,n_at_550_nm,k_at_550_nm');
  assert.match(rows[1], /^1,MgF₂,94\.6,1\.3\d+,0$/); assert.match(rows[5], /^substrate,N-BK7,,1\.51852,/);
  assert.equal(rows[7], 'wavelength_nm,n_MgF₂,k_MgF₂,n_Ta₂O₅,k_Ta₂O₅,n_N-BK7,k_N-BK7');
  assert.ok(rows[8].startsWith('420,') && rows.at(-2).startsWith('680,'));
  const own = { o: [{ n: '=1+1', r: 'l', b: 'TiO2', d: '550~2.4' }] }, id = require('../coating-own.js').make(own.o[0], core).id;
  assert.match(C.table(read({ ...own, l: [[id, 60]] })), /1,'=1\+1/);
});
