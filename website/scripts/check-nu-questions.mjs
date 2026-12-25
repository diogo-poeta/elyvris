/*
 * Questions that visitors ask Nu, and what must come out.
 *
 * Part 1 reads sentences, without doing anything. Part 2 searches for spheres and compares the
 * answers with a separate scan of the Mie spectrum. Part 3 talks to Nu on the Atlas page.
 * Part 4 checks what Nu says about peaks (nu-why.js) against the lists of the Atlas, which were made in Python.
 * Part 5 checks the equation cards (nu-equations.js) against numbers from a separate SciPy program.
 * Parts 6 to 9 are in check-nu-answers.mjs, notes (nu-note.js) in check-nu-notes.mjs.
 * Runs in the browser with the other checks (browser-checks.mjs). Add a line to QUESTIONS when
 * Nu misreads something, then correct nu-tools.js or nu-goal.js.
 */
import { sphere } from '../atlas-mie.js';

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
const goal = (more) => ({ do: 'goal_sphere', goal: more });
const atlas = (more) => ({ do: 'atlas_sphere', ...more });
const why = (more) => ({ do: 'explain_sphere', question: more });
const QUESTIONS = [
  // From a wish to a sphere
  ['what radius of silicon sphere has its magnetic dipole at 600 nm?', 'goal', goal({ wave: 600, materials: ['si'], tags: ['MD'] })],
  ['which sphere resonates at 550 nm?', 'goal', goal({ wave: 550, materials: [] })],
  ['find me a particle that scatters red light', 'goal', goal({ wave: 650, colour: 'red' })],
  ['resonance of gold at 600 nm', 'goal', goal({ wave: 600, materials: ['au'] })],
  ['how big should a silicon sphere be to resonate at 0.7 um?', 'goal', goal({ wave: 700, materials: ['si'] })],
  ['which silicon sphere has an electric dipole at 600 nm in water, diameter under 150 nm?', 'goal', goal({ wave: 600, medium: 'water', most: 75, tags: ['ED'] })],
  ['which sphere has an anapole at 500 nm?', 'goal', goal({ wave: 500, special: 'anapole' })],
  ['which material scatters most at 400 nm with radius 60 nm?', 'goal', goal({ wave: 400, radius: 60, rank: 'Q_sca' })],
  ['which sphere shows an anapole?', 'goalWave'],
  ['which pillar resonates at 600 nm?', 'goalSphere'],
  ['which copper sphere resonates at 600 nm?', 'goalMaterial'],
  ['which silicon sphere resonates at 600 nm in oil?', 'goalMedium'],
  // Two spheres
  ['compare silicon and tio2 spheres of 80 nm', 'radiusOrDiameter'],
  ['compare silicon and tio2 spheres, radius 80 nm', 'atlas', atlas({ material: 'si', other: 'tio2', radius: 80 })],
  ['compare gold and silver', 'atlas', atlas({ material: 'au', other: 'ag' })],
  ['compare with gold', 'atlas', atlas({ material: 'si', other: 'au', radius: 100 })],
  ['compare silicon in air and water', 'atlas', atlas({ material: 'si', other: 'si', medium: 'air', other_medium: 'water' })],
  // A wavelength is not a radius
  ['skin depth of gold at 600 nm', 'unknown'],      // nu-knowledge.js answers it: see below
  ['gold at 600 nm', 'unknown'],
  ['what about 1064 nm laser', 'unknown'],
  ['help me choose a coating for a 1064 nm laser', 'whichCoating'],
  ['coating for 1064 nm', 'whichCoating'],
  // What worked before must still work
  ['silicon sphere radius 80 nm', 'atlas', atlas({ material: 'si', radius: 80 })],
  ['titanium dioxide 90 nm radius', 'atlas', atlas({ material: 'tio2', radius: 90 })],
  ['silver, 50 nm radius', 'atlas', atlas({ material: 'ag', radius: 50 })],
  ['what about gold in water', 'atlas', atlas({ material: 'au', medium: 'water' })],
  ['in water', 'atlas', atlas({ material: 'si', medium: 'water' })],
  ['radius 120 nm', 'atlas', atlas({ radius: 120 })],
  ['make it bigger', 'atlas', atlas({ radius: 120 })],
  ['resonances of a silicon sphere 100 nm', 'radiusOrDiameter'],
  ['where is the peak?', 'read', { do: 'atlas_read' }],
  // Why a peak is there, and where it goes (the page shows silicon, radius 100 nm, in air)
  ['why is there a peak at 642 nm?', 'why', why({ block: 'Si_Green2008', medium: 'air', radius: 100, wave: 642, kind: 'peak', ask: 'why' })],
  ['what is this peak?', 'why', why({ ask: 'why' })],
  ['explain this spectrum', 'why', why({ ask: 'spectrum' })],
  ['what is the Q factor of this peak?', 'why', why({ ask: 'width' })],
  ['why is there a dip at 550 nm?', 'why', why({ wave: 550, kind: 'dip' })],
  ['what happens if I make the sphere bigger?', 'why', why({ ask: 'change', radius: 100, toRadius: 120 })],
  ['what happens if the radius is 150 nm?', 'why', why({ ask: 'change', radius: 100, toRadius: 150 })],
  ['what happens to the peak if the radius goes from 80 to 100 nm?', 'why', why({ radius: 80, toRadius: 100 })],
  ['how does the resonance move in water?', 'why', why({ ask: 'change', medium: 'air', toMedium: 'water' })],
  ['why does a gold sphere with radius 90 nm have a peak at 589 nm?', 'why', why({ block: 'Au_JohnsonChristy1972', radius: 90, wave: 589 })],
  ['what happens in air?', 'whySame'],
  ['why does a copper sphere of radius 50 nm have a peak at 600 nm?', 'goalMaterial'],
  // The same questions in other words
  ['hey nu can you explain this spectrum please', 'why', why({ ask: 'spectrum' })],
  ['help me understand this spectrum', 'why', why({ ask: 'spectrum' })],
  ['why is there such a sharp peak at 575 nm?', 'why', why({ wave: 575 })],
  ['why do I see a peak at 770 nm?', 'why', why({ wave: 770, ask: 'why' })],
  ['what kind of resonance is at 770 nm?', 'why', why({ wave: 770 })],
  ['is the peak at 770 nm a magnetic dipole?', 'why', why({ wave: 770 })],
  ['why is the magnetic dipole at 770 nm?', 'why', why({ wave: 770 })],
  ['what if I put it in water?', 'why', why({ toMedium: 'water' })],
  ['why is the electric dipole so broad?', 'why', why({ tag: 'ED', ask: 'width' })],
  ['why does a tiny gold sphere have a peak at 520 nm?', 'unknown'],
  ['what if the sphere was bigger?', 'why', why({ toRadius: 120 })],
  ['why does the peak move to the red when the sphere grows?', 'why', why({ toRadius: 120 })],
  // Steps are not sizes
  ['what happens if the radius is 20 nm bigger?', 'why', why({ radius: 100, toRadius: 120 })],
  ['what happens if the diameter is 20 nm smaller?', 'why', why({ toRadius: 90 })],
  ['what happens if I increase the radius by 30 nm?', 'why', why({ toRadius: 130 })],
  ['what happens if the sphere is 10% bigger?', 'why', why({ toRadius: 110 })],
  ['what happens if the sphere is twice as big?', 'why', why({ toRadius: 200 })],
  ['what happens if I double the radius?', 'why', why({ toRadius: 200 })],
  ['what happens if the radius is 400 nm?', 'whySize'],
  ['what happens with a smaller sphere in water?', 'why', why({ toRadius: 80, toMedium: 'water' })],
  ['make the radius 50 nm bigger', 'atlas', atlas({ radius: 150 })],
  ['decrease the radius by 10 nm', 'atlas', atlas({ radius: 90 })],
  ['make it 50 % bigger', 'atlas', atlas({ radius: 150 })],
  ['increase the radius to 90 nm', 'atlas', atlas({ radius: 90 })],
  // Two wavelengths, a size without "radius", and things that are not a sphere of the Atlas
  ['why is there a dip between 611 and 770 nm?', 'why', why({ kind: 'dip', span: [611, 770] })],
  ['why are there two peaks at 575 and 611 nm?', 'whyOne'],
  ['why does a 100 nm silicon sphere peak at 770 nm?', 'radiusOrDiameter'],
  ['find a 100 nm silicon sphere that resonates at 600 nm', 'radiusOrDiameter'],
  ['why does hydrogen have a line at 656 nm?', 'unknown'],
  ['why is there a peak at 500 nm in the solar spectrum?', 'unknown'],
  ['explain the graph of my homework', 'unknown'],
  // Wishes with "not", ranges and impossible numbers
  ['which sphere resonates at 600 nm but not gold?', 'goal', goal({ materials: ['si', 'tio2', 'ag', 'al', 'ge', 'gap'] })],
  ['which sphere except silicon resonates at 600 nm?', 'goal', goal({ materials: ['tio2', 'au', 'ag', 'al', 'ge', 'gap'] })],
  ['find a sphere that does not scatter at 600 nm', 'goalCant'],
  ['which sphere resonates between 500 and 600 nm?', 'goalTwo'],
  ['which sphere scatters red and blue?', 'goalTwo'],
  ['which sphere resonates at 500 THz?', 'goal', goal({ wave: 299792.458 / 500 })],
  ['which silicon sphere resonates at 0 nm?', 'noWave'],
  ['which silicon sphere resonates at -600 nm?', 'noWave'],
  ['which silica sphere resonates at 600 nm?', 'goalMaterial'],
  ['which sphere has the narrowest resonance at 600 nm?', 'goalCant'],
  ['which particle scatters the least at 600 nm, radius 80 nm?', 'goal', goal({ radius: 80, weakest: true })],
  ['which silicon sphere has a radius between 50 and 100 nm and resonates at 600 nm?', 'goal', goal({ least: 50, most: 100, wave: 600 })],
  // General questions stay with nu-knowledge.js
  ['why do resonances happen?', 'unknown'],
  ['why is gold yellow?', 'unknown'],
  ['why is there a dip in my coating?', 'unknown'],
  ['design an antireflection coating for silicon from 400 to 700 nm with 4 layers, then test the tolerance', 'coated', { do: 'coating_job' }],
  ['build a sphere with radius 80 nm in the studio', 'builtSilicon', { do: 'add_sentence' }],
  // Not answered yet. Nu must not do something else instead.
  ['what should I try next?', 'unknown'],
];
const contains = (whole, part) => Object.entries(part).every(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? contains(whole?.[k] ?? {}, v) : JSON.stringify(whole?.[k]) === JSON.stringify(v)));

const frame = await open('atlas.html'), win = frame.contentWindow, Tools = win.NuTools, Goal = win.NuGoal;
for (let i = 0; i < 100 && !win.location.hash.startsWith('#d='); i++) await new Promise((done) => setTimeout(done, 50));
for (const [text, topic, first] of QUESTIONS) {
  const got = Tools.understand(text);
  same(got.topic, topic, `“${text}”`);
  if (!first) same((got.actions || []).length, 0, `“${text}” does nothing`);
  else if (!contains(got.actions[0], first)) fail(`“${text}”`, got.actions[0], first);
  checks++;
}
const skin = await win.NuKnowledge.look('skin depth of gold at 600 nm');
same(/k = 3\.\d+, .*= (?:2\d|3\d)(?:\.\d)? nm/.test(skin?.say || ''), true, 'skin depth of gold at 600 nm, some 30 nm');

// The peak that the search reports, against a scan of the whole spectrum of that sphere.
async function peakOf(block, radius, list, order, from, to) {
  const d = await (await fetch(new URL(`../atlas-data/${block}.json`, import.meta.url))).json();
  let best = [0, 0];
  d.n.forEach((n, i) => {
    const wave = d.wavelength_nm.start + i * d.wavelength_nm.step;
    if (wave < from || wave > to) return;
    const q = sphere(wave, radius, [n, d.k[i]], d.n_medium[i])[list][order];
    if (q > best[1]) best = [wave, q];
  });
  return best[0];
}
const ask = (text) => Goal.find(Tools.understand(text).actions[0].goal);
for (const [text, block, list, order] of [
  ['which silicon sphere has a magnetic dipole at 600 nm?', 'Si_Green2008__air', 'Q_sca_b', 0],
  ['which tio2 sphere has a magnetic dipole at 550 nm?', 'TiO2_Jolivet2023__air', 'Q_sca_b', 0],
  ['which silicon sphere has an electric dipole at 600 nm in water?', 'Si_Green2008__water', 'Q_sca_a', 0],
  ['which gold sphere has an electric dipole at 600 nm?', 'Au_JohnsonChristy1972__air', 'Q_sca_a', 0],
  ['which silver sphere has an electric quadrupole at 450 nm?', 'Ag_JohnsonChristy1972__air', 'Q_sca_a', 1],
]) {
  const { best } = await ask(text), wave = Tools.understand(text).actions[0].goal.wave;
  near(best.peak, wave, wave * 0.01, `${text} close to the wish`);
  near(await peakOf(block, best.radius, list, order, best.peak - 60, best.peak + 60), best.peak, 1.5, `${text} is a peak of the spectrum`);
}
// Two spheres that the Atlas page itself gives as examples.
same((await ask('which silicon sphere has a kerker point at 838 nm?')).best.radius, 100, 'Kerker point of the Atlas guide');
const hidden = (await ask('which tio2 sphere has an anapole at 365.5 nm?')).best;
same(hidden.share < 0.001, true, 'the electric dipole nearly vanishes at an anapole');
same((await ask('which silicon sphere has a magnetic dipole at 600 nm with radius under 50 nm?')).best, null, 'no sphere is an honest answer');
const far = Tools.understand('which sphere has a magnetic dipole at 1500 nm?').actions[0].goal;
same(/^My data do not reach 1500 nm/.test(Goal.tell(far, await Goal.find(far)).text), true, 'outside the data');

// The real conversation: the question, the button, and what the page then shows.
const chat = win.NuChat, say = async (text) => { await chat.send(text); return chat.state.turns.at(-1); };
const shown = () => JSON.parse(decodeURIComponent(win.location.hash.slice(3)));
chat.open({ focus: false });
// Pressing the text shows all of it at once. The check does that, so it need not wait for the typing.
const log = [...win.document.querySelectorAll('*')].map((el) => el.shadowRoot?.querySelector('.log')).find(Boolean);
const press = setInterval(() => log.click(), 100);
let turn = await say('Compare silicon and TiO2 spheres of 80 nm');
turn = await say(turn.chips[0].say);
same([shown().p, shown().bp, shown().r], ['Si_Green2008', 'TiO2_Jolivet2023', 80], 'the Atlas shows silicon next to titania');
turn = await say('Which sphere shows an anapole?');
turn = await say('500 nm');
same(/electric anapole at 50[01] nm/.test(turn.results?.[0]?.text || ''), true, 'the answer to “at which wavelength?”');
turn = await say('Which silicon sphere has a magnetic dipole at 600 nm?');
same(/^Si sphere, radius 73 nm, in air: magnetic dipole at 598 nm/.test(turn.results?.[0]?.text || ''), true, 'the search answers in the chat');
const build = Tools.understand(turn.chips[1].say), follow = Tools.understand('build it in the studio').actions[0];
same([build.actions[0].do, follow.shape, follow.radius, follow.material], ['add_sentence', 'sphere', 73, 'si'], 'it can be built in the Studio');
turn = await say(turn.chips[0].say);
same([shown().p, shown().r], ['Si_Green2008', 73], 'the button shows the sphere in the Atlas');
turn = await say(turn.chips[0].say);
same(/radius 73 nm, in air, peak at \d+ nm: magnetic dipole/.test(turn.results?.[0]?.text || ''), true, 'its first button explains the peak');
turn = await say(turn.chips.find((c) => /water/.test(c.label)).say);
same(/In water it/.test(turn.results?.[0]?.text || ''), true, 'and the next one puts it in water');
turn = await say(turn.chips[0].say);
same([shown().m, shown().r], ['water', 73], 'which the Atlas then shows');
// "It" is the peak that Nu explained last. A slider that has just moved counts at once.
await say('radius 100 nm silicon in air');
await say('why is there a peak at 575 nm?');
turn = await say('how narrow is it?');
same(/magnetic quadrupole is 10\.3 nm wide/.test(turn.results?.[0]?.text || ''), true, '"it" is the last peak');
const slider = win.document.getElementById('radius');
slider.value = '60'; slider.dispatchEvent(new win.Event('input', { bubbles: true }));
turn = await say('explain this spectrum');
same(/radius 60 nm/.test(turn.results?.[0]?.text || ''), true, 'the slider counts at once');
win.location.hash = '#d=' + encodeURIComponent(JSON.stringify({ p: 'Au_McPeak2015', m: 'air', r: 60 }));
await new Promise((done) => setTimeout(done, 400));
turn = await say('radius 70 nm');
same([shown().p, shown().r], ['Au_McPeak2015', 70], 'the second gold data stay gold');
// The working: the maths of the last sphere, then of another peak, which becomes "it".
await say('why is there a peak at 770 nm for a silicon sphere in air, radius 100 nm');
turn = await say('How did you get that?');
same([turn.card?.about, /^b₁$/.test(turn.card?.numbers.find(([key]) => /^[ab]/.test(key))?.[0])], ['sphere', true], 'the chat shows the maths of a peak');
turn = await say('show me the maths of the peak at 577 nm'); turn = await say('how do you know what it is?');
same(/^magnetic quadrupole/.test(turn.card?.numbers.find(([key]) => key === 'strongest')?.[1] || ''), true, 'and then speaks about the other peak');
clearInterval(press);
frame.remove();

// ---- Part 4: explanations
const page = await open('index.html'), Why = page.contentWindow.NuWhy, Data = page.contentWindow.NuGoal, tools = page.contentWindow.NuTools;
await Data.ready();
const tell = async (text) => (await Why.answer(tools.understand(text).actions[0].question)).text;
const says = async (text, ...parts) => { const got = await tell(text); for (const part of parts) if (!(part instanceof RegExp ? part.test(got) : got.includes(part))) fail(text, got, String(part)); checks++; };
await says('why does a silicon sphere with radius 80 nm have a peak at 642 nm?', 'peak at 642 nm: magnetic dipole 86.9 %', '642 / 3.86 = 166 nm', '0.96 times');
await says('why does a silicon sphere with radius 100 nm have a peak at 460 nm?', 'so this is a higher one');
await says('why does a gold sphere with radius 90 nm have a peak at 589 nm?', 'It is a plasmon', 'towards the red');
await says('why does a gold sphere with radius 15 nm have a peak at 520 nm?', 'the metal sets the place, not the size');      // no retardation in a tiny sphere
await says('why is there a dip in the spectrum of a gap sphere, radius 100 nm', 'dip at 483 nm', 'electric anapole at 487 nm');
await says('why does a silicon sphere with radius 80 nm have a peak at 700 nm?', 'I see no peak at 700 nm', 'nearest one is at 642 nm');
await says('why does a silicon sphere with radius 80 nm have a peak at 1500 nm?', 'go from 300 to 1200 nm');
await says('explain the spectrum of a silicon sphere, radius 15 nm', 'no clear peak');

// Causes that were wrong once (24 December 2026).
const never = async (text, part) => { const got = await tell(text); if (part.test(got)) fail(text, got, `without ${part}`); checks++; };
await says('why does a germanium sphere with radius 90 nm have a peak at 510 nm?', 'absorbs strongly', 'a poor one');      // k = 2.4: no wave fits inside
await says('how narrow is the peak of a gold sphere, radius 50 nm?', 'the material absorbs most');
await says('how narrow is the peak of a gold sphere, radius 90 nm?', 'the light leaves again');
await never('why does a silicon sphere with radius 120 nm have a dip at 808 nm?', /little light/);      // Q_sca = 4 is not little
await never('explain the spectrum of a silicon sphere, radius 120 nm', /Simple patterns/);      // here a dipole comes after a quadrupole
await says('explain the spectrum of a silicon sphere, radius 80 nm', '642 nm, magnetic dipole');
await says('what happens to a silicon sphere of radius 100 nm in water?', 'index contrast falls from 3.7 to 2.8');
const weakest = (await tools.run(tools.understand('which particle scatters the least at 600 nm, radius 80 nm?').actions)).results[0].text;
same(/in air: TiO₂ Q_sca = 0\.\d+, .*Au Q_sca = [\d.]+\.?$/.test(weakest), true, `weakest first: ${weakest}`);

// Higher orders: a longer resonance of the same multipole, and a node of the field inside. Counted with scipy.special
// (spherical_jn) for all dipole, quadrupole and octupole entries of the Atlas in air.
for (const [name, all, higher] of [['Si_Green2008', 4733, 3201], ['TiO2_Jolivet2023', 3058, 1640], ['Ge_AspnesStudna1983', 1243, 244], ['GaP_AspnesStudna1983', 3308, 1740]]) {
  const d = await Data.block(`${name}__air`), list = d.resonance.filter((k) => /^[EM][DQO]$/.test(k[2]));
  same([list.length, list.filter((k) => Data.higher(d, k[1], k[2], k[0])).length], [all, higher], `${name}: higher orders`);
}

await says('how broad is the peak of the electric dipole of a silicon sphere, radius 100 nm?', 'peak at 611 nm: electric dipole', 'The electric dipole is');
await says('why is the peak of the magnetic octupole of a silicon sphere, radius 60 nm, there?', 'no peak here where the magnetic octupole leads');

// Half height really is half height.
const block = await Data.block('Si_Green2008__air'), part = (w) => sphere(w, 80, [w - Math.floor(w), 1].slice(1).map(() => { const i = Math.floor(w) - 300, f = w - Math.floor(w); return [block.n[i] * (1 - f) + (block.n[i + 1] || 0) * f, block.k[i] * (1 - f) + (block.k[i + 1] || 0) * f]; })[0], 1).Q_sca_b[0];
const line = Array.from({ length: 1201 }, (_, i) => 580 + i / 10), high = Math.max(...line.map(part)), upper = line.filter((w) => part(w) >= high / 2);
const saidWidth = Number(/is ([\d.]+) nm wide/.exec(await tell('how narrow is the peak of a silicon sphere at 642 nm, radius 80 nm'))?.[1]);
near(saidWidth, upper.at(-1) - upper[0], 1, 'width of the magnetic dipole of silicon, radius 80 nm');

// Where a peak goes, for every peak of a sphere. A second way to follow it, without the Mie code:
// from radius to radius through the lists of the Atlas, always to the nearest entry of that multipole.
const POLES = { dipole: 'D', quadrupole: 'Q', octupole: 'O' };
const listed = (d, radius, tag) => [...d.resonance, ...d.not_plasmon].filter((k) => k[1] === radius && k[2] === tag).map((k) => k[0]);
const nearest = (list, wave) => list.reduce((x, w) => (Math.abs(w - wave) < Math.abs(x - wave) ? w : x), Infinity);
function chain(d, radius, to, tag, wave) {
  let now = nearest(listed(d, radius, tag), wave);
  if (Math.abs(now - wave) > 3) return null;
  for (let r = radius; r !== to;) { r += Math.sign(to - r); const then = nearest(listed(d, r, tag), now); if (Math.abs(then - now) > 14) return null; now = then; }      // the list has a gap: no comparison
  return now;
}
let moved = 0, chained = 0;
for (const name of ['Si_Green2008', 'TiO2_Jolivet2023', 'Au_JohnsonChristy1972', 'Ag_McPeak2015', 'GaP_AspnesStudna1983']) for (const radius of [80, 110, 160]) {
  const d = await Data.block(`${name}__air`), water = await Data.block(`${name}__water`);
  for (const f of Why.features(d, radius).filter((x) => x.kind === 'peak')) for (const goes of [{ toRadius: Math.round(radius * 1.2) }, { toRadius: Math.round(radius * 0.8) }, { toMedium: 'water' }]) {
    const { text } = await Why.answer({ block: name, medium: 'air', radius, ask: 'change', wave: f.wave, ...goes });
    if (/NaN|undefined|Infinity/.test(text)) fail('a broken number', text, 'numbers');
    const m = text.match(/: the (electric|magnetic) (\w+) peaks at (\d+) nm\..*?(?:goes to (\d+) nm|hardly moves)/);
    if (!m || !POLES[m[2]]) continue;
    const tag = m[1][0].toUpperCase() + POLES[m[2]], from = Number(m[3]), to = Number(m[4] || m[3]), what = `${name}, ${radius} nm, ${JSON.stringify(goes)}: ${tag} from ${from} to ${to} nm`;
    if (goes.toRadius) {
      const expected = chain(d, radius, goes.toRadius, tag, from);
      if (expected !== null) { near(to, expected, 3, what); chained++; }
    } else if (listed(d, radius, tag).some((w) => Math.abs(w - from) <= 3)) {
      if (Math.abs(nearest(listed(water, radius, tag), to) - to) > 4) same(/no longer lists it/.test(text), true, `${what}: Nu says that it is weak`);
      else near(nearest(listed(water, radius, tag), to), to, 4, what);
    }
    moved++;
  }
}
same([moved >= 60, chained >= 40], [true, true], `enough moved peaks were compared (${moved}, ${chained})`);
page.remove();

// Part 5: the equation cards. Each number below comes from SciPy (spherical Bessel functions, equations 7 and 8 of Kerker 1983),
// not from the code of this website.
const eqs = await open('atlas.html'), ew = eqs.contentWindow, E = ew.NuEquations;
for (let i = 0; i < 100 && !ew.NuTools.context().sphere; i++) await new Promise((done) => setTimeout(done, 50));
const last = (card, fresh = true) => ({ equation: { last: card, fresh } });
const numberOf = (text, pattern) => Number(pattern.exec(text)?.[1].replace('−', '-'));
const told = async (text, options) => { const u = ew.NuTools.understand(text, options); return u.topic === 'checked' ? (await ew.NuTools.run(u.actions)).results[0].text : u.topic; };
same(E.ORDER.length, 12, 'twelve cards');
for (const id of E.ORDER) {
  const card = E.CARDS[id];
  same([card.eq.length > 0, card.where.every(([s, w]) => s && w.length > 1), card.valid.length > 20, card.fails.length > 20], [true, true, true, true], `${id}: the card is complete`);
  const answer = E.tell(id);
  same(answer.sources.every((s) => s.file.startsWith('https://doi.org/10.') && /^p\. /.test(s.page)), true, `${id}: every source has a page and a DOI`);
  for (const chip of [card.ask, ...answer.chips]) { const u = ew.NuTools.understand(chip.say || chip, last(id)); same([u.card, ['equation', 'checked'].includes(u.topic)], [id, true], `${id}: the button “${chip.label || chip}”`); }
  if (card.try) same(ew.NuTools.understand(card.try).topic, 'checked', `${id}: its example`);
  same(ew.NuTools.understand(E.example(id)).topic, 'checked', `${id}: its example without a sphere`);
}
// material, medium, radius: nearest to a₁ = b₁ (nm, %), least ahead (nm, ratio), C_sca at the peak (nm², nm), a₁ and b₁ at 600 nm
for (const [m, medium, r, k, kPart, f, fPart, peak, area, a1, a1i, b1, b1i] of [
  ['silicon', 'air', 100, 838, 0.001212, 708, 0.38221, 770, 302381, 0.92530, 0.11952, 0.085845, 0.27351],
  ['silicon', 'water', 80, 694, 0.0087942, 586, 1.38341, 645, 145475, 0.59942, -0.48223, 0.49771, 0.47572],
  ['gold', 'air', 50, 300, 46.9659, 1200, 0.69906, 300, 12409.3, 0.040294, -0.16128, 0.00080482, 0.0067955],
  ['tio2', 'silica', 150, 319, 0.410199, 351, 2.29905, 446, 349383, 0.81131, -0.39126, 0.99814, 0.043034],
  ['germanium', 'air', 90, 338, 1.41199, 781, 0.38452, 300, 50377, 0.29460, -0.31626, 0.085278, 0.12679]]) {
  const who = `for a ${m} sphere in ${medium}, radius ${r} nm`, close = (got, want, label) => near(got / want, 1, 0.051, `${who}: ${label}`);      // shown with two digits
  let t = await told(`Kerker condition ${who}`);
  same(numberOf(t, /closest at (\d+) nm/), k, `${who}: Kerker wavelength`); close(numberOf(t, /back is (\d+(?:\.\d+)?) %/), kPart, 'light back');
  t = await told(`Second Kerker condition ${who}`);
  same(numberOf(t, /back at (\d+) nm/), f, `${who}: least ahead`); close(numberOf(t, /back = (\d+(?:\.\d+)?)/), fPart, 'light ahead');
  t = await told(`Multipole sum formula ${who}`);
  same(numberOf(t, /strongest, (\d+) nm/), peak, `${who}: strongest`); close(numberOf(t, /C_sca = (\d+(?:\.\d+)?)/), area, 'cross-section');
  t = await told(`Kerker condition ${who} at 600 nm`);
  const c = /a₁ = (\S+(?: × 10\S+)?) ([+−]) (\S+(?: × 10\S+)?)i and b₁ = (\S+(?: × 10\S+)?) ([+−]) (\S+(?: × 10\S+)?)i/.exec(t), value = (x) => { const p = /^(\d+(?:\.\d+)?) × 10⁻(.)/.exec(x); return p ? p[1] * 10 ** -'⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(p[2]) : Number(x); };
  close(value(c[1]), a1, 'a₁, real'); close((c[2] === '−' ? -1 : 1) * value(c[3]), a1i, 'a₁, imaginary'); close(value(c[4]), b1, 'b₁, real'); close((c[5] === '−' ? -1 : 1) * value(c[6]), b1i, 'b₁, imaginary');
}
// [sentence, what the answer must contain, the card before it]
for (const [text, wanted, before] of [
  ['small sphere formula for a silicon sphere in water, radius 80 nm', /^Si sphere.*From 1140 to 1200 nm/], ['small sphere formula for gold, radius 50 nm', /From 791 to/],
  ['small sphere formula with epsilon = 2.25 and alpha = 0.3', /0\.00529.*0\.00531/], ['small sphere formula with epsilon = -2 and alpha = 0.1', /divides by zero/],
  ['kerker condition with epsilon = 4 and mu = 4', /: yes/], ['kerker condition with epsilon = 1 and mu = 1', /no sphere/],
  ['second kerker condition with mu = 3', /ε = 0\.143/], ['second kerker condition with mu = 1', /no sphere/], ['forward backward ratio for epsilon = 4 and mu = 2', /back = 9\./],
  ['forward backward ratio for epsilon = 0.8333333 and mu = 1.2', /9\.18 × 10⁻⁴/],
  ['fano with q = 2', /zero at ϵ = −2, maximum 5 at ϵ = 0\.5/], ['fano q = -3', /maximum 10 at ϵ = −0\.333/], ['fano q = 0', /symmetric dip/], ['fano equation for q = 2 and epsilon = -2', /σ₀ = 0\./],
  ['fano lifetime for a width of 10 meV', /65\.8 fs/], ['fano resonance with a lifetime of 100 fs', /6\.58 meV/], ['q factor equation with 600 nm and a width of 5 nm', /Q = 120\..*38\.2 fs/],
  ['fabry-perot bic with kappa = 2, gamma = 1, psi = 180 degrees', /ω₊ = ω₀ \+ 2, loss 0\..*ω₊ is the bound/], ['fabry-perot bic with kappa = 0.02, gamma = 0.01, psi = 0.4', /ω₊ = ω₀ \+ 0\.0239, loss 0\.0192.*loss 7\.89 × 10⁻⁴.*Both lose/],
  ['friedrich-wintgen with kappa = 3, gamma1 = 10, gamma2 = 4', /ω₂ = 2\.85.*ω₂ − 1\.9 .*loses 14/], ['friedrich-wintgen with kappa = 1, gamma1 = 0, gamma2 = 4', /^eqRange$/],
  ['magnetic dipole size rule for silicon at 700 nm', /92\.8 nm.*radius 90 nm/], ['magnetic dipole size rule for gold at 600 nm', /not for metals/], ['magnetic dipole size rule for silicon at 5000 nm', /only have/],
  ['does this sphere have an anapole?', /no electric anapole/], ['the anapole equation for a silicon sphere, radius 120 nm', /627 nm/],
  ['does it hold for this sphere?', /838 nm/, 'kerker'], ['does it hold here at 600 nm?', /71 %/, 'kerker'], ['and for water?', /in water/, 'kerker'], ['and at 700 nm?', /At 700 nm/, 'kerker'], ['what about gold?', /^Au sphere, radius 100 nm/, 'sum'],
  ['kerker condition for a silicon sphere, radius 250 nm', /higher multipoles take part/], ['kerker condition for a silicon cylinder, radius 80 nm', /^goalSphere$/], ['the anapole equation for a silicon disk', /^goalSphere$/], ['kerker condition for a copper sphere, radius 80 nm', /^goalMaterial$/],
  ['multipole sum formula at 500 nm for this sphere', /At 500 nm/], ['kerker condition for a 100 nm silicon sphere', /^radiusOrDiameter$/]]) {
  const got = await told(text, before && last(before)); same(wanted.test(got), true, `“${text}”: ${got}`);
}
for (const [text, card, part, before] of [
  ['what is the kerker condition?', 'kerker', 'what'], ['how do i get zero backscattering?', 'kerker', 'what'], ['show me the maths of anapoles', 'anapole', 'what'], ['what are friedrich-wintgen bics', 'wintgen', 'what'], ['formula for rayleigh scattering', 'small', 'what'],
  ['which equations do you know?', 'all', 'what'], ['when does the fano equation fail', 'fano', 'when'], ['when does it fail?', 'anapole', 'when', 'anapole'], ['where does it work?', 'kerker', 'when', 'kerker'], ['what are the limits?', 'fano', 'when', 'fano'],
  ['source?', 'fano', 'source', 'fano'], ['is this true?', 'anapole', 'source', 'anapole'], ['what is epsilon?', 'fano', 'symbol epsilon', 'fano'], ['what is gamma1', 'wintgen', 'symbol gamma1', 'wintgen']]) {
  const u = ew.NuTools.understand(text, before && last(before)); same([u.topic, u.card, u.part], ['equation', card, part], text);
}
// These have nothing to do with a card, also right after one.
for (const text of ['what is an anapole?', 'how does an anapole work?', 'how does the kerker effect work?', 'what is a fano resonance?', 'kerker effect in gold', 'why is there a peak at 640 nm?', 'which sphere has an anapole at 500 nm?', 'design a mirror for 600 nm', 'make a sphere radius 80 nm', 'thanks', 'how are you?', 'what is love', 'is it cold today?', 'does it work on my phone?', '1+1', 'what did diogo find about the anapole condition?', 'maxwell equations', 'who is kerker?', 'make it red']) for (const before of [undefined, last('fano')]) same(['equation', 'checked', 'eqSphere', 'eqNumbers'].includes(ew.NuTools.understand(text, before).topic), false, `${text} (${before ? 'after a card' : 'alone'})`);
// Questions about his own papers stay with nu-papers.js.
const notes = (await (await fetch(new URL('../nu-papers.json', import.meta.url))).json()).notes;
same(notes.length > 50, true, 'the notes of the papers');
for (const { q } of notes) same(['equation', 'checked', 'eqSphere', 'eqNumbers'].includes(ew.NuTools.understand(q).topic), false, `a question about his papers: ${q}`);
eqs.remove();

// The same search on a page that has no Atlas.
const home = await open('index.html'), there = home.contentWindow.NuTools;
const { results } = await there.run(there.understand('which silicon sphere has a magnetic dipole at 600 nm?').actions);
same(/radius 73 nm/.test(results[0].text), true, 'the search works on Home');
home.remove();

// A coating without a goal: Nu asks, on Coatings too, and the buttons carry the whole band.
const coatings = await open('coating.html'), reader = coatings.contentWindow.NuTools;
const laser = reader.understand('help me choose a coating for a 1064 nm laser'), band = reader.understand('which coating is good from 400 to 700 nm?');
same([laser.topic, band.topic], ['whichCoating', 'whichCoating'], 'a coating without a goal, on Coatings');
same(contains(reader.understand(laser.chips[0].say).actions[0], { goal: 'ar', from: 1032, to: 1096 }), true, 'let 1064 nm through');
same(contains(reader.understand(laser.chips[1].say).actions[0], { goal: 'hr', from: 1032, to: 1096, count: 12 }), true, 'reflect 1064 nm');
same(contains(reader.understand(band.chips[0].say).actions[0], { goal: 'ar', from: 400, to: 700 }), true, 'let the whole band through');
same(reader.understand('coating for 1064 nm').topic, 'coated', 'Coatings uses the goal that is set there');

coatings.remove();

export default `${checks} checks passed (${chained} moved peaks compared with the Atlas lists)`;
