// Coating tolerance report: reads a design from the link (#d=..., as the designer writes it), runs the tolerance
// analysis in coating-worker.js and lays it out as a printable sheet. Settings: &s= limit on the mean R, &k= limit on the worst R (0..1),
// &e= error of each layer, &c= error of the whole run, &i= index error, &n= runs. Without them, the ones in the design link (q, e, n) apply.
(() => {
  'use strict';
  const E = window.CoatingEngine, O = window.CoatingOwn;
  const $ = id => document.getElementById(id);
  const nmText = t => t.toFixed(Math.round(t * 100) % 10 ? 2 : 1); // 94.6, or 116.63 when a published design gives two decimals
  let core = null, ownMats = [], linkProblem = '', lib = null, layerIds = [], stackIds = [], substrateIds = [], design = null, settings = null, result = null, fab = null;

  // ---------- worker ----------
  let worker = null, nextId = 0;
  const pending = new Map();
  function ask(msg) {
    if (!worker) {
      worker = new Worker('coating-worker.js?v=8');
      worker.onmessage = e => { const p = pending.get(e.data.id); if (p) { pending.delete(e.data.id); e.data.ok ? p.resolve(e.data) : p.reject(new Error(e.data.error)); } };
      worker.onerror = e => { for (const p of pending.values()) p.reject(new Error(e.message || 'The calculation stopped.')); pending.clear(); };
    }
    return new Promise((resolve, reject) => { const id = ++nextId; pending.set(id, { resolve, reject }); worker.postMessage({ ...msg, own: ownMats.map(m => m.spec), id }); });
  }

  // ---------- formatting ----------
  const pct = (x, d) => (x * 100).toFixed(d) + ' %';
  const fmtR = x => pct(x, design && design.goal === 'hr' ? 2 : x < 0.01 ? 3 : 2);
  const fmtErr = x => (x * 100 >= 10 ? (x * 100).toFixed(0) : (x * 100).toFixed(1)) + ' %';
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  function status(text, kind = '') { const s = $('status'); s.textContent = text; s.dataset.kind = kind; }
  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  // ---------- reading the link ----------
  function parse() {
    const m = location.hash.match(/^#d=([^&]+)(.*)$/); if (!m) return null;
    try {
      const s = JSON.parse(decodeURIComponent(m[1]));
      // Materials the visitor entered travel in the link; the report uses them like the site's own.
      try { ownMats = O.fromLink(s, core); } catch (err) { linkProblem = err.message; return null; }
      lib = O.merge(core, ownMats);
      for (const m of ownMats) if (m.role === 'substrate') substrateIds.push(m.id); else { layerIds.push(m.id); stackIds.push(m.id); }
      const okId = (id, list) => list.includes(id);
      const d = {
        goal: s.g === 'hr' ? 'hr' : 'ar', from: +s.f || 420, to: +s.t || 680, angle: Math.min(70, Math.max(0, +s.a || 0)),
        pol: ['avg', 's', 'p'].includes(s.p) ? s.p : 'avg', substrate: okId(s.s, substrateIds) ? s.s : 'NBK7',
        materials: (s.m || []).filter(id => okId(id, layerIds)), count: +s.c || 4,
        layers: (s.l || []).filter(([id, t]) => okId(id, stackIds) && Number.isFinite(+t) && +t >= 0).slice(0, 40).map(([id, t]) => ({ material: id, thickness: +t })),
      };
      if (!(d.to - d.from >= 10) || !d.layers.length) return null;
      const extra = new URLSearchParams(m[2].replace(/^&/, '')), own = extra.has('s'); // settings changed on this page win over the designer's
      const q = Array.isArray(s.q) && !own ? s.q : [], e = Array.isArray(s.e) && !own ? s.e : [];
      const pick = (key, other, lo, hi) => { const v = extra.has(key) ? Number(extra.get(key)) : other; return typeof v === 'number' && v >= lo && v <= hi ? v : null; };
      return { design: d, raw: m[1], spec: pick('s', q[0], 0, 1), worst: pick('k', q[1], 0, 1), spread: pick('e', e[0], 0.0005, 0.2), run: pick('c', e[1], 0, 0.2), index: pick('i', e[2], 0, 0.2), samples: pick('n', own ? null : s.n, 50, 2000) };
    } catch (_) { return null; }
  }
  const goalOf = () => ({ kind: design.goal, from: design.from, to: design.to, angle: design.angle, pol: design.pol });
  const stackOf = () => ({ layers: design.layers.map(l => ({ material: lib[l.material], thickness: l.thickness })), substrate: lib[design.substrate] });
  const centre = () => (design.from + design.to) / 2;

  // A short, stable name for the design: FNV-1a over its defining numbers.
  function designId() {
    const text = JSON.stringify([design.goal, design.from, design.to, design.angle, design.pol, design.substrate, design.layers.map(l => [l.material, l.thickness])]);
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    const hex = h.toString(16).toUpperCase().padStart(8, '0');
    return hex.slice(0, 4) + '-' + hex.slice(4);
  }
  // A default specification: twice the design's own loss, rounded to a usual number.
  function defaultSpec(nominal) {
    const nice = [0.001, 0.002, 0.0025, 0.003, 0.005, 0.0075, 0.01, 0.015, 0.02, 0.03, 0.05, 0.1, 0.2, 0.3, 0.5];
    if (design.goal === 'hr') { const loss = 2 * (1 - nominal); return 1 - (nice.find(x => x >= loss) || 0.5); }
    return nice.find(x => x >= 2 * nominal) || 0.5;
  }
  function writeLink() {
    const n = x => +x.toPrecision(6), s = settings;
    const q = `&s=${n(s.spec)}${s.worst == null ? '' : `&k=${n(s.worst)}`}&e=${n(s.spread)}${s.run ? `&c=${n(s.run)}` : ''}${s.index ? `&i=${n(s.index)}` : ''}&n=${s.samples}`;
    try { history.replaceState(null, '', '#d=' + settings.raw + q); } catch (_) {}
    $('back').href = 'coating.html#d=' + settings.raw;
  }

  // ---------- running ----------
  function readTools() {
    const num = (id, lo, hi) => { const v = Number($(id).value); return Number.isFinite(v) && v >= lo && v <= hi ? v : NaN; };
    const spec = num('spec', 0, 100) / 100, spread = num('spread', 0.1, 20) / 100, samples = Math.round(num('samples', 50, 2000));
    const worst = $('worst').value.trim() === '' && !$('worst').validity.badInput ? null : num('worst', 0, 100) / 100, run = num('run-error', 0, 20) / 100, index = num('index-error', 0, 0.2);
    if ([spec, worst, spread, run, index, samples].some(Number.isNaN)) { status('Check the settings: specification 0 to 100 %, layer error 0.1 to 20 %, run error 0 to 20 %, index error 0 to 0.2, 50 to 2000 runs.', 'error'); return false; }
    Object.assign(settings, { spec, worst, spread, run, index, samples });
    return true;
  }
  async function run() {
    for (const id of ['update', 'print']) $(id).disabled = true;
    status('Simulating coating runs…');
    const t0 = performance.now();
    try {
      const r = await ask({ type: 'report', goal: goalOf(), stack: { layers: design.layers, substrate: design.substrate }, spec: { mean: settings.spec, worst: settings.worst }, spread: settings.spread, run: settings.run, index: settings.index, samples: settings.samples, yieldTarget: 0.9 });
      result = r.report;
      writeLink();
      render();
      status(`Report ready in ${((performance.now() - t0) / 1000).toFixed(1)} s.`, 'ok');
    } catch (err) {
      status('The report could not be calculated: ' + err.message, 'error');
    }
    for (const id of ['update', 'print']) $(id).disabled = false;
  }

  // ---------- the sheet ----------
  function render() {
    const goal = goalOf(), stack = stackOf(), c = centre(), hr = design.goal === 'hr', r = result, s = settings;
    const sub = lib[design.substrate], used = [...new Set(design.layers.map(l => l.material))];
    const total = design.layers.reduce((a, l) => a + l.thickness, 0);
    const lightText = { avg: 'unpolarised light', s: 's-polarised light', p: 'p-polarised light' }[design.pol];
    const worstName = hr ? 'lowest R' : 'highest R', Worst = worstName[0].toUpperCase() + worstName.slice(1);
    const specText = (hr ? 'mean R at least ' : 'mean R at most ') + fmtR(s.spec) + (s.worst == null ? '' : `, ${worstName} ${hr ? 'at least' : 'at most'} ${fmtR(s.worst)}`);
    // The errors besides the one of each layer, in words; empty when there are none.
    const others = [s.run ? `a ${fmtErr(s.run)} error of the whole run` : '', s.index ? `an index error of ${+s.index.toPrecision(3)}` : ''].filter(Boolean).join(' and ');
    const nominalMeets = hr ? r.nominal >= s.spec && (s.worst == null || r.worst >= s.worst) : r.nominal <= s.spec && (s.worst == null || r.worst <= s.worst);

    $('r-id').textContent = `Design ${designId()} · ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`;
    $('r-title').textContent = `${hr ? 'Mirror' : 'Anti-reflection coating'}, ${design.from} to ${design.to} nm, on ${sub.label}`;
    $('r-sub').textContent = `${design.layers.length} ${design.layers.length === 1 ? 'layer' : 'layers'} of ${used.map(id => lib[id].label).join(' and ')}, ${total.toFixed(1)} nm in total · ${design.angle ? design.angle + '° incidence' : 'normal incidence'}, ${lightText}`;

    // Summary figures
    const keys = [
      [`Design, mean and ${worstName} in band`, `${fmtR(r.nominal)}\n${fmtR(r.worst)}`],
      ['Specification', s.worst == null ? specText : `mean ${hr ? '≥' : '≤'} ${fmtR(s.spec)}\n${worstName.split(' ')[0]} ${hr ? '≥' : '≤'} ${fmtR(s.worst)}`],
      [others ? 'Runs meeting it, all errors' : `Runs meeting it at ${fmtErr(s.spread)} error`, pct(r.main.pass, 0) + ` of ${s.samples}`],
      [others ? 'Largest layer error for 90 % of runs to pass' : 'Largest error for 90 % of runs to pass', r.limit === 0 ? 'none' : r.limit >= 0.2 ? 'over 20 %' : fmtErr(r.limit) + ' (1σ)'],
    ];
    const dl = $('r-keys'); dl.innerHTML = '';
    keys.forEach(([k, v], i) => { const d = el('div', (i === 3 ? 'key main' : 'key') + (v.includes('\n') ? ' two' : '')); d.append(el('dt', '', k), el('dd', '', v)); dl.append(d); });

    let verdict;
    if (!nominalMeets) verdict = 'The design itself does not meet the specification. Loosen the specification or improve the design before a coating run.';
    else if (r.limit === 0) verdict = `With ${fmtErr(s.spread)} thickness errors in each layer, ${others}, ${pct(r.main.pass, 0)} of simulated runs meet the specification. Better control of the single layers is not enough: even with perfect single layers, fewer than 90 % of runs pass. Reduce the other errors first, or use “Design for yield” in the designer.`;
    else if (r.limit >= 0.2) verdict = 'The design meets the specification in 90 % of runs even with 20 % thickness errors: thickness control is not the limit here.';
    else verdict = `With ${fmtErr(s.spread)} thickness errors (1σ)${others ? ' in each layer, ' + others : ''}, ${pct(r.main.pass, 0)} of simulated runs meet the specification; 80 % of runs have a mean reflectance between ${fmtR(r.main.p10)} and ${fmtR(r.main.p90)}. For 90 % of runs to pass, each layer's thickness needs to be controlled to ${fmtErr(r.limit)} (1σ) or better` +
      (r.limit >= s.spread ? `, which the assumed ${fmtErr(s.spread)} meets.` : `; the assumed ${fmtErr(s.spread)} is looser than that, so expect more failed runs, or tighten the thickness control.`);
    const loss = E.lossText(stack, goal, 2);
    $('r-verdict').textContent = verdict + (loss ? ' ' + loss : '');

    // Chart
    const view = { from: Math.max(design.from - (design.to - design.from) * 0.1, Math.max(...[design.substrate, ...used].map(id => lib[id].range[0]))),
      to: Math.min(design.to + (design.to - design.from) * 0.1, Math.min(...[design.substrate, ...used].map(id => lib[id].range[1]))) };
    const step = Math.max(0.5, (view.to - view.from) / 400);
    const printing = window.matchMedia && matchMedia('print').matches;
    const plot = window.CoatingChart.draw($('r-chart'), {
      view, band: goal, mirror: hr, minDpr: 3, ratio: 0.46, scale: 'band', width: printing ? 680 : ($('r-chart').clientWidth >= 560 ? $('r-chart').clientWidth : undefined),
      design: E.spectrum(stack, { from: view.from, to: view.to, step, angle: goal.angle, pol: goal.pol }),
      bare: E.spectrum({ layers: [], substrate: sub }, { from: view.from, to: view.to, step, angle: goal.angle, pol: goal.pol }),
      tol: r.band, limit: s.worst,
      colours: { limit: '#B3372E', ink: css('--paper-ink-2') || '#4A525C', grid: css('--paper-line') || '#E3E0D8', beam: css('--paper-beam') || '#C27C0E', bandFill: 'rgba(194, 124, 14, .06)', tolFill: 'rgba(110, 86, 170, .28)' },
    });
    $('r-lg-tol').textContent = others ? 'All errors, 10 to 90 % of runs' : `${fmtErr(s.spread)} thickness errors, 10 to 90 % of runs`;
    $('r-lg-limit').hidden = s.worst == null || s.worst > plot.ymax; $('r-lg-limit').textContent = `Limit on the ${worstName}, ${s.worst == null ? '' : fmtR(s.worst)}`;
    const bareMean = E.meanR({ layers: [], substrate: sub }, goal, 2);
    $('r-lg-bare').textContent = 'Bare substrate' + (!hr && bareMean > plot.ymax ? `, ${fmtR(bareMean)}: above the chart` : '');

    // Layers
    $('r-layers-note').textContent = `From the air side down to the substrate. The last two columns show the mean reflectance when only that layer is ${fmtErr(s.spread)} too thin or too thick; the design gives ${fmtR(r.nominal)}.`;
    const effect = r.impact.map(x => hr ? r.nominal - Math.min(x.thinner, x.thicker) : Math.max(x.thinner, x.thicker) - r.nominal);
    const order = effect.map((e, i) => [e, i]).sort((a, b) => b[0] - a[0]);
    const critical = new Set(order.filter(([e]) => e > 0).slice(0, Math.min(2, Math.ceil(design.layers.length / 3))).map(([, i]) => i));
    const t = $('r-layers'); t.innerHTML = '';
    const head = el('thead'), hr0 = el('tr');
    for (const h of ['#', 'Material', 'Thickness (nm)', 'Quarter waves', `n, k at ${c} nm`, `${fmtErr(s.spread)} thinner`, `${fmtErr(s.spread)} thicker`]) { const th = el('th', '', h); th.scope = 'col'; hr0.append(th); }
    head.append(hr0); t.append(head);
    const body = el('tbody');
    design.layers.forEach((l, i) => {
      const nk = lib[l.material].nk(c), tr = el('tr', critical.has(i) ? 'crit' : '');
      const metal = lib[l.material].role === 'metal';
      [String(i + 1), lib[l.material].label, nmText(l.thickness), metal ? 'metal' : (nk.n * l.thickness / (c / 4)).toFixed(2), nk.n.toFixed(3) + (nk.k > 5e-5 ? ', ' + (nk.k >= 0.01 ? nk.k.toFixed(2) : nk.k.toExponential(1)) : ''), fmtR(r.impact[i].thinner), fmtR(r.impact[i].thicker)]
        .forEach(v => tr.append(el('td', '', v)));
      body.append(tr);
    });
    t.append(body);
    $('r-critical').textContent = critical.size
      ? `Most sensitive: ${[...critical].map(i => `layer ${i + 1} (${lib[design.layers[i].material].label}, ${nmText(design.layers[i].thickness)} nm)`).join(' and ')}. Control ${critical.size > 1 ? 'these' : 'this one'} most tightly, for example with optical monitoring at the band centre.`
      : 'No single layer stands out: errors in any one layer change the result by about the same amount.';

    // Error budget
    const b = $('r-budget'); b.innerHTML = '';
    $('r-budget-note').textContent = 'Mean reflectance in the band over all simulated runs, for growing thickness errors. Every layer gets its own random error, drawn from a normal distribution.' + (others ? ` Every row also has ${others}.` : '') + (s.worst == null ? '' : ` A run passes when it meets both limits.`);
    const bh = el('thead'), br = el('tr');
    for (const h of ['Thickness error, 1σ', 'Mean R, 10 % of runs below', 'Median', '90 % of runs below', 'Runs meeting the specification']) { const th = el('th', '', h); th.scope = 'col'; br.append(th); }
    bh.append(br); b.append(bh);
    const bb = el('tbody');
    for (const row of r.budget) {
      const tr = el('tr', Math.abs(row.spread - s.spread) < 1e-9 ? 'here' : '');
      [fmtErr(row.spread), fmtR(row.p10), fmtR(row.p50), fmtR(row.p90), pct(row.pass, 0)].forEach(v => tr.append(el('td', '', v)));
      bb.append(tr);
    }
    b.append(bb);

    // A small table from a list of rows
    const table = (id, heads, rows, here) => {
      const t = $(id), h = el('tr'), th = el('thead'), tb = el('tbody'); t.innerHTML = '';
      for (const x of heads) { const c = el('th', '', x); c.scope = 'col'; h.append(c); }
      rows.forEach((cells, i) => { const tr = el('tr', here === i ? 'here' : ''); cells.forEach(v => tr.append(el('td', '', v))); tb.append(tr); });
      th.append(h); t.append(th, tb);
    };
    // Which error costs the most
    $('r-alone-box').hidden = r.alone.length < 2;
    $('r-alone-note').textContent = 'The same runs with one kind of error only. The kind with the lowest share costs the most runs.';
    const kinds = { spread: 'Thickness of each layer', run: 'Thickness of the whole run', index: 'Refractive index of each material' };
    table('r-alone', ['Error', 'Size, 1σ', 'Runs meeting the specification'], [...r.alone.map(x => [kinds[x.kind], x.kind === 'index' ? String(+x.size.toPrecision(3)) : fmtErr(x.size), pct(x.pass, 0)]), ['All together', '', pct(r.main.pass, 0)]]);
    // Angles
    $('r-angle-note').textContent = `Reflectance in the band without errors, ${lightText}. The coating is designed for ${design.angle}°.`;
    table('r-angle', ['Angle', 'Mean R', Worst], r.angles.map(a => [a.angle + '°', fmtR(a.mean), fmtR(a.worst)]), r.angles.findIndex(a => a.angle === design.angle));

    fabrication();

    // Conditions
    const conds = [
      ['Incident medium', 'Air, n = 1'], ['Angle of incidence', design.angle + '°'], ['Light', lightText[0].toUpperCase() + lightText.slice(1)],
      ['Band', `${design.from} to ${design.to} nm, every 2 nm`], ['Substrate', `${sub.label} (front face only)`], ['Band centre', `${c} nm`],
      ['Thickness errors', `Independent per layer, normal distribution, 1σ = ${fmtErr(s.spread)}` + (s.run ? `; shared by the whole run, 1σ = ${fmtErr(s.run)}` : '')], ['Index errors', s.index ? `Shared by all layers of a material, normal distribution, 1σ = ${+s.index.toPrecision(3)}; metals unchanged` : 'None'], ['Runs simulated', `${s.samples} per error level, random seed 7`],
      ['Specification', specText], ['Engine', 'coating-engine.js ' + E.VERSION],
    ];
    const cd = $('r-conds'); cd.innerHTML = '';
    for (const [k, v] of conds) { const d = el('div'); d.append(el('dt', '', k), el('dd', '', v)); cd.append(d); }

    // References
    const ul = $('r-refs'); ul.innerHTML = '';
    for (const id of [...used, design.substrate]) {
      const m = lib[id], li = el('li');
      li.append(el('b', '', m.label), document.createTextNode(` ${m.note} ${m.reference}`.trimEnd()), document.createTextNode(m.doi ? ` doi:${m.doi}` : ''));
      ul.append(li);
    }
    $('r-link').textContent = location.href.split('#')[0].replace(/coating-report\.html.*$/, 'coating-report.html') + location.hash;
  }

  // ---------- fabrication evidence ----------
  function fabrication() {
    const t = $('r-fab'), ol = $('r-fab-refs'); t.innerHTML = ''; ol.innerHTML = '';
    if (!fab) { $('r-fab-note').textContent = 'The fabrication records could not load, so this section is empty. Reload the page to try again.'; return; }
    const P = window.CoatingProcesses, r = fab.check(design.layers.map(l => l.material), design.substrate, id => lib[id].like || id);
    const cited = [], num = rec => { let i = cited.indexOf(rec); if (i < 0) { cited.push(rec); i = cited.length - 1; } return i + 1; };
    const head = el('thead'), hr = el('tr');
    for (const h of ['Layer', 'Film', 'Grown on', 'Evidence', 'Records']) { const th = el('th', '', h); th.scope = 'col'; hr.append(th); }
    head.append(hr); t.append(head);
    const body = el('tbody');
    for (const x of r.interfaces) {
      const tr = el('tr');
      const recs = x.level === 'direct' || x.level === 'stack' ? x.records.map(num).map(n => `[${n}]`).join(' ') : x.level === 'film' ? `${x.records.length} elsewhere` : '';
      [String(x.position), lib[x.top].label, lib[x.bottom].label + (x.onSubstrate ? ' (substrate)' : ''), fab.levels[x.level], recs].forEach(v => tr.append(el('td', '', v)));
      body.append(tr);
    }
    t.append(body);
    cited.forEach((rec, i) => {
      const li = el('li'); const ref = rec.reference;
      li.append(el('b', '', `[${i + 1}] `), document.createTextNode(P.cite(rec) + (ref.doi ? `, doi:${ref.doi}` : rec.url ? `, ${rec.url}` : '') + (ref.journal_version ? `; journal version ${ref.journal_version.journal} (${ref.journal_version.year}), doi:${ref.journal_version.doi}` : '') + '. '));
      const cond = P.conditions(rec); if (cond.length) li.append(document.createTextNode(cond.join(', ') + '. '));
      li.append(el('i', '', P.EVIDENCE[rec.evidence] + (rec.checked ? ', checked.' : ', not yet checked.')));
      ol.append(li);
    });
    ol.append(el('li', 'fab-common', r.common.length ? `${r.common.join(' or ')} records cover every film.` : 'No technique has records for every film yet.'));
  }

  // ---------- start ----------
  async function start() {
    try {
      const data = await (await fetch('coating-materials.json?v=4')).json();
      lib = core = E.library(data);
      layerIds = data.materials.filter(m => m.role === 'layer').map(m => m.id);           // transparent films: the design search uses these
      stackIds = data.materials.filter(m => m.role === 'layer' || m.role === 'metal').map(m => m.id); // any layer a stack may hold, metals included
      substrateIds = data.materials.filter(m => m.role === 'substrate').map(m => m.id);
    } catch (_) { status('The material data could not load. Reload the page to try again.', 'error'); return; }
    try { fab = window.CoatingProcesses.create(await (await fetch('coating-processes.json?v=9')).json()); } catch (_) { fab = null; } // the report works without it
    const p = parse();
    if (!p) {
      $('sheet').hidden = true; $('tools').querySelectorAll('label, .rep-actions').forEach(n => { n.hidden = true; });
      status(linkProblem ? 'There is no report for this link. ' + linkProblem : 'No design in this link. Design a coating first, then choose "Tolerance report".', 'error');
      return;
    }
    design = p.design;
    // A formula also gives numbers outside its measured range, so stop here instead of reporting them.
    const gaps = E.gaps([lib[design.substrate], ...design.layers.map(l => lib[l.material])], design.from, design.to);
    if (gaps.length) {
      $('sheet').hidden = true; $('tools').querySelectorAll('label, .rep-actions').forEach(n => { n.hidden = true; });
      status(E.gapText(gaps, design.from, design.to) + ' There is no report for this link. The range of a material can change when its source is checked again.', 'error');
      return;
    }
    const nominal = E.meanR(stackOf(), goalOf(), 2);
    settings = {
      raw: p.raw,
      spec: p.spec ?? defaultSpec(nominal), worst: p.worst,
      spread: p.spread ?? 0.02, run: p.run ?? 0, index: p.index ?? 0,
      samples: Math.round(p.samples ?? 400),
    };
    $('spec').value = +(settings.spec * 100).toPrecision(6); $('spread').value = +(settings.spread * 100).toPrecision(4); $('samples').value = settings.samples;
    $('worst').value = settings.worst == null ? '' : +(settings.worst * 100).toPrecision(6); $('worst-name').textContent = design.goal === 'hr' ? 'Lowest R (%)' : 'Highest R (%)';
    $('run-error').value = +(settings.run * 100).toPrecision(4); $('index-error').value = settings.index;
    $('tools').addEventListener('submit', e => { e.preventDefault(); if (readTools()) run(); });
    window.AccountExports.bind($('print'), () => window.print());
    if (window.matchMedia) matchMedia('print').addEventListener('change', () => result && render());
    let t = 0; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => result && render(), 150); });
    run();
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
})();
