// Coating designer page: inputs, chart, layer table, tolerance, exports. The optics live in coating-engine.js;
// designs and tolerance checks run in coating-worker.js so the page stays responsive.
(() => {
  'use strict';
  const E = window.CoatingEngine, O = window.CoatingOwn;
  const $ = id => document.getElementById(id);
  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const fmt = (x, d = 2) => (x * 100).toFixed(d) + ' %';

  let core = null, coreIds = null;                    // the site's materials and their lists
  let lib = null, layerIds = [], stackIds = [], substrateIds = [], fab = null; // the same, with the visitor's own materials
  let own = [];                                       // the visitor's own materials (coating-own.js)
  const state = { goal: 'ar', from: 420, to: 680, block: { from: 730, to: 920 }, share: 0.5, angle: 0, pol: 'avg', substrate: 'NBK7', materials: ['MgF2', 'Ta2O5'], count: 4, layers: [],
    min: 5,                                          // thinnest layer the designer may use, nm
    spec: { mean: 0.005, worst: 0.01 }, specSet: false, // limits in the band (0..1; worst may be null); specSet: chosen by the visitor
    errors: { spread: 0.02, run: 0.01, index: 0.01 }, samples: 300 };
  let tol = null, busy = false;

  // ---------- worker ----------
  let worker = null, nextId = 0;
  const pending = new Map();
  function ask(msg) {
    if (!worker) {
      worker = new Worker('coating-worker.js?v=16');
      worker.onmessage = e => { const p = pending.get(e.data.id); if (p) { pending.delete(e.data.id); e.data.ok ? p.resolve(e.data) : p.reject(new Error(e.data.error)); } };
    }
    return new Promise((resolve, reject) => { const id = ++nextId; pending.set(id, { resolve, reject }); worker.postMessage({ ...msg, own: ownInUse(), id }); });
  }

  // ---------- own materials ----------
  function setOwn(list) {
    own = list; lib = O.merge(core, own);
    const of = role => own.filter(m => m.role === role).map(m => m.id);
    layerIds = [...coreIds.layer, ...of('layer')]; stackIds = [...coreIds.stack, ...of('layer')]; substrateIds = [...coreIds.substrate, ...of('substrate')];
  }
  // The ones a link has to carry: ticked, in a layer, or the substrate.
  const ownInUse = () => own.filter(m => m.id === state.substrate || state.materials.includes(m.id) || state.layers.some(l => l.material === m.id)).map(m => m.spec);
  const sameAs = id => lib[id].like || id;                       // the library material whose fabrication records apply
  const count = id => state.layers.filter(l => l.material === id).length;
  // Puts one material where another was: in the layers, in the choice of materials and as the substrate.
  function swap(from, to) {
    for (const l of state.layers) if (l.material === from) l.material = to;
    state.materials = [...new Set(state.materials.map(id => id === from ? to : id))];
    if (state.substrate === from) state.substrate = to;
  }
  function editOwn(old) {
    if (busy) return;
    if (!old && own.length >= O.MAX_MATERIALS) { status(`A design can have ${O.MAX_MATERIALS} materials of your own. Remove one first.`, 'error'); return; }
    window.CoatingOwnForm.open({
      library: core, films: coreIds.layer, substrates: coreIds.substrate, band: [span().from, span().to], uses: count, spec: old && old.spec,
      save(spec, inPlace) {
        const m = O.make(spec, core), others = own.filter(x => x !== old && x.id !== m.id);
        const layers = inPlace ? count(m.like) : 0;
        if (old) swap(old.id, m.id);
        setOwn([...others, m]);
        if (!old && m.role === 'substrate') state.substrate = m.id;
        else if (!old && inPlace) swap(m.like, m.id);
        else if (!old && !state.materials.includes(m.id)) state.materials.push(m.id);
        after(old ? `${m.label} saved.` : m.role === 'substrate' ? `${m.label} is now the substrate.` : layers ? `${m.label} replaces ${lib[m.like].label} in ${layers} ${layers === 1 ? 'layer' : 'layers'}. The thicknesses are unchanged; Refine adjusts them.` : `${m.label} added. Press Design to use it.`);
      },
      remove() {
        const used = count(old.id) > 0 || state.substrate === old.id;
        if (used && !old.like) return 'It is used in this design. Choose another material there first.';
        if (used) swap(old.id, old.like);
        state.materials = state.materials.filter(id => id !== old.id);
        setOwn(own.filter(x => x !== old));
        after(used ? `${old.label} removed. ${lib[old.like].label} from the library takes its place.` : `${old.label} removed.`);
        return '';
      },
    });
  }
  function after(text) { suggestSpec(); buildInputs(); changed(true); if (!missing().length) status(text, 'ok'); }
  function ownList() {
    const box = $('own-list'); box.innerHTML = '';
    for (const m of own) { const b = el('button', null, 'Edit ' + m.label); b.type = 'button'; b.title = m.note; b.addEventListener('click', () => editOwn(m)); box.append(b); }
  }

  // ---------- helpers ----------
  const goalOf = () => ({ kind: state.goal, from: state.from, to: state.to, angle: state.angle, pol: state.pol,
    ...(state.goal === 'filter' && { block: { ...state.block } }), ...(state.goal === 'split' && { share: state.share }) });
  const G = () => E.GOALS[state.goal];                 // what this goal is called and which numbers describe it
  const span = () => E.goalSpan(goalOf());             // the band, or for a filter both bands and the gap between them
  const stackOf = (layers = state.layers) => ({ layers: layers.map(l => ({ material: lib[l.material], thickness: l.thickness })), substrate: lib[state.substrate] });
  const centre = () => (state.from + state.to) / 2;
  const view = () => {
    const all = span(), pad = Math.max(20, (all.to - all.from) * (state.goal === 'filter' ? 0.06 : 0.15));
    const lo = Math.max(...[state.substrate, ...state.layers.map(l => l.material)].map(id => lib[id].range[0]));
    const hi = Math.min(...[state.substrate, ...state.layers.map(l => l.material)].map(id => lib[id].range[1]));
    const from = Math.max(lo, all.from - pad), to = Math.min(hi, all.to + pad);
    if (Math.min(to, all.to) - Math.max(from, all.from) >= 10) return { from, to, design: true };
    return { from: all.from - pad, to: all.to + pad, design: false }; // the data miss the band: an empty chart with the right axis
  };
  function status(text, kind = '') { const s = $('status'); s.textContent = text; s.dataset.kind = kind; gapShown = false; }
  // A link, a saved design or a new band can ask for wavelengths the data do not cover: say so and show no result for the band.
  let gapShown = false;
  const missing = () => E.gaps([lib[state.substrate], ...state.layers.map(l => lib[l.material])], span().from, span().to);
  const gapText = m => E.gapText(m, span().from, span().to);
  function checkRange() {
    const m = missing(), v = view();
    if (m.length) {
      status(gapText(m) + (v.design ? ' The chart shows the part the data cover.' : '') + ' Change the band or the material.', 'error'); gapShown = true;
    } else if (gapShown) { status(''); suggestSpec(); }
    for (const id of ['save-json', 'save-csv', 'save-layers']) $(id).disabled = m.length > 0;
    return !m.length;
  }
  function covers(id) { return lib[id].covers(span().from, span().to); }

  // ---------- inputs ----------
  function buildInputs() {
    $('substrate').innerHTML = '';
    for (const id of substrateIds) $('substrate').add(new Option(lib[id].label, id, false, id === state.substrate));
    const box = $('materials'); box.innerHTML = '';
    for (const id of layerIds) {
      const m = lib[id], lab = document.createElement('label'); lab.className = 'chip';
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.className = 'chip-in'; cb.value = id; cb.checked = state.materials.includes(id);
      const name = document.createElement('span'); name.className = 'm-name'; name.textContent = m.label;
      const n = document.createElement('span'); n.className = 'm-n'; n.dataset.id = id;
      lab.append(cb, name, n); box.append(lab);
      cb.addEventListener('change', () => { state.materials = [...box.querySelectorAll('input:checked')].map(x => x.value); refreshMaterials(); save(); });
    }
    for (const [id, key] of [['goal', 'goal'], ['pol', 'pol'], ['substrate', 'substrate']]) $(id).value = state[key];
    for (const key of ['from', 'to', 'angle', 'count']) $(key).value = state[key];
    $('block-from').value = state.block.from; $('block-to').value = state.block.to; $('share').value = +(state.share * 100).toPrecision(4);
    showGoal();
    $('thinnest').value = state.min;
    showTolInputs();
    ownList();
    refreshMaterials();
  }
  function refreshMaterials() {
    for (const span of document.querySelectorAll('.m-n')) {
      const m = lib[span.dataset.id], ok = covers(m.id), cb = span.parentElement.querySelector('input');
      span.textContent = ok ? m.nk(centre()).n.toFixed(2) : '';
      span.parentElement.title = ok ? `${m.label}: n ${m.nk(centre()).n.toFixed(3)} at ${Math.round(centre())} nm` : `${m.label}: data cover ${Math.round(m.range[0])} to ${Math.round(m.range[1])} nm only`;
      cb.disabled = !ok; span.parentElement.classList.toggle('off', !ok);
      if (!ok && cb.checked) { cb.checked = false; state.materials = state.materials.filter(x => x !== m.id); }
    }
    $('mat-count').textContent = state.materials.length + ' selected';
  }
  // Only the inputs the chosen goal needs.
  function showGoal() {
    const filter = state.goal === 'filter';
    $('block-row').hidden = !filter; $('share-row').hidden = state.goal !== 'split';
    $('from-name').textContent = filter ? 'Pass from (nm)' : 'From (nm)'; $('to-name').textContent = filter ? 'Pass to (nm)' : 'To (nm)';
    $('t-result').textContent = G().key === 'T' ? 'Transmittance' : 'Reflectance';
    $('chart').setAttribute('aria-label', `${G().key === 'T' ? 'Transmittance' : 'Reflectance'} against wavelength`);
  }
  // A new goal starts from usual values: a filter needs many layers and a blocked band beside the pass band; a plate beam splitter stands
  // at 45 degrees. Values changed for the last goal and not touched since go back.
  let adapted = {};
  function adaptInputs(kind) {
    for (const [id, [before, set]] of Object.entries(adapted)) if ($(id).value === set) $(id).value = before;
    adapted = {};
    const put = (id, value) => { adapted[id] = [$(id).value, String(value)]; $(id).value = String(value); };
    if (kind === 'filter') {
      const from = Number($('from').value), to = Number($('to').value), b0 = Number($('block-from').value), b1 = Number($('block-to').value);
      if (Number($('count').value) < 24) put('count', 24);
      if (E.goalProblem({ kind, from, to, block: { from: b0, to: b1 } })) {
        const tidy = x => Math.round(x / 10) * 10, above = to * 1.35 <= 1900;
        $('block-from').value = above ? tidy(to * 1.08) : tidy(from * 0.7); $('block-to').value = above ? tidy(to * 1.35) : tidy(from * 0.92);
      }
    } else if (kind === 'split') { if (Number($('angle').value) === 0) put('angle', 45); if (Number($('count').value) < 6) put('count', 6); }
  }
  function readInputs() {
    const num = (id, lo, hi) => { const v = Number($(id).value); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : NaN; };
    const from = num('from', 250, 2000), to = num('to', 250, 2000);
    if (!(to - from >= 10)) { status('The band needs "To" at least 10 nm above "From".', 'error'); return false; }
    const goal = { kind: $('goal').value, from, to, block: { from: num('block-from', 250, 2000), to: num('block-to', 250, 2000) }, share: $('share').value.trim() === '' ? NaN : Number($('share').value) / 100 };
    const wrong = E.goalProblem(goal);
    if (wrong) { status(wrong, 'error'); return false; }
    const sub = lib[$('substrate').value], all = E.goalSpan(goal);
    if (!sub.covers(all.from, all.to)) { status(`${sub.label} data cover ${Math.round(sub.range[0])} to ${Math.round(sub.range[1])} nm. Narrow the band.`, 'error'); return false; }
    if (goal.kind === 'filter') state.block = goal.block;
    if (goal.kind === 'split') state.share = goal.share;
    Object.assign(state, { goal: goal.kind, from, to, angle: num('angle', 0, 70) || 0, pol: $('pol').value, substrate: sub.id, count: Math.round(num('count', 1, E.MAX_LAYERS)) || 1, min: num('thinnest', 1, 50) || 5 });
    return true;
  }
  // The specification and the errors, in the units of the form (percent, except the index).
  const inPct = x => x == null ? '' : String(+(x * 100).toPrecision(6));
  function showTolInputs() {
    const g = G(), rule = i => g.least[i] ? 'at least (%)' : 'at most (%)', cap = x => x[0].toUpperCase() + x.slice(1);
    $('spec-mean-name').textContent = state.goal === 'split' ? 'Mean R and T, off by at most (± %)' : `${cap(g.mean)}, ${rule(0)}`;
    $('spec-worst-name').textContent = state.goal === 'split' ? 'Anywhere in band, at most (± %)' : `${cap(g.worst)}, ${rule(1)}`;
    $('spec-mean').value = inPct(state.spec.mean); $('spec-worst').value = inPct(state.spec.worst);
    $('spread').value = inPct(state.errors.spread); $('run-error').value = inPct(state.errors.run); $('index-error').value = String(state.errors.index); $('samples').value = state.samples;
  }
  function readTolInputs() {
    const num = (id, lo, hi) => { const text = $(id).value.trim(), v = Number(text); return text !== '' && Number.isFinite(v) && v >= lo && v <= hi ? v : NaN; };
    const mean = num('spec-mean', 0, 100) / 100, noWorst = $('spec-worst').value.trim() === '' && !$('spec-worst').validity.badInput, worst = noWorst ? null : num('spec-worst', 0, 100) / 100;
    const errors = { spread: num('spread', 0, 20) / 100, run: num('run-error', 0, 20) / 100, index: num('index-error', 0, 0.2) }, samples = Math.round(num('samples', 50, 2000));
    if (Number.isNaN(mean) || Number.isNaN(worst)) return 'The specification needs values from 0 to 100 %. Leave the second one empty for no limit.';
    if (Object.values(errors).some(Number.isNaN)) return 'Thickness errors go from 0 to 20 %, the index error from 0 to 0.2.';
    if (Number.isNaN(samples)) return 'Choose 50 to 2000 runs.';
    if (!(errors.spread + errors.run + errors.index > 0)) return 'Enter at least one error above zero.';
    Object.assign(state, { spec: { mean, worst }, errors, samples });
    return '';
  }
  // Without a specification from the visitor: usual limits for an anti-reflection coating; for the other goals, about twice the losses of the design.
  function suggestSpec() {
    if (state.specSet) return;
    const goal = goalOf(), perfect = { ar: [0, 0], hr: [0.995, 0.99], split: [state.share, state.share], filter: [0.995, 0.01] }[state.goal]; // used when there is nothing to calculate from
    const b = state.goal === 'ar' || missing().length ? { mean: perfect[0], worst: perfect[1] } : E.bandR(stackOf(), goal, Math.min(2, E.fineStep(stackOf(), goal) * 2));
    state.spec = E.suggestSpec(goal, b);
    showTolInputs();
  }

  // The nearest wavelength the data cover: used for shading and drawing only, never for a result.
  const nearest = (id, nm) => Math.min(lib[id].range[1], Math.max(lib[id].range[0], nm));

  // ---------- layers table ----------
  function renderRows() {
    const tb = $('rows'); tb.innerHTML = '';
    const c = centre();
    state.layers.forEach((l, i) => {
      const tr = document.createElement('tr'); tr.dataset.i = i;
      tr.addEventListener('pointerenter', () => setHot(i)); tr.addEventListener('pointerleave', () => setHot(null));
      tr.addEventListener('focusin', () => setHot(i)); tr.addEventListener('focusout', () => setHot(null));
      const sel = document.createElement('select'); sel.setAttribute('aria-label', `Layer ${i + 1} material`); sel.title = lib[l.material].label;
      for (const id of stackIds) sel.add(new Option(lib[id].label + (lib[id].role === 'metal' ? ' (metal)' : ''), id, false, id === l.material));
      sel.addEventListener('change', () => { l.material = sel.value; edited(); });
      const th = document.createElement('input'); th.type = 'number'; th.min = '0'; th.max = '2000'; th.step = '0.01'; th.value = l.thickness; th.inputMode = 'decimal';
      th.setAttribute('aria-label', `Layer ${i + 1} thickness in nm`);
      th.addEventListener('change', () => { const v = Number(th.value); if (Number.isFinite(v) && v >= 0) { l.thickness = Math.round(v * 100) / 100; edited(); } else th.value = l.thickness; });
      const known = lib[l.material].covers(c, c), q = lib[l.material].nk(nearest(l.material, c)), n = q.n, metal = lib[l.material].role === 'metal';
      const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'rm'; rm.textContent = '×'; rm.title = 'Remove layer'; rm.setAttribute('aria-label', `Remove layer ${i + 1}`);
      rm.addEventListener('click', () => { state.layers.splice(i, 1); edited(); });
      const num = document.createElement('span'); num.className = 'sw'; num.textContent = String(i + 1);
      num.style.setProperty('--a', metal ? 1 : swatch(n)); if (metal) num.classList.add('sw-metal');
      const cells = [num, sel, th, !known ? 'no data' : metal ? `${n.toFixed(2)}, k ${q.k.toFixed(2)}` : n.toFixed(3), metal ? 'metal' : known ? (n * l.thickness / (c / 4)).toFixed(2) : '–', rm];
      cells.forEach((x, j) => { const td = document.createElement('td'); if (j === 4) td.className = 'qw'; if (typeof x === 'string') td.textContent = x; else td.append(x); tr.append(td); });
      tb.append(tr);
    });
    if (!state.layers.length) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 6; td.className = 'empty'; td.textContent = 'No layers. Press Design, or add one.'; tr.append(td); tb.append(tr); }
    $('refine').disabled = !state.layers.length || busy;
  }

  // ---------- chart and stack drawing ----------
  // A new design animates: the curve moves from the old spectrum to the new one, and the stack drawing grows or reshapes.
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const swatch = n => Math.min(0.8, Math.max(0.12, 0.14 + 0.62 * (n - 1.3) / 1.2)).toFixed(3); // the same shade as the drawing
  let plot = null, data = null, shown = null, holdY = 0, cursor = null, tween = 0, pal = null, hot = null, marks = [], drawn = null;
  const palette = () => ({
    ink: css('--text-2') || '#B4B8BF', grid: css('--line') || 'rgba(236,231,220,.09)', beam: css('--beam') || '#EFB653', ring: css('--surface') || '#11161D',
    bandFill: 'rgba(239, 182, 83, .09)', bandEdge: 'rgba(239, 182, 83, .4)', tolFill: 'rgba(163, 140, 217, .28)', limit: css('--danger') || '#E5736B',
    blockFill: 'rgba(236, 231, 220, .035)', areaTop: 'rgba(239, 182, 83, .2)', glow: 'rgba(239, 182, 83, .6)', cursor: 'rgba(236, 231, 220, .3)',
  });
  function spectra() {
    const v = view(), goal = goalOf();
    const opt = { from: v.from, to: v.to, step: state.layers.length > 16 || state.goal === 'filter' ? Math.max(0.25, (v.to - v.from) / 800) : Math.max(0.5, (v.to - v.from) / 400), angle: goal.angle, pol: goal.pol };
    const bare = v.design || lib[state.substrate].covers(v.from, v.to);
    return { v, design: v.design ? E.spectrum(stackOf(), opt) : [], bare: bare ? E.spectrum({ layers: [], substrate: lib[state.substrate] }, opt) : [] };
  }
  // On a laptop or desktop the first screen fits the window (screens.css): there the chart fills its box.
  const fit = matchMedia('screen and (min-width: 1001px) and (min-height: 560px)');
  const chartHeight = () => { const h = fit.matches ? $('chart').parentElement.clientHeight : 0; return h >= 160 ? h : 0; };
  const chartOpts = design => ({
    height: chartHeight(), view: data.v, band: { from: state.from, to: state.to }, key: G().key, full: state.goal !== 'ar', block: state.goal === 'filter' ? state.block : null, target: state.goal === 'split' ? state.share : null, design, bare: data.bare, showDesign: state.layers.length > 0,
    tol: tol ? tol.band : null, limits: tol ? E.limitLines(goalOf(), tol.spec.worst) : [], fx: true, cursor, ymax: holdY, colours: pal,
  });
  function paint() { if (data && $('chart').parentElement.clientWidth) plot = window.CoatingChart.draw($('chart'), chartOpts(shown || data.design)); }
  // animate: true for a new or edited design; a change of band, angle or substrate redraws at once.
  function draw(animate = false) {
    cancelAnimationFrame(tween);
    const prev = shown, prevV = data && data.v, before = drawn;
    data = spectra(); pal = palette();
    $('lg-tol').hidden = !tol; $('lg-limit').hidden = !tol || tol.spec.worst == null;
    figures();
    const to = data.design, after = state.layers.map(l => ({ ...l }));
    const fits = prev && prevV && prev.length === to.length && prevV.from === data.v.from && prevV.to === data.v.to;
    const morph = before && before.length === after.length && after.length > 0; // same count: reshape; otherwise grow anew
    if (!animate || still.matches || !fits) { shown = to; holdY = 0; paint(); stack(animate && !still.matches && !morph); return; }
    holdY = window.CoatingChart.scale(chartOpts(to));
    if (!morph) stack(true);
    const t0 = performance.now(), dur = 450;
    const frame = now => {
      const f = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - f, 3);
      shown = to.map((p, i) => ({ nm: p.nm, R: prev[i].R + (p.R - prev[i].R) * e, T: prev[i].T + (p.T - prev[i].T) * e }));
      paint();
      if (morph) stack(false, after.map((l, i) => ({ material: l.material, thickness: before[i].thickness + (l.thickness - before[i].thickness) * e })));
      if (f < 1) tween = requestAnimationFrame(frame); else { shown = to; holdY = 0; paint(); }
    };
    tween = requestAnimationFrame(frame);
  }
  // Ends the change from one design to the next at once and removes the crosshair: a copy of the chart must show the final curve.
  function settle() {
    if (!data) return;
    cancelAnimationFrame(tween); shown = data.design; holdY = 0; cursor = null; paint(); stack(false);
  }
  // The cross-section: layers to scale, the beam in, R out (brighter for more reflection), and the evidence on each interface.
  function stack(grow = false, layers = state.layers) {
    const svg = $('stack'); if (!svg) return;
    const goal = goalOf(), c = centre();
    const gap = missing().length > 0, band = gap ? [] : E.spectrum(stackOf(layers), { from: goal.from, to: goal.to, step: 1, angle: goal.angle, pol: goal.pol }); // the same sampling as the figures
    const mean = k => band.reduce((s, p) => s + p[k], 0) / band.length;
    window.CoatingStack.render(svg, {
      layers: layers.map(l => ({ label: lib[l.material].label, thickness: l.thickness, n: lib[l.material].nk(nearest(l.material, c)).n, metal: lib[l.material].role === 'metal' })),
      substrate: { label: lib[state.substrate].label, n: lib[state.substrate].nk(nearest(state.substrate, c)).n },
      angle: state.angle, R: gap ? null : mean('R'), T: gap ? null : mean('T'), marks, hot, grow,
    });
    drawn = layers.map(l => ({ ...l }));
  }
  function setHot(i) {
    hot = i;
    for (const g of document.querySelectorAll('#stack .cs-layer')) g.classList.toggle('is-hot', +g.dataset.i === i);
    for (const tr of document.querySelectorAll('#rows tr')) tr.classList.toggle('is-hot', tr.dataset.i != null && +tr.dataset.i === i);
  }
  function figures() {
    const goal = goalOf(), stack = stackOf(), bare = { layers: [], substrate: stack.substrate }, gap = missing().length > 0;
    const d = gap ? [] : E.spectrum(stack, { ...goal, step: 1 }), b = stack.substrate.covers(goal.from, goal.to) ? E.spectrum(bare, { ...goal, step: 1 }) : [];
    const mean = (a, k = 'R') => a.reduce((s, p) => s + p[k], 0) / a.length;
    const hr = state.goal === 'hr', md = mean(d), mb = mean(b);
    const gain = !hr && state.layers.length && md > 0 && md < mb ? `${mb / md >= 10 ? Math.round(mb / md) : (mb / md).toFixed(1)}× below bare` : '';
    const total = ['Total thickness', state.layers.reduce((s, l) => s + l.thickness, 0).toFixed(1) + ' nm', `${state.layers.length} layer${state.layers.length === 1 ? '' : 's'}`];
    const near = gap || state.goal === 'ar' ? null : E.bandR(stack, goal, E.fineStep(stack, goal)); // fine enough for the narrow features of thick stacks
    const sp = !gap && state.goal === 'split' && state.angle > 0 ? ['s', 'p'].map(pol => E.bandR(stack, { ...goal, pol }, 1).mean) : null;
    const no = 'no data', rows = state.goal === 'filter' ? [
      ['Mean T, pass band', gap ? no : fmt(near.mean), `${state.from} to ${state.to} nm`],
      ['Mean T, blocked band', gap ? no : fmt(mean(E.spectrum(stack, { ...goal, ...state.block, step: 1 }), 'T')), `${state.block.from} to ${state.block.to} nm`],
      ['Highest T, blocked band', gap ? no : fmt(near.worst)],
      total,
    ] : state.goal === 'split' ? [
      ['Mean R in band', gap ? no : fmt(near.mean), `target ${+(state.share * 100).toPrecision(3)} %, mean T ${gap ? no : fmt(mean(d, 'T'), 1)}`],
      ['R farthest from target', gap ? no : fmt(near.worst)],
      ...(sp ? [['Mean R, s / p (%)', `${(sp[0] * 100).toFixed(1)} / ${(sp[1] * 100).toFixed(1)}`, 'by polarisation']] : []),
      total,
    ] : [
      ['Mean R in band', gap ? 'no data' : fmt(hr ? near.mean : md, hr ? 2 : 3), gain],
      [hr ? 'Lowest R in band' : 'Highest R in band', gap ? 'no data' : fmt(hr ? near.worst : Math.max(...d.map(p => p.R)), hr ? 2 : 3)],
      ['Bare substrate', b.length ? fmt(mb, 2) : 'no data', 'mean R in band'],
      total,
    ];
    const absorbs = Math.max(...d.map(p => p.A));
    if (absorbs > 1e-4) rows.push(['Absorption', fmt(absorbs, 3), 'highest in band']);
    const lost = gap ? '' : E.lossText(stack, goal), loss = [lost, gap ? '' : E.polText(stack, goal)].filter(Boolean).join(' '); $('loss').textContent = loss; $('loss').hidden = !loss;
    $('loss').classList.toggle('plain', !lost); // red is for lost light only
    const dl = $('figures'); dl.innerHTML = '';
    for (const [k, val, sub] of rows) {
      const div = document.createElement('div'); const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = val;
      div.append(dt, dd);
      if (sub) { const sm = document.createElement('dd'); sm.className = 'fig-sub'; sm.textContent = sub; div.append(sm); }
      dl.append(div);
    }
  }
  function hover(e) {
    if (!plot || !data.design.length) return;
    const r = $('chart').getBoundingClientRect(), x = e.clientX - r.left;
    if (x < plot.m.l || x > plot.m.l + plot.W) { leave(); return; }
    const nm = plot.v.from + (x - plot.m.l) / plot.W * (plot.v.to - plot.v.from);
    const goal = goalOf(), d = E.at(stackOf(), nm, goal.angle, goal.pol)[G().key], b = E.at({ layers: [], substrate: lib[state.substrate] }, nm, goal.angle, goal.pol)[G().key];
    $('readout').textContent = `${nm.toFixed(0)} nm · ${G().key} · design ${fmt(d, 3)} · bare ${fmt(b, 2)}`;
    cursor = nm; paint();
  }
  function leave() { $('readout').textContent = ''; if (cursor != null) { cursor = null; paint(); } }

  // ---------- actions ----------
  function setBusy(on) {
    busy = on; for (const id of ['design', 'refine', 'tolerance', 'yield', 'add']) $(id).disabled = on; if (!on) $('refine').disabled = !state.layers.length;
    document.querySelector('.coat').classList.toggle('is-busy', on);
  }
  // The chosen films that a design does without because they absorb, as a sentence. A mirror's R counts that loss already.
  function leftOut(layers) {
    const out = state.goal === 'hr' ? [] : state.materials.filter(id => !layers.some(l => l.material === id) && E.absorbs(lib[id], goalOf())).map(id => lib[id].label);
    return out.length ? ` ${out.join(', ')} absorb${out.length > 1 ? '' : 's'} light in this band and ${out.length > 1 ? 'are' : 'is'} not used.` : '';
  }
  async function design(e) {
    e && e.preventDefault();
    if (busy || !readInputs()) return;
    refreshMaterials();
    if (!state.materials.length) { status('Choose a material.', 'error'); return; }
    if (state.count > 1 && state.materials.length < 2) { status('Choose two materials.', 'error'); return; }
    setBusy(true); status(state.count > 30 ? 'Designing… A stack this thick can take up to a minute.' : 'Designing…');
    const t0 = performance.now();
    try {
      const r = await ask({ type: 'design', goal: goalOf(), substrate: state.substrate, materials: state.materials, layers: state.count, starts: state.count > 8 ? 6 : 10, seed: 1, minLayer: state.min });
      state.layers = r.layers; tol = null; suggestSpec();
      status(`Done, ${((performance.now() - t0) / 1000).toFixed(1)} s.${r.layers.length < state.count ? ` The best design found has ${r.layers.length} layer${r.layers.length === 1 ? '' : 's'}, not ${state.count}.` : ''}${leftOut(r.layers)}`, 'ok');
      changed(true);
      if ($('main').dataset.view === 'design') window.Workspace.show('spectrum');
    } catch (err) { status('The design could not finish: ' + err.message, 'error'); }
    setBusy(false);
  }
  async function refine() {
    if (busy || !state.layers.length || !readInputs() || !checkRange()) return;
    setBusy(true); status('Refining…');
    try { const r = await ask({ type: 'refine', goal: goalOf(), stack: { layers: state.layers, substrate: state.substrate }, minLayer: state.min }); state.layers = r.layers; tol = null; status('Refined.', 'ok'); changed(true); }
    catch (err) { status('Refining failed: ' + err.message, 'error'); }
    setBusy(false);
  }
  const CHANGED = 'The design or its limits changed during the calculation. Run it again.';
  async function tolerance() {
    if (!readyToTest()) return;
    const asked = JSON.stringify(linkState()), same = () => JSON.stringify(linkState()) === asked; // a result belongs to the design it was made for
    setBusy(true); $('tol-result').textContent = `Simulating ${state.samples} runs…`;
    try {
      const r = await ask({ type: 'tolerance', goal: goalOf(), stack: { layers: state.layers, substrate: state.substrate }, spec: state.spec, errors: state.errors, samples: state.samples });
      if (same()) { tol = r.tolerance; showTol(); draw(); save(); } else $('tol-result').textContent = CHANGED;
    } catch (err) { $('tol-result').textContent = 'The check could not finish: ' + err.message; }
    setBusy(false);
  }
  function readyToTest() {
    if (busy) return false;
    if (!state.layers.length) { $('tol-result').textContent = 'No layers.'; return false; }
    if (!readInputs()) return false;
    if (!checkRange()) { $('tol-result').textContent = gapText(missing()); return false; }
    const problem = readTolInputs();
    if (problem) $('tol-result').textContent = problem;
    return !problem;
  }
  // Same materials, order and number of layers; new thicknesses that keep more simulated runs in specification.
  async function forYield() {
    if (!readyToTest()) return;
    const old = state.layers.map(l => ({ ...l })), asked = JSON.stringify(linkState());
    setBusy(true); $('tol-result').textContent = 'Searching for thicknesses that survive the errors…';
    try {
      const r = await ask({ type: 'yield', goal: goalOf(), stack: { layers: old, substrate: state.substrate }, spec: state.spec, errors: state.errors, samples: state.samples, minLayer: state.min });
      if (JSON.stringify(linkState()) !== asked) $('tol-result').textContent = CHANGED;
      else {
        if (r.better) { state.layers = r.layers; changed(true); }
        tol = r.tolerance; showTol({ better: r.better, before: r.before, old }); draw(r.better); save();
      }
    } catch (err) { $('tol-result').textContent = 'The search could not finish: ' + err.message; }
    setBusy(false);
  }
  const ERROR_NAMES = { spread: 'Each layer', run: 'Whole run', index: 'Index' };
  const errorSize = (kind, x) => kind === 'index' ? String(+x.toPrecision(3)) : +(x * 100).toPrecision(3) + ' %';
  const share = x => (x * 100).toFixed(x > 0.99 && x < 1 ? 1 : 0) + ' %';
  function showTol(made) {
    const box = $('tol-result'), g = G(), goal = goalOf(), d = state.goal === 'ar' ? 3 : 2; box.innerHTML = '';
    const line = (table, name, value) => { const tr = el('tr'), th = el('th', null, name); th.scope = 'row'; tr.append(th, el('td', null, value)); table.append(tr); };
    if (made) {
      const note = el('div', 'tol-note'), b = made.before, a = tol;
      note.append(document.createTextNode(made.better
        ? `Runs in specification: ${share(b.pass)} before, ${share(a.pass)} now. The price: with perfect layers, ${g.mean} goes from ${fmt(b.nominal.mean, d)} to ${fmt(a.nominal.mean, d)}.`
        : b.pass === 1 ? 'Every simulated run already meets the specification, so the design stays as it is.'
        : 'No better thicknesses found for these layers and errors. Try more layers, other materials or a looser specification.'));
      if (made.better) {
        const undo = el('button', null, 'Back to the earlier design'); undo.type = 'button';
        undo.addEventListener('click', () => { if (busy) return; state.layers = made.old; changed(true); });
        note.append(el('br'), undo);
      }
      box.append(note);
    }
    const p = el('p', 'tol-pass'); p.append(el('b', null, share(tol.pass)), document.createTextNode(`of ${tol.samples} simulated runs meet the specification, if the films have the index used here`)); box.append(p);
    if (!E.meets(goal, tol.nominal, tol.spec)) box.append(el('p', 'tol-pass', `The design misses the specification even without errors. ${E.missText(goal, tol.nominal, tol.spec)}`.trimEnd()));
    const facts = el('table', 'tol-facts'); facts.append(el('caption', null, `${g.key} in the band, 10 to 90 % of runs`));
    line(facts, state.goal === 'filter' ? 'Mean, pass' : 'Mean', `${(tol.p10 * 100).toFixed(d)} to ${fmt(tol.p90, d)}`);
    line(facts, { ar: 'Highest', hr: 'Lowest', split: 'Farthest', filter: 'Highest, blocked' }[state.goal], `${(tol.worst.p10 * 100).toFixed(d)} to ${fmt(tol.worst.p90, d)}`);
    box.append(facts);
    if (tol.alone.length > 1) {
      const one = el('table', 'tol-facts'); one.append(el('caption', null, 'Runs in specification with one error only'));
      for (const x of tol.alone) line(one, `${ERROR_NAMES[x.kind]}, ${errorSize(x.kind, x.size)}`, share(x.pass));
      box.append(one);
    }
    if (tol.first) { // the index of the real films is not confirmed yet
      const f = tol.first, one = el('table', 'tol-facts'), cap = x => x[0].toUpperCase() + x.slice(1), span = ([a, b]) => `${(a * 100).toFixed(d)} to ${fmt(b, d)}`; one.append(el('caption', null, 'First run, index not confirmed: range of 9 in 10 simulated coatings'));
      line(one, cap(g.mean), span(f.mean)); line(one, cap(g.worst), span(f.worst)); line(one, 'Meet the specification', share(f.pass)); box.append(one);
      const why = el('p', 'tol-why', E.firstRunText(stackOf(), goal) + ' '); why.append(Object.assign(el('a', null, 'See the test'), { href: 'coating-validation.html#trust' }), '.'); box.append(why);
    }
    box.firstChild.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' }); // the result can lie below the fold of the panel
  }
  function addLayer() {
    const id = state.materials[0] || layerIds[0];
    state.layers.push({ material: id, thickness: Math.round(centre() / (4 * lib[id].nk(centre()).n) * 10) / 10 });
    edited();
  }
  function edited() { if ($('status').dataset.kind !== 'error') status(''); changed(true); }
  function changed(animate = false) { tol = null; $('tol-result').textContent = ''; renderRows(); fabrication(); checkRange(); draw(animate); save(); }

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
    box.innerHTML = ''; marks = [];
    if (!fab) { sum.textContent = 'Records did not load.'; return; }
    if (!state.layers.length) { sum.textContent = 'No layers.'; return; }
    const r = fab.check(state.layers.map(l => l.material), state.substrate, sameAs);
    marks = r.interfaces.map(x => ({ level: x.level, title: `${label(x.top)} on ${label(x.bottom)}: ${fab.levels[x.level]}` }));
    const real = r.interfaces.filter(x => x.level !== 'same').length;
    sum.textContent = `${r.counts.direct} of ${real} interface${real === 1 ? '' : 's'} reported · ` + (r.common.length ? `${r.common.join(' or ')} records cover every film` : 'no technique has records for every film yet');
    for (const x of r.interfaces) {
      const li = el('li', 'fab-item'); li.dataset.level = x.level;
      const head = el('div', 'fab-head');
      head.append(el('span', 'fab-pos', String(x.position)), el('span', 'fab-pair', `${label(x.top)} on ${label(x.bottom)}${x.onSubstrate ? ' (substrate)' : ''}`), el('span', 'fab-level', fab.levels[x.level]));
      li.addEventListener('pointerenter', () => setHot(x.position - 1)); li.addEventListener('pointerleave', () => setHot(null));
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
        count: Math.min(E.MAX_LAYERS, d.layers_from_air.length), layers: d.layers_from_air.map(([material, thickness]) => ({ material, thickness })) });
      const films = [...new Set(state.layers.map(l => l.material).filter(id => layerIds.includes(id)))];
      if (films.length) state.materials = films;
      state.specSet = false; suggestSpec();
      buildInputs(); changed(true);
      status(`${P.short(r)}. ${d.substitutions}`, 'ok');
    });
  }

  // ---------- record, exports, share link ----------
  // The specification and the spread of the two numbers it limits, named after what they are for this goal.
  function specFields() {
    const [spec1, spec2, a, b] = { ar: ['spec_mean_R', 'spec_max_R', 'mean_R', 'worst_R'], hr: ['spec_mean_R', 'spec_min_R', 'mean_R', 'worst_R'],
      split: ['spec_mean_R_off_target', 'spec_max_R_off_target', 'mean_R', 'farthest_R'], filter: ['spec_min_mean_T_pass_band', 'spec_max_T_blocked_band', 'mean_T_pass_band', 'max_T_blocked_band'] }[state.goal];
    const three = (name, x) => ({ [name + '_p10']: x.p10, [name + '_p50']: x.p50, [name + '_p90']: x.p90 });
    return { [spec1]: tol.spec.mean, [spec2]: tol.spec.worst, ...three(a, tol), ...three(b, tol.worst) };
  }
  function record() {
    const goal = goalOf(), stack = stackOf(), bare = { layers: [], substrate: stack.substrate };
    const d = E.spectrum(stack, { ...goal, step: 1 }), b = E.spectrum(bare, { ...goal, step: 1 });
    const used = [...new Set([state.substrate, ...state.layers.map(l => l.material)])];
    return {
      kind: 'elyvris-coating-design', engine: 'coating-engine.js ' + E.VERSION, created: new Date().toISOString(),
      page: location.href.split('#')[0],
      inputs: { goal: state.goal, band_nm: [state.from, state.to], ...(goal.block && { blocked_band_nm: [goal.block.from, goal.block.to] }), ...(goal.share && { wanted_R: goal.share }), angle_deg: state.angle, polarisation: state.pol, ambient: 'air (n = 1)', substrate: state.substrate },
      layers_from_air: state.layers.map((l, i) => ({ position: i + 1, material: l.material, thickness_nm: l.thickness })),
      results: { ...(state.goal === 'filter' && (b => ({ mean_T_pass_band: b.mean, max_T_blocked_band: b.worst }))(E.bandR(stack, goal, E.fineStep(stack, goal)))),
        mean_R_band: d.reduce((s, p) => s + p.R, 0) / d.length, mean_T_band: d.reduce((s, p) => s + p.T, 0) / d.length, max_R_band: Math.max(...d.map(p => p.R)), min_R_band: Math.min(...d.map(p => p.R)), bare_mean_R_band: b.reduce((s, p) => s + p.R, 0) / b.length },
      tolerance: tol ? { thickness_error_1sigma: tol.spread, run_thickness_error_1sigma: tol.run, index_error_1sigma: tol.index, samples: tol.samples, ...specFields(), share_in_spec: tol.pass, first_run_index_not_confirmed: tol.first && { [G().key + '_mean_p05_p95']: tol.first.mean, [G().key + '_worst_p05_p95']: tol.first.worst, share_in_spec: tol.first.pass, basis: E.firstRunText(stack, goal) } } : null,
      materials: Object.fromEntries(used.map(id => [id, { label: lib[id].label, note: lib[id].note, reference: lib[id].reference, doi: lib[id].doi, source: lib[id].source,
        ...(lib[id].own && { own_values_nm_n_k: lib[id].values, library_curve_or_records: lib[id].like }) }])),
      fabrication: fab && state.layers.length ? fab.check(state.layers.map(l => l.material), state.substrate, sameAs).interfaces.map(x => ({ position: x.position, film: x.top, on: x.bottom, evidence: x.level, records: x.records.map(r => ({ id: r.id, doi: r.reference.doi, url: r.url, journal_doi: r.reference.journal_version ? r.reference.journal_version.doi : undefined })) })) : null,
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
  function linkState() {
    return { g: state.goal, f: state.from, t: state.to, ...(state.goal === 'filter' && { b: [state.block.from, state.block.to] }), ...(state.goal === 'split' && { r: state.share }), a: state.angle, p: state.pol, s: state.substrate, m: state.materials, c: state.count, l: state.layers.map(l => [l.material, l.thickness]),
      k: state.min, q: [state.spec.mean, state.spec.worst], e: [state.errors.spread, state.errors.run, state.errors.index], n: state.samples, // the report reads q, e and n too
      ...(ownInUse().length && { o: ownInUse() }) };
  }
  function save() {
    const s = linkState();
    const hash = '#d=' + encodeURIComponent(JSON.stringify(s));
    $('own-share').hidden = !s.o; // the link and the JSON file now carry the visitor's own values
    try { history.replaceState(null, '', hash); } catch (_) {}
    const rep = $('report'); if (rep) rep.href = 'coating-report.html' + hash;
    const line = $('stack-line'); if (line) line.textContent = state.layers.length ? describe() : '';
  }
  let linkProblem = '';
  function load() {
    linkProblem = '';
    const h = location.hash.match(/^#d=(.+)$/); if (!h) return false;
    try {
      const s = JSON.parse(decodeURIComponent(h[1]));
      let mats; try { mats = O.fromLink(s, core); } catch (err) { linkProblem = 'This link was not opened. ' + err.message; return false; }
      setOwn([...own.filter(m => !mats.some(x => x.id === m.id)), ...mats].slice(-O.MAX_MATERIALS)); // what the visitor entered before stays available
      const okId = (id, list) => list.includes(id), { kind, block, share, ...rest } = E.readGoal(s);
      adapted = {};
      Object.assign(state, { goal: kind, ...rest, ...(block && { block }), ...(share && { share }),
        substrate: okId(s.s, substrateIds) ? s.s : 'NBK7', materials: (s.m || []).filter(id => okId(id, layerIds)), count: Math.min(E.MAX_LAYERS, Math.max(1, Math.round(+s.c) || 4)),
        layers: (s.l || []).filter(([id, d]) => okId(id, stackIds) && Number.isFinite(+d) && +d >= 0).map(([id, d]) => ({ material: id, thickness: +d })),
        min: Math.min(50, Math.max(1, +s.k || 5)),
      });
      // Specification, errors and runs: older links do not have them.
      const inside = (x, hi) => typeof x === 'number' && x >= 0 && x <= hi;
      state.specSet = Array.isArray(s.q) && inside(s.q[0], 1) && (s.q[1] === null || inside(s.q[1], 1));
      if (state.specSet) state.spec = { mean: s.q[0], worst: s.q[1] };
      if (Array.isArray(s.e) && inside(s.e[0], 0.2) && inside(s.e[1], 0.2) && inside(s.e[2], 0.2)) state.errors = { spread: s.e[0], run: s.e[1], index: s.e[2] };
      if (inside(s.n, 2000) && s.n >= 50) state.samples = Math.round(s.n);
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
    // Both data files download together (the page head already asked for them).
    const procs = fetch('coating-processes.json?v=9').then(r => r.json()).catch(() => null);
    try {
      const data = await (await fetch('coating-materials.json?v=4')).json();
      core = E.library(data);
      const layer = data.materials.filter(m => m.role === 'layer').map(m => m.id);           // transparent films: the design search uses these
      const stack = data.materials.filter(m => m.role === 'layer' || m.role === 'metal').map(m => m.id); // any layer a stack may hold, metals included
      coreIds = { layer, stack, substrate: data.materials.filter(m => m.role === 'substrate').map(m => m.id) };
      setOwn([]);
    } catch (err) { status('The material data could not load. Reload the page to try again.', 'error'); return; }
    try { const p = await procs; fab = p ? window.CoatingProcesses.create(p) : null; } catch (_) { fab = null; } // the designer works without it
    // Without a design in the link, start from a classic four-layer broadband anti-reflection coating on N-BK7.
    if (!load() || !state.layers.length) state.layers = [{ material: 'MgF2', thickness: 94.6 }, { material: 'Ta2O5', thickness: 127.8 }, { material: 'MgF2', thickness: 33.1 }, { material: 'Ta2O5', thickness: 14.3 }];
    const problem = linkProblem;
    suggestSpec(); buildInputs(); refs(); renderRows(); fabrication(); checkRange(); save(); published();
    // Open on the bare substrate, then let the coating bring the reflection down.
    data = spectra(); shown = data.bare.map(p => ({ ...p })); draw(true);
    if (problem) status(problem, 'error');
    $('own-add').addEventListener('click', () => editOwn(null));
    $('setup').addEventListener('submit', design);
    for (const id of ['goal', 'from', 'to', 'block-from', 'block-to', 'share', 'angle', 'pol', 'substrate', 'count', 'thinnest']) $(id).addEventListener('change', () => {
      if (id === 'goal') adaptInputs($('goal').value);
      if (!readInputs()) return;
      if (id === 'goal') { showGoal(); state.specSet = false; }
      if (id === 'goal' || (id === 'share' && !state.specSet)) suggestSpec();
      refreshMaterials();
      if (checkRange()) status('');
      tol = null; $('tol-result').textContent = ''; renderRows(); fabrication(); draw(); save();
    });
    $('refine').addEventListener('click', refine);
    $('tolerance').addEventListener('click', tolerance);
    $('yield').addEventListener('click', forYield);
    // New limits or errors make the shown result out of date.
    for (const id of ['spec-mean', 'spec-worst', 'spread', 'run-error', 'index-error', 'samples']) $(id).addEventListener('change', () => {
      if (id.startsWith('spec')) state.specSet = true;
      const problem = readTolInputs();
      tol = null; $('tol-result').textContent = problem; draw(); if (!problem) save();
    });
    $('add').addEventListener('click', addLayer);
    window.AccountExports.bind($('save-json'), () => download('elyvris-coating-design.json', JSON.stringify(record(), null, 2) + '\n', 'application/json'));
    window.AccountExports.bind($('save-csv'), () => download('elyvris-coating-spectrum.csv', csv(), 'text/csv'));
    window.AccountExports.bind($('save-layers'), () => download('elyvris-layer-table.csv', '\ufeff' + window.CoatingCompare.table(window.CoatingCompare.read(linkState(), core)), 'text/csv'));
    window.AccountExports.bind($('copy'), async () => {
      try { await navigator.clipboard.writeText(describe()); status('Copied.', 'ok'); } catch (_) { status(describe(), 'ok'); }
    });
    $('chart').addEventListener('pointermove', hover);
    $('chart').addEventListener('pointerleave', leave);
    const sv = $('stack');
    sv.addEventListener('pointerover', e => { const g = e.target.closest('.cs-layer'); setHot(g ? +g.dataset.i : null); });
    sv.addEventListener('pointerleave', () => setHot(null));
    sv.addEventListener('click', e => { const g = e.target.closest('.cs-layer'); const row = g && document.querySelector(`#rows tr[data-i="${g.dataset.i}"] input`); if (row) { window.Workspace.show('layers'); row.focus(); } });
    new ResizeObserver(paint).observe($('chart').parentElement);
    // A design link pasted into the address, or a design opened from the account.
    addEventListener('hashchange', () => {
      if (!load()) { if (linkProblem) status(linkProblem, 'error'); return; }
      if (!state.layers.length) return;
      tol = null; $('tol-result').textContent = ''; suggestSpec();
      buildInputs(); changed(true);
    });
    // Signed in with saving turned on: "Save to account" and "From account" (account-work.js).
    if (window.AccountWork) window.AccountWork.attach({
      tool: 'coating', mount: $('account-work'), status: (text, bad) => status(text, bad ? 'error' : 'ok'),
      get: () => ({ name: `${G().name}, ${state.from} to ${state.to} nm, ${state.layers.length} layers on ${lib[state.substrate].own ? 'own substrate' : lib[state.substrate].label}`, data: // the account service can read this label, so an own name stays out
        linkState(), formatVersion: 1 }),
      open: data => { location.hash = '#d=' + encodeURIComponent(JSON.stringify(data)); return true; }
    });
  }
  // For Nu (nu-coating.js): what the page holds, with exact numbers. auto: the limits come from suggestSpec(), not from the visitor;
  // a design link always carries limits, so they are compared with what the page would suggest.
  const nominalNow = () => state.layers.length && !missing().length ? E.bandR(stackOf(), goalOf(), E.fineStep(stackOf(), goalOf())) : null;
  function autoSpec() {
    if (!state.specSet) return true;
    if (missing().length) return false;
    const s = E.suggestSpec(goalOf(), E.bandR(stackOf(), goalOf(), Math.min(2, E.fineStep(stackOf(), goalOf()) * 2)));
    return s.mean === state.spec.mean && s.worst === state.spec.worst;
  }
  window.ElyvrisCoating = Object.freeze({
    get busy() { return busy || !lib; }, // cheap; read() calculates a spectrum
    read: () => !lib || !state.layers.length ? { ready: false, busy } : { ready: true, busy, gap: missing().length > 0, goal: goalOf(), on: lib[state.substrate].label, films: [...new Set(state.layers.map(l => lib[l.material].label))].join(' and '), layers: state.layers.map(l => ({ ...l })), count: state.count, least: state.min, nominal: nominalNow(),
      spec: { ...state.spec }, auto: autoSpec(), errors: { ...state.errors }, samples: state.samples, tol: tol && { pass: tol.pass, alone: tol.alone, samples: tol.samples } },
    settle, // before nu-note.js copies the chart
    stack: () => stackOf(), // the layers with their materials: nu-working.js calculates one wavelength step by step
    use(layers) { if (!busy) { state.layers = layers.map(l => ({ ...l })); changed(true); } },
    // The same test with other random numbers. It changes nothing on the page.
    test: ({ samples, seed }) => ask({ type: 'tolerance', goal: goalOf(), stack: { layers: state.layers, substrate: state.substrate }, spec: state.spec, errors: state.errors, samples, seed }).then(r => r.tolerance),
  });
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
})();
