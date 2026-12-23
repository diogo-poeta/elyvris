/*
 * Nu, the Elyvris mascot.
 *
 * Nu is the Elyvris mark come to life: three layers held together by an amber
 * path of light. The name is the Greek letter ν, the symbol for frequency.
 *
 * How to use it: add two lines to a page.
 *   <script defer src="nu-words.js"></script>      everything Nu says (edit that file)
 *   <script defer src="nu.js" data-perches=".card, .row"></script>
 * "data-perches" is a CSS selector for the things Nu may stand on.
 * "data-avoid" (optional) selects the text Nu should not stop in front of.
 *
 * How clever is it? Nu follows rules written in this file. It is not a language
 * model, and nothing leaves the browser. It reads the clock of the visitor's
 * device, keeps a few notes in localStorage and watches what happens on the page.
 *
 * How the code is organised:
 *   1. Settings and notes      how strong gravity is, what Nu remembers
 *   2. Drawing                 the SVG body, the speech bubble, the ball of light
 *   3. Places to stand         the floor and the tops of page elements
 *   4. Actions                 say, ask, pet, walk, hop, play, hide
 *   5. Decisions               greeting, guided tour, noticing, wandering
 *   6. Movement                gravity, walking, bouncing (runs every frame)
 *   7. Pose                    turns the numbers from part 6 into a picture
 *   8. Mouse, touch, keyboard
 *
 * Units: positions are pixels in the window, y grows downwards, times are in
 * seconds. (x, y) is the point between Nu's feet.
 */
(() => {
  'use strict';
  const WORDS = window.NU_WORDS;
  if (window.ElyvrisNu || !WORDS) return;

  // ---------------------------------------------------------------- 1. Settings
  const script = document.currentScript;
  const PERCHES = [script?.dataset.perches, '[data-nu-perch]'].filter(Boolean).join(', ');
  const TEXT = script?.dataset.avoid || 'h1, h2, h3, p, figcaption, summary, nav a, strong';
  const STORE = 'elyvris-nu';
  const GRAVITY = 2400;      // pixels per second squared: chosen by eye
  const BODY_H = 124;        // height of the drawing, in drawing units
  const SLEEP_AFTER = 75;    // seconds without any mouse or touch activity
  const QUIET = 28;          // least seconds between lines nobody asked for
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  // A phone, upright or on its side. There Nu waits behind the ν button until it is tapped.
  const phone = matchMedia('(max-width: 640px), (pointer: coarse) and (max-height: 500px)');

  // Notes kept in this browser: { hidden, visits, last, tour }. Nothing is sent.
  const notes = (() => {
    try { const n = JSON.parse(localStorage.getItem(STORE)); return n && typeof n === 'object' ? n : {}; } catch { return {}; }
  })();
  function keep(changes) {
    Object.assign(notes, changes);
    try { localStorage.setItem(STORE, JSON.stringify(notes)); } catch { /* storage can be blocked */ }
  }

  const SPECTRUM = ['#E5484D', '#F08A3C', '#EFC253', '#5FBF7F', '#4FA3E0', '#8F74DB'];

  // ----------------------------------------------------------------- 2. Drawing
  const host = document.createElement('div');
  host.id = 'elyvris-nu';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
<style>
  :host { all: initial; position: fixed; inset: 0; z-index: 45; pointer-events: none; } /* just under the site header */
  @media print { :host { display: none; } }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  .nu, .ball, .bubble, .bit { position: absolute; left: 0; top: 0; will-change: transform; }
  .nu svg { position: absolute; left: 0; top: 0; width: 1px; height: 1px; overflow: visible; }
  .hit { position: absolute; padding: 0; border: 0; background: none; pointer-events: auto;
         cursor: grab; touch-action: none; border-radius: 24px; -webkit-tap-highlight-color: transparent; }
  .hit:active { cursor: grabbing; }
  .hit:focus-visible { outline: 2px solid #EFB653; outline-offset: 4px; }
  .close { position: absolute; width: 26px; height: 26px; padding: 0; border-radius: 50%;
           border: 1px solid rgba(163,140,217,.6); background: #131B23; color: #F2EEE5;
           font: 15px/1 system-ui, sans-serif; cursor: pointer; pointer-events: none; opacity: 0; transition: opacity .15s; }
  .nu:hover .close, .nu:focus-within .close { opacity: 1; pointer-events: auto; }
  .nu.busy .close { opacity: 0; pointer-events: none; }
  .close:focus-visible, .back:focus-visible { outline: 2px solid #EFB653; outline-offset: 2px; }
  .bubble { max-width: min(236px, calc(100vw - 24px)); width: max-content; padding: 9px 13px; border-radius: 14px;
            background: #131B23; color: #F2EEE5; border: 1px solid rgba(163,140,217,.6);
            box-shadow: 0 6px 22px rgba(0,0,0,.35);
            font: 14px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
            opacity: 0; transition: opacity .16s; }
  .bubble.on { opacity: 1; }
  .bubble.asks { max-width: min(290px, calc(100vw - 24px)); }
  .bubble.asks.on { pointer-events: auto; }
  .choices { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 9px; }
  .choices:empty { display: none; }
  .choices button { min-height: 32px; padding: 5px 12px; border-radius: 999px; border: 1px solid rgba(163,140,217,.6);
                    background: #1F2731; color: #F2EEE5; font: inherit; font-size: 13px; cursor: pointer; }
  .choices button:hover { border-color: #EFB653; color: #EFB653; }
  .choices button:focus-visible { outline: 2px solid #EFB653; outline-offset: 2px; }
  @media (pointer: coarse) { .choices button { min-height: 40px; } }
  .ring { position: absolute; left: 0; top: 0; border: 2px solid #EFB653; border-radius: 18px; opacity: .85; }
  .bubble .rest { visibility: hidden; }
  .ball { width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; pointer-events: auto;
          cursor: grab; touch-action: none;
          background: radial-gradient(circle, #FFF8E4 0 15%, #EFB653 32%, rgba(239,182,83,.35) 48%, rgba(239,182,83,0) 70%); }
  .bit { font: italic 17px Georgia, serif; }
  .dot { width: 7px; height: 7px; border-radius: 50%; }
  .back { position: absolute; right: 14px; bottom: 14px; width: 36px; height: 36px; border-radius: 50%; padding: 0;
          border: 1px solid rgba(163,140,217,.6); background: #131B23; color: #EFB653; cursor: pointer; pointer-events: auto;
          font: italic 19px/1 Georgia, serif; opacity: .75; }
  .back:hover { opacity: 1; }
  @media (pointer: coarse) { .back { width: 44px; height: 44px; font-size: 22px; opacity: 1; } }
  .live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
<div class="ring" hidden></div>
<div class="nu">
  <svg aria-hidden="true">
    <defs>
      <radialGradient id="glow"><stop offset="0" stop-color="#FFE3A6"/><stop offset=".35" stop-color="#EFB653" stop-opacity=".55"/><stop offset="1" stop-color="#EFB653" stop-opacity="0"/></radialGradient>
      <linearGradient id="face" x1="0" y1="0" x2="1" y2=".5"><stop offset="0" stop-color="#F7F3EA"/><stop offset="1" stop-color="#DDD5E6"/></linearGradient>
    </defs>
    <ellipse id="shade" cx="0" cy="0" rx="30" ry="4.5" fill="#A38CD9"/>
    <g id="body">
      <g id="rays" fill="none" stroke-width="2.6" stroke-linecap="round">${SPECTRUM.map((c) => `<line stroke="${c}"/>`).join('')}</g>
      <g id="low">
        <ellipse id="footL" cx="-11" cy="-4" rx="7.5" ry="4.5" fill="#7A64B5"/>
        <ellipse id="footR" cx="11" cy="-4" rx="7.5" ry="4.5" fill="#7A64B5"/>
        <path d="M-23-23L0-15 23-23V-14L0-6-23-14Z" fill="#F2EEE5" stroke="#F2EEE5" stroke-width="4" stroke-linejoin="round"/>
      </g>
      <g id="mid">
        <path id="scarf" d="M-29-37L0-27 29-37V-27L0-17-29-27Z" fill="#A38CD9" stroke="#A38CD9" stroke-width="4" stroke-linejoin="round"/>
        <line id="armL" x1="-31" y1="-33" x2="-31" y2="-20" stroke="#F2EEE5" stroke-width="7.5" stroke-linecap="round"/>
        <line id="armR" x1="31" y1="-33" x2="31" y2="-20" stroke="#F2EEE5" stroke-width="7.5" stroke-linecap="round"/>
      </g>
      <g id="head">
        <g id="beam">
          <path d="M3-83L9-96 5-103 12-115" fill="none" stroke="#EFB653" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
          <circle id="halo" cx="12" cy="-116" r="15" fill="url(#glow)"/>
          <circle cx="12" cy="-116" r="4" fill="#FFF3D2"/>
        </g>
        <path d="M-37-66Q-37-75-28-78L-6-87Q0-89 6-87L28-78Q37-75 37-66V-51Q37-43 29-41L5-33Q0-31-5-33L-29-41Q-37-43-37-51Z" fill="url(#face)"/>
        <path d="M-31-77L-5-87Q0-89 5-87L31-77 5-69Q0-67.500-5-69Z" fill="#FFFEFA"/>
        <g id="features">
          <ellipse cx="-23" cy="-46" rx="5" ry="3" fill="#EFB653" opacity=".55"/>
          <ellipse cx="23" cy="-46" rx="5" ry="3" fill="#EFB653" opacity=".55"/>
          <g id="eyes">
            <g id="open">
              <ellipse cx="-13" cy="-54" rx="5.6" ry="7.2" fill="#1B1630"/><ellipse cx="13" cy="-54" rx="5.6" ry="7.2" fill="#1B1630"/>
              <circle cx="-11" cy="-57" r="2.1" fill="#fff"/><circle cx="15" cy="-57" r="2.1" fill="#fff"/>
              <circle cx="-15" cy="-51" r="1.1" fill="#C7B6F0"/><circle cx="11" cy="-51" r="1.1" fill="#C7B6F0"/>
            </g>
            <path id="shut" fill="none" stroke="#1B1630" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
          </g>
          <path id="mouth" fill="none" stroke="#1B1630" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
      </g>
    </g>
  </svg>
  <button class="hit" type="button" aria-label="Nu, the Elyvris mascot. Press Enter to pet, H for help, arrow keys to walk, P to play, Escape to hide."></button>
  <button class="close" type="button" aria-label="Hide Nu" title="Hide Nu">×</button>
</div>
<div class="ball" hidden></div>
<div class="bubble"><div aria-hidden="true"><span class="said"></span><span class="rest"></span></div><div class="choices" role="group"></div></div>
<div class="live" aria-live="polite"></div>
<button class="back" type="button" aria-label="Show Nu, the Elyvris mascot" title="Show Nu" hidden>ν</button>`;

  const $ = (q) => root.querySelector(q);
  const ui = {
    nu: $('.nu'), hit: $('.hit'), close: $('.close'), ball: $('.ball'), bubble: $('.bubble'),
    said: $('.said'), rest: $('.rest'), live: $('.live'), back: $('.back'), choices: $('.choices'), ring: $('.ring'),
  };
  const art = {};
  for (const id of ['shade', 'body', 'rays', 'footL', 'footR', 'mid', 'scarf', 'armL', 'armR', 'head', 'beam', 'halo', 'features', 'eyes', 'open', 'shut', 'mouth']) art[id] = $('#' + id);

  const EYES = {
    happy: 'M-19-52Q-13-60-7-52M7-52Q13-60 19-52',
    sleep: 'M-19-54Q-13-49-7-54M7-54Q13-49 19-54',
    squeeze: 'M-18-59L-9-54-18-49M18-59L9-54 18-49',
  };
  const MOUTHS = {
    smile: 'M-4-44Q0-40 4-44', open: 'M-3.500-44Q0-47 3.500-44Q4-38.500 0-38.500Q-4-38.500-3.500-44Z', flat: 'M-3-43H3',
  };

  // ------------------------------------------------------------- Nu's live state
  const nu = {
    x: 0, y: 0, vx: 0, vy: 0, facing: -1,
    state: 'fall',        // idle, walk, crouch, air, drag, sleep
    perch: null,          // the element under the feet, or null for the floor
    timer: 1, targetX: 0, speed: 80, then: null, hop: null,
    mood: '', moodFor: 0, stride: 0, wave: 0, iris: 0,
    blink: 2, lookX: 0, lookY: 0,
  };
  // A spring pulls a value towards a target and overshoots a little. This is
  // what makes the layers wobble instead of moving like one stiff block.
  const spring = (k, c) => ({ v: 0, d: 0, k, c });
  const pull = (s, target, dt) => { s.d += ((target - s.v) * s.k - s.d * s.c) * dt; s.v += s.d * dt; };
  const springs = {
    unfold: spring(190, 13), squash: spring(420, 17), lag: spring(230, 13),
    tilt: spring(130, 11), beam: spring(150, 7), hang: spring(220, 28), raiseL: spring(150, 16), raiseR: spring(150, 16),
  };

  const mouse = { x: -999, y: -999, seen: false, movedAt: 0, busyAt: 0 };
  const speech = { text: '', shown: 0, until: 0, last: -99, used: {}, options: [], ring: null, side: '', sideFor: '', sideAt: 0 };
  let ball = null, grab = null, hidden = false, frame = 0, last = 0, now = 0, tick = 0, scale = 1;

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const width = () => document.documentElement.clientWidth;
  const floorY = () => window.innerHeight - 5;

  // Choose a line at random, but go through the whole list before repeating.
  // A kind can be nested ("time.late"). {braces} are replaced by real values.
  function pick(kind, values = {}) {
    let left = speech.used[kind];
    if (!left?.length) left = speech.used[kind] = [...kind.split('.').reduce((o, k) => o[k], WORDS)];
    return fill(left.splice(Math.floor(Math.random() * left.length), 1)[0], values);
  }
  function fill(line, values = {}) {
    const today = new Date(); // the clock of the visitor's own device, in their time zone
    const all = {
      time: today.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
      day: today.toLocaleDateString('en', { weekday: 'long' }), visits: notes.visits, ...values,
    };
    return line.replace(/\{(\w+)\}/g, (whole, name) => all[name] ?? whole);
  }

  // --------------------------------------------------------- 3. Places to stand
  // The lower edge of the page header while it is on screen: Nu stays below it.
  function roof() {
    const r = document.querySelector('header')?.getBoundingClientRect();
    return r && r.top <= 0 && r.bottom > 0 ? r.bottom : 0;
  }
  const topOf = (el) => (el ? el.getBoundingClientRect().top + 1 : floorY());
  function rangeOf(el) {
    const edge = 40 * scale;
    if (!el) return [edge, width() - edge];
    const r = el.getBoundingClientRect();
    return [Math.max(edge, r.left + 26 * scale), Math.min(width() - edge, r.right - 26 * scale)];
  }
  function canStand(el) {
    if (!el) return true;
    const r = el.getBoundingClientRect();
    const [a, b] = rangeOf(el);
    return el.isConnected && r.height > 0 && b - a > 30 && r.top > roof() + 100 * scale && r.top < window.innerHeight - 40;
  }
  const perches = () => (PERCHES ? [...document.querySelectorAll(PERCHES)].filter(canStand) : []);

  // The box around every line of text on the page, and how much of that text a
  // rectangle would hide, in square pixels.
  function textLines() {
    return [...document.querySelectorAll(TEXT)].flatMap((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return [...range.getClientRects()];
    });
  }
  function textUnder(lines, x, y, w, h) {
    return lines.reduce((sum, r) => sum + Math.max(0, Math.min(r.right, x + w) - Math.max(r.left, x)) * Math.max(0, Math.min(r.bottom, y + h) - Math.max(r.top, y)), 0);
  }

  // Try a few spots around x and keep the one that hides the least text.
  // "hides" is the hidden area in square pixels: 0 means every word stays readable.
  function clearSpot(perch, x, spread) {
    const [a, b] = rangeOf(perch), y = topOf(perch), half = 38 * scale, tall = 92 * scale;
    const lines = textLines();
    let best = null;
    for (let i = 0; i < 30; i++) {
      const spot = clamp(x + rand(-spread, spread), a, b);
      const hides = textUnder(lines, spot - half, y - tall, half * 2, tall);
      if (!best || hides < best.hides) best = { x: spot, hides };
      if (!hides) break;
    }
    return best;
  }

  // ----------------------------------------------------------------- 4. Actions
  // asked = the visitor did something to get this line. Lines nobody asked for
  // never interrupt an open question or the tour.
  function say(text, asked = false) {
    if (hidden || !text || (!asked && (asking() || trip))) return;
    closeQuestion();
    speech.text = text;
    speech.shown = calm.matches ? text.length : 0;
    speech.until = now + 2.4 + text.length * 0.07;
    speech.last = now;
    if (asked) ui.live.textContent = text; // read aloud only when the visitor asked
  }

  const asking = () => speech.options.length > 0 && now < speech.until;
  function closeQuestion() {
    speech.options = []; speech.ring = null; speech.until = Math.min(speech.until, now);
    ui.choices.replaceChildren(); ui.bubble.classList.remove('asks');
  }

  // A line with buttons. options = [[label, what to do], ...]
  function ask(text, options, { asked = true, seconds = 45, ring = null } = {}) {
    const byKeyboard = ui.choices.contains(root.activeElement) || (asked && usedKeyboard);
    say(text, asked);
    if (speech.text !== text) return; // not allowed to talk now
    speech.options = options; speech.until = now + seconds; speech.ring = ring;
    for (const [label, action] of options) {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = label;
      button.addEventListener('click', (e) => { usedKeyboard = e.detail === 0; closeQuestion(); action(); if (usedKeyboard && !asking()) ui.hit.focus({ preventScroll: true }); });
      ui.choices.append(button);
    }
    ui.choices.setAttribute('aria-label', text);
    ui.bubble.classList.add('asks');
    if (nu.state === 'walk' || nu.state === 'sleep') rest(1);
    if (byKeyboard) ui.choices.firstChild.focus({ preventScroll: true });
  }
  let usedKeyboard = false;

  function feel(mood, seconds) { nu.mood = mood; nu.moodFor = seconds; }

  function rest(seconds = rand(1.6, 4.5)) {
    nu.state = 'idle'; nu.vx = nu.vy = 0; nu.timer = seconds; nu.then = null;
  }

  function walkTo(x, speed = rand(60, 105), then = null) {
    const [a, b] = rangeOf(nu.perch);
    nu.targetX = clamp(x, a, b); nu.speed = speed; nu.then = then; nu.state = 'walk';
  }

  function hopTo(perch, x) {
    const [a, b] = rangeOf(perch);
    nu.hop = { perch, x: clamp(x, a, b) };
    nu.facing = nu.hop.x < nu.x ? -1 : 1;
    nu.state = 'crouch'; nu.timer = 0.2;
  }

  // Leave the ground on the arc that ends exactly at the chosen spot.
  function takeOff() {
    const { perch, x } = nu.hop;
    const goalY = topOf(perch);
    const peak = Math.max(20, Math.min(nu.y, goalY) - 46);
    const up = Math.sqrt((2 * Math.max(8, nu.y - peak)) / GRAVITY);
    const down = Math.sqrt((2 * Math.max(8, goalY - peak)) / GRAVITY);
    nu.vy = -GRAVITY * up;
    nu.vx = (x - nu.x) / (up + down);
    nu.hop.left = up + down;
    nu.perch = null; nu.state = 'air';
    springs.squash.d += 5;
  }

  function sparkle(count, letter) {
    if (calm.matches) return;
    for (let i = 0; i < count; i++) {
      const bit = document.createElement('div');
      const colour = letter ? '#C7B6F0' : SPECTRUM[i % SPECTRUM.length];
      bit.className = letter ? 'bit' : 'bit dot';
      if (letter) { bit.textContent = letter; bit.style.color = colour; } else bit.style.background = colour;
      root.append(bit);
      const x = nu.x + rand(-14, 14) + (letter ? 26 * scale : 0), y = nu.y - (letter ? 84 : 62) * scale;
      const angle = letter ? rand(-1.3, -0.9) : -Math.PI * (0.08 + (0.84 * (i + 0.5)) / count);
      const far = letter ? 46 : rand(56, 84);
      bit.animate([
        { transform: `translate(${x}px, ${y}px) scale(.5)`, opacity: 0 },
        { opacity: 1, offset: 0.2 },
        { transform: `translate(${x + Math.cos(angle) * far}px, ${y + Math.sin(angle) * far}px) scale(1)`, opacity: 0 },
      ], { duration: letter ? 2400 : 850, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => bit.remove();
    }
  }

  function pet() {
    const wasAsleep = nu.state === 'sleep';
    if (nu.state === 'sleep' || nu.state === 'walk') rest(2.4);
    if (nu.state === 'idle') nu.timer = Math.max(nu.timer, 2.4);
    feel('happy', 1.9);
    nu.iris = 1;
    springs.unfold.d += calm.matches ? 0 : 7;
    sparkle(6);
    count.pets++;
    if (trip || speech.ring) return;   // do not talk over the tour
    if (wasAsleep) say(pick('wake'), true);
    else if (now > speech.until || Math.random() < 0.4) {
      const text = count.pets === 9 ? pick('manyPets', { pets: count.pets }) : pick('pet');
      ask(text, [[B.help, help], ...(calm.matches || ball ? [] : [[B.play, play]])], { seconds: 7 });
    }
  }
  const B = WORDS.buttons, count = { pets: 0, throws: 0 };

  function play() {
    trip = null;
    if (calm.matches) { say(pick('still'), true); return; }
    if (ball) return;
    ball = { x: nu.x + nu.facing * 20, y: nu.y - 110 * scale, vx: nu.facing * 210, vy: -520, held: false, carried: false, waiting: true, since: now };
    ui.ball.hidden = false;
    if (nu.state === 'sleep') rest(1);
    nu.wave = 1.2;
    say(pick('play'), true);
  }
  function endPlay() { ball = null; ui.ball.hidden = true; if (nu.state !== 'air' && nu.state !== 'drag') rest(1.5); }

  function hide(remember = true) {
    hidden = true; endPlay(); grab = null;
    closeQuestion(); trip = null; speech.text = ''; ui.ring.hidden = true;
    ui.nu.hidden = ui.bubble.hidden = true; ui.back.hidden = false;
    cancelAnimationFrame(frame); frame = 0;
    if (remember) keep({ hidden: true });
  }
  function show() {
    hidden = false;
    ui.nu.hidden = ui.bubble.hidden = false; ui.back.hidden = true;
    keep({ hidden: false });
    enter(); start();
  }

  // Nu always starts on the right, away from the page title: on the perch that is
  // furthest right, or on the floor when no perch reaches that side (phones).
  function startPlace() {
    const right = perches().map((el) => {
      const [a, b] = rangeOf(el);
      return { perch: el, ...clearSpot(el, a + (b - a) * 0.68, (b - a) * 0.12) };
    }).filter((p) => !p.hides && p.x > width() * 0.65).sort((p, q) => topOf(p.perch) - topOf(q.perch));
    return right[0] || { perch: null, x: clearSpot(null, width() * 0.84, width() * 0.08).x };
  }

  // Nu drops in from the top, or simply stands there if motion is reduced.
  function enter() {
    scale = window.innerWidth < 640 ? 0.72 : 0.86;
    nu.perch = null; nu.vx = nu.vy = 0;
    const goal = startPlace();
    nu.x = goal.x; nu.facing = nu.x > width() / 2 ? -1 : 1;
    mouse.busyAt = now;
    if (calm.matches) { nu.perch = goal.perch; nu.hop = null; nu.y = topOf(goal.perch); rest(2); } else {
      nu.y = -20; nu.state = 'air';
      nu.hop = { ...goal, left: Math.sqrt((2 * (topOf(goal.perch) + 20)) / GRAVITY) };
    }
    greet = true;
  }
  let greet = false;

  // --------------------------------------------------------------- 5. Decisions
  // Find another perch, but only one where Nu hides no text.
  function clearPerch() {
    for (const el of perches().filter((p) => p !== nu.perch).sort(() => Math.random() - 0.5)) {
      const r = el.getBoundingClientRect(), spot = clearSpot(el, (r.left + r.right) / 2, r.width / 2);
      if (!spot.hides) return { perch: el, x: spot.x };
    }
    return null;
  }
  function hopToClearPerch() {
    const goal = clearPerch();
    if (goal) hopTo(goal.perch, goal.x);
    return Boolean(goal);
  }

  // --- The greeting: who is this, and what time is it for them?
  const hour = () => new Date().getHours();
  function partOfDay(h = hour()) {
    return h < 5 ? 'late' : h < 8 ? 'early' : h < 12 ? 'morning' : h < 14 ? 'midday' : h < 18 ? 'afternoon' : h < 22 ? 'evening' : 'night';
  }
  let offer = false, today = new Date().toDateString();

  // Written down when a link is followed, so Nu can ask how it went. This note
  // lives in the tab (sessionStorage) and is gone when the tab closes.
  const WENT = 'elyvris-nu-went';
  function cameBackFrom() {
    try { const find = sessionStorage.getItem(WENT); sessionStorage.removeItem(WENT); return WORDS.places.find((p) => p.find === find); } catch { return null; }
  }

  function greeting() {
    const back = cameBackFrom(), before = notes.last, gap = before ? Date.now() - before : null;
    if (gap === null || gap > 30 * 60e3) keep({ visits: (notes.visits || 0) + 1 });
    keep({ last: Date.now() });
    if (back) return back.back;
    if (gap === null) { offer = !notes.tour; return pick('hello'); }
    if (gap < 30 * 60e3) return pick('reload');
    const days = Math.floor(gap / 864e5), d = new Date(), date = `${d.getMonth() + 1}-${d.getDate()}`, part = partOfDay();
    if (days >= 14) return pick('longAway', { days });
    if (date === '1-1') return pick('newYear');
    if (date === '5-16') return pick('dayOfLight');
    if (notes.visits % 10 === 0) return pick('milestone');
    if (part === 'late' || part === 'early') return pick('time.' + part);
    if (d.getDay() === 1 && part === 'morning') return pick('monday');
    if (d.getDay() === 5 && part === 'evening') return pick('friday');
    if (d.getDay() % 6 === 0 && Math.random() < 0.5) return pick('weekend');
    return pick('time.' + part);
  }

  function offerTour() {
    offer = false; keep({ tour: 'offered' });
    const part = partOfDay();
    ask(pick('offer.' + (WORDS.offer[part] ? part : 'any')), [
      [B.tour, startTour], [B.which, which],
      [B.fine, () => say(pick('noThanks'), true)],
    ], { asked: false, seconds: 30 });
  }

  // --- Helping
  const never = () => { nu.wave = 0.9; };
  function help() {
    trip = null;
    ask(pick('help'), [[B.tour, startTour], [B.which, which], [B.fact, fact], [B.never, never]]);
  }
  function fact() { ask(pick('idle'), [[B.another, fact], [B.enough, never]], { seconds: 20 }); }
  function which() {
    ask(pick('which'), WORDS.places.filter((p) => p.need && document.querySelector(p.find)).map((p) => [p.need, () => {
      goTo(p, (link) => ask(p.found, [[B.open, () => link.click()], [B.wrong, which]], { seconds: 60, ring: link }));
    }]));
  }
  function startTour() {
    const stops = WORDS.places.filter((p) => p.tour && document.querySelector(p.find));
    const visit = (i) => {
      if (i === stops.length) { keep({ tour: 'done' }); feel('happy', 2); sparkle(6); ask(pick('tourEnd'), [[B.which, which], [B.good, never]], { seconds: 20 }); return; }
      goTo(stops[i], (link) => ask(stops[i].tour, [
        [i === stops.length - 1 ? B.finish : `${B.next} (${i + 1}/${stops.length})`, () => visit(i + 1)],
        [B.open, () => link.click()], [B.stop, () => say(pick('noThanks'), true)],
      ], { seconds: 120, ring: link }));
    };
    visit(0);
  }

  // --- Going to a place: scroll it into view, wait for the page to stop, hop
  // there, then do what comes next. "trip" holds the journey while it lasts.
  let trip = null;
  function goTo(place, arrived) {
    const link = document.querySelector(place.find);
    if (ball) endPlay();
    const stand = (place.stand && link.querySelector(place.stand)) || (PERCHES && link.closest(PERCHES));
    trip = { link, stand, arrived, phase: 'scroll', since: now, top: null, still: 0 };
    link.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
  }
  function travel(dt) {
    if (!trip || nu.state === 'drag' || nu.state === 'air' || nu.state === 'crouch') return;
    const box = trip.link.getBoundingClientRect();
    if (trip.phase === 'scroll') {
      trip.still = trip.top !== null && Math.abs(box.top - trip.top) < 0.5 ? trip.still + dt : 0;
      trip.top = box.top;
      if (trip.still < 0.25 && now - trip.since < 3) return;
      const perch = trip.stand && canStand(trip.stand) ? trip.stand : null;
      const spot = clearSpot(perch, (box.left + box.right) / 2, box.width * 0.45).x;
      trip.phase = 'move';
      if (calm.matches) { nu.perch = perch; nu.x = spot; rest(1); } else if (perch === nu.perch) walkTo(spot, 260); else hopTo(perch, spot);
      return;
    }
    if (nu.state === 'idle' || now - trip.since > 9) {
      const { arrived, link } = trip;
      trip = null; nu.wave = 0.8; arrived(link);
    }
  }

  // --- Noticing things. Each remark is made at most once per page load, and
  // only when Nu has been quiet for a while.
  const made = new Set();
  // "line" is a kind from nu-words.js, or a finished sentence if "ready" is true.
  function remark(name, line, { options, values, ready } = {}) {
    if (hidden || made.has(name) || greet || offer || trip || asking() || now < speech.until || now - speech.last < 10) return;
    if (['drag', 'sleep', 'air'].includes(nu.state)) return;
    made.add(name);
    const text = ready ? line : pick(line, values);
    if (options) ask(text, options, { asked: false, seconds: 20 }); else say(text);
  }
  const over = { place: null, since: 0 }, scrolls = { y: scrollY, dir: 0, turns: [] };
  function notice() {
    if (over.place && now - over.since > 2.5) remark('hover ' + over.place.find, over.place.hover, { ready: true });
    if (new Date().toDateString() !== today) { today = new Date().toDateString(); made.delete('midnight'); remark('midnight', 'midnight'); }
    if (now > 300 && now - mouse.busyAt < 5) remark('stillHere', 'stillHere');
  }
  addEventListener('pointermove', (e) => {
    const place = e.pointerType === 'touch' ? null : WORDS.places.find((p) => e.target.closest?.(p.find)) || null;
    if (place !== over.place) { over.place = place; over.since = now; }
  }, { passive: true });
  addEventListener('scroll', () => {
    const y = scrollY, step = y - scrolls.y;
    if (trip || asking()) { scrolls.y = y; scrolls.turns = []; return; }
    if (Math.abs(step) > 150) {              // count long scrolls that change direction
      if (Math.sign(step) !== scrolls.dir) { scrolls.dir = Math.sign(step); scrolls.turns.push(now); }
      scrolls.y = y;
      scrolls.turns = scrolls.turns.filter((t) => now - t < 8);
      if (scrolls.turns.length > 4) { scrolls.turns = []; remark('lost', 'lost', { options: [[B.help, help], [B.looking, never]] }); return; }
    }
    if (y > 80 && y + innerHeight >= document.documentElement.scrollHeight - 3) remark('bottom', 'bottom');
  }, { passive: true });
  document.addEventListener('copy', () => remark('copy', 'copy'));
  addEventListener('offline', () => { say(pick('offline')); });
  addEventListener('online', () => { say(pick('online')); });
  document.addEventListener('click', (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // opened somewhere else
    const place = WORDS.places.find((p) => e.target.closest?.(p.find));
    if (place) try { sessionStorage.setItem(WENT, place.find); } catch { /* storage can be blocked */ }
  });
  addEventListener('pageshow', (e) => {      // the Back button can bring the page back as it was
    if (!e.persisted || hidden) return;
    const back = cameBackFrom();
    if (back) { closeQuestion(); nu.wave = 1.2; if (nu.state === 'sleep') rest(2); say(back.back); }
  });

  function decide() {
    if (greet) { greet = false; nu.wave = 1.8; say(greeting()); rest(4.5); return; }
    if (asking() || trip) { rest(0.5); return; }
    if (offer) { if (now > speech.until + 0.6) offerTour(); rest(0.5); return; }
    if (calm.matches) { rest(4); return; }
    if (now - mouse.busyAt > SLEEP_AFTER) { nu.state = 'sleep'; nu.timer = 1; return; }

    const mayTalk = now - speech.last > QUIET;
    const place = nu.perch && WORDS.places.find((p) => p.stand && p.idle && nu.perch === document.querySelector(p.find)?.querySelector(p.stand));
    if (place && mayTalk && !made.has('idle ' + place.find)) { made.add('idle ' + place.find); say(place.idle); nu.wave = 0.9; rest(4); return; }

    // Good manners: after being dropped on a sentence, or when the page has
    // scrolled, move away from the words.
    if (clearSpot(nu.perch, nu.x, 0).hides) {
      const beside = clearSpot(nu.perch, nu.x, 260);
      if (!beside.hides) { walkTo(beside.x, 120); return; }
      if (hopToClearPerch()) return;
      if (nu.perch) { hopTo(null, clearSpot(null, nu.x, 400).x); return; }
    }

    // Curious: if the mouse has stopped somewhere close, go and look at it.
    const near = Math.abs(mouse.x - nu.x);
    const side = mouse.x < nu.x ? 1 : -1;
    if (mouse.seen && now - mouse.movedAt > 1.2 && near > 90 && near < 420 && Math.random() < 0.4 && !clearSpot(nu.perch, mouse.x + side * 56, 0).hides) {
      walkTo(mouse.x + side * 56, 125, () => {
        rest(3); nu.facing = -side; springs.tilt.d += 60 * -side;
        if (now - speech.last > QUIET) say(pick('curious'));
      });
      return;
    }

    const dice = Math.random();
    if (dice < 0.36) {
      if ((!nu.perch || Math.random() < 0.65) && hopToClearPerch()) return;
      if (nu.perch) hopTo(null, clearSpot(null, nu.x, 260).x); else walkTo(clearSpot(null, nu.x, 320).x);
    } else if (dice < 0.7) {
      walkTo(clearSpot(nu.perch, nu.x, 300).x);
    } else if (dice < 0.8) {
      springs.unfold.d += 6; rest(2.2);          // a stretch
    } else if (dice < 0.92 && mayTalk) {
      const late = ['late', 'night'].includes(partOfDay());
      say(pick(late && Math.random() < 0.4 ? 'lateIdle' : Math.random() < 0.3 ? 'tips' : 'idle')); rest(5);
    } else {
      nu.facing *= -1; rest();                   // a look around
    }
  }

  // The game of fetch, checked every frame while the ball of light is out.
  function fetchGame() {
    if (!ball || ball.held || nu.state === 'drag' || nu.state === 'air' || nu.state === 'crouch') return;
    if (ball.waiting) {
      if (now - ball.since > 25) { endPlay(); return; }
      if (nu.state === 'walk') rest(1);
      nu.timer = 1; nu.facing = ball.x < nu.x ? -1 : 1;
      return;
    }
    if (ball.carried) return; // already walking back with it
    if (nu.perch) { hopTo(null, ball.x); return; }
    const dx = ball.x - nu.x;
    if (Math.abs(dx) < 24 * scale && ball.y > nu.y - 74 * scale) {
      ball.carried = true; feel('happy', 1.2);
      const home = mouse.seen ? mouse.x : width() / 2;
      walkTo(Math.abs(home - nu.x) < 70 ? nu.x + (nu.x > width() / 2 ? -130 : 130) : home, 200, () => {
        ball.carried = false; ball.waiting = true; ball.since = now;
        ball.vx = nu.facing * 130; ball.vy = -330;
        rest(1); say(pick('again'));
      });
    } else if (Math.abs(dx) > 8) walkTo(ball.x, 330);
  }

  // ---------------------------------------------------------------- 6. Movement
  function land(speed, onto) {
    const flung = nu.hop === null;
    nu.perch = onto; nu.y = topOf(onto); nu.hop = null;
    springs.squash.d -= clamp(speed / 130, 2, 11);
    springs.unfold.d += clamp(speed / 260, 0, 5);
    if (flung && speed > 950) { feel('squeeze', 0.7); if (grabbedOnce) { count.throws++; if (count.throws === 5) say(pick('manyThrows')); else if (now - speech.last > 3) say(pick('thrown')); } }
    rest(flung ? 1.3 : rand(1.2, 3));
  }
  let grabbedOnce = false;

  function move(dt) {
    const s = nu.state;
    if (s === 'drag') {
      const vx = (grab.toX - nu.x) / dt, vy = (grab.toY - nu.y) / dt;
      nu.vx += (vx - nu.vx) * Math.min(1, dt * 14); nu.vy += (vy - nu.vy) * Math.min(1, dt * 14);
      nu.x = grab.toX; nu.y = grab.toY;
      return;
    }
    if (s === 'air') {
      const before = nu.y;
      nu.vy += GRAVITY * dt; nu.x += nu.vx * dt; nu.y += nu.vy * dt;
      if (nu.hop) {                        // a planned hop: finish on the target
        nu.hop.left -= dt;
        if (nu.hop.left <= 0) {
          if (canStand(nu.hop.perch)) { nu.x = nu.hop.x; land(nu.vy, nu.hop.perch); } else nu.hop = null;
        }
        return;
      }
      const [a, b] = rangeOf(null);        // a free fall: walls, perches, floor
      if (nu.x < a || nu.x > b) { nu.x = clamp(nu.x, a, b); nu.vx *= -0.55; springs.lag.d += nu.vx * 0.05; }
      if (nu.vy > 0) {
        for (const el of perches()) {
          const top = topOf(el), [l, r] = rangeOf(el);
          if (before <= top + 2 && nu.y >= top && nu.x > l - 16 && nu.x < r + 16) { nu.x = clamp(nu.x, l, r); land(nu.vy, el); return; }
        }
        if (nu.y >= floorY()) {
          if (nu.vy > 1300) { nu.y = floorY(); springs.squash.d -= 9; nu.vy *= -0.32; nu.vx *= 0.6; feel('squeeze', 0.7); } else land(nu.vy, null);
        }
      }
      return;
    }
    // Standing on something: follow it when the page scrolls or changes size.
    if (nu.perch) {
      const top = topOf(nu.perch);
      if (top > floorY() || !nu.perch.isConnected) nu.perch = null;          // scrolled below the window
      else if (top < roof() + 44 * scale) { nu.y = Math.max(nu.y, 40); nu.perch = null; nu.hop = null; nu.vx = 0; nu.vy = 0; nu.state = 'air'; return; }
    }
    nu.y = topOf(nu.perch);
    const [a, b] = rangeOf(nu.perch);
    nu.x = clamp(nu.x, a, b);

    if (s === 'walk') {
      nu.targetX = clamp(nu.targetX, a, b);
      const dx = nu.targetX - nu.x, stepLength = nu.speed * dt;
      nu.facing = Math.abs(dx) > 1 ? Math.sign(dx) : nu.facing;
      if (Math.abs(dx) <= stepLength) { nu.x = nu.targetX; const then = nu.then; rest(); then?.(); } else {
        nu.vx = Math.sign(dx) * nu.speed; nu.x += nu.vx * dt; nu.stride += dt * (5 + nu.speed * 0.05);
      }
      return;
    }
    nu.timer -= dt;
    if (s === 'crouch') { if (nu.timer <= 0) takeOff(); return; }
    if (s === 'sleep') {
      if (nu.timer <= 0) { sparkle(1, 'ν'); nu.timer = 2.6; }
      if (mouse.seen && now - mouse.movedAt < 0.2 && Math.hypot(mouse.x - nu.x, mouse.y - nu.y + 50) < 130) { rest(2.5); say(pick('wake')); }
      return;
    }
    if (nu.timer <= 0 && !ball) decide();
  }

  function moveBall(dt) {
    if (!ball) return;
    const r = 11;
    if (ball.held) { ball.x = ball.toX; ball.y = ball.toY; } else if (ball.carried) {
      if (nu.state === 'drag' || nu.state === 'air') { ball.carried = false; ball.waiting = true; ball.since = now; } else {
        ball.x = nu.x; ball.y = nu.y - (112 + springs.unfold.v * 22) * scale; ball.vx = ball.vy = 0;
      }
    } else {
      ball.vy += GRAVITY * 0.7 * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt;
      if (ball.x < r || ball.x > width() - r) { ball.x = clamp(ball.x, r, width() - r); ball.vx *= -0.75; }
      if (ball.y < r) { ball.y = r; ball.vy = Math.abs(ball.vy) * 0.6; }
      if (ball.y > floorY() - r) {
        ball.y = floorY() - r; ball.vy = ball.vy > 90 ? -ball.vy * 0.62 : 0; ball.vx *= ball.vy ? 0.86 : Math.exp(-2.6 * dt);
      }
    }
    ui.ball.style.transform = `translate(${ball.x}px, ${ball.y}px)`;
  }

  // -------------------------------------------------------------------- 7. Pose
  function pose(dt) {
    const s = nu.state, dragged = s === 'drag', asleep = s === 'sleep', still = calm.matches;
    const sp = springs;
    if (nu.moodFor > 0) nu.moodFor -= dt; else nu.mood = '';
    nu.wave = Math.max(0, nu.wave - dt); nu.iris = Math.max(0, nu.iris - dt * 0.55);

    // Springs: moving fast or being held up pulls the layers apart.
    const breathe = still ? 0 : Math.sin(now * (asleep ? 1.5 : 2.6)) * (asleep ? 0.06 : 0.035);
    const airy = s === 'air' ? clamp(Math.abs(nu.vy) / 1900, 0, 0.55) : 0;
    pull(sp.unfold, dragged ? 0.95 + clamp(Math.abs(nu.vy) / 2500, 0, 0.5) : airy + breathe, dt);
    pull(sp.squash, s === 'crouch' ? -0.2 : asleep ? -0.07 : 0, dt);
    pull(sp.lag, dragged || s === 'air' ? clamp(-nu.vx * 0.012, -13, 13) : s === 'walk' ? nu.facing * 1.8 : 0, dt);
    pull(sp.tilt, dragged ? clamp(nu.vx * 0.03, -32, 32) : s === 'air' ? clamp(nu.vx * 0.02, -16, 16) : s === 'walk' ? nu.facing * clamp(nu.speed * 0.022, 0, 7) : 0, dt);
    pull(sp.beam, clamp(-nu.vx * 0.045, -34, 34) + (asleep ? 26 : 0), dt);
    pull(sp.hang, dragged ? 1 : 0, dt);
    const carrying = ball?.carried;
    const waving = nu.wave > 0 ? 138 + Math.sin(now * 13) * 24 : 0;
    const swing = s === 'walk' ? Math.sin(nu.stride) * 20 : 0;
    pull(sp.raiseR, carrying ? 165 : dragged || s === 'air' ? 118 : waving || 14 + swing, dt);
    pull(sp.raiseL, carrying ? 165 : dragged || s === 'air' ? 118 : 14 - swing, dt);

    const unfold = clamp(sp.unfold.v, -0.25, 1.7), squash = clamp(sp.squash.v, -0.42, 0.3);
    const lift = 24 * unfold, bob = s === 'walk' ? Math.abs(Math.sin(nu.stride)) * 2.6 : 0;

    ui.nu.style.transform = `translate(${nu.x.toFixed(1)}px, ${nu.y.toFixed(1)}px)`;
    // The × sits on Nu's right, or on the left when the window ends there.
    ui.close.style.left = `${nu.x + 30 * scale + 30 > width() ? -30 * scale - 26 : 30 * scale}px`;
    const pivot = -52 * sp.hang.v; // held: swing from the head. standing: from the feet
    art.body.setAttribute('transform', `scale(${scale}) translate(0 ${(sp.hang.v * lift - bob).toFixed(2)}) rotate(${sp.tilt.v.toFixed(2)} 0 ${pivot.toFixed(1)}) scale(${(1 - squash * 0.75).toFixed(3)} ${(1 + squash).toFixed(3)})`);
    art.mid.setAttribute('transform', `translate(${(sp.lag.v * 0.45).toFixed(2)} ${(-lift * 0.45).toFixed(2)})`);

    // Where to look: the ball, else the mouse, else straight ahead.
    const eyeY = nu.y - 54 * scale;
    let lx = nu.facing * 0.5, ly = 0;
    const goal = ball && !ball.carried ? ball : mouse.seen && now - mouse.movedAt < 6 ? mouse : null;
    if (goal && !asleep) { const gx = goal.x - nu.x, gy = goal.y - eyeY, d = Math.hypot(gx, gy) || 1, k = Math.min(1, d / 90); lx = (gx / d) * k; ly = (gy / d) * k; }
    const ease = 1 - Math.exp(-10 * dt);
    nu.lookX += (lx - nu.lookX) * ease; nu.lookY += (ly - nu.lookY) * ease;

    art.head.setAttribute('transform', `translate(${sp.lag.v.toFixed(2)} ${(-lift + (asleep ? 3 : 0)).toFixed(2)}) rotate(${(nu.lookX * 3 + (asleep ? nu.facing * 7 : 0)).toFixed(2)} 0 -36)`);
    art.features.setAttribute('transform', `translate(${(nu.lookX * 3 + nu.facing * 2.2).toFixed(2)} ${(nu.lookY * 1.8).toFixed(2)})`);
    art.eyes.setAttribute('transform', `translate(${(nu.lookX * 1.8).toFixed(2)} ${(nu.lookY * 1.4).toFixed(2)})`);
    art.beam.setAttribute('transform', `rotate(${sp.beam.v.toFixed(2)} 3 -84)`);
    art.halo.setAttribute('r', (asleep ? 8 : 14 + Math.sin(now * 3.1) * (still ? 0 : 1.6) + nu.iris * 8).toFixed(1));

    // The light inside: colours fan out as the layers open. "Light, unfolded."
    const open = clamp(unfold, 0, 1.3);
    art.rays.setAttribute('opacity', clamp((open - 0.12) * 1.6, 0, 1).toFixed(2));
    [...art.rays.children].forEach((ray, i) => {
      const spread = i - 2.5;
      ray.setAttribute('x1', (sp.lag.v + spread * 4).toFixed(1)); ray.setAttribute('y1', (-40 - lift).toFixed(1));
      ray.setAttribute('x2', (spread * (4 + open * 2.4)).toFixed(1)); ray.setAttribute('y2', '-12');
    });
    const colour = nu.iris > 0.02 && !still ? `hsl(${(262 + (1 - nu.iris) * 720) % 360} 58% ${70}%)` : '#A38CD9';
    art.scarf.setAttribute('fill', colour); art.scarf.setAttribute('stroke', colour);

    // Feet and arms
    const phase = nu.stride, walking = s === 'walk' ? 1 : 0, dangle = s === 'air' || dragged ? 3 : 0;
    art.footL.setAttribute('transform', `translate(${(Math.cos(phase) * 5 * walking * nu.facing).toFixed(1)} ${(-Math.max(0, -Math.sin(phase)) * 5 * walking + dangle).toFixed(1)})`);
    art.footR.setAttribute('transform', `translate(${(-Math.cos(phase) * 5 * walking * nu.facing).toFixed(1)} ${(-Math.max(0, Math.sin(phase)) * 5 * walking + dangle).toFixed(1)})`);
    art.armR.setAttribute('transform', `rotate(${(-sp.raiseR.v).toFixed(1)} 31 -33)`);
    art.armL.setAttribute('transform', `rotate(${sp.raiseL.v.toFixed(1)} -31 -33)`);

    // Face
    nu.blink -= dt;
    if (nu.blink < -0.13) nu.blink = rand(1.8, 5.5);
    const eyes = asleep ? 'sleep' : nu.mood;
    const lids = EYES[eyes] || '';
    art.open.style.display = lids ? 'none' : '';
    if (!lids) {
      const h = nu.blink < 0 && !still ? 0.1 : dragged ? 1.14 : 1;
      art.open.setAttribute('transform', `translate(0 ${(-54 * (1 - h)).toFixed(2)}) scale(1 ${h})`);
    }
    if (art.shut.getAttribute('d') !== lids) art.shut.setAttribute('d', lids);
    const talking = speech.text && speech.shown < speech.text.length && Math.floor(now * 9) % 2;
    const mouth = MOUTHS[asleep ? 'flat' : dragged || talking || s === 'air' ? 'open' : 'smile'];
    if (art.mouth.getAttribute('d') !== mouth) { art.mouth.setAttribute('d', mouth); art.mouth.setAttribute('fill', mouth === MOUTHS.open ? '#1B1630' : 'none'); }
    art.shade.setAttribute('opacity', dragged || s === 'air' ? 0 : 0.28);
    art.shade.setAttribute('transform', `scale(${scale})`);
    ui.nu.classList.toggle('busy', dragged || s === 'air');
  }

  function drawBubble(dt) {
    // A question stays open while the mouse or the keyboard is on it.
    if (asking() && (ui.bubble.matches(':hover') || ui.choices.contains(root.activeElement))) speech.until = Math.max(speech.until, now + 5);
    const on = speech.text && now < speech.until;
    ui.bubble.classList.toggle('on', Boolean(on));
    drawRing();
    if (!on) { if (speech.options.length) closeQuestion(); return; }
    const before = Math.floor(speech.shown);
    speech.shown = Math.min(speech.text.length, speech.shown + dt * 42);
    const n = Math.floor(speech.shown);
    if (n !== before || ui.said.textContent + ui.rest.textContent !== speech.text) {
      ui.said.textContent = speech.text.slice(0, n); ui.rest.textContent = speech.text.slice(n);
    }
    const w = ui.bubble.offsetWidth, h = ui.bubble.offsetHeight;
    const steady = speech.options.length > 0; // buttons must not wobble with the breathing
    const tall = (BODY_H + (steady || nu.state === 'drag' ? 4 : 24 * Math.max(0, springs.unfold.v)) + (ball?.carried ? 12 : 0)) * scale;
    const gap = 50 * scale, inView = (top) => clamp(top, roof() + 8, Math.max(roof() + 8, window.innerHeight - h - 8));
    const beside = inView(nu.y - 96 * scale), lower = inView(nu.y - 24 * scale);
    const spots = {
      above: [clamp(nu.x - w / 2, 10, width() - w - 10), nu.y - tall - h - 6],
      right: [nu.x + gap, beside],
      left: [nu.x - gap - w, beside],
      lowRight: [nu.x + gap, lower],     // over the picture Nu stands on
      lowLeft: [nu.x - gap - w, lower],
    };
    const fits = Object.keys(spots).filter((k) => spots[k][0] >= 10 && spots[k][0] + w <= width() - 10 && spots[k][1] >= roof() + 8);
    // Twice a second, look which side hides the least text. Stay on the same side
    // unless it hides words and another one is clearly better.
    if (!fits.length) speech.side = '';
    else if (!fits.includes(speech.side) || speech.sideFor !== speech.text || now > speech.sideAt + 0.5) {
      const lines = textLines(), hides = (k) => textUnder(lines, ...spots[k], w, h);
      const best = fits.reduce((m, k) => (m && hides(m) <= hides(k) ? m : k), '');
      if (!fits.includes(speech.side) || speech.sideFor !== speech.text || hides(best) < hides(speech.side) * 0.6) speech.side = best;
      speech.sideFor = speech.text; speech.sideAt = now;
    }
    const [x, y] = spots[speech.side] || [Math.max(10, Math.min(nu.x + gap, width() - w - 10)), beside];
    ui.bubble.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  // The amber frame around the thing Nu is talking about.
  function drawRing() {
    const target = trip?.link || (asking() && speech.ring);
    ui.ring.hidden = !target;
    if (!target) return;
    const b = target.getBoundingClientRect();
    ui.ring.style.cssText = `transform:translate(${b.left - 8}px,${b.top - 8}px);width:${b.width + 16}px;height:${b.height + 16}px`;
  }

  function loop(ms) {
    frame = requestAnimationFrame(loop);
    // Asleep: draw one frame in three, to save battery.
    if (nu.state === 'sleep' && ++tick % 3) return;
    // On a slow computer, take several small steps per frame. One big step would
    // make the springs unstable; skipping time would make Nu move in slow motion.
    const passed = clamp((ms - last) / 1000, 0.001, 0.136);
    const steps = Math.ceil(passed / 0.034), dt = passed / steps;
    last = ms;
    for (let i = 0; i < steps; i++) { now += dt; fetchGame(); travel(dt); move(dt); moveBall(dt); pose(dt); }
    notice(); drawBubble(passed);
  }
  function start() {
    if (frame || hidden || document.hidden) return;
    last = performance.now(); frame = requestAnimationFrame(loop);
  }

  // ------------------------------------------------- 8. Mouse, touch, keyboard
  const sizeHit = () => {
    ui.hit.style.cssText = `left:${-40 * scale}px;top:${-96 * scale}px;width:${80 * scale}px;height:${98 * scale}px`;
    ui.close.style.cssText = `left:${30 * scale}px;top:${-114 * scale}px`;
  };
  let lastTap = -9, rub = { dir: 0, turns: 0, at: 0 };

  // Speed of the hand just before letting go, from the last 90 milliseconds.
  function track(g, e) { g.path.push([e.timeStamp, e.clientX, e.clientY]); while (g.path.length > 2 && e.timeStamp - g.path[0][0] > 90) g.path.shift(); }
  function flick(g, e) {
    const p = g.path.filter(([t]) => e.timeStamp - t < 120);
    if (p.length < 2) return [0, 0];
    const [t0, x0, y0] = p[0], [t1, x1, y1] = p[p.length - 1], d = Math.max(8, t1 - t0) / 1000;
    return [clamp((x1 - x0) / d, -1900, 1900), clamp((y1 - y0) / d, -1700, 1700)];
  }

  ui.hit.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    try { ui.hit.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    grab = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: nu.x - e.clientX, dy: nu.y - e.clientY, toX: nu.x, toY: nu.y, moved: false, path: [] };
    track(grab, e);
  });
  ui.hit.addEventListener('pointermove', (e) => {
    if (!grab || e.pointerId !== grab.id) {   // stroking without pressing
      const dir = Math.sign(e.movementX);
      if (now - rub.at > 1.1) rub = { dir: 0, turns: 0, at: now };
      if (dir && dir !== rub.dir) { rub.dir = dir; rub.turns++; }
      if (rub.turns >= 5 && nu.mood !== 'happy') { rub.turns = 0; pet(); }
      return;
    }
    track(grab, e);
    if (!grab.moved && Math.hypot(e.clientX - grab.x0, e.clientY - grab.y0) > 6) {
      grab.moved = grabbedOnce = true; nu.state = 'drag'; nu.perch = null; nu.hop = null; nu.vx = nu.vy = 0;
      if (now - speech.last > 4) say(pick('lift'));
    }
    grab.toX = clamp(e.clientX + grab.dx, 10, width() - 10);
    grab.toY = clamp(e.clientY + grab.dy, roof() + 100 * scale, floorY());
  });
  function letGo(e) {
    if (!grab || e.pointerId !== grab.id) return;
    const g = grab; grab = null;
    if (g.moved) {
      nu.perch = null; nu.hop = null; nu.state = 'air';
      [nu.vx, nu.vy] = e.type === 'pointerup' && !calm.matches ? flick(g, e) : [0, 0];
      if (calm.matches) { nu.y = floorY(); rest(3); }
    } else if (e.type === 'pointerup') {
      if (now - lastTap < 0.36) { lastTap = -9; play(); } else { lastTap = now; pet(); }
    }
  }
  ui.hit.addEventListener('pointerup', letGo);
  ui.hit.addEventListener('pointercancel', letGo);
  ui.hit.addEventListener('click', (e) => { usedKeyboard = false; if (e.detail === 0) pet(); }); // Enter, Space, screen readers
  ui.hit.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -90, ArrowRight: 90 }[e.key];
    if (step && ['idle', 'walk', 'sleep'].includes(nu.state) && !ball) { e.preventDefault(); walkTo(nu.x + step, 150); }
    if (e.key === 'p' || e.key === 'P') play();
    if (e.key === 'h' || e.key === 'H') { usedKeyboard = true; help(); }
    if (e.key === 'Escape') { if (asking()) closeQuestion(); else { hide(); ui.back.focus(); } }
  });
  ui.choices.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeQuestion(); ui.hit.focus({ preventScroll: true }); } });
  ui.close.addEventListener('click', () => hide());
  ui.back.addEventListener('click', () => { show(); ui.hit.focus({ preventScroll: true }); });

  let toss = null;
  ui.ball.addEventListener('pointerdown', (e) => {
    if (e.button || !ball) return;
    try { ui.ball.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    toss = { id: e.pointerId, path: [] }; track(toss, e);
    if (ball.carried && nu.state === 'walk') rest(1);
    ball.held = true; ball.carried = false; ball.toX = e.clientX; ball.toY = e.clientY;
  });
  ui.ball.addEventListener('pointermove', (e) => {
    if (!toss || !ball || e.pointerId !== toss.id) return;
    track(toss, e); ball.toX = e.clientX; ball.toY = clamp(e.clientY, 12, floorY() - 11);
  });
  const release = (e) => {
    if (!toss || e.pointerId !== toss.id) return;
    const t = toss; toss = null;
    if (!ball) return;
    ball.held = false; ball.waiting = false; [ball.vx, ball.vy] = flick(t, e);
  };
  ui.ball.addEventListener('pointerup', release);
  ui.ball.addEventListener('pointercancel', release);

  addEventListener('pointermove', (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.movedAt = mouse.busyAt = now; mouse.seen = e.pointerType !== 'touch';
  }, { passive: true });
  addEventListener('pointerdown', () => { mouse.busyAt = now; }, { passive: true });
  addEventListener('scroll', () => { mouse.busyAt = now; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { mouse.seen = false; });
  addEventListener('resize', () => { scale = window.innerWidth < 640 ? 0.72 : 0.86; sizeHit(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; leftAt = Date.now(); return; }
    start();
    const minutes = Math.round((Date.now() - leftAt) / 60e3);
    mouse.busyAt = now;
    if (leftAt && minutes >= 2) { if (nu.state === 'sleep') rest(2); made.delete('tabBack'); remark('tabBack', 'tabBack', { values: { minutes } }); }
  });
  let leftAt = 0;

  // A small door for other page scripts, for example: ElyvrisNu.say('Nice mirror!')
  window.ElyvrisNu = {
    say: (text) => say(String(text)), pet, play, help, tour: startTour, hide, show,
    get state() { return { ...nu, perch: nu.perch, unfold: springs.unfold.v, ball: ball && { ...ball }, speech: { ...speech }, options: speech.options.map(([label]) => label), notes: { ...notes }, trip: trip?.phase, hidden, now }; },
  };

  document.body.append(host);
  enter(); sizeHit();
  if (notes.hidden || phone.matches) hide(false); else start();
})();
