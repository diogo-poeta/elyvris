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
  const W = window.NU_CHAT_WORDS, Tools = window.NuTools, Figure = window.NuFigure, Knows = window.NuKnowledge, Mind = window.NuMind, Small = window.NuSmalltalk, Papers = window.NuPapers;
  if (window.NuChat || !W || !Tools || !Figure || !Knows || !Mind || !Small || !Papers) return;

  const MOST = 600;          // characters in one message
  const KEPT = 24;           // messages kept in the tab
  const STORE = 'elyvris-nu-chat', NOTES = 'elyvris-nu';
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const L = W.labels, page = Tools.page;

  // ------------------------------------------------------------------ Memory
  const memory = { turns: [], open: false, pending: null, name: '', job: '', asked: null, alarm: null };      // of this tab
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
  .done::before { content: "✓"; color: #7FCFA3; } .done.no::before { content: "✕"; color: #E7777B; }
  .source { margin-top: 8px; color: #B4B8BF; font: 13px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .source a { color: #EFB653; white-space: nowrap; text-underline-offset: 3px; } .source a:hover { color: #F2EEE5; } .source a:focus-visible { outline: 2px solid #EFB653; outline-offset: 2px; }
  .flag { margin-top: 6px; color: #EFB653; font-size: 13px; }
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
  @media (pointer: coarse) { .chips button { min-height: 40px; } .top button { width: 42px; height: 42px; } }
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
    <div class="top"><span class="who"></span><button type="button" class="again" aria-label="${L.again}" title="${L.again}">${icon('M4 5v5h5M4.600 14a8 8 0 1 0 1.400-7.500L4 10')}</button><button type="button" class="close" aria-label="${L.close}" title="${L.close}">${icon('M6 6l12 12M18 6L6 18')}</button></div>
    <div class="log" tabindex="-1"></div>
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
  const ui = { corner: $('.corner'), who: $('.who'), log: $('.log'), form: $('form'), text: $('textarea'), send: $('.send'), figure: $('.figure'), live: $('.live'),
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
  function buttons(list) {      // [text] or [{ label, say }] or [{ label, run }]
    const row = make('div', 'chips');
    for (const item of list) {
      const b = make('button', '', item.label || item); b.type = 'button';
      b.addEventListener('click', () => (item.run ? item.run() : send(item.say || item))); row.append(b);
    }
    return row;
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
      for (const r of turn.results || []) { const line = make('div', r.ok ? 'done' : 'done no'); line.append(make('span', '', r.text)); box.append(line); }
      if (turn.sources?.length) box.append(source(turn.sources));
      if (L[turn.sure]) box.append(make('div', 'flag', L[turn.sure]));
      if (live && turn.chips?.length) box.append(buttons(turn.chips));
      bottom();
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
  const dropButtons = () => ui.log.querySelectorAll('.chips').forEach((row) => row.remove());

  async function send(given) {
    const text = String(given ?? ui.text.value).trim();
    if (!text || busy) return;
    hurry?.();
    const last = memory.turns.at(-1), offered = last?.who === 'nu' && last.chips?.filter((c) => c.run), word = Tools.normal(text);
    if (offered?.length && /^(yes|yeah|yep|sure|ok|okay|do it|no|nope|nah|not now)$/.test(word)) { ui.text.value = ''; grow(); offered[/^n/.test(word) ? offered.length - 1 : 0].run(); return; }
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

  const GLAD = ['built', 'builtSilicon', 'stacked', 'sculpture', 'selfie', 'surprise', 'word', 'changed', 'copied', 'named', 'atlas', 'coated', 'seen', 'painted'];
  let heard = '', times = 0, lastFact = 'fact';
  async function think(text) {
    // An answer to the question Nu just asked, for example "radius" or "400 nm".
    const asked = memory.asked; memory.asked = null;
    const whole = asked && Tools.complete(asked, text);
    if (whole) return think(whole);

    const found = Tools.understand(text), { topic, values, actions = [], chips, chat } = found;
    const tidy = Tools.normal(text), short = Tools.lead(tidy);
    times = tidy === heard ? times + 1 : 0; heard = tidy;
    const slow = () => new Promise((done) => setTimeout(done, calm.matches ? 0 : 260 + Math.random() * 260));      // a moment to see that Nu listens
    const own = (kind, more = {}) => ({ say: pick(W.answers[kind], values), actions, chat, chips: chips?.length ? chips : W.chips[kind] || [], local: true, mood: GLAD.includes(kind) ? 'happy' : kind === 'unknown' ? 'worried' : 'calm', ...more });

    // His articles and theses. "Open the anapole paper" stays a job for nu-tools.js.
    if (!W.serious[topic] && (['unknown', 'paper', 'opening', 'openingAlone'].includes(topic) || Papers.mine(text))) {
      const last = memory.turns.slice(0, -1).findLast((turn) => turn.who === 'nu')?.about;
      const read = await Papers.answer(short, { last, onResearch: page === 'research', raw: text });
      if (read) { await slow(); return { ...read, mood: 'happy' }; }
    }

    if (W.serious[topic]) return { say: pick(W.serious[topic]), plain: !['no', 'trick', 'politics', 'money', 'hate'].includes(topic), mood: ['no', 'trick', 'politics', 'money'].includes(topic) ? 'calm' : 'worried' };
    if (topic === 'repeat') { if (memory.job) return think(memory.job); await slow(); return own('nothingToRepeat', { chat: null }); }
    if (topic !== 'unknown') {
      if (topic === 'radiusOrDiameter' || topic === 'period') memory.asked = { topic, text, chips };
      else if (actions.length && !['undo', 'opening', 'openingAlone', 'look'].includes(topic)) memory.job = text;
      await slow(); return own(topic);
    }

    const measured = await Knows.look(tidy).catch(() => null);
    if (measured) return { ...measured, mood: 'happy' };
    const known = Knows.answer(tidy) || Knows.answer(text), clever = Mind.state === 'ready', few = tidy.split(' ').length <= 9;
    const asks = /^(?:what is|what are|explain|define|how does|how do|why|tell me about)\b/.test(short) && !/\byour?\b|\b(?:contact|reach|thesis|paper|research about)\b/.test(short);
    const related = known && known.kind !== 'sum' && Papers.offer(tidy);
    const checked = known && { ...known, mood: 'happy', ...(related && { chips: [related] }) };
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

  async function reply(answer, fromElsewhere = false) {
    const { results, go, rest, alone, say: seen, chips: more } = await Tools.run(answer.actions, { fromElsewhere });
    const failed = results.find((r) => !r.ok), all = failed && results.every((r) => !r.ok);
    let text = answer.local && seen && !failed ? seen : answer.say, shown = results;      // what Nu saw is better than a ready-made line
    if (answer.local && all) { text = pick(W.answers.failed, { why: failed.text }); shown = results.slice(1); }
    if (go && !alone) { memory.pending = { rest, page: go, at: Date.now(), say: answer.say }; text = pick(W.answers.opening, { page: Tools.PAGES[go].name }); }
    nu.mood = failed ? 'worried' : answer.mood || 'calm';
    if (results.some((r) => r.ok) && !failed) { nu.cheer(); if (innerWidth <= 640) reveal(); }
    if (go && !alone) nu.pose = go;      // dressed for the next page
    await add({ who: 'nu', text, plain: answer.plain, results: shown, sure: answer.sure, sources: answer.sources, about: answer.about, chips: go ? [] : more?.length ? more : answer.chips });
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
  const again = () => { hurry?.(); if (busy) { setTimeout(again, 200); return; } Object.assign(memory, { turns: [], job: '', asked: null, name: '' }); keep(); hello(); ui.text.focus(); };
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
    if (fresh) reply({ say: task.rest?.length ? task.say : pick(W.arrived), mood: 'happy', actions: task.rest || [], local: true }, true);
  } else { memory.open = false; keep(); door(); start(); }
})();
