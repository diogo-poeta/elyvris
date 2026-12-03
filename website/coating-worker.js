// Runs designs and tolerance checks off the page's main thread.
importScripts('coating-engine.js');
const E = self.CoatingEngine;
let lib = null;

function resolve(plain) {
  return { layers: plain.layers.map(l => ({ material: lib[l.material], thickness: l.thickness })), substrate: lib[plain.substrate] };
}
const plainOf = stack => stack.layers.map(l => ({ material: l.material.id, thickness: l.thickness }));

self.onmessage = async e => {
  const { id, type } = e.data;
  try {
    if (!lib) lib = E.library(await (await fetch('coating-materials.json?v=1')).json());
    if (type === 'design') {
      const { goal, substrate, materials, layers, starts, seed } = e.data;
      const r = E.design({ layers: [], substrate: lib[substrate] }, goal, { materials: materials.map(m => lib[m]), layers, starts, seed });
      self.postMessage({ id, ok: true, layers: plainOf(r.stack) });
    } else if (type === 'refine') {
      const nms = E.grid(e.data.goal.from, e.data.goal.to, 2);
      const r = E.refine(resolve(e.data.stack), e.data.goal, nms);
      self.postMessage({ id, ok: true, layers: plainOf(r.stack) });
    } else if (type === 'tolerance') {
      const t = E.tolerance(resolve(e.data.stack), e.data.goal, { spread: e.data.spread, samples: e.data.samples, step: 2 });
      self.postMessage({ id, ok: true, tolerance: { band: t.band, p10: t.p10, p50: t.p50, p90: t.p90, spread: t.spread, samples: t.samples } });
    }
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};
