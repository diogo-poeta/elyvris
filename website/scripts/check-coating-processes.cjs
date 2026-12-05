// Checks for the fabrication records (website/coating-processes.json) and the interface matching (website/coating-processes.js).
// Run: node --test website/scripts/check-coating-processes.cjs
const assert = require('node:assert/strict');
const test = require('node:test');
const { CoatingProcesses: P } = require('../coating-processes.js');
const db = require('../coating-processes.json');
const materials = require('../coating-materials.json');

const P0 = P.create(db);
const chems = new Set(Object.keys(db.chem));
const levels = Object.keys(db.about.evidence_levels);

test('every designer material maps to a known chemistry', () => {
  for (const m of materials.materials) {
    assert.ok(db.materials[m.id], `${m.id} has no chemistry in coating-processes.json`);
    assert.ok(chems.has(db.materials[m.id]), `${m.id} maps to unknown chemistry ${db.materials[m.id]}`);
  }
  for (const id of Object.keys(db.materials)) assert.ok(materials.materials.some(m => m.id === id), `${id} is not a designer material`);
});

test('every record is complete and says only what its evidence can hold', () => {
  const ids = new Set();
  for (const r of db.records) {
    const what = r.id;
    assert.match(r.id, /^[a-z0-9-]+$/i, what); assert.ok(!ids.has(r.id), `duplicate id ${r.id}`); ids.add(r.id);
    assert.ok(Array.isArray(r.substrates) && Array.isArray(r.layers) && r.layers.length, `${what}: substrates and layers`);
    for (const c of [...r.substrates, ...r.layers, ...(r.pairs || []).flat()]) assert.ok(chems.has(c), `${what}: unknown chemistry ${c}`);
    assert.equal(typeof r.order_stated, 'boolean', `${what}: order_stated`);
    assert.ok(levels.includes(r.evidence), `${what}: evidence "${r.evidence}"`);
    assert.equal(r.checked, false, `${what}: only the maintainer marks a record checked, after reading the full paper`);
    assert.ok(Array.isArray(r.results) && r.results.every(s => typeof s === 'string' && s.length), `${what}: results`);
    if (r.evidence === 'bibliographic record') assert.equal(r.results.length, 0, `${what}: a bibliographic record carries no results`);
    for (const k of ['technique', 'process', 'tool', 'purpose', 'notes']) assert.ok(r[k] === null || (typeof r[k] === 'string' && r[k].length), `${what}: ${k}`);
    const t = r.temperature_C;
    assert.ok(t === null || Number.isFinite(t) || (Array.isArray(t) && t.length === 2 && Number.isFinite(t[1]) && (t[0] === null || t[0] < t[1])), `${what}: temperature_C`);
    if (Number.isFinite(t)) assert.ok(t >= -200 && t <= 1500, `${what}: temperature ${t}`);
    assert.ok(r.thickness_nm === null || (r.thickness_nm > 0 && r.thickness_nm < 1e5), `${what}: thickness_nm`);
    const ref = r.reference;
    assert.ok(ref && ref.title && ref.journal, `${what}: reference title and journal`);
    assert.ok(Number.isInteger(ref.year) && ref.year >= 1900 && ref.year <= 2026, `${what}: year`);
    assert.ok(ref.doi === null || /^10\.\d{4,9}\/\S+$/.test(ref.doi), `${what}: doi ${ref.doi}`);
    assert.ok(ref.doi || r.url, `${what}: needs a DOI or a URL to find the source`);
    assert.ok(r.url === null || /^https:\/\/[^\s]+$/.test(r.url), `${what}: url`);
  }
});

test('records taken from the optical constants agree with the designer material notes', () => {
  // The designer's materials cite the same papers; a mismatch means one of the two files drifted.
  const dois = new Set(materials.materials.map(m => m.doi).filter(Boolean));
  for (const r of db.records.filter(r => r.evidence === 'database entry')) assert.ok(dois.has(r.reference.doi), `${r.id}: ${r.reference.doi} is not a designer material reference`);
});

test('interfaces are graded by how directly a source shows them', () => {
  const lvl = (top, bottom) => P0.check([top], bottom).interfaces[0].level;
  assert.equal(lvl('Al2O3_ALD', 'Si'), 'direct');          // Zhukovsky 2015, Hoex 2006
  assert.equal(lvl('MgF2_film', 'Al'), 'direct');          // Rodríguez de Marcos 2018: MgF2 on Al
  assert.equal(lvl('Au', 'Cr'), 'direct');                 // Todeschini 2017
  assert.equal(lvl('HfO2', 'SiO2'), 'direct');             // Alam 2023, alternating layers
  assert.equal(lvl('SiO2', 'HfO2'), 'direct');
  assert.equal(lvl('TiO2_ALD', 'Al2O3_ALD'), 'direct');    // Zheng 2026: TiO2 grown on Al2O3
  assert.equal(lvl('Ta2O5', 'Al2O3'), 'stack');            // Pfeiffer 2017: same stack, order not read
  assert.equal(lvl('MgF2', 'TiO2'), 'direct');              // Zheng 2026: MgF2 top layer on TiO2
  assert.equal(lvl('Ta2O5', 'FusedSilica'), 'direct');      // Pinard 2017: alternating Ta2O5/SiO2
  assert.equal(lvl('Ta2O5', 'MgF2'), 'film');              // Ta2O5 has a record, not on MgF2
  assert.equal(lvl('Nb2O5', 'NBK7'), 'direct');            // Chen 2016: sputtered Nb2O5 on glass
  assert.equal(lvl('Al', 'Si'), 'film');                   // McPeak 2015 Al was template-stripped from Si, so it is not counted as Al on Si
  assert.equal(lvl('Y2O3', 'Sapphire'), 'film');           // Y2O3 grown on glass (Fryauf 2021), not on sapphire
  assert.equal(P0.pair('sapphire', 'Si').level, 'none');   // no record grows sapphire as a film
  assert.equal(P0.check(['MgF2', 'MgF2_film'], 'NBK7').interfaces[0].level, 'same');
});

test('a stack reads from the air side down, the last layer sits on the substrate', () => {
  const r = P0.check(['MgF2_film', 'Al'], 'NBK7');
  assert.deepEqual(r.interfaces.map(x => [x.top, x.bottom, x.onSubstrate]), [['MgF2_film', 'Al', false], ['Al', 'NBK7', true]]);
  assert.equal(r.interfaces[0].level, 'direct');
  assert.equal(r.counts.direct, 1);
});

test('techniques that cover every film in the stack', () => {
  assert.ok(P0.check(['TiO2_ALD', 'Al2O3_ALD'], 'Si').common.includes('ALD'));
  assert.deepEqual(P0.check(['MgF2_film', 'Al2O3_ALD'], 'Si').common.filter(x => x === 'ALD'), []);
  assert.deepEqual(P0.check([], 'Si').interfaces, []);
  for (const [t, f] of [['PEALD', 'ALD'], ['ALD (plasma-assisted)', 'ALD'], ['Thermal evaporation', 'Evaporation'], ['Reactive magnetron sputtering', 'Sputtering'], ['PECVD', 'CVD'], [null, null]]) assert.equal(P.family(t), f);
});

test('published designs match their records and load in the designer', () => {
  const byId = Object.fromEntries(materials.materials.map(m => [m.id, m]));
  const designs = db.records.filter(r => r.design);
  assert.ok(designs.length >= 3);
  for (const r of designs) {
    const d = r.design, what = r.id;
    assert.ok(r.order_stated && ['full text', 'database entry'].includes(r.evidence), `${what}: a design needs the order and every thickness from the source`);
    assert.ok(typeof d.name === 'string' && d.name.length && typeof d.substitutions === 'string', `${what}: name and substitutions`);
    assert.ok(['ar', 'hr'].includes(d.goal), `${what}: goal`);
    assert.equal(byId[d.substrate] && byId[d.substrate].role, 'substrate', `${what}: substrate ${d.substrate}`);
    assert.ok(r.substrates.includes(db.materials[d.substrate]), `${what}: substrate chemistry`);
    // Same layers as the record, read from the air side.
    assert.deepEqual(d.layers_from_air.map(([id]) => db.materials[id]), [...r.layers].reverse(), `${what}: layer chemistries`);
    for (const [id, nm] of d.layers_from_air) {
      assert.ok(byId[id] && ['layer', 'metal'].includes(byId[id].role), `${what}: ${id} is not a designer layer`);
      assert.ok(nm > 0 && nm < 2000, `${what}: ${id} thickness`);
    }
    const [lo, hi] = d.band_nm;
    assert.ok(hi - lo >= 10, `${what}: band`);
    for (const id of [d.substrate, ...d.layers_from_air.map(x => x[0])]) {
      const [a, b] = byId[id].range;
      assert.ok(a <= lo && b >= hi, `${what}: ${id} data do not cover ${lo} to ${hi} nm`);
    }
    // Loaded, every interface is reported by this record.
    const c = P0.check(d.layers_from_air.map(x => x[0]), d.substrate);
    for (const x of c.interfaces) if (x.level !== 'same') assert.ok(x.level === 'direct' && x.records.includes(r), `${what}: interface ${x.position} is ${x.level}`);
  }
  // Zheng 2026: published thicknesses, air side first.
  const z = db.records.find(r => r.id === 'zheng2026-iad-bbar').design;
  assert.deepEqual(z.layers_from_air.map(x => x[1]), [116.63, 21.82, 27.74, 141.68, 21.89, 21.91, 100.16]);
});
