// The "Your own material" window of the Coating designer: reads the values, shows at once what was understood, and hands back a spec.
// The reading and all checks live in coating-own.js.
(() => {
  'use strict';
  const O = window.CoatingOwn, $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
  let opt = null, result = null, timer = 0;

  const role = () => $('own-role').value;
  const nm = x => String(+x.toFixed(1));

  // opt: { library, films, substrates, band: [from, to], spec (when editing), uses: id => number of layers, save(spec, swap), remove() }
  function open(options) {
    opt = options; result = null;
    const s = opt.spec;
    $('own-title').textContent = s ? 'Edit your material' : 'Your own material';
    $('own-name').value = s ? s.n : ''; $('own-role').value = s ? s.r : 'l'; $('own-role').disabled = !!s;
    $('own-text').value = s ? s.d.split('!').map((x, i, a) => x.split('~').concat(/~[^!]*~/.test(s.d) && x.split('~').length < 3 && a.length > 1 ? ['0'] : []).join('  ')).join('\n') : '';
    $('own-file').value = ''; $('own-remove').hidden = !s; $('own-save').textContent = s ? 'Save' : 'Add'; $('own-swap').checked = true;
    bases(s ? s.b || '' : ''); update();
    $('own').showModal(); $('own-name').focus();
  }
  function bases(chosen) {
    const sel = $('own-base'); sel.innerHTML = ''; sel.add(new Option('None of these', ''));
    for (const id of role() === 's' ? opt.substrates : opt.films) sel.add(new Option(opt.library[id].label, id));
    sel.value = chosen;
  }

  function update() {
    clearTimeout(timer); result = null;
    const say = $('own-say'), text = $('own-text').value, base = $('own-base').value, uses = !opt.spec && role() === 'l' && base ? opt.uses(base) : 0;
    $('own-swap-row').hidden = !uses;
    if (uses) $('own-swap-name').textContent = `Use it in place of ${opt.library[base].label} (${uses} ${uses === 1 ? 'layer' : 'layers'})`;
    say.dataset.kind = ''; $('own-save').disabled = true; $('own-plot').setAttribute('hidden', '');
    if (!text.trim()) { say.textContent = ''; return; }
    try {
      const data = O.read(text), one = data.rows.length === 1, t = O.thin(data.rows);
      if (one && !data.kGiven) t.rows[0].length = 2; // no k: the library's is used
      const spec = O.spec($('own-name').value, role(), base, t.rows), m = O.make(spec, opt.library);
      const [from, to] = opt.band, lines = [], many = data.rows.length > 1;
      if (many) {
        lines.push(`${data.rows.length} values, ${nm(m.range[0])} to ${nm(m.range[1])} nm${data.unit === 'µm' ? ' (read as µm)' : ''}, with straight lines between them.`);
        const gap = Math.max(...data.rows.slice(1).map((r, i) => r[0] - data.rows[i][0]));
        if (gap > 50) lines.push(`Largest step: ${nm(gap)} nm. Closer values are safer where n changes fast.`);
      } else lines.push(base ? `One value. The curve of ${opt.library[base].label} is moved by ${m.shift < 0 ? '−' : '+'}${Math.abs(m.shift).toFixed(3)} to pass through it.`
        : 'One value, used at every wavelength. Choose the closest library material to give it a realistic curve.');
      if (one && base) { lines.push(data.kGiven ? 'Your k is used at every wavelength.' : 'k is taken from the library.'); if (Math.abs(m.shift) > 0.25) { lines.push('That is a large move: check the value and the library material.'); say.dataset.kind = 'warn'; } }
      else if (!data.hasK) lines.push(data.kGiven ? 'k is 0 everywhere, so no absorption.' : 'No k given, so no absorption.');
      const small = x => x < 1e-4 ? '0.0001' : x.toPrecision(2), dk = t.dk > 5e-5 ? ` and k by at most ${small(t.dk)}` : '';
      if (t.averaged) { lines.push(`The values are noisy, so they are averaged in ${t.rows.length} groups. Single values differ from that by up to ${small(t.dn)} in n${t.dk > 5e-5 ? ` and ${small(t.dk)} in k` : ''}. A smooth fit of your data is better.`); say.dataset.kind = 'warn'; }
      else if (t.rows.length < t.from) lines.push(`${t.rows.length} of them are kept, which changes n by at most ${small(t.dn)}${dk}.`);
      lines.push(...data.notes);
      const c = (from + to) / 2;
      if (m.covers(from, to)) lines.push(`At ${nm(c)} nm: n = ${m.nk(c).n.toFixed(4)}.`);
      else { lines.push(`It does not cover your band, ${from} to ${to} nm. You can add it, but the band has to change before it can be used.`); say.dataset.kind = 'warn'; }
      say.textContent = lines.join(' ');
      result = m; $('own-save').disabled = false; plot(m, data.rows, base ? opt.library[base] : null);
    } catch (err) { say.textContent = err.message; say.dataset.kind = 'error'; }
  }

  // n against wavelength, with the library material beside it: a wrong column or unit shows at once.
  function plot(m, rows, base) {
    const svg = $('own-plot'), W = 460, H = 150, L = 46, R = 10, T = 10, B = 24; svg.innerHTML = '';
    const el = (tag, a, text) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; svg.append(e); return e; };
    const a = Math.max(m.range[0], Math.min(opt.band[0], rows[0][0]) - 20), b = Math.min(m.range[1], Math.max(opt.band[1], rows[rows.length - 1][0]) + 20);
    const curve = x => { const f = Math.max(a, x.range[0]), t = Math.min(b, x.range[1]); return t > f ? Array.from({ length: 121 }, (_, i) => { const w = f + (t - f) * i / 120; return [w, x.nk(w).n]; }) : []; };
    const own = curve(m), lib = base ? curve(base) : [], all = [...own, ...lib].map(p => p[1]); if (!own.length) return;
    let lo = Math.min(...all), hi = Math.max(...all); const pad = Math.max(0.01, (hi - lo) * 0.12); lo -= pad; hi += pad;
    const x = w => L + (w - a) / (b - a) * (W - L - R), y = n => T + (hi - n) / (hi - lo) * (H - T - B), path = p => p.map((q, i) => (i ? 'L' : 'M') + x(q[0]).toFixed(1) + ' ' + y(q[1]).toFixed(1)).join('');
    for (const f of [0.1, 0.5, 0.9]) { const n = lo + (hi - lo) * f; el('line', { x1: L, x2: W - R, y1: y(n), y2: y(n), class: 'op-grid' }); el('text', { x: L - 6, y: y(n) + 4, 'text-anchor': 'end' }, n.toFixed(hi - lo < 0.1 ? 3 : 2)); }
    el('text', { x: L, y: H - 6 }, nm(a) + ' nm'); el('text', { x: W - R, y: H - 6, 'text-anchor': 'end' }, nm(b) + ' nm');
    if (lib.length) el('path', { d: path(lib), class: 'op-lib' });
    el('path', { d: path(own), class: 'op-own' });
    if (rows.length <= 40) for (const r of rows) el('circle', { cx: x(r[0]), cy: y(r[1]), r: 3, class: 'op-dot' });
    svg.removeAttribute('hidden'); $('own-key-lib').hidden = !lib.length; if (lib.length) $('own-key-lib').textContent = base.label + ', library';
    svg.setAttribute('aria-label', `Refractive index of your material${lib.length ? ' and of ' + base.label : ''}, ${nm(a)} to ${nm(b)} nm`);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const box = $('own'), soon = () => { clearTimeout(timer); $('own-save').disabled = true; timer = setTimeout(update, 200); };
    for (const id of ['own-text', 'own-name']) $(id).addEventListener('input', soon);
    $('own-role').addEventListener('change', () => { bases(''); update(); });
    $('own-base').addEventListener('change', update);
    $('own-file').addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 1e6) { $('own-say').textContent = 'The file is larger than 1 MB. Save only the wavelength, n and k columns as text.'; $('own-say').dataset.kind = 'error'; return; }
      $('own-text').value = await f.text(); if (!$('own-name').value) $('own-name').value = f.name.replace(/\.[^.]*$/, '').slice(0, 40); update();
    });
    $('own-form').addEventListener('submit', e => { e.preventDefault(); update(); if (!result) return; const m = result; box.close(); opt.save(m.spec, !$('own-swap-row').hidden && $('own-swap').checked); });
    $('own-cancel').addEventListener('click', () => box.close());
    $('own-remove').addEventListener('click', () => { const problem = opt.remove(); if (problem) { $('own-say').textContent = problem; $('own-say').dataset.kind = 'error'; } else box.close(); });
  });
  window.CoatingOwnForm = Object.freeze({ open });
})();
