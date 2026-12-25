/*
 * Talking to Nu. Nu stands on the lower edge of the page and speaks in a bubble, the
 * same as on Home; beside it is a line to write on. The page stays visible behind it.
 *
 *   NuChat.open()    NuChat.close()    NuChat.send('make a sphere, radius 100 nm')
 *
 * Who answers, in this order:
 *   1. nu-tools.js       serious subjects first, then things to build, change or open. It does not guess.
 *   2. nu-papers.js      Diogo's articles and theses, with the page each answer comes from
 *   3. nu-knowledge.js   checked physics answers, small calculations, measured refractive indices
 *      nu-note.js       a note about the last answer, saved as PNG, JPG or text
 *   4. nu-smalltalk.js   everything else people say: "boo", "what time is it"
 *   5. nu-mind.js        a small language model on the visitor's own computer, if there is one
 *   6. nobody            then Nu says that it does not know
 * Nothing is sent to a server.
 *
 * The lines with a tick or a cross say what the page really did, so Nu cannot claim
 * something untrue. All text is shown as plain text, never as HTML.
 *
 * The conversation is kept in this tab (sessionStorage), so it can move with the
 * visitor from Home to the Studio. It is gone when the tab closes.
 */
(() => {
  'use strict';
  const W = window.NU_CHAT_WORDS, Tools = window.NuTools, Figure = window.NuFigure, Knows = window.NuKnowledge, Mind = window.NuMind, Small = window.NuSmalltalk, Papers = window.NuPapers, Equations = window.NuEquations, Next = window.NuNext, Note = window.NuNote;
  if (window.NuChat || !W || !Tools || !Figure || !Knows || !Mind || !Small || !Papers || !Next || !Note) return;

  const MOST = 600;          // characters in one message
  const KEPT = 24;           // messages kept in the tab
  const STORE = 'elyvris-nu-chat', NOTES = 'elyvris-nu';
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const L = W.labels, page = Tools.page;

  // ------------------------------------------------------------------ Memory
  const memory = { turns: [], open: false, pending: null, name: '', job: '', asked: null, alarm: null, steps: { seen: [], done: [], asked: [], quiet: 0 } };      // of this tab
  try { Object.assign(memory, JSON.parse(sessionStorage.getItem(STORE)) || {}); } catch { /* storage can be blocked */ }
  function keep() { memory.turns = memory.turns.slice(-KEPT); try { sessionStorage.setItem(STORE, JSON.stringify(memory)); } catch { /* the chat works without it */ } }
  const notes = () => { try { return JSON.parse(localStorage.getItem(NOTES)) || {}; } catch { return {}; } };      // of this browser, shared with nu.js
  function note(changes) { try { localStorage.setItem(NOTES, JSON.stringify({ ...notes(), ...changes })); } catch { /* storage can be blocked */ } }

  // ------------------------------------------------------------------ The parts on the page
  const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const BASE = `
  :host { all: initial; font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #F2EEE5; color-scheme: dark; }
  @media print { :host { display: none; } }
  * { box-sizing: border-box; } [hidden] { display: none !important; }
  button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
  button:focus-visible { outline: 2px solid #EFB653; outline-offset: 2px; }
  .figure { display: block; overflow: visible; }`;
  const host = document.createElement('div');
  host.id = 'elyvris-nu-chat';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
<style>${BASE}
  .corner { position: fixed; z-index: 46; right: 18px; bottom: 0; width: min(440px, calc(100vw - 24px)); pointer-events: none; }
  .corner.left { right: auto; left: 14px; width: 384px; }
  .corner.left.slim { width: 336px; }
  .corner > * { pointer-events: auto; }

  /* The bubble: the colours and the border of the bubble on Home. */
  .bubble { position: relative; display: flex; flex-direction: column; max-height: min(54dvh, 480px); border: 1px solid rgba(163,140,217,.6); border-radius: 16px; background: repeating-linear-gradient(0deg, rgba(163,140,217,.045) 0 1px, transparent 1px 3px), #131B23; box-shadow: 0 8px 30px rgba(0,0,0,.4); }      /* faint lines, like an old screen */
  .bubble::after { content: ""; position: absolute; right: 54px; bottom: -8px; width: 14px; height: 14px; background: #131B23; border: solid rgba(163,140,217,.6); border-width: 0 1px 1px 0; transform: rotate(45deg); }
  .left .bubble::after { right: auto; left: 48px; }
  .top { display: flex; align-items: center; flex: none; padding: 5px 6px 0 15px; color: #9CA2AC; font-size: 12.5px; }
  .top span { flex: 1; }
  .top button { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 8px; }
  .top button:hover { color: #EFB653; }
  .top svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .log { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 2px 15px 14px; scrollbar-width: thin; scrollbar-color: rgba(163,140,217,.55) transparent; }
  .turn { white-space: pre-wrap; overflow-wrap: anywhere; }
  .turn, textarea { font: 14px/1.55 ui-monospace, "Cascadia Mono", "SF Mono", Menlo, Consolas, monospace; }
  .turn.plain { font: 15px/1.55 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  /* Decoding: the next letters are still noise, the rest keeps its place but is not visible yet. */
  .noise { color: #6FD8E8; text-shadow: 1px 0 rgba(229,72,150,.75), -1px 0 rgba(79,163,224,.6); }
  .noise::after { content: ""; display: inline-block; width: .56em; height: 1.1em; margin-right: -.56em; vertical-align: -.2em; background: #EFB653; box-shadow: 0 0 10px rgba(239,182,83,.7); }
  .ghost { visibility: hidden; }
  .turn + .turn { margin-top: 12px; }
  .you { padding-left: 11px; margin-left: 1px; border-left: 2px solid #EFB653; color: #B4B8BF; }        /* the visitor's words: beside the beam */
  .done { display: flex; gap: 8px; margin-top: 7px; color: #B4B8BF; font-size: 13.5px; line-height: 1.45; }
  .done::before { content: "✓"; color: #7FCFA3; } .done.no::before { content: "✕"; color: #E7777B; } .done.note::before { content: "·"; color: #8E8AA8; width: 9px; text-align: center; }
  .source { margin-top: 8px; color: #B4B8BF; font: 13px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .source a { color: #EFB653; white-space: nowrap; text-underline-offset: 3px; } .source a:hover { color: #F2EEE5; } .source a:focus-visible { outline: 2px solid #EFB653; outline-offset: 2px; }
  /* An equation card (nu-equations.js): the equation, its symbols, where it works. */
  .card { margin-top: 9px; font: 13.5px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #B4B8BF; }
  .card .name { color: #F2EEE5; } .card .eq { margin: 6px 0; padding: 7px 10px; border-left: 2px solid #6FD8E8; background: rgba(111,216,232,.07); color: #F2EEE5; font: 16px/1.55 "Cambria Math", Cambria, "STIX Two Math", "Times New Roman", serif; overflow-wrap: anywhere; }
  .card dl { display: grid; grid-template-columns: max-content 1fr; gap: 2px 10px; margin: 0; } .card dt { color: #EFB653; font-family: Cambria, "Times New Roman", serif; font-size: 15px; } .card dd { margin: 0; }
  .card p { margin: 5px 0 0; } .card b { color: #F2EEE5; font-weight: 600; } .card ol, .card ul { margin: 4px 0 0; padding-left: 20px; }
  .card summary { min-height: 32px; padding: 5px 0; color: #EFB653; cursor: pointer; } .card summary:focus-visible { outline: 2px solid #EFB653; outline-offset: 2px; }
  .card .head { margin-top: 10px; color: #F2EEE5; font-weight: 600; } .card dd { min-width: 0; overflow-wrap: anywhere; } .card dl.numbers dt { max-width: 88px; } .card dl.numbers dd { color: #F2EEE5; }
  /* A note (nu-note.js): the visitor can change the text before saving it. */
  .note { margin-top: 9px; } .note img { display: block; width: 100%; margin-top: 7px; border-radius: 8px; }
  .note textarea { display: block; width: 100%; height: 168px; max-height: none; padding: 9px 11px; border: 1px solid rgba(163,140,217,.6); border-radius: 8px; background: #0E141A; font: 13.5px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; resize: vertical; }
  .note textarea:focus-visible { border-color: #EFB653; } .files { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 8px; color: #B4B8BF; font: 13.5px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .files button { min-height: 32px; padding: 5px 14px; border: 1px solid #EFB653; border-radius: 16px; color: #F2EEE5; } .files button:hover { color: #EFB653; } .files button[aria-busy] { opacity: .6; }
  .check { flex: none; padding: 6px 15px 8px; border-top: 1px solid rgba(163,140,217,.25); color: #B4B8BF; font-size: 12.5px; line-height: 1.4; }
  .flag { margin-top: 6px; color: #EFB653; font-size: 13px; }
  .next { margin-top: 10px; padding: 7px 10px 9px; border-left: 2px solid #EFB653; background: rgba(239,182,83,.07); color: #B4B8BF; font: 13.5px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .next p { margin: 0; } .next b { color: #EFB653; font-weight: 600; } .next .chips { margin-top: 7px; } .next .chips button { border-color: #EFB653; color: #F2EEE5; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
  .chips button { min-height: 32px; padding: 5px 12px; border: 1px solid rgba(163,140,217,.6); border-radius: 16px; background: #1F2731; font-size: 13.5px; line-height: 1.35; text-align: left; }
  .chips button:hover { border-color: #EFB653; color: #EFB653; }
  .bar { height: 4px; margin-top: 10px; border-radius: 2px; background: #1F2731; } .bar i { display: block; width: 0; height: 100%; border-radius: 2px; background: #EFB653; }

  /* The ground: a line to write on, lit by the amber beam, and Nu beside it. */
  .ground { display: flex; align-items: flex-end; gap: 4px; margin-top: 10px; }
  .left .ground { flex-direction: row-reverse; }
  .line { position: relative; flex: 1; display: flex; align-items: flex-end; margin-bottom: 14px; border-radius: 10px 10px 0 0; background: #131B23; box-shadow: 0 8px 24px rgba(0,0,0,.35); }
  .line::after { content: ""; position: absolute; inset: auto 0 0; height: 2px; background: linear-gradient(90deg, rgba(239,182,83,.25), #EFB653); transition: opacity .2s; opacity: .6; }
  .left .line::after { background: linear-gradient(270deg, rgba(239,182,83,.25), #EFB653); }
  .line:focus-within::after { opacity: 1; box-shadow: 0 0 12px rgba(239,182,83,.7); }
  textarea { flex: 1; min-width: 0; height: 46px; max-height: 128px; padding: 12px 4px 10px 9px; border: 0; outline: 0; background: none; color: #F2EEE5; caret-color: #EFB653; caret-shape: block; resize: none; }
  .line::before { content: "›"; align-self: center; padding: 0 0 3px 13px; color: #EFB653; font: 700 18px/1 ui-monospace, Consolas, monospace; }
  textarea::placeholder { color: #9CA2AC; opacity: 1; white-space: nowrap; }
  .send { display: grid; place-items: center; width: 42px; height: 44px; color: #EFB653; }
  .send:disabled { color: #59616D; cursor: default; }
  .send svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .figure { flex: none; width: 112px; margin: 0 -6px -1px; pointer-events: none; }
  .left.slim .figure { width: 104px; margin: 0 2px -1px -12px; }      /* room for the sphere in Nu's hand */
  .live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }

  @media (max-width: 640px) {
    .corner, .corner.left { right: 10px; left: 10px; width: auto; }
    .bubble { max-height: 38dvh; } .figure { width: 92px; } textarea { font-size: 16px; } .turn { font-size: 13.5px; }
    .bubble::after { right: 44px; }
  }
  @media (pointer: coarse) { .chips button, .files button { min-height: 40px; } .note textarea { font-size: 16px; } .top button { width: 42px; height: 42px; } }
  @media (max-height: 520px) { .figure { width: 70px; } .bubble { max-height: 46dvh; } }
  @media (prefers-reduced-motion: no-preference) {
    .bubble { animation: speak .26s .18s cubic-bezier(.2,.8,.2,1) both; transform-origin: calc(100% - 60px) 100%; } .left .bubble { transform-origin: 54px 100%; }
    .line { animation: write .3s .1s ease-out both; }
    .zap { animation: zap .22s steps(2, jump-none) both; }
    .new.you { animation: arrive .2s steps(4) both; }
    @keyframes zap { 0% { text-shadow: 2px 0 rgba(229,72,150,.7), -2px 0 rgba(111,216,232,.7); transform: translateX(1px); } 100% { text-shadow: none; transform: none; } }
    @keyframes arrive { from { opacity: .3; clip-path: inset(0 100% 0 0); } to { opacity: 1; clip-path: inset(0 -4px 0 -4px); } }
    @keyframes speak { from { opacity: 0; transform: scale(.9); } } @keyframes write { from { opacity: 0; transform: translateY(16px); } }
  }
</style>
<section class="corner" hidden aria-label="${L.title}">
  <div class="bubble">
    <div class="top"><span class="who"></span><button type="button" class="jot" aria-label="${L.note}" title="${L.note}">${icon('M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5')}</button><button type="button" class="again" aria-label="${L.again}" title="${L.again}">${icon('M4 5v5h5M4.600 14a8 8 0 1 0 1.400-7.500L4 10')}</button><button type="button" class="close" aria-label="${L.close}" title="${L.close}">${icon('M6 6l12 12M18 6L6 18')}</button></div>
    <div class="log" tabindex="-1"></div>
    <div class="check">${L.check}</div>
  </div>
  <form class="ground">
    <div class="line"><textarea rows="1" maxlength="${MOST}" aria-label="${L.box}" placeholder="${L.box}"></textarea><button type="submit" class="send" aria-label="${L.send}" title="${L.send}" disabled>${icon('M4 12h15M13 6l6 6-6 6')}</button></div>
    <svg class="figure"></svg>
  </form>
  <div class="live" aria-live="polite"></div>
</section>`;

  // Nu waiting on the tool pages: beside the title in the Studio, in the
  // corner of the window elsewhere. On Home, nu.js opens the conversation instead.
  const post = document.createElement('div');
  post.id = 'elyvris-nu-door';
  const gate = post.attachShadow({ mode: 'open' });
  gate.innerHTML = `
<style>${BASE}
  :host { position: fixed; z-index: 44; right: 16px; bottom: 0; }
  :host(.inside) { position: relative; z-index: 3; right: auto; bottom: auto; align-self: center; margin: -8px 0 -4px 12px; }
  .door { position: relative; width: max-content; }
  .knock { display: block; border-radius: 10px 10px 0 0; }
  .figure { width: 76px; } :host(.inside) .figure { width: 48px; }
  .label { position: absolute; right: calc(100% + 4px); bottom: 16px; padding: 4px 12px; border: 1px solid rgba(163,140,217,.6); border-radius: 12px; background: #131B23; font-size: 14px; white-space: nowrap; opacity: 0; pointer-events: none; transition: opacity .15s; }
  :host(.inside) .label { right: auto; left: calc(100% + 6px); bottom: 9px; }
  .knock:hover .label, .knock:focus-visible .label { opacity: 1; }
  .away { position: absolute; right: -8px; top: 4px; width: 24px; height: 24px; border: 1px solid rgba(163,140,217,.6); border-radius: 50%; background: #131B23; line-height: 1; opacity: 0; }
  :host(.inside) .away { left: -22px; right: auto; top: 12px; }
  .door:hover .away, .away:focus-visible { opacity: 1; }
  @media (max-width: 374px) { :host(.inside) { margin-left: 4px; } :host(.inside) .figure { width: 36px; } }
  .nu { display: none; }
  .small .nu { display: grid; place-items: center; width: 34px; height: 34px; margin-bottom: 10px; border: 1px solid rgba(163,140,217,.6); border-radius: 50%; background: #131B23; color: #EFB653; font: italic 18px/1 Georgia, serif; }
  .small .figure, .small .away, .small .label { display: none; }
</style>
<div class="door" hidden>
  <button type="button" class="knock" aria-label="${L.open}"><span class="label" aria-hidden="true">${L.open}</span><svg class="figure"></svg><span class="nu" aria-hidden="true">ν</span></button>
  <button type="button" class="away" aria-label="${L.hide}" title="${L.hide}">×</button>
</div>`;

  const $ = (q) => root.querySelector(q);
  const ui = { corner: $('.corner'), who: $('.who'), log: $('.log'), form: $('form'), text: $('.line textarea'), send: $('.send'), figure: $('.figure'), live: $('.live'),
    door: gate.querySelector('.door'), knock: gate.querySelector('.knock'), away: gate.querySelector('.away') };
  const nu = Figure.create(ui.figure, page), guard = page === 'home' ? null : Figure.create(gate.querySelector('.figure'), page);

  // ------------------------------------------------------------------ Small helpers
  const used = {};
  function pick(list, values = {}) {        // go through the whole list before repeating
    const id = list[0];
    if (!used[id]?.length) used[id] = [...list];
    const line = used[id].splice(Math.floor(Math.random() * used[id].length), 1)[0];
    return line.replace(/\{(\w+)\}/g, (whole, name) => values[name] ?? whole);
  }
  function greeting() {
    const d = new Date();
    return d.getHours() < 5 ? pick(W.greeting.late, { time: d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) }) : pick(W.greeting[page]);
  }
  function calmDown(ms = 3200) { setTimeout(() => { if (!busy) nu.mood = 'calm'; }, ms); }

  // One clock for Nu and for the letters it says.
  let now = 0, drawn = 0, frame = 0;
  function step(dt) {
    now += dt;
    if (!ui.corner.hidden) { nu.still = calm.matches; nu.talking = !!typing; nu.draw(now, dt); }
    if (guard && !ui.door.hidden) { guard.still = calm.matches; guard.draw(now, dt); }
    typing?.(dt);
  }
  function loop(ms) {
    frame = requestAnimationFrame(loop);
    if (ms - drawn < (ui.corner.hidden ? 60 : 24)) return;      // Nu at the door moves little: fewer pictures, less battery
    const dt = Math.min(0.15, (ms - drawn) / 1000); drawn = ms; step(dt);
  }
  const start = () => { if (!frame && !document.hidden && (!ui.corner.hidden || !ui.door.hidden)) { drawn = performance.now(); step(0); if (!calm.matches || !ui.corner.hidden) frame = requestAnimationFrame(loop); } };
  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

  // ------------------------------------------------------------------ The conversation
  let typing = null, busy = false, hurry = null;
  const bottom = () => { ui.log.scrollTop = ui.log.scrollHeight; };
  const make = (tag, name, text = '') => { const el = document.createElement(tag); el.className = name; el.textContent = text; return el; };
  // One line of a result: done, not reached, or a note
  const result = (r) => { const line = make('div', !r.ok || r.miss ? 'done no' : r.note ? 'done note' : 'done'); line.append(make('span', '', r.text)); return line; };
  function buttons(list) {      // [text] or [{ label, say }] or [{ label, run }]
    const row = make('div', 'chips');
    for (const item of list) {
      const b = make('button', '', item.label || item); b.type = 'button';
      b.addEventListener('click', () => (item.run ? item.run() : send(item.say || item))); row.append(b);
    }
    return row;
  }
  // A card of nu-equations.js.
  function cardOf(card) {
    const box = make('div', 'card'), words = L.card;
    if (card.name) box.append(make('div', 'name', card.name));
    if (card.method) box.append(make('p', '', card.method));
    if (card.eq) { const eq = make('div', 'eq'); card.eq.forEach((line) => eq.append(make('div', '', line))); box.append(eq); }
    const pairs = (rows, kind = '', into = box) => { const list = make('dl', kind); for (const [symbol, what] of rows) list.append(make('dt', '', symbol), make('dd', '', what)); into.append(list); };
    if (card.where && card.method) { const fold = make('details', ''); fold.append(make('summary', '', words.where)); pairs(card.where, '', fold); box.append(fold); } else if (card.where) pairs(card.where);
    if (card.numbers) { box.append(make('p', 'head', card.about === 'sphere' ? words.sphere : words.numbers)); pairs(card.numbers, 'numbers'); }
    if (card.assume) { box.append(make('p', 'head', words.assume)); const list = make('ul', ''); card.assume.forEach((line) => list.append(make('li', '', line))); box.append(list); }
    for (const key of ['valid', 'fails']) if (card[key]) { const line = make('p', ''); line.append(make('b', '', `${words[key]} `), card[key]); box.append(line); }
    if (card.list) { const list = make('ol', ''); card.list.forEach((name) => list.append(make('li', '', name))); box.append(list); }
    return box;
  }
  // A note: its text can be changed; three buttons make the file. On the tool pages a download needs a free account, here too.
  function noteOf(note) {
    const box = make('div', 'note'), text = make('textarea', '', note.text), row = make('div', 'files', `${L.saveAs} `), picture = Note.pictureOf(note);
    text.value = note.text; text.setAttribute('aria-label', L.noteText); text.spellcheck = false;
    text.addEventListener('input', () => { note.text = text.value; keep(); });
    box.append(text);
    if (picture) { const image = make('img', ''); image.src = picture; image.alt = L.noteChart; image.addEventListener('load', bottom, { once: true }); box.append(image); }
    for (const [format, name] of [['png', 'PNG'], ['jpg', 'JPG'], ['txt', L.noteFile]]) {
      const b = make('button', '', name); b.type = 'button'; b.dataset.format = format; row.append(b);
      const save = () => Note.save(note, format).catch((problem) => { console.error(problem); add({ who: 'nu', text: pick(W.answers.failed, { why: 'the browser made no file.' }) }); });
      if (window.AccountExports) window.AccountExports.bind(b, save); else b.addEventListener('click', save);
    }
    box.append(row);
    return box;
  }
  // One suggestion with its reason (nu-next.js).
  function nextStep(step) {
    const box = make('div', 'next'), line = make('p', ''); line.append(make('b', '', `${L.next}: `), step.text.replace(/(\d) (?=%|nm\b)/g, '$1\u00a0')); box.append(line);
    if (step.say) box.append(buttons([step]));
    return box;
  }
  // "source: Optics Letters, p. 7199": each page is a link into the PDF.
  function source(list) {
    const line = make('div', 'source', `${L.source}: `), works = [...new Set(list.map((s) => s.work))];
    works.forEach((work, i) => {
      line.append(`${i ? '; ' : ''}${work}, `);
      list.filter((s) => s.work === work).forEach((s, k) => {
        const a = make('a', '', s.page); a.href = s.file; a.target = '_blank'; a.rel = 'noopener'; a.setAttribute('aria-label', `${work}, ${s.page}, ${L.newTab}`);
        line.append(k ? ', ' : '', a);
      });
    });
    return line;
  }
  const NOISE = '01<>/\\|=+*#%$&?!_^~';
  const noise = (text) => text.replace(/\S/g, () => NOISE[Math.floor(Math.random() * NOISE.length)]);
  function show(turn, live = false) {
    const box = make('div', (turn.who === 'you' ? 'turn you' : 'turn') + (turn.plain ? ' plain' : '') + (live ? ' new' : '')), words = make('div', '');
    box.append(words); ui.log.append(box);
    const rest = () => {
      for (const r of turn.results || []) { box.append(result(r)); }
      if (turn.card) box.append(cardOf(turn.card));
      if (turn.note) box.append(noteOf(turn.note));
      if (turn.sources?.length) box.append(source(turn.sources));
      if (L[turn.sure]) box.append(make('div', 'flag', L[turn.sure]));
      if (live && turn.next) box.append(nextStep(turn.next));
      if (live && turn.chips?.length) box.append(buttons(turn.chips));
      bottom();
      if (live && turn.card) ui.log.scrollTop = Math.min(ui.log.scrollTop, box.offsetTop - ui.log.offsetTop);      // a long card: its equation comes first
    };
    if (!live || turn.who === 'you' || turn.plain || calm.matches) { words.textContent = turn.text; rest(); if (live && turn.who === 'nu') ui.live.textContent = turn.text; return Promise.resolve(); }
    ui.live.textContent = [turn.text, ...(turn.results || []).map((r) => r.text)].join(' ');
    return new Promise((done) => {      // the letters decode from left to right: short lines slowly, long ones fast
      const all = turn.text, clear = make('span', ''), next = make('span', 'noise'), ghost = make('span', 'ghost', all), speed = Math.max(28, all.length / 2.2), ahead = all.length < 60 ? 3 : 6;
      let shown = 0, tick = 0;
      words.append(clear, next, ghost); bottom();
      hurry = () => { typing = hurry = null; words.textContent = all; words.classList.add('zap'); rest(); done(); };
      typing = (dt) => {
        shown += dt * speed; tick += dt;
        if (shown >= all.length) return hurry();
        if (tick < 0.045) return;      // new noise about 20 times per second, on a few letters only
        tick = 0;
        const n = Math.floor(shown);
        clear.textContent = all.slice(0, n); next.textContent = noise(all.slice(n, n + ahead)); ghost.textContent = all.slice(n + ahead);
        ui.log.scrollTop = Math.min(ui.log.scrollHeight, next.offsetTop - ui.log.offsetTop - ui.log.clientHeight + 60);
      };
    });
  }
  function add(turn) { memory.turns.push(turn); keep(); return show(turn, true); }
  const dropButtons = () => ui.log.querySelectorAll('.chips, .next').forEach((row) => row.remove());

  async function send(given) {
    const text = String(given ?? ui.text.value).trim();
    if (!text || busy) return;
    hurry?.();
    const last = memory.turns.at(-1), offered = last?.who === 'nu' && last.chips?.filter((c) => c.run), word = Tools.normal(text);
    if (offered?.length && /^(yes|yeah|yep|sure|ok|okay|do it|no|nope|nah|not now)$/.test(word)) { ui.text.value = ''; grow(); offered[/^n/.test(word) ? offered.length - 1 : 0].run(); return; }
    // "Yes" and "next" take the suggested step. After three that nobody took, Nu waits until it is asked.
    const step = last?.who === 'nu' && last.next, wants = step?.say && /^(?:(?:yes|yeah|yep|sure|ok|okay|yes please|please do|do it|do that|go|go on|go ahead|next|next step|lets go|lets do it))$/.test(word);
    if (wants) { ui.text.value = ''; return send(step.say); }
    if (step && text === step.say) { memory.steps.quiet = 0; memory.steps.done.push(step.key); } else if (step) memory.steps.quiet++;
    dropButtons();
    if (text.length > MOST) { await add({ who: 'nu', text: pick(W.trouble.long, { most: MOST }) }); return; }
    ui.text.value = ''; busy = true; grow();
    const secret = Tools.secret(text);
    add({ who: 'you', text: secret ? '•••••' : text });
    nu.mood = 'thinking'; ui.live.textContent = L.thinking;
    let answer;
    try { answer = secret ? { say: pick(W.serious.secret), mood: 'worried' } : await think(text); } catch (problem) { console.error(problem); answer = { say: pick(W.answers.failed, { why: 'try it again?' }), mood: 'worried' }; }
    await reply(answer);
    busy = false; grow();
    if (answer.chat) await doChat(answer.chat);
  }

  // A note about the last answer, or in the visitor's own words. With a format, the file is made at once.
  function jot({ own, format, again } = {}) {
    const last = memory.turns.findLast((turn) => turn.who === 'nu');
    const old = again && last?.note, note = old || Note.write(memory.turns, { page, own });
    if (!note) return { say: pick(W.answers.noteNothing), chips: W.ideas[page].slice(0, 2), mood: 'calm' };
    if (old) last.note = undefined;      // the same note moves down: one text to change, not two
    const kind = format === 'pdf' ? 'notePdf' : own ? 'noteOwn' : 'note';
    return { say: pick(W.answers[kind]), note, jotted: true, format: format === 'pdf' ? undefined : format, mood: 'happy' };
  }
  const GLAD = ['built', 'builtSilicon', 'stacked', 'sculpture', 'selfie', 'surprise', 'word', 'changed', 'copied', 'named', 'atlas', 'coated', 'seen', 'painted', 'goal', 'why'];
  let heard = '', times = 0, lastFact = 'fact';
  async function think(text) {
    // An answer to the question Nu just asked, for example "radius" or "400 nm".
    const asked = memory.asked; memory.asked = null;
    const whole = asked && Tools.complete(asked, text);
    if (whole) return think(whole);

    // A note says nothing new: "how did you get that?" after it means the answer before the note.
    // Which equation was on the table: "when does it fail?"
    const past = memory.turns.filter((turn) => turn.who === 'nu' && !turn.jotted).slice(-3), shown = past.findLast((turn) => turn.equation)?.equation;
    const worked = past.findLast((turn) => turn.work)?.work, last = past.at(-1);      // the same for a coating answer: "how did you get that?"
    if (Next.asks(Tools.normal(text)) && !last?.about) {      // after an article, "what comes next?" is about the article
      const lead = await suggest(last?.work || worked || Tools.subject(), { asked: true, built: page === 'studio' });
      if (lead) return { say: pick(W.answers.next), next: lead, work: last?.work || worked, mood: 'happy' };
      return { say: pick(W.answers[worked || Tools.subject() ? 'nothingNext' : 'nothingYet']), chips: worked ? [] : W.ideas[page], mood: 'calm' };
    }
    const found = Tools.understand(text, { work: worked && { last: worked, fresh: Boolean(last.work) }, equation: shown && { last: shown, fresh: past.at(-1).equation === shown } }), { topic, values, actions = [], chips, chat } = found;
    const tidy = Tools.normal(text), short = Tools.lead(tidy);
    times = tidy === heard ? times + 1 : 0; heard = tidy;
    const slow = () => new Promise((done) => setTimeout(done, calm.matches ? 0 : 260 + Math.random() * 260));      // a moment to see that Nu listens
    const own = (kind, more = {}) => ({ say: pick(W.answers[kind], values), actions, chat, chips: chips?.length ? chips : W.chips[kind] || [], local: true, mood: GLAD.includes(kind) ? 'happy' : kind === 'unknown' ? 'worried' : 'calm', ...more });

    // "Write me a note", or a job with a note at the end. Serious subjects stay serious.
    const noted = Boolean(memory.turns.findLast((turn) => turn.who === 'nu')?.note), wish = !W.serious[topic] && Note.read(text, { page, noted });
    if (wish?.job) { const answer = await think(wish.job); return { ...answer, thenNote: { format: wish.format } }; }
    if (wish) { await slow(); return jot(wish); }

    if (topic === 'equation') { await slow(); return { ...Equations.tell(found.card, found.part), mood: 'happy' }; }
    // His articles and theses. "Open the anapole paper" stays a job for nu-tools.js.
    if (!W.serious[topic] && (['unknown', 'paper', 'opening', 'openingAlone'].includes(topic) || Papers.mine(text))) {
      const read = await Papers.answer(short, { last: last?.about, onResearch: page === 'research', raw: text });
      if (read) { await slow(); return { ...read, mood: 'happy' }; }
    }

    if (W.serious[topic]) return { say: pick(W.serious[topic]), plain: !['no', 'trick', 'politics', 'money', 'hate'].includes(topic), mood: ['no', 'trick', 'politics', 'money'].includes(topic) ? 'calm' : 'worried' };
    if (topic === 'repeat') { if (memory.job) return think(memory.job); await slow(); return own('nothingToRepeat', { chat: null }); }
    if (topic !== 'unknown') {
      if (['radiusOrDiameter', 'period', 'goalWave'].includes(topic)) memory.asked = { topic, text, chips };
      else if (actions.length && !['undo', 'opening', 'openingAlone', 'look', 'showWork'].includes(topic)) memory.job = text;
      await slow(); return own(topic, found.card ? { equation: found.card } : {});
    }

    const measured = await Knows.look(tidy).catch(() => null);
    if (measured) return { ...measured, mood: 'happy', fact: true };
    const known = Knows.answer(tidy) || Knows.answer(text), clever = Mind.state === 'ready', few = tidy.split(' ').length <= 9;
    const asks = /^(?:what is|what are|explain|define|how does|how do|why|tell me about)\b/.test(short) && !/\byour?\b|\b(?:contact|reach|thesis|paper|research about)\b/.test(short);
    const related = known && known.kind !== 'sum' && Papers.offer(tidy);
    const formula = known && known.kind !== 'sum' && Equations?.offer(tidy);
    const checked = known && { ...known, mood: 'happy', fact: true, ...((related || formula) && { chips: [formula, related].filter(Boolean) }), ...(formula && { equation: formula.equation }) };
    if (known && (known.kind === 'sum' || (asks && (!clever || few)))) { await slow(); return checked; }

    const talk = Small.answer(tidy, short, memory, text) || (/^\W+$/.test(text) && Small.answer('what', 'what', memory));
    // A long sentence is more than small talk: the small AI reads all of it.
    if (talk && !(clever && tidy.split(' ').length > 7 && !talk.plain)) { await slow(); return gossip(talk); }
    if (known && (!clever || few)) { await slow(); return checked; }
    if (clever) {
      try { return await Mind.ask({ turns: memory.turns, page: Tools.context(), notes: [...Papers.notes(text), ...Knows.notes(text)] }); } catch (problem) { console.warn('Nu, small AI:', problem.name, problem.message); if (known) return checked; }
    }
    await slow();
    const loose = Small.loose(tidy, short, memory), answer = loose ? gossip(loose) : own('unknown', { sure: 'cannot' });
    if (Mind.state === 'ask' && !loading && (!loose || loose.cannot)) answer.chips = [{ label: W.mind.offer, run: offerMind }, ...(answer.chips || []).slice(0, 1)];
    return answer;
  }
  // Small talk: another line when the same thing is said again.
  function gossip(talk) {
    if (talk.chat === 'help') return { say: pick(W.answers.help), chips: W.chips.help, mood: 'happy' };
    if (talk.chat === 'more') return gossip(Small.answer(lastFact, lastFact, memory));
    if (talk.chat === 'fact') { lastFact = 'fact'; return { say: pick(window.NU_WORDS?.idle || FACTS), chips: ['Another one'], mood: 'happy' }; }
    if (/^(joke|riddle)$/.test(talk.topic)) lastFact = talk.topic; else if (talk.topic === 'fact') lastFact = 'fact';
    if (talk.name) { memory.name = talk.name; keep(); }
    if (talk.cheer) nu.cheer();
    const lines = times >= 1 && talk.again ? talk.again : times >= 2 && talk.lines.length < 6 ? W.answers.same : talk.lines;
    return { say: pick(lines, talk.values), mood: talk.mood || 'calm', plain: talk.plain, chips: talk.chips || [], sure: talk.cannot ? 'cannot' : undefined };
  }
  const FACTS = ['frequency times wavelength is the speed of light. i’m the frequency. no pressure.', 'the best mirrors r made of layers u can see through. i find that personal.', 'light needs about 8 minutes from the sun. ur tan is old news.', 'an anapole is full of field n barely radiates. introvert of the year.', 'soap bubbles n camera lenses run the same trick: thin-film interference.', 'blue morpho butterflies got no blue pigment. all nanostructure. fashion.', 'rainbows sit around 42° from the point opposite the sun. yes, 42.', 'light crosses ur screen in about a nanosecond.'];

  // The next step after an answer. A suggestion is an extra: if it fails, the answer stays.
  async function suggest(about, { asked = false, built = false } = {}) {
    const { seen, done, quiet } = memory.steps;      // suggested before; taken by the visitor; suggestions in a row that nobody took
    if ((!about && !built) || (!asked && (quiet >= 3 || about?.part))) return null;
    for (const key of Next.covers(about)) for (const list of [seen, done]) if (!list.includes(key)) list.push(key);
    // Asked directly, Nu also repeats what was not taken. Asked again, it gives the next one.
    const shown = memory.turns.findLast((turn) => turn.who === 'nu')?.next?.key;
    memory.steps.asked = asked ? [...memory.steps.asked, shown].filter(Boolean) : [];
    try {
      const step = await Next.after(about, { seen: asked ? [...done, ...memory.steps.asked] : seen, built, here: Tools.context().sphere });
      if (step) seen.push(step.key); else memory.steps.asked = [];
      for (const list of ['seen', 'done']) memory.steps[list] = memory.steps[list].slice(-40);
      return step;
    } catch (problem) { console.error(problem); return null; }
  }
  // The steps of a long job, while it works. The finished answer takes their place.
  let working = null;
  function steps(lines) {
    if (!working) { working = make('div', 'turn'); working.append(make('div', '', pick(W.answers.working))); ui.log.append(working); }
    working.replaceChildren(working.firstChild, ...lines.map(result));
    ui.live.textContent = lines.at(-1).text; bottom();
  }
  async function reply(answer, fromElsewhere = false) {
    const { results, go, rest, alone, say: seen, chips: more, card, sources, work } = await Tools.run(answer.actions, { fromElsewhere, steps });
    working?.remove(); working = null;
    const failed = results.find((r) => !r.ok), all = failed && results.every((r) => !r.ok);
    let text = answer.local && seen && !failed ? seen : answer.say, shown = results;      // what Nu saw is better than a ready-made line
    if (answer.local && all) { text = pick(W.answers.failed, { why: failed.text }); shown = results.slice(1); }
    if (go && !alone) { memory.pending = { rest, page: go, at: Date.now(), say: answer.say, thenNote: answer.thenNote }; text = pick(W.answers.opening, { page: Tools.PAGES[go].name }); }
    nu.mood = failed ? 'worried' : answer.mood || 'calm';
    if (results.some((r) => r.ok) && !failed) { nu.cheer(); if (innerWidth <= 640) reveal(); }
    if (go && !alone) nu.pose = go;      // dressed for the next page
    const next = answer.next || (go || failed || !answer.local ? null : await suggest(work, { built: page === 'studio' && answer.actions?.some((a) => /^add_s/.test(a.do)) }));
    await add({ who: 'nu', text, plain: answer.plain, results: shown, sure: answer.sure, sources: answer.sources || sources, about: answer.about, card: answer.card || card, note: answer.note, jotted: answer.jotted, fact: answer.fact, page, seen: (results.some((r) => r.ok) || work) && !go ? Note.state(page) || undefined : undefined, work: go ? undefined : work || answer.work, next: next || undefined, equation: answer.equation, chips: go ? [] : Next.others(next, more?.length ? more : answer.chips) });
    if (answer.note && answer.format) [...ui.log.querySelectorAll('.files button')].findLast((b) => b.dataset.format === answer.format)?.click();
    if (answer.thenNote && !go && !failed && answer.sure !== 'cannot') { const more = jot(answer.thenNote); if (more.note) await reply(more); }
    if (go) { memory.open = !alone; keep(); setTimeout(() => { location.href = Tools.PAGES[go].file; }, calm.matches ? 0 : 500); } else calmDown();
  }

  // Things that concern the conversation: closing it, starting again, the timer.
  async function doChat([what, seconds, about]) {
    if (what === 'close') setTimeout(close, 700);
    if (what === 'again') { busy = true; grow(); await new Promise((done) => setTimeout(done, 700)); busy = false; again(); }      // nothing new may slip in before the old chat is gone
    if (what === 'timer') { memory.alarm = { at: Date.now() + seconds * 1000, about }; keep(); setAlarm(); }
  }
  let bell = 0;
  function setAlarm() {
    clearTimeout(bell);
    if (!memory.alarm) return;
    bell = setTimeout(async function ring() {
      if (busy || typing) { bell = setTimeout(ring, 500); return; }
      if (ui.corner.hidden) open({ focus: false });
      if (ui.corner.hidden) { bell = setTimeout(ring, 3000); return; }
      const { about } = memory.alarm; memory.alarm = null; keep();
      nu.mood = 'surprised'; nu.cheer(); calmDown();
      await add({ who: 'nu', text: pick(W.answers.timerDone, { what: about ? `u said: ${about}.` : '' }).trim() });
    }, Math.max(0, memory.alarm.at - Date.now()));
  }
  // On a phone Nu covers the lower half: bring the result to the upper half.
  function reveal() {
    if (page === 'studio') document.getElementById('edit-preview')?.click();      // on a phone the 3D view is a tab of its own
    const view = document.querySelector({ studio: '.viewport-head', atlas: '#chart-spec' }[page] || 'main');
    if (view) scrollTo({ top: view.getBoundingClientRect().top + scrollY - 64, behavior: calm.matches ? 'auto' : 'smooth' });
  }

  // ------------------------------------------------------------------ The small AI: asked first, then downloaded
  let loading = false;
  const label = () => { ui.who.textContent = Mind.state === 'ready' ? L.mind : L.rules; };
  async function offerMind() {
    if (busy || loading) return;
    hurry?.(); dropButtons(); nu.mood = 'surprised'; calmDown(1200);
    await add({ who: 'nu', text: pick(W.mind.explain), chips: [{ label: W.mind.yes, run: startMind }, { label: W.mind.no, run: () => { dropButtons(); add({ who: 'nu', text: pick(W.mind.later) }); } }] });
  }
  async function startMind() {
    dropButtons(); loading = true;
    const line = make('div', 'turn'), words = make('div', '', W.mind.loading.replace('{percent}', '0')), bar = make('div', 'bar'), fill = document.createElement('i');
    bar.append(fill); line.append(words, bar); ui.log.append(line); bottom();
    try {
      await Mind.start((part) => { const percent = Math.round(part * 100); words.textContent = W.mind.loading.replace('{percent}', percent); fill.style.width = percent + '%'; });
      line.remove(); loading = false; label(); nu.mood = 'happy'; nu.cheer(); calmDown();
      await add({ who: 'nu', text: pick(W.mind.ready) });
    } catch (problem) { console.warn('Nu, small AI:', problem.name, problem.message); line.remove(); loading = false; nu.mood = 'worried'; calmDown(); await add({ who: 'nu', text: pick(W.mind.failed) }); }
  }

  // ------------------------------------------------------------------ Open and close
  let before = null, onClose = null;
  function place() {
    const wide = innerWidth >= 1000;      // in these tools the result is on the right, so Nu stands on the left
    ui.corner.classList.toggle('left', wide && (page === 'studio' || page === 'atlas')); ui.corner.classList.toggle('slim', page === 'atlas');
  }
  // from = where Nu stood before: { x, y } between its feet, and its scale. It hops over from there.
  function open({ from = null, closed = null, focus = true } = {}) {
    if (!ui.corner.hidden) return;
    // There is one Nu. On Home it is already on the page: nu.js puts that one away and calls this again.
    if (page === 'home' && !closed && window.ElyvrisNu?.talk) { window.ElyvrisNu.talk(); return; }
    before = document.activeElement; onClose = closed;
    if (!from && !ui.door.hidden && !calm.matches) { const r = gate.querySelector('.figure').getBoundingClientRect(); if (r.width) from = { x: r.left + r.width * 0.46, y: r.bottom - r.height * 0.04, scale: r.width / 134 }; }
    ui.corner.hidden = false; ui.door.hidden = true; memory.open = true; keep();
    place(); label();
    ui.log.replaceChildren(); memory.turns.forEach((turn) => show(turn));
    const said = memory.turns.length ? bottom() : hello();
    nu.pose = page; nu.mood = 'happy'; calmDown(1500);
    if (from && !calm.matches) hopFrom(from);
    stop(); start();
    if (focus) ui.text.focus({ preventScroll: true });
    Papers.load();
    Promise.all([Mind.check(), said]).then(() => { label(); if (Mind.state === 'ask' && !memory.turns.length && !loading) ui.log.querySelector('.chips')?.append(...buttons([{ label: W.mind.offer, run: offerMind }]).children); });
  }
  function hello() { ui.log.replaceChildren(); return show({ who: 'nu', text: greeting(), chips: W.ideas[page] }, true).then(() => { if (!memory.turns.length) ui.log.scrollTop = 0; }); }
  function hopFrom(from) {
    const r = ui.figure.getBoundingClientRect(), dx = from.x - (r.left + r.width * 0.46), dy = from.y - r.bottom, k = (from.scale || 0.86) / (r.width / 134), high = Math.min(dy, 0) - 70;
    ui.figure.style.transformOrigin = '46% 96%';
    ui.figure.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${k})`, easing: 'cubic-bezier(.2,.6,.5,1)' },
      { transform: `translate(${dx * 0.5}px, ${high}px) scale(${(1 + k) / 2})`, easing: 'cubic-bezier(.5,0,.8,.5)' }, { transform: 'none' },
    ], { duration: 520 });
  }
  function close() {
    if (ui.corner.hidden) return;
    hurry?.();
    ui.corner.hidden = true; memory.open = false; keep();
    stop(); door(); start();
    if (before === post) ui.knock.focus({ preventScroll: true }); else if (before?.isConnected) before.focus?.({ preventScroll: true });
    onClose?.(); onClose = null;
  }

  function door() {
    if (!guard) return;
    // Studio: beside the title, which every tab and every window size shows. Never on a button.
    const title = document.querySelector('#studio-title'), inside = !!title;
    if (!post.isConnected) (inside ? title.parentElement : document.body).append(post);
    post.classList.toggle('inside', inside);
    ui.door.hidden = !ui.corner.hidden; ui.door.classList.toggle('small', !!notes().hidden);
  }

  // ------------------------------------------------------------------ Hands and keys
  function grow() { ui.text.style.height = '46px'; ui.text.style.height = Math.min(128, Math.max(46, ui.text.scrollHeight)) + 'px'; ui.send.disabled = busy || !ui.text.value.trim(); }
  ui.text.addEventListener('input', grow);
  ui.text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
  ui.form.addEventListener('submit', (e) => { e.preventDefault(); send(); });
  ui.log.addEventListener('click', () => hurry?.());      // press the text to see all of it at once
  ui.corner.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });    // the page's own shortcuts stay quiet
  $('.close').addEventListener('click', close);
  $('.jot').addEventListener('click', () => send(L.note));
  const again = () => { hurry?.(); if (busy) { setTimeout(again, 200); return; } Note.forget(); Object.assign(memory, { turns: [], job: '', asked: null, name: '', steps: { seen: [], done: [], asked: [], quiet: 0 } }); keep(); hello(); ui.text.focus(); };
  $('.again').addEventListener('click', again);
  ui.knock.addEventListener('click', () => { if (notes().hidden) { note({ hidden: false }); door(); } else open(); });
  ui.away.addEventListener('click', () => { note({ hidden: true }); door(); });
  addEventListener('pointermove', (e) => {      // Nu looks at the mouse
    if (e.pointerType === 'touch') return;
    for (const [figure, el, shown] of [[nu, ui.figure, !ui.corner.hidden], [guard, gate.querySelector('.figure'), !ui.door.hidden]]) {
      if (!figure || !shown) continue;
      const r = el.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height * 0.55), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 120);
      figure.look = [(dx / d) * k, (dy / d) * k];
    }
  }, { passive: true });
  addEventListener('resize', () => { place(); door(); });

  document.body.append(host);
  window.NuChat = { open, close, send, get state() { return { open: !ui.corner.hidden, turns: memory.turns, busy, mood: nu.mood, pose: nu.pose, mind: Mind.state }; } };

  setAlarm();

  // ------------------------------------------------------------------ Arriving from another page
  const task = memory.pending; memory.pending = null;
  const fresh = task && task.page === page && Date.now() - task.at < 60e3;
  if ((memory.open && page !== 'home') || fresh) {
    open({ focus: false });
    if (fresh) { busy = true; grow(); reply({ say: task.rest?.length ? task.say : pick(W.arrived), mood: 'happy', actions: task.rest || [], local: true, thenNote: task.thenNote }, true).finally(() => { busy = false; grow(); }); }      // no second job while this one runs
  } else { memory.open = false; keep(); door(); start(); }
})();
