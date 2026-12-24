// The visitor's own materials for the Coating designer: reads measured index values, checks them, and turns them into a material the
// engine can use. Shared by the designer, its form, the report, the worker and the checks. Nothing here sends data anywhere.
//
// A spec is what a design link carries: { n: name, r: 'l' film | 's' substrate, b: library material (optional), d: values }.
// d holds "wavelength~n~k" (nm), joined by "!", because these characters stay short in a link.
//   two or more values   a measured curve, straight lines between the values, no result outside them
//   one value, with b    the curve of the library material, moved up or down to pass through the value
//   one value, without b the same index at every wavelength
(function (root, factory) {
  const E = typeof module === 'object' && module.exports ? require('./coating-engine.js') : root.CoatingEngine;
  const api = factory(E);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.CoatingOwn = api;
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const MAX_VALUES = 120, MAX_LINES = 20000, MAX_MATERIALS = 12, FLAT = [250, 2000];
  const LIMITS = { l: { n: [1, 5], k: 1, what: 'a film' }, s: { n: [0.5, 8], k: 8, what: 'a substrate' } };
  const fail = text => { throw new RangeError(text); };
  const tidy = (x, digits) => +x.toPrecision(digits);

  // Letters, numbers and signs only; control characters and marks that change the writing direction are removed.
  const cleanName = (name, role) => String(name == null ? '' : name).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40).trim()
    || (role === 's' ? 'My substrate' : 'My film');

  // ---------- reading pasted text or a file ----------
  const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
  // Splits a line into fields. Decimal commas are read when another sign separates the columns ("500;2,35" or "500 2,35").
  function fields(line, lineNumber) {
    const comma = s => s.trim().replace(',', '.');
    if (/[;\t]/.test(line)) return line.split(/[;\t]/).map(comma).filter(Boolean);
    const words = line.trim().split(/\s+/);
    if (words.length > 1 && words.every(w => !w.endsWith(',') && !w.startsWith(',') && (w.match(/,/g) || []).length < 2)) return words.map(comma);
    const parts = line.split(/[,\s]+/).filter(Boolean);
    if (line.includes(',') && parts.length > 2 && parts.every(p => /^\d+$/.test(p))) fail(`Line ${lineNumber}: commas separate both the columns and the decimals. Use a space or a semicolon between the columns.`);
    return parts;
  }
  // Returns { rows: [[nm, n, k]], unit, notes }. Rows are sorted by wavelength. Throws with a sentence for the visitor.
  function read(text) {
    const lines = String(text).replace(/^\ufeff/, '').split(/\r\n|\r|\n/), nRows = [], kRows = [], notes = [];
    if (lines.length > MAX_LINES) fail(`The file has more than ${MAX_LINES} lines.`);
    let unit = null, onlyK = false;
    lines.forEach((full, i) => {
      const line = full.replace(/(#|\/\/|%).*$/, '');
      if (!line.trim()) return;
      const f = fields(line, i + 1);
      if (!f.length) return;
      if (!NUMBER.test(f[0])) { // a heading
        const h = line.toLowerCase(), words = h.split(/[^a-z0-9µμ]+/).filter(Boolean);
        if (/^\d/.test(f[0]) && (f.length > 3 ? false : f.slice(1).every(x => NUMBER.test(x)))) fail(`Line ${i + 1} is not a row of numbers.`); // a typing error, not a heading
        if (words.some(w => /^(e1|e2|eps\d?|eps[ri]|epsilon\d?|psi|delta)$/.test(w)) || /[εψΔδ]/.test(line)) fail('The heading names other quantities. Give the refractive index n and the absorption k.');
        if (words.includes('n') && words.includes('k') && words.indexOf('k') < words.indexOf('n')) fail('The columns have to be in the order wavelength, n, k.');
        if (/angstrom|å|\bev\b/.test(h)) fail('Give the wavelengths in nm or µm.');
        if (/µm|μm|\bum\b|micron|micromet/.test(h)) unit = 'µm'; else if (/\bnm\b|nanomet/.test(h)) unit = 'nm';
        if (nRows.length) { if (words.includes('k') && !words.includes('n') && !onlyK) onlyK = true; else fail(`Line ${i + 1} is not a row of numbers.`); }
        return;
      }
      if (f.length > (onlyK ? 2 : 3)) fail(`Line ${i + 1} has ${f.length} columns. Use wavelength, n and k.`);
      if (f.length < 2) fail(`Line ${i + 1} needs a wavelength and n, for example 550 2.35.`);
      if (!f.every(x => NUMBER.test(x))) fail(`Line ${i + 1} is not a row of numbers.`);
      (onlyK ? kRows : nRows).push(f.map(Number));
    });
    if (!nRows.length) fail('Enter at least one line: wavelength and n.');
    const withK = nRows.filter(r => r.length > 2).length;
    if (withK && withK < nRows.length) fail(`${withK} of ${nRows.length} lines have a value for k. Give k on every line or on none.`);
    if (!unit) unit = Math.max(...nRows.map(r => r[0])) < 30 ? 'µm' : 'nm';
    const scale = unit === 'µm' ? 1000 : 1;
    const sorted = list => {
      const out = [];
      for (const r of list.map(([w, ...v]) => [+(w * scale).toFixed(3), ...v]).sort((a, b) => a[0] - b[0])) {
        const last = out[out.length - 1];
        if (last && last[0] === r[0]) { if (last[1] !== r[1] || (last[2] || 0) !== (r[2] || 0)) fail(`${r[0]} nm has two different values.`); } else out.push(r);
      }
      return out;
    };
    let rows = sorted(nRows);
    if (kRows.length) { // refractiveindex.info writes n and k as two lists
      const k = sorted(kRows);
      if (k[0][0] > rows[0][0] || k[k.length - 1][0] < rows[rows.length - 1][0]) fail('The list of k covers fewer wavelengths than the list of n.');
      rows = rows.map(([w, n]) => [w, n, line(k, 1, w)]);
    }
    if (rows.some(r => r[2] < 0 && r[2] >= -0.01)) notes.push('Small negative k values are set to 0.');
    rows = rows.map(([w, n, k = 0]) => [w, n, k < 0 && k >= -0.01 ? 0 : k]);
    return { rows, unit, notes, hasK: rows.some(r => r[2] > 0), kGiven: withK > 0 || kRows.length > 0 };
  }
  // Straight line between the rows, for column c.
  function line(rows, c, x) {
    let i = 1; while (i < rows.length - 1 && rows[i][0] < x) i++;
    if (rows.length < 2) return rows[0][c];
    const a = rows[i - 1], b = rows[i]; return a[c] + (b[c] - a[c]) * (x - a[0]) / (b[0] - a[0]);
  }

  // A link has to stay short: keep the rows that straight lines need to follow the data. Noise needs every row, so noisy data are averaged
  // in groups instead: picking single noisy rows would move the whole curve. Returns the rows and the largest changes.
  function thin(rows) {
    const full = rows.map(([w, n, k]) => [w, +n.toFixed(5), tidy(k, 3)]);
    let kept = full, averaged = false;
    const keep = tol => {
      const on = new Set([0, full.length - 1]), todo = [[0, full.length - 1]];
      while (todo.length) {
        const [a, b] = todo.pop(); let worst = 1, at = -1;
        for (let i = a + 1; i < b; i++) {
          const ends = [full[a], full[b]], [w, n, k] = full[i];
          const e = Math.max(Math.abs(line(ends, 1, w) - n) / tol, Math.abs(line(ends, 2, w) - k) / Math.max(tol / 10, 0.01 * k));
          if (e > worst) { worst = e; at = i; }
        }
        if (at > 0) { on.add(at); todo.push([a, at], [at, b]); }
      }
      return full.filter((_, i) => on.has(i));
    };
    if (full.length > 40) for (const tol of [1e-4, 2e-4, 5e-4]) { kept = keep(tol); if (kept.length <= MAX_VALUES) break; }
    if (kept.length > MAX_VALUES) {
      averaged = true; kept = [];
      for (let g = 0; g < MAX_VALUES; g++) {
        const part = full.slice(Math.round(g * full.length / MAX_VALUES), Math.round((g + 1) * full.length / MAX_VALUES)), mean = c => part.reduce((s, r) => s + r[c], 0) / part.length;
        const w = g === 0 ? full[0][0] : g === MAX_VALUES - 1 ? full[full.length - 1][0] : +mean(0).toFixed(3); // the range stays the same
        kept.push([w, +mean(1).toFixed(5), tidy(mean(2), 3)]);
      }
    }
    const change = c => kept.length === full.length ? 0 : Math.max(...full.map(r => Math.abs(line(kept, c, r[0]) - r[c])));
    return { rows: kept, from: full.length, averaged, dn: change(1), dk: change(2) };
  }

  // ---------- specs ----------
  // One value keeps a stated k = 0; without k, the library's k is used.
  const pack = rows => rows.map(([w, n, k]) => k || (k === 0 && rows.length === 1) ? `${w}~${n}~${k}` : `${w}~${n}`).join('!');
  function unpack(d) {
    if (typeof d !== 'string' || d.length > 8000) fail('The values cannot be read.');
    const rows = d.split('!').map(x => x.split('~'));
    if (rows.length > MAX_VALUES || rows.some(r => r.length < 2 || r.length > 3 || !r.every(x => NUMBER.test(x)))) fail('The values cannot be read.');
    const out = rows.map(r => [+r[0], +r[1], r[2] === undefined ? (rows.length > 1 ? 0 : undefined) : +r[2]]);
    if (out.some((r, i) => i && r[0] <= out[i - 1][0])) fail('The wavelengths are not in order.');
    return out;
  }
  const spec = (name, role, base, rows) => { const s = { n: cleanName(name, role), r: role }; if (base) s.b = base; s.d = pack(rows); return s; };
  // The name of a material comes from its content, so two different materials never share one and a changed value gives a new one.
  function idOf(s) {
    const text = JSON.stringify([s.n, s.r, s.b || '', s.d]); let h = 0x811c9dc5, g = 0x1b873593;
    for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); h = Math.imul(h ^ c, 0x01000193) >>> 0; g = Math.imul(g ^ c, 0x85ebca6b) >>> 0; g = (g ^ g >>> 13) >>> 0; }
    return 'own-' + h.toString(36) + g.toString(36);
  }

  // Checks a spec and returns the material. library: the site's own materials.
  function make(input, library) {
    if (!input || !LIMITS[input.r]) fail('The material cannot be read.');
    const role = input.r, L = LIMITS[role], rows = unpack(input.d), base = input.b ? library[input.b] : null;
    if (input.b && (!Object.hasOwn(library, input.b) || base.role !== (role === 's' ? 'substrate' : 'layer'))) fail('The library material is not known.');
    const s = spec(input.n, role, input.b, rows);
    for (const [w, n, k = 0] of rows) {
      if (!(w >= 100 && w <= 30000)) fail(`${w} nm is outside 100 to 30000 nm. Give the wavelengths in nm or µm.`);
      if (!(n >= L.n[0] && n <= L.n[1])) fail(`n = ${n} at ${w} nm is outside ${L.n[0]} to ${L.n[1]}, the range for ${L.what}.`);
      if (!(k >= 0 && k <= L.k)) fail(`k = ${k} at ${w} nm is outside 0 to ${L.k}, the range for ${L.what}.${role === 'l' && k > 1 ? ' Metal films are not supported here.' : ''}`);
    }
    const rec = { id: idOf(s), label: s.n + ' (own)', role: role === 's' ? 'substrate' : 'layer', own: true, like: input.b || null, spec: s, values: rows, reference: '', doi: null, source: 'entered by the user' };
    const [w, n, k] = rows[0], who = ' Entered by the user, not checked by Elyvris.';
    if (rows.length > 1) {
      Object.assign(rec, { range: [w, rows[rows.length - 1][0]], n: { table: rows.map(r => [r[0], r[1]]) }, k: { table: rows.map(r => [r[0], r[2]]) },
        note: `Own data: ${rows.length} values from ${w} to ${rows[rows.length - 1][0]} nm, with straight lines between them${rows.some(r => r[2] > 0) ? '' : '; k = 0'}.` + who });
      return E.library({ materials: [rec] })[rec.id];
    }
    if (!base) {
      Object.assign(rec, { range: [...FLAT], n: { table: [[w, n]] }, k: { table: [[w, k || 0]] }, note: `Own value: n = ${n}${k ? `, k = ${k}` : ', k = 0'}, the same at every wavelength.` + who });
      return E.library({ materials: [rec] })[rec.id];
    }
    if (!base.covers(w, w)) fail(`${base.label} has data from ${Math.round(base.range[0])} to ${Math.round(base.range[1])} nm, so its curve cannot be moved to a value at ${w} nm.`);
    const shift = n - base.nk(w).n;
    for (let i = 0; i <= 200; i++) { const x = base.range[0] + (base.range[1] - base.range[0]) * i / 200; if (base.nk(x).n + shift < L.n[0]) fail(`With n = ${n} at ${w} nm the curve of ${base.label} would fall below ${L.n[0]}. Check the value, or choose another library material.`); }
    Object.assign(rec, { range: [...base.range], shift, note: `Own value: n = ${n}${k === undefined ? '' : `, k = ${k}`} at ${w} nm. The curve of the library's ${base.label}, moved by ${shift < 0 ? '−' : '+'}${Math.abs(shift).toFixed(3)}; ${k === undefined ? 'k is the library\'s' : 'k is the same at every wavelength'}.` + who });
    return Object.freeze({ ...rec, nk: x => { const q = base.nk(x); return { n: q.n + shift, k: k === undefined ? q.k : k }; }, covers: base.covers });
  }

  // The own materials of a design link (its key "o"), checked. A link with a layer or substrate that cannot be used is refused, because
  // leaving it out would show another coating.
  function fromLink(s, library) {
    if (!s || typeof s !== 'object' || [s.m, s.l].some(x => x != null && !Array.isArray(x)) || (s.l || []).some(x => !Array.isArray(x))) fail('The design in this link cannot be read.');
    if ((s.f != null || s.t != null) && !(s.t - s.f >= 10 && s.f >= 100 && s.t <= 30000)) fail('The link has no usable wavelength band.');
    if (s.g === 'filter' || s.g === 'split') { const wrong = E.goalProblem(E.readGoal(s)); if (wrong) fail('The goal in this link cannot be used. ' + wrong); }
    const list = s.o === undefined ? [] : s.o;
    if (!Array.isArray(list) || list.length > MAX_MATERIALS) fail('The own materials of this link cannot be read.');
    const mats = list.map(x => make(x, library)), known = new Set(mats.map(m => m.id));
    const named = [s.s, ...(s.m || []), ...(s.l || []).map(x => x && x[0])].filter(id => typeof id === 'string' && id.startsWith('own-'));
    if (named.some(id => !known.has(id))) fail('The link names a material it does not carry.');
    const roleOf = id => (mats.find(m => m.id === id) || (Object.hasOwn(library, String(id)) ? library[id] : {})).role, layers = s.l || [];
    if (s.s != null && roleOf(s.s) !== 'substrate') fail('The substrate in this link is not in the library.');
    if (layers.some(x => !['layer', 'metal'].includes(roleOf(x[0])))) fail('A layer material in this link is not in the library.');
    if (layers.some(x => typeof x[1] !== 'number' || !(x[1] >= 0 && x[1] <= 1e5))) fail('A layer in this link has no usable thickness.');
    if (layers.length > E.MAX_LAYERS) fail(`This link has more than ${E.MAX_LAYERS} layers.`);
    return mats;
  }
  const merge = (library, mats) => ({ ...library, ...Object.fromEntries(mats.map(m => [m.id, m])) });

  return Object.freeze({ read, thin, spec, make, fromLink, merge, cleanName, MAX_VALUES, MAX_MATERIALS });
});
