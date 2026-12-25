/*
 * The next step that Nu suggests after a coating answer (nu-next.js); the one after a sphere is in check-nu-answers.mjs.
 * A file of its own, because it designs several coatings and each file has a time limit.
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
const MIRROR = 'design a mirror for 500 to 600 nm, test it against thickness errors, and improve it if it is weak';
const planOf = (r, text) => { const u = r.understand(text); return u.actions?.[0]?.do === 'coating_job' ? u.actions[0].plan : u.topic; };
const bench = async (frame) => { const w = frame.contentWindow; for (let i = 0; i < 200 && !(w.ElyvrisCoating && !w.ElyvrisCoating.busy); i++) await new Promise((done) => setTimeout(done, 50)); return { w, C: w.ElyvrisCoating, job: async (text) => { const r = await w.NuTools.run(w.NuTools.understand(text).actions); return { ...r, text: r.results.map((x) => x.text).join('\n') }; } }; };

sessionStorage.removeItem('elyvris-nu-chat');
// Coatings: the tilt, the limits and the order.
const cn = await open('coating.html'), { w: cw, C: cc, job: cjob } = await bench(cn), stepsOf = async (r) => { const seen = [], list = []; for (let s; seen.length < 9 && (s = await cw.NuNext.after(r.work, { seen }));) { seen.push(s.key); list.push(s); } return list; };
const plain = await cjob('design a mirror from 500 to 600 nm with 8 layers'), [strong, ...none] = await stepsOf(plain);
same([/lowest 89\.07 %. A usual limit for a mirror is R at least 99 % everywhere/.test(strong.text), contains(planOf(cw.NuTools, strong.say), { improve: true, design: { goal: 'hr', from: 500, to: 600 } }), none.length], [true, true, 0], 'a weak mirror: make it stronger');
const held = await stepsOf(await cjob(MIRROR));
same([held.map((s) => s.key.split(' ')[0]), /Tilted by 25°, the design misses its limit even without errors: mean R 99\.8\d* %, lowest 98\.\d+ %. Up to 20° it holds/.test(held[0].text), planOf(cw.NuTools, held[0].say).design.angle, held[1].say], [['tilt', 'errors'], true, 25, undefined], 'a mirror that holds: tilted light, then real errors');
same(cw.NuTools.understand('test it with 1.5 % errors').actions?.[0]?.do, 'coating_tolerance', 'the sentence that Nu quotes works');
await cjob(held[0].say); same(cc.read().goal.angle, 25, 'the tilted design'); await cjob('anti-reflection for the visible, 6 layers'); same(cc.read().goal.angle, 0, 'the tilt does not stay for the next design');
same(await cw.NuNext.after(plain.work), null, 'no next step for a design that is gone');
const few2 = await stepsOf(await cjob('design a mirror from 500 to 600 nm with 14 layers, test it and improve it'));
same([few2.slice(0, 2).map((s) => s.key.split(' ')[0]), /^If your use allows it, ask for less: (?:9[89]|99\.\d|100) % of the same coatings have R at least 95 % everywhere/.test(few2[1].text)], [['layers', 'limit'], true], 'too few layers: more of them, or an easier limit');      // 99.1 % in the other program
cn.remove();

export default `${checks} checks passed`;
