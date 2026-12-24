// Reads a saved coating design and says what changed between two of them: the layers, the goal and the result.
// Used by the Team page and by the layer table of the designer. Everything is calculated here; nothing is sent.
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./coating-engine.js') : root.CoatingEngine, node ? require('./coating-own.js') : root.CoatingOwn);
  if (node) module.exports = api; else root.CoatingCompare = api;
})(typeof self !== 'undefined' ? self : this, function (E, O) {
  'use strict';
  const nm = t => t.toFixed(Math.round(t * 100) % 10 ? 2 : 1);               // 94.6, or 116.63 when a design gives two decimals
  const LIGHT = { avg: 'unpolarised', s: 's-polarised', p: 'p-polarised' };

  // A design as the designer saves it (the content of a design link), ready to calculate. Throws a sentence when it cannot be read.
  function read(data, core) {
    const own = O.fromLink(data, core), lib = O.merge(core, own), goal = E.readGoal(data);
    if (!lib[data.s]) throw new RangeError('The substrate of this design is not in the library.');
    const layers = (data.l || []).map(([id, t]) => ({ id, material: lib[id], thickness: t }));
    const stack = { layers, substrate: lib[data.s] }, span = E.goalSpan(goal);
    const gaps = E.gaps([stack.substrate, ...layers.map(l => l.material)], span.from, span.to);
    const covered = !gaps.length;
    // The two numbers that describe the goal (mean and worst in the band), as in the designer.
    const result = covered ? E.bandR(stack, goal, E.fineStep(stack, goal)) : null;
    return { goal, stack, lib, span, covered, result, problem: covered ? '' : E.gapText(gaps, span.from, span.to),
      total: layers.reduce((s, l) => s + l.thickness, 0) };
  }

  const digits = (goal, x) => goal.kind !== 'ar' || x >= 0.01 ? 2 : 3;
  const percent = (x, goal) => (x * 100).toFixed(digits(goal, x)) + ' %';
  const band = b => `${b.from} to ${b.to} nm`;
  // One line for a list: "Anti-reflection, 420 to 680 nm, 4 layers on N-BK7".
  const line = d => `${E.GOALS[d.goal.kind].name}, ${band(d.goal)}, ${d.stack.layers.length} ${d.stack.layers.length === 1 ? 'layer' : 'layers'} on ${d.stack.substrate.label}`;

  // What is different in `b` compared with `a`, as short sentences; the result comes last. Empty when nothing changed.
  function changes(a, b) {
    const out = [], A = a.goal, B = b.goal, la = a.stack.layers, lb = b.stack.layers;
    if (A.kind !== B.kind) out.push(`Goal: ${E.GOALS[A.kind].name} → ${E.GOALS[B.kind].name}`);
    if (A.from !== B.from || A.to !== B.to) out.push(`Band: ${band(A)} → ${band(B)}`);
    if (A.kind === 'filter' && B.kind === 'filter' && (A.block.from !== B.block.from || A.block.to !== B.block.to)) out.push(`Blocked band: ${band(A.block)} → ${band(B.block)}`);
    if (A.kind === 'split' && B.kind === 'split' && A.share !== B.share) out.push(`Reflected share: ${+(A.share * 100).toFixed(2)} → ${+(B.share * 100).toFixed(2)} %`);
    if (A.angle !== B.angle) out.push(`Angle: ${A.angle}° → ${B.angle}°`);
    if (A.pol !== B.pol) out.push(`Light: ${LIGHT[A.pol]} → ${LIGHT[B.pol]}`);
    if (a.stack.substrate.id !== b.stack.substrate.id) out.push(`Substrate: ${a.stack.substrate.label} → ${b.stack.substrate.label}`);
    if (la.length === lb.length && la.every((l, i) => l.id === lb[i].id)) {
      const moved = lb.map((l, i) => ({ i, l, from: la[i].thickness, by: Math.abs(l.thickness - la[i].thickness) })).filter(x => x.by >= 0.005);
      const shown = moved.length > 4 ? [...moved].sort((x, y) => y.by - x.by).slice(0, 3).sort((x, y) => x.i - y.i) : moved;
      for (const x of shown) out.push(`Layer ${x.i + 1}, ${x.l.material.label}: ${nm(x.from)} → ${nm(x.l.thickness)} nm`);
      if (shown.length < moved.length) out.push(`and ${moved.length - shown.length} smaller thickness changes`);
    } else {
      const names = s => [...new Set(s.map(l => l.material.label))].join(' and ') || 'no films';
      if (la.length !== lb.length) out.push(`Layers: ${la.length} → ${lb.length}`);
      const same = [la, lb].map(s => [...new Set(s.map(l => l.id))].sort().join()).reduce((x, y) => x === y);
      if (!same) out.push(`Films: ${names(la)} → ${names(lb)}`);
      else if (la.length === lb.length) out.push('The order of the films');
    }
    if (out.length && a.result && b.result && A.kind === B.kind) out.push(...verdict(a, b));
    return out;
  }
  const cap = s => s[0].toUpperCase() + s.slice(1);
  // Both numbers of the goal: a lower mean can hide a higher peak. They are stated, not called better or worse.
  const verdict = (a, b) => ['mean', 'worst'].map(k => `${cap(E.GOALS[b.goal.kind][k])}: ${percent(a.result[k], a.goal)} → ${percent(b.result[k], b.goal)}`);

  // A plain table for a spreadsheet or another coating program: the stack, then n and k of each material against wavelength.
  function table(d, sep = ',') {
    const cell = v => typeof v === 'string' && (v.includes(sep) || v.includes('"')) ? '"' + v.replace(/"/g, '""') + '"' : String(v);
    const safe = v => /^[=+\-@\t\r]/.test(v) ? "'" + v : v;                  // an own name must not act as a spreadsheet formula
    const row = (...x) => x.map(cell).join(sep), c = Math.round((d.goal.from + d.goal.to) / 2), num = x => +x.toPrecision(6);
    const at = m => m.covers(c, c) ? (({ n, k }) => [num(n), num(k)])(m.nk(c)) : ['', ''];
    const out = [row('layer_from_air', 'material', 'thickness_nm', `n_at_${c}_nm`, `k_at_${c}_nm`)];
    d.stack.layers.forEach((l, i) => out.push(row(i + 1, safe(l.material.label), +l.thickness.toFixed(3), ...at(l.material))));
    out.push(row('substrate', safe(d.stack.substrate.label), '', ...at(d.stack.substrate)), '');
    const mats = [...new Map([...d.stack.layers.map(l => l.material), d.stack.substrate].map(m => [m.id, m])).values()];
    out.push(row('wavelength_nm', ...mats.flatMap(m => ['n_' + m.label, 'k_' + m.label])));
    const step = Math.max(1, Math.ceil((d.span.to - d.span.from) / 60 / 5) * 5), xs = [];
    for (let x = d.span.from; x < d.span.to; x += step) xs.push(x);
    for (const x of [...xs, d.span.to]) out.push(row(x, ...mats.flatMap(m => m.covers(x, x) ? (({ n, k }) => [num(n), num(k)])(m.nk(x)) : ['', ''])));
    return out.join('\r\n') + '\r\n';
  }

  return Object.freeze({ read, line, changes, table, percent, nm, cap });
});
