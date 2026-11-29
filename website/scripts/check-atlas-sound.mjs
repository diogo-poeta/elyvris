// Check of the Atlas explorer interface sounds (atlas-fx.js), without playing anything aloud.
// Each sound is rendered offline (OfflineAudioContext) through the real instrument chain and
// measured: peak level (must stay below clipping), loudness (RMS while it sounds, in dB below
// full scale), and how long it rings before falling 60 dB below its peak.
//
// Run it in a browser on the local site: open atlas.html, then in the console
//   const s = await import('./scripts/check-atlas-sound.mjs'); await s.run()

import { SOUNDS, createVoices } from "../atlas-fx.js";

const RATE = 44100, SECONDS = 2.5;
const PEAK_MAX = 0.5;    // well below clipping (1.0), so overlapping sounds stay clean
const PEAK_MIN = 0.01;   // still audible at normal volume

export async function run() {
  const results = {};
  const failures = [];
  for (const name of Object.keys(SOUNDS)) {
    const oc = new OfflineAudioContext(2, RATE * SECONDS, RATE);
    SOUNDS[name](createVoices(oc, oc.destination));
    const buf = await oc.startRendering();
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    let peak = 0;
    for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    let last = 0;
    for (let i = 0; i < L.length; i++) if (Math.max(Math.abs(L[i]), Math.abs(R[i])) > peak * 1e-3) last = i;
    let sum = 0;
    for (let i = 0; i <= last; i++) sum += (L[i] * L[i] + R[i] * R[i]) / 2;
    const rms = Math.sqrt(sum / Math.max(1, last + 1));
    results[name] = { peak: +peak.toFixed(3), loudness_dBFS: +(20 * Math.log10(rms)).toFixed(1), rings_s: +(last / RATE).toFixed(2) };
    if (peak > PEAK_MAX) failures.push(`${name}: peak ${peak.toFixed(3)} > ${PEAK_MAX}`);
    if (peak < PEAK_MIN) failures.push(`${name}: peak ${peak.toFixed(3)} < ${PEAK_MIN}`);
  }
  return { pass: failures.length === 0, results, failures };
}
