/*
 * Nu works backwards: from what you want to the sphere that does it.
 *
 *   "which silicon sphere has a magnetic dipole at 600 nm?"   -> a radius
 *   "find me a particle that scatters red light"              -> a material and a radius
 *   "which material scatters most at 400 nm, radius 60 nm?"   -> a list, strongest first
 *
 *   NuGoal.read(sentence, help)   -> a goal, a problem, or null (not this kind of question)
 *   await NuGoal.find(goal)       -> { best, others, none } or { list }
 *
 * Nothing here is estimated. The Atlas files (atlas-data/) already list, for every radius from
 * 5 to 300 nm in steps of 1 nm, where each multipole peaks; find() looks the wavelength up there,
 * and the shares come from the same exact Mie calculation as the Atlas page (atlas-mie.js).
 *
 * Limits: one homogeneous sphere in air, water or silica. No substrate, no neighbours, no arrays.
 * All lengths are in nanometres (nm); wavelengths are in vacuum.
 */
(() => {
  'use strict';
  const FILE = {
    si: 'Si_Green2008', tio2: 'TiO2_Jolivet2023', au: 'Au_JohnsonChristy1972', ag: 'Ag_JohnsonChristy1972',
    al: 'Al_Rakic1995', ge: 'Ge_AspnesStudna1983', gap: 'GaP_AspnesStudna1983',
  };
  const NAME = { si: 'Si', tio2: 'TiO₂', au: 'Au', ag: 'Ag', al: 'Al', ge: 'Ge', gap: 'GaP' };
  const METALS = ['au', 'ag', 'al'], DIELECTRICS = ['si', 'tio2', 'ge', 'gap'];
  const ORDER = { D: 0, Q: 1, O: 2 }, POLE = { D: 'dipole', Q: 'quadrupole', O: 'octupole' };
  const CLOSE = 0.01;        // a match lies within 1 % of the wavelength that was asked for
  const MAIN = 0.5;          // without a named multipole: the one at the peak gives at least half of the scattering
  // One wavelength for a colour, near the middle of its band.
  const COLOURS = { violet: 410, blue: 460, cyan: 490, green: 530, yellow: 580, orange: 605, red: 650 };

  // "MD" -> which list of partial efficiencies, and which place in it
  const channel = (tag) => ({ list: tag[0] === 'E' ? 'Q_sca_a' : 'Q_sca_b', j: tag[1] in ORDER ? ORDER[tag[1]] : Number(tag.slice(1)) - 1 });
  const modeName = (tag) => `${tag[0] === 'E' ? 'electric' : 'magnetic'} ${POLE[tag[1]] || `multipole of order ${tag.slice(1)}`}`;

  // ------------------------------------------------------------------ The search
  const blocks = new Map();
  let mie = null;
  const load = (material, medium) => block(`${FILE[material]}__${medium}`);
  function block(name) {
    if (!blocks.has(name)) {
      blocks.set(name, fetch(`atlas-data/${name}.json`).then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.json(); })
        .catch((problem) => { blocks.delete(name); throw problem; }));
    }
    return blocks.get(name);
  }
  const range = (d) => [d.wavelength_nm.start, d.wavelength_nm.start + (d.wavelength_nm.count - 1) * d.wavelength_nm.step];

  // The sphere at one wavelength; n and k between two points of the table are interpolated linearly.
  // With "blend" the surrounding lies between two files: 0 is the first, 1 is the other one.
  function optics(d, wave, blend = null) {
    const x = (wave - d.wavelength_nm.start) / d.wavelength_nm.step, i = Math.min(d.wavelength_nm.count - 2, Math.max(0, Math.floor(x))), f = x - i;
    const mix = (list) => list[i] * (1 - f) + list[i + 1] * f;
    const outside = blend ? mix(d.n_medium) * (1 - blend.f) + mix(blend.other.n_medium) * blend.f : mix(d.n_medium);
    return { index: [mix(d.n), mix(d.k)], outside };
  }
  function at(d, wave, radius, blend = null) {
    const { index, outside } = optics(d, wave, blend);
    return mie.sphere(wave, radius, index, outside);
  }

  // Is this a higher order of the same multipole? Two signs are needed: the Atlas lists the multipole again at a
  // longer wavelength, and the field inside, j_n(n k r), changes sign at least once between centre and surface.
  function bessel(order, z) {      // spherical Bessel function j_n, by downward recurrence
    if (z < 1e-6) return 0;
    let above = 0, here = 1e-30, wanted = 0;
    for (let n = order + 20 + Math.ceil(z); n > 0; n--) { const below = ((2 * n + 1) / z) * here - above; above = here; here = below; if (n - 1 === order) wanted = here; if (Math.abs(here) > 1e100) { here /= 1e100; above /= 1e100; wanted /= 1e100; } }
    return (wanted / here) * (Math.sin(z) / z);
  }
  function higher(d, radius, tag, wave) {
    const first = d.resonance.filter((m) => m[1] === radius && m[2] === tag && m[0] > wave * 1.03).sort((x, y) => x[0] - y[0])[0];
    if (!first) return null;
    const i = Math.min(d.n.length - 1, Math.max(0, Math.round((wave - d.wavelength_nm.start) / d.wavelength_nm.step))), end = (2 * Math.PI * d.n[i] * radius) / wave, order = channel(tag).j + 1;
    let turns = 0, last = 0;
    for (let s = 1; s <= 200; s++) { const now = Math.sign(bessel(order, (end * s) / 200)); if (last && now && now !== last) turns++; last = now || last; }
    return turns ? first[0] : null;
  }

  // The best sphere of one material, or null.
  function search(d, goal) {
    const { wave, tags, special, plasmon, most = 300, least = 5 } = goal;
    const all = special === 'anapole' ? d.anapole : special === 'kerker' ? d.kerker
      : d.resonance.filter((m) => (!tags || tags.includes(m[2])) && (!plasmon || /plasmon/.test(d.label_names[m[3]])));
    let near = all.filter((m) => Math.abs(m[0] - wave) <= wave * CLOSE && m[1] <= most && m[1] >= least)
      .map(([peak, radius, tag = null]) => {
        const q = at(d, peak, radius), c = channel(special ? 'ED' : tag), part = q[c.list][c.j] || 0;
        return { peak, radius, tag, Q_sca: q.Q_sca, Q_back: q.Q_back, part, share: part / q.Q_sca };
      });
    if (!special && !tags) near = near.filter((m) => m.share >= MAIN);
    if (!near.length) return null;
    // The same resonance comes back in larger spheres, with more nodes inside and more neighbours in
    // the spectrum. The smallest sphere has the simplest one, so take the family that starts there.
    near.sort((a, b) => a.radius - b.radius);
    const family = [near[0]];
    for (const m of near) if (m.tag === near[0].tag && m.radius - family.at(-1).radius === 1) family.push(m);
    // A plasmon of a small metal sphere hardly moves with the radius. Then many radii fit: take the strongest.
    const wide = family.length > 6;
    const best = family.reduce((x, m) => ((wide ? m.part > x.part : Math.abs(m.peak - wave) < Math.abs(x.peak - wave)) ? m : x));
    const again = !special && !METALS.some((m) => FILE[m].split('_')[0] === d.particle.split('_')[0]) && higher(d, best.radius, best.tag, best.peak);
    return { ...best, seen: near.length, radii: [near[0].radius, near.at(-1).radius], group: [family[0].radius, family.at(-1).radius], ...(again && { again }), ...(wide && { from: family[0].radius, to: family.at(-1).radius }) };
  }

  const ready = async () => { mie ||= await import('./atlas-mie.js'); };
  async function find(goal) {
    await ready();
    const materials = goal.materials?.length ? goal.materials : Object.keys(FILE), medium = goal.medium || 'air';
    const data = await Promise.all(materials.map((m) => load(m, medium)));
    const inside = (d) => goal.wave >= range(d)[0] && goal.wave <= range(d)[1];
    const covers = materials.map((material, i) => ({ material, range: range(data[i]), inside: inside(data[i]) }));
    const rows = materials.map((material, i) => ({ material, d: data[i] })).filter(({ d }) => inside(d));
    if (goal.rank) {
      const list = rows.map(({ material, d }) => ({ material, value: at(d, goal.wave, goal.radius)[goal.rank] })).sort((a, b) => (goal.weakest ? a.value - b.value : b.value - a.value));
      return { list, covers };
    }
    const found = rows.map(({ material, d }) => { const hit = search(d, goal); return hit && { material, medium, ...hit }; }).filter(Boolean);
    // Strongest first. An anapole or a Kerker point is good when something is small instead.
    const worth = goal.special === 'anapole' ? (m) => -m.share : goal.special === 'kerker' ? (m) => -m.Q_back / m.Q_sca : (m) => m.part;
    found.sort((a, b) => worth(b) - worth(a));
    return { best: found[0] || null, others: found.slice(1), none: materials.filter((m) => !found.some((f) => f.material === m)), covers };
  }

  // ------------------------------------------------------------------ The answer in words
  const percent = (v) => (v < 0.001 ? 'less than 0.1' : String(Number((v * 100).toPrecision(v < 0.1 ? 2 : 3))));
  const whole = (v) => String(Math.round(v));
  function limits(covers) {        // "no data at 1500 nm": say where the data end
    const out = covers.filter((c) => !c.inside);
    return out.length ? ` No data at that wavelength: ${out.map((c) => `${NAME[c.material]} (${whole(c.range[0])} to ${whole(c.range[1])} nm)`).join(', ')}.` : '';
  }
  const wanted = (goal) => (goal.special === 'anapole' ? 'an electric anapole' : goal.special === 'kerker' ? 'a first Kerker point' : goal.plasmon ? 'a plasmon that leads the scattering' : !goal.tags ? 'a resonance that leads the scattering' : goal.tags.length === 1 ? `${/^E/.test(goal.tags[0]) ? 'an' : 'a'} ${modeName(goal.tags[0])}` : `that kind of resonance`);

  function tell(goal, result) {
    const note = goal.substrate ? ' This is a sphere without a substrate: a surface below it shifts the resonance.' : '';
    const where = `in ${goal.medium || 'air'}`, colour = goal.colour ? ` I took ${goal.colour} as ${goal.wave} nm.` : '';
    if (result.list) {
      if (!result.list.length) return { found: false, text: `Nothing to compare.${limits(result.covers)}` };
      const word = goal.rank === 'Q_abs' ? 'Absorption' : 'Scattering', symbol = goal.rank === 'Q_abs' ? 'Q_abs' : 'Q_sca';
      return { found: true, text: `${word} efficiency at ${whole(goal.wave)} nm, spheres with radius ${goal.radius} nm ${where}: ${result.list.map((m) => `${NAME[m.material]} ${symbol} = ${m.value < 0.01 ? 'below 0.01' : m.value.toFixed(2)}`).join(', ')}.${colour}${limits(result.covers)}${note}` };
    }
    const { best, others, none, covers } = result, missing = none.filter((m) => covers.find((c) => c.material === m).inside);
    if (!best && !covers.some((c) => c.inside)) return { found: false, text: `My data do not reach ${whole(goal.wave)} nm: ${covers.map((c) => `${NAME[c.material]} ${whole(c.range[0])} to ${whole(c.range[1])} nm`).join(', ')}.${colour}` };
    if (!best) return { found: false, text: `No sphere ${where} with ${wanted(goal)} within 1 % of ${whole(goal.wave)} nm${goal.most ? `, radius up to ${goal.most} nm` : ', radius 5 to 300 nm'}${missing.length ? ` (looked at ${missing.map((m) => NAME[m]).join(', ')})` : ''}.${colour}${limits(covers)}` };
    const what = goal.special === 'anapole' ? `electric anapole at ${whole(best.peak)} nm. The electric dipole gives ${percent(best.share)} % of the scattering there`
      : goal.special === 'kerker' ? `first Kerker point at ${whole(best.peak)} nm. Q_back = ${Number(best.Q_back.toPrecision(2))} against Q_sca = ${best.Q_sca.toFixed(2)}`
        : `${modeName(best.tag)} at ${whole(best.peak)} nm, with ${percent(best.share)} % of the scattering there (Q_sca = ${best.Q_sca.toFixed(2)})`;
    const hidden = !goal.special && best.share < MAIN ? ' Other multipoles scatter more there, so this is not the main peak.' : '';
    const again = best.again ? ` It is a higher one: the same sphere has another ${modeName(best.tag)} at ${whole(best.again)} nm.` : '';
    const span = best.from ? ` The peak hardly moves here: radii from ${best.from} to ${best.to} nm all come within 1 %; this one scatters most.` : '';
    const rest = goal.special ? others : others.filter((m) => m.part > best.part / 4);      // a hidden, weak resonance is no real alternative
    const more = rest.length ? ` Also: ${rest.slice(0, 3).map((m) => `${NAME[m.material]}, radius ${m.radius} nm${goal.special ? '' : ` (${modeName(m.tag)})`}`).join('; ')}.` : '';
    return { found: true, text: `${NAME[best.material]} sphere, radius ${best.radius} nm, ${where}: ${what}.${hidden}${again}${span}${more}${colour}${note}${limits(covers)}` };
  }

  // ------------------------------------------------------------------ Reading the sentence
  // help.materials(t): materials of the Atlas in the sentence, in order. help.strange(t): another material, or ''.
  const N = '(\\d+(?:\\.\\d+)?)', UNIT = '(nm|nanomet(?:er|re)s?|um|microns?|micromet(?:er|re)s?)', LENGTH = `${N}\\s*${UNIT}`;
  const nm = (value, unit) => Number(value) * (/^(?:u|mi)/.test(unit || '') ? 1000 : 1);
  const UNDER = '(?:under|below|smaller than|less than|at most|up to|max(?:imum)?(?: of)?|no more than)', OVER = '(?:over|above|larger than|bigger than|more than|at least|min(?:imum)?(?: of)?)';
  const OTHER_SHAPE = /\b(?:nano)?(?:cylinders?|pillars?|dis[ck]s?|box(?:es)?|cubes?|blocks?|cones?|ellipsoids?|rings?|prisms?|wires?|rods?|holes?|arrays?|lattices?|metasurfaces?|gratings?|shells?|slabs?|films?|dimers?|waveguides?|bowties?)\b/;

  // The wavelengths of a sentence, also "500 and 600 nm", "2 eV" and "500 THz".
  function wavesIn(t) {
    const list = [], rest = t.replace(new RegExp(`${N}\\s*${UNIT}?\\s*(?:and|or|to|-|–)\\s*${LENGTH}`, 'g'), (all, a, ua, b, ub) => { list.push(nm(a, ua || ub), nm(b, ub)); return ' '; });
    for (const m of rest.matchAll(new RegExp(LENGTH, 'g'))) list.push(nm(m[1], m[2]));
    for (const m of rest.matchAll(new RegExp(`${N}\\s*(ev|thz)\\b`, 'g'))) if (Number(m[1]) > 0) list.push((m[2] === 'ev' ? 1239.842 : 299792.458) / Number(m[1]));
    return list;
  }
  // "a 100 nm silicon sphere", "a sphere of 100 nm": a size, but which one?
  const looseSize = (t) => t.match(new RegExp(`${LENGTH}\\s+(?=(?:[a-z0-9]+\\s+){0,2}?(?:nano)?(?:spheres?|particles?|balls?|beads?)\\b)`)) || t.match(new RegExp(`(?<=\\b(?:spheres?|particles?|balls?|beads?) )of ${LENGTH}`));

  function read(input, help) {
    let t = input;
    // Other subjects, and questions about a sphere that is already there.
    if (/\bwhy\b|\b(?:this|that|my) (?:sphere|particle|peak|resonance)\b/.test(t)) return null;
    if (/^(?:explain|define|what happens|what if|how does|how do)\b|\b(?:size parameter|refractive|index|skin depth|coatings?|mirrors?|layers?|quarter|papers?|thesis|article)\b/.test(t)) return null;
    const feature = /\b(?:reson\w*|peaks?|peaking|plasmon\w*|scatter\w*|absorb\w*|dipoles?|quadrupoles?|octupoles?|anapoles?|kerker)\b/.test(t);
    if (!feature) return null;

    // Take the size out first, so that what is left can only be the wavelength.
    const goal = {};
    const take = (pattern, use) => { const m = t.match(new RegExp(pattern)); if (m) { use(m); t = t.replace(m[0], ' '); } return Boolean(m); };
    const half = (word, value) => (word === 'diameter' ? value / 2 : value);
    take(`(radius|diameter)\\s*(?:of |is )?(?:between|from)\\s*${N}\\s*${UNIT}?\\s*(?:and|to)\\s*${LENGTH}`, (m) => { goal.least = half(m[1], nm(m[2], m[3] || m[5])); goal.most = half(m[1], nm(m[4], m[5])); });
    take(`(radius|diameter)\\s*(?:of|is)?\\s*${UNDER}\\s*${LENGTH}`, (m) => { goal.most = half(m[1], nm(m[2], m[3])); })
      || take(`${UNDER}\\s*${LENGTH}\\s*(?:in )?(radius|diameter)`, (m) => { goal.most = half(m[3], nm(m[1], m[2])); });
    take(`(radius|diameter)\\s*(?:of|is)?\\s*${OVER}\\s*${LENGTH}`, (m) => { goal.least = half(m[1], nm(m[2], m[3])); })
      || take(`${OVER}\\s*${LENGTH}\\s*(?:in )?(radius|diameter)`, (m) => { goal.least = half(m[3], nm(m[1], m[2])); });
    take(`\\b(radius|diameter|r|d)\\s*(?:of|is|=|:)?\\s*${LENGTH}`, (m) => { goal.radius = half(m[1] === 'd' ? 'diameter' : m[1], nm(m[2], m[3])); })
      || take(`${LENGTH}\\s*(?:in )?(radius|diameter)`, (m) => { goal.radius = half(m[3], nm(m[1], m[2])); });

    // "a 100 nm silicon sphere": radius or diameter? Ask.
    const loose = goal.radius || goal.most || goal.least ? null : looseSize(t);
    const waves = wavesIn(loose ? t.replace(loose[0], ' ') : t);
    if (!waves.length) { const bare = t.match(/\b(?:at|near|around|to|wavelength(?: of)?)\s+(\d{3,4})\b/); if (bare) waves.push(Number(bare[1])); }
    if (!waves.length) { const colour = Object.keys(COLOURS).find((c) => new RegExp(`\\b${c}\\b`).test(t)); if (colour) { goal.colour = colour; waves.push(COLOURS[colour]); } if (Object.keys(COLOURS).filter((c) => new RegExp(`\\b${c}\\b`).test(t)).length > 1) waves.push(0); }

    const noun = /\b(?:nano)?(?:spheres?|particles?|balls?|beads?|materials?|metals?|dielectrics?|semiconductors?)\b/.test(t) || help.materials(t).length > 0;
    const asks = /\b(?:which|what)\s+(?:[a-z0-9]+\s+){0,2}?(?:(?:nano)?(?:spheres?|particles?)|sizes?|radius|diameter|materials?|metals?|dielectrics?|semiconductors?)\b|\bhow (?:big|large|small)\b|\b(?:find|search|look(?:ing)? for|need|want|suggest|recommend|choose|pick|give me|design|get me)\b/.test(t)
      || /\b(?:which|what)\s*$/.test(t) || /\b(?:make|build|create)\b.*\b(?:spheres?|particles?)\b.*\b(?:that|which|with|to)\b/.test(t);
    const pinned = /\b(?:reson\w*|peaks?|peaking|plasmons?|dipoles?|quadrupoles?|octupoles?|anapoles?|kerker)(?:\s+[a-z0-9]+){0,4}?\s+(?:at|near|around)\s+\d/.test(t);
    const other = OTHER_SHAPE.test(t);
    if (!(asks || pinned) || !(noun || other || /\b(?:size|radius|diameter)\b/.test(input) || /\bhow (?:big|large|small)\b/.test(t))) return null;

    // "Which material scatters most at 400 nm with radius 60 nm?"
    if (/(?:^|\s)-\s*\d+(?:\.\d+)?\s*(?:nm|um)|(?:^|\s)0+(?:\.0+)?\s*(?:nm|um|ev|thz)\b/.test(t)) return { problem: 'noWave' };
    if (loose) return { problem: 'whichSize', size: loose };
    if (goal.radius) {
      const compare = /\b(?:which|what|best|strongest)\b.*\b(?:materials?|metals?|dielectrics?|semiconductors?|spheres?|particles?)\b/.test(t) && /\b(?:most|best|strongest|more|highest|least|weakest|less|lowest)\b/.test(t);
      if (waves.length !== 1) return null;
      if (compare) { goal.rank = /\babsorb/.test(t) ? 'Q_abs' : 'Q_sca'; if (/\b(?:least|weakest|less|lowest)\b/.test(t)) goal.weakest = true; }
      else goal.least = goal.most = goal.radius;      // "which sphere of radius 80 nm resonates at 642 nm?"
    }
    if (other) return { problem: 'goalSphere' };
    if (/\b(?:toroidal|hybrid|magnetic anapole|second kerker|generali[sz]ed kerker|bic|fano|huygens|absorb\w*|narrow\w*|sharp\w*|broad\w*|wid(?:e|er|est)|least|weakest|lowest)\b/.test(t) && !goal.rank) return { problem: 'goalCant' };
    if (waves.length > 1) return { problem: 'goalTwo' };
    if (!waves.length) return /^what is\b/.test(t) || !asks || !/\b(?:nano)?(?:spheres?|particles?)\b/.test(t) || /\b(?:this|that|the|my) (?:sphere|particle)\b/.test(t) ? null : { problem: 'goalWave' };
    goal.wave = waves[0];

    // "but not gold", "except silicon": leave those out. Any other "not" is a wish that I cannot search for.
    const out = t.match(/\b(?:but not|not|no|except(?: for)?|excluding|without|other than|besides|apart from)\s+((?:[a-z0-9]+\s*){1,3})/), left = out ? help.materials(out[1]) : [];
    if (out && left.length) t = t.replace(out[0], ' '); else if (/\b(?:not|no|doesnt|dont|without|except|never|avoid)\b/.test(t)) return { problem: 'goalCant' };
    if (/\b(?:air|water|silica|glass)\s+(?:nano)?(?:spheres?|particles?|balls?|beads?)\b/.test(t)) return { problem: 'goalMaterial' };

    // On what, and in what.
    if (/\bon (?:a |an |the |top of )?(?:[a-z0-9]+ )?(?:substrate|wafer|glass|silica|quartz|sapphire|silicon|surface)\b/.test(t)) { goal.substrate = true; t = t.replace(/\bon (?:a |an |the |top of )?(?:[a-z0-9]+ )?(?:substrate|wafer|glass|silica|quartz|sapphire|silicon|surface)\b/, ' '); }
    const medium = t.match(/\b(?:in|inside|under|embedded in|surrounded by)\s+(?:a |an )?(air|vacuum|water|silica|glass|oil|ethanol|polymer|pmma|sio2)\b/);
    if (medium) {
      const known = { air: 'air', vacuum: 'air', water: 'water', silica: 'silica', sio2: 'silica' }[medium[1]];
      if (!known) return { problem: 'goalMedium' };
      goal.medium = known; t = t.replace(medium[0], ' ');
    }
    goal.materials = help.materials(t);
    if (!goal.materials.length) {
      if (help.strange(t)) return { problem: 'goalMaterial' };
      if (/\bmetal(?:s|lic)?\b|\bplasmon/.test(t)) goal.materials = METALS;
      else if (/\b(?:dielectrics?|semiconductors?)\b/.test(t)) goal.materials = DIELECTRICS;
    }
    if (left.length) goal.materials = (goal.materials.length ? goal.materials : Object.keys(FILE)).filter((m) => !left.includes(m));
    if (goal.rank) return { goal };

    // Which resonance.
    const kinds = ['electric', 'magnetic'].filter((w) => new RegExp(`\\b${w}\\b`).test(t)), poles = Object.keys(POLE).filter((p) => new RegExp(`\\b${POLE[p]}`).test(t));
    if (kinds.length > 1 || poles.length > 1) return { problem: 'goalTwo' };
    if (/\banapole/.test(t)) goal.special = 'anapole';
    else if (/\bkerker\b/.test(t)) goal.special = 'kerker';
    else {
      if (kinds.length || poles.length) goal.tags = (kinds.length ? [kinds[0][0].toUpperCase()] : ['E', 'M']).flatMap((k) => (poles.length ? poles : Object.keys(POLE)).map((p) => k + p));
      if (/\bplasmon/.test(t)) goal.plasmon = true;
    }
    return { goal };
  }

  window.NuGoal = { read, find, tell, NAME, FILE, ready, block, load, at, optics, range, channel, modeName, percent, higher, wavesIn, looseSize, COLOURS };      // the second half is for nu-why.js and nu-sphere.js
})();
