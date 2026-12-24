// Cross-section of a coating stack for the Coating designer: air, each layer drawn to scale (with a minimum so thin layers show),
// the substrate, the light that comes in, the part reflected (brightness from R) and the part refracted through every layer by
// Snell's law. Dots on the interfaces show the fabrication evidence. render(svg, spec) redraws the whole figure.
(function (root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const W = 300, X0 = 44, X1 = 156, LABEL_X = 170, AIR = 74, SUB = 60;

  function make(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.append(e);
    return e;
  }
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const pct = r => (r * 100).toFixed(r < 0.01 ? 3 : r < 0.1 ? 2 : 1) + ' %';
  const nmText = t => t.toFixed(Math.round(t * 100) % 10 ? 2 : 1);

  // spec: { layers: [{ label, thickness, n, metal }], substrate: { label, n }, angle, R, T, marks: [{ level, title }], hot, grow }
  function render(svg, spec) {
    const L = spec.layers, N = L.length;
    const room = Math.max(170, N * 16);                         // height for the layers
    const H = AIR + room + SUB;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.textContent = '';
    svg.classList.toggle('cs-grow', !!spec.grow);

    const defs = make('defs', {}, svg);
    const hatch = make('pattern', { id: 'cs-hatch', width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    make('line', { x1: 0, y1: 0, x2: 0, y2: 7, class: 'cs-hatch-line' }, hatch);
    const metal = make('linearGradient', { id: 'cs-metal', x1: 0, y1: 0, x2: 1, y2: 0 }, defs);
    make('stop', { offset: 0, class: 'cs-metal-a' }, metal); make('stop', { offset: .5, class: 'cs-metal-b' }, metal); make('stop', { offset: 1, class: 'cs-metal-a' }, metal);

    // Layer heights: proportional to thickness, at least 7 units each, scaled to fill the room.
    const total = L.reduce((s, l) => s + l.thickness, 0) || 1;
    let hs = L.map(l => Math.max(7, l.thickness / total * room));
    const k = room / (hs.reduce((s, x) => s + x, 0) || 1); hs = hs.map(x => x * k);
    const tops = []; let y = AIR; for (const h of hs) { tops.push(y); y += h; }
    const subTop = AIR + room;

    // Air and substrate
    make('text', { x: 6, y: AIR - 8, class: 'cs-cap' }, svg).textContent = 'Air';
    const sub = make('g', { class: 'cs-sub' }, svg);
    make('rect', { x: X0, y: subTop, width: X1 - X0, height: SUB - 4, class: 'cs-sub-body' }, sub);
    make('rect', { x: X0, y: subTop, width: X1 - X0, height: SUB - 4, fill: 'url(#cs-hatch)', class: 'cs-sub-hatch' }, sub);
    make('text', { x: LABEL_X, y: subTop + 17, class: 'cs-lab' }, sub).textContent = spec.substrate.label;
    make('text', { x: LABEL_X, y: subTop + 32, class: 'cs-cap' }, sub).textContent = 'substrate';
    if (!N) make('text', { x: (X0 + X1) / 2, y: AIR + room / 2, class: 'cs-cap', 'text-anchor': 'middle' }, svg).textContent = 'No layers';

    // Layers, numbered from the air side as in the table
    const groups = [];
    L.forEach((l, i) => {
      const gl = make('g', { class: 'cs-layer' + (spec.hot === i ? ' is-hot' : ''), 'data-i': i, style: `--d:${Math.round((N - 1 - i) * Math.min(40, 240 / Math.max(1, N - 1)))}ms` }, svg);
      const a = l.metal ? 1 : clamp(0.14 + 0.62 * (l.n - 1.3) / 1.2, 0.12, 0.8);
      make('rect', { x: X0, y: tops[i], width: X1 - X0, height: hs[i], class: 'cs-film' + (l.metal ? ' cs-is-metal' : ''), style: l.metal ? 'fill:url(#cs-metal)' : `fill-opacity:${a.toFixed(3)}` }, gl);
      make('title', {}, gl).textContent = `Layer ${i + 1}: ${l.label}, ${nmText(l.thickness)} nm, n ${l.n.toFixed(3)}`;
      groups.push(gl);
    });

    // Labels beside the stack, pushed apart so they never overlap, with a leader when moved.
    const gap = Math.min(16, room / Math.max(1, N));
    const want = L.map((_, i) => tops[i] + hs[i] / 2 + 4);
    const pos = want.slice();
    for (let i = 1; i < N; i++) pos[i] = Math.max(pos[i], pos[i - 1] + gap);
    const last = subTop - 2;
    if (N && pos[N - 1] > last) { pos[N - 1] = last; for (let i = N - 2; i >= 0; i--) pos[i] = Math.min(pos[i], pos[i + 1] - gap); }
    L.forEach((l, i) => {
      const gl = groups[i], yl = pos[i];
      if (Math.abs(yl - want[i]) > 1.5) make('path', { d: `M${X1 + 3} ${want[i] - 4} L${LABEL_X - 4} ${yl - 4}`, class: 'cs-leader' }, gl);
      const t = make('text', { x: LABEL_X, y: yl, class: 'cs-lab' }, gl);
      make('tspan', { class: 'cs-num' }, t).textContent = (i + 1) + ' ';
      t.append(l.label + ' ');
      make('tspan', { class: 'cs-nm' }, t).textContent = nmText(l.thickness);
    });

    // Interface lines and evidence dots: dot i sits under layer i.
    const lines = make('g', { class: 'cs-ifaces' }, svg);
    for (let i = 0; i < N; i++) make('line', { x1: X0, x2: X1, y1: tops[i] + hs[i], y2: tops[i] + hs[i], class: 'cs-iface' }, lines);
    if (N) make('line', { x1: X0, x2: X1, y1: AIR, y2: AIR, class: 'cs-iface cs-top' }, lines);
    (spec.marks || []).forEach((mk, i) => {
      if (!mk || mk.level === 'same' || i >= N) return;
      const c = make('circle', { cx: X1, cy: tops[i] + hs[i], r: 3.6, class: 'cs-mark cm-' + mk.level }, svg);
      if (mk.title) make('title', {}, c).textContent = mk.title;
    });

    // Light. At normal incidence the beams are drawn at a small tilt so in and out can both be seen.
    const th0 = Math.max(spec.angle || 0, 14) * Math.PI / 180, s0 = Math.sin(th0);
    const px = X0 + 36, py = AIR;
    const len = Math.min((py - 10) / Math.cos(th0), (px - 4) / s0);
    const beams = make('g', { class: 'cs-beams' }, svg);
    const inc = `M${(px - len * s0).toFixed(1)} ${(py - len * Math.cos(th0)).toFixed(1)} L${px} ${py}`;
    const rx = px + len * s0, ry = py - len * Math.cos(th0);
    const out = `M${px} ${py} L${rx.toFixed(1)} ${ry.toFixed(1)}`;
    const known = spec.R != null, R = known ? clamp(spec.R, 0, 1) : 0, T = known ? clamp(spec.T, 0, 1) : 0; // null: the data do not cover the band
    // Through the stack: n sin(theta) is kept; a metal or a missing angle keeps the beam straight.
    let x = px, d = `M${px} ${py}`;
    const bend = (n, metal) => { const s = s0 / n; return metal || !(s < 1) ? th0 : Math.asin(s); };
    L.forEach((l, i) => { x += hs[i] * Math.tan(bend(l.n, l.metal)); d += ` L${x.toFixed(1)} ${(tops[i] + hs[i]).toFixed(1)}`; });
    x += (SUB - 6) * Math.tan(bend(spec.substrate.n || 1.5, false));
    d += ` L${x.toFixed(1)} ${(subTop + SUB - 6).toFixed(1)}`;
    const beam = (dd, op, cls) => {
      make('path', { d: dd, class: 'cs-beam ' + cls, style: `stroke-opacity:${op.toFixed(3)}` }, beams);
      make('path', { d: dd, class: 'cs-flow ' + cls, style: `stroke-opacity:${Math.min(1, op * 1.4).toFixed(3)}` }, beams);
    };
    beam(inc, 1, 'cs-in');
    if (known) { beam(out, 0.1 + 0.9 * Math.sqrt(R), 'cs-out'); beam(d, 0.12 + 0.75 * T, 'cs-thru'); }
    make('circle', { cx: px, cy: py, r: 2.6, class: 'cs-hit' }, beams);
    const rt = make('text', { x: Math.min(W - 4, rx + 6).toFixed(1), y: Math.max(13, ry + 12).toFixed(1), class: 'cs-read' }, svg);
    rt.textContent = known ? 'R ' + pct(R) : '';
    return { tops, hs };
  }

  root.CoatingStack = Object.freeze({ render });
})(typeof self !== 'undefined' ? self : this);
