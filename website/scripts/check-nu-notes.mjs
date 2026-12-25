/*
 * Notes that Nu writes (nu-note.js), on the Coatings page: which sentences ask for one, that text and chart
 * belong to the same design and show its final curve, the three files, and the line that Nu can make mistakes.
 * Runs in the browser with the other checks (browser-checks.mjs).
 */
let checks = 0;
const same = (got, expected, label) => { if (JSON.stringify(got) !== JSON.stringify(expected)) throw new Error(`${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expected)}`); checks++; };
async function open(page) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:1200px;height:900px;';
  frame.src = new URL(`../${page}?check=${Date.now()}`, import.meta.url).href;
  const loaded = new Promise((done) => frame.addEventListener('load', done, { once: true }));
  document.body.append(frame);
  await loaded;
  return frame;
}

sessionStorage.removeItem('elyvris-nu-chat');
const pad = await open('coating.html'), dw = pad.contentWindow;
for (let i = 0; i < 200 && !(dw.ElyvrisCoating && !dw.ElyvrisCoating.busy); i++) await new Promise((done) => setTimeout(done, 50));
const N = dw.NuNote, dchat = dw.NuChat;
for (const [text, wanted, on = {}] of [
  ['write me a note', {}], ['can u make a short note of this?', {}], ['Write a note', {}], ['prepare a note about this design', {}], ['note this down', {}], ['summarise this', {}],
  ['save it as a jpg', { format: 'jpg', again: true }], ['save this as png', { format: 'png', again: true }], ['make a note as a text file', { format: 'txt' }], ['give me a note as pdf', { format: 'pdf' }],
  ['a note about anapoles please', { job: 'tell me about anapoles' }], ['write a note about anti-reflection coatings', { job: 'tell me about anti-reflection coatings' }],
  ['note: check 8 layers on Monday', { own: 'check 8 layers on Monday' }], ['make a note that the chamber is booked', { own: 'the chamber is booked' }],
  ['design a mirror from 500 to 600 nm with 8 layers, test it and write me a note', { job: 'design a mirror from 500 to 600 nm with 8 layers, test it' }],
  ['design a mirror from 500 to 600 nm and save it as a jpg', { job: 'design a mirror from 500 to 600 nm', format: 'jpg' }],
  ['save it as a png', null, { page: 'studio' }], ['save it as a png', { format: 'png', again: true }, { page: 'studio', noted: true }],
  ['save a note', {}], ['save me a note please', {}], ['keep a note of this', {}], ['save this as a note', {}], ['save this note', { again: true }, { noted: true }],
  ['save my chat', null], ['save the design', null], ['add a layer', null], ['keep it', null], ['export the gds', null], ['save it', null], ['design a mirror from 500 to 600 nm and test it', null], ['what is a note?', null], ['compare silicon and gold', null], ['make it green', null],
]) same(N.read(text, { page: 'coating', ...on }), wanted, `note: ${text}`);
dchat.open({ focus: false });
const dlog = [...dw.document.querySelectorAll('*')].map((el) => el.shadowRoot?.querySelector('.log')).find(Boolean), quick = setInterval(() => dlog.click(), 60), dsay = async (text) => { await dchat.send(text); return dchat.state.turns.at(-1); };
same(dlog.getRootNode().querySelector('.check').textContent, 'Nu can make mistakes. Check important results.', 'the line is there'); same(dlog.getRootNode().querySelector('.check').getBoundingClientRect().height > 10, true, 'and visible');
same((await dsay('write me a note')).note?.picture, true, 'a note about the design on the page');
let jotted = await dsay('design a mirror from 500 to 600 nm with 8 layers and write me a note');
const atOnce = N.pictureOf(jotted.note), mean = (100 * dw.ElyvrisCoating.read().nominal.mean).toFixed(2);
same([/^Mirror, 500 to 600 nm, 8 layers on N-BK7\n/.test(jotted.note.text), jotted.note.text.includes(`${mean} %`), /write me a note/.test(jotted.note.text), jotted.note.text.split(' nm;').length], [true, true, false, 8], 'the job, then a note with its numbers and layers');
await new Promise((done) => setTimeout(done, 700)); const later = N.write(dchat.state.turns, { page: 'coating' });
same(N.pictureOf(later) === atOnce, true, 'the chart in the note is the final curve, not one in movement');
jotted = await dsay('write a note'); const kinds = [];
for (const format of ['png', 'jpg', 'txt']) { const blob = await N.file(jotted.note, format), head = new Uint8Array(await blob.arrayBuffer()); kinds.push([blob.type, head[0], head[1]]); if (format === 'txt') same((await blob.text()).includes(N.CHECK), true, 'the file says that Nu can make mistakes'); }
same(kinds, [['image/png', 137, 80], ['image/jpeg', 255, 216], ['text/plain;charset=utf-8', 77, 105]], 'the three kinds of file');
const box = [...dlog.querySelectorAll('.note textarea')].at(-1); box.value = 'My own words'; box.dispatchEvent(new dw.Event('input'));
same(/^My own words\n/.test(await (await N.file(dchat.state.turns.at(-1).note, 'txt')).text()), true, 'changed words go into the file');
await dsay('boo'); dw.ElyvrisCoating.use(dw.ElyvrisCoating.read().layers.slice(0, 4)); jotted = await dsay('write me a note');
const four = dw.ElyvrisCoating.read(), printed = dw.document.querySelector('#figures dd').firstChild.textContent.trim();
same([jotted.note.picture, /^Mirror, 500 to 600 nm, 4 layers/.test(jotted.note.text), jotted.note.text.includes(`${mean} %`), jotted.note.text.includes(printed), Math.abs(parseFloat(printed) - 100 * four.nominal.mean) < 0.06], [true, true, false, true, true], 'the page has moved on: the note is about the design that is shown now');
dchat.state.turns.at(-1).page = 'research'; await dsay('what is an anapole?'); dchat.state.turns.at(-1).page = 'research';
same(/^Mirror, .* 4 layers/.test((await dsay('write me a note')).note.text), true, 'an answer from another page does not hide the design');
await dsay('what is an anapole?'); same(/^What is an anapole/.test((await dsay('write me a note')).note.text), true, 'an answer from this page is used');
// A note is not a new subject: a question after it is about the answer before it.
await dsay('design a mirror from 500 to 600 nm with 8 layers and write me a note'); same(/8 layers/.test((await dsay('how did you get that?')).card?.name), true, 'after a job with a note: its working');
await dsay('write me a note'); await dsay('save it as a png'); same(/8 layers/.test((await dsay('how did you get that?')).card?.name), true, 'after a note that was saved again');
await dsay('note: book the chamber'); same(/8 layers/.test((await dsay('are you sure?')).card?.name), true, 'doubt, after a note in own words');
await dsay('what is the fano equation?'); await dsay('write me a note'); same((await dsay('when does it fail?')).equation, 'fano', 'after a note about an equation');
await dsay('what is the anapole paper about?'); await dsay('write me a note'); same((await dsay('how was it done?')).about?.work, 'ol-2024', 'after a note about an article');
same((await dsay('write a note: i want to kill myself')).note, undefined, 'serious subjects stay serious');
clearInterval(quick); pad.remove(); sessionStorage.removeItem('elyvris-nu-chat'); sessionStorage.removeItem('elyvris-nu-note');

export default `${checks} checks passed`;
