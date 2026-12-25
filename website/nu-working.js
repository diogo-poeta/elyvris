/*
 * Nu shows its working, for coating answers: method, formula, numbers and assumptions.
 *
 *   "how did you get that?"            -> the card of the number Nu just gave
 *   "how is the reflectance calculated?", "how did you test it?", "how did you find the layers?",
 *   "why 99 %?", "which refractive index did you use?", "what did you assume?"
 *
 *   NuWorking.read(sentence, help)      -> a part ('calc', 'test', 'search', 'limits', 'index', 'assume', 'symbol x') or null
 *   await NuWorking.show(part, record)  -> { say, card, sources, chips } or { problem }
 *
 * The cards describe the design that is on the Coatings page now, never one from memory. If it is no longer the design Nu
 * spoke about, the card says so. record: what nu-coating.js and nu-tools.js remember of an answer (see NuCoating.run).
 *
 * Every number on a card is calculated when it is asked for. The example at one wavelength multiplies the matrices here, apart
 * from coating-engine.js, and is shown only if both give the same R and T. Printed numbers get enough digits to give the
 * printed result again by hand.
 *
 * Convention: N = n - ik, as in coating-engine.js. Lengths in nm, wavelengths in vacuum, angles in degrees in air.
 */
(() => {
  'use strict';
  const PARTS = { calc: 'How is R calculated?', test: 'How did you test it?', search: 'How did you find the layers?', limits: 'Why this limit?', index: 'Which refractive indices?', assume: 'What did you assume?' };
  const FROM = {
    book: [{ work: 'Macleod, Thin-Film Optical Filters, 4th ed. (2010)', page: 'ch. 2, Eq. 2.103, pp. 46–47', file: 'https://doi.org/10.1201/9781420073034' }, { work: 'Macleod, Thin-Film Optical Filters, 4th ed. (2010)', page: 'Eqs. 2.113 and 2.115, p. 50', file: 'https://doi.org/10.1201/9781420073034' }],
    notes: { work: 'Byrnes, Multilayer optical calculations (same physics, other notation)', page: 'pp. 6–9', file: 'https://arxiv.org/abs/1603.02720' },
    needle: { work: 'Tikhonravov et al., Appl. Opt. 35, 5493 (1996)', page: 'needle method', file: 'https://doi.org/10.1364/AO.35.005493' },
    page: { work: 'Elyvris', page: 'Method and sources, on this page', file: 'coating.html#t-about' },
    measured: { work: 'Elyvris', page: '18 published coatings, calculated and measured', file: 'coating-validation.html' },
  };

  // ------------------------------------------------------------------ The reader
  // help.last: the record of the last coating answer. help.fresh: it was Nu's last message. help.here: on the Coatings page.
  const SYMBOL = { delta: 'δ', eta: 'η', theta: 'θ', lambda: 'λ', sigma: 'σ', n: 'N', d: 'd', b: 'B', c: 'C', r: 'R', t: 'T', g: 'g' };
  const clean = (input) => input.replace(/^(?:(?:so|wait|but|ok|okay|hmm?|and|then|well|please|nu) )+/, '').replace(/^(?:can|could|would|will) (?:you|u) (?:please )?(?=(?:explain|show|tell|walk|give|derive|prove)\b)/, '').replace(/ (?:please|then|exactly|again)$/, '');
  // Nothing named: "how did you get that?", "show me the maths".
  function plainly(t) {
    const it = '(?:it|that|this|these|those|(?:the|this|that|these|those) (?:numbers?|results?|answer))', math = '(?:work|workings?|maths?|steps|calculations?|derivation|formulas?|equations?|numbers|method|reasoning)';
    return [`^how did (?:you|u) (?:get|find|calculate|compute|do|know|work|come up with|arrive at|reach|make|figure) (?:out )?${it}(?: out)?$`, `^how (?:do|did) (?:you|u) (?:know|get|calculate)(?: ${it})?$`,
      `^how (?:was|is|were|are) ${it} (?:calculated|computed|worked out|obtained|derived|done|made)$`, `^(?:show|give|tell|explain)(?: me)? (?:(?:the|your|all the|all your) )?${math}(?: (?:for|of|behind) ${it})?$`,
      `^(?:show|explain|tell)(?: me)? how (?:you|u) (?:got|did|calculated|found|made|know) ${it}$`, `^walk me through (?:${it}|(?:the|your) ${math})$`,
      `^(?:what|which)(?: is| was| are)?(?: the| your)? ${math}(?: (?:is|was|are) ${it}| did (?:you|u) use| do (?:you|u) use| was used| behind ${it})?$`, `^where (?:do|does|did) ${it} (?:numbers? |results? )?(?:come|came) from$`,
      `^(?:explain|derive)(?: (?:it|this|that))?$`, '^what does (?:it|this|that) mean$', '^(?:how|why)(?: so| come)?$'].some((p) => new RegExp(p).test(t));
  }
  function read(input, { last, fresh, here } = {}) {
    if (!last && !here) return null;
    const t = clean(input);
    if (t.split(' ').length > 14 || /\b(?:spheres?|particles?|cylinders?|pillars?|atlas|studio|thesis|papers?|articles?|mie|anapole|multipoles?|grid|metasurfaces?|rainbow|favou?rite|life)\b/.test(t)) return null;
    if (/^(?:how|why) (?:do|can|could|should|would) (?:i|we|you|u)\b(?! (?:know|get (?:it|this|that)|calculate (?:it|this|that|r))\b)|\b(?:instead|in the lab|deposit\w*)\b|^how (?:many|much|thick|big|long)\b/.test(t)) return null;
    // General questions belong to nu-knowledge.js. Here the sentence has to mean this result: "you used", "this", "the layers".
    const did = /\b(?:did|have) (?:you|u)\b|\b(?:you|u) (?:did|got|get|use|used|made|chose|picked|found|took|tested|assum\w*|calculate\w*)\b|\byour\b/.test(t);
    const done = !/\b(?:an?|coatings|mirrors|films)\b/.test(t) && /\b(?:calculated|computed|worked out|found|chosen|tested|simulated|obtained|derived)\b/.test(t);
    if (/\b(?:refractive index|index|n|k) of (?!the (?:layers?|films?|substrate|materials?)\b)/.test(t)) return null;

    if (fresh) {
      const about = t.match(/^what (?:is|are|does|do) (?:the )?(?:symbol |letter )?(delta|eta|theta|lambda|sigma|[δηθλσ]|[bcdgnrt])(?: (?:mean|stand for|here))?$/);
      if (about) return `symbol ${SYMBOL[about[1]] || about[1]}`;
      if (/^(?:is|are|was|were) (?:it|this|that|these|those) .*\b(?:measured|measurements?|real|simulat\w*|calculated|experiment\w*)\b|^how (?:accurate|reliable|exact|sure|good) (?:is|are) (?:it|this|that|these|those|you|u)$|^can i (?:trust|believe) (?:it|this|that|these|those)$/.test(t)) return 'assume';
      // "why 97 %?": the share that passes, or one of the limits?
      const number = t.match(/^(?:why|what does|what is|where does|how did (?:you|u) get)(?: (?:is it|is|only|just|the|at least|that|it))* (\d+(?:\.\d+)?) ?(?:%|percent)(?: (?:mean|come from))?$/);
      if (number) {
        const x = Number(number[1]) / 100, near = (y) => typeof y === 'number' && Math.abs(x - y) < 1e-6;
        return near(last?.target) || near(last?.spec?.mean) || near(last?.spec?.worst) ? 'limits' : last?.kind === 'design' ? 'calc' : 'test';
      }
      if (/^(?:who|why|which|what) .*\blimits?\b/.test(t) && !/\b(?:diffraction|an?)\b/.test(t)) return 'limits';
      if (/^which (?:refractive )?(?:index|indices)\b/.test(t)) return 'index';
      if (/^what (?:does|is|do) (?:the )?(?:pass(?:es|ed|ing)?|pass rate|yield|uncertainty|monte carlo|monte carlo simulation|a monte carlo simulation)\b(?: (?:mean|here))?$|^why (?:does|did|do) (?:it|this|that|they|the (?:coating|design|mirror|filter|splitter)) (?:fail|miss|crack|break)\b/.test(t)) return 'test';
    }
    if ((fresh || here) && /^(?:what|which) (?:are|were) (?:the|your) assumptions$/.test(t) || (did && /\bassum\w*|\b(?:left out|leave out|ignored?|neglect\w*|not include\w*)\b/.test(t))) return 'assume';
    if ((fresh || here) && /^why (?:\w+ )?(?:\d+|so many|so few|that many|this many|these|those) (?:layers?|thickness\w*|materials?)$/.test(t)) return 'search';

    if ((did || done) && /\b(?:how|where|why|which|what|who|show|explain|walk|tell)\b/.test(t)) {
      if (/\b(?:refractive|index|indices|material data|n and k|optical constants)\b/.test(t)) return 'index';
      if (/\b(?:limits?|threshold|target|weak|specification|spec)\b/.test(t)) return 'limits';
      if (/\b(?:test\w*|errors?|tolerances?|pass|passes|passed|yield|simulat\w*|random|copies|monte carlo|uncertainty)\b/.test(t)) return 'test';
      if (/\b(?:reflect\w*|transmi\w*|spectrum|matrix|matrices|r)\b/.test(t)) return 'calc';
      if (/\b(?:layers?|thickness\w*|search\w*|optimi[sz]\w*|improve\w*|(?:find|found|choose|chose|chosen|pick|picked|design|designed) (?:it|this|that|them|these|those|the (?:design|coating|mirror|filter|splitter|materials?)))\b/.test(t)
        || /\b(?:design|coating|mirror|filter|splitter|materials?) (?:was |were |is |are )?(?:found|chosen)\b/.test(t)) return 'search';
    }
    if (!fresh) return null;
    // Nothing named: the number Nu just gave.
    return plainly(t) ? (last?.part || (last?.kind === 'design' ? 'calc' : 'test')) : null;
  }
  // Doubt, after a coating answer: "are you sure?", "prove it".
  const doubts = (t) => /^(?:(?:but )?(?:are (?:you|u) sure(?: about (?:it|that|this))?|(?:you|u) sure|prove it|proof|really|says who|how do (?:you|u) know(?: (?:that|this|it))?|is (?:it|this|that) (?:true|right|correct)|(?:the |your )?sources?|show (?:me )?(?:the |your )?(?:sources?|proof)))$/.test(t);

  // ------------------------------------------------------------------ Numbers
  const say = (x) => String(x).replace('-', '−');
  const nm = (x) => `${Number(x.toFixed(1))} nm`;
  const pct = (...a) => window.NuCoating.pct(...a), share = (x) => window.NuCoating.share(x);
  const plus = (p, q) => [p[0] + q[0], p[1] + q[1]], less = (p, q) => [p[0] - q[0], p[1] - q[1]], times = (p, q) => [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]];
  const over = (p, q) => { const s = q[0] ** 2 + q[1] ** 2; return [(p[0] * q[0] + p[1] * q[1]) / s, (p[1] * q[0] - p[0] * q[1]) / s]; }, size2 = ([a, b]) => a * a + b * b;
  const round = (z, digits) => z.map((x) => Number(x.toFixed(digits)));
  const complex = ([a, b], digits) => { const [x, y] = round([a, b], digits); return y === 0 ? say(x) : `${say(x)} ${y < 0 ? '−' : '+'} ${Math.abs(y)}i`; };

  // N cos(theta) in a medium, with the wave that decays into it.
  function ncos([n, minusK], sin) {
    const [re, im] = less(times([n, minusK], [n, minusK]), [sin * sin, 0]), r = Math.hypot(re, im), a = Math.sqrt(Math.max(0, (r + re) / 2)), b = Math.sqrt(Math.max(0, (r - re) / 2));
    return [a, -b];
  }
  // One wavelength, one polarisation, from the substrate up to the air. Returns every number of the formula.
  function matrices(stack, wave, angle, pol) {
    const sin = Math.sin(angle * Math.PI / 180), cos0 = Math.cos(angle * Math.PI / 180);
    const medium = (m) => { const q = m.nk(wave), N = [q.n, -(q.k || 0)], c = ncos(N, sin); return { N, c, eta: pol === 'p' ? over(times(N, N), c) : c }; };
    const eta0 = pol === 'p' ? 1 / cos0 : cos0, base = medium(stack.substrate), layers = stack.layers.map((l) => { const m = medium(l.material); return { ...m, delta: m.c.map((x) => 2 * Math.PI * x * l.thickness / wave) }; });
    let B = [1, 0], C = base.eta;
    for (const { eta, delta: [x, y] } of [...layers].reverse()) {
      const cos = [Math.cos(x) * Math.cosh(y), -Math.sin(x) * Math.sinh(y)], isin = [-Math.cos(x) * Math.sinh(y), Math.sin(x) * Math.cosh(y)];
      [B, C] = [plus(times(cos, B), over(times(isin, C), eta)), plus(times(times(isin, eta), B), times(cos, C))];
    }
    return { pol, eta0, etaS: base.eta, layers, base, B, C, ...power(eta0, base.eta[0], B, C) };
  }
  function power(eta0, etaS, B, C) {
    const front = [eta0 * B[0], eta0 * B[1]], sum = size2(plus(front, C));
    return { R: size2(less(front, C)) / sum, T: 4 * eta0 * etaS / sum };
  }

  // ------------------------------------------------------------------ The cards
  const NAME = { ar: 'anti-reflection coating', hr: 'mirror', split: 'beam splitter', filter: 'edge filter' };
  const layersOf = (n) => `${n} layer${n === 1 ? '' : 's'}`;
  const about = (now) => `${NAME[now.goal.kind]}, ${layersOf(now.layers.length)} on ${now.on}, ${now.goal.from} to ${now.goal.to} nm${now.goal.angle ? `, ${now.goal.angle}°` : ''}`;
  // Which design an answer was about: everything that changes its numbers.
  const keyOf = (now) => JSON.stringify([now.goal, now.on, now.layers.map((l) => [l.material, l.thickness]), now.spec, now.errors]);
  const FACE = 'Light comes from air. Only the coated face counts: the back of the substrate, which reflects too, is left out.';
  const FLAT = 'Every layer is flat and uniform, with sharp edges. No roughness, no scattered light.';
  const DATA = 'The refractive indices come from published measurements. The films of your machine will differ.';

  // The wavelength that sets the worst number of the design.
  function hardest(E, stack, goal, step) {
    const list = E.goalGrid(goal, step), all = list.map((w) => ({ w, ...E.at(stack, w, goal.angle || 0, goal.pol || 'avg') }));
    if (goal.kind === 'filter') return all.filter(({ w }) => w >= goal.block.from - 1e-6 && w <= goal.block.to + 1e-6).reduce((a, x) => (x.T > a.T ? x : a));
    const bad = (x) => (goal.kind === 'hr' ? -x.R : goal.kind === 'split' ? Math.abs(x.R - goal.share) : x.R);
    return all.reduce((a, x) => (bad(x) > bad(a) ? x : a));
  }

  function calc({ C, E, now }) {
    const { goal } = now, stack = C.stack(), step = E.fineStep(stack, goal), at = hardest(E, stack, goal, step), angle = goal.angle || 0;
    const pols = !angle ? ['s'] : goal.pol === 'avg' || !goal.pol ? ['s', 'p'] : [goal.pol], done = pols.map((p) => matrices(stack, at.w, angle, p));
    const mean = (key) => done.reduce((sum, x) => sum + x[key], 0) / done.length, letter = goal.kind === 'filter' ? 'T' : 'R';
    const right = Math.abs(mean('R') - at.R) < 1e-9 && Math.abs(mean('T') - at.T) < 1e-9;
    const why = { ar: 'where R is highest', hr: 'where R is lowest', split: 'where R is farthest from the target', filter: 'where most light leaks through the blocked band' }[goal.kind];
    const rows = [['λ', `${Number(at.w.toFixed(2))} nm, ${why}`]];

    // Index of each film, with the digits that the phase below needs.
    const films = [...new Set(stack.layers.map((l) => l.material))], N = (m) => { const q = m.nk(at.w); return [q.n, -(q.k || 0)]; };
    rows.push(['N', [...films, stack.substrate].map((m) => `${m.label} ${complex(N(m), N(m)[1] && Math.abs(N(m)[1]) < 5e-4 ? 6 : 4)}`).join(', ')]);
    if (right) {
      const first = stack.layers[0], one = done[0].layers[0], real = one.delta[1] === 0;
      const by = (d) => { const c = round(one.c, d); return c.map((x) => 2 * Math.PI * x * first.thickness / at.w); };
      let d = 4; while (d < 8 && by(d).some((x, i) => x.toFixed(3) !== one.delta[i].toFixed(3))) d++;
      const c = complex(one.c, d);
      rows.push(['δ₁', `${first.material.label}, ${nm(first.thickness)}: 2π·${real ? c : `(${c})`}·${Number(first.thickness.toFixed(1))}/${Number(at.w.toFixed(2))} = ${complex(one.delta, 3)}${real ? ` rad (${Math.round(one.delta[0] * 180 / Math.PI)}°)` : ' rad'}${angle ? `, with N·cos θ = ${c}` : ''}`]);
      for (const x of done) {
        const digits = (v, limit = 2) => pct(v, limit);
        let k = 3; const again = () => power(Number(x.eta0.toFixed(6)), Number(x.etaS[0].toFixed(6)), round(x.B, k), round(x.C, k));
        while (k < 12 && (digits(again().R) !== digits(x.R) || digits(again().T) !== digits(x.T))) k++;
        const tag = pols.length > 1 ? ` (${x.pol})` : '';
        rows.push([`B, C${tag}`, `B = ${complex(x.B, k)}, C = ${complex(x.C, k)}`]);
        if (angle) rows.push([`η₀, η_sub${tag}`, `${Number(x.eta0.toFixed(6))}, ${complex(x.etaS, 6)}`]);
        rows.push([`${letter}${tag}`, goal.kind === 'filter' ? `4·η₀·Re η_sub/|η₀·B + C|² = ${digits(x.T)}` : `${angle ? '|(η₀·B − C)/(η₀·B + C)|²' : '|(B − C)/(B + C)|²'} = ${digits(x.R)}`]);
      }
      if (pols.length > 1) rows.push([letter, `mean of s and p: ${pct(at[letter])}`]);
    } else rows.push([letter, pct(at[letter])]);
    const count = E.goalGrid(goal, step).filter((w) => goal.kind !== 'filter' || (w >= goal.from - 1e-6 && w <= goal.to + 1e-6)).length;
    rows.push(['whole band', `the same at ${count} wavelengths${goal.kind === 'filter' ? ' of the pass band' : ''}, one every ${Number(step.toFixed(2))} nm. ${goal.kind === 'filter' ? `Mean T ${pct(now.nominal.mean)}` : `Mean R ${pct(now.nominal.mean)}`}.`]);
    return {
      say: 'no magic. one small matrix per layer, multiplied:',
      card: {
        name: `reflectance: ${about(now)}`,
        method: 'Each layer is one 2 × 2 matrix. Their product takes the light from the substrate to the front. It holds every reflection between the layers.',
        eq: ['δ = 2π·N·d·cos θ/λ', 'layer = ( cos δ , i·sin δ/η ; i·η·sin δ , cos δ )', '(B, C) = layer₁·layer₂ ⋯ layer_last·(1, η_sub)', 'R = |(η₀·B − C)/(η₀·B + C)|²', 'T = 4·η₀·Re η_sub/|η₀·B + C|²'],
        where: whereCalc(angle), numbers: rows, assume: [FACE, FLAT, DATA],
      },
      sources: [...FROM.book, FROM.notes, FROM.measured],
    };
  }
  const whereCalc = (angle) => [
    ['δ', 'phase the light gains in one layer (radians)'], ['N', 'refractive index n − ik; k is absorption (no unit)'], ['d', 'thickness of the layer (nm)'], ['λ', 'wavelength in vacuum (nm)'],
    ['θ', angle ? 'angle inside the layer: N·sin θ = sin(angle in air)' : 'angle inside the layer; here 0, so cos θ = 1'],
    ['η', angle ? 'N·cos θ for s-polarised light, N/cos θ for p; η₀ air, η_sub substrate (no unit)' : 'equal to N here; η₀ = 1 is air, η_sub the substrate (no unit)'],
    ['B, C', 'electric (B) and magnetic (C) field at the front, divided by the electric field at the substrate (no unit)'], ['R, T', 'reflected and transmitted share of the light'],
  ];

  const SCORE = { ar: 'score = mean of (R + A) = mean of (1 − T)', hr: 'score = mean of (1 − R)²', split: 'score = mean of (R − R₀)² + (T − T₀)²', filter: 'score = mean of (1 − T) in the pass band + mean of T in the blocked band' };
  function search({ C, E, now, record, same }) {
    const { goal } = now, stack = C.stack(), step = E.fineStep(stack, goal), rows = [], films = [...new Set(stack.layers.map((l) => l.material))];
    const score = E.cost(stack, goal, E.goalGrid(goal, step)), [m, e] = score.toExponential(2).split('e');
    rows.push(['score', `${score >= 0.001 ? Number(score.toPrecision(3)) : `${m} × 10${[...String(Number(e))].map((c) => ({ '-': '⁻' })[c] || '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join('')}`} for this design; 0 would be perfect`]);
    if (goal.kind === 'hr' && films.length === 2 && films.every((f) => f.role !== 'metal')) {      // the textbook mirror with the same films
      const middle = 2 / (1 / goal.from + 1 / goal.to), sin = Math.sin((goal.angle || 0) * Math.PI / 180), quarter = (f) => middle / (4 * ncos([f.nk(middle).n, 0], sin)[0]);
      const plain = E.bandR({ ...stack, layers: stack.layers.map((l) => ({ ...l, thickness: quarter(l.material) })) }, goal, step);
      rows.push(['quarter waves', `the textbook start: ${films.map((f) => `${f.label} ${nm(quarter(f))}`).join(', ')} for ${Math.round(middle)} nm. With the same ${layersOf(stack.layers.length)} the lowest R is ${pct(plain.worst)}; here it is ${pct(now.nominal.worst)}.`]);
    }
    const story = same && record.story?.length ? record.story : null;
    if (story) rows.push(['layers tried', story.map(({ n, pass, more }) => `${n}: ${pass === null ? 'misses the limit without errors' : `${share(pass)} pass${more ? ` (new thicknesses: ${share(more)})` : ''}`}`).join('; ')]);
    const tuned = same && record.from === 'yield', needle = stack.layers.length > 4 && ['ar', 'split'].includes(goal.kind);
    return {
      say: same && record.kind === 'job' ? 'tried a lot. kept the best. thats the job.' : 'this is how the search works:',
      card: {
        name: `the search: ${about(now)}`,
        method: `Start from many designs, change all thicknesses in the direction that lowers a score, shake them at random, do it again.${needle ? ' New thin films go in where they help most.' : ''} Of the best few, keep the one with the best worst wavelength.${tuned ? ' Then “Design for yield” changed the thicknesses once more, so that 64 copies with random errors stay as far inside the limit as possible.' : ''}`,
        eq: [SCORE[goal.kind]],
        where: [goal.kind === 'split' ? ['R₀, T₀', `the wanted shares: ${pct(goal.share)} and ${pct(1 - goal.share)}`] : ['mean', goal.kind === 'filter' ? 'over the wavelengths of that band' : 'over the wavelengths of the band'], ...(goal.kind === 'ar' ? [['A', 'light absorbed in the films']] : [])],
        numbers: rows,
        assume: ['The result is a good design, not proven to be the best.', `Only the films ticked on the page are used. Each layer is at least ${nm(now.least)} thick.`, ...(same && record.kind !== 'test' ? [] : ['If you typed the layers yourself, no search was used for them.'])],
      },
      sources: [...(needle ? [FROM.needle] : []), FROM.page],
    };
  }

  async function test({ C, E, now, record, same }) {
    const { goal, spec, errors } = now, mine = same && record.samples, samples = mine ? record.samples : now.tol?.samples;      // the same copies as in the answer: same number, same random errors
    if (!samples) return { say: 'didn’t test this one yet. so no pass rate to explain.', chips: ['Test it', PARTS.calc] };
    const r = await C.test({ samples, seed: mine ? record.seed : undefined }), N = r.samples, passed = Math.round(r.pass * N), p = r.pass;
    const { goal: g, layers } = C.read(); if (JSON.stringify([g, layers]) !== JSON.stringify([goal, now.layers])) return { problem: 'You changed the design while I was calculating. Ask me again.' };
    const thick = now.layers.reduce((a, l) => (l.thickness > a.thickness ? l : a)), both = Math.hypot(errors.spread, errors.run), stack = C.stack(), label = stack.layers[now.layers.indexOf(thick)].material.label;
    const rows = [['σ', `${pct(errors.spread)} in each layer, ${pct(errors.run)} for the whole run, ${errors.index} in the index`]];
    rows.push(['example', `${label}, ${nm(thick.thickness)}: ${nm(thick.thickness)} × √(${pct(errors.spread)}² + ${pct(errors.run)}²) = ${nm(thick.thickness * both)} typical error`]);
    rows.push(['limit', window.NuCoating.limitText(goal, spec)]);
    const doubt = 1.96 * Math.sqrt(p * (1 - p) / N), fine = E.meets(goal, now.nominal, spec);      // fine: without any errors
    rows.push(['passed', !fine ? `${passed} of ${N}. The design misses the limit even without errors.` : passed === N || passed === 0 ? `${passed} of ${N}. With no ${passed ? 'failure' : 'success'} in ${N}, up to about 3/${N} = ${pct(3 / N, 1)} is still possible.` : `${passed} of ${N} = ${pct(p, 1)}, ± ${pct(doubt, 1)}`]);
    // A value that one copy in ten passes is itself uncertain: two digits of the loss, no more.
    const about2 = (x) => { const loss = 100 * (goal.kind === 'hr' ? 1 - x : x), digits = loss > 0 ? Math.min(6, Math.max(0, 1 - Math.floor(Math.log10(loss)))) : 2; return `about ${Number((100 * x).toFixed(digits))} %`; };
    if (goal.kind === 'hr') rows.push(['lowest R', `${pct(now.nominal.worst)} without errors. Half of the copies stay above ${about2(r.worst.p50)}, nine in ten above ${about2(r.worst.p10)}.`]);
    if (goal.kind === 'ar') rows.push(['highest R', `${pct(now.nominal.worst)} without errors. Half of the copies stay below ${about2(r.worst.p50)}, nine in ten below ${about2(r.worst.p90)}.`]);
    if (goal.kind === 'filter') rows.push(['highest leak', `${pct(now.nominal.worst)} without errors. Half of the copies stay below ${about2(r.worst.p50)}, nine in ten below ${about2(r.worst.p90)}.`]);
    if (fine && r.alone?.length > 1) rows.push(['one error alone', r.alone.map((x) => `${{ spread: 'layers', run: 'whole run', index: 'index' }[x.kind]} ${share(x.pass)}`).join(', ') + ` pass.${r.alone.every((x) => x.pass > p) ? ' Together they add up.' : ''}`]);
    const usual = [errors.spread === 0.02, errors.run === 0.01, errors.index === 0.01].filter(Boolean).length;
    return {
      say: mine ? 'broke it on purpose. a lot. then counted:' : 'here’s the test:',
      card: {
        name: `the error test: ${about(now)}`,
        method: `I made ${N} copies of the design in the computer, gave each its own random errors, calculated R and T of every copy, and counted the copies inside the limit (a Monte Carlo simulation).`,
        eq: ['d′ = d·(1 + σ_layer·g + σ_run·G)', 'n′ = n + σ_index·gₘ', 'p = passed/all,  uncertainty = 1.96·√(p·(1 − p)/all)'],
        where: whereTest(),
        numbers: rows,
        assume: [`The errors are normal and independent.${usual === 3 ? ' Their sizes are the examples of the page, not your machine.' : usual ? ' Sizes you did not give are the examples of the page, not your machine.' : ''}`,
          'No stress, no roughness, no drift during the run, no doubt about the index data. Real yield can be lower.', `Each copy is calculated every ${now.layers.length > 16 ? 1 : 2} nm${goal.kind === 'filter' ? ' or wider' : ''}.`, FACE],
      },
      sources: [FROM.page, FROM.measured],
    };
  }
  const whereTest = () => [['d, d′', 'thickness as designed, and with errors (nm)'], ['n, n′', 'refractive index of a film, and with its error (metals keep theirs)'], ['g', 'a new random number for every layer'], ['G', 'one random number for all layers of a copy (the error of the whole run)'], ['gₘ', 'one random number for each material'], ['σ', 'size of the error: about 68 % of the random numbers lie within ±1σ'], ['uncertainty', 'of p, because the number of copies is limited (95 % confidence)']];

  function limits({ now, record, same }) {
    const { goal, spec } = now, job = same && record.kind === 'job', rows = [['limit', window.NuCoating.limitText(goal, spec)]];
    const from = job ? record.limit : now.auto ? 'page' : 'typed';
    rows.push(['who chose it', {
      sentence: 'You, in your request.', typed: 'You, under Tolerance on this page.', usual: goal.kind === 'hr' ? 'Me. You gave none, so a mirror has to reflect at least 99 % everywhere in the band.' : 'The page. It is its usual limit for this goal.',
      page: goal.kind === 'hr' || goal.kind === 'filter' ? 'The page, from the design itself: about twice the light it loses, rounded. So it is easy to pass.' : 'The page. It is its usual limit for this goal.' }[from]]);
    if (job) rows.push(['enough', `${share(record.target)} of the copies must meet it${record.asked ? ', as you asked' : '. My choice: below that I call a design weak'}.`]);
    return {
      say: 'a limit is a choice. not physics.',
      card: { name: `the limit: ${about(now)}`, method: 'A copy of the coating passes when it keeps every part of the limit. The limit stays the same for the whole request.', numbers: rows, assume: ['These usual values are rules of Elyvris, not a standard. Use the limit your application needs, like “at least 99.5 %”.'] },
      sources: [],
    };
  }

  function index({ C, now }) {
    const stack = C.stack(), { goal } = now, middle = Math.round((goal.from + goal.to) / 2), all = [...new Set([...stack.layers.map((l) => l.material), stack.substrate])];
    const value = (m) => { const q = m.nk(middle); return `n = ${Number(q.n.toFixed(3))}${q.k ? `, k = ${q.k < 0.001 ? q.k.toExponential(1).replace(/e-(\d+)/, (_, e) => ` × 10⁻${[...e].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join('')}`) : Number(q.k.toFixed(3))}` : ''}`; };
    return {
      say: 'borrowed. from people with ellipsometers.',
      card: { name: `refractive indices at ${middle} nm`, numbers: all.map((m) => [m.label, `${value(m)}. ${m.own ? 'Your own values. Elyvris does not check them.' : m.note}`]), assume: ['Between the measured wavelengths I use a straight line, or the formula of the source.', DATA] },
      sources: all.filter((m) => !m.own && m.doi).map((m) => ({ work: m.reference.replace(/^(.{0,60}?),.*$/, '$1'), page: m.label, file: `https://doi.org/${m.doi}` })),
    };
  }

  function assume({ now }) {
    return {
      say: 'fair question. fine print:',
      card: { name: about(now), assume: [FACE, FLAT, DATA, 'The light is one plane wave, at one angle.', 'In the error test: normal, independent errors. No stress, no roughness, no drift during the run, no doubt about the index data.', 'The search gives a good design, not proven to be the best. All of this is simulation: no coating was made.'] },
      sources: [FROM.measured],
    };
  }

  // ------------------------------------------------------------------ The answer
  const CARDS = { calc, test, search, limits, index, assume };
  async function show(part, record = {}) {
    record ||= {};
    const C = window.ElyvrisCoating, E = window.CoatingEngine, end = Date.now() + 15e3;
    while (!(C && !C.busy && C.read().ready) && Date.now() < end) await new Promise((done) => setTimeout(done, 60));
    if (!C || C.busy || !C.read().ready) return { problem: 'Coatings is still busy. Ask me again in a moment.' };
    const now = C.read();
    if (!now.nominal) return { problem: 'There are no material data for this band, so there is nothing to explain.' };
    if (part.startsWith('symbol ')) {
      const letter = part.slice(7), rows = [...(record.part === 'test' ? whereTest() : []), ...whereCalc(now.goal.angle), ...whereTest()].filter(([s]) => s.normalize('NFC').split(/,\s*/).includes(letter));
      return rows.length ? { say: 'that one:', card: { where: rows.slice(0, 1) }, sources: [], chips: [PARTS[record.part] || PARTS.calc] } : { problem: 'That letter is not on my card.' };
    }
    const same = Boolean(record.key) && record.key === keyOf(now), made = await (CARDS[part] || calc)({ C, E, now, record, same });
    if (made.problem) return made;
    const next = { calc: ['index', 'search', 'test'], test: ['calc', 'limits', 'assume'], search: ['calc', 'test', 'limits'], limits: ['test', 'calc'], index: ['calc', 'assume'], assume: ['calc', 'test'] }[part] || [];
    return { ...made, ...(record.key && !same && { say: 'heads up: the design changed since my answer. this is for the one on the page now:' }), chips: made.chips || next.map((x) => PARTS[x]) };
  }

  window.NuWorking = { read, doubts, show, keyOf, matrices, power, PARTS, clean, plainly, complex, round, plus, less, times, over, size2 };      // from clean on: for nu-sphere.js
})();
