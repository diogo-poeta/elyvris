// Atlas explorer (atlas.html): interface sounds and text effects for the HUD theme.
//
// Sounds: soft mallet-and-glass chimes, synthesised here with the Web Audio API (sine partials,
// a short generated room reverb, a gentle low-pass). There are no audio files and nothing is
// copied from anywhere. Notes use simple musical intervals so they sound pleasant together.
// Sound starts only after the visitor's first click or key press (browsers require that), can
// be switched off with the "Sound" button, and that choice is remembered in this browser.
// The radius controls and the resonance map make no sound (Diogo's choice, 29 Nov 2026).
// Text effects are skipped when the visitor's system asks for reduced motion.

const KEY = "elyvris-atlas-sound";
let live = null;              // { ctx, v }: made on the first sound
let enabled = readSetting();

function readSetting() {
  try { return localStorage.getItem(KEY) !== "off"; } catch { return true; }
}

export const soundOn = () => enabled;
export function setSound(on) {
  enabled = on;
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* private mode: not remembered */ }
}

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// A small room: stereo noise that dies away over ~1.4 s, used as a convolution reverb.
function makeRoom(c, seconds = 1.4, shape = 3.5) {
  const len = Math.round(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** shape;
  }
  const room = c.createConvolver();
  room.buffer = buf;
  return room;
}

// The instrument. Signal chain: notes -> bus -> dry + room -> low-pass -> output.
// (No compressor: the browser's compressor muted the first ~0.2 s after it was created, and the
// levels stay far below clipping without one; scripts/check-atlas-sound.mjs measures them.)
// Exported so that the check can render every sound offline and measure it.
export function createVoices(c, output) {
  const bus = c.createGain();
  const soften = c.createBiquadFilter(); soften.type = "lowpass"; soften.frequency.value = 6500; soften.Q.value = 0.5;
  const send = c.createGain(); send.gain.value = 0.3;
  bus.connect(soften);
  bus.connect(send).connect(makeRoom(c)).connect(soften);
  soften.connect(output);

  // One soft mallet note: the fundamental rings longest; the octave and a quick 4th harmonic
  // give the "strike" at the start, like glass or a small marimba bar.
  function note(freq, { at = 0, dur = 0.45, vol = 0.1, bright = 0.3 } = {}) {
    const t = c.currentTime + at;
    for (const [mult, gain, life] of [[1, 1, 1], [2, 0.4 * bright, 0.5], [4, 0.5 * bright, 0.14]]) {
      const peak = vol * gain;
      if (peak < 1e-4) continue;
      const o = c.createOscillator(), g = c.createGain();
      o.type = "sine";
      o.frequency.value = freq * mult;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur * life);
      o.connect(g).connect(bus);
      o.start(t);
      o.stop(t + dur * life + 0.05);
    }
  }

  // A soft breath of air (filtered noise that swells and fades): used under the plot sweep.
  const noiseBuf = c.createBuffer(1, Math.round(c.sampleRate * 1), c.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  function air({ at = 0, dur = 0.6, vol = 0.03, f0 = 600, f1 = 2400 } = {}) {
    const t = c.currentTime + at;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noiseBuf;
    f.type = "bandpass"; f.Q.value = 0.9;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.35);
    g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(f).connect(g).connect(bus);
    s.start(t); s.stop(t + dur + 0.05);
  }
  return { note, air };
}

// Note frequencies (Hz, equal temperament, A4 = 440 Hz).
const N = { C4: 261.63, E4: 329.63, A5: 880, B5: 987.77, C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98 };

export const SOUNDS = {
  // Button press: one short, quiet glass tap.
  click: (v) => v.note(N.G6, { dur: 0.12, vol: 0.06, bright: 0.12 }),
  // Switch on: two notes rising a fifth; switch off: the same falling.
  toggleOn: (v) => { v.note(N.C6, { dur: 0.22, vol: 0.06 }); v.note(N.G6, { at: 0.07, dur: 0.3, vol: 0.06 }); },
  toggleOff: (v) => { v.note(N.G6, { dur: 0.22, vol: 0.055 }); v.note(N.C6, { at: 0.07, dur: 0.3, vol: 0.055 }); },
  // A choice in a menu or the axis switch: one rounded note.
  select: (v) => v.note(N.D6, { dur: 0.3, vol: 0.07, bright: 0.25 }),
  // New material loaded: the signature chime, A5 then E6 (a rising fifth), with a soft ring.
  ready: (v) => { v.note(N.A5, { dur: 0.7, vol: 0.09, bright: 0.35 }); v.note(N.E6, { at: 0.09, dur: 0.9, vol: 0.08, bright: 0.35 }); },
  // Download done: a quick, light C-major arpeggio.
  transfer: (v) => { [N.C6, N.E6, N.G6].forEach((f, i) => v.note(f, { at: i * 0.065, dur: i === 2 ? 0.6 : 0.3, vol: 0.06, bright: 0.25 })); },
  // The plots sweeping in: a breath of air, very quiet.
  sweep: (v) => v.air({ dur: 0.65, vol: 0.028 }),
  // Something failed: two low notes falling, soft but clearly different.
  error: (v) => { v.note(N.E4, { dur: 0.35, vol: 0.11, bright: 0.1 }); v.note(N.C4, { at: 0.16, dur: 0.55, vol: 0.11, bright: 0.1 }); },
};

function play(name) {
  if (!enabled) return;
  // Only after a real click or key press, so the browser never blocks or warns.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  if (!live) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    live = { ctx, v: createVoices(ctx, master) };
  }
  if (live.ctx.state === "suspended") live.ctx.resume();
  SOUNDS[name](live.v);
}

export const sfx = {
  click: () => play("click"),
  toggle: (on) => play(on ? "toggleOn" : "toggleOff"),
  select: () => play("select"),
  ready: () => play("ready"),
  transfer: () => play("transfer"),
  sweep: () => play("sweep"),
  error: () => play("error"),
};

// "Decode" a text: random glyphs settle into the final text from left to right.
const GLYPHS = "ABCDEFGHJKLMNPRSTUVWXYZ0123456789#%&*+=<>/|";
export function decode(el, text, ms = 340) {
  if (el._target === text) return;
  el._target = text;
  cancelAnimationFrame(el._raf || 0);
  if (reducedMotion()) { el.textContent = text; return; }
  const start = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - start) / ms);
    const n = Math.floor(p * text.length);
    let s = text.slice(0, n);
    for (let i = n; i < text.length; i++) s += text[i] === " " ? " " : GLYPHS[(Math.random() * GLYPHS.length) | 0];
    el.textContent = s;
    if (p < 1) el._raf = requestAnimationFrame(step);
  };
  el._raf = requestAnimationFrame(step);
}

// Type a line of text one character at a time (the status line).
export function typeOut(el, text, perChar = 9) {
  clearTimeout(el._typing);
  if (reducedMotion()) { el.textContent = text; return; }
  let i = 0;
  const next = () => {
    i = Math.min(text.length, i + 2);
    el.textContent = text.slice(0, i);
    if (i < text.length) el._typing = setTimeout(next, perChar * 2);
  };
  next();
}
