/*
 * The second part of the checks of Nu, after check-nu-questions.mjs. The next step after a coating is in check-nu-coating-steps.mjs.
 * Several files, because each has a time limit.
 *
 * Part 6 checks the coating job (nu-coating.js): design, test, improve in one request. The pass rates come from a separate GPU program.
 * Part 7 checks "how did you get that?" (nu-working.js): which questions it takes, and whether the printed numbers give the printed result.
 * Part 8 checks the same after a sphere answer (nu-sphere.js), against numbers from a separate SciPy program and the labels of the Atlas.
 * Part 9 checks the next step that Nu suggests (nu-next.js): the reason, the sentence of the button, the order, and when Nu says nothing.
 * Runs in the browser with the other checks (browser-checks.mjs).
 */

let checks = 0;
const fail = (label, got, expected) => { throw new Error(`${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expected)}`); };
const same = (got, expected, label) => { if (JSON.stringify(got) !== JSON.stringify(expected)) fail(label, got, expected); checks++; };
const near = (got, expected, most, label) => { if (!(Math.abs(got - expected) <= most)) fail(label, got, `${expected} ± ${most}`); checks++; };

async function open(page, hash = '') {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:1200px;height:900px;';
  frame.src = new URL(`../${page}?check=${Date.now()}`, import.meta.url).href + hash;
  const loaded = new Promise((done) => frame.addEventListener('load', done, { once: true }));
  document.body.append(frame);
  await loaded;
  return frame;
}

// [question, topic, what the first action must contain]. No third part: Nu must do nothing.
const contains = (whole, part) => Object.entries(part).every(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? contains(whole?.[k] ?? {}, v) : JSON.stringify(whole?.[k]) === JSON.stringify(v)));
const numberOf = (text, pattern) => Number(pattern.exec(text)?.[1].replace('−', '-'));
const coatings = await open('coating.html'), reader = coatings.contentWindow.NuTools;

// Part 6: design, test and improve in one request.
const MIRROR = 'design a mirror for 500 to 600 nm, test it against thickness errors, and improve it if it is weak';
const planOf = (r, text) => { const u = r.understand(text); return u.actions?.[0]?.do === 'coating_job' ? u.actions[0].plan : u.topic; };
for (const [text, wanted] of [
  [MIRROR, { improve: true, always: false, design: { goal: 'hr', from: 500, to: 600, count: 8 } }],
  ['Design a mirror for 500 to 600 nm. Test it against thickness errors. Improve it if it is weak.', { improve: true, design: { goal: 'hr', from: 500, to: 600 } }],
  ['could you design a mirror for 500 to 600 nm, test it and improve it if it is weak?', { improve: true, design: { goal: 'hr' } }],
  ['make a mirror for 1064 nm and test it with 3% thickness errors', { improve: false, spread: 0.03, design: { goal: 'hr', from: 1032, to: 1096 } }],
  ['make me a robust mirror for 1550 nm', { improve: true, design: { goal: 'hr' } }],
  ['design an anti-reflection coating 400 to 700 nm that survives 3 % thickness errors', { improve: true, spread: 0.03, design: { goal: 'ar', from: 400, to: 700, count: 4 } }],
  ['design a mirror 500-600 nm with at least 99.5% reflectance, 2% thickness error, 95% of the coatings must pass', { spread: 0.02, target: 0.95, limit: { value: 0.995, mean: false } }],
  ['design a mirror for 500 to 600 nm, never below 99.5 %, test it and improve it', { always: true, limit: { value: 0.995, mean: false } }],
  ['design an AR coating 450 to 650 nm, never above 1 %, test it', { improve: false, limit: { value: 0.01, mean: false } }],
  ['design a mirror with mean reflectance above 99 % from 500 to 600 nm, test and improve it', { limit: { value: 0.99, mean: true } }],
  ['design a mirror 500 to 600 nm with 2 % thickness errors and 1.5 % run errors, improve it', { spread: 0.02, run: 0.015 }],
  ['design a mirror from 500 to 600 nm with 12 layers, test it and improve it', { most: 12, design: { count: 12 } }],
  ['design a mirror from 500 to 600 nm with at most 16 layers, test it, improve it if needed', { most: 16, design: { count: 8 } }],
  ['design an antireflection coating for silicon from 400 to 700 nm with 4 layers, then test the tolerance', { improve: false, most: 4, design: { goal: 'ar', from: 400, to: 700, count: 4, substrate: 'Si' } }],
  ['design a 30 % beam splitter from 450 to 650 nm and test it with 1 % errors', { spread: 0.01, design: { goal: 'split', share: 30 } }],
  ['design a mirror 500 to 600 nm, 2 %, test it', 'jobPercent'], ['design a mirror for 500 to 600 nm with 5 nm thickness errors', 'jobNm'],
  ['design a mirror for 500 to 600 nm, 40 % errors, test it', 'jobErrors'], ['design a mirror 500 to 600 nm with at most 0.5 %, test it', 'jobLimit'],
  ['design a short-pass filter at 600 nm with 98 % transmission, test it', 'jobLimitFilter'], ['design a 50/50 beam splitter from 450 to 650 nm within 3 %, test it', 'jobLimitFilter'],
  // Not this job
  ['design a mirror from 500 to 600 nm', 'coated'], ['design a mirror from 500 to 600 nm but do not test it', 'coated'], ['design a mirror 500 to 600 nm with no errors', 'coated'],
  ['design a mirror from 500 to 600 nm and make a joke', 'several'], ['design a bandpass filter at 550 nm and test it', 'coated'], ['test it', 'coated'], ['test it with 3 % errors', 'coated'], ['improve it', 'coated'],
  ['why does my mirror fail the test?', 'unknown'], ['improve the sphere', 'unknown']]) {
  const got = planOf(reader, text); same(typeof wanted === 'string' ? got : typeof got === 'object' && contains(got, wanted), typeof wanted === 'string' ? wanted : true, `“${text}”`);
}
for (const text of ['test and improve this', 'make this coating robust', 'test it with 3 % errors and improve it']) { const got = planOf(reader, text); same([got.improve, got.always, 'design' in got], [true, true, false], text); }
// On another page Nu goes to Coatings first, and never takes "it" for a coating.
const elsewhere = await open('atlas.html');
same((await elsewhere.contentWindow.NuTools.run(elsewhere.contentWindow.NuTools.understand(MIRROR).actions)).go, 'coating', 'from the Atlas to Coatings');
same(typeof planOf(elsewhere.contentWindow.NuTools, 'test and improve this'), 'string', 'no coating on the Atlas'); elsewhere.remove();

const bench = async (frame) => { const w = frame.contentWindow; for (let i = 0; i < 200 && !(w.ElyvrisCoating && !w.ElyvrisCoating.busy); i++) await new Promise((done) => setTimeout(done, 50)); return { w, C: w.ElyvrisCoating, job: async (text) => { const r = await w.NuTools.run(w.NuTools.understand(text).actions); return { ...r, text: r.results.map((x) => x.text).join('\n') }; } }; };
// Part 7: the working. Read the numbers as a visitor does, calculate them by hand, and compare.
const number = (s) => Number(s.replace('−', '-'));
const complexOf = (s) => { const m = /^(−?[\d.]+)(?: ([+−]) ([\d.]+)i)?$/.exec(s.trim()); return [number(m[1]), m[2] ? (m[2] === '+' ? 1 : -1) * Number(m[3]) : 0]; };
function byHand(numbers, tag = '') {      // R in per cent from the printed B, C and η₀
  const [B, C] = numbers[`B, C${tag}`].split(', ').map((x) => complexOf(x.split(' = ')[1])), e = numbers[`η₀, η_sub${tag}`] ? Number(numbers[`η₀, η_sub${tag}`].split(',')[0]) : 1;
  return 100 * Math.hypot(e * B[0] - C[0], e * B[1] - C[1]) ** 2 / Math.hypot(e * B[0] + C[0], e * B[1] + C[1]) ** 2;
}
const result = (s) => numberOf(s, /= ([\d.]+) %$/);
async function workingOf(w, r) {
  const card = async (part) => Object.fromEntries((await w.NuWorking.show(part, r.work)).card.numbers), calc = await card('calc'), tested = await card('test'), search = await card('search'), limits = await card('limits');
  near(result(calc.R), 99.79, 0.006, 'working: R at the worst wavelength'); near(byHand(calc), result(calc.R), 0.0051, 'working: R by hand from the printed B and C');
  const d = /2π·\(([\d.]+) − [\d.]+i\)·([\d.]+)\/([\d.]+) = ([\d.]+) rad/.exec(calc['δ₁']); near(2 * Math.PI * d[1] * d[2] / d[3], Number(d[4]), 0.00051, 'working: the phase by hand');
  same([/Mean R 99\.92 %/.test(calc['whole band']), numberOf(tested.passed, /^(\d+) of 1000/)], [true, Math.round(1000 * r.work.pass)], 'working: the numbers of the answer, from the same random coatings');
  same([/8: misses .*16: 41 % pass; 20: 97 % pass/.test(search['layers tried']), /lowest R is 99\.77 %; here it is 99\.79 %/.test(search['quarter waves']), /^Me\./.test(limits['who chose it']), /My choice/.test(limits.enough)], [true, true, true, true], 'working: the search and the limit');
}
const passes = (r) => numberOf(r.text, /Last check with 1000 new random coatings: (\d+(?:\.\d+)?) %/);
await Promise.all([(async () => {
  const { w, C, job } = await bench(coatings), old = w.location.hash, r = await job(MIRROR), now = C.read();
  same([now.layers.length, now.spec, now.tol.pass > 0.9], [20, { mean: 0.99, worst: 0.99 }, true], 'the mirror: layers, limit and test on the page');
  near(passes(r), 97.5, 2, 'the mirror: coatings that pass');      // 40 000 coatings in the other program
  same([/8 and 12 layers: they miss/.test(r.text), /16 layers: mean R 99\.65 %, lowest 99\.22 %/.test(r.text), /20 layers: mean R 99\.92 %, lowest 99\.79 %/.test(r.text), /Examples, not your machine/.test(r.text), /Not in this test/.test(r.text)], Array(5).fill(true), 'the mirror: every step is told');
  same(r.chips.at(-1), 'How did you get that?', 'the button for the working');
  for (const chip of r.chips.slice(0, -1)) same(contains(planOf(w.NuTools, chip.say), { improve: true, limit: { value: 0.995 }, design: { goal: 'hr', from: 500, to: 600 } }), true, `the button “${chip.label}”`);
  await workingOf(w, r);
  // Asked from another page: Coatings opens with its first design, and the one of the answer comes back.
  const later = await open('coating.html'), lw = (await bench(later)).w, back = await lw.NuTools.run([{ do: 'coating_working', part: 'test', record: r.work }], { fromElsewhere: true });
  same([lw.ElyvrisCoating.read().layers.length, /^broke/.test(back.say), numberOf(Object.fromEntries(back.card.numbers).passed, /^(\d+) of/)], [20, true, Math.round(1000 * r.work.pass)], 'from another page: the same design and the same number'); later.remove();
  await w.NuTools.run([{ do: 'undo' }]); await new Promise((done) => setTimeout(done, 100));
  same((await w.NuWorking.show('calc', r.work)).say, 'heads up: the design changed since my answer. this is for the one on the page now:', 'a card for another design says so');
  same(/didn’t test this one/.test((await w.NuWorking.show('test', {})).say), true, 'no pass rate without a test');
  same([C.read().goal.kind, C.read().layers.length, decodeURIComponent(w.location.hash) === decodeURIComponent(old)], ['ar', 4, true], 'undo brings the first design back');
  // Settings of one job do not leak into the next one.
  await job('design a mirror 500 to 600 nm on sapphire at 45 degrees, at least 98 %, test it with 5 % errors');
  same([C.read().goal.angle, C.read().on, C.read().errors.spread, C.read().spec.worst], [45, 'Sapphire', 0.05, 0.98], 'what the sentence says is used');
  await job('design a mirror 500 to 600 nm and test it');
  same([C.read().goal.angle, C.read().on, C.read().errors.spread, C.read().spec.worst], [0, 'N-BK7', 0.02, 0.99], 'and gone in the next one');
})(), (async () => {
  const frame = await open('coating.html'), { w, C, job } = await bench(frame), r = await job('make this coating robust');
  same([C.read().layers.length, /65 % becomes 97 %/.test(r.text)], [4, true], 'the four layers: better thicknesses'); near(passes(r), 96.6, 2, 'the four layers: coatings that pass');
  const few = await job('design a mirror from 500 to 600 nm with 12 layers, test it and improve it');
  same([passes(few), C.read().layers.length, /You allowed 12 layers/.test(few.text), few.chips[0].label], [0, 12, true, 'Allow more layers'], 'a weak mirror stays called weak');
  w.document.getElementById('spec-worst').value = '95'; w.document.getElementById('spec-worst').dispatchEvent(new w.Event('change'));
  const typed = await job('design a mirror from 500 to 600 nm and test it'); same([C.read().spec.worst, /the one under Tolerance/.test(typed.text)], [0.95, true], 'a limit typed on the page counts');
  // A layer changed by hand during the test: the old result is not shown beside the new layers.
  w.document.getElementById('tolerance').click(); const box = w.document.querySelector('#rows input[type=number]'); box.value = '99'; box.dispatchEvent(new w.Event('input', { bubbles: true })); box.dispatchEvent(new w.Event('change', { bubbles: true }));
  for (let i = 0; i < 200 && C.busy; i++) await new Promise((done) => setTimeout(done, 50));
  same([C.read().tol, /changed during the calculation/.test(w.document.getElementById('tol-result').textContent)], [null, true], 'no result for a design that is gone');
  same(/Mirror, 300 to 400 nm/.test((await job('design a mirror 300 to 400 nm')).text), true, 'old layers without data do not stop an ultraviolet mirror');
  frame.remove();
})()]);
// Two designs whose R comes from the separate GPU program: a mirror on sapphire for p light at 45°, and silver under two films at 30° (s).
await Promise.all([[{ g: 'hr', f: 500, t: 600, a: 45, p: 'p', s: 'Sapphire', l: [66.7, 116.4, 66.5, 116.4, 66.5, 116.4, 66.4, 116.4, 66.4, 116.4, 66.5, 116.4, 66.5, 116.3, 66.6, 116.2, 66.8, 116.3].map((d, i) => [i % 2 ? 'MgF2' : 'Ta2O5', d]), q: [0.95, 0.95] }, 96.441, 98.85],
  [{ g: 'hr', f: 500, t: 700, a: 30, p: 's', s: 'FusedSilica', l: [['Ta2O5', 60], ['MgF2', 100], ['Ag', 60], ['Cr', 5]], q: [0.97, 0.96] }, 98.925, 99.28]].map(async ([link, worst, mean], i) => {
  const frame = await open('coating.html', `#d=${encodeURIComponent(JSON.stringify({ m: ['MgF2', 'Ta2O5'], c: link.l.length, k: 5, e: [0.02, 0.01, 0.01], n: 300, ...link }))}`), { w } = await bench(frame);
  const numbers = Object.fromEntries((await w.NuWorking.show('calc')).card.numbers); near(result(numbers.R), worst, 0.0051, `working, design ${i}: R`); near(byHand(numbers), result(numbers.R), 0.0051, `working, design ${i}: by hand`); near(numberOf(numbers['whole band'], /Mean R ([\d.]+) %/), mean, 0.006, `working, design ${i}: mean`);
  frame.remove();
}));
// Which questions ask for the working of the last answer, and which do not.
const JOB = { kind: 'job', spec: { mean: 0.99, worst: 0.99 }, target: 0.9 }, partOf = (text, work) => { const u = reader.understand(text, { work }); return u.topic === 'showWork' ? u.actions[0].part : null; };
for (const [part, list] of Object.entries({
  test: ['how did you get that?', 'how did u get this', 'how do you know?', 'show me your work', 'show me the maths', 'explain the calculation', 'what formula did you use?', 'which method?', 'where do these numbers come from?', 'are you sure?', 'prove it', 'why 97%?', 'why only 41 %?', 'how did you test it?', 'how did you calculate the yield?', 'walk me through it', 'explain that', 'how?', 'what does pass mean?', 'why does it fail?', 'can you explain how you got that?', 'so how did you get 97 %?', 'and how did you get this number?'],
  limits: ['why 99%?', 'why 90 %', 'why this limit?', 'who chose the limit?'], search: ['why 20 layers?', 'how did you find the layers?', 'how did you choose the materials?', 'how did you improve it?'],
  assume: ['what did you assume?', 'what did you leave out?', 'is this measured?', 'how accurate is it?', 'can i trust this?'], index: ['what refractive index did you use?', 'which refractive indices?'], calc: ['how is R calculated?', 'how is the reflectance calculated?'], 'symbol δ': ['what is delta?'] })) for (const text of list) same(partOf(text, { last: JOB, fresh: true }), part, `“${text}” after a coating`);
for (const text of ['how does a mirror work?', 'how does an anti-reflection coating work?', 'why is the sky blue?', 'how do i make this coating?', 'how can i improve it?', 'test it', 'improve it', 'why does glass reflect 4 %?', 'what is the refractive index of gold?', 'how is a rainbow made?', 'how did you find me?', 'how were you made?', 'how many layers?', 'what is reflectance?', 'how is a coating tested?', 'explain the transfer matrix method', 'what is the diffraction limit?', 'why did you choose purple?', 'did you test it?', 'what is your favourite layer?', 'is this real life?']) same([partOf(text, { last: JOB, fresh: true }), partOf(text)], [null, null], `“${text}” is another question`);
same([partOf('why 0.5 %?', { last: { kind: 'design', spec: { mean: 0.005, worst: 0.01 } }, fresh: true }), partOf('how did you get that?', { last: { kind: 'design' }, fresh: true }), partOf('how did you get that?'), partOf('are you sure?')], ['limits', 'calc', null, null], 'after a design without a test, and after nothing');
same(reader.understand('show me the formula', { equation: { last: 'kerker', fresh: true }, work: { last: JOB, fresh: false } }).topic, 'equation', 'an equation card that came later goes first');
// On Coatings a band is enough, but other topics must not change the design.
for (const text of ['for my camera lens 400 to 700 nm', 'use hfo2 at 355 nm', 'coating 400-700 nm with at most 8 layers', 'coating for my microscope objective 400-700 nm', 'cover 500 to 900 nm']) same(reader.understand(text).actions?.[0]?.do, 'coating_design', text);
for (const text of ['skin depth of silver at 500 nm', 'find a paper about resonance at 600 nm', 'magnetic dipole at 600 nm', 'best particle for 633 nm laser', 'compare silicon and gold spheres at 600 nm']) same(reader.understand(text).actions?.some((x) => /^coating/.test(x.do)) || false, false, `${text}: no coating`);
coatings.remove();

// Part 8: the working behind a sphere answer. [block, medium, radius, wavelength, multipole, Re and Im of the coefficient, its Q, Q_sca]: a separate SciPy program.
const BALLS = [
  ['Si_Green2008', 'air', 100, 770.3, 'MD', 0.956692, -0.017518, 8.25659, 9.62613], ['Si_Green2008', 'water', 150, 701.4, 'EQ', 0.799952, -0.366578, 2.42075, 3.25379],
  ['Au_JohnsonChristy1972', 'air', 40, 525.25, 'ED', 0.092902, -0.115952, 0.57852, 0.57880], ['Ag_McPeak2015', 'water', 61, 402.8, 'EQ', 0.797656, -0.072467, 3.95268, 7.13376],
  ['TiO2_Jolivet2023', 'silica', 210, 612.7, 'MQ', 0.872629, 0.333388, 0.88559, 4.57321], ['Al_Rakic1995', 'air', 120, 455.5, 'ED', 0.669284, -0.439521, 1.40393, 2.59348],
  ['GaP_AspnesStudna1983', 'air', 250, 640.2, 'MO', 0.000590, 0.024286, 0.00137, 3.12801], ['Ge_AspnesStudna1983', 'silica', 90, 810.9, 'MD', 0.382013, 0.252740, 1.22592, 3.51959],
];
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], take = (a, b) => [a[0] - b[0], a[1] - b[1]], ratio = (a, b) => { const s = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / s, (a[1] * b[0] - a[0] * b[1]) / s]; };
const lobby = await open('index.html'), hw = lobby.contentWindow, Ball = hw.NuSphere;
await hw.NuGoal.ready();
const rowsOf = (shown) => Object.fromEntries(shown.card.numbers);
await Promise.all(BALLS.map(async ([block, medium, radius, wave, tag, re, im, part, all]) => {
  const label = `sphere working, ${block} ${radius} nm`, card = rowsOf(await Ball.show('calc', { kind: 'sphere', ask: 'why', block, medium, radius, wave, own: wave, tag }));
  const kind = tag[0] === 'E' ? 'a' : 'b', n = 'DQO'.indexOf(tag[1]) + 1, i = '₀₁₂₃'[n], c = complexOf(card[`${kind}${i}`].split(',')[0]), Q = numberOf(Object.entries(card).find(([key]) => /pole$/.test(key))[1], /= ([\d.]+)$/);
  near(c[0], re, 0.0006, `${label}: real part`); near(c[1], im, 0.0006, `${label}: imaginary part`); near(Q, part, 0.00051, `${label}: Q of the multipole`); near(numberOf(card.Q_sca, /^([\d.]+)/), all, 0.00051, `${label}: Q_sca`);
  // By hand, from nothing but the printed numbers.
  const D = complexOf(card[`D${i}`]), m = complexOf(card.m), [psi, dpsi] = card[`ψ${i}, ψ${i}′`].split(', ').map(number), [xi, dxi] = card[`ξ${i}, ξ${i}′`].split(', ').map(complexOf), F = kind === 'a' ? D : mul(m, D), H = kind === 'a' ? m : [1, 0];
  const hand = ratio(take([F[0] * psi, F[1] * psi], [H[0] * dpsi, H[1] * dpsi]), take(mul(F, xi), mul(H, dxi))), x = numberOf(card.x, /= ([\d.]+)$/), square = numberOf(card[`${kind}${i}`], /² = ([\d.]+?)\. /);
  near(Math.hypot(hand[0] - c[0], hand[1] - c[1]), 0, 0.0011, `${label}: the coefficient by hand`); near((2 / x ** 2) * (2 * n + 1) * square, Q, 0.00051, `${label}: Q by hand`);
}));
// The reasons for the name lead to the label of the Atlas, which was made in Python.
await Promise.all(['Au_JohnsonChristy1972', 'Ag_McPeak2015', 'Al_Rakic1995', 'Si_Green2008', 'Ge_AspnesStudna1983'].flatMap((p) => ['air', 'water'].map(async (m) => {
  const d = await hw.NuGoal.block(`${p}__${m}`), all = [...d.resonance, ...d.not_plasmon];
  for (let i = 3; i < all.length; i += Math.ceil(all.length / 25)) {
    const L = all[i], row = rowsOf(await Ball.show('name', { kind: 'sphere', ask: 'why', block: p, medium: m, radius: L[1], wave: L[0], own: L[0], tag: L[2] })), says = /Both rules hold/.test(row.so) ? 'localized surface plasmon' : /One rule fails/.test(row.so) ? 'metallic feature (not a plasmon)' : /magnetic mode/.test(row.so) ? 'magnetic mode (metallic particle)' : 'dielectric Mie resonance';
    same([says, row['Atlas label']], [d.label_names[L[3]], d.label_names[L[3]]], `name of ${p} in ${m}, ${L[1]} nm, ${L[0]} nm`);
  }
})));
// From a question to the card, for every kind of sphere answer. Works on every page, also after a wish.
const SPHERE_ASKS = [
  ['why is there a peak at 770 nm for a silicon sphere in air, radius 100 nm', 'calc', 'λ', /^770\.3 nm, the peak/], ['why is there a dip at 670 nm for a silicon sphere in air, radius 120 nm', 'calc', 'λ', /^670\.49 nm, the dip/],
  ['how narrow is the peak at 600 nm for a silicon sphere in air, radius 100 nm', 'width', 'Δλ', /= 106\.5 nm/], ['explain the spectrum of a silicon sphere in air, radius 100 nm', 'peak', 'λ_top', /= 770\.3 nm/],
  ['how does the peak at 770 nm move in water for a silicon sphere in air, radius 100 nm', 'move', 'end', /in water: 775\.6 nm, a shift of 4\.9 nm/], ['which silicon sphere has a magnetic dipole at 600 nm?', 'search', 'chosen', /^radius 73 nm, at 598\.3 nm/],
  ['which sphere has an anapole at 500 nm?', 'search', 'chosen', /^radius 167 nm/], ['which silicon sphere has a kerker point at 700 nm?', 'search', 'chosen', /^radius 81 nm/], ['which material scatters most at 400 nm with radius 60 nm?', 'search', 'Ag', /Q_sca = 6\.199/],
];
for (const [question, , key, pattern] of SPHERE_ASKS) {
  const T = hw.NuTools, r = await T.run(T.understand(question).actions), u = T.understand('how did you get that?', { work: { last: r.work, fresh: true } }), s = await T.run(u.actions, { fromElsewhere: true });
  same([r.chips.at(-1), u.actions[0].do, s.card.about, s.sources.length > 0, s.chips.length > 0, pattern.test(rowsOf(s)[key])], ['How did you get that?', 'sphere_working', 'sphere', true, true, true], `the working of: ${question}`);
}
const DIP = { kind: 'sphere', ask: 'dip', block: 'Si_Green2008', medium: 'air', radius: 120, wave: 670.49, tag: 'ED' }, gap = await Ball.show('name', DIP);
same([/^a dip is no resonance/.test(gap.say), gap.card], [true, undefined], 'a dip gets no name');
// The plasmon rules and their source: Maier prints rule 1 for the dipole; rule 2 is the Atlas' own. Read on the pages of the book.
const plasmon = await Ball.show('name', { kind: 'sphere', ask: 'why', block: 'Au_JohnsonChristy1972', medium: 'air', radius: 40, wave: 525.3, own: 525.3, tag: 'ED' }), four = await Ball.show('name', { kind: 'sphere', ask: 'why', block: 'Ag_JohnsonChristy1972', medium: 'air', radius: 53, wave: 354, own: 354.03, tag: 'EQ' }), glassy = await Ball.show('name', { kind: 'sphere', ask: 'why', block: 'Si_Green2008', medium: 'air', radius: 100, wave: 770.3, own: 770.7, tag: 'MD' });
same([plasmon.sources[0].page, /Eqs\. 5\.1–5\.4, p\. 67 Eq\. 5\.28, p\. 86/.test(four.sources.map((s) => s.page).join(' ')), glassy.sources.some((s) => /Maier/.test(s.work))], ['ch. 5, Eq. 5.8, p. 68', true, false], 'the pages of Maier: dipole, quadrupole, and none for a Mie resonance');
same([plasmon, four, glassy].map((s) => [s.card.assume.some((t) => /^Rule 2 is a choice of the Atlas/.test(t)), s.card.assume.some((t) => /^Maier prints rule 1 for the dipole only/.test(t)), s.card.assume.some((t) => /exact only/.test(t))]), [[true, false, false], [true, true, false], [false, false, false]], 'what comes from the book and what does not');
// "strongest" only when no other multipole scatters more there.
same([plasmon, four].map((s) => [rowsOf(s).strongest, rowsOf(s)['this multipole'], rowsOf(s)['strongest there']].map((t) => t && t.replace(/:.*/, ''))), [['electric dipole', undefined, undefined], [undefined, 'electric quadrupole', 'electric dipole']], 'the label of a multipole that is not the strongest');
same(/only the electric quadrupole, without/.test((await Ball.show('width', { kind: 'sphere', ask: 'width', block: 'Ag_JohnsonChristy1972', medium: 'air', radius: 53, wave: 354.03, own: 354.03, tag: 'EQ' })).card.method), true, 'the width names its multipole');
{ const d = await hw.NuGoal.block('Au_JohnsonChristy1972__air'), top = hw.NuWhy.features(d, 5).filter((f) => f.kind === 'peak').sort((x, y) => y.Q - x.Q)[0], [n, k] = hw.NuGoal.optics(d, top.wave).index; near(n * n - k * k, -3.9, 0.05, 'the gold example on the card'); }
// Three equal printed numbers cannot give the top of a level peak.
const level = rowsOf(await Ball.show('peak', { kind: 'sphere', ask: 'why', block: 'Au_McPeak2015', medium: 'air', radius: 260, wave: 588.5, own: 588.5, tag: 'EO' })), q3 = level['Q₋, Q₀, Q₊'].split(' at ')[0].split(', ').map(number);
near((q3[0] - q3[2]) / (2 * (q3[0] - 2 * q3[1] + q3[2])), numberOf(level.λ_top, /\+ (−?[\d.]+) =/) || -numberOf(level.λ_top, /− ([\d.]+) =/), 0.0101, 'a level peak by hand');
// Which questions ask for the working of the last sphere, and which do not.
const PEAK = { kind: 'sphere', ask: 'why', block: 'Si_Green2008', medium: 'air', radius: 100, wave: 770.3, own: 770.7, tag: 'MD' }, sphereOf = (text, last = PEAK, fresh = true) => { const u = reader.understand(text, { work: { last, fresh } }), a = u.actions?.[0]; return a?.do === 'sphere_working' ? a.part + (a.wave ? ` ${a.wave}` : '') : null; };
for (const [part, list] of Object.entries({
  calc: ['how did you get that?', 'how do you know?', 'show me the maths', 'what formula did you use?', 'why 86%?', 'are you sure?', 'prove it', 'why?', 'how is the scattering calculated?', 'how did you calculate q?', 'did you use mie theory?', 'where does the 86% come from?', 'ok but how did you calculate that'],
  'calc 577': ['show me the maths of the peak at 577 nm', 'how is the peak at 577 nm calculated?'], peak: ['how did you find the peak?'], width: ['how did you get the width?', 'how did you get the quality factor?'], name: ['is it a plasmon?', 'why is it a magnetic dipole?', 'how do you know which multipole it is?'],
  assume: ['what did you assume?', 'is this measured?', 'how accurate is it?', 'can i trust this?'], index: ['which refractive index did you use?'], 'symbol ψ': ['what is psi?'], 'symbol x': ['what is x?'] })) for (const text of list) same(sphereOf(text), part, `after a sphere: ${text}`);
for (const text of ['what is a plasmon?', 'what is mie scattering?', 'explain mie theory', 'how is a rainbow made?', 'how were you made?', 'why is the sky blue?', 'what happens in water?', 'make it bigger', 'why is there a peak at 611 nm?', 'which sphere resonates at 600 nm?', 'what is the anapole condition?', 'what is the refractive index of gold?', 'how do i make a sphere?', 'what is the size parameter?']) same(sphereOf(text), null, `after a sphere, not the working: ${text}`);
same([sphereOf('how did you get that?', PEAK, false), sphereOf('how did you find it?', { ...PEAK, ask: 'goal', goal: { wave: 600, materials: ['si'] } }), sphereOf('how did you get that?', JOB), partOf('how did you get that?', { last: JOB, fresh: true })], [null, 'search', null, 'test'], 'an old answer, a search, and a coating answer');
lobby.remove();

// Part 9: the next step (nu-next.js). The numbers in the reasons come from separate programs: SciPy for spheres, Fresnel coefficients for coatings.
sessionStorage.removeItem('elyvris-nu-chat');      // all test pages share one tab, so Nu would remember the suggestions of the earlier parts
const start = await open('atlas.html'), nw = start.contentWindow, Next = nw.NuNext, NT = nw.NuTools;
await nw.NuGoal.ready();
const after = async (text, options) => { const r = await NT.run(NT.understand(text).actions); return Next.after(r.work, options); };
for (const [question, key, pattern] of [
  ['why is there a peak at 770 nm for a silicon sphere in air, radius 100 nm', /^size/, /yours is 5 nm \(5 %\) bigger, the magnetic dipole peak at 771 nm moves by about 60 % of its width/],      // SciPy: 33 of 54 nm
  ['why is there a peak at 520 nm for a gold sphere in air, radius 40 nm', /^water/, /electric dipole peak at 525 nm moves about 3[45] nm towards the red/],      // SciPy: 34.6 nm
  ['which silicon sphere has a kerker point at 700 nm?', /^size/, /the Kerker point sits at 729 nm. See what is left of it at 701 nm/],
  ['which sphere has an anapole at 500 nm?', /^size/, /the anapole sits at 519 nm/], ['which material scatters most at 400 nm with radius 60 nm?', /^own/, /silver sphere of this size has its own peak at 41[67] nm/],
  ['why is there a peak at 760 nm for a germanium sphere in air, radius 100 nm', /^size/, /moves by about 27 nm/],
]) { const step = await after(question); same([key.test(step.key), pattern.test(step.text)], [true, true], `next step after: ${question}: ${step.text}`); }
for (const quiet of ['explain the spectrum of a silicon sphere in air, radius 10 nm', 'why is there a dip at 670 nm for a silicon sphere in air, radius 120 nm', 'why is there a peak at 500 nm for a germanium sphere in air, radius 100 nm', 'which material absorbs most at 400 nm with radius 60 nm?']) same(await after(quiet), null, `no next step after: ${quiet}`);
// Every stepsOf ends, repeats nothing, and every button is understood as what it promises.
const DOES = { size: 'explain_sphere', water: 'explain_sphere', pure: 'goal_sphere', loss: 'goal_sphere', studio: 'add_sentence' };
await Promise.all([['Si_Green2008', 'air', 100], ['Si_Green2008', 'silica', 170], ['Au_JohnsonChristy1972', 'air', 25], ['Ag_JohnsonChristy1972', 'water', 60], ['TiO2_Jolivet2023', 'air', 220], ['GaP_AspnesStudna1983', 'water', 140], ['Ge_AspnesStudna1983', 'air', 120], ['Al_Rakic1995', 'air', 90]].map(async ([block, medium, radius]) => {
  const d = await nw.NuGoal.block(`${block}__${medium}`);
  for (const peak of nw.NuWhy.features(d, radius).filter((f) => f.kind === 'peak')) {
    const { work } = await nw.NuWhy.answer({ ask: 'why', kind: 'peak', wave: Math.round(peak.wave), block, medium, radius }), seen = [];
    for (let step; seen.length < 9 && (step = await Next.after(work, { seen }));) {
      const kind = step.key.split(' ')[0], action = NT.understand(step.say).actions?.[0], q = action?.question;
      same([seen.includes(step.key), action?.do, kind === 'size' ? q.radius === radius && q.toRadius === Math.round(radius * 1.05) && q.medium === medium : kind === 'water' ? q.radius === radius && q.toMedium === 'water' : true], [false, DOES[kind], true], `${block} ${radius} nm, ${step.key}: ${step.say}`);
      seen.push(step.key);
    }
    same(seen.at(-1), 'studio', `${block} ${radius} nm: the last step`);
  }
}));
// A "what if" about the size does not change the sphere that the next step is about; water does.
const larger = await after('What happens to the peak at 771 nm if the radius is 5 nm bigger for a silicon sphere in air, radius 100 nm');
same([larger.key, /radius 100 nm$/.test(larger.say)], ['water Si_Green2008 MD', true], 'after the size: water, for the sphere of before');
same((await after('How does the peak at 771 nm move in water for a silicon sphere in air, radius 100 nm', { seen: ['size Si_Green2008 MD'] })).key, 'studio', 'after water: not water again');
// In the chat: the suggestion, "yes", and the direct question.
for (const text of ['what next?', 'what should i do next?', 'what else should I do next?', 'whats next', 'next step?', 'what now', 'what would you suggest?', 'any suggestions?', 'so what do i do now?', 'where do we go from here?', 'what are the next steps?']) same(Next.asks(NT.normal(text)), true, `asks for a next step: ${text}`);
for (const text of ['what is next to the sphere?', 'put a cube next to it', 'what is the next order after the dipole?', 'what do you suggest for 532 nm?', 'what is now on the screen?', 'what happens next to a mirror?', 'what is a plasmon?', 'next to the sphere add a cube', 'what should i do']) same(Next.asks(NT.normal(text)), false, `does not ask for a next step: ${text}`);
const nchat = nw.NuChat, nsay = async (text) => { await nchat.send(text); return nchat.state.turns.at(-1); };
nchat.open({ focus: false });
const nlog = [...nw.document.querySelectorAll('*')].map((el) => el.shadowRoot?.querySelector('.log')).find(Boolean), hurry = setInterval(() => nlog.click(), 60);
let step = await nsay('why is there a peak at 770 nm for a silicon sphere in air, radius 100 nm');
same([step.next?.key, nlog.querySelectorAll('.next button').length, step.chips.some((c) => /bigger/i.test(c.label || c))], ['size Si_Green2008 MD', 1, false], 'the suggestion, with one button, and no second button for the same');
same(((await nsay('how did you get that?')).next), undefined, 'no suggestion under the working');
same([(await nsay('what next?')).next?.key, (await nsay('what next?')).next?.key, (await nsay('what next?')).next?.key, (await nsay('what next?')).next], ['size Si_Green2008 MD', 'water Si_Green2008 MD', 'studio', undefined], 'asked directly: every step that is left, then nothing');
await nsay('why is there a peak at 520 nm for a gold sphere in air, radius 40 nm'); step = await nsay('what next?');
same(step.next?.key, 'water Au_JohnsonChristy1972 ED', 'gold: water first'); step = await nsay('yes');
same([/In water it goes to 560 nm/.test(step.results?.[0]?.text || ''), (await nsay('what next?')).next?.key], [true, 'studio'], '"yes" does the step, and it does not come back');
for (const other of ['why is there a peak at 416 nm for a silver sphere in air, radius 60 nm', 'why is there a peak at 575 nm for a silicon sphere in air, radius 100 nm', 'why is there a peak at 611 nm for a silicon sphere in air, radius 100 nm', 'which silicon sphere has a kerker point at 700 nm?']) step = await nsay(other);
same(step.next, undefined, 'after three suggestions that nobody took, Nu waits'); same(Boolean((await nsay('what next?')).next), true, 'until it is asked');
nlog.getRootNode().querySelector('.again').click(); step = await nsay('why is there a peak at 770 nm for a silicon sphere in air, radius 100 nm');
same(step.next?.key, 'size Si_Green2008 MD', 'a new chat starts from the beginning');
clearInterval(hurry); start.remove();

// The two buttons under an answer keep the material and the radius, for every material.
const studio = await open('studio.html'), sw = studio.contentWindow;
for (let i = 0; i < 100 && !(sw.ElyvrisStudio && sw.ElyvrisStudioCode && sw.document.querySelector('#shape-list li')); i++) await new Promise((done) => setTimeout(done, 50));
for (const [name, key] of [['silicon', 'si'], ['tio2', 'tio2'], ['gold', 'au'], ['silver', 'ag'], ['aluminium', 'al'], ['germanium', 'ge'], ['gap', 'gap']]) {
  const answer = await sw.NuTools.run(sw.NuTools.understand(`which ${name} sphere has an electric dipole at 600 nm in water?`).actions);
  const radius = Number(/radius (\d+) nm/.exec(answer.results[0].text)?.[1]);
  same(radius > 0, true, `${name}: a sphere is found`);
  const link = sw.NuTools.understand(answer.chips[0].say).actions[0];
  same([link.do, link.material, link.medium, link.radius], ['atlas_sphere', key, 'water', radius], `${name}: show it in the Atlas`);
  await sw.NuTools.run(sw.NuTools.understand(answer.chips[1].say).actions);
  const made = sw.ElyvrisStudio.shapes().at(-1);
  same([made.type, (made.material === 'custom' ? made.customName : made.material).toLowerCase(), made.radius], ['sphere', key, radius], `${name}: build it in the Studio`);
}
// A sphere built in the Studio leads to the Atlas.
sw.ElyvrisStudio.edit([]); await sw.NuTools.run(sw.NuTools.understand('make a silicon sphere, radius 100 nm').actions);
const seeIt = await sw.NuNext.after(null, { built: true });
same([/strongest peak near 77[01] nm/.test(seeIt.text), sw.NuTools.understand(seeIt.say).actions[0].do, await sw.NuNext.after(null)], [true, 'atlas_sphere', null], 'the Atlas calculates the sphere of the Studio');
same(sw.NuNext.others(seeIt, [{ label: 'Show its spectrum', say: 'x' }, { label: 'Undo', say: 'y' }]).map((c) => c.label), ['Undo'], 'no second button for the same step');
studio.remove();

export default `${checks} checks passed`;
