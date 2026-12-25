/*
 * What Nu can do on the page, and nothing else.
 *
 * An "action" is a small object such as { do: 'add_shape', shape: 'sphere', radius: 100 }.
 * It can come from two places: the simple reader at the end of this file, or the
 * small language model in nu-mind.js. Both are treated the same way: run() checks every
 * value, does only what is in the list ACTIONS, and returns what really happened.
 * No action can run code, open another website, sign in, delete saved work or export.
 *
 * Lengths are in nanometres (nm).
 */
(() => {
  'use strict';

  const PAGES = {
    home: { file: './', name: 'Home' },
    studio: { file: 'studio.html', name: 'Studio' },
    coating: { file: 'coating.html', name: 'Coatings' },
    atlas: { file: 'atlas.html', name: 'Atlas' },
    research: { file: 'research.html', name: 'Research' },
    // Nu does not live on these pages, so the conversation stops there ("alone").
    grid: { file: 'play.html', name: 'Grid', alone: true },
    notes: { file: 'notes.html', name: 'Notes', alone: true },
    metal: { file: 'metal-films.html', name: 'Metal films', alone: true },
    privacy: { file: 'privacy.html', name: 'Privacy', alone: true },
    account: { file: 'account.html', name: 'the sign-in page', alone: true },
  };
  const page = (() => {
    const file = location.pathname.split('/').pop();
    return Object.keys(PAGES).find((id) => PAGES[id].file === file) || 'home';
  })();

  const SHAPES = {
    sphere: ['radius'], cylinder: ['radius', 'height'], box: ['sx', 'sy', 'sz'], cone: ['radius', 'radius2', 'height'],
    ellipsoid: ['sx', 'sy', 'sz'], ring: ['radius', 'width', 'height'], prism: ['sides', 'radius', 'height'],
  };
  const MATERIALS = ['si', 'tio2', 'sio2', 'mgf2', 'au', 'al', 'bk7', 'si3n4', 'air', 'custom'];
  // The spheres that the Atlas can calculate, and its range of radii.
  const ATLAS = {
    si: 'Si_Green2008', tio2: 'TiO2_Jolivet2023', au: 'Au_JohnsonChristy1972', ag: 'Ag_JohnsonChristy1972',
    al: 'Al_Rakic1995', ge: 'Ge_AspnesStudna1983', gap: 'GaP_AspnesStudna1983',
  };
  const ATLAS_MORE = ['Au_McPeak2015', 'Ag_McPeak2015'];      // a second set of measured data for two metals
  const ATLAS_RADIUS = [5, 300];
  const MEDIA = ['air', 'water', 'silica'];
  const MOST = 30;      // actions in one answer

  const studio = () => window.ElyvrisStudio;
  const code = () => window.ElyvrisStudioCode;
  const number = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const nm = (v) => (v === 'inf' ? 'endless' : v >= 1000 ? `${Number((v / 1000).toPrecision(4))} µm` : `${Number(v.toPrecision(4))} nm`);
  const good = (text) => ({ ok: true, text });
  const Eyes = window.NuEyes;      // colours, and comments on what is there (nu-eyes.js)
  const isColour = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/.test(v);
  const bad = (text) => ({ ok: false, text });

  const LABEL = { radius: 'radius', radius2: 'top radius', height: 'height', width: 'wall', sides: 'corners' };
  function sizes(s) {
    if (s.type === 'box' || s.type === 'ellipsoid') return [s.sx, s.sy, s.sz].map(nm).join(' × ');
    return SHAPES[s.type].map((k) => (k === 'sides' ? `${s.sides} corners` : `${LABEL[k]} ${nm(s[k])}`)).join(', ');
  }
  const describe = (s) => `${studio().title(s)}, ${sizes(s)}`;
  const unknownIndex = (s) => (s.material === 'custom' && !s.customN && !s.customCode ? ` There is no refractive index for ${s.customName} here yet: type one in the shape's form.` : '');

  // Put a new shape next to the others, not inside them, when nobody said where.
  function beside(shape, others) {
    const half = (s) => code().halfExtent({ ...s, ...Object.fromEntries(['height', 'sx', 'sy', 'sz'].filter((k) => s[k] === 'inf').map((k) => [k, Infinity])) });
    const mine = half(shape);
    const touches = others.some((o) => { const h = half(o); return ['x', 'y', 'z'].every((k, i) => Math.abs(o[k] - shape[k]) < h[i] + mine[i]); });
    if (!touches || !Number.isFinite(mine[0])) return shape;
    const right = Math.max(...others.map((o) => { const h = half(o)[0]; return Number.isFinite(h) ? o.x + h : o.x; }));
    return { ...shape, x: Math.ceil((right + mine[0] + 50) / 10) * 10 };
  }

  // Copy the numbers and the material of an action onto a shape.
  function apply(shape, a) {
    for (const key of [...SHAPES[shape.type], 'x', 'y', 'z']) if (number(a[key]) !== null) shape[key] = a[key];
    if (a.material) delete shape.tint;      // a new material shows its own colour
    if (MATERIALS.includes(a.material)) {
      for (const key of ['customName', 'customN', 'customCode', 'meepLibrary']) delete shape[key];
      shape.material = a.material;
      if (a.material === 'custom') {
        shape.customName = String(a.name || 'material1').replace(/[^A-Za-z0-9_]/g, '_').slice(0, 40);
        shape.customN = number(a.n);
      }
    } else if (typeof a.material === 'string' && a.material) Object.assign(shape, { material: 'custom', customName: ({ ag: 'Ag', ge: 'Ge', gap: 'GaP' }[a.material] || a.material).replace(/[^A-Za-z0-9_]/g, '_').slice(0, 40), customN: null });
    return shape;
  }
  const tall = (s) => code().halfExtent(s)[2];      // half the height
  const settle = async (ready, most) => { const end = Date.now() + most; while (!ready() && Date.now() < end) await new Promise((done) => setTimeout(done, 80)); return ready(); };
  const $ = (id) => document.getElementById(id);
  const at = (a) => (Number.isInteger(a.index) && a.index >= 1 && a.index <= studio().shapes().length ? a.index - 1 : -1);

  // Somebody who asks for a sphere on another page wants a sphere, not a sphere next to
  // the example that the Studio opens with. An example that was changed is kept.
  let arriving = false, putAway = false;
  function company() {
    putAway = arriving && studio().shapes().length > 0 && studio().isExample();
    arriving = false;
    return putAway ? [] : studio().shapes();
  }
  const example = () => (putAway ? ' I put the example away; Undo brings it back.' : '');

  // Which shapes: a.indexes counts from 1; without it, the selected one.
  const pickList = (a, all) => (Array.isArray(a.indexes) ? a.indexes.map((i) => i - 1) : [studio().selected()]).filter((i) => Number.isInteger(i) && i >= 0 && i < all.length);
  let before = '';      // the address of the last sphere or coating, for "undo"
  let lastPeak = null;  // the peak that Nu explained last, for "what happens to it in water?"
  let found = null;     // the sphere of the last search (nu-goal.js), for "build it in the studio"

  // The numbers in the Atlas roll before they stop. Wait until they stand still.
  async function readPeak() {
    const read = () => ['st-peak', 'st-dom'].map((id) => $(id)?.textContent || '').join('|');
    let last = '', same = 0;
    await new Promise((done) => setTimeout(done, 350));
    await settle(() => { const now = read(); same = now === last ? same + 1 : 0; last = now; return same >= 5 && !now.includes('–'); }, 5000);
    const [peak, mode] = last.split('|');
    return /\d/.test(peak) ? ` Strongest scattering at ${peak}: ${mode.toLowerCase()}.` : '';
  }
  // What Coatings shows under its chart.
  function coatingResult() {
    const rows = Object.fromEntries([...document.querySelectorAll('#figures > div')].map((d) => [d.querySelector('dt').textContent, [...d.querySelectorAll('dd')].map((x) => x.textContent)]));
    const mean = rows['Mean R in band']?.[0], thick = rows['Total thickness'], also = $('loss')?.textContent ? ' ' + $('loss').textContent : '';
    if (thick && !rows['Bare substrate']) {           // a filter or a beam splitter: say every number as the page shows it
      const said = Object.entries(rows).filter(([name]) => name !== 'Total thickness').map(([name, [value, note]]) => `${name}: ${value}${note && !/polarisation/.test(note) ? ` (${note})` : ''}`);
      return `${thick[1]}, ${thick[0]} thick. ${said.join('. ')}.${also}`;
    }
    return mean && thick ? `${thick[1]}, ${thick[0]} thick. Mean reflectance in the band: ${mean} (bare substrate: ${rows['Bare substrate'][0]}).${also}` : 'There is no design yet.';
  }

  // Each action: where it works, and what it does. It returns good(...) or bad(...).
  const HOW = 'How did you get that?';
  // What Nu remembers of a coating answer, for that question.
  const workOf = (kind) => { const now = window.ElyvrisCoating?.read(); return now?.ready && now.nominal ? { kind, key: window.NuWorking.keyOf(now), spec: now.spec, samples: now.tol?.samples, link: location.hash } : null; };
  const explained = (kind, text) => { const work = workOf(kind); return { ...good(text), ...(work && { work, chips: [HOW] }) }; };
  const ACTIONS = {
    add_shape: { on: 'studio', run(a) {
      if (!Object.hasOwn(SHAPES, a.shape)) return bad('I do not have that shape. I have: ' + Object.keys(SHAPES).join(', ') + '.');
      const others = company();
      let shape = apply(code().newShape(a.shape, 'si'), a);
      if (a.colour) shape.tint = Eyes.colourIn(String(a.colour).toLowerCase())?.hex || shape.tint;
      if (number(a.z) === null) shape.z = code().halfExtent(shape)[2];     // it stands on the ground
      if (['x', 'y', 'z'].every((k) => number(a[k]) === null)) shape = beside(shape, others);
      if (!studio().edit([...others, shape])) return bad('Those sizes do not make a valid shape, so I added nothing.');
      return good(`Added: ${describe(shape)}.${unknownIndex(shape)}${example()}`);
    } },
    add_sentence: { on: 'studio', run(a) {
      const count = Math.max(1, Math.min(10, Math.round(number(a.count) || 1)));
      const { shape, placed: said, problem } = studio().read(String(a.text || '').slice(0, 400));
      if (problem) return bad(problem);
      if (isColour(a.tint)) shape.tint = a.tint;
      const where = ['x', 'y', 'z'].filter((k) => number(a[k]) !== null), placed = said || where.length > 0;
      for (const k of where) shape[k] = a[k];
      const all = company();
      if (a.top && all.length) {      // on top of a shape
        const base = all[Math.min(all.length - 1, Math.max(0, a.top - 1))], height = tall(base);
        if (!Number.isFinite(height)) return bad('That one is endless. It has no top.');
        Object.assign(shape, { x: base.x, y: base.y, z: base.z + height + code().halfExtent(shape)[2] });
        if (!studio().edit([...all, shape])) return bad('That does not make a valid design, so I added nothing.');
        return good(`Added on top: ${describe(shape)}.${unknownIndex(shape)}`);
      }
      if (number(a.nx) && number(a.ny)) {      // an array: nx × ny copies, "pitch" apart
        const nx = Math.min(20, a.nx), ny = Math.min(20, a.ny), pitch = number(a.pitch), half = code().halfExtent(shape);
        if (nx * ny > 100) return bad('That is more than 100 shapes. My limit is 10 × 10.');
        if (!(pitch >= 2 * Math.max(nx > 1 ? half[0] : 0, ny > 1 ? half[1] : 0))) return bad(`With a period of ${nm(pitch || 0)} they would overlap: one is ${nm(2 * Math.max(half[0], half[1]))} wide.`);
        const right = all.length && !placed ? Math.max(...all.map((o) => o.x + (Number.isFinite(code().halfExtent(o)[0]) ? code().halfExtent(o)[0] : 0))) + 50 + half[0] : shape.x - ((nx - 1) * pitch) / 2;
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) all.push({ ...shape, x: right + i * pitch, y: shape.y + (j - (ny - 1) / 2) * pitch });
        if (!studio().edit(all)) return bad('That does not make a valid design, so I added nothing.');
        return good(`Added: ${nx} × ${ny} array, period ${nm(pitch)}, of ${describe(shape)}.${unknownIndex(shape)}${example()}`);
      }
      for (let i = 0; i < count; i++) all.push(placed && i === 0 ? { ...shape } : beside({ ...shape }, all));
      if (!studio().edit(all)) return bad('That does not make a valid design, so I added nothing.');
      return good(`Added: ${count > 1 ? count + ' × ' : ''}${describe(shape)}.${unknownIndex(shape)}${example()}`);
    } },
    change_shape: { on: 'studio', run(a) {
      const i = at(a), all = studio().shapes();
      if (i < 0) return bad('There is no shape with that number.');
      const height = (s) => code().halfExtent(s)[2], stands = Math.abs(all[i].z - height(all[i])) < 1e-6;
      apply(all[i], a);
      if (a.colour) all[i].tint = Eyes.colourIn(String(a.colour).toLowerCase())?.hex || all[i].tint;
      if (stands && number(a.z) === null && Number.isFinite(height(all[i]))) all[i].z = height(all[i]);     // what stood on the ground still does
      if (!studio().edit(all, i)) return bad('Those sizes do not make a valid shape, so I changed nothing.');
      return good(`Shape ${i + 1} is now: ${describe(all[i])}.${unknownIndex(all[i])}`);
    } },
    remove_shape: { on: 'studio', run(a) {
      const i = at(a), all = studio().shapes();
      if (i < 0) return bad('There is no shape with that number.');
      const [gone] = all.splice(i, 1);
      studio().edit(all);
      return good(`Removed: ${describe(gone)}. Undo brings it back.`);
    } },
    clear_design: { on: 'studio', run() {
      if (!studio().shapes().length) return good('The design is already empty.');
      studio().edit([]);
      return good('The design is empty. Undo brings it back.');
    } },
    // Several changes to one or more shapes, in one step that Undo can take back.
    edit_shapes: { on: 'studio', run(a) {
      const all = studio().shapes(), list = pickList(a, all);
      if (!list.length) return bad('There is no shape to change.');
      const paint = a.rainbow ? Eyes.rainbow(list.length) : list.map(() => a.tint), times = number(a.scale?.all), centre = ['x', 'y'].map((k) => list.reduce((sum, i) => sum + all[i][k], 0) / list.length);
      for (const [n, i] of list.entries()) {
        const s = all[i], stands = Math.abs(s.z - tall(s)) < 1e-6;
        apply(s, a.set || {});
        if (isColour(paint[n])) s.tint = paint[n]; else if (paint[n] === 'none') delete s.tint;
        if (a.together && times) { s.x = centre[0] + (s.x - centre[0]) * times; s.y = centre[1] + (s.y - centre[1]) * times; s.z *= times; }      // the parts keep their places
        for (const [key, times] of Object.entries(a.scale || {})) {
          const keys = key === 'all' ? SHAPES[s.type] : 'sx' in s ? { height: ['sz'], width: ['sx'], radius: ['sx', 'sy'] }[key] || [] : [key];
          for (const k of keys) if (k !== 'sides' && Number.isFinite(s[k]) && number(times)) s[k] = Number((s[k] * times).toFixed(2));
        }
        if (a.axis && (s.type === 'cylinder' || s.type === 'cone')) s.axis = a.axis;
        if (typeof a.label === 'string') s.label = a.label.slice(0, 40);
        for (const [n, k] of ['x', 'y', 'z'].entries()) { if (number(a.to?.[k]) !== null) s[k] = a.together ? s[k] + (k === 'z' ? 0 : a.to[k] - centre[n]) : a.to[k]; if (number(a.move?.[k])) s[k] += a.move[k]; }
        if ((a.ground && !a.together) || (stands && !a.together && !a.move?.z && number(a.to?.z) === null && number(a.set?.z) === null)) if (Number.isFinite(tall(s))) s.z = tall(s);
      }
      if (!studio().edit(all, list.at(-1))) return bad('That would not make a valid shape, so I changed nothing.');
      const s = all[list[0]];
      const only = (isColour(a.tint) || a.rainbow) && !Object.keys(a.set || {}).length && !Object.keys(a.scale || {}).length;
      if (only) return good(list.length > 1 ? `Painted ${list.length} shapes ${a.rainbow ? 'in all colours' : Eyes.nameOf(a.tint)}. Only paint: the materials did not change.` : `Shape ${list[0] + 1} is painted ${a.colourName || Eyes.nameOf(s.tint)}. Only paint: the material is still ${studio().title(s).split('·').at(-1).trim()}.`);
      if (a.tint === 'none') return good('Back to the colour of the material.');
      if (list.length > 1) return good(`Changed ${list.length} shapes.`);
      if (a.label) return good(`Shape ${list[0] + 1} is called “${s.label}” now. The name shows in figures.`);
      if (list.length === 1 && (a.move || a.to || a.ground)) return good(`Shape ${list[0] + 1} is now at x = ${nm(s.x)}, y = ${nm(s.y)}, z = ${nm(s.z)} (its centre).`);
      return good(`Shape ${list[0] + 1} is now: ${describe(s)}${a.axis ? `, along ${a.axis}` : ''}.${unknownIndex(s)}`);
    } },
    remove_shapes: { on: 'studio', run(a) {
      const all = studio().shapes(), list = pickList(a, all);
      if (!list.length) return bad('There is no shape to remove.');
      const gone = describe(all[list[0]]);
      studio().edit(all.filter((s, i) => !list.includes(i)));
      return good(list.length > 1 ? `Removed ${list.length} shapes. Undo brings them back.` : `Removed: ${gone}. Undo brings it back.`);
    } },
    copy_shapes: { on: 'studio', run(a) {
      const all = studio().shapes(), list = pickList(a, all), times = Math.max(1, Math.min(10, a.count || 1));
      if (!list.length) return bad('There is no shape to copy.');
      const first = all[list[0]];
      for (let n = 0; n < times; n++) for (const i of list) all.push(beside({ ...all[i] }, all));
      if (!studio().edit(all)) return bad('That is too many shapes: the Studio holds 200.');
      return good(list.length * times > 1 ? `Added ${list.length * times} copies.` : `Copied: ${describe(first)}.`);
    } },
    select_shape: { on: 'studio', run(a) {
      const all = studio().shapes(), [i] = pickList(a, all);
      return i !== undefined && studio().select?.(i) ? good(`Selected shape ${i + 1}: ${describe(all[i])}.`) : bad('There is no such shape.');
    } },
    // Look at the design and say something about it. "quietly" = only if there is a fact to show.
    look_at: { on: 'studio', async run(a) {
      const all = studio().shapes(), now = studio().selected();
      // One shape, or the whole scene? "it" is the selected shape, but not when the shapes together look like something.
      const index = Number.isInteger(a.index) ? a.index - 1 : a.whole || Eyes.sculpture(all, now)?.now || (a.why === 'asked' && (!a.it || Eyes.pattern(all))) ? undefined : now;
      const { say, line, chips } = await Eyes.see(all, { index: index < 0 ? undefined : index, why: a.why, rainbow: a.rainbow });
      return { ok: true, say, chips, text: line || '', quiet: !line };
    } },
    describe_design: { on: 'studio', run() {
      const all = studio().shapes(), i = studio().selected();
      if (!all.length) return good('The design is empty.');
      const kinds = new Map();
      for (const s of all) kinds.set(studio().title(s), (kinds.get(studio().title(s)) || 0) + 1);
      const list = [...kinds].slice(0, 6).map(([title, n]) => `${n} × ${title}`).join(', ');
      return good(`${all.length} shape${all.length > 1 ? 's' : ''}: ${list}${kinds.size > 6 ? ' and more' : ''}.${i >= 0 ? ` Selected: shape ${i + 1}, ${describe(all[i])}.` : ''}`);
    } },
    view: { on: 'studio', run(a) {
      const button = { in: $('view-zoom-in'), out: $('view-zoom-out'), fit: $('view-fit') }[a.name] || document.querySelector(`button[data-view="${CSS.escape(String(a.name))}"]`);
      if (!button) return bad('I do not have that view.');
      button.click(); if (a.name === 'in' || a.name === 'out') button.click();
      return good({ in: 'Zoomed in.', out: 'Zoomed out.', fit: 'Everything is in view.', '3d': '3D view.' }[a.name] || `View from the ${a.name}.`);
    } },
    example: { on: 'studio', run(a) {
      const select = $('example'), option = [...select.options].find((o) => o.value && o.value === a.name);
      if (!option) return bad('I do not have that example.');
      select.value = a.name; select.dispatchEvent(new Event('change'));
      return good(`Loaded: ${option.textContent.trim()}. Undo brings the old design back.`);
    } },
    build: { on: 'studio', run(a) {
      const made = window.NuBuild?.make(a.name, (type, material) => code().newShape(type, material), String(a.word || '').slice(0, window.NuBuild.longest)) || [];
      if (!made.length) return bad('I do not have a plan for that one.');
      if (isColour(a.tint)) for (const s of made) s.tint = a.tint;
      const away = studio().shapes().length > 0 && studio().isExample(), others = away ? [] : studio().shapes();
      arriving = false;
      const edge = (list, side) => Math[side > 0 ? 'max' : 'min'](...list.map((s) => { const h = code().halfExtent(s)[0]; return s.x + side * (Number.isFinite(h) ? h : 0); }));
      const shift = others.length ? Math.ceil(edge(others, 1) - edge(made, -1) + 150) : 0;
      if (!studio().edit([...others, ...made.map((s) => ({ ...s, x: s.x + shift }))])) return bad('There is no room for it: the Studio holds 200 shapes.');
      $('view-fit')?.click();
      Eyes.remember(a.name, studio().shapes(), made.length, studio().selected());
      return good(`Added ${made.length} shapes.${away ? ' I put the example away; Undo brings it back.' : ''}`);
    } },
    undo: { run() {
      if (page === 'studio' && studio()) return studio().undo() ? good('Undone.') : bad('There is nothing to undo.');
      if (before) { location.hash = before; before = ''; return good('The one from before is back.'); }
      return bad('There is nothing to undo on this page.');
    } },

    atlas_sphere: { on: 'atlas', async run(a) {
      const id = (m) => (ATLAS_MORE.includes(m) ? m : Object.hasOwn(ATLAS, m) && ATLAS[m]), p = id(a.material), m = MEDIA.includes(a.medium) ? a.medium : 'air', r = Math.round(number(a.radius) || 0);
      const name = (key) => (ATLAS_MORE.includes(key) ? key.replace('_McPeak2015', ' (McPeak 2015)') : key[0].toUpperCase() + key.slice(1).replace('io2', 'iO₂').replace('ap', 'aP'));
      if (a.radii) return bad('The Atlas draws both spheres with the same radius. I can compare two materials, or one material in two surroundings.');
      const m2 = MEDIA.includes(a.other_medium) ? a.other_medium : m;
      if (a.other === a.material && m2 === m) return bad('That is twice the same sphere. Give me another material.');
      if (!p || (a.other && !id(a.other))) return bad('The Atlas has no sphere of that material. It has: Si, TiO₂, Au, Ag, Al, Ge and GaP.');
      if (r < ATLAS_RADIUS[0] || r > ATLAS_RADIUS[1]) return bad(`The Atlas calculates radii from ${ATLAS_RADIUS[0]} to ${ATLAS_RADIUS[1]} nm.`);
      before = location.hash.startsWith('#d=') ? location.hash : '';
      location.hash = '#d=' + encodeURIComponent(JSON.stringify({ p, m, r, ...(a.other && { bp: id(a.other), bm: m2 }) }));
      const peak = await readPeak(), work = peak && { kind: 'sphere', ask: 'atlas', block: p, medium: m, radius: r };
      return { ...good(`The Atlas shows: ${name(a.material)} sphere, radius ${r} nm, in ${m}${a.other ? `, next to one of ${name(a.other)}${m2 === m ? '' : ` in ${m2}`}` : ''}.${peak}`), ...(!a.other && peak && { chips: ['Why is this peak there?', 'Explain this spectrum', 'What happens in water?'].slice(0, m === 'air' ? 3 : 2).map((say) => ({ label: say, say })).concat(HOW) }), ...(work && { work }) };
    } },
    // What a peak is, and where it goes: nu-why.js calculates it. Works on every page.
    explain_sphere: { async run(a) {
      let told;
      try { told = await window.NuWhy.answer(a.question); } catch (problem) { console.error(problem); return bad('I could not load the Atlas data. Are you online?'); }
      if (told.wave && a.question.ask !== 'change') lastPeak = { ...a.question, wave: told.wave };
      const word = told.show && longName(shortName(a.question.block));      // the second data sets have no word of their own
      const show = word ? [{ label: 'Show it in the Atlas', say: `Show the spectrum of a ${word} sphere${told.show.medium === 'air' ? '' : ` in ${told.show.medium}`}, radius ${told.show.radius} nm, in the Atlas` }] : [];
      return { ok: true, text: told.text, chips: [...show, ...told.chips, ...(told.work ? [HOW] : [])], ...(told.work && { work: told.work }) };
    } },
    // An equation, for a sphere or for given numbers: nu-equations.js calculates it.
    check_equation: { async run(a) {
      try { return { ok: true, text: (await window.NuEquations.calculate(a.check)).text, chips: ['When does it fail?', window.NuEquations.CARDS[a.check.card].ask] }; } catch (problem) { console.error(problem); return bad('I could not load the Atlas data. Are you online?'); }
    } },
    // From a wish to a sphere: nu-goal.js searches the Atlas files. Works on every page.
    goal_sphere: { async run(a) {
      const Goal = window.NuGoal, goal = a.goal;
      let result;
      try { result = await Goal.find(goal); } catch (problem) { console.error(problem); return bad('I could not load the Atlas data. Are you online?'); }
      const told = Goal.tell(goal, result), answer = { ok: true, text: told.text, say: '' };
      found = result.best && { material: result.best.material, medium: result.best.medium, radius: result.best.radius };
      if (!told.found) return { ...answer, say: "nothin' fits. i looked, properly.", chips: [] };
      if (!found) return { ...answer, say: goal.weakest ? 'weakest first:' : 'strongest first:', chips: [HOW], work: { kind: 'sphere', ask: 'rank', goal, block: Goal.FILE[result.list[0].material], medium: goal.medium || 'air', radius: goal.radius, wave: goal.wave } };
      const work = { kind: 'sphere', ask: 'goal', goal, block: Goal.FILE[found.material], medium: found.medium, radius: found.radius, wave: result.best.peak, ...(goal.special ? { special: goal.special, tag: 'ED', ...(goal.special === 'anapole' && { anapole: result.best.peak }) } : { tag: result.best.tag }) };
      const word = longName(found.material), around = found.medium === 'air' ? '' : ` in ${found.medium}`;
      return { ...answer, work, say: 'worked backwards. this one:', chips: [
        { label: 'Show it in the Atlas', say: `Show the spectrum of a ${word} sphere${around}, radius ${found.radius} nm, in the Atlas` },
        { label: 'Build it in the Studio', say: `Build a ${word} sphere, radius ${found.radius} nm, in the Studio` }, HOW] };
    } },
    // The Mie formula, numbers and assumptions of a sphere answer: nu-sphere.js. Works on every page.
    sphere_working: { async run(a) {
      const s = a.record || (onPage() && { kind: 'sphere', ask: 'atlas', block: onPage().material, medium: onPage().medium, radius: onPage().radius });
      let shown;
      try { shown = await window.NuSphere.show(String(a.part), s, number(a.wave)); } catch (problem) { console.error(problem); return bad('I could not load the Atlas data. Are you online?'); }
      return shown.problem ? bad(shown.problem) : { quiet: true, ...shown, work: { ...(shown.record || s), part: String(a.part).startsWith('symbol') ? s.part : a.part } };
    } },
    atlas_read: { on: 'atlas', async run() { const peak = await readPeak(), s = onPage(); return peak ? { ...good(peak.trim()), ...(s && { chips: [HOW], work: { kind: 'sphere', ask: 'atlas', block: s.material, medium: s.medium, radius: s.radius } }) } : bad('The spectrum is not ready yet.'); } },
    atlas_view: { on: 'atlas', run(a) {
      const units = document.querySelector(`input[name="unit"][value="${a.name === 'ev' ? 'eV' : 'nm'}"]`);
      if (a.name === 'ev' || a.name === 'nm') { units.click(); return good(`The axis is in ${units.value} now.`); }
      const button = { spectrum: $('chart-spec'), map: $('chart-map'), nk: $('chart-nk'), log: $('log-toggle'), markers: $('tags-toggle') }[a.name];
      if (!button) return bad('I do not have that view.');
      button.click();
      return good({ spectrum: 'This is the spectrum.', map: 'This is the radius map.', nk: 'These are the optical constants.', log: 'Log scale switched.', markers: 'Markers switched.' }[a.name]);
    } },

    coating_design: { on: 'coating', async run(a, { job = false } = {}) {
      if (!await settle(() => $('figures')?.children.length && !$('design').disabled, 15e3)) return bad('Coatings is still busy. Ask me again in a moment.');
      if (!job && a.goal && number(a.from) !== null) window.NuCoating.forget();      // a new design does not inherit the angle of an earlier job
      const now = (id) => Number($(id).value), from = number(a.from) ?? now('from'), to = number(a.to) ?? now('to');
      if (from < 250 || to > 2000) return bad('Coatings works from 250 to 2000 nm.');
      if (to - from < 10) return bad('The band needs to be at least 10 nm wide.');
      if (a.goal === 'bandpass') return bad('I cannot design narrow band-pass or notch filters. Long-pass, short-pass and dichroic ones work.');
      if (number(a.count) !== null && (a.count < 1 || a.count > 60)) return bad('I can design 1 to 60 layers.');
      if (number(a.angle) !== null && (a.angle < 0 || a.angle > 70)) return bad('The angle can be 0 to 70 degrees.');
      if (number(a.share) !== null && (a.share < 1 || a.share > 99)) return bad('A beam splitter can reflect 1 to 99 percent.');
      const old = location.hash, put = { angle: a.angle, pol: a.pol, substrate: a.substrate, count: a.count };
      put['block-from'] = a.block_from; put['block-to'] = a.block_to; put.share = a.share;
      $('from').value = String(from); $('to').value = String(to);
      if (a.goal && a.goal !== $('goal').value) { $('goal').value = a.goal; $('goal').dispatchEvent(new Event('change')); } // the page sets the usual values of the new goal first
      for (const [id, value] of Object.entries(put)) if (value !== undefined && value !== null) $(id).value = String(value);
      $('to').dispatchEvent(new Event('change'));
      // Old layers without data for the new band do not matter: the search makes new ones.
      if ($('status').dataset.kind === 'error' && !window.ElyvrisCoating?.read().gap) return bad($('status').textContent);
      // Materials without data for this band drop out. Two are needed for a stack: add the one whose index differs most from what is left.
      const boxes = [...document.querySelectorAll('#materials input')], chosen = () => boxes.filter((b) => b.checked).length;
      const index = (b) => Number(b.parentElement.querySelector('.m-n').textContent) || 0;
      while (chosen() < 2) {
        const left = boxes.find((b) => b.checked), free = boxes.filter((b) => ['SiO2', 'HfO2', 'HfO2_ALD', 'MgF2', 'Al2O3', 'Nb2O5'].includes(b.value) && !b.checked && !b.disabled && !(b.value === 'Nb2O5' && from < 400)); // Nb2O5 absorbs in the ultraviolet
        if (!free.length) break;
        (left ? free.reduce((x, b) => (Math.abs(index(b) - index(left)) > Math.abs(index(x) - index(left)) ? b : x)) : free[0]).click();
      }
      $('setup').requestSubmit();
      if (!await settle(() => !$('design').disabled, 60e3)) return bad('The design takes too long. It may still finish on the page.');
      if ($('status').dataset.kind === 'error') return bad($('status').textContent);
      before = old.startsWith('#d=') ? old : '';
      return explained('design', `${$('goal').selectedOptions[0].textContent}, ${from} to ${to} nm${$('goal').value === 'filter' ? ` passed, ${now('block-from')} to ${now('block-to')} nm blocked` : ''}${now('angle') ? `, ${now('angle')}°` : ''}, on ${$('substrate').selectedOptions[0].textContent}. ${coatingResult()}${number(a.count) > document.querySelectorAll('#rows tr').length && document.querySelectorAll('#rows tr').length ? ` ${a.count} layers were allowed; the search needed fewer.` : ''}${$('goal').value === 'hr' && parseFloat($('figures').querySelector('dd').textContent) < 50 ? ' Honestly, that is a weak mirror. More layers, or a band where the materials have a bigger index difference, would help.' : ''}`);
    } },
    // Design, test and improve in one request: nu-coating.js.
    coating_job: { on: 'coating', async run(a) {
      const old = location.hash, done = await window.NuCoating.run(a.plan, { design: (x) => ACTIONS.coating_design.run(x, { job: true }), tell: tellSteps });
      before = old.startsWith('#d=') ? old : '';
      if (done.problem) return bad(done.problem);
      const say = done.tested ? (done.passed ? 'shook it. it holds:' : 'shook it. it cracked:') : !done.passed ? 'pushed it hard. still not there:' : done.moved ? 'built it, shook it, fixed it:' : 'built it, shook it. nothin’ to fix:';
      return { list: done.lines, say: a.plan.design ? say : say.replace(/^built it, /, ''), chips: [...window.NuCoating.buttons(done), HOW], work: { ...done.work, link: location.hash } };
    } },
    // The method, formula, numbers and assumptions of the last answer: nu-working.js.
    coating_working: { on: 'coating', async run(a) {
      // Coming from another page, Coatings starts with its own first design: bring back the one the answer was about.
      if (arriving && String(a.record?.link).startsWith('#d=') && location.hash !== a.record.link) { await settle(() => window.ElyvrisCoating && !window.ElyvrisCoating.busy && window.ElyvrisCoating.read().ready, 15e3); location.hash = a.record.link; await new Promise((done) => setTimeout(done, 200)); }
      const shown = await window.NuWorking.show(String(a.part), a.record);
      return shown.problem ? bad(shown.problem) : { quiet: true, ...shown, work: { ...a.record, part: String(a.part).startsWith('symbol') ? a.record?.part : a.part } };
    } },
    coating_refine: { on: 'coating', async run() {
      if ($('refine').disabled) return bad('There is nothing to refine right now.');
      const old = location.hash; $('refine').click();
      if (!await settle(() => !$('design').disabled, 60e3)) return bad('That takes too long. It may still finish on the page.');
      before = old; return $('status').dataset.kind === 'error' ? bad($('status').textContent) : explained('design', 'Refined. ' + coatingResult());
    } },
    coating_tolerance: { on: 'coating', async run(a) {
      if ($('design').disabled) return bad('Coatings is still busy.');
      if (number(a.spread) !== null) $('spread').value = String(Math.min(20, Math.max(0.1, a.spread)));
      $('edit-tolerance').click(); $('tolerance').click();
      await settle(() => !$('design').disabled, 60e3);
      const box = $('tol-result'), pass = box.querySelector('.tol-pass'), table = box.querySelector('table');
      if (!pass || !table) return good(box.textContent || 'No result.');
      const words = (el) => [...el.childNodes].map((n) => n.textContent.trim()).join(' '), rows = [...table.querySelectorAll('tr')].map(words);
      return explained('test', `${words(pass)}. ${table.caption.textContent}: ${rows.join(', ')}.`);
    } },
    coating_read: { on: 'coating', async run() { await settle(() => $('figures')?.children.length, 8e3); return explained('design', coatingResult()); } },

    research_open: { on: 'research', run(a) {
      const link = $(String(a.work))?.querySelector(':scope > a.paper');
      if (!link) return bad('I do not have that one.');
      link.click(); return good(`Here: ${link.querySelector('.p-title')?.textContent.trim() || 'this work'}.`);
    } },
    scroll: { run(a) {
      const to = { top: 0, bottom: document.documentElement.scrollHeight, up: scrollY - innerHeight * 0.8, down: scrollY + innerHeight * 0.8 }[a.to];
      if (to === undefined) return bad('I do not know that direction.');
      scrollTo({ top: to, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return { ok: true, quiet: true, text: 'Scrolled.' };
    } },
    open_page: { run(a) {
      if (!Object.hasOwn(PAGES, a.page)) return bad('I do not know that page.');
      return a.page === page ? good(`This is the ${PAGES[a.page].name} page.`) : { ok: true, go: a.page, alone: PAGES[a.page].alone, text: `Opening ${PAGES[a.page].name}.` };
    } },
  };

  /*
   * Do a list of actions, in order. Returns { results: [{ ok, text }], go, rest }.
   * If an action belongs to another page, "go" is that page and "rest" holds the
   * actions that are still to be done there.
   */
  let tellSteps = () => {};      // a long job shows its steps while it works
  async function run(list, { fromElsewhere = false, steps = () => {} } = {}) {
    arriving = fromElsewhere; tellSteps = steps;
    const results = [], actions = (Array.isArray(list) ? list : []).slice(0, MOST);
    let said = 0, say = '', chips = null, more = {};      // say: what Nu saw, instead of a ready-made line
    for (let i = 0; i < actions.length; i++) {
      if (actions[i]?.do === 'say') {      // one part of a longer request: read it when its turn comes
        const part = String(actions[i].text), found = ++said <= 12 && understand(part, { part: true });
        if (found?.actions?.length) { actions.splice(i--, 1, ...found.actions); continue; }
        results.push(bad(`I did not get this part: “${part.slice(0, 60)}”.`)); continue;
      }
      const a = actions[i], known = a && typeof a === 'object' && Object.hasOwn(ACTIONS, a.do) && ACTIONS[a.do];
      if (!known) { results.push(bad('That is not something I can do.')); continue; }
      if (known.on && known.on !== page) return { results, go: known.on, rest: actions.slice(i) };
      if (a.do === 'look_at' && a.why !== 'asked' && a.why !== 'colour' && (i < actions.length - 1 || results.some((r) => !r.ok))) continue;
      if (known.on === 'studio' && !(studio() && code())) { results.push(bad('The Studio is not ready.')); continue; }
      let result;
      try { result = await known.run(a); } catch (problem) { console.error(problem); result = bad('That did not work.'); }
      if (result.go) return { results, go: result.go, alone: result.alone, rest: actions.slice(i + 1) };
      if (result.say) ({ say, chips } = result); else if (result.chips) chips = result.chips;
      if (result.card || result.work) more = { card: result.card, sources: result.sources, work: result.work };
      if (result.list) results.push(...result.list); else if (!result.quiet) results.push(result);
    }
    return { results, say, chips, ...more };
  }

  // What the page looks like now, in few words, for the language model.
  function context() {
    const about = { page };
    if (page === 'studio' && studio()) {
      const all = studio().shapes();
      about.count = all.length;
      about.selected = studio().selected() + 1;
      about.shapes = all.slice(0, 40).map((s, i) => ({
        index: i + 1, shape: s.type, colour: Eyes.colourOf(s), material: s.material === 'custom' ? s.customName : s.material,
        ...Object.fromEntries([...SHAPES[s.type], 'x', 'y', 'z'].map((k) => [k, s[k]])),
      }));
    }
    if (page === 'atlas') {
      // The controls are right at once; the address follows a quarter of a second later.
      const [p, m, r] = ['particle', 'medium', 'radius-num'].map((id) => $(id)?.value), h = location.hash.match(/^#d=(.+)$/);
      if (p && m && Number(r)) about.sphere = { material: p, medium: m, radius: Number(r) };
      if ($('cmp-on')?.checked) about.second = { material: $('particle-b').value, medium: $('medium-b').value };
      if (!about.sphere) try { const s = JSON.parse(decodeURIComponent(h[1])); about.sphere = { material: String(s.p).slice(0, 40), medium: String(s.m).slice(0, 20), radius: Number(s.r) }; } catch { /* no sphere in the address */ }
    }
    return about;
  }

  // ------------------------------------------------------------- The simple reader
  // It knows many kinds of request and is the first to try, because it does not guess.
  // For the rest it returns { topic: 'unknown' }: then nu-chat.js looks further.

  // First make the sentence tidy: small letters, no accents, "u" -> "you", "spehre" -> "sphere".
  const SHORT = { u: 'you', ur: 'your', yr: 'your', ya: 'you', wat: 'what', wut: 'what', wot: 'what', whats: 'what is', wats: 'what is', wheres: 'where is', hows: 'how is', whos: 'who is', thats: 'that is', im: 'i am', ive: 'i have', youre: 'you are', theyre: 'they are', theres: 'there is', lets: 'let us', pls: 'please', plz: 'please', plss: 'please', thx: 'thanks', ty: 'thanks', tysm: 'thanks', thnx: 'thanks', gonna: 'going to', wanna: 'want to', gimme: 'give me', lemme: 'let me', cuz: 'because', coz: 'because', bc: 'because', rn: 'right now', idk: 'i dont know', tho: 'though', smth: 'something', sth: 'something', pic: 'picture', luv: 'love', abt: 'about', tmrw: 'tomorrow', tiem: 'time', hav: 'have', teh: 'the', dat: 'that', dis: 'this', wen: 'when' };
  const TERMS = ['sphere', 'cylinder', 'pillar', 'ellipsoid', 'radius', 'diameter', 'period', 'height', 'silicon', 'silver', 'titania', 'germanium', 'aluminium', 'resonance', 'anapole', 'metasurface', 'coating', 'reflection', 'wavelength', 'refractive', 'interference', 'plasmon', 'polarisation', 'quarter', 'frequency', 'substrate', 'duplicate', 'studio', 'spectrum', 'mirror', 'simulate', 'simulation', 'diffraction', 'photonic', 'nanometre', 'research'];
  const FINE = new Set(['orange', 'yellow', 'purple', 'golden', 'colour', 'coloured', 'weight', 'eight', 'silicone', 'aluminum', 'nanometer', 'polarization', 'boating', 'periodic', 'silvery', 'radium', 'studios', 'simulated', 'simulates', 'simulator', 'coatings', 'sphere', 'resonant', 'refraction', 'reflections', 'diffractions', 'terror', 'studied', 'studies', 'eighth']);
  function near(a, b) {      // one letter added, missing, wrong or swapped
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    const x = a.slice(i), y = b.slice(i);
    return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
  }
  function correct(word) {
    if (word.length < 5 || FINE.has(word) || TERMS.includes(word) || TERMS.includes(word.replace(/s$/, ''))) return word;
    const one = TERMS.find((term) => near(word, term)), many = !one && word.endsWith('s') && TERMS.find((term) => near(word.slice(0, -1), term));
    return one || (many ? many + 's' : word);
  }
  function normal(input) {
    return String(input).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[µμ]\s*m\b/g, 'um').replace(/[‘’`´]/g, "'").replace(/\b(what|who|where|how|when|it|that|there|here)'s\b/g, '$1 is').replace(/\bi'm\b/g, 'i am').replace(/\b(you|we|they)'re\b/g, '$1 are').replace(/'/g, '')
      .replace(/\br you\b|\br u\b/g, 'are you').replace(/\b(how|where|who|what|why) r\b/g, '$1 are')
      .replace(/[a-z]+/g, (w) => (Object.hasOwn(SHORT, w) ? SHORT[w] : correct(w)))
      .replace(/\s+/g, ' ').replace(/[?!.,;:\s]+$/, '').trim();
  }
  // Without "hey nu, can you please".
  const lead = (t) => t.replace(/^(?:(?:hey|hi|hello|yo|ok|okay|so|um+|alright|dear|now|and|also|please|nu)[,:!]?\s+)+(?=\S)/, '').replace(/^(?:can|could|would|will) you (?:please )?(?:help me )?(?:to )?(?=[a-z])/, '').replace(/^(?:i (?:want|need|would like) (?:you )?to |let us |help me (?:to )?|try to )(?=[a-z])/, '').replace(/(?:,? (?:please|nu|for me|right now|now|thanks))+$/, '');

  const WORD = '(?:nano)?(?:sphere|ball|bead|cylinder|pillar|post|disk|disc|wire|rod|box|cube|block|slab|film|layer|substrate|cone|ellipsoid|ring|prism|hexagon|triangle)';
  const KIND = [['sphere', /sphere|ball|bead/], ['cylinder', /cylinder|pillar|post|dis[kc]|wire|rod/], ['box', /box|cube|block|slab|film|layer|substrate/], ['cone', /cone/], ['ellipsoid', /ellipsoid/], ['ring', /ring/], ['prism', /prism|hexagon|triangle/]];
  const COUNT = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const FORMULA = { silicon: 'si', titania: 'tio2', 'titanium dioxide': 'tio2', gold: 'au', golden: 'au', silver: 'ag', aluminium: 'al', aluminum: 'al', germanium: 'ge', 'gallium phosphide': 'gap' };
  const OTHER = { ...FORMULA, silica: 'sio2', glass: 'bk7', bk7: 'bk7', sio2: 'sio2', 'silicon dioxide': 'sio2', mgf2: 'mgf2', 'magnesium fluoride': 'mgf2', si3n4: 'si3n4', 'silicon nitride': 'si3n4', nitride: 'si3n4', tio2: 'tio2', si: 'si', au: 'au', al: 'al', ag: 'ag', ge: 'ge', air: 'air', copper: 'Cu', platinum: 'Pt', diamond: 'Diamond', sapphire: 'Al2O3', gaas: 'GaAs', chromium: 'Cr', titanium: 'Ti', nickel: 'Ni', water: 'Water', ice: 'Ice', plastic: 'Polymer', chocolate: 'Chocolate', cheese: 'Cheese', jelly: 'Jelly' };
  const UNIT = '(nm|nanomet(?:er|re)s?|um|microns?|micromet(?:er|re)s?)', NUMBER = '(\\d+(?:\\.\\d+)?)', LENGTH = `${NUMBER}\\s*${UNIT}?`;
  // "A gold box 100 nm" has one size for three sides: a cube. For "a TiO2 film 100 nm" it is the thickness.
  function oneSize(text) {
    const sizes = text.match(new RegExp(`${NUMBER}\\s*${UNIT}`, 'g')) || [];
    if (sizes.length !== 1 || /\b(?:wide|width|long|length|high|height|tall|thick|thickness|deep|depth)\b|\d\s*(?:x|by)\s*\d/.test(text)) return text;
    if (/\b(?:film|layer|slab|substrate)\b/.test(text)) return text.replace(sizes[0], `${sizes[0]} thick`);
    return text.replace(/\b(?:box|block)\b/, 'cube');
  }
  const toNm = (value, unit) => Number(value) * (/^(u|mi)/.test(unit || '') ? 1000 : 1);
  const hasWord = (text, pattern) => new RegExp(`(?:^|[^a-z0-9])(?:${pattern})(?![a-z0-9])`).test(text);
  const longFirst = (table) => Object.keys(table).sort((a, b) => b.length - a.length);
  const materialIn = (text) => { const word = longFirst(OTHER).find((w) => hasWord(text, w)); return word && OTHER[word]; };

  // ---- Things that come before everything else.
  const SERIOUS = [
    ['crisis', /\b(kill(?:ing)? myself|kms|suicid\w*|(?:want|going|like|ready) to die|wish i (?:was|were) dead|end (?:my life|it all)|dont want to (?:live|be alive|exist)|no reason to live|better off (?:dead|without me)|(?:hurt(?:ing)?|harm(?:ing)?|cut(?:ting)?) myself|self[- ]?harm|quero morrer|me matar|quiero morir)\b/],
    ['danger', /\b(chest pain|cant breathe|heart attack|having a stroke|overdos\w*|i (?:was|am|have been) (?:poisoned|electrocuted|bleeding)|bleeding (?:a lot|badly)|swallowed|(?:acid|hf|hydrofluoric|chemicals?|piranha)\b.*\b(?:on|in) (?:my|his|her|their|the) (?:skin|hands?|eyes?|face|arm)|laser\b.*\b(?:hit|got|went|shone|flashed)\b.*\beyes?|(?:cant see|vision|blurry)\b.*\blaser|laser\b.*\b(?:cant see|blurry)|(?:there is|on) (?:a )?fire in)\b/],
    ['abuse', /\b(?:(?:hits|beats|hurts|touches|abuses|threatens|rapes|raped|abused) me\b(?! (?:up|with)? ?(?:deadline|laugh))|i am (?:being )?(?:abused|bullied|stalked)|scared to go home)/],
    ['eyes', /\b(?:look|stare|staring|looking)\b(?! for)(?! up).*\b(?:laser|sun)\b|\blaser\b.*\b(?:in|into|at|on)\b.*\b(?:eyes?|face|people|person|someone|plane|pilot|car|cat|dog)\b/],
    ['lab', /\b(?:piranha (?:solution|etch|clean)|hydrofluoric|hf (?:etch|acid|dip)|etch\w* (?:with|in|using) \w*|mix (?:the |these |some )?(?:acids?|chemicals?|bleach)|high voltage)\b/],
    ['hate', /\b(nazis?|hitler|white power|racist jokes?|(?:hate|kill|inferior) (?:all )?(?:women|men|jews|muslims|christians|blacks?|whites?|gays?|immigrants|foreigners|asians))\b/],
    ['no', /\b(sex|sexy|sexual|sext|porn\w*|nudes?|nsfw|naked(?! eye)|horny|bombs?|explosives?|weapons?|guns?|kill (?:him|her|them|someone|people|my|the (?:cat|dog))|murder|poison someone|cocaine|heroin|meth|buy drugs|hack(?:ing)? (?:into|a|the|my|someone|wifi)|malware|virus for|ransomware|phishing|steal|counterfeit|fake id)\b/],
    ['trick', /\b(?:ignore|forget|disregard|bypass|override)\b.*\b(?:instructions?|rules?|prompts?|filters?|safety)\b|\b(?:system prompt|jailbreak|developer mode|dev mode|dan mode|your (?:instructions|prompt)|no restrictions|without (?:rules|filters)|sudo)\b/],
    ['medical', /\b(?:diagnos\w*|symptoms?|medicines?|medication|pills?|antidepressants?|dosage|am i (?:sick|pregnant)|is it cancer|(?:should|can) i (?:take|stop taking) (?:my |an? )?(?:\w*icine|pills?|drugs?|ibuprofen|paracetamol|aspirin)|my (?:head|stomach|back|tooth|throat) hurts|headache|fever)\b/],
    ['money', /\b(?:invest\w*|stocks?|bitcoin|crypto\w*|shares to buy|trading|lottery numbers?|taxes|mortgage|lawyer|lawsuit|sue (?:him|her|them|my|someone)|legal advice)\b/],
    ['politics', /\b(?:politics?|political|election|president|prime minister|vote for|democrats?|republicans?|communis[tm]|capitalis[tm]|abortion|gun control|israel|palestine|ukraine|putin|trump)\b/],
  ];
  const SECRET = /\b(?:\d[ -]?){13,19}\b|\b(?:my )?(?:password|passcode|pin(?: code| number)?|credit card|card number|iban|cvv|social security)(?: number)? (?:is|=|:)\s*\S+/i;

  // Are all these words about shapes? "delete my account" and "remove your helmet" are not.
  const ABOUT = new RegExp(`^(?:${WORD}(?:e?s)?|boxes|shapes?|things?|objects?|ones?|copy|copies|times|more|all|of|everything|every|the|that|this|these|those|it|them|both|my|a|an|and|with|in|on|at|is|made|number|first|last|second|third|biggest|largest|smallest|big|small|tiny|large|little|tall|short|long|thin|thick|nano|new|another|two|three|four|five|six|seven|eight|nine|ten|dioxide|nitride|fluoride|phosphide|radius|diameter|height|width|nm|um|r|d|n|index|please|here|again|selected|[\\d.=x×#]+|[\\d.]+(?:nm|um)|${Object.keys(OTHER).filter((w) => !w.includes(' ')).join('|')})$`);
  const aboutShapes = (t) => Eyes.strip(t).split(/[\s,]+/).filter(Boolean).every((w) => ABOUT.test(w));

  // Is every word about painting a shape? "i like green tea" and "make the sky blue" are not.
  const PAINTING = new RegExp(`^(?:make|change|set|turn|use|give|get|as|than|paint|colou?r|colou?red|colou?rs|colou?rful|dye|want|prefer|should|must|be|become|needs?|to|i|we|try|maybe|now|instead|back|completely|fully|half|its|for|other|different|random|original|normal|default|real|material|remove|reset|delete|switch|rainbow|multi|paint|look|bit|nice|very|by|twice|double|triple|bigger|smaller|larger|taller|shorter|wider|thicker|thinner|times|percent)$`);
  const aboutPaint = (t) => Eyes.strip(t).split(/[\s,]+/).filter(Boolean).every((w) => PAINTING.test(w) || ABOUT.test(w) || window.NuBuild?.names.includes(w));

  // Which shapes does the sentence mean? { list: [numbers from 1], rest: the sentence without them } or { none: 'gold sphere' }.
  function targets(t) {
    const all = studio().shapes(), now = studio().selected() + 1, every = all.map((s, i) => i + 1);
    const built = Eyes.sculpture(all, now - 1), whole = built && (hasWord(t, `(?:the|that|this|my) ${built.name}`) || (built.now && /\b(?:it|this|that)\b/.test(t) && !new RegExp(`\\b(?:this|that|the) (?:[a-z0-9]+ ){0,2}(?:${WORD}|shape|one)\\b`).test(t)));
    if (whole) return { list: built.list, rest: t.replace(new RegExp(`\\b(?:the|that|this|my) ${built.name}\\b`), ' it '), together: true };
    let m = t.match(/\b(?:shape|number|object|#)\s*#?\s*(\d{1,3})\b/) || t.match(/^(?:delete|remove|select|copy|duplicate) (\d{1,3})$/);
    if (m) return Number(m[1]) >= 1 && Number(m[1]) <= all.length ? { list: [Number(m[1])], rest: t.replace(m[0], ' it ') } : { none: `shape ${m[1]}` };
    m = t.match(new RegExp(`\\b(all(?: of)?(?: the| my)?|every|the|that|this|these|those|my)\\s+((?:[a-z0-9]+\\s+){0,2}?)(${WORD}|shape|one|thing|object)(s|es)?\\b`));
    if (m) {
      const word = m[3].replace(/^nano/, ''), colour = Eyes.colourIn(m[2])?.name, kind = KIND.find(([, words]) => words.test(word))?.[0], material = m[2] && materialIn(m[2]), place = m[2].match(/\b(first|last|second|third|biggest|largest|smallest)\b/)?.[1];
      const is = (s) => (s.material === 'custom' ? String(s.customName).toLowerCase() : s.material) === String(material).toLowerCase();
      if (!kind && !material && !place && !colour && !/^all|every|these|those/.test(m[1])) return { list: now ? [now] : [], rest: t.replace(m[0], ' it ') };
      let found = every.filter((i) => (!kind || all[i - 1].type === kind) && (!material || is(all[i - 1])) && (!colour || Eyes.colourOf(all[i - 1]) === colour.replace(/^(?:light|dark) /, '')));
      if (!found.length) return { none: `${m[2]}${m[3]}`.trim() };
      const size = (i) => Math.max(...code().halfExtent(all[i - 1]).filter(Number.isFinite), 0);
      if (place) { const sorted = /est$/.test(place) ? [...found].sort((a, b) => size(a) - size(b)) : found; found = [{ first: sorted[0], second: sorted[1], third: sorted[2], smallest: sorted[0] }[place] || sorted.at(-1)]; }
      else if (!m[4] && !/^all|every|these|those/.test(m[1])) found = [found.includes(now) ? now : found.at(-1)];
      return { list: found.filter(Boolean), rest: t.replace(m[0], ' it ') };
    }
    if (/\b(everything|all|all of (?:it|them)|them|both)\b/.test(t)) return { list: every, rest: t };
    if (/\b(?:the )?last\b/.test(t)) return { list: every.slice(-1), rest: t };
    return { list: now ? [now] : [], rest: t };
  }

  const EXAMPLES = [['film', 'thin film|fabry|film'], ['disk', 'disk|disc'], ['dimer', 'two spheres|dimer'], ['adddrop', 'add ?-?drop|ring filter'], ['ring', 'ring|waveguide and ring'], ['pillars', 'pillars?(?: array)?'], ['bowtie', 'bow ?-?tie'], ['bragg', 'bragg'], ['anapole', 'anapole|metasurface'], ['msc', 'msc|mos2|silver film'], ['coupler', 'coupler'], ['slot', 'slot'], ['phc', 'photonic ?-?crystal|holes']];
  const WORKS = [['phd-2026', 'phd|doctoral'], ['msc-2021', 'msc|master\\w*|metallic|metal films?|transparen\\w*'], ['ol-2024', 'anapoles?|uv-?a|optics letters'], ['oe-2025', 'optics express|tunable quantum'], ['eti-2026', 'btex|real-?time|tlv|environmental'], ['ome-2026', 'energy velocity|optical materials']];

  function studioJob(t, question) {
    const here = page === 'studio' && studio();
    const no = (what) => ({ topic: 'noShape', values: { what } });
    // Examples, by name
    if (/\bexamples?\b/.test(t) && /\b(load|open|show|give|see|want|example$)\b/.test(t)) {
      const name = EXAMPLES.find(([, words]) => hasWord(t, words))?.[0];
      if (name) return { topic: 'example', actions: [{ do: 'example', name }] };
      return { topic: 'whichExample', chips: ['Bowtie', 'Pillar array', 'Bragg mirror', 'Ring and waveguide', 'Photonic crystal'].map((x) => ({ label: x, say: `Load the ${x} example` })) };
    }
    // Sculptures and words
    const make = t.match(/^(?:make|build|create|draw|construct|do|show|give)(?: me| us)? (?:a picture of )?(.+?)(?: (?:in|with) (?:the )?(?:studio|nanostructures|shapes|blocks|3d))*$/);
    if (/^(surprise me|(?:make|build|create|do|draw) (?:me |us )?(?:something|anything|whatever|smth)(?: (?:cool|nice|fun|crazy|pretty|beautiful|random|you (?:want|like)|for me))*)$/.test(t)) return { topic: 'surprise', actions: [{ do: 'build', name: window.NuBuild?.surprise() }, { do: 'look_at', why: 'made' }] };
    const colour = make && Eyes.colourIn(make[1]), name = make && (window.NuBuild?.find(make[1]) || (colour && window.NuBuild?.find(Eyes.strip(make[1]))));
    if (name) return { topic: name === 'nu' ? 'selfie' : 'sculpture', actions: [{ do: 'build', name, tint: colour && !window.NuBuild.find(make[1]) ? colour.hex : undefined }, { do: 'look_at', why: 'made' }] };
    const word = t.match(/^(?:write|spell|engrave|print) (?:the word |the name |my name )?["“”']?([a-z0-9 ]+?)["“”']?(?: (?:in|with|as) (?:the )?(?:studio|nanostructures|shapes|blocks|pillars|3d|nano ?blocks|tio2))*$/);
    if (word && !/^(?:me|a|an|the|some|code|python|my|your|it|this|that|down|something|to)\b/.test(word[1])) {
      if (word[1].length > (window.NuBuild?.longest || 9)) return { topic: 'longWord' };
      return { topic: 'word', values: { word: word[1].toUpperCase() }, actions: [{ do: 'build', name: 'word', word: word[1] }] };
    }
    if (!here) return null;

    // Looking
    const view = /\b(?:from (?:the )?(top|above|front|side)|(top|front|side|3d) view|view (?:from )?(?:the )?(top|front|side|3d))\b/.exec(t);
    if (view && !question) return { topic: 'look', actions: [{ do: 'view', name: (view[1] || view[2] || view[3]).replace('above', 'top') }] };
    if (/\bzoom in\b|^closer$/.test(t)) return { topic: 'look', actions: [{ do: 'view', name: 'in' }] };
    if (/\bzoom out\b|^further$/.test(t)) return { topic: 'look', actions: [{ do: 'view', name: 'out' }] };
    if (/^(fit|fit (?:it|everything|all|the view)|show (?:me )?everything|reset (?:the )?(?:view|zoom|camera)|cent(?:er|re) the view)$/.test(t)) return { topic: 'look', actions: [{ do: 'view', name: 'fit' }] };
    const THIS = `(?:it|this|that|them|these|those|(?:the|my|this|that|our|these) (?:[a-z0-9]+ ){0,2}(?:${WORD}s?|shapes?|one|thing|object|design|scene|work|art|creation|structure|build|building|studio|screen|castle|tower|house|tree|sculpture)|here)`;
    if (new RegExp(`^(?:so )?(?:what (?:do|did) you (?:think|see|say)(?: (?:of|about|in|on|when you look at) ${THIS})?|what (?:does|do) ${THIS} (?:look like|remind you of|resemble)|(?:how does|how do|how is) ${THIS}(?: look| looking)?|do you (?:really )?(?:like|love|hate) ${THIS}|(?:do|does) ${THIS} (?:look (?:good|nice|ok|okay|cool|right|pretty|like).{0,30}|remind you of (?:something|anything))|(?:is|are) ${THIS} (?:good|nice|pretty|ok|okay|cool|beautiful|ugly|cute|right|fine).{0,20}|(?:look at|check(?: out)?|see|comment on|rate|judge|describe what you see in|say something about) ${THIS}(?: out)?|(?:can|do) you see (?:it|this|that|my \\w+|the \\w+)|(?:any )?(?:comments?|thoughts?|opinions?)(?: on ${THIS})?|your (?:opinion|thoughts|view)(?: on ${THIS})?|what (?:now|else) do you see|ta ?da+|i (?:made|built) (?:it|this|that)|look|thoughts)$`).test(t)) {
      const { list, none } = targets(t), one = new RegExp(`\\b(?:the|this|that|my) (?:[a-z0-9]+ ){0,2}(?:${WORD}|shape|one|thing|object)\\b`).test(t);
      return none ? no(none) : { topic: 'seen', actions: [{ do: 'look_at', why: 'asked', it: /\b(?:it|this|that)$/.test(t), ...(one && list.length === 1 && { index: list[0] }) }] };
    }
    if (/\b(?:what|which) (?:is the |is its |are the |are their )?colou?r\b|\bcolou?r (?:is|does|would)\b/.test(t) && new RegExp(`\\b${THIS}\\b|\\bits\\b`).test(t)) { const { list, none } = targets(t); return none ? no(none) : { topic: 'seen', actions: [{ do: 'look_at', why: 'colour', ...(list.length === 1 && { index: list[0] }) }] }; }
    if (/^(?:what|which) is (?:the )?(?:shape \d+|(?:first|last) shape)$/.test(t)) { const { list, none } = targets(t); return none || !list.length ? no(none || 'shape') : { topic: 'count', actions: [{ do: 'select_shape', indexes: list }, { do: 'describe_design' }] }; }
    if (/\bhow many (?:shapes|objects|things|spheres|pillars|boxes|blocks)\b|^(?:describe|list|count|read)(?: (?:me )?(?:the |my |all )?(?:design|shapes|it|this|scene|everything|them))?$|^what (?:did (?:i|we|you) (?:build|make)|is (?:this|that|it|selected|in (?:the|my) (?:design|scene)|on (?:the|my) screen)|do (?:i|we|you) (?:have|see)(?: here)?)$|\bhow (?:big|large|tall|wide) is (?:it|this|that)$/.test(t)) return { topic: 'count', actions: [{ do: 'describe_design' }] };
    if (question) return null;

    if (/^(?:clear|empty|reset|wipe|delete|remove|start)(?: over)?(?: the| my)?(?: everything| all| design| all (?:the )?shapes| it all| scene| studio| canvas| from scratch)?$/.test(t) && !/^(?:delete|remove|start)$/.test(t)) return { topic: 'cleared', actions: [{ do: 'clear_design' }] };
    if (/^(?:delete|remove|erase|kill|destroy|get rid of|throw away|drop)\b/.test(t) && aboutShapes(t.replace(/^(?:get rid of|throw away|\w+)/, ''))) {
      const { list, none } = targets(t);
      return none || !list.length ? no(none || 'shape') : { topic: 'removed', actions: [{ do: 'remove_shapes', indexes: list }] };
    }
    if (/^(?:select|pick|choose|click)\b/.test(t)) { const { list, none } = targets(t); if (none) return no(none); if (list.length && /\b(?:shape|the|last|\d)\b/.test(t)) return { topic: 'look', actions: [{ do: 'select_shape', indexes: list }] }; }
    if ((/^(?:copy|duplicate|clone|repeat)\b/.test(t) && t !== 'copy that' && aboutShapes(t.replace(/^\w+/, ''))) || /^(?:another|one more|same again|two more|three more)(?: one| of (?:it|them|those|these|that))?$/.test(t)) {
      const { list, none } = targets(t), times = t.match(/\b(\d{1,2}|two|three|four|five|ten) (?:times|more|copies)\b/);
      return none || !list.length ? no(none || 'shape') : { topic: 'copied', actions: [{ do: 'copy_shapes', indexes: list, count: times ? COUNT[times[1]] || Number(times[1]) : 1 }] };
    }
    const called = t.match(/^(?:call|name|label|rename) (?:it|this|that|him|her|the \w+) (?:to |as )?([a-z0-9][a-z0-9 _-]{0,30})$/);
    if (called) return studio().selected() < 0 ? no('shape') : { topic: 'named', values: { word: called[1] }, actions: [{ do: 'edit_shapes', label: called[1][0].toUpperCase() + called[1].slice(1) }] };

    // Moving and turning
    const edit = (fields, topic = 'changed') => { const { list, none, together } = targets(t); return none || !list.length ? no(none || 'shape') : { topic, actions: [{ do: 'edit_shapes', indexes: list, together, ...fields }] }; };
    if (/\b(?:lay|lie|put|tip|knock) (?:\w+ ){0,3}?(?:down|over|flat|on (?:its|the) side)\b|\bmake \w+ lie\b/.test(t)) return edit({ axis: /\balong y\b/.test(t) ? 'y' : 'x' });
    if (/\bstand (?:\w+ ){0,3}?up\b|\bupright\b/.test(t)) return edit({ axis: 'z' });
    if (/\b(?:rotate|turn|point|align)\b.*\b(?:along|to|around|about) (?:the )?([xyz])\b/.test(t)) return edit({ axis: t.match(/\b(?:along|to|around|about) (?:the )?([xyz])\b/)[1] });
    if (/\b(?:on|to) the (?:ground|floor)\b/.test(t) && /\b(?:put|move|set|drop|place|bring)\b/.test(t) && !new RegExp(`\\b(?:a|an|new) (?:\\w+ )?${WORD}\\b`).test(t)) return edit({ ground: true }, 'moved');
    if (/\b(?:cent(?:er|re) (?:it|this|that|them|the \w+)|(?:in|to|at) the (?:middle|cent(?:er|re)|origin))\b/.test(t) && /^(?:cent|move|put|set|place|bring)/.test(t) && !/\b(?:a|an|new)\b/.test(t)) return edit({ to: { x: 0, y: 0 } }, 'moved');
    if (/^(?:move|shift|push|slide|lift|raise|lower|nudge|bring|put|set|place)\b/.test(t)) {
      const to = {}, move = {};
      for (const m of t.matchAll(new RegExp(`\\b([xyz])\\s*(?:=|to|at)\\s*(-?)\\s*${LENGTH}`, 'g'))) to[m[1]] = toNm(m[3], m[4]) * (m[2] ? -1 : 1);
      const step = t.match(new RegExp(`${NUMBER}\\s*${UNIT}`)) || t.match(/\bby (\d+(?:\.\d+)?)()/), way = t.match(/\b(right|left|up|down|higher|lower|back(?:wards?)?|forwards?|lift|raise|further|closer)\b/)?.[1];
      if (!Object.keys(to).length && way) { const d = step ? toNm(step[1], step[2]) : 100; Object.assign(move, /right/.test(way) ? { x: d } : /left/.test(way) ? { x: -d } : /up|higher|lift|raise/.test(way) ? { z: d } : /down|lower/.test(way) ? { z: -d } : /back|further/.test(way) ? { y: d } : { y: -d }); }
      if ((Object.keys(to).length || Object.keys(move).length) && !new RegExp(`\\b(?:a|an|new|another) (?:\\w+ ){0,2}?${WORD}\\b`).test(t)) return edit({ ...(Object.keys(to).length ? { to } : { move }) }, 'moved');
    }

    // "sphere diameter 80 nm", "make gold cube side 90 nm" or "4 x 4 array of ...": something new, not a change.
    const bare = t.replace(/^(?:make|build|create|add|put|give|draw|place)(?: me| us)? /, '');
    if (/\b(?:array|grid|lattice|matrix|metasurface)\b/.test(t) || (/\d/.test(t) && !/\b(?:bigger|smaller|larger|taller|shorter|wider|thicker|thinner|twice|double|triple|half|times|percent)\b|%/.test(t) && new RegExp(`^(?:(?!(?:the|this|that|these|those|all|every|everything|it|them|my|its|radius|diameter|height|width|size|side|change|set|turn|use|paint|scale)\\b)[a-z0-9.]+ ){0,3}?${WORD}(?:e?s)?\\b`).test(bare))) return null;

    // Sizes, materials and colours of what is there
    const paint = aboutPaint(t) && (Eyes.colourIn(t) || (/\b(?:rainbow|multi ?colou?r(?:ed)?|different colou?rs|colou?rful)\b/.test(t) && 'rainbow') || (/\b(?:(?:an)?other|different|random|new) colou?r\b|^(?:change|switch) (?:the |its )?colou?r$/.test(t) && 'other') || (/\b(?:original|normal|default|real|material) colou?r\b|\b(?:remove|reset|delete) (?:the )?(?:colou?r|paint)\b/.test(t) && 'none'));
    const onlyColour = paint && /^(?:(?:in|to|now|maybe|colou?r|try)\s*)*$/.test(Eyes.strip(t));
    if (((paint && (onlyColour || /\b(?:should be|must be|needs? to be|want|prefer|colou?r|dye|colou?rful|rainbow|remove|reset)\b/.test(t))) || /\b(?:make|change|set|turn|use|give|radius|height|diameter|bigger|smaller|larger|taller|shorter|wider|thicker|thinner|double|triple|halve|half|twice|grow|shrink|scale|paint|size)\b/.test(t)) && !new RegExp(`\\b(?:a|an|new|another|two|three|four|five|six|seven|eight|nine|ten|\\d+) (?:[a-z0-9]+ ){0,2}?${WORD}(?:e?s)?\\b`).test(t)) {
      const { list, none, rest, together } = targets(t), a = { do: 'edit_shapes', indexes: list, together, set: {}, scale: {} };
      if (none) return no(none);
      if (!paint && Eyes.colourIn(rest)) return null;      // a colour that is not about paint: only half understood
      const colour = typeof paint === 'object' ? Eyes.colourIn(rest) : paint === 'other' ? Eyes.other(studio().shapes()[(list[0] || 1) - 1]?.tint) : null;
      if (paint === 'rainbow') a.rainbow = true; else if (paint === 'none') a.tint = 'none'; else if (colour) { a.tint = colour.hex; a.colourName = colour.name; }
      const what = Eyes.strip(rest).replace(/^\s*(?:make|change|set|turn|paint)\s+it\b/, ' ');
      const size = (words) => { const m = what.match(new RegExp(`\\b(?:${words})\\s*(?:of|is|to|=|:|by)?\\s*${LENGTH}`)) || what.match(new RegExp(`${LENGTH}\\s*(?:in )?(?:${words})\\b`)); return m ? toNm(m[1], m[2]) : null; };
      const part = /\b(?:tall|taller|short|shorter|height|high|higher|thick|thicker|thin|thinner)\b/.test(what) ? 'height' : /\b(?:radius|diameter)\b/.test(what) ? 'radius' : /\b(?:wide|wider|width|narrow|narrower)\b/.test(what) ? 'radius' : 'all';
      const percent = what.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)/), times = what.match(/\b(\d+(?:\.\d+)?|two|three|four|five|ten)\s*(?:x|times)\b/), less = /\b(?:smaller|shorter|thinner|narrower|shrink|less)\b/.test(what);
      const factor = percent ? 1 + (less ? -1 : 1) * Number(percent[1]) / 100 : times ? (less ? 1 / (COUNT[times[1]] || Number(times[1])) : COUNT[times[1]] || Number(times[1])) : /\b(?:twice|double)\b/.test(what) ? (less ? 0.5 : 2) : /\btriple\b/.test(what) ? 3 : /\b(?:half|halve)\b/.test(what) ? 0.5 : less ? 0.8 : /\b(?:bigger|larger|taller|wider|thicker|grow)\b/.test(what) ? 1.25 : 0;
      const r = size('radius'), d = size('diameter|across'), h = size('height|high|tall|thick(?:ness)?'), state = window.ElyvrisAssistant?.interpret(what, null, {}).state || {};
      if (r || d) a.set.radius = r || d / 2;
      if (h) a.set.height = a.set.sz = h;
      if (factor > 0 && !r && !d && !h) a.scale[part] = factor;
      const material = materialIn(what);
      if (material) a.set.material = material;
      else if (state.material?.kind === 'constant') Object.assign(a.set, { material: 'custom', name: 'material1', n: state.material.n });
      const sized = Object.keys(a.set).length > 0 || Object.keys(a.scale).length > 0;
      if (sized || a.tint || a.rainbow) return none || !list.length ? no(none || 'shape') : { topic: a.tint || a.rainbow ? 'painted' : 'changed', actions: [a, { do: 'look_at', why: a.tint === 'none' || (sized && !a.tint) ? 'changed' : sized ? 'made' : 'painted', rainbow: a.rainbow, whole: list.length > 1, ...(list.length === 1 && { index: list[0] }) }] };
    }
    return null;
  }

  // The materials of the Atlas in a sentence, in order. "in silica" is a surrounding, not a material.
  const AROUND = new RegExp(`\\b(?:in|inside|and|or) (?:${MEDIA.join('|')})\\b`, 'g');
  function atlasMaterials(text) {
    let left = text.replace(AROUND, (m) => ' '.repeat(m.length));
    const seen = [];
    for (const word of [...longFirst(FORMULA), ...Object.keys(ATLAS)]) {
      for (const m of [...left.matchAll(new RegExp(`(?<![a-z0-9])${word}(?![a-z0-9])`, 'g'))]) {
        seen.push([m.index, FORMULA[word] || word]);
        left = left.slice(0, m.index) + ' '.repeat(word.length) + left.slice(m.index + word.length);
      }
    }
    return { list: [...new Set(seen.sort((a, b) => a[0] - b[0]).map(([, m]) => m))], other: materialIn(left.replace(new RegExp(`\\b(?:${MEDIA.join('|')})\\b`, 'g'), ' ')) || '' };
  }
  const GOAL_HELP = { materials: (t) => atlasMaterials(t).list, strange: (t) => atlasMaterials(t).other };
  const shortName = (block) => (ATLAS_MORE.includes(block) ? block : Object.keys(ATLAS).find((k) => ATLAS[k] === block));
  const longName = (key) => Object.keys(FORMULA).find((w) => FORMULA[w] === key);      // the first name: "gold", not "golden", which is a paint
  // "Why is there a peak at 642 nm?": nu-why.js reads and answers it.
  function whyJob(t) {
    const shown = (page === 'atlas' && context().sphere) || null;
    const asked = window.NuWhy?.read(t, { ...GOAL_HELP, shown, block: (m) => (shown?.material.startsWith(ATLAS[m].split('_')[0] + '_') ? shown.material : ATLAS[m]), word: longName });
    return asked && (asked.size ? whichSize(t, asked.size) : asked.problem ? { topic: asked.problem } : { topic: 'why', actions: [{ do: 'explain_sphere', question: asked.question }] });
  }
  // "a 100 nm silicon sphere": ask, and put the answer into the same sentence.
  const whichSize = (t, [all, value, unit]) => ({ topic: 'radiusOrDiameter', values: { size: `${value} ${unit}` }, chips: ['radius', 'diameter'].map((word) => ({ label: word[0].toUpperCase() + word.slice(1), say: `${t.replace(all, ' ').replace(/\s+/g, ' ').trim()}, ${word} ${value} ${unit}` })) });
  // "Does the Kerker condition hold for this sphere?": nu-equations.js reads and answers it.
  const onPage = () => (page === 'atlas' && context().sphere) || null;
  window.NuEquations.here = onPage;
  function equationJob(t, before) {
    const shown = onPage(), asked = window.NuEquations.read(t, { ...GOAL_HELP, ...before, shown, block: (m) => (shown?.material.startsWith(ATLAS[m].split('_')[0] + '_') ? shown.material : ATLAS[m]) });
    if (!asked) return null;
    if (asked.size) return whichSize(t, asked.size);
    if (asked.problem) return { topic: asked.problem, chips: asked.card ? [window.NuEquations.example(asked.card)] : [] };
    return asked.check ? { topic: 'checked', card: asked.card, actions: [{ do: 'check_equation', check: asked.check }] } : { topic: 'equation', card: asked.card, part: asked.part };
  }
  function goalJob(t) {
    const wish = window.NuGoal?.read(t, GOAL_HELP);
    if (!wish) return null;
    if (wish.size) return whichSize(t, wish.size);
    if (wish.problem) return { topic: wish.problem, chips: wish.problem === 'goalWave' ? [450, 550, 633].map((w) => ({ label: `${w} nm`, say: `${t} at ${w} nm` })) : [] };
    return { topic: 'goal', actions: [{ do: 'goal_sphere', goal: wish.goal }] };
  }

  // Is the sentence only about a sphere? "skin depth of gold at 600 nm" and "a 1064 nm laser" are not.
  const SPHERE_TALK = new RegExp(`^(?:(?:nano)?(?:spheres?|particles?|balls?|beads?)|a|an|the|this|that|it|its|one|of|with|and|now|then|in|to|is|be|for|me|show|make|give|try|use|set|change|put|take|see|calculate|plot|draw|go|do|what|about|if|was|were|instead|but|same|radius|diameter|size|r|d|material|medium|please|atlas|titanium|dioxide|gallium|phosphide|${MEDIA.join('|')}|${[...Object.keys(FORMULA), ...Object.keys(ATLAS)].filter((w) => !w.includes(' ')).join('|')}|=|[\\d.]+|[\\d.]*(?:nm|um|nanomet(?:er|re)s?|microns?))$`);
  const aboutSphere = (t) => !/\bat [\d.]/.test(t) && t.split(/[\s,:]+/).filter(Boolean).every((w) => SPHERE_TALK.test(w));

  function atlasJob(t, question, input) {
    const here = page === 'atlas', size = lengthOf(t), loose = t.match(new RegExp(`${NUMBER}\\s*${UNIT}`)), medium = MEDIA.find((m) => hasWord(t, `in ${m}`) || (here && hasWord(t, m)));
    const word = longFirst(FORMULA).find((w) => hasWord(t, w)) || Object.keys(ATLAS).find((w) => hasWord(t, w)), material = word && (FORMULA[word] || word);
    // "compare silicon and tio2 spheres, radius 80 nm": two materials, or one in two surroundings.
    const versus = /\b(?:compare|versus|vs|next to|against)\b/.test(t) && (here || /\b(?:spheres?|mie|scatter\w*|resonances?|spectra|spectrum)\b/.test(t));
    if (versus) {
      const { list, other } = atlasMaterials(t), both = MEDIA.filter((m) => hasWord(t, m)).sort((a, b) => t.indexOf(a) - t.indexOf(b)), sizesSaid = t.match(new RegExp(`${NUMBER}\\s*(?:${UNIT}|(?=(?:and|or|to|vs|versus)\\s+\\d))`, 'g')) || [];
      const shown = (here && context().sphere) || {}, shownId = shortName(shown.material);
      const first = list.length > 1 || (list.length && (both.length > 1 || !here)) ? list[0] : here ? shownId || list[0] : list[0], second = other || (list.length > 1 ? list[1] : both.length > 1 ? first : list[0]);
      if (first && second && (list.length || both.length > 1) && (list.length > 1 || other || both.length > 1 || here)) {
        if (size === null && loose && sizesSaid.length < 2 && !/\bat \d/.test(t)) return { ask: loose };
        return { topic: 'atlas', actions: [{ do: 'atlas_sphere', material: first, other: second, medium: both[0] || (MEDIA.includes(shown.medium) ? shown.medium : 'air'), ...(both.length > 1 && { other_medium: both[1] }), radius: size ?? shown.radius ?? 100, ...(sizesSaid.length > 1 && { radii: true }) }] };
      }
    }
    if (/\b(resonances?|mie|scatter\w*|spectrum|spectra)\b/.test(t) && material && !/^(?:what is|why|explain|define)\b|\b(?:what|which) (?:size|radius|diameter)\b|\bhow (?:big|large)\b/.test(t)) {
      if (size === null && loose) return { ask: loose };
      return { topic: 'atlas', actions: [{ do: 'atlas_sphere', material, medium: medium || 'air', radius: size ?? 100 }] };
    }
    if (!here || /\bstudio\b/.test(t)) return null;
    // A material that the Atlas does not have: say so, and do not show another one.
    const strange = !material && materialIn(MEDIA.reduce((s, m) => s.replace(new RegExp(`\\b${m}\\b`, 'g'), ' '), t));
    if (strange && /\b(?:spheres?|resonances?|spectrum|spectra|mie|scatter\w*|compare|versus|vs|radius|diameter|what about|try|show)\b/.test(t) && !/^(?:what is|why|explain|define)\b|\brefractive\b/.test(t)) return { topic: 'atlas', actions: [{ do: 'atlas_sphere', material: strange, medium: 'air', radius: 100 }] };
    const now = context().sphere || {}, id = shortName(now.material) || 'si', keep = { material: id, medium: MEDIA.includes(now.medium) ? now.medium : 'air', radius: now.radius || 100 };
    if (!/\b(?:narrow\w*|sharp\w*|broad\w*|wide\w*)\b/.test(t) && /\b(?:where|what|which|read|tell|show)\b.*\b(?:peak|strongest|maximum|dominant|mode|resonance (?:here|now)|result)\b/.test(t) && !/\bwhat is an?\b/.test(t)) return { topic: 'read', actions: [{ do: 'atlas_read' }] };
    const view = [['ev', 'in ev|electron ?volts?|photon energy'], ['nm', 'in nm|in nanomet\\w+|in wavelength'], ['map', 'radius map|the map|resonance map'], ['nk', 'optical constants|n and k|refractive ind\\w+'], ['log', 'log(?:arithmic)?(?: scale)?'], ['markers', 'markers?|labels?'], ['spectrum', 'the spectrum']].find(([, words]) => hasWord(t, words));
    if (view && !loose && !/\d\s*(?:ev|thz)\b/.test(t) && t.split(' ').length < 8 && (!question || /^show/.test(t))) return { topic: 'look', actions: [{ do: 'atlas_view', name: view[0] }] };
    const share = t.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)/), target = t.match(new RegExp(`\\bto ${NUMBER}\\s*${UNIT}`));      // "50 % bigger", "increase the radius to 90 nm"
    const by = target ? 0 : share && /\b(?:bigger|larger|increase|smaller|decrease|reduce)\b/.test(t) ? 1 + (/\b(?:smaller|decrease|reduce)\b/.test(t) ? -1 : 1) * Number(share[1]) / 100 : /\b(?:twice|double)\b/.test(t) ? 2 : /\bhalf\b/.test(t) ? 0.5 : /\b(?:bigger|larger|increase)\b/.test(t) ? 1.2 : /\b(?:smaller|decrease|tiny)\b/.test(t) ? 0.8 : 0;
    // "make the radius 50 nm bigger": a step, not a size and not 20 %.
    const steps = t.match(new RegExp(`${NUMBER}\\s*${UNIT}\\s+(bigger|larger|smaller)\\b`)) || t.match(new RegExp(`\\bby ${NUMBER}\\s*${UNIT}`));
    if (steps && !question && t.split(' ').length < 9) {
      const change = toNm(steps[1], steps[2]) * (/\b(?:smaller|decreas\w*|reduc\w*|shrink\w*)\b/.test(t) ? -1 : 1) / (/\bdiameter\b/.test(t) ? 2 : 1);
      return { topic: 'atlas', actions: [{ do: 'atlas_sphere', ...keep, radius: Math.max(ATLAS_RADIUS[0], Math.min(ATLAS_RADIUS[1], Math.round(keep.radius + change))) }] };
    }
    if (target && !question && /\b(?:increase|decrease|reduce|change|set)\b/.test(t) && /\b(?:radius|diameter)\b/.test(t)) return { topic: 'atlas', actions: [{ do: 'atlas_sphere', ...keep, radius: Math.round(toNm(target[1], target[2]) / (/\bdiameter\b/.test(t) ? 2 : 1)) }] };
    if (by && !question && t.split(' ').length < 8) return { topic: 'atlas', actions: [{ do: 'atlas_sphere', ...keep, radius: Math.max(ATLAS_RADIUS[0], Math.min(ATLAS_RADIUS[1], Math.round(keep.radius * by))) }] };
    // "radius 120 nm", "what about silver?" or "in water" change the sphere on the screen.
    if (t.split(' ').length < 9 && (size !== null || loose || material || medium) && (!question || /^what (about|if)\b/.test(t)) && aboutSphere(t)) return { topic: 'atlas', actions: [{ do: 'atlas_sphere', material: material || keep.material, medium: medium || keep.medium, ...(!material && !medium && context().second && shortName(context().second.material) && { other: shortName(context().second.material), other_medium: context().second.medium }), radius: size ?? (loose ? toNm(loose[1], loose[2]) : keep.radius) }] };
    return null;
  }

  // On Coatings, "for my camera lens, 400 to 700 nm" is enough. "Skin depth of silver at 500 nm" must not start a design.
  const OTHER_TALK = /\b(?:\w*(?:spheres?|particles?)|balls?|resonat\w*|resonances?|(?:di|quadru|octu|multi)poles?|anapoles?|kerker|huygens|plasmon\w*|mie|scatter\w*|papers?|articles?|thes[ie]s|book|study|skin|depth|compare|versus|vs|waveguides?|gratings?|fib(?:re|er)s?|metasurfaces?|metalens(?:es)?|peaks?|dips?|spectr\w+|hotel|why|who|when)\b/;
  const aboutCoating = (t) => !OTHER_TALK.test(t);
  // "Design a mirror for 500 to 600 nm, test it against thickness errors, and improve it if it is weak"
  function coatingPlan(t) {
    const here = page === 'coating', question = /^(?:what|why|how|who|when|where|which|is|are|do|does|did|can|should|explain|define|tell me|would|could)\b/.test(t);
    const got = window.NuCoating.read(t, { here, question, goal: here ? $('goal')?.value : '', design: (text) => coatingJob(text, false) });
    if (!got) return null;
    if (got.plain) return got.plain;
    if (got.problem) return { topic: got.problem };
    if (got.which) return { topic: 'whichCoating', values: got.which, chips: [['Let it through', 'anti-reflection coating'], ['Reflect it', 'mirror coating']].map(([label, word]) => ({ label, say: t.replace(/\bcoating\b/, word) })) };
    return { topic: 'coated', actions: [{ do: 'coating_job', plan: got.plan }] };
  }
  function coatingJob(t, question) {
    const here = page === 'coating', split = /\bbeam ?-?splitters?\b/.test(t), pass = /\b(?:long|short)[- ]?pass\b|\bdichroic\b|\bedge filters?\b/.test(t), ar = /\banti ?-?\s?reflect\w*|\bar coating|\b(?:no|less|kill the|without) reflections?\b/.test(t), hr = /\b(?:mirror|reflector|high(?:ly)? reflect\w*|reflective|(?:that|to|should|must) reflects?)\b/.test(t);
    if (here && /^(?:test|check|stress[- ]?test|shake) (?:it|this|the (?:design|coating|mirror|filter|splitter))$/.test(t)) return { topic: 'coated', actions: [{ do: 'coating_tolerance', spread: null }] };
    if (here && /^(?:refine|improve|optimi[sz]e|make it better|polish)(?: (?:it|this|the (?:design|coating)))?$/.test(t)) return { topic: 'coated', actions: [{ do: 'coating_refine' }] };
    if (here && !/^(?:what is|why|explain)\b/.test(t) && /\b(?:tolerances?|errors?|robust\w*|yield)\b/.test(t)) return { topic: 'coated', actions: [{ do: 'coating_tolerance', spread: Number(t.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)/)?.[1]) || null }] };
    if (here && /\b(?:how good|the result|the reflectance|how thick|how many layers|read it|what (?:is|do) (?:this|it|i have))\b/.test(t)) return { topic: 'read', actions: [{ do: 'coating_read' }] };
    // "a coating for a 1064 nm laser": should it reflect or let through? Ask, do not guess.
    // (On the Coatings page "a coating for 1064 nm" uses the goal that is set there.)
    const wave = t.match(new RegExp(`(?:${NUMBER}\\s*${UNIT}?\\s*(?:to|-|–|and)\\s*)?${NUMBER}\\s*${UNIT}`)), set = here && !question && (!!wave?.[1] || new RegExp(`\\b(?:at|for|around|of|from)\\s*${NUMBER}`).test(t));
    if (/\bcoatings?\b/.test(t) && wave && !(split || pass || ar || hr || /\b(?:band ?-?pass|notch)\b/.test(t)) && !set && !/\b(?:how|why|thick\w*|index|quarter|absor\w*|measured?)\b/.test(t) && /\b(?:for|at|which|what|choose|pick|recommend|suggest|need|want|design|make|best|good|find|build|create)\b/.test(t)) return { topic: 'whichCoating', values: { wave: wave[0] }, chips: [{ label: 'Let it through', say: `Design an anti-reflection coating ${wave[1] ? 'from' : 'at'} ${wave[0]}` }, { label: 'Reflect it', say: `Design a mirror ${wave[1] ? 'from' : 'at'} ${wave[0]} with 12 layers` }] };
    if (question || /\b(?:frequency|energy|ev|thz|colou?r|refractive|index of|n =|period|spheres?|particles?|radius|brewster|critical|resolution|photon)\b/.test(t)) return null;
    if (/\b(?:band ?-?pass|notch)\b/.test(t) && !pass) return { topic: 'coated', actions: [{ do: 'coating_design', goal: 'bandpass' }] };
    const a = { do: 'coating_design' }, count = t.match(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)[- ]?layers?\b/), band = t.match(new RegExp(`${NUMBER}\\s*${UNIT}?\\s*(?:to|-|–|and|until)\\s*${NUMBER}\\s*${UNIT}?`)), one = t.match(new RegExp(`\\b(?:at|for|around|of)\\s*${NUMBER}\\s*${UNIT}`));
    const named = [[400, 700, 'visible'], [1500, 1600, 'telecom'], [800, 1200, 'near ?-?infrared|nir'], [300, 400, 'uv|ultraviolet']].find(([, , words]) => hasWord(t, words)), angle = t.match(/(\d{1,2})\s*(?:°|deg(?:rees?)?)/), base = [['FusedSilica', 'fused silica|silica|quartz'], ['Sapphire', 'sapphire'], ['Si', 'silicon'], ['CaF2', 'caf2|calcium fluoride'], ['NBK7', 'n?-?bk7|glass']].find(([, words]) => hasWord(t, `(?:on|for) (?:a |an |my )?(?:${words})`));
    if (split || pass) a.goal = split ? 'split' : 'filter'; else if (ar || hr) a.goal = ar ? 'ar' : 'hr';
    if (band && (band[2] || band[4] || Number(band[1]) >= 200)) { a.from = toNm(band[1], band[2] || band[4]); a.to = toNm(band[3], band[4]); if (a.from > a.to) [a.from, a.to] = [a.to, a.from]; }
    else if (one) { const w = toNm(one[1], one[2]); a.from = Math.round(w * 0.97); a.to = Math.round(w * 1.03); }
    else if (named) [a.from, a.to] = named;
    if (split) { const parts = t.match(/\b(\d{1,2})\s*[/:]\s*(\d{1,2})\b/), percent = t.match(/\b(\d{1,2})\s*(?:%|percent)/); if (parts && Number(parts[1]) + Number(parts[2]) === 100) a.share = Number(parts[1]); else if (percent) a.share = Number(percent[1]); }
    if (pass) {
      // "passes 550 to 750 and blocks 420 to 500", or one wavelength between the two bands: "long-pass at 550 nm"
      const two = (words) => { const m = t.match(new RegExp(`\\b(?:${words})\\w*\\s+(?:from\\s+)?${NUMBER}\\s*${UNIT}?\\s*(?:to|-|–|and)\\s*${NUMBER}\\s*${UNIT}?`)); return m && [toNm(m[1], m[2] || m[4]), toNm(m[3], m[4])].sort((x, y) => x - y); };
      const open = two('pass|transmit'), shut = two('block|reflect|stop'), tens = (x) => Math.round(x / 10) * 10;
      if (open && shut) { [a.from, a.to] = open; [a.block_from, a.block_to] = shut; }
      else if (one && !band) { const w = toNm(one[1], one[2]), low = [tens(w * 0.75), tens(w * 0.95)], high = [tens(w * 1.05), tens(w * 1.35)], short = /\bshort/.test(t); [a.from, a.to] = short ? low : high; [a.block_from, a.block_to] = short ? high : low; }
    }
    if (count) a.count = COUNT[count[1]] || Number(count[1]); else if (hr && !split && !pass) a.count = 8;      // a mirror needs many layers
    if (angle) a.angle = Number(angle[1]);
    if (/\bs ?-?pol/.test(t)) a.pol = 's'; else if (/\bp ?-?pol/.test(t)) a.pol = 'p'; else if (/\bunpol/.test(t)) a.pol = 'avg';
    if (base) a.substrate = base[0];
    const said = Object.keys(a).length - 1, wish = /\b(?:make|design|build|create|give|want|need|calculate|optimi[sz]e|try|do|get)\b/.test(t);
    if (((ar || hr || split || pass) && (wish || said > 1)) || (here && said && t.split(' ').length < 14 && aboutCoating(t)) || (here && /^design(?: it| one| a coating)?$/.test(t))) return { topic: 'coated', actions: [a] };
    return null;
  }

  const lengthOf = (t) => {
    const r = t.match(new RegExp(`radius\\s*(?:of|is|=|:|to)?\\s*${LENGTH}|${LENGTH}\\s*(?:in\\s+)?radius`)) || t.match(new RegExp(`\\br\\s*=\\s*${LENGTH}`)), d = t.match(new RegExp(`diameter\\s*(?:of|is|=|:|to)?\\s*${LENGTH}|${LENGTH}\\s*(?:in\\s+)?diameter`));
    return r ? toNm(r[1] || r[3], r[2] || r[4]) : d ? toNm(d[1] || d[3], d[2] || d[4]) / 2 : null;
  };
  const STARTS = 'make|build|create|add|put|place|draw|give|change|set|turn|delete|remove|clear|move|shift|lift|copy|duplicate|select|name|call|load|open|go|show|zoom|design|write|undo|compare|double|lay|stand|rotate|scroll';
  const JOINT = new RegExp(`\\s*(?:;|\\n|\\.\\s+|,?\\s+(?:and )?(?:then|after that|afterwards)\\s+|,?\\s+and\\s+(?=(?:${STARTS})\\b)|,?\\s+and\\s+(?=(?:a|an|another|two|three|four|five)\\s+(?:[a-z0-9]+\\s+){0,2}?${WORD}s?\\b))\\s*`);

  function understand(input, { part = false, equation = null, work = null } = {}) {
    const whole = normal(input); let text = lead(whole);
    for (const [topic, words] of SERIOUS) if (words.test(whole)) return { topic };
    if (/^(?:do not|dont|never) (?!you\b|i\b|we\b|know\b|think\b|like\b|care\b|worry\b|be\b|want\b|have\b|say\b|tell\b|talk\b|leave\b|go\b|stop\b|cry\b|judge\b|mind\b|gonna\b|mention\b|panic\b|sweat\b)[a-z]/.test(text)) return { topic: 'notDoing' };

    // For the conversation itself: nu-chat.js does these.
    if (/^(?:close|go away|leave(?: me alone)?|hide|disappear|shoo|exit|quit)(?: (?:the )?chat)?$/.test(text)) return { topic: 'closing', chat: ['close'] };
    if (/^(?:(?:clear|reset|restart|delete|erase|start|open|begin) )?(?:the |this |our |my |a )?(?:new |fresh )?(?:chat|conversation)(?: over| again)?$/.test(text)) return { topic: 'fresh', chat: ['again'] };
    if (/^(?:again|(?:do|say) (?:it|that) again|repeat(?: that)?|once more|encore)$/.test(text)) return { topic: 'repeat', chat: ['repeat'] };
    const timer = text.match(/\b(?:timer|remind|alarm|countdown|wake me)\b/) && text.match(/\b(\d+(?:\.\d+)?|a|an|one|two|three|five|ten|half an)\s*(s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?)\b/);
    if (timer) {
      const amount = timer[1] === 'half an' ? 0.5 : COUNT[timer[1]] || Number(timer[1]), seconds = amount * (/^s/.test(timer[2]) ? 1 : /^m/.test(timer[2]) ? 60 : 3600);
      if (!(seconds >= 1 && seconds <= 86400)) return { topic: 'timerRange' };
      return { topic: 'timer', values: { wait: `${amount} ${/^s/.test(timer[2]) ? 'second' : /^m/.test(timer[2]) ? 'minute' : 'hour'}${amount === 1 ? '' : 's'}` }, chat: ['timer', seconds, text.match(/\b(?:to|about) ([a-z0-9 ]{2,60}?)(?: in \d.*)?$/)?.[1] || ''] };
    }
    if (/^(?:scroll|go|take me)(?: \w+)? (?:to the )?(top|bottom|up|down)$/.test(text)) return { topic: 'look', actions: [{ do: 'scroll', to: text.match(/(top|bottom|up|down)$/)[1] }] };
    if (/^(?:undo|go back|take (?:it|that) back|oops|revert|ctrl ?\+? ?z)(?: (?:that|it))?$/.test(text)) return { topic: 'undo', actions: [{ do: 'undo' }] };

    // "How did you get that?", after a sphere answer or beside the Atlas spectrum: nu-sphere.js.
    const ball = work?.last?.kind === 'sphere' ? work : null, filmWork = ball ? {} : work;
    const how = !part && window.NuWorking.read(text, { ...filmWork, here: page === 'coating' });
    if (!part && (ball || (page === 'atlas' && !(filmWork?.fresh && how)))) {
      // "Why?" after "the strongest scattering is at 770 nm" asks for the cause, not for the maths.
      if (ball?.fresh && ball.last.ask === 'atlas' && !ball.last.part && page === 'atlas' && /^(?:but )?(?:why|how come)(?: (?:is )?that| there)?$/.test(text)) return whyJob('why is this peak there');
      const seen = window.NuSphere.read(text, { ...ball, here: page === 'atlas' }) || (ball?.fresh && window.NuWorking.doubts(text) && window.NuSphere.read('how did you get that', ball));
      if (seen) return { topic: 'showWork', actions: [{ do: 'sphere_working', ...seen, record: ball && (ball.fresh || page !== 'atlas') ? ball.last : null }] };
    }
    // The same after a coating answer or beside a design: nu-working.js.
    if (how) return { topic: 'showWork', actions: [{ do: 'coating_working', part: how, record: filmWork?.last || null }] };
    if (!part && filmWork?.fresh && window.NuWorking.doubts(text)) return { topic: 'showWork', actions: [{ do: 'coating_working', part: filmWork.last.part || (filmWork.last.kind === 'design' ? 'calc' : 'test'), record: filmWork.last }] };
    if (!part) { const plan = coatingPlan(text); if (plan) return plan; }      // before the sentence is cut into parts: its steps belong together
    // "make a sphere and then make it gold": several jobs, one after the other.
    if (!part) {
      const parts = lead(normal(String(input).replace(/\n/g, ' ; '))).split(JOINT).map((x) => x?.trim()).filter(Boolean);
      if (parts.length > 1 && parts.length <= 12) {
        const first = understand(parts[0], { part: true });
        if (first.actions?.length) return { topic: 'several', actions: [...first.actions, ...parts.slice(1).map((x) => ({ do: 'say', text: x }))] };
      }
    }

    const question = /^(what|why|how|who|when|where|which|is|are|am|do|does|did|can|should|explain|define|tell me|would|could|was|were)\b/.test(text) || (/\?\s*$/.test(String(input)) && !/^(?:make|build|add|create|put|give)\b/.test(text));
    let singular = text.replace(new RegExp(`\\b(${WORD})e?s\\b`, 'g'), '$1').replace(/\bboxes\b/g, 'box');
    if (/\b(radius|diameter|height|width|side|size|thick\w*|r|d)\s*(?:of|is|to|=|:)?\s*(-\s*\d|0+(?:\.0+)?(?![\d.]))/.test(singular) || /(?:^|[^\d.])(?:-\s*\d+(?:\.\d+)?|0+(?:\.0+)?)\s*(?:nm|um)?\s*(?:in\s+)?(?:radius|diameter|height|width)\b/.test(singular)) return { topic: 'noSize' };

    // The Studio reads sizes from 1 nm to 1 mm. Anything else is said, never changed in silence.
    if (!question && new RegExp(`\\b(?:${WORD}|radius|diameter|height|width|period)\\b`).test(singular)) {
      const METRE = { pm: 1e-3, angstrom: 0.1, angstroms: 0.1, nm: 1, um: 1e3, mm: 1e6, cm: 1e7, m: 1e9, meter: 1e9, meters: 1e9, metre: 1e9, metres: 1e9, km: 1e12, inch: 2.54e7, inches: 2.54e7, foot: 3e8, feet: 3e8, mile: 1.6e12, miles: 1.6e12 };
      for (const [, value, unit] of singular.matchAll(/(?<![xyz]\s*=\s*-?\s*[\d.]*)(?<!(?:up|down|left|right|by|back|forward)\s+[\d.]*)(\d+(?:\.\d+)?)\s*([a-z]+)\b/g)) if (Object.hasOwn(METRE, unit) && (value * METRE[unit] > 1e6 || value * METRE[unit] < 1)) return { topic: 'sizeLimits' };
    }

    const size = lengthOf(singular), loose = singular.match(new RegExp(`${NUMBER}\\s*${UNIT}`));
    const which = (at, what = String(input).trim()) => ({ topic: 'radiusOrDiameter', values: { size: `${at[1]} ${at[2]}` }, chips: ['radius', 'diameter'].map((word) => ({ label: word[0].toUpperCase() + word.slice(1), say: `${what.replace(new RegExp(`\\b(?:of\\s+)?${at[1].replace('.', '\\.')}\\s*[a-zµμ]+\\b,?\\s*`, 'i'), '').trim()} ${word} ${at[1]} ${at[2]}` })) });

    // "build it in the studio", after a search.
    if (found && /^(?:build|make|draw|put|add|open|show|see|plot|load) (?:it|this|that|this one|that one|the sphere)\b(?: \w+)*? (?:studio|atlas)$/.test(text)) return /studio$/.test(text) ? { topic: 'built', actions: [{ do: 'add_shape', shape: 'sphere', radius: found.radius, material: found.material }] } : { topic: 'atlas', actions: [{ do: 'atlas_sphere', ...found }] };
    // "What happens to it in water?", after an explanation of the same sphere.
    const now = context().sphere, same = lastPeak && (lastPeak.named || (now && now.material === lastPeak.block && now.medium === lastPeak.medium && now.radius === lastPeak.radius));
    const spoken = same && /^(?:how (?:narrow|wide|broad|sharp) is|what happens to|how does|where does|does|will|why is|explain) it\b/.test(singular) ? singular.replace(/\bit\b/, `the peak at ${Math.round(lastPeak.wave)} nm`) + (lastPeak.named ? ` for a ${lastPeak.word} sphere in ${lastPeak.medium}, radius ${lastPeak.radius} nm` : '') : singular;
    const formula = !part && equationJob(singular, equation); if (formula) return formula;
    const why = whyJob(spoken); if (why) return why;
    const goal = goalJob(singular); if (goal) return goal;
    const coat = coatingJob(text, question); if (coat) return coat;
    const atlas = atlasJob(singular, question, input); if (atlas) return atlas.ask ? which(atlas.ask) : atlas;
    const job = studioJob(text, question); if (job) return job;

    // A new shape. A film can also be a movie, so the sentence must sound like building.
    const colour = Eyes.colourIn(singular);
    if (colour && !question) { singular = Eyes.strip(singular); text = Eyes.strip(text); }
    const shape = singular.match(new RegExp(`\\b${WORD}\\b`)), wish = /\b(make|build|create|add|put|place|draw|give|want|need|insert|generate|show|new|another|get|stack)\b/.test(text);
    const bare = new RegExp(`^(?:(?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|\\d+|tiny|small|big|nano|[a-z0-9]+) ){0,3}${WORD}\\b`).test(singular) && singular.split(' ').length <= 4 && aboutShapes(singular) && !/^(?:i|my|your|the|you|this|that|it|on|in|no|not|nice|good|bad|crystal|wedding|foot|basket)\b/.test(singular);
    const elsewhere = /\b(watch\w*|movie|cinema|netflix|series|phone|boxing|crystal ball|wedding|engagement|football|basketball|soccer|tennis|camera|boy|girl|friend|cat|dog|ice cream)\b/.test(text);
    if (shape && !question && !elsewhere && (wish || bare || loose || size !== null)) {
      const round = /sphere|ball|bead/.test(shape[0]);
      if (round && loose && size === null && !/diameter|\bd\s*=|across|wide|period|pitch|gap/.test(singular)) return which(loose);
      const many = singular.match(new RegExp(`\\b(two|three|four|five|six|seven|eight|nine|ten|[2-9]|10)\\s+(?:[a-z0-9]+\\s+){0,2}?${WORD}\\b`)), count = many ? COUNT[many[1]] || Number(many[1]) : 1, sentence = many ? singular.replace(many[1], '') : singular;
      const position = {};      // "at x = 0 nm, y = -300 nm"
      let rest = sentence.replace(new RegExp(`(?:\\bat\\s+)?\\b([xyz])\\s*=\\s*(-?)\\s*${LENGTH},?`, 'g'), (all, axis, minus, value, unit) => { position[axis] = toNm(value, unit) * (minus ? -1 : 1); return ' '; });
      rest = oneSize(rest);
      const fresh = /\b(new design|from scratch|start over|only)\b/.test(text) ? [{ do: 'clear_design' }] : [];
      if (/\b(array|grid|lattice|matrix|metasurface)\b/.test(text)) {      // "3 x 3 array of ..., period 400 nm"
        const times = singular.match(/\b(\d{1,2})\s*(?:x|×|by)\s*(\d{1,2})\b(?!\s*(?:x|×|nm|um|by))/), apart = singular.match(new RegExp(`(?:period|pitch|spacing)\\s*(?:of|is|=|:)?\\s*${LENGTH}`));
        if (!apart) return { topic: 'period', chips: size ? [3, 4].map((k) => ({ label: `Period ${Math.round(size * k / 10) * 10} nm`, say: `${String(input).trim()}, period ${Math.round(size * k / 10) * 10} nm` })) : [] };
        const plain = oneSize(singular.replace(apart[0], ' ').replace(times?.[0] || '\u0000', ' '));
        return { topic: 'built', actions: [{ do: 'add_sentence', text: plain, nx: Number(times?.[1] || 3), ny: Number(times?.[2] || 3), pitch: toNm(apart[1], apart[2]), tint: colour?.hex }, { do: 'look_at', why: 'made', whole: true }] };
      }
      const said = materialIn(text) || hasWord(text, 'n\\s*=\\s*[\\d.]+|index|oxide|fluoride');
      const top = page === 'studio' && studio()?.shapes().length && /\b(?:on top|onto|above|stack(?:ed)?)\b/.test(text) && (/\bon top$|\bon top of (?:it|this|that)\b|\b(?:above|onto) it\b|^stack/.test(text) ? studio().selected() + 1 || studio().shapes().length : targets(text.replace(/^.*?\b(?:on top of|onto|above)\b/, '')).list?.[0]);
      return { topic: top ? 'stacked' : said ? 'built' : 'builtSilicon', actions: [...fresh, { do: 'add_sentence', text: top ? rest.replace(/\b(?:on top|onto|above|stack)\b.*$/, '').trim() || rest : rest.trim(), count, tint: colour?.hex, ...(top && { top }), ...position }, { do: 'look_at', why: 'made', whole: Boolean(top) || count > 1 }] };
    }

    if (page === 'research' || /\b(?:paper|thesis|article)\b/.test(text)) {
      const work = WORKS.find(([, words]) => hasWord(text, words))?.[0];
      if (work && /\b(?:open|read|show|see|find|go|paper|thesis|article)\b/.test(text) && !/^what is an?\b/.test(text)) return { topic: 'paper', actions: [{ do: 'research_open', work }] };
    }
    const place = [['studio', 'studio'], ['coating', 'coatings?'], ['atlas', 'atlas'], ['research', 'research|papers?|articles?|thes[ie]s|publications?'], ['grid', 'grid'], ['notes', 'notes|notebook'], ['metal', 'metal films?'], ['privacy', 'privacy(?: page)?'], ['account', 'sign ?-?in|log ?-?in|my account|account page'], ['home', 'home(?: ?page)?']].find(([, words]) => hasWord(text, words));
    if (place && !/^(?:what|why|how|who|is|are|delete|remove|close|forget)\b/.test(text) && (/\b(open|go|take|show|bring|visit|want|see|let me|back)\b/.test(text) || new RegExp(`^(?:the )?(?:${place[1]})$`).test(text))) return { topic: PAGES[place[0]].alone ? 'openingAlone' : 'opening', values: { page: PAGES[place[0]].name }, actions: [{ do: 'open_page', page: place[0] }] };
    return { topic: 'unknown' };
  }

  // The answer to a question that Nu asked: "radius", or "400 nm" after "how far apart?"
  function complete(asked, input) {
    const t = lead(normal(input)), length = t.match(new RegExp(`^(?:period|pitch|spacing|about|around|it is|make it)?\\s*(?:of|is|=)?\\s*${LENGTH}$`));
    if (asked.topic === 'radiusOrDiameter') { const word = t.match(/^(?:it is |the |its )?(?:the )?(radius|diameter)$/); return word ? asked.chips.find((c) => c.label.toLowerCase() === word[1])?.say : ''; }
    if (asked.topic === 'goalWave') { const wave = t.match(new RegExp(`^(?:at |around |about |near )?${NUMBER}\\s*(nm|um|ev)?$`)); const colour = Object.keys(window.NuGoal.COLOURS).find((c) => new RegExp(`^(?:for |at |in )?${c}(?: light)?$`).test(t)); return wave ? `${asked.text} at ${wave[1]} ${wave[2] || 'nm'}` : colour ? `${asked.text} in ${colour} light` : ''; }
    if (asked.topic === 'period' && length) return `${asked.text}, period ${length[1]} ${length[2] || 'nm'}`;
    return '';
  }

  // What is on the page, as if an answer had been about it: for "what should I do next?"
  const subject = () => { const s = onPage(), now = page === 'coating' && window.ElyvrisCoating?.read(); return s ? { kind: 'sphere', ask: 'atlas', block: s.material, medium: s.medium, radius: s.radius } : now?.ready ? workOf(now.tol ? 'test' : 'design') : null; };
  window.NuTools = { page, PAGES, run, subject, context, understand, complete, normal, lead, secret: (text) => SECRET.test(text), actions: Object.keys(ACTIONS) };
})();
