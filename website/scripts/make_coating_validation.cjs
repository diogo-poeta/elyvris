// Published coatings, calculated against measured: fills coating-validation.json and the chart and table of coating-validation.html.
// Run: node website/scripts/make_coating_validation.cjs     The check is in check-coating-engine.cjs.
const fs = require('node:fs'), path = require('node:path'), web = path.join(__dirname, '..');
const E = require('../coating-engine.js'), O = require('../coating-own.js'), lib = E.library(require('../coating-materials.json'));
const AIR = E.constant(1), mean = a => a.reduce((x, y) => x + y, 0) / a.length, round = x => +x.toFixed(4);
const substrate = id => id === 'PMMA' ? E.constant(1.49) : lib[id];
const stackOf = c => c.pair ? Array.from({ length: c.pairs }, () => c.pair).flat() : c.layers;

// The library's curve moved up or down so that n equals the stated value at its wavelength.
function stated(m, [n, nm]) {
  if (!nm) return E.constant(n);
  const d = n - m.nk(nm).n; return { ...m, nk: x => { const q = m.nk(x); return { n: q.n + d, k: q.k }; } };
}
// faces 1: the coated face alone; 2: both faces coated; 'bare': one coated face and one bare face.
// The glass is thick: the intensities of the two faces are added, without interference between them.
function sample(layers, sub, faces, nm, angle, pol) {
  if (angle && !pol) { const s = sample(layers, sub, faces, nm, angle, 's'), p = sample(layers, sub, faces, nm, angle, 'p'); return { R: (s.R + p.R) / 2, T: (s.T + p.T) / 2 }; } // the faces are added for each polarisation
  const a = E.at({ layers, substrate: sub }, nm, angle, pol);
  if (faces === 1) return a;
  const inner = Math.asin(Math.sin(angle * Math.PI / 180) / sub.nk(nm).n) * 180 / Math.PI, out = l => E.at({ layers: l, substrate: AIR, ambient: sub }, nm, inner, pol);
  const g = out([...layers].reverse()).R, b = faces === 2 ? { R: g, T: a.T } : out([]), q = 1 - g * b.R;
  return { R: a.R + a.T ** 2 * b.R / q, T: a.T * b.T / q };
}
function value(c, m, layers, step = 1) {
  const p = (m.band ? E.grid(...m.band, step) : [m.at]).map(nm => sample(layers, substrate(c.substrate), c.faces, nm, c.angle));
  return 100 * (m.q === 'Rmin' ? Math.min(...p.map(x => x.R)) : mean(p.map(x => x[m.q])));
}
function random(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function calculate(c) {
  const films = pick => stackOf(c).map(([m, thickness]) => ({ material: pick(m), thickness })), A = films(m => lib[c.lib[m]]);
  for (const m of c.measured) { const miss = E.gaps(A.map(l => l.material), ...(m.band || [m.at, m.at])); if (miss.length) throw new Error(`${c.id}: no data for ${miss.map(x => x.label)}`); }
  const B = c.paper_n && films(m => stated(lib[c.lib[m]], c.paper_n[m])), D = c.alt && films(m => lib[c.alt[m] || c.lib[m]]);
  const u = random(11), g = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
  const runs = Array.from({ length: 400 }, () => A.map(l => ({ ...l, thickness: l.thickness * (1 + 0.02 * g()) })));
  return c.measured.map(m => { const r = runs.map(x => value(c, m, x, 5)).sort((x, y) => x - y);
    return { library: round(value(c, m, A)), paperIndex: B ? round(value(c, m, B)) : null, low: round(r[20]), high: round(r[379]), ...(D && { other: round(value(c, m, D)) }) }; });
}

// ---------- page ----------
const GROUPS = { visible: 'Anti-reflection, visible and near infrared', uv: 'Anti-reflection, ultraviolet', laser: 'Anti-reflection, one laser line', mirror: 'Mirrors' };
// The films with the index the publication states, as the visitor's own materials of the designer.
const SUB = { PMMA: O.make(O.spec('PMMA', 's', '', [[550, 1.49, 0]]), lib) };
function ownFilms(c, data) {
  return Object.fromEntries(Object.entries(c.paper_n || {}).map(([m, [n, nm]]) => [m, O.make(O.spec(`${lib[c.lib[m]].label.replace(/ \(.*/, '')}, ${data.papers[c.paper].short}`, 'l', nm ? c.lib[m] : '', [nm ? [nm, n] : [550, n, 0]]), lib)])); // no k: the library's
}
const link = (c, films = {}) => {
  const of = m => films[m] ? films[m].id : c.lib[m], used = [SUB[c.substrate], ...Object.values(films)].filter(Boolean).map(m => m.spec), layers = stackOf(c).map(([m, d]) => [of(m), d]);
  return 'coating.html#d=' + encodeURIComponent(JSON.stringify({ g: c.group === 'mirror' ? 'hr' : 'ar', f: c.window?.[0] ?? c.measured[0].band[0], t: c.window?.[1] ?? c.measured[0].band[1], a: c.angle, p: 'avg',
    s: SUB[c.substrate]?.id ?? c.substrate, m: [...new Set(layers.map(l => l[0]))], c: layers.length, l: layers, ...(used.length && { o: used }) }));
};
const what = m => m.q === 'Rmin' ? 'Lowest R, near 310 nm' : `${m.band ? 'Mean ' : ''}${m.q}, ${m.band ? m.band.join(' to ') : m.at} nm`;
const digits = m => m.limit ? 3 : 2;
const diff = (x, m) => m.limit ? '' : ` <span class="cv-diff">${x - m.value < 0 ? '−' : '+'}${Math.abs(x - m.value).toFixed(2)}</span>`;
const AXIS = [0.05, 40], pos = v => (100 * Math.log(v / AXIS[0]) / Math.log(AXIS[1] / AXIS[0])).toFixed(2) + '%';
const lost = (c, m, v) => m.q === 'T' || c.group === 'mirror' ? 100 - v : v; // light that does not go where it should

function chart(data) {
  let h = '';
  for (const g of Object.keys(GROUPS)) {
    const rows = data.coatings.filter(c => c.group === g && !c.measured[0].limit); if (!rows.length) continue;
    h += `\n          <p class="cv-group">${GROUPS[g]}</p>`;
    for (const c of rows) {
      const m = c.measured[0];
      const say = [`measured ${lost(c, m, m.value).toFixed(2)}%`, `library index ${lost(c, m, m.library).toFixed(2)}%`, m.paperIndex === null ? '' : `index of the publication ${lost(c, m, m.paperIndex).toFixed(2)}%`].filter(Boolean).join(', ');
      h += `\n          <div class="cv-row" title="${c.name}: ${say}"><span class="cv-name">${c.name} <small>${data.papers[c.paper].short}</small></span><span class="cv-track">`
        + `${m.paperIndex === null ? '' : `<i class="cv-own" style="left:${pos(lost(c, m, m.paperIndex))}"></i>`}<i class="cv-lib" style="left:${pos(lost(c, m, m.library))}"></i><i class="cv-meas" style="left:${pos(lost(c, m, m.value))}"></i></span></div>`;
    }
  }
  return h + `\n          <div class="cv-row cv-axis"><span class="cv-name"></span><span class="cv-track">${[0.1, 1, 10].map(v => `<b style="left:${pos(v)}">${v}%</b>`).join('')}</span></div>\n          `;
}
function table(data) {
  let h = '';
  for (const g of Object.keys(GROUPS)) {
    h += `\n            <tr class="cv-head"><th scope="colgroup" colspan="6">${GROUPS[g]}</th></tr>`;
    for (const c of data.coatings.filter(x => x.group === g)) c.measured.forEach((m, i) => {
      const first = i ? '' : `<th scope="rowgroup" rowspan="${c.measured.length}">${c.name}<small>${data.papers[c.paper].short} · Open with <a href="${link(c)}">library index</a>${c.paper_n ? ` or <a href="${link(c, ownFilms(c, data))}">its index</a>` : ''}</small></th>`;
      h += `\n            <tr>${first}<td>${what(m)}</td><td class="cv-value">${m.text}${m.unc ? ` ± ${m.unc}` : ''}</td><td>${m.library.toFixed(digits(m))}${diff(m.library, m)}</td>`
        + `<td>${m.paperIndex === null ? 'not stated' : m.paperIndex.toFixed(digits(m)) + diff(m.paperIndex, m)}</td><td>${m.low.toFixed(digits(m))} to ${m.high.toFixed(digits(m))}</td></tr>`;
    });
  }
  return h + '\n          ';
}
const details = data => '\n' + data.coatings.map(c => `          <li><strong>${c.name}</strong> (${data.papers[c.paper].short}). ${stackOf(c).length > 13 || c.pair ? `${c.pairs} pairs of ${c.pair.map(([m, d]) => `${m.replace(/\d/g, x => '₀₁₂₃₄₅₆₇₈₉'[x])} ${d}`).join(' / ')} nm`
  : stackOf(c).map(([m, d]) => `${m.replace('Al2O3t', 'Al2O3').replace(/\d/g, x => '₀₁₂₃₄₅₆₇₈₉'[x])} ${d}`).join(' / ') + ' nm'}, air side first. ${c.note}</li>`).join('\n') + '\n        ';
const sources = data => '\n' + Object.values(data.papers).map(p => `          <li>${p.authors}, <a href="${p.url}" rel="noopener noreferrer">${p.title}</a>, ${p.journal}. ${p.process}.</li>`).join('\n') + '\n        ';
const fill = (html, name, text) => { const re = new RegExp(`(<!-- ${name} -->)[\\s\\S]*?(<!-- /${name} -->)`); if (!re.test(html)) throw new Error('No marker ' + name); return html.replace(re, (_, a, b) => a + text + b); };
const page = (html, data) => [['chart', chart], ['table', table], ['details', details], ['sources', sources]].reduce((h, [n, f]) => fill(h, n, f(data)), html);

module.exports = { calculate, page, ownFilms, link, sample, stackOf, substrate };
if (require.main === module) {
  const file = path.join(web, 'coating-validation.json'), data = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const c of data.coatings) calculate(c).forEach((r, i) => Object.assign(c.measured[i], r));
  fs.writeFileSync(file, JSON.stringify(data, null, 1).replace(/\[\s+([^\[\]{}]*?)\s+\]/g, (_, x) => '[' + x.replace(/\s*\n\s*/g, ' ') + ']') + '\n');
  const out = path.join(web, 'coating-validation.html');
  if (fs.existsSync(out)) fs.writeFileSync(out, page(fs.readFileSync(out, 'utf8').replace(/\r\n/g, '\n'), data));
  for (const c of data.coatings) for (const m of c.measured) console.log(c.id.padEnd(16), what(m).padEnd(24), String(m.value).padStart(7), m.library.toFixed(3).padStart(8), (m.paperIndex?.toFixed(3) ?? '-').padStart(8), `${m.low.toFixed(2)}-${m.high.toFixed(2)}`.padStart(14), m.other?.toFixed(3) ?? '');
  const main = data.coatings.map(c => c.measured[0]).filter(m => !m.limit), both = main.filter(m => m.paperIndex !== null), e = (m, k) => Math.abs(m[k] - m.value), med = a => a.sort((x, y) => x - y)[a.length >> 1];
  console.log({ coatings: data.coatings.length, publications: Object.keys(data.papers).length, both: both.length, paperCloser: both.filter(m => e(m, 'paperIndex') < e(m, 'library')).length,
    medianLibrary: med(both.map(m => e(m, 'library'))), medianPaper: med(both.map(m => e(m, 'paperIndex'))), maxLibrary: Math.max(...main.map(m => e(m, 'library'))), maxPaper: Math.max(...both.map(m => e(m, 'paperIndex'))), insideThicknessRange: main.filter(m => m.value >= m.low && m.value <= m.high).length });
}
