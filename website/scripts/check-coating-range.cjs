// Repeats the test behind the "First run" range of the Coating designer: do published measurements lie inside a range whose error sizes were chosen without their publication?
// Library index: the index error of a film is the RMS gap between stated and library index in the other publications, for films below and above n = 1.8. No spectrum is used.
// Index of the publication: the smallest index error of a list that holds at least 90 % of the coatings of the other publications.
// Thickness errors: 2 % for each layer and 1 % for the whole run. Range: 5 to 95 % of 4000 runs (with 400 the counts still change with the random numbers), and always the value without errors. Compares the result with coating-engine.js and coating-validation.html.
// Run: node website/scripts/check-coating-range.cjs   (add "list" to see every coating)
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const E = require('../coating-engine.js'), G = require('./make_coating_validation.cjs'), lib = E.library(require('../coating-materials.json')), { coatings } = require('../coating-validation.json');
const D = E.INDEX_DOUBT, mean = a => a.reduce((x, y) => x + y, 0) / a.length, rms = a => Math.sqrt(mean(a.map(x => x * x))), middle = c => { const m = c.measured[0]; return m.band ? (m.band[0] + m.band[1]) / 2 : m.at || 550; };
const gaps = [], seen = new Set();
for (const c of coatings) for (const [m, [n, nm]] of Object.entries(c.paper_n || {})) {
  const L = lib[c.lib[m]].nk(nm || middle(c)).n, key = [c.paper, m, n].join(); // one value for each film and publication
  if (!seen.has(key)) { seen.add(key); gaps.push({ paper: c.paper, high: L >= D.limit, d: n - L }); }
}
const sizes = without => Object.fromEntries([false, true].map(high => [high ? 'high' : 'low', rms(gaps.filter(g => g.high === high && g.paper !== without).map(g => g.d))]));
const library = c => m => lib[c.lib[m]];
const stated = c => m => { const [n, nm] = c.paper_n[m]; if (!nm) return E.constant(n); const b = lib[c.lib[m]], d = n - b.nk(nm).n; return { ...b, nk: x => { const q = b.nk(x); return { n: q.n + d, k: q.k }; } }; };
function range(c, film, sigma, count = 4000) {
  const m = c.measured[0], stack = G.stackOf(c), names = [...new Set(stack.map(l => l[0]))], u = E.rng(77), normal = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
  const nms = m.band ? E.grid(...m.band, Math.max(5, (m.band[1] - m.band[0]) / 24)) : [m.at], sub = G.substrate(c.substrate), mats = Object.fromEntries(names.map(x => [x, film(x)]));
  const one = size => {
    const run = 1 + size * 0.01 * normal(), dn = Object.fromEntries(names.map(x => [x, size * sigma(mats[x]) * normal()]));
    const layers = stack.map(([x, t]) => ({ material: mats[x], thickness: t * (run + size * 0.02 * normal()), dn: dn[x] })), v = nms.map(nm => G.sample(layers, sub, c.faces, nm, c.angle));
    return 100 * (m.q === 'Rmin' ? Math.min(...v.map(x => x.R)) : mean(v.map(x => x[m.q])));
  };
  const r = Array.from({ length: count }, () => one(1)).sort((a, b) => a - b), exact = one(0); // the range always holds the value without errors
  return [Math.min(exact, r[Math.floor(0.05 * count)]), Math.max(exact, r[Math.ceil(0.95 * count) - 1])];
}
// Inside, within the uncertainty that the authors give or the last digit they print.
const holds = (c, [a, b]) => { const m = c.measured[0], h = m.unc || 0.5 * 10 ** -(String(m.text).replace(/[^\d.]/g, '').split('.')[1] || '').length; return m.value + h >= a && m.value - h <= b; };
const tested = coatings.filter(c => !c.measured[0].limit), out = { library: [], own: [] }; let inLibrary = 0, inOwn = 0;
const note = (list, c, r, text) => { const ok = holds(c, r); if (!ok) list.push(c.id); if (process.argv[2] === 'list') console.log(c.id.padEnd(16), String(c.measured[0].value).padStart(6), ' range', r.map(x => x.toFixed(2)).join(' to '), ok ? ' inside ' : ' OUTSIDE', text); return ok; };
for (const c of tested) { const s = sizes(c.paper); inLibrary += note(out.library, c, range(c, library(c), m => m.nk(middle(c)).n < D.limit ? s.low : s.high), `library, ${s.low.toFixed(3)} and ${s.high.toFixed(3)}`); }
const known = tested.filter(c => c.paper_n), list = [0.02, 0.025, 0.03, 0.04], all = Object.fromEntries(known.map(c => [c.id, list.map(s => range(c, stated(c), () => s))])), chosen = new Set();
for (const c of known) {
  const rest = known.filter(x => x.paper !== c.paper), i = list.findIndex((_, j) => rest.filter(x => holds(x, all[x.id][j])).length >= 0.9 * rest.length);
  chosen.add(list[i]); inOwn += note(out.own, c, all[c.id][i], `its own index, ${list[i]}`);
}
const s = sizes(null), everyone = list.find((_, j) => known.filter(x => holds(x, all[x.id][j])).length >= 0.9 * known.length); console.log(`index gap to the library: ${s.low.toFixed(3)} below n = ${D.limit}, ${s.high.toFixed(3)} above; error for a known index: ${everyone}, without one publication ${[...chosen]}`);
console.log(`inside, library index: ${inLibrary} of ${tested.length}; index of the publication: ${inOwn} of ${known.length}. Outside: ${out.library} | ${out.own}`);
assert.deepEqual([+s.low.toFixed(2), +s.high.toFixed(2), everyone], [D.low, D.high, D.own]);
assert.deepEqual([[inLibrary, tested.length], [inOwn, known.length]], [[...D.held.library], [...D.held.own]]);
const html = fs.readFileSync(path.join(__dirname, '../coating-validation.html'), 'utf8');
for (const t of [`Index of the publication: ${inOwn} of ${known.length} inside`, `Library index: ${inLibrary} of ${tested.length} inside`]) assert.ok(html.includes(t), 'the page does not say: ' + t);
console.log('the engine and the page say the same');
