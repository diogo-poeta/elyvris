/*
 * One useful next step after an answer, with the reason.
 *
 *   await NuNext.after(record, options)   -> { key, text, label, say } or null
 *   NuNext.asks("what should i do next?") -> true
 *
 * record: what the last answer was about (the "work" of nu-tools.js). label and say belong to the button; a step that has
 * to be done in the lab has none. key names the kind of step, so that Nu does not say the same thing twice.
 *
 * A step is suggested only if a calculation says that it matters here: a sphere 5 % bigger is worth a look when its peak
 * moves by a good part of its width, a tilted beam when the coating then misses its limit. When nothing matters, Nu
 * says nothing. The numbers come from the same calculations as the answers (nu-goal.js, nu-why.js, coating-engine.js).
 *
 * Limits: these are fixed rules, not a judgement about somebody's project. 5 % in size is an example, not a measured batch.
 * Lengths in nm, angles in degrees, reflectances and shares from 0 to 1.
 */
(() => {
  'use strict';
  const G = window.NuGoal, Why = window.NuWhy, C = window.NuCoating;
  const WORD = { si: 'silicon', tio2: 'TiO2', au: 'gold', ag: 'silver', al: 'aluminium', ge: 'germanium', gap: 'GaP' };
  const SIZE = 1.05;           // the size error of the example
  const PART = 0.25;           // a shift counts from a quarter of the width of the peak
  const PURE = 0.6, LOST = 0.5;      // a multipole leads clearly from 60 %; a sphere is "lossy" when it absorbs more than half
  const EXAMPLE = { spread: 0.02, run: 0.01, index: 0.01 };      // the errors that Coatings starts with
  const TARGET = 0.9;
  const whole = (v) => String(Math.round(v)), pct = (v) => C.pct(v), an = (words) => `${/^[aeiou]/.test(words) ? 'an' : 'a'} ${words}`;
  const wordOf = (block) => WORD[Object.keys(G.FILE).find((k) => G.FILE[k] === block)];

  // ------------------------------------------------------------------ Spheres
  // Which peak the last answer was about: { d, r, wave, tag }; seen: where the total peaks. After "in water it goes to 776 nm" that is
  // the peak in water. After "with radius 105 nm" it is still the sphere of before: the other size was only a "what if".
  async function peakOf(s) {
    const both = s.toMedium && s.toRadius, medium = s.toMedium || s.medium, r = both ? s.toRadius : s.radius, d = await G.block(`${s.block}__${medium}`);
    if (s.ask === 'change') return { d, r, wave: s.toMedium ? s.to : s.from, tag: s.tag };
    if (s.ask === 'spectrum' && !s.wave) return null;      // "I see no peak there"
    if (s.tag && s.wave && s.ask !== 'dip') return { d, r, wave: s.own || s.wave, tag: s.tag };
    const top = Why.features(d, r).filter((f) => f.kind === 'peak').sort((x, y) => y.Q - x.Q)[0];
    if (!top) return null;
    const tag = Why.strongest(G.at(d, top.wave, r))[0].tag;
    return { d, r, tag, seen: top.wave, wave: Why.climb((w) => G.at(d, w, r), top.wave, tag, 25, G.range(d)) ?? top.wave };
  }
  const widthOf = (d, r, wave, tag) => { const e = Why.edges((w) => G.at(d, w, r), wave, tag, G.range(d)); return e && e[1] - e[0]; };
  const bigger = (r) => { const to = Math.max(r + 1, Math.round(r * SIZE)); return to <= 300 ? to : null; };

  const more = (r, to) => `${to - r} nm (${whole(100 * (to / r - 1))} %)`;

  // A Kerker point or an anapole is one wavelength, not a peak: where is it in a sphere 5 % bigger?
  async function pointStep(s, kind, wave, seen) {
    const key = `size ${s.block} ${kind}`, d = await G.block(`${s.block}__${s.medium}`), to = bigger(s.radius), word = wordOf(s.block);
    if (seen.includes(key) || !to || !word) return null;
    const moved = d[kind].filter((m) => m[1] === to && Math.abs(m[0] - wave) < 0.1 * wave).sort((x, y) => Math.abs(x[0] - wave) - Math.abs(y[0] - wave))[0];
    if (!moved || Math.abs(moved[0] - wave) < 5) return null;
    const name = kind === 'kerker' ? 'Kerker point' : 'anapole';
    return {
      key, text: `No real sphere is exactly ${s.radius} nm. If yours is ${more(s.radius, to)} bigger, the ${name} sits at ${whole(moved[0])} nm. See what is left of it at ${whole(wave)} nm.`,
      label: `Same light, ${to} nm`, say: `Does the ${kind === 'kerker' ? 'Kerker' : 'anapole'} condition hold at ${whole(wave)} nm for a ${word} sphere in ${s.medium}, radius ${to} nm?`,
    };
  }

  async function sphereStep(s, seen, here) {
    await G.ready();
    if (s.ask === 'goal' && s.special) return pointStep(s, s.special, s.wave, seen);
    if (s.ask === 'dip') return s.anapole ? pointStep(s, 'anapole', s.anapole, seen) : null;
    if (s.ask === 'rank' && (s.goal.rank !== 'Q_sca' || s.goal.weakest)) return null;
    const p = await peakOf(s);
    if (!p) return null;
    const { d, r, wave, tag } = p, medium = d.medium, block = s.block, word = wordOf(block), mode = G.modeName(tag), peak = `the ${mode} peak at ${whole(wave)} nm`, id = `${block} ${tag}`, fresh = (key) => !seen.includes(key);
    // The second gold and silver data have no word of their own: then only questions about the sphere on the page.
    const shown = here && here.material === block && here.medium === medium && here.radius === r;
    if (!word && !shown) return null;
    const tail = word ? ` for a ${word} sphere in ${medium}, radius ${r} nm` : '', inside = medium === 'air' ? '' : ` in ${medium}`;

    if (s.ask === 'rank' && Math.abs(p.seen - s.wave) > 10) {
      const key = `own ${block}`;
      return word && fresh(key) ? { key, text: `That was one wavelength. A ${word} sphere of this size has its own peak at ${whole(p.seen)} nm.`, label: 'Explain that spectrum', say: `Explain the spectrum${tail}` } : null;
    }
    const q = G.at(d, wave, r), share = Why.partOf(q, tag) / q.Q_sca, lost = 1 - q.Q_sca / q.Q_ext;

    if (word && share < PURE && /^[EM][DQO]$/.test(tag) && fresh(`pure ${id}`)) {
      const best = (await G.find({ wave: Math.round(wave), medium, materials: [Object.keys(G.FILE).find((k) => G.FILE[k] === block)], tags: [tag] })).best;
      if (best && best.radius !== r && best.share >= share + 0.15) return { key: `pure ${id}`, text: `The ${mode} gives only ${G.percent(share)} % of the scattering at ${whole(wave)} nm. With another radius it gives more.`, label: 'Find a purer one', say: `Which ${word} sphere has ${an(mode)} at ${whole(wave)} nm${inside}?` };
    }
    if (lost > LOST && fresh(`loss ${block}`)) {
      const list = await Promise.all(Object.keys(G.FILE).map(async (k) => { const other = await G.block(`${G.FILE[k]}__${medium}`), [lo, hi] = G.range(other), w = Math.round(wave); return { block: G.FILE[k], Q: w >= lo && w <= hi ? G.at(other, w, r).Q_sca : 0 }; }));
      const best = list.sort((x, y) => y.Q - x.Q)[0];
      if (best.block.split('_')[0] !== block.split('_')[0] && best.Q > 1.2 * q.Q_sca) return { key: `loss ${block}`, text: `This sphere absorbs ${G.percent(lost)} % of the light it takes out. If you want scattered light, another material does better at this size.`, label: 'Which material?', say: `Which material scatters most at ${whole(wave)} nm${inside} with radius ${r} nm?` };
    }
    const wide = widthOf(d, r, wave, tag), to = bigger(r);
    if (to && fresh(`size ${id}`)) {
      const moved = Why.follow(d, r, wave, tag, { to }), shift = moved && Math.abs(moved.wave - wave);
      if (shift && (wide ? shift >= PART * wide : shift >= 10)) return { key: `size ${id}`, text: `No real sphere is exactly ${r} nm. If yours is ${more(r, to)} bigger, ${peak} moves by about ${!wide ? `${whole(shift)} nm` : shift < 0.95 * wide ? `${10 * Math.round(10 * shift / wide)} % of its width` : shift < 1.15 * wide ? 'its whole width' : `${(shift / wide).toFixed(1)} times its width`}.`, label: `Make it ${to - r} nm bigger`, say: `What happens to the peak at ${whole(wave)} nm if the radius is ${to - r} nm bigger${tail}` };
    }
    if (medium === 'air' && fresh(`water ${id}`)) {
      const other = await G.block(`${block}__water`), moved = Why.follow(d, r, wave, tag, { medium: other }), shift = moved && moved.wave - wave, after = moved && widthOf(other, r, moved.wave, tag);
      const what = shift && Math.abs(shift) >= 10 ? `moves about ${whole(Math.abs(shift))} nm towards the ${shift > 0 ? 'red' : 'blue'}` : wide && after > 1.3 * wide ? `becomes about ${after < 3 * wide ? (after / wide).toFixed(1) : whole(after / wide)} times as broad` : '';
      if (what) return { key: `water ${id}`, text: `The sphere with ${r} nm radius is in air here. In water ${peak} ${what}.`, label: 'Put it in water', say: `How does the peak at ${whole(wave)} nm move in water${tail}` };
    }
    if (word && fresh('studio')) return { key: 'studio', text: 'The Atlas knows one sphere alone. A substrate or a neighbour changes the spectrum, and that needs a full simulation. Build it in the Studio and export it for Meep.', label: 'Build it in the Studio', say: `Build a ${word} sphere, radius ${r} nm, in the Studio` };
    return null;
  }

  // A sphere that was just built in the Studio: the Atlas can calculate it exactly.
  async function studioStep(seen) {
    const s = window.ElyvrisStudio?.shapes().at(-1), key = String(s?.material === 'custom' ? s.customName : s?.material).toLowerCase();
    if (s?.type !== 'sphere' || !WORD[key] || !Number.isInteger(s.radius) || s.radius < 5 || s.radius > 300 || seen.includes(`atlas ${key}`)) return null;
    await G.ready();
    const p = await peakOf({ block: G.FILE[key], medium: 'air', radius: s.radius });
    return p && { key: `atlas ${key}`, text: `One sphere alone I can calculate exactly. In air this one has its strongest peak near ${whole(p.wave)} nm.`, label: 'See its spectrum', say: `Show the spectrum of a ${WORD[key]} sphere, radius ${s.radius} nm, in the Atlas` };
  }

  // ------------------------------------------------------------------ Coatings
  const usual = (goal, nominal) => (goal.kind === 'hr' ? { mean: C.MIRROR, worst: C.MIRROR } : window.CoatingEngine.suggestSpec(goal, nominal));
  // The design on the page as a new request. A limit that a sentence can hold: one number for the whole band, or the usual ones.
  function request(goal, spec, substrate, plan = {}, target = TARGET) {
    const x = spec && (goal.kind === 'hr' ? spec.worst !== C.MIRROR || spec.mean !== C.MIRROR : spec.mean !== 0.005 || spec.worst !== 0.01);
    return C.again({ goal, target, plan: { ...plan, design: { substrate }, limit: x ? { value: spec.worst ?? spec.mean, mean: spec.worst === null } : null } });
  }
  async function coatingStep(s, seen) {
    const page = window.ElyvrisCoating, E = window.CoatingEngine, now = page && !page.busy && page.read();
    if (!now?.ready || !now.nominal || (s.key && s.key !== window.NuWorking.keyOf(now))) return null;      // the design has changed since
    const { goal, nominal, errors } = now, stack = page.stack(), base = stack.substrate.id, fresh = (key) => !seen.includes(key), fine = (g) => E.bandR(stack, g, 1 / Math.ceil(1 / E.fineStep(stack, g)));      // steps that end exactly on the edges of the band: a tilted filter leaks most there
    const job = s.kind === 'job', tested = s.kind === 'test' || (s.kind === 'design' && now.tol), spec = job || tested ? s.spec || now.spec : usual(goal, nominal), target = s.target || TARGET;
    const design = `${goal.kind} ${goal.from} ${goal.to}`, word = { hr: 'mirror', ar: 'anti-reflection coating' }[goal.kind];

    if (!job && !tested) {
      if (!E.meets(goal, nominal, spec) && word) {
        const key = `strong ${design}`, say = request(goal, null, base);
        return fresh(key) && say ? { key, text: `Without errors: ${C.numbersText(goal, nominal, spec)}. A usual limit for ${an(word)} is ${C.limitText(goal, spec)}. I can add layers and test it, errors included.`, label: 'Make it stronger', say } : null;
      }
      return fresh(`test ${design}`) ? { key: `test ${design}`, text: 'These numbers are for perfect layers, and no machine makes those. Test it with thickness errors before you trust it.', label: 'Test it', say: 'Test this and improve it if it is weak' } : null;
    }
    const pass = job ? s.pass : now.tol?.pass;
    if (!(pass >= 0)) return null;
    if (pass < target) {
      const plan = s.plan || {}, share = C.share(pass);
      if (!job || !plan.improve) return fresh(`improve ${design}`) ? { key: `improve ${design}`, text: `Only ${share} of the simulated coatings pass. New thicknesses or more layers may help.`, label: 'Improve it', say: 'Test this and improve it if it is weak' } : null;
      if (plan.design && plan.most && plan.most < 40 && fresh(`layers ${design}`) && word) return { key: `layers ${design}`, text: `You allowed ${plan.most} layers, and ${share} of the simulated coatings pass. That is the first thing to change.`, label: 'Allow more layers', say: C.again({ goal, plan, target }, { free: true }) };
      // Which limit would these same simulated coatings meet?
      const set = { samples: 1000, seed: s.seed, step: stack.layers.length > 16 ? 1 : 2 };
      if (word && plan.design && fresh(`limit ${design}`)) {
        const t = E.tolerance(stack, goal, { ...errors, ...set }), hold = (x) => E.yieldOf(t, { mean: x, worst: plan.limit?.mean ? null : x }, goal), old = spec.worst ?? spec.mean;
        const x = goal.kind === 'hr' ? C.LADDER.findLast((v) => v < old - 1e-9 && hold(v) >= target) : C.LOW.findLast((v) => v > old + 1e-9 && hold(v) >= target);
        if (x) return { key: `limit ${design}`, text: `If your use allows it, ask for less: ${C.share(hold(x))} of the same coatings have R ${goal.kind === 'hr' ? 'at least' : 'at most'} ${pct(x)}${plan.limit?.mean ? ' on average' : ' everywhere'}.`, label: `Easier: ${goal.kind === 'hr' ? 'at least' : 'at most'} ${pct(x)}`, say: C.again({ goal, plan, target }, { limit: x }) };
      }
      const n = now.layers.length, anew = word && !plan.design && n < 40 && request(goal, spec, base, {}, target);
      if (anew && fresh(`layers ${design}`)) return { key: `layers ${design}`, text: `With these ${n} layers ${share} of the simulated coatings pass. I can design it again and add layers where they help.`, label: 'Design it with more layers', say: anew };
      if (fresh(`control ${design}`)) {
        const most = E.maxSpread(stack, goal, spec, { yieldTarget: target, run: errors.run, index: errors.index, ...set, samples: 200, hi: errors.spread });
        if (most > 0 && most < errors.spread) return { key: `control ${design}`, text: `This design needs better control of the thickness: errors of about ${pct(Number(most.toPrecision(1)))} in each layer instead of ${pct(errors.spread)}. That is a question for the coating machine, not for the design.` };
      }
      if (fresh(`help ${design}`)) return { key: `help ${design}`, text: `${share[0].toUpperCase()}${share.slice(1)} of the simulated coatings pass. ${E.GOALS[goal.kind].help || 'More layers, a narrower band or an easier limit usually help.'}` };
      return null;
    }
    if (!goal.angle && fresh(`tilt ${design}`) && E.meets(goal, fine(goal), spec)) {
      for (let angle = 5; angle <= 60; angle += 5) {
        const tilted = { ...goal, angle }, x = fine(tilted);
        if (E.meets(tilted, x, spec)) continue;
        const say = word && request(tilted, spec, base, {}, target);
        return { key: `tilt ${design}`, text: `This was for light straight on. Tilted by ${angle}°, the design misses its limit even without errors: ${C.numbersText(goal, x, spec)}.${angle > 5 ? ` Up to ${angle - 5}° it holds without errors.` : ''}`, ...(say && { label: `Design it for ${angle}°`, say }) };
      }
    }
    if (Object.entries(EXAMPLE).every(([k, v]) => errors[k] === v) && fresh('errors')) return { key: 'errors', text: 'The errors in this test are examples. Coat one test film, measure how far it is from the plan, and test again with your own number, like “test it with 1.5 % errors”.' };
    return null;
  }

  // ------------------------------------------------------------------ The next step
  /*
   * seen    keys that must not come (again)
   * here    the sphere on the Atlas page, { material, medium, radius }, or null
   * built   something was just built in the Studio
   */
  async function after(s, { seen = [], here = null, built = false } = {}) {
    const all = [...seen, ...covers(s)];
    const step = s?.kind === 'sphere' ? await sphereStep(s, all, here) : s ? await coatingStep(s, all) : built ? await studioStep(all) : null;
    return step || null;
  }
  // Steps that the visitor has just taken without a suggestion.
  const covers = (s) => (s?.ask !== 'change' ? [] : [s.toRadius && `size ${s.block} ${s.tag}`, s.toMedium && `water ${s.block} ${s.tag}`].filter(Boolean));

  const asks = (t) => /^(?:so |ok(?:ay)? |and |well |hey )*(?:whats? (?:is )?(?:(?:the |my |a (?:good |useful )?)?next(?: step| thing)?|now)|what (?:else )?(?:should|can|could|do|would) (?:i|we|you|u)(?: \w+)? (?:do |try |check |calculate |look at )?(?:next|now)|(?:whats? |what is )?the next step|next steps?|what (?:do|would) (?:you|u) (?:suggest|recommend|advise)|(?:any |got any )(?:suggestions?|advice|recommendations?)|where (?:do|should) (?:i|we) go (?:from here|next)|(?:suggest|recommend) (?:something|smth|a next step|the next step)|what (?:is|are) (?:my |the )?next steps?)(?: (?:here|with (?:it|this|that)|please|then|nu))?$/.test(t);

  // The old buttons under an answer that would do the same as the suggestion.
  const DOUBLE = { size: /bigger/i, water: /water/i, studio: /studio/i, improve: /^improve/i, layers: /more layers/i, limit: /^easier/i, atlas: /spectrum/i };
  const others = (step, chips = []) => { const twin = step && DOUBLE[step.key.split(' ')[0]]; return step?.say ? chips.filter((c) => (c.say || c) !== step.say && !twin?.test(c.label || c)) : chips; };

  window.NuNext = { after, asks, covers, others };
})();
