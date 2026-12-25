/*
 * Nu explains the spectrum of one sphere.
 *
 *   "why is there a peak at 642 nm?"            -> which multipole, how much of it, and why there
 *   "why is there a dip at 660 nm?"             -> what is missing there
 *   "explain this spectrum"                     -> its peaks, one by one
 *   "how narrow is this peak?"                  -> width and quality factor
 *   "what happens if I make the sphere bigger?" -> where the peak goes, calculated
 *   "how does the resonance move in water?"     -> the same, for another surrounding
 *
 *   NuWhy.read(sentence, help)  -> a question, a problem, or null (not this kind of question)
 *   await NuWhy.answer(question) -> { text, chips, show, work }      // work: for nu-sphere.js, "how did you get that?"
 *
 * Every number comes from the exact Mie calculation of the Atlas page (atlas-mie.js) with its
 * measured refractive indices. The names of the resonances (plasmon, Mie resonance, "not a
 * plasmon", anapole) are the labels of the Atlas files. Only the sentences about the cause are
 * written by hand; they are the usual textbook pictures (Bohren & Huffman 1983, ch. 4 and 12;
 * Kuznetsov et al. 2016, doi:10.1126/science.aag2472).
 *
 * Lengths in nm; wavelengths in vacuum.
 */
(() => {
  'use strict';
  const G = window.NuGoal;
  if (!G) return;
  const MODES = ['ED', 'MD', 'EQ', 'MQ', 'EO', 'MO'];

  // ------------------------------------------------------------------ The spectrum
  const partOf = (q, tag) => { const c = G.channel(tag); return q[c.list][c.j] || 0; };
  const tags = (q) => q.Q_sca_a.flatMap((_, j) => (j < 3 ? [MODES[2 * j], MODES[2 * j + 1]] : [`E${j + 1}`, `M${j + 1}`]));
  function strongest(q) {      // the multipoles at one wavelength, strongest first
    return tags(q).map((tag) => ({ tag, part: partOf(q, tag), share: partOf(q, tag) / q.Q_sca })).sort((a, b) => b.part - a.part);
  }
  // The top of a curve between three neighbouring points (a parabola through them).
  const vertex = (a, b, c) => { const bend = a - 2 * b + c; return bend ? (a - c) / (2 * bend) : 0; };

  // Peaks and dips of the total scattering that stand out by at least 2 % of its highest value.
  function features(d, radius) {
    const wl = d.n.map((_, i) => d.wavelength_nm.start + i * d.wavelength_nm.step), all = wl.map((w) => G.at(d, w, radius)), y = all.map((q) => q.Q_sca), top = Math.max(...y), found = [];
    for (let i = 1; i < y.length - 1; i++) {
      const sign = y[i] > y[i - 1] && y[i] >= y[i + 1] ? 1 : y[i] < y[i - 1] && y[i] <= y[i + 1] ? -1 : 0;
      if (!sign) continue;
      const side = (step) => {      // how far the curve falls (or rises) before it passes this point again
        let most = 0;
        for (let k = i + step; k >= 0 && k < y.length && sign * (y[i] - y[k]) >= 0; k += step) most = Math.max(most, sign * (y[i] - y[k]));
        return most;
      };
      if (Math.min(side(-1), side(1)) < 0.02 * top) continue;
      found.push({ kind: sign > 0 ? 'peak' : 'dip', wave: wl[i] + vertex(y[i - 1], y[i], y[i + 1]) * d.wavelength_nm.step, Q: y[i] });
    }
    return found;
  }

  // The peak of one multipole near a wavelength, or null when it left the range or has no peak there.
  function climb(q, wave, tag, reach, [lo, hi]) {
    const from = Math.max(lo, wave - reach), to = Math.min(hi, wave + reach), ws = [], ys = [];
    for (let w = from; w <= to; w += 0.5) { ws.push(w); ys.push(partOf(q(w), tag)); }
    const i = ys.indexOf(Math.max(...ys));
    return i > 0 && i < ys.length - 1 ? ws[i] + vertex(ys[i - 1], ys[i], ys[i + 1]) * 0.5 : null;
  }
  // Full width at half maximum of one multipole. Null when the curve does not fall to half on both sides.
  function edges(q, peak, tag, [lo, hi]) {
    const half = partOf(q(peak), tag) / 2;
    const side = (step) => { for (let w = peak; w >= lo && w <= hi; w += step) if (partOf(q(w), tag) <= half) return w; return null; };
    const a = side(-0.25), b = side(0.25);
    return a && b ? [a, b] : null;
  }
  const width = (...all) => { const e = edges(...all); return e && e[1] - e[0]; };

  // Follow one resonance while the sphere or its surrounding changes little by little.
  function follow(d, radius, wave, tag, { to = radius, medium = null }) {
    const range = G.range(d), steps = Math.max(1, medium ? 24 : 0, Math.ceil(Math.abs(to - radius))), path = [];
    let now = wave;
    for (let s = 1; s <= steps; s++) {
      const f = s / steps, r = radius + (to - radius) * f;
      now = climb((w) => G.at(d, w, r, medium && { other: medium, f }), now, tag, 14, range);
      if (now === null) return null;
      path.push(now);
    }
    return { wave: now, path };
  }

  // ------------------------------------------------------------------ Words
  const whole = (v) => String(Math.round(v)), digits = (v, n = 2) => String(Number(v.toPrecision(n)));
  const element = (d) => { const e = d.particle.split('_')[0]; return e.replace('O2', 'O₂'); };
  const sphereText = (d, radius) => `${element(d)} sphere, radius ${radius} nm, in ${d.medium}`;
  const metallic = (d) => /^(?:Au|Ag|Al)_/.test(d.particle);
  const a = (words) => `${/^[aeiou]/.test(words) ? 'an' : 'a'} ${words}`;

  // The label of the Atlas for this peak of this multipole, or ''.
  function label(d, radius, wave, tag) {
    const near = [...d.resonance, ...d.not_plasmon].filter((m) => m[1] === radius && m[2] === tag && Math.abs(m[0] - wave) < 0.01 * wave).sort((x, y) => Math.abs(x[0] - wave) - Math.abs(y[0] - wave))[0];
    return near ? d.label_names[near[3]] : '';
  }

  // What the light does inside. "name" is the label of the Atlas.
  function cause(d, radius, wave, tag, name) {
    const i = Math.min(d.n.length - 1, Math.max(0, Math.round((wave - d.wavelength_nm.start) / d.wavelength_nm.step))), n = d.n[i], fits = (2 * radius * n) / wave, depth = wave / (2 * Math.PI * d.k[i]);
    if (/not a plasmon/.test(name)) return 'The Atlas does not call this a plasmon: it follows the way this metal\'s refractive index changes with wavelength, not a clear swing of the free electrons.';
    if (/plasmon/.test(name)) {
      // How much of the position is the metal, and how much is the size? Compare with a tiny sphere.
      const tiny = tag === 'ED' && radius > 5 && features(d, 5).filter((f) => f.kind === 'peak').sort((x, y) => y.Q - x.Q)[0], away = tiny && wave - tiny.wave;
      return `It is a plasmon: the free electrons of the metal swing together${tag === 'ED' ? ', like an antenna' : ' in a pattern with more lobes'}.${!tiny ? '' : away > 4 ? ` In a tiny sphere (radius 5 nm) this peak is at ${whole(tiny.wave)} nm. In this larger one the light needs time to cross, and that moves it ${whole(away)} nm towards the red.` : ` A tiny sphere (radius 5 nm) has it at ${whole(tiny.wave)} nm, so here the metal sets the place, not the size.`}`;
    }
    if (/metallic/.test(name)) return 'Currents near the surface of the metal run in loops, so it answers like a small magnet. Metals do this only when the sphere is big enough.';
    if (!name) return 'The Atlas has no labelled resonance here, so I will not give it a name.';
    // Germanium at 500 nm: the light does not reach the other side, so nothing "fits" inside.
    if (depth < radius) return `The Atlas labels it as a resonance, but the material absorbs strongly here: inside, the field falls to 37 % within ${whole(depth)} nm, less than the radius. So the usual picture of a wave that fits into the sphere is a poor one.`;
    const first = G.higher(d, radius, tag, wave), higher = first ? ` The same sphere has another ${G.modeName(tag)} at ${whole(first)} nm, so this is a higher one, with more nodes inside.` : '';
    const inside = `The wavelength inside the material is ${whole(wave)} / ${digits(n, 3)} = ${whole(wave / n)} nm, and the diameter is ${whole(2 * radius)} nm: ${digits(fits, 2)} times that.`;
    if (tag === 'MD') return `The electric field runs in a loop inside the sphere, and a loop works like a small magnet. ${inside}${higher || (fits > 0.8 && fits < 1.25 ? ' About once is the usual size for the first magnetic dipole.' : '')}`;
    if (tag === 'ED') return `The charges inside swing up and down${first ? '' : ' together'}, like an antenna. ${inside}${higher}`;
    return `${tag[1] === 'Q' ? 'The field inside has a pattern with four lobes' : 'The field inside has a fine pattern with many lobes'}, and that needs more wavelengths in the same sphere than a dipole of the same kind. ${inside}${higher}`;
  }

  // ------------------------------------------------------------------ The answers
  const askFor = (q, what) => ({ label: what[0], say: what[1] + (q.named ? ` for a ${q.word} sphere in ${q.medium}, radius ${q.radius} nm` : '') });
  const next = (q, peak, more = []) => [...more, askFor(q, ['Make it bigger?', `What happens to the peak at ${whole(peak)} nm if the sphere is bigger`]),
    q.medium === 'air' ? askFor(q, ['Put it in water?', `How does the peak at ${whole(peak)} nm move in water`]) : null].filter(Boolean);

  function findPeak(d, q) {      // the peak or dip that the question is about
    const all = features(d, q.radius), kinds = all.filter((f) => (!q.kind || f.kind === q.kind) && (!q.tag || (f.kind === 'peak' && strongest(G.at(d, f.wave, q.radius))[0].tag === q.tag)));
    if (q.span) return { all, hit: kinds.filter((f) => f.wave >= q.span[0] && f.wave <= q.span[1]).sort((x, y) => (q.kind === 'dip' ? x.Q - y.Q : y.Q - x.Q))[0] || null };
    if (q.wave) {
      const near = kinds.map((f) => ({ ...f, off: Math.abs(f.wave - q.wave) })).sort((x, y) => x.off - y.off)[0];
      return { all, hit: near && near.off <= Math.max(10, 0.025 * q.wave) ? near : null, closest: near };
    }
    return { all, hit: kinds.filter((f) => f.kind === (q.kind || 'peak')).sort((x, y) => (q.kind === 'dip' ? x.Q - y.Q : y.Q - x.Q))[0] || null };
  }
  const mix = (list) => { const [one, two] = list; return `${G.modeName(one.tag)} ${G.percent(one.share)} %${two && two.share >= 0.05 ? `, ${G.modeName(two.tag)} ${G.percent(two.share)} %` : ''}`; };

  function explainPeak(d, q, hit) {
    const parts = strongest(G.at(d, hit.wave, q.radius)), main = parts[0], at = (w) => G.at(d, w, q.radius);
    const own = climb(at, hit.wave, main.tag, 25, G.range(d)) ?? hit.wave, name = label(d, q.radius, own, main.tag);
    const shared = (main.share < 0.5 ? ' No single one leads: this peak is a sum.' : '') + (Math.abs(own - hit.wave) > 3 ? ` On its own the ${G.modeName(main.tag)} peaks at ${whole(own)} nm; the others shift the total.` : '');
    const wide = width(at, own, main.tag, G.range(d)), there = at(own), lost = 1 - there.Q_sca / there.Q_ext;      // the absorbed part of the light that is taken out
    const how = q.ask === 'width' ? ` The ${G.modeName(main.tag)} is ${wide ? `${digits(wide, 3)} nm wide at half its height, so its quality factor is about ${whole(own)} / ${digits(wide, 3)} = ${digits(own / wide)}. ${own / wide < 12 ? (lost > 0.5 ? 'That is low: the material absorbs most of the energy within a few swings.' : 'That is low: the light leaves again after a few swings.') : 'The narrower the line, the longer the light stays.'}` : 'too broad to give a width: it does not fall to half its height on both sides.'}` : ` ${cause(d, q.radius, own, main.tag, name)}`;
    const others = features(d, q.radius).filter((f) => f.kind === 'peak' && Math.abs(f.wave - hit.wave) > 5).sort((x, y) => y.Q - x.Q)[0];
    return {
      wave: hit.wave, work: { ask: q.ask === 'width' ? 'width' : 'why', wave: hit.wave, own, tag: main.tag },
      text: `${sphereText(d, q.radius)}, peak at ${whole(hit.wave)} nm: ${mix(parts)} of the scattering.${shared}${how}`,
      chips: next(q, hit.wave, others && q.ask !== 'width' ? [askFor(q, [`And at ${whole(others.wave)} nm?`, `Why is there a peak at ${whole(others.wave)} nm`])] : q.ask === 'width' ? [askFor(q, ['Why is it there?', `Why is there a peak at ${whole(hit.wave)} nm`])] : []),
    };
  }

  function explainDip(d, q, hit, all) {
    const here = G.at(d, hit.wave, q.radius), parts = strongest(here), left = all.filter((f) => f.kind === 'peak' && f.wave < hit.wave).at(-1), right = all.find((f) => f.kind === 'peak' && f.wave > hit.wave);
    const anapole = d.anapole.find((m) => m[1] === q.radius && Math.abs(m[0] - hit.wave) < 0.02 * hit.wave), silent = anapole && partOf(G.at(d, anapole[0], q.radius), 'ED') / G.at(d, anapole[0], q.radius).Q_sca;
    const between = left && right ? ` It lies between the peaks at ${whole(left.wave)} nm (${digits(left.Q)}) and ${whole(right.wave)} nm (${digits(right.Q)}).` : '';
    const quiet = ![...d.resonance, ...d.not_plasmon].some((m) => m[1] === q.radius && Math.abs(m[0] - hit.wave) < 0.02 * hit.wave);
    return {
      work: { ask: 'dip', wave: hit.wave, tag: parts[0].tag, ...(anapole && { anapole: anapole[0] }) },
      text: `${sphereText(d, q.radius)}, dip at ${whole(hit.wave)} nm: Q_sca = ${digits(hit.Q)}.${between}${anapole ? ` The Atlas marks an electric anapole at ${whole(anapole[0])} nm: the electric dipole nearly cancels itself there and gives ${G.percent(silent)} % of the scattering.` : quiet ? ' The Atlas lists no resonance there, only the slopes of the neighbours.' : ''} What is left: ${mix(parts)}.`,
      chips: [left, right].filter(Boolean).map((f) => askFor(q, [`Peak at ${whole(f.wave)} nm?`, `Why is there a peak at ${whole(f.wave)} nm`])),
    };
  }

  function overview(d, q) {
    const peaks = features(d, q.radius).filter((f) => f.kind === 'peak').sort((x, y) => y.Q - x.Q), most = peaks.slice(0, 4).sort((x, y) => y.wave - x.wave);
    if (!peaks.length) return noPeak(d, q);
    const orders = most.map((f) => G.channel(strongest(G.at(d, f.wave, q.radius))[0].tag).j), rising = !metallic(d) && orders.at(-1) > orders[0] && orders.every((o, i) => !i || o >= orders[i - 1]);      // say it only when it is true here
    const line = (f) => { const top = strongest(G.at(d, f.wave, q.radius))[0]; return `${whole(f.wave)} nm, ${top.share < 0.5 ? 'mostly ' : ''}${G.modeName(top.tag)} (${G.percent(top.share)} %)`; };
    return {
      work: { ask: 'spectrum', wave: peaks[0].wave },
      text: `${sphereText(d, q.radius)}. ${peaks.length === 1 ? 'One peak' : `${peaks.length} peaks${peaks.length > 4 ? ', the 4 highest' : ''}`}${peaks.length > 1 ? ', from long to short wavelengths' : ''}: ${most.map(line).join('; ')}.${rising ? ' Simple patterns fit first; finer ones need shorter wavelengths.' : ''} ${peaks.length > 1 ? 'The percentages are shares' : 'The percentage is its share'} of the scattering at that peak.`,
      chips: most.slice(0, 3).map((f) => askFor(q, [`Why at ${whole(f.wave)} nm?`, `Why is there a peak at ${whole(f.wave)} nm`])),
    };
  }
  function noPeak(d, q) {
    const [lo, hi] = G.range(d), small = Math.PI * 2 * q.radius * d.n_medium[0] / lo < 1;
    return { work: { ask: 'spectrum' }, text: `${sphereText(d, q.radius)}: no clear peak between ${whole(lo)} and ${whole(hi)} nm.${small ? ' The sphere is small compared with the wavelength, so it mostly just scatters more towards the blue.' : ''}`, chips: [askFor(q, ['Make it bigger?', 'What happens if the sphere is bigger'])] };
  }

  async function change(d, q) {
    const { hit, closest } = findPeak(d, { ...q, kind: 'peak' });
    const other = q.toMedium ? await G.block(`${d.particle}__${q.toMedium}`) : null, to = q.toRadius ?? q.radius;
    const show = { radius: to, medium: q.toMedium || q.medium };
    if (!hit && q.wave) return missing(d, q, closest);
    if (!hit) {      // nothing to follow: say what the new sphere does
      const fresh = other || d, peak = findPeak(fresh, { radius: to, medium: show.medium }).hit;
      return { show, text: `${sphereText(d, q.radius)}, has no clear peak to follow. ${sphereText(fresh, to)}, ${peak ? `has its strongest one at ${whole(peak.wave)} nm: ${mix(strongest(G.at(fresh, peak.wave, to)))}.` : 'has none either.'}`, chips: [] };
    }
    const main = strongest(G.at(d, hit.wave, q.radius))[0], before = climb((w) => G.at(d, w, q.radius), hit.wave, main.tag, 25, G.range(d)) ?? hit.wave;
    const moved = follow(d, q.radius, before, main.tag, { to, medium: other }), after = other || d, mode = G.modeName(main.tag);
    const start = `${sphereText(d, q.radius)}: the ${mode} peaks at ${whole(before)} nm.`, both = q.toMedium && to !== q.radius, change = both ? `With radius ${to} nm and in ${q.toMedium}` : q.toMedium ? `In ${q.toMedium}` : `With radius ${to} nm`;
    if (!moved) return { show, text: `${start} ${change} I lose it: it leaves the data (${G.range(d).map(whole).join(' to ')} nm) or melts into the background.`, chips: [] };
    const shift = moved.wave - before, w0 = width((w) => G.at(d, w, q.radius), before, main.tag, G.range(d)), w1 = width((w) => G.at(after, w, to), moved.wave, main.tag, G.range(after));
    const goes = Math.abs(shift) < 1 ? 'it hardly moves' : `it goes to ${whole(moved.wave)} nm, ${Math.abs(Math.round(moved.wave) - Math.round(before))} nm towards the ${shift > 0 ? 'red' : 'blue'}`;
    const wider = w0 && w1 ? ` Its width goes from ${whole(w0)} to ${whole(w1)} nm.` : '', broader = w0 && w1 && w1 > w0 * 1.05;
    let reason = '';
    if (both) reason = '';      // two changes at once: numbers, no single cause
    else if (q.toMedium) {
      const i = Math.round((before - d.wavelength_nm.start) / d.wavelength_nm.step), n = d.n[i], c0 = n / d.n_medium[i], c1 = n / after.n_medium[i];
      if (!metallic(d) && broader && c1 < c0) reason = ` The index contrast falls from ${digits(c0)} to ${digits(c1)}, so the sphere holds the light less well.`;
      else if (!metallic(d) && w0 && w1 && w1 < w0 * 0.95 && c1 > c0) reason = ` The index contrast rises from ${digits(c0)} to ${digits(c1)}, so the sphere holds the light better.`;
      else if (metallic(d) && shift > 1) reason = ' The surrounding weakens the pull that brings the electrons back, so they swing more slowly.';
    } else if (Math.sign(shift) === Math.sign(to - q.radius) && Math.abs(shift) >= 1) {
      reason = metallic(d) ? ` That is ${digits(shift / (to - q.radius))} nm per nm of radius: in a larger metal sphere the light needs time to cross, and the swing slows down.` : ` That is ${digits(shift / (to - q.radius))} nm per nm of radius: the same pattern needs a longer wavelength in a larger sphere.`;
      if (to < q.radius) reason = ` That is ${digits(shift / (to - q.radius))} nm per nm of radius: the same pattern fits a shorter wavelength in a smaller sphere.`;
    }
    const faded = label(d, q.radius, before, main.tag) && !label(after, to, moved.wave, main.tag) ? ' It is weak there: the Atlas no longer lists it as a resonance.' : '';
    return { show, wave: moved.wave, work: { ask: 'change', from: before, to: moved.wave, tag: main.tag, ...(to !== q.radius && { toRadius: to }), ...(q.toMedium && { toMedium: q.toMedium }) }, text: `${start} ${change} ${goes}.${wider}${reason}${faded}`, chips: [] };
  }

  function missing(d, q, closest) {
    // The total may have no peak there, while one multipole does.
    const hidden = [...d.resonance, ...d.not_plasmon].filter((m) => m[1] === q.radius && Math.abs(m[0] - q.wave) <= Math.max(10, 0.025 * q.wave)).sort((x, y) => Math.abs(x[0] - q.wave) - Math.abs(y[0] - q.wave))[0];
    const what = q.kind || 'peak', near = closest ? ` The nearest one is at ${whole(closest.wave)} nm.` : '';
    if (hidden && what === 'peak') {
      const share = partOf(G.at(d, hidden[0], q.radius), hidden[2]) / G.at(d, hidden[0], q.radius).Q_sca;
      return { work: { ask: 'why', wave: hidden[0], own: hidden[0], tag: hidden[2] }, text: `${sphereText(d, q.radius)}: the total scattering has no peak of its own at ${whole(q.wave)} nm, but ${a(G.modeName(hidden[2]))} peaks at ${whole(hidden[0])} nm. It gives ${G.percent(share)} % of the scattering there and hides under the others.${near}`, chips: closest ? [askFor(q, [`Why at ${whole(closest.wave)} nm?`, `Why is there a ${what} at ${whole(closest.wave)} nm`])] : [] };
    }
    return { work: { ask: 'spectrum' }, text: `${sphereText(d, q.radius)}: I see no ${what} at ${whole(q.wave)} nm.${near}`, chips: closest ? [askFor(q, [`Why at ${whole(closest.wave)} nm?`, `Why is there a ${what} at ${whole(closest.wave)} nm`])] : [] };
  }

  async function answer(q) {
    const told = await explain(q);
    return told.work ? { ...told, work: { kind: 'sphere', block: q.block, medium: q.medium, radius: q.radius, ...told.work } } : told;
  }
  async function explain(q) {
    await G.ready();
    const d = await G.block(`${q.block}__${q.medium}`), [lo, hi] = G.range(d);
    if (q.wave && (q.wave < lo || q.wave > hi)) return { text: `My data for ${element(d)} go from ${whole(lo)} to ${whole(hi)} nm, so I cannot see ${whole(q.wave)} nm.`, chips: [] };
    if (q.ask === 'change') return change(d, q);
    if (q.ask === 'spectrum') return overview(d, q);
    const { all, hit, closest } = findPeak(d, q);
    if (!hit && q.tag) return { text: `${sphereText(d, q.radius)}: there is no peak here where the ${G.modeName(q.tag)} leads.`, chips: [] };
    if (!hit && q.span) return { text: `${sphereText(d, q.radius)}: I see no ${q.kind || 'peak or dip'} between ${whole(q.span[0])} and ${whole(q.span[1])} nm.`, chips: [] };
    if (!hit) return q.wave ? missing(d, q, closest) : q.kind === 'dip' ? { text: `${sphereText(d, q.radius)}: I see no clear dip.`, chips: [] } : noPeak(d, q);
    return hit.kind === 'dip' ? explainDip(d, q, hit, all) : explainPeak(d, q, hit);
  }

  // ------------------------------------------------------------------ Reading the sentence
  /*
   * help.shown      the sphere on the page: { material: 'Si_Green2008', medium, radius }, or null
   * help.materials  materials of the Atlas in the sentence; help.strange: another one, or ''
   * help.block      'si' -> 'Si_Green2008'; help.word: 'si' -> 'silicon'
   */
  // Every word must be known, or the question is about something else: "the peak in the solar spectrum",
  // "why does hydrogen have a line at 656 nm?" Absorption is not known on purpose: this explains scattering.
  const KNOWN = new RegExp(`^(?:why|what|how|where|when|which|if|explain|does|do|did|is|are|was|were|be|will|would|can|there|here|this|that|these|those|the|a|an|its?|them|one|ones|of|at|in|into|on|onto|to|from|by|for|with|without|and|or|as|than|so|such|very|really|just|see|seen|physical|red|blue|redshifted|blueshifted|shifted|little|towards?|only|near|around|about|between|now|then|instead|same|again|exactly|please|me|i|we|nu|have|has|had|having|get|gets|got|no|not|come|comes|sit|sits|appear|appears|happen|happens|change|changes|changed|move|moves|shift|shifts|depend|depends|go|goes|behave|behaves|affect|affects|effect|cause|causes|make|makes|made|give|gives|put|set|use|look|looks|mean|means|show|shows|tell|increase|increases|increasing|decrease|decreases|decreasing|grow|grows|growing|shrink|shrinks|reduce|reduced|more|less|bigger|larger|smaller|big|small|large|size|sizes|radius|diameter|r|d|double|doubled|twice|triple|half|halve|times|percent|peaks?|peaking|resonances?|resonates?|resonating|resonant|maxim(?:um|a)|bumps?|spikes?|dips?|minim(?:um|a)|valleys?|holes?|drops?|zero|low|weak|strong|strongest|highest|main|high|higher|tall|spectrum|spectra|curves?|graph|plot|chart|scatter|scatters|scattered|scattering|light|wavelengths?|many|much|two|three|several|narrow|sharp|broad|wide|width|linewidth|fwhm|q|factor|quality|electric|magnetic|dipoles?|quadrupoles?|octupoles?|multipoles?|modes?|plasmons?|(?:nano)?(?:spheres?|particles?|balls?)|atlas|air|water|silica|medium|surrounding|titanium|dioxide|gallium|phosphide|silicon|titania|gold|silver|alumini?um|germanium|si|tio2|au|ag|al|ge|gap|=|[\\d.]+|[\\d.]*(?:%|x|nm|um|ev|thz|nanomet(?:er|re)s?|microns?|micromet(?:er|re)s?))$`);
  const known = (t) => t.split(/[\s,:;()?!-]+/).filter(Boolean).every((w) => KNOWN.test(w));

  const N = '(\\d+(?:\\.\\d+)?)', UNIT = '(nm|nanomet(?:er|re)s?|um|microns?|micromet(?:er|re)s?)', LENGTH = `${N}\\s*${UNIT}?`;
  const nm = (value, unit) => Number(value) * (/^(?:u|mi)/.test(unit || '') ? 1000 : 1);
  const FEATURE = '(?:peaks?|(?:magnetic|electric) (?:di|quadru|octu)pole|resonances?|resonates?|maxim(?:um|a)|bumps?|spikes?|dips?|minim(?:um|a)|valleys?|holes?|spectrum|spectra|curves?|graph|plot|chart|scattering)';

  function read(input, help) {
    // The same question in other words.
    let t = input.replace(/^(?:and )?what (?:would|will) happen\b/, 'what happens').replace(/^what if (?!.*\d)/, 'what happens if ').replace(/^and (?=(?:in|into) (?:air|water|silica)$)/, 'what happens ').replace(/^and (?=at \d)/, 'why is there a peak ')
      .replace(/^(?:(?:help me (?:to )?)?understand|i (?:dont|do not|cant|cannot) (?:understand|get)) /, 'explain ').replace(/^is (?=the (?:peak|dip|resonance) (?:at|near|around) \d)/, 'why is ')
      .replace(/^(?:what|which) (?:kind|type|sort|mode)(?: of (?:a )?(?:mode|resonance|peak))? is (?:(?:the )?(?:peak|resonance) )?(?=(?:at|near|around) \d)/, 'why is there a peak ').replace(/^what (?:physical )?(?:effect|mechanism|physics) (?=(?:causes|makes|gives)\b)/, 'what ');
    if (/\b(?:coatings?|mirrors?|layers?|films?|reflect\w*|papers?|thesis|article|cylinders?|pillars?|dis[ck]s?|cubes?|box(?:es)?|arrays?|rings?|you|your)\b/.test(t)) return null;
    const about = new RegExp(`\\b${FEATURE}\\b`).test(t), sphere = /\b(?:nano)?(?:spheres?|particles?|balls?)\b/.test(t);
    const short = help.shown && /^what (?:happens|changes) (?:(?:if|when) (?:it|i)\b.*)?\b(?:(?:in|into|to|under) (?:air|water|silica)|bigger|larger|smaller)$|^(?:what|how)\b.*\b(?:happens?|changes?)\b.*\b(?:radius|diameter)\b/.test(t);      // "what happens in water?"
    if (!about && !sphere && !short) return null;
    if (!known(t.replace(/\bn[- ]?bk7\b|\bcopper\b|\bglass\b|\bplatinum\b/g, ' '))) return null;      // those get an honest "no data" below

    const grow = /\b(?:bigger|larger|increas\w*|grow\w*|size|radius|diameter|twice|doubled?|triple|half|halve)\b/.test(t), shrink = /\b(?:smaller|reduc\w*|decreas\w*|shrink\w*)\b/.test(t), around = t.match(/\b(?:in|into|to|under|inside)\s+(air|water|silica)\b/g) || [];
    const turns = /\b(?:what|how|why|where|does|do|will|would)\b.*\b(?:happens?|changes?|moves?|shifts?|depends?|goes|go|behaves?|affects?|effect|drops?)\b/.test(t) && !/\bwhy (?:does|do) (?:the )?scattering drop\b/.test(t);
    const why = /\bwhy\b|\bexplain\b|\bwhat (?:causes?|makes?|gives?)\b|\bwhere (?:does|do)\b.*\bcome from\b|\bwhat (?:does|do) (?:this|the|that|these)\b.*\b(?:mean|show|tell)|\bwhat (?:is|are) (?:this|that|these|those)\b|\bwhat is the\b.*\b(?:peak|dip|resonance)\b.*\b(?:at|near|around) \d/.test(t);
    const narrow = /\b(?:how (?:narrow|wide|broad|sharp)|width|linewidth|fwhm|q[- ]?factor|quality factor|narrow|sharp|broad)\b/.test(t);
    const moves = turns && (grow || shrink || around.length > 0);
    if (!moves && !(about && (why || narrow))) return null;
    // "why do resonances happen" is a general question: nu-knowledge.js knows that one.
    if (!moves && !/\d/.test(t) && !/\b(?:this|that|the|these|those|there|its?|two|three|many|so)\b/.test(t)) return null;

    // Which sphere: the one in the sentence, or the one on the page.
    const q = {};
    const take = (pattern, use) => { const m = t.match(new RegExp(pattern)); if (m) { use(m); t = t.replace(m[0], ' '); } return Boolean(m); };
    const half = (word, value) => (/^d/.test(word) ? value / 2 : value);
    let said = null, from = null, step = 0;
    // "the radius is 20 nm bigger" and "increase the radius by 20 nm" are steps, not sizes.
    take(`(radius|diameter)\\b[a-z ]*?${LENGTH}\\s+(bigger|larger|more|smaller|less)\\b`, (m) => { step = half(m[1], nm(m[2], m[3])) * (/^[sl]e?[ms]/.test(m[4]) ? -1 : 1); })
      || take(`\\b(increas|grow|decreas|shrink|reduc)[a-z]*\\b[a-z ]*?\\b(radius|diameter)\\b[a-z ]*?\\bby ${LENGTH}`, (m) => { step = half(m[2], nm(m[3], m[4])) * (/^[dsr]/.test(m[1]) ? -1 : 1); })
      || take(`\\b(radius|diameter)\\b[a-z ]*?\\b(increas|grow|decreas|shrink)[a-z]* by ${LENGTH}`, (m) => { step = half(m[1], nm(m[3], m[4])) * (/^[ds]/.test(m[2]) ? -1 : 1); });
    if (!step && new RegExp(`${LENGTH}\\s+(?:bigger|larger|more|smaller|less)\\b|\\bby ${LENGTH}`).test(t)) return null;      // radius or diameter? not said
    take(`(radius|diameter)\\b[a-z ]*?\\bfrom ${LENGTH}\\s*to ${LENGTH}`, (m) => { from = half(m[1], nm(m[2], m[3] || m[5])); said = half(m[1], nm(m[4], m[5])); }) || take(`\\b(radius|diameter|r|d)\\s*(?:is|of|to|=|:|becomes|was)?\\s*(?:to )?${LENGTH}`, (m) => { said = half(m[1], nm(m[2], m[3])); }) || take(`${N}\\s*${UNIT}\\s*(?:in )?(radius|diameter)`, (m) => { said = half(m[3], nm(m[1], m[2])); });
    const list = help.materials(t), named = list.length > 0;
    if (!named && help.strange(t)) return { problem: 'goalMaterial' };
    if (!named && !help.shown) return null;      // no sphere on this page, none in the sentence
    if (list.length > 1) return null;
    // "for a silicon sphere in water, radius 80 nm" says what it is now. "what happens in water" says where it goes.
    if (/\bno (?:peak|dip|resonance)\b/.test(t)) t = t.replace(/\bno\b/, 'a');
    const now = t.match(/\bfor an? .*?\bin (air|water|silica)\b/);
    if (now) t = t.replace(now[0], ' ');
    const goal = (t.match(/\b(?:in|into|to|under|inside)\s+(air|water|silica)\b(?!.*\b(?:in|into|to|under|inside)\s+(?:air|water|silica)\b)/) || [])[1];
    q.block = named ? help.block(list[0]) : help.shown.material;
    q.medium = now?.[1] || (named && !moves && goal) || (named ? 'air' : help.shown.medium);
    const loose = said === null && G.looseSize(t);
    if (loose) return { problem: 'whichSize', size: loose };
    if (/\b(?:air|water|silica|glass)\s+(?:nano)?(?:sphere|particle|ball)/.test(t)) return { problem: 'goalMaterial' };
    const relative = /\b(?:bigger|larger|increas\w*|grow\w*|smaller|decreas\w*|shrink\w*|reduc\w*|twice|doubled?|triple|half|halve)\b/.test(t) || step || goal;
    q.radius = Math.round(from !== null ? from : said !== null && (named || !moves) && (relative || !moves) ? said : help.shown?.radius ?? NaN);
    if (named) { q.named = true; q.word = help.word(list[0]); }
    if (!(q.radius >= 5 && q.radius <= 300)) return named || said ? { problem: 'whySize' } : null;

    const factor = t.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)/), times = t.match(/\b(\d+(?:\.\d+)?)\s*(?:x|times)\b/);
    if (/\bbetween\b/.test(t)) { const two = G.wavesIn(t); if (two.length === 2) { q.span = two.sort((x, y) => x - y); t = t.replace(/\bbetween\b.*?\d.*?\d+(?:\.\d+)?\s*[a-z]*/, ' '); } }
    const waves = G.wavesIn(t);
    if (!waves.length) { const bare = t.match(/\b(?:at|near|around|peak|dip)\s+(\d{3,4})\b/); if (bare) waves.push(Number(bare[1])); }
    if (waves.length > 1) return { problem: 'whyOne' };
    if (waves.length) q.wave = waves[0];
    // "Why is the electric dipole so broad?" is about that one, not about the strongest peak.
    const pole = t.match(/\b(electric|magnetic) (di|quadru|octu)pole\b/);
    if (pole && !q.wave && !q.span) q.tag = pole[1][0].toUpperCase() + { di: 'D', quadru: 'Q', octu: 'O' }[pole[2]];
    if (/\b(?:dips?|minim(?:um|a)|valleys?|holes?)\b/.test(t)) q.kind = 'dip';
    else if (/\b(?:peaks?|resonances?|maxim(?:um|a)|bumps?|spikes?)\b/.test(t)) q.kind = 'peak';

    if (moves) {
      q.ask = 'change';
      if (goal && goal !== q.medium) q.toMedium = goal;
      const more = /\b(?:bigger|larger|big|increas\w*|grow\w*)\b/.test(t), twice = /\b(?:doubled?|twice)\b/.test(t) ? 2 : /\btriple\b/.test(t) ? 3 : /\b(?:half|halve)\b/.test(t) ? 0.5 : times ? Number(times[1]) : 0;
      const scaled = factor ? 1 + (shrink ? -1 : 1) * Number(factor[1]) / 100 : twice ? (shrink && twice > 1 ? 1 / twice : twice) : shrink ? 0.8 : more || !goal ? 1.2 : 1;      // without a number: 20 %
      const target = step ? q.radius + step : said !== null && said !== q.radius ? said : q.radius * scaled;
      if (Math.round(target) !== q.radius) {
        const free = !step && !factor && !twice && (said === null || said === q.radius);      // only "bigger": as far as the Atlas goes
        q.toRadius = Math.round(free ? Math.min(300, Math.max(5, target)) : target);
        if (q.toRadius < 5 || q.toRadius > 300 || q.toRadius === q.radius) return { problem: 'whySize' };
      }
      if (!q.toMedium && !q.toRadius) return { problem: 'whySame' };
      return { question: q };
    }
    q.ask = narrow ? 'width' : !q.wave && ((/\b(?:spectrum|spectra|curves?|graph|plot|chart)\b/.test(t) && !/\b(?:peak|dip|resonance|bump|spike|valley|hole|minimum|maximum)\b/.test(t)) || /\b(?:peaks|resonances|dips|two|three|many)\b/.test(t)) ? 'spectrum' : 'why';
    return { question: q };
  }

  window.NuWhy = { read, answer, features, findPeak, strongest, partOf, climb, edges, follow, label, element, metallic };      // from findPeak on: for nu-sphere.js
})();
