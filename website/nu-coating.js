/*
 * One request, several steps: design a coating, test it against fabrication errors, improve it if it is weak.
 *
 *   "design a mirror for 500 to 600 nm, test it against thickness errors, and improve it if it is weak"
 *
 *   NuCoating.read(sentence, help)     -> a plan, a problem, or null (not this kind of request)
 *   await NuCoating.run(plan, tools)   -> { lines, passed, ... }: what happened in each step
 *
 * All calculations are those of the Coatings page (coating-engine.js, through the page's own buttons), so the page
 * shows the same design and the same test at the end.
 *
 * What keeps the answer honest:
 *   - One limit for the whole job. The page suggests a mirror's limit from the design itself, so every mirror would pass
 *     its own limit. Here a mirror needs R of at least 99 % everywhere in the band, if the visitor gives no limit.
 *   - "Weak" means: fewer than 90 % of the simulated coatings meet the limit, if the visitor gives no other share.
 *   - The last number comes from 1000 new random runs, which no step of the search has used.
 *
 * Limits: three kinds of random error (each layer, whole run, index), each normal. No stress, roughness, drift during the
 * run, or doubt about the tabulated index. Lengths in nm; reflectances and shares from 0 to 1.
 */
(() => {
  'use strict';
  const BASES = { FusedSilica: 'fused silica', Sapphire: 'sapphire', Si: 'silicon', CaF2: 'CaF2', NBK7: 'glass' };
  const TARGET = 0.9, MIRROR = 0.99;
  const START = { ar: 4, hr: 8, split: 6, filter: 24 };    // layers of the first try, if the visitor gives no number
  const STEP = { ar: 2, hr: 4, split: 2, filter: 8 };      // layers added when new thicknesses are not enough
  const MOST = 40, TIME = 60e3;                            // no more layers, and no new design after this many ms
  const FRESH = { samples: 1000, seed: 20261225 };
  const LADDER = [0.9, 0.95, 0.98, 0.99, 0.995, 0.998, 0.999], LOW = [0.02, 0.01, 0.005, 0.003, 0.002, 0.001];
  const NAME = { ar: 'an anti-reflection coating', hr: 'a mirror', split: 'a beam splitter', filter: 'an edge filter' };

  // ------------------------------------------------------------------ The reader
  const ERRORS = '(?:errors?|tolerances?|variations?|deviations?)', KINDS = '(?:(?:random|layer|thickness|coating|fabrication|deposition|manufacturing|production) )*';
  const COUNTS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, twenty: 20 }, COUNT = `(\\d{1,3}|${Object.keys(COUNTS).join('|')})`;

  // What each "3 %" in the sentence means: the error of each layer or of the whole run, the share of coatings that must pass, or the limit.
  function percents(t) {
    const list = [];
    for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|percent\b)/g)) {
      const before = t.slice(Math.max(0, m.index - 45), m.index), after = t.slice(m.index + m[0].length, m.index + m[0].length + 45);
      const kind = new RegExp(`^ ?(?:whole |coating )?(?:run|batch|calibration|tooling)(?:[- ]to[- ](?:run|batch))? (?:thickness )?${ERRORS}\\b`).test(after) ? 'run'
        : new RegExp(`^ ?(?:of )?${KINDS}(?:${ERRORS}|thickness)\\b`).test(after) || new RegExp(`\\b${ERRORS}(?: (?:in|on) (?:the |each |every )?(?:thickness(?:es)?|layers?))?(?: (?:of|up to|at|is|about|around|=))*\\s*$`).test(before) ? 'spread'
        : /^ ?(?:of (?:the |all |my |them)*(?:\w+ )?(?:runs?|coatings?|samples?|parts?|pieces?|batches|cases|time)\b|of (?:the |all |my )?them\b|yield\b|(?:should |must |to )?pass)/.test(after) || /\byield (?:of |above |over |at least )*$/.test(before) ? 'target'
        : /(?:at least|at most|above|over|below|under|less than|more than|minimum|maximum|max|min|better than|up to|reflect\w*|reflectance|transmi\w+|with|of|≥|≤|>|<|=)\s*$/.test(before) || /^ ?(?:max\w*|min\w*|reflect\w*|mirror|average|mean|everywhere|or (?:more|better|less|higher|lower)|transmi\w+)/.test(after) ? 'limit' : 'unknown';
      // "never below 99 %" asks for more, not for less
      const no = /\b(?:not|no|never|nowhere|dont|doesnt|cannot|cant|without)\b(?: \w+){0,2}\s+(?:below|under|less than|above|over|more than)\s*$/.test(before);
      const down = /(?:at most|below|under|less than|maximum|max|up to|≤|<)\s*$/.test(before) || /^ ?(?:or (?:less|lower)|max)/.test(after), up = /(?:at least|above|over|more than|minimum|min|better than|≥|>)\s*$/.test(before) || /^ ?(?:or (?:more|better|higher)|min)/.test(after);
      list.push({ kind, value: Number(m[1]) / 100, text: m[0], less: no ? up : down, more: no ? down : up, through: /transmi\w+(?: \w+){0,2}\s*$/.test(before) || /^ ?transmi/.test(after) });
    }
    return list;
  }

  // help.design(sentence): the ordinary reader of nu-tools.js, for the design part. help.here: on the Coatings page.
  function read(t, help) {
    if (help.question || /\b(?:spheres?|cylinders?|pillars?|studio|atlas|thesis|papers?|article)\b/.test(t)) return null;
    const all = percents(t), errs = new RegExp(`\\b(?:${ERRORS}|yield)\\b`).test(t) || all.some((p) => p.kind === 'target'), robust = /\b(?:robust|surviv\w*|tolerant|withstands?|withstanding|for (?:the )?(?:best |high(?:est)? )?yield)\b/.test(t);
    const checks = /\b(?:test|check|try|simulate|verify|stress[- ]?test)\b/.test(t) && (errs || /\b(?:test|check|try|simulate|verify) (?:it|this|that|the (?:coating|design|mirror|filter|splitter))\b|\b(?:test|check|try|simulate|verify),? (?:and|then|and then) \w+ (?:it|this|that|the (?:coating|design))\b/.test(t));
    const improve = /\b(?:improve|refine|optimi[sz]e|fix|redesign|repair|strengthen|correct|make it (?:better|stronger))\b/.test(t);
    const test = checks || errs;
    if (!test && !robust && !improve) return null;

    const splits = /\bsplit/.test(t);
    if (splits) {      // "a 30 % beam splitter": the share it reflects
      const other = all.filter((p) => p.kind === 'unknown' || p.kind === 'limit');
      if (other.length && /\b\d{1,2}\s*[/:]\s*\d{1,2}\b/.test(t)) return { problem: 'jobLimitFilter' };
      for (const p of other) p.kind = 'share';
    }
    const of = (kind) => all.filter((p) => p.kind === kind);
    // The design part: the same sentence without the errors, the test and the improvement.
    let d = t; for (const p of all) if (p.kind !== 'unknown' && p.kind !== 'share') d = d.replace(p.text, ' ');
    d = d.replace(new RegExp(`\\b(?:${ERRORS}|yield|robust|refine|improve|optimi[sz]e|surviv\\w*)\\b`, 'g'), ' ').replace(/\s+/g, ' ').trim();
    const asked = help.design(d), a = asked?.actions?.[0]?.do === 'coating_design' ? asked.actions[0] : null;
    if (/\b(?:do not|dont|without|no|no need to|not|never)\s+(?:\w+ )?(?:test\w*|check\w*|improv\w*|errors?)/.test(t)) return a ? { plain: asked } : null;
    if (a?.goal === 'bandpass') return { plain: asked };
    if (!a && asked?.topic === 'whichCoating') return { which: asked.values };
    const makes = /\b(?:design|make|build|create|give|want|need|get|calculate)\b/.test(t);
    if (a ? !(test || robust || (improve && makes)) : !(help.here && (robust || test) && (improve || robust) && /\b(?:it|this|that|coating|design|mirror|filter|splitter|layers|stack)\b/.test(t))) return null;

    const plan = { improve: improve || robust || of('target').length > 0, always: (improve || (robust && !a)) && !/\b(?:if|when|until|unless|in case)\b/.test(t) };
    if (new RegExp(`\\d\\s*(?:nm|angstroms?) (?:of )?${KINDS}${ERRORS}|${ERRORS} (?:of |up to )?\\d+(?:\\.\\d+)?\\s*(?:nm|angstroms?)\\b`).test(t)) return { problem: 'jobNm' };
    if (all.some((p) => p.kind === 'unknown') || ['spread', 'run', 'target', 'limit', 'share'].some((k) => of(k).length > 1)) return { problem: 'jobPercent' };
    const [spread] = of('spread'), [whole] = of('run'), [target] = of('target'), [limit] = of('limit'), kind = a?.goal || help.goal;
    if (spread) { if (!(spread.value > 0 && spread.value <= 0.2)) return { problem: 'jobErrors' }; plan.spread = spread.value; }
    if (whole) { if (!(whole.value > 0 && whole.value <= 0.2)) return { problem: 'jobErrors' }; plan.run = whole.value; }
    if (target) { if (!(target.value >= 0.05 && target.value <= 1)) return { problem: 'jobPercent' }; plan.target = target.value; }
    if (limit) {
      if (kind !== 'ar' && kind !== 'hr') return { problem: 'jobLimitFilter' };
      if (limit.through || (kind === 'hr' ? limit.less : limit.more) || !(limit.value > 0 && limit.value < 1)) return { problem: 'jobLimit' };
      plan.limit = { value: limit.value, mean: /\b(?:mean|average|on average)\b/.test(t) };
    }
    if (a) {
      const most = t.match(new RegExp(`\\b(at most|up to|max(?:imum)?(?: of)?|no more than|under|fewer than|less than)\\s+${COUNT}[- ]?layers?\\b`)) || t.match(new RegExp(`()\\b${COUNT}[- ]?layers? (?:max(?:imum)?|at most|or (?:less|fewer))\\b`));
      const least = new RegExp(`\\bat least ${COUNT}[- ]?layers?\\b`).test(t), said = new RegExp(`\\b${COUNT}[- ]?layers?\\b`).exec(t), n = (x) => COUNTS[x] || Number(x);
      if (most) { plan.most = n(most[2]) - (/^(?:under|fewer|less)/.test(most[1]) ? 1 : 0); a.count = Math.min(START[kind] || plan.most, plan.most); }
      else if (said) { a.count = n(said[1]); if (!least) plan.most = a.count; }
      else a.count = START[kind] || 8;
      plan.design = a;
    }
    return { plan };
  }

  // ------------------------------------------------------------------ The job
  const $ = (id) => document.getElementById(id);
  const pct = (x, digits = 2) => { while (x < 1 && digits < 6 && Number((x * 100).toFixed(digits)) === 100) digits++; return `${Number((x * 100).toFixed(digits))} %`; };      // 99.998 % is not 100 %
  const share = (x) => (x === 1 ? '100 %' : x > 0.995 ? `${(x * 100).toFixed(1)} %` : x > 0 && x < 0.01 ? `${(x * 100).toFixed(1)} %` : `${Math.round(x * 100)} %`);
  const wait = async (test, most = 90e3) => { const end = Date.now() + most; while (Date.now() < end) { if (test()) return true; await new Promise((done) => setTimeout(done, 60)); } return false; };
  const layersOf = (n) => `${n} layer${n === 1 ? '' : 's'}`;

  function limitText(goal, spec) {
    const w = spec.worst;
    if (goal.kind === 'hr') return w === null ? `mean R at least ${pct(spec.mean)}` : w === spec.mean ? `R at least ${pct(w)} everywhere` : `mean R at least ${pct(spec.mean)}, and never below ${pct(w)}`;
    if (goal.kind === 'ar') return w === null ? `mean R at most ${pct(spec.mean)}` : w === spec.mean ? `R at most ${pct(w)} everywhere` : `mean R at most ${pct(spec.mean)}, and never above ${pct(w)}`;
    if (goal.kind === 'split') return `mean R and T within ${pct(spec.mean)} of the target${w === null ? '' : `, and never more than ${pct(w)} away`}`;
    return `mean T at least ${pct(spec.mean)} in the pass band${w === null ? '' : `, and at most ${pct(w)} in the blocked band`}`;
  }
  // A number beside its limit: enough digits to see on which side it lies (99.896 %, not "99.9 %" that misses 99.9 %).
  function near(x, limit) { let d = 2; while (limit !== null && d < 6 && x !== limit && Number((x * 100).toFixed(d)) === Number((limit * 100).toFixed(6))) d++; return pct(x, d); }
  function numbersText(goal, x, spec) {
    if (goal.kind === 'filter') return `mean T ${near(x.mean, spec.mean)}, highest leak ${near(x.worst, spec.worst)}`;
    if (goal.kind === 'split') return `mean R ${pct(x.mean)}, farthest ${pct(x.worst)}`;
    return `mean R ${near(x.mean, spec.mean)}, ${goal.kind === 'hr' ? 'lowest' : 'highest'} ${near(x.worst, spec.worst)}`;
  }
  // How much of its limit a design uses without any errors. 1 = exactly at the limit, 2 = twice the allowed loss.
  function used(goal, x, spec) {
    const part = (v, limit, least) => (limit === null ? 0 : goal.kind === 'split' ? Math.abs(v - goal.share) / limit : least ? (1 - v) / Math.max(1e-9, 1 - limit) : v / Math.max(1e-9, limit));
    return Math.max(part(x.mean, spec.mean, goal.kind !== 'ar'), part(x.worst, spec.worst, goal.kind === 'hr'));
  }

  // What an earlier job of Nu put in the form: { id: [value before, value set] }. A new design starts without it, but keeps what the
  // visitor typed. The limits of that job count as "not given" too.
  let mine = {}, limits = null;
  function clearMine() {
    for (const [id, [old, set]] of Object.entries(mine)) if ($(id).value === set) { $(id).value = old; $(id).dispatchEvent(new Event('change')); }
    mine = {};
  }
  function set(id, value) { const old = mine[id]?.[1] === $(id).value ? mine[id][0] : $(id).value; $(id).value = value; mine[id] = [old, $(id).value]; }

  // tools.design(action): the coating_design action of nu-tools.js. tools.tell(lines): shows the steps while they happen.
  async function run(plan, { design, tell = () => {} }) {
    const C = window.ElyvrisCoating, E = window.CoatingEngine, lines = [], t0 = Date.now();
    const line = (text, miss = false, note = false) => { lines.push({ ok: true, miss, note, text }); tell(lines); };
    const press = async (id) => { $(id).click(); return wait(() => !C.busy); };
    if (!await wait(() => C && !C.busy && C.read().ready, 15e3)) return { problem: 'Coatings is still busy. Ask me again in a moment.' };
    const before = C.read(), a = plan.design;
    if (a) {
      clearMine();
      const old = ['angle', 'pol', 'substrate'].map((id) => [id, $(id).value]), made = await design(a);
      if (!made.ok) return { problem: made.text };
      for (const [id, was] of old) if ((a[id] ?? null) !== null && $(id).value !== was) mine[id] = [was, $(id).value];
    }
    let now = C.read();
    const { goal } = now;
    if (!now.nominal) return { problem: 'There are no material data for this band, so I cannot test the design.' };

    // The limit: from the sentence, from the page, or a usual one. It stays the same for the whole job.
    const same = (x, y) => Boolean(x && y) && x.mean === y.mean && x.worst === y.worst;
    const chosen = !before.auto && before.goal.kind === goal.kind && !(a && same(before.spec, limits)), given = plan.limit;
    const spec = given ? { mean: given.value, worst: given.mean ? null : given.value } : chosen || !a ? now.spec
      : goal.kind === 'hr' ? { mean: MIRROR, worst: MIRROR } : E.suggestSpec(goal, now.nominal);
    const inPct = (x) => (x === null ? '' : String(+(x * 100).toPrecision(6)));
    $('spec-mean').value = inPct(spec.mean); $('spec-worst').value = inPct(spec.worst);
    if (plan.spread) set('spread', inPct(plan.spread)); if (plan.run) set('run-error', inPct(plan.run));
    $('spec-mean').dispatchEvent(new Event('change'));
    now = C.read(); if (!chosen || given) limits = now.spec;
    if (Math.abs(now.spec.mean - spec.mean) > 1e-6 || (plan.spread && Math.abs(now.errors.spread - plan.spread) > 1e-6) || (plan.run && Math.abs(now.errors.run - plan.run) > 1e-6)) return { problem: $('tol-result').textContent || 'The page did not take that limit.' };
    const band = `${goal.from} to ${goal.to} nm`, target = plan.target || TARGET, { errors, samples } = now;
    const angle = goal.angle ? `, ${goal.angle}°${{ s: ' s-polarised', p: ' p-polarised' }[goal.pol] || ''}` : '', name = NAME[goal.kind].replace(/^an? /, '');
    line(`${name[0].toUpperCase()}${name.slice(1)}${goal.kind === 'split' ? ` (${pct(goal.share)} reflected)` : ''}, ${band}${goal.kind === 'filter' ? ` passed, ${goal.block.from} to ${goal.block.to} nm blocked` : ''}${angle}. ${now.films} on ${now.on}.`, false, true);
    line(`Limit: ${limitText(goal, spec)}.${given ? '' : chosen ? ' It is the one under Tolerance on this page.' : a ? ' You gave none, so I took a usual one.' : goal.kind === 'hr' ? ' The page took it from the design itself, so it is easy to pass. Give me a limit, like “at least 99 %”.' : ' It is the usual one of the page.'} At least ${share(target)} of the coatings must meet it.`, false, true);
    const examples = [!plan.spread && errors.spread === 0.02, !plan.run && errors.run === 0.01, errors.index === 0.01].filter(Boolean).length;
    line(`Random errors (1σ): ${pct(errors.spread)} in each layer, ${pct(errors.run)} for the whole run, ${errors.index} in the index.${examples === 3 ? ' Examples, not your machine.' : examples ? ' What you did not give comes from the page, not from your machine.' : ''}`, false, true);

    const story = [];      // for nu-working.js: the layers tried, and how many of the coatings passed
    let from = a ? 'search' : 'page', seed = 0, best = null, moved = false, held = JSON.stringify(now.layers), stopped = '', last = null, tried = [], flat = 0, round = 0;
    const keep = () => { const c = C.read(); held = JSON.stringify(c.layers); if (!best || c.tol.pass > best.pass) { best = { pass: c.tol.pass, layers: c.layers, from }; flat = -1; } return c; };
    const touched = () => { if (JSON.stringify(C.read().layers) !== held) stopped = 'You changed the design, so I stopped here.'; return Boolean(stopped); };
    // Enough of the coatings pass: ask 1000 new ones, others each time, before believing it.
    const enough = async (c) => { if (c.tol.pass < target) return false; seed = FRESH.seed + round++; last = await C.test({ ...FRESH, seed }); if (last.pass >= target) return true; line(`But of ${FRESH.samples} new ones only ${share(last.pass)} pass.`, true); return false; };
    for (let first = true; ; first = false) {
      now = C.read(); held = JSON.stringify(now.layers); last = null;
      const n = now.layers.length, fine = E.meets(goal, now.nominal, spec), over = used(goal, now.nominal, spec), top = Math.min(plan.most || MOST, MOST), tall = Math.max(n, now.count);
      const late = Date.now() - t0 > TIME, grows = plan.improve && a && top > tall && !late;
      if (!fine && over > 2 && grows) {      // hopeless: more layers first. One line for all of these.
        if (tried.length) lines.pop(); tried.push(n); story.push({ n, pass: null });
        line(`${tried.length > 1 ? `${tried.slice(0, -1).join(', ')} and ` : ''}${layersOf(n)}: ${tried.length > 1 ? 'they miss' : 'misses'} the limit even without errors${tried.length > 1 ? '. The last one' : ''}: ${numbersText(goal, now.nominal, spec)}. So I add layers.`, true);
      } else {
        tried = [];
        if (!await press('tolerance') || !C.read().tol) { if (touched()) break; return { problem: $('tol-result').textContent || 'The test did not finish.', lines }; }
        if (touched()) break;
        let c = keep(); story.push({ n, pass: c.tol.pass });
        line(`${layersOf(n)}: ${numbersText(goal, now.nominal, spec)}. ${fine ? '' : 'Misses the limit even without errors. '}With errors, ${share(c.tol.pass)} of ${samples} simulated coatings pass.`, c.tol.pass < target);
        if (!plan.improve) break;
        const good = await enough(c);
        if (good && !(plan.always && first && c.tol.pass < 1)) break;
        const old = c.tol.pass;
        if (old < 1) {
          if (!await press('yield') || !C.read().tol) { if (touched()) break; return { problem: $('tol-result').textContent || 'The search did not finish.', lines }; }
          const better = C.read().tol.pass > old; if (better) from = 'yield'; c = keep(); moved ||= better;
          if (better) story.at(-1).more = c.tol.pass;
          line(!better ? `New thicknesses for the same ${layersOf(n)}: nothing better found.` : share(old) === share(c.tol.pass) ? `New thicknesses for the same ${layersOf(n)}: hardly better, still ${share(old)}.`
            : `New thicknesses, still ${layersOf(n)}: ${share(old)} becomes ${share(c.tol.pass)}. The price without errors: ${numbersText(goal, c.nominal, spec)}.`, c.tol.pass < target);
          if (better ? await enough(c) : good) break;
        }
        if (!grows) { stopped = !a ? '' : plan.most && top <= tall ? `You allowed ${layersOf(plan.most)}, so I add none.` : top <= tall ? `I stop at ${layersOf(top)}.` : 'I stopped after a minute of searching.'; break; }
        if (++flat >= 2) { stopped = 'More layers stopped helping.'; break; }
      }
      if (touched()) break;
      // A wide band far from its limit needs many layers: take bigger steps there.
      const step = goal.kind === 'hr' && over > 10 && (goal.to - goal.from) / (goal.to + goal.from) > 0.15 ? 2 * STEP.hr : STEP[goal.kind];
      const made = await design({ do: 'coating_design', count: Math.min(top, tall + step) });
      if (!made.ok) { stopped = made.text; break; }
      if (C.read().layers.length <= n) { stopped = `The search does not use more than ${layersOf(C.read().layers.length)} here.`; if (!best) { held = JSON.stringify(C.read().layers); await press('tolerance'); keep(); } break; }
      moved = true; from = 'search';
    }
    if (stopped) line(stopped, true);
    if (best && !/^You changed/.test(stopped) && JSON.stringify(C.read().layers) !== JSON.stringify(best.layers)) {      // a later try was worse
      C.use(best.layers); await press('tolerance'); last = null; from = best.from; line(`Back to the best one: ${layersOf(best.layers.length)}.`);
    }

    if (!last) { seed = FRESH.seed + round; last = await C.test({ ...FRESH, seed }); }
    const passed = last.pass >= target, end = C.read(), doubt = 1.96 * Math.sqrt(last.pass * (1 - last.pass) / FRESH.samples);
    line(`Last check with ${FRESH.samples} new random coatings: ${share(last.pass)} pass${doubt > 0.0005 ? ` (± ${Math.max(0.1, Number((doubt * 100).toFixed(doubt < 0.01 ? 1 : 0)))})` : ''}. The design: ${layersOf(end.layers.length)}, ${Math.round(end.layers.reduce((sum, l) => sum + l.thickness, 0))} nm thick.`, !passed);
    if (!passed && last.alone?.length > 1 && E.meets(goal, end.nominal, spec)) {
      const worst = last.alone.reduce((x, y) => (y.pass < x.pass ? y : x));
      line(`What hurts most: the ${{ spread: 'error of each layer', run: 'error of the whole run', index: 'error in the index' }[worst.kind]}.${worst.pass > last.pass ? ` With that one alone, ${share(worst.pass)} pass.` : ''}`, true);
    }
    line('Not in this test: stress, roughness, and doubt about the index data.', false, true);
    $('edit-tolerance').click();
    return { lines, passed, moved, pass: last.pass, tested: !plan.improve, goal, spec, target, plan, layers: end.layers.length,
      work: { kind: 'job', plan, key: window.NuWorking?.keyOf(end), samples: FRESH.samples, seed, pass: last.pass, spec, target, asked: Boolean(plan.target), limit: given ? 'sentence' : chosen ? 'typed' : a ? 'usual' : now.auto ? 'page' : 'typed', from, story } };
  }

  // The same request again with another limit or without a fixed number of layers, as a sentence for a button.
  function again({ goal, plan, target }, { limit, free } = {}) {
    if (!plan.design || !['ar', 'hr'].includes(goal.kind)) return null;
    const x = limit ?? plan.limit?.value, layers = plan.most && !free ? `, at most ${layersOf(plan.most)}` : '';
    return `Design ${NAME[goal.kind]} from ${goal.from} to ${goal.to} nm${goal.angle ? ` at ${goal.angle} degrees${{ s: ' s-polarised', p: ' p-polarised' }[goal.pol] || ''}` : ''}${BASES[plan.design.substrate] ? ` on ${BASES[plan.design.substrate]}` : ''}${layers}${x ? `, ${goal.kind === 'hr' ? 'at least' : 'at most'} ${pct(x)}${plan.limit?.mean ? ' on average' : ''}` : ''}, test it against ${plan.spread ? `${pct(plan.spread)} ` : ''}thickness errors${plan.run ? ` and ${pct(plan.run)} run errors` : ''} and improve it if it is weak${target !== TARGET ? `, ${pct(target)} of the coatings must pass` : ''}`;
  }
  function buttons(r) {
    const list = [], add = (label, over) => { const say = again(r, over); if (say) list.push({ label, say }); };
    if (r.tested) add('Improve it too');
    if (!r.passed && r.plan.most && r.plan.most < MOST) add('Allow more layers', { free: true });
    if (['ar', 'hr'].includes(r.goal.kind)) {
      const x = r.spec.worst ?? r.spec.mean, next = r.goal.kind === 'hr' ? (r.passed ? LADDER.find((v) => v > x + 1e-9) : LADDER.findLast((v) => v < x - 1e-9)) : r.passed ? LOW.find((v) => v < x - 1e-9) : LOW.findLast((v) => v > x + 1e-9);
      if (next) add(`${r.passed ? 'Stricter' : 'Easier'}: ${r.goal.kind === 'hr' ? 'at least' : 'at most'} ${pct(next)}`, { limit: next });
    }
    return list.slice(0, 3);
  }

  window.NuCoating = { read, run, buttons, again, forget: clearMine, numbersText, LADDER, LOW, percents, pct, share, limitText, TARGET, MIRROR };
})();
