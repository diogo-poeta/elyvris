// Coating designer page: inputs, chart, layer table, tolerance, exports. The optics live in coating-engine.js;
// designs and tolerance checks run in coating-worker.js so the page stays responsive.
(() => {
  'use strict';
  const E = window.CoatingEngine;
  const $ = id => document.getElementById(id);
  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const fmt = (x, d = 2) => (x * 100).toFixed(d) + ' %';

  let lib = null, layerIds = [], stackIds = [], substrateIds = [], fab = null;
  const state = { goal: 'ar', from: 420, to: 680, angle: 0, pol: 'avg', substrate: 'NBK7', materials: ['MgF2', 'Ta2O5'], count: 4, layers: [] };
  let tol = null, busy = false;

  // ---------- worker ----------
  let worker = null, nextId = 0;
  const pending = new Map();
  function ask(msg) {
    if (!worker) {
      worker = new Worker('coating-worker.js?v=4');
      worker.onmessage = e => { const p = pending.get(e.data.id); if (p) { pending.delete(e.data.id); e.data.ok ? p.resolve(e.data) : p.reject(new Error(e.data.error)); } };
    }
    return new Promise((resolve, reject) => { const id = ++nextId; pending.set(id, { resolve, reject }); worker.postMessage({ ...msg, id }); });
  }

  // ---------- helpers ----------
  const goalOf = () => ({ kind: state.goal, from: state.from, to: state.to, angle: state.angle, pol: state.pol });
  const stackOf = (layers = state.layers) => ({ layers: layers.map(l => ({ material: lib[l.material], thickness: l.thickness })), substrate: lib[state.substrate] });
  const centre = () => (state.from + state.to) / 2;
  const view = () => {
    const pad = Math.max(20, (state.to - state.from) * 0.15);
    const lo = Math.max(...[state.substrate, ...state.layers.map(l => l.material)].map(id => lib[id].range[0]));
    const hi = Math.min(...[state.substrate, ...state.layers.map(l => l.material)].map(id => lib[id].range[1]));
    return { from: Math.max(lo, state.from - pad), to: Math.min(hi, state.to + pad) };
  };
  function status(text, kind = '') { const s = $('status'); s.textContent = text; s.dataset.kind = kind; }
  function covers(id) { return lib[id].covers(state.from, state.to); }

  // ---------- inputs ----------
  function buildInputs() {
    $('substrate').innerHTML = '';
    for (const id of substrateIds) $('substrate').add(new Option(lib[id].label, id, false, id === state.substrate));
    const box = $('materials'); box.innerHTML = '';
    for (const id of layerIds) {
      const m = lib[id], lab = document.createElement('label'); lab.className = 'check';
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.value = id; cb.checked = state.materials.includes(id);
      const name = document.createElement('span'); name.className = 'm-name'; name.textContent = m.label;
      const n = document.createElement('span'); n.className = 'm-n'; n.dataset.id = id;
      lab.append(cb, name, n); box.append(lab);
      cb.addEventListener('change', () => { state.materials = [...box.querySelectorAll('input:checked')].map(x => x.value); save(); });
    }
    for (const [id, key] of [['goal', 'goal'], ['pol', 'pol'], ['substrate', 'substrate']]) $(id).value = state[key];
    for (const key of ['from', 'to', 'angle', 'count']) $(key).value = state[key];
    refreshMaterials();
  }
  function refreshMaterials() {
    for (const span of document.querySelectorAll('.m-n')) {
      const m = lib[span.dataset.id], ok = covers(m.id), cb = span.parentElement.querySelector('input');
      span.textContent = ok ? m.nk(centre()).n.toFixed(3) : `data ${Math.round(m.range[0])} to ${Math.round(m.range[1])} nm`;
      cb.disabled = !ok; span.parentElement.classList.toggle('off', !ok);
      if (!ok && cb.checked) { cb.checked = false; state.materials = state.materials.filter(x => x !== m.id); }
    }
  }
  function readInputs() {
    const num = (id, lo, hi) => { const v = Number($(id).value); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : NaN; };
    const from = num('from', 250, 2000), to = num('to', 250, 2000);
    if (!(to - from >= 10)) { status('The band needs "To" at least 10 nm above "From".', 'error'); return false; }
    const sub = lib[$('substrate').value];
    if (!sub.covers(from, to)) { status(`${sub.label} data cover ${Math.round(sub.range[0])} to ${Math.round(sub.range[1])} nm. Narrow the band.`, 'error'); return false; }
    Object.assign(state, { goal: $('goal').value, from, to, angle: num('angle', 0, 70) || 0, pol: $('pol').value, substrate: sub.id, count: Math.round(num('count', 1, 16)) || 1 });
    return true;
  }

  // ---------- layers table ----------
  function renderRows() {
    const tb = $('rows'); tb.innerHTML = '';
    const c = centre();
    state.layers.forEach((l, i) => {
      const tr = document.createElement('tr');
      const sel = document.createElement('select'); sel.setAttribute('aria-label', `Layer ${i + 1} material`);
      for (const id of stackIds) sel.add(new Option(lib[id].label + (lib[id].role === 'metal' ? ' (metal)' : ''), id, false, id === l.material));
      sel.addEventListener('change', () => { l.material = sel.value; edited(); });
      const th = document.createElement('input'); th.type = 'number'; th.min = '0'; th.max = '2000'; th.step = '0.01'; th.value = l.thickness; th.inputMode = 'decimal';
      th.setAttribute('aria-label', `Layer ${i + 1} thickness in nm`);
      th.addEventListener('change', () => { const v = Number(th.value); if (Number.isFinite(v) && v >= 0) { l.thickness = Math.round(v * 100) / 100; edited(); } else th.value = l.thickness; });
      const q = lib[l.material].nk(c), n = q.n, metal = lib[l.material].role === 'metal';
      const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'rm'; rm.textContent = 'Remove'; rm.setAttribute('aria-label', `Remove layer ${i + 1}`);
      rm.addEventListener('click', () => { state.layers.splice(i, 1); edited(); });
      const cells = [String(i + 1), sel, th, metal ? `${n.toFixed(2)}, k ${q.k.toFixed(2)}` : n.toFixed(3), metal ? 'metal' : (n * l.thickness / (c / 4)).toFixed(2), rm];
      for (const x of cells) { const td = document.createElement('td'); if (typeof x === 'string') td.textContent = x; else td.append(x); tr.append(td); }
      tb.append(tr);
    });
    if (!state.layers.length) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 6; td.className = 'empty'; td.textContent = 'No layers.'; tr.append(td); tb.append(tr); }
    $('refine').disabled = !state.layers.length || busy;
  }

  // ---------- chart ----------
  let plot = null;
  function draw() {
    const v = view(), step = Math.max(0.5, (v.to - v.from) / 400);
    const goal = goalOf(), stack = stackOf(), bare = { layers: [], substrate: stack.substrate };
    const pts = E.spectrum(stack, { from: v.from, to: v.to, step, angle: goal.angle, pol: goal.pol });
    const bp = E.spectrum(bare, { from: v.from, to: v.to, step, angle: goal.angle, pol: goal.pol });
    plot = window.CoatingChart.draw($('chart'), {
      view: v, band: { from: state.from, to: state.to }, mirror: state.goal === 'hr', design: pts, bare: bp, showDesign: state.layers.length > 0,
      tol: tol ? tol.band : null,
      colours: { ink: css('--text-2') || '#B4B8BF', grid: css('--line') || 'rgba(236,231,220,.09)', beam: css('--beam') || '#EFB653', bandFill: 'rgba(239, 182, 83, .06)', tolFill: 'rgba(163, 140, 217, .28)' },
    });
    $('lg-tol').hidden = !tol;
    figures(goal, stack, bare);
  }
  function figures(goal, stack, bare) {
    const d = E.spectrum(stack, { ...goal, step: 1 }), b = E.spectrum(bare, { ...goal, step: 1 });
    const mean = a => a.reduce((s, p) => s + p.R, 0) / a.length;
    const hr = state.goal === 'hr';
    const rows = [
      ['Mean R in band', fmt(mean(d), hr ? 2 : 3)],
      [hr ? 'Lowest R in band' : 'Highest R in band', fmt(hr ? Math.min(...d.map(p => p.R)) : Math.max(...d.map(p => p.R)), hr ? 2 : 3)],
      ['Bare substrate, mean R', fmt(mean(b), 2)],
      ['Total thickness', state.layers.reduce((s, l) => s + l.thickness, 0).toFixed(1) + ' nm'],
    ];
    const absorbs = Math.max(...d.map(p => p.A));
    if (absorbs > 1e-4) rows.push(['Highest absorption in band', fmt(absorbs, 3)]);
    const dl = $('figures'); dl.innerHTML = '';
    for (const [k, val] of rows) { const div = document.createElement('div'); const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = val; div.append(dt, dd); dl.append(div); }
  }
  function hover(e) {
    if (!plot) return;
    const r = $('chart').getBoundingClientRect(), x = e.clientX - r.left;
    if (x < plot.m.l || x > plot.m.l + plot.W) { $('readout').textContent = ''; return; }
    const nm = plot.v.from + (x - plot.m.l) / plot.W * (plot.v.to - plot.v.from);
    const goal = goalOf(), d = E.at(stackOf(), nm, goal.angle, goal.pol).R, b = E.at({ layers: [], substrate: lib[state.substrate] }, nm, goal.angle, goal.pol).R;
    $('readout').textContent = `${nm.toFixed(0)} nm · design ${fmt(d, 3)} · bare ${fmt(b, 2)}`;
  }

  // ---------- actions ----------
  function setBusy(on) { busy = on; for (const id of ['design', 'refine', 'tolerance', 'add']) $(id).disabled = on; if (!on) $('refine').disabled = !state.layers.length; }
  async function design(e) {
    e && e.preventDefault();
    if (busy || !readInputs()) return;
    refreshMaterials();
    if (!state.materials.length) { status('Choose a material.', 'error'); return; }
    if (state.count > 1 && state.materials.length < 2) { status('Choose two materials.', 'error'); return; }
    setBusy(true); status('Designing…');
    const t0 = performance.now();
    try {
      const r = await ask({ type: 'design', goal: goalOf(), substrate: state.substrate, materials: state.materials, layers: state.count, starts: state.count > 8 ? 6 : 10, seed: 1 });
      state.layers = r.layers; tol = null;
      status(`Done, ${((performance.now() - t0) / 1000).toFixed(1)} s.${r.layers.length < state.count ? ` ${state.count - r.layers.length} layer${state.count - r.layers.length > 1 ? 's' : ''} under 5 nm removed.` : ''}`, 'ok');
      changed();
    } catch (err) { status('The design could not finish: ' + err.message, 'error'); }
    setBusy(false);
  }
  async function refine() {
    if (busy || !state.layers.length || !readInputs()) return;
    setBusy(true); status('Refining…');
    try { const r = await ask({ type: 'refine', goal: goalOf(), stack: { layers: state.layers, substrate: state.substrate } }); state.layers = r.layers; tol = null; status('Refined.', 'ok'); changed(); }
    catch (err) { status('Refining failed: ' + err.message, 'error'); }
    setBusy(false);
  }
  async function tolerance() {
    if (busy || !state.layers.length) { if (!state.layers.length) $('tol-result').textContent = 'No layers.'; return; }
    if (!readInputs()) return;
    const spread = Math.min(20, Math.max(0.1, Number($('spread').value) || 2)) / 100, samples = Math.min(2000, Math.max(20, Math.round(Number($('samples').value) || 300)));
    setBusy(true); $('tol-result').textContent = `Running ${samples}…`;
    try {
      const r = await ask({ type: 'tolerance', goal: goalOf(), stack: { layers: state.layers, substrate: state.substrate }, spread, samples });
      tol = r.tolerance;
      const hr = state.goal === 'hr';
      const d = hr ? 2 : 3;
      $('tol-result').textContent = `σ ${(spread * 100).toFixed(1)} %, ${samples} runs · mean R ${fmt(tol.p10, d)} to ${fmt(tol.p90, d)} (10–90 %) · median ${fmt(tol.p50, d)}`;
      draw(); save();
    } catch (err) { $('tol-result').textContent = 'The check could not finish: ' + err.message; }
    setBusy(false);
  }
  function addLayer() {
    const id = state.materials[0] || layerIds[0];
    state.layers.push({ material: id, thickness: Math.round(centre() / (4 * lib[id].nk(centre()).n) * 10) / 10 });
    edited();
  }
  function edited() { if ($('status').dataset.kind !== 'error') status(''); changed(); }
  function changed() { tol = null; $('tol-result').textContent = ''; renderRows(); draw(); fabrication(); save(); }

  // ---------- fabrication evidence ----------
  const P = window.CoatingProcesses;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const label = id => lib[id].label;
  function recordItem(r) {
    const li = el('li', 'fab-rec');
    const ref = r.reference, href = ref.doi ? 'https://doi.org/' + ref.doi : r.url;
    const cite = href ? Object.assign(el('a', null, P.short(r)), { href, rel: 'noopener noreferrer', title: P.cite(r) }) : Object.assign(el('span', null, P.short(r)), { title: P.cite(r) });
    li.append(cite);
    const cond = P.conditions(r);
    li.append(el('p', 'fab-cond', cond.length ? cond.join(' · ') : 'Conditions not stated'));
    if (r.results.length) { const ul = el('ul', 'fab-res'); for (const x of r.results) ul.append(el('li', null, x)); li.append(ul); }
    const ev = el('p', 'fab-ev', [P.EVIDENCE[r.evidence] + (r.checked ? ', checked.' : ', not yet checked.'), r.notes].filter(Boolean).join(' '));
    const jv = ref.journal_version; // a preprint that was later published
    if (jv) ev.append(' Journal version: ', Object.assign(el('a', null, `${jv.journal} (${jv.year})`), { href: 'https://doi.org/' + jv.doi, rel: 'noopener noreferrer' }), '.');
    li.append(ev);
    return li;
  }
  function fabrication() {
    const box = $('fab-list'), sum = $('fab-summary');
    if (!box) return;
    box.innerHTML = '';
    if (!fab) { sum.textContent = 'Records did not load.'; return; }
    if (!state.layers.length) { sum.textContent = 'No layers.'; return; }
    const r = fab.check(state.layers.map(l => l.material), state.substrate);
    const real = r.interfaces.filter(x => x.level !== 'same').length;
    sum.textContent = `${r.counts.direct} of ${real} interface${real === 1 ? '' : 's'} reported · ` + (r.common.length ? `${r.common.join(' or ')} records cover every film` : 'no technique has records for every film yet');
    for (const x of r.interfaces) {
      const li = el('li', 'fab-item'); li.dataset.level = x.level;
      const head = el('div', 'fab-head');
      head.append(el('span', 'fab-pos', String(x.position)), el('span', 'fab-pair', `${label(x.top)} on ${label(x.bottom)}${x.onSubstrate ? ' (substrate)' : ''}`), el('span', 'fab-level', fab.levels[x.level]));
      li.append(head);
      if (x.records.length) {
        const d = el('details', 'fab-more');
        const what = `${x.records.length} record${x.records.length > 1 ? 's' : ''}`;
        d.append(el('summary', null, what));
        const ul = el('ul', 'fab-recs'); for (const rec of x.records) ul.append(recordItem(rec)); d.append(ul);
        li.append(d);
      }
      box.append(li);
    }
  }

  // ---------- published designs ----------
  // Records whose paper gives every layer and thickness carry a design; the menu lists those whose materials the designer has.
  function published() {
    const sel = $('published');
    const ok = d => [d.substrate, ...d.layers_from_air.map(x => x[0])].every(id => lib[id]) && substrateIds.includes(d.substrate);
    const list = fab ? fab.records.filter(r => r.design && ok(r.design)) : [];
    for (const r of list) sel.add(new Option(`${r.design.name} · ${P.short(r)}`, r.id));
    sel.hidden = !list.length;
    sel.addEventListener('change', () => {
      const r = list.find(x => x.id === sel.value); sel.value = ''; if (!r) return;
      const d = r.design;
      Object.assign(state, { goal: d.goal, from: d.band_nm[0], to: d.band_nm[1], angle: 0, pol: 'avg', substrate: d.substrate,
        count: Math.min(16, d.layers_from_air.length), layers: d.layers_from_air.map(([material, thickness]) => ({ material, thickness })) });
      const films = [...new Set(state.layers.map(l => l.material).filter(id => layerIds.includes(id)))];
      if (films.length) state.materials = films;
      buildInputs(); changed();
      status(`${P.short(r)}. ${d.substitutions}`, 'ok');
    });
  }

  // ---------- record, exports, share link ----------
  function record() {
    const goal = goalOf(), stack = stackOf(), bare = { layers: [], substrate: stack.substrate };
    const d = E.spectrum(stack, { ...goal, step: 1 }), b = E.spectrum(bare, { ...goal, step: 1 });
    const used = [...new Set([state.substrate, ...state.layers.map(l => l.material)])];
    return {
      kind: 'elyvris-coating-design', engine: 'coating-engine.js ' + E.VERSION, created: new Date().toISOString(),
      page: location.href.split('#')[0],
      inputs: { goal: state.goal, band_nm: [state.from, state.to], angle_deg: state.angle, polarisation: state.pol, ambient: 'air (n = 1)', substrate: state.substrate },
      layers_from_air: state.layers.map((l, i) => ({ position: i + 1, material: l.material, thickness_nm: l.thickness })),
      results: { mean_R_band: d.reduce((s, p) => s + p.R, 0) / d.length, max_R_band: Math.max(...d.map(p => p.R)), min_R_band: Math.min(...d.map(p => p.R)), bare_mean_R_band: b.reduce((s, p) => s + p.R, 0) / b.length },
      tolerance: tol ? { thickness_error_1sigma: tol.spread, samples: tol.samples, mean_R_p10: tol.p10, mean_R_p50: tol.p50, mean_R_p90: tol.p90 } : null,
      materials: Object.fromEntries(used.map(id => [id, { label: lib[id].label, note: lib[id].note, reference: lib[id].reference, doi: lib[id].doi, source: lib[id].source }])),
      fabrication: fab && state.layers.length ? fab.check(state.layers.map(l => l.material), state.substrate).interfaces.map(x => ({ position: x.position, film: x.top, on: x.bottom, evidence: x.level, records: x.records.map(r => ({ id: r.id, doi: r.reference.doi, url: r.url, journal_doi: r.reference.journal_version ? r.reference.journal_version.doi : undefined })) })) : null,
      method: 'Characteristic-matrix thin-film optics, N = n - ik, oblique incidence, coherent stack, front face only; an absorbing substrate keeps its k and T is the light entering it.',
    };
  }
  function download(name, text, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function csv() {
    const goal = goalOf(), v = view(), stack = stackOf(), bare = { layers: [], substrate: stack.substrate };
    const lines = ['# Elyvris Coating designer ' + E.VERSION + ' · ' + new Date().toISOString(), '# ' + describe(), '# angle ' + goal.angle + ' deg, light ' + goal.pol, 'wavelength_nm,R,T,A,R_bare_substrate'];
    for (const p of E.spectrum(stack, { from: v.from, to: v.to, step: 1, angle: goal.angle, pol: goal.pol })) lines.push([p.nm, p.R.toExponential(8), p.T.toExponential(8), p.A.toExponential(8), E.at(bare, p.nm, goal.angle, goal.pol).R.toExponential(8)].join(','));
    return lines.join('\n') + '\n';
  }
  const nmText = t => t.toFixed(Math.round(t * 100) % 10 ? 2 : 1); // 94.6, or 116.63 when a published design gives two decimals
  const describe = () => ['Air', ...state.layers.map(l => `${lib[l.material].label} ${nmText(l.thickness)} nm`), lib[state.substrate].label].join(' | ');
  function save() {
    const s = { g: state.goal, f: state.from, t: state.to, a: state.angle, p: state.pol, s: state.substrate, m: state.materials, c: state.count, l: state.layers.map(l => [l.material, l.thickness]) };
    const hash = '#d=' + encodeURIComponent(JSON.stringify(s));
    try { history.replaceState(null, '', hash); } catch (_) {}
    const rep = $('report'); if (rep) rep.href = 'coating-report.html' + hash;
  }
  function load() {
    const h = location.hash.match(/^#d=(.+)$/); if (!h) return false;
    try {
      const s = JSON.parse(decodeURIComponent(h[1]));
      const okId = (id, list) => list.includes(id);
      Object.assign(state, {
        goal: s.g === 'hr' ? 'hr' : 'ar', from: +s.f || 420, to: +s.t || 680, angle: Math.min(70, Math.max(0, +s.a || 0)), pol: ['avg', 's', 'p'].includes(s.p) ? s.p : 'avg',
        substrate: okId(s.s, substrateIds) ? s.s : 'NBK7', materials: (s.m || []).filter(id => okId(id, layerIds)), count: Math.min(16, Math.max(1, +s.c || 4)),
        layers: (s.l || []).filter(([id, d]) => okId(id, stackIds) && Number.isFinite(+d) && +d >= 0).slice(0, 40).map(([id, d]) => ({ material: id, thickness: +d })),
      });
      return true;
    } catch (_) { return false; }
  }
  function refs() {
    const ul = $('refs'); ul.innerHTML = '';
    for (const id of [...stackIds, ...substrateIds]) {
      const m = lib[id], li = document.createElement('li');
      const b = document.createElement('b'); b.textContent = m.label;
      const range = document.createElement('span'); range.className = 'range'; range.textContent = ` ${Math.round(m.range[0])} to ${Math.round(m.range[1])} nm. `;
      const note = document.createElement('span'); note.textContent = m.note + ' ';
      const ref = m.doi ? Object.assign(document.createElement('a'), { href: 'https://doi.org/' + m.doi, textContent: m.reference, rel: 'noopener noreferrer' }) : document.createTextNode(m.reference);
      li.append(b, range, note, ref); ul.append(li);
    }
  }

  // ---------- start ----------
  async function start() {
    try {
      const data = await (await fetch('coating-materials.json?v=3')).json();
      lib = E.library(data);
      layerIds = data.materials.filter(m => m.role === 'layer').map(m => m.id);           // transparent films: the design search uses these
      stackIds = data.materials.filter(m => m.role === 'layer' || m.role === 'metal').map(m => m.id); // any layer a stack may hold, metals included
      substrateIds = data.materials.filter(m => m.role === 'substrate').map(m => m.id);
    } catch (err) { status('The material data could not load. Reload the page to try again.', 'error'); return; }
    try { fab = window.CoatingProcesses.create(await (await fetch('coating-processes.json?v=5')).json()); } catch (_) { fab = null; } // the designer works without it
    // Without a design in the link, start from a classic four-layer broadband anti-reflection coating on N-BK7.
    if (!load() || !state.layers.length) state.layers = [{ material: 'MgF2', thickness: 94.6 }, { material: 'Ta2O5', thickness: 127.8 }, { material: 'MgF2', thickness: 33.1 }, { material: 'Ta2O5', thickness: 14.3 }];
    buildInputs(); refs(); renderRows(); draw(); fabrication(); save(); published();
    $('setup').addEventListener('submit', design);
    for (const id of ['goal', 'from', 'to', 'angle', 'pol', 'substrate', 'count']) $(id).addEventListener('change', () => {
      if (!readInputs()) return;
      refreshMaterials();
      const bad = state.layers.find(l => !covers(l.material));
      if (bad) status(`${lib[bad.material].label} has data only from ${Math.round(lib[bad.material].range[0])} to ${Math.round(lib[bad.material].range[1])} nm; the chart shows what the data cover.`, 'error'); else status('');
      tol = null; $('tol-result').textContent = ''; renderRows(); draw(); fabrication(); save();
    });
    $('refine').addEventListener('click', refine);
    $('tolerance').addEventListener('click', tolerance);
    $('add').addEventListener('click', addLayer);
    $('save-json').addEventListener('click', () => download('elyvris-coating-design.json', JSON.stringify(record(), null, 2) + '\n', 'application/json'));
    $('save-csv').addEventListener('click', () => download('elyvris-coating-spectrum.csv', csv(), 'text/csv'));
    $('copy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(describe()); status('Copied.', 'ok'); } catch (_) { status(describe(), 'ok'); }
    });
    $('chart').addEventListener('pointermove', hover);
    $('chart').addEventListener('pointerleave', () => { $('readout').textContent = ''; });
    let t = 0; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(draw, 120); });
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
})();
