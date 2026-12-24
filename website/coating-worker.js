// Runs designs and tolerance checks off the page's main thread.
importScripts('coating-engine.js?v=5', 'coating-own.js?v=1');
const E = self.CoatingEngine;
let base = null, lib = null; // the site's materials; the same with the visitor's own ones of this message

function resolve(plain) {
  return { layers: plain.layers.map(l => ({ material: lib[l.material], thickness: l.thickness })), substrate: lib[plain.substrate] };
}
const plainOf = stack => stack.layers.map(l => ({ material: l.material.id, thickness: l.thickness }));

// What a set of simulated runs shows, without the thousands of single values.
const summary = (t, spec, kind) => ({ p10: t.p10, p50: t.p50, p90: t.p90, worst: t.worst, pass: E.yieldOf(t, spec, kind) });
// The share of runs in specification when only one kind of error is present, for each kind that is not zero.
function alone(stack, goal, spec, errors, samples) {
  return ['spread', 'run', 'index'].filter(k => errors[k] > 0).map(k => ({ kind: k, size: errors[k],
    pass: E.yieldOf(E.tolerance(stack, goal, { spread: 0, run: 0, index: 0, [k]: errors[k], samples, step: 2 }), spec, goal.kind) }));
}
function check(stack, goal, spec, errors, samples) {
  const t = E.tolerance(stack, goal, { ...errors, samples, step: 2 });
  return { ...summary(t, spec, goal.kind), band: t.band, nominal: E.bandR(stack, goal, 1), ...errors, spec, samples };
}

self.onmessage = async e => {
  const { id, type } = e.data;
  try {
    if (!base) base = E.library(await (await fetch('coating-materials.json?v=4')).json());
    lib = self.CoatingOwn.merge(base, (e.data.own || []).map(s => self.CoatingOwn.make(s, base)));
    if (type === 'design') {
      const { goal, substrate, materials, layers, starts, seed, minLayer } = e.data;
      const r = E.design({ layers: [], substrate: lib[substrate] }, goal, { materials: materials.map(m => lib[m]), layers, starts, seed, minLayer });
      self.postMessage({ id, ok: true, layers: plainOf(r.stack) });
    } else if (type === 'refine') {
      const nms = E.grid(e.data.goal.from, e.data.goal.to, 2);
      const r = E.refine(resolve(e.data.stack), e.data.goal, nms, { minThickness: e.data.minLayer || 0 });
      self.postMessage({ id, ok: true, layers: plainOf(r.stack) });
    } else if (type === 'report') {
      // Everything the tolerance report needs, in one pass.
      const { goal, spec, spread, run, index, samples, yieldTarget } = e.data, stack = resolve(e.data.stack), errors = { spread, run, index };
      const main = check(stack, goal, spec, errors, samples);
      const budget = [0.005, 0.01, 0.02, 0.03, 0.05].map(s => ({ spread: s, ...summary(E.tolerance(stack, goal, { spread: s, run, index, samples, step: 2 }), spec, goal.kind) }));
      const limit = E.maxSpread(stack, goal, spec, { yieldTarget, run, index, samples, step: 2 });
      const impact = E.layerImpact(stack, goal, { delta: spread, step: 2 });
      const angles = [0, 10, 20, 30, 45, 60].map(angle => ({ angle, ...E.bandR(stack, { ...goal, angle }, 2) }));
      const nominal = E.bandR(stack, goal, 2);
      self.postMessage({ id, ok: true, report: { band: main.band, main, budget, limit, impact, angles, alone: alone(stack, goal, spec, errors, samples), nominal: nominal.mean, worst: nominal.worst } });
    } else if (type === 'tolerance') {
      const { goal, spec, errors, samples } = e.data, stack = resolve(e.data.stack);
      self.postMessage({ id, ok: true, tolerance: { ...check(stack, goal, spec, errors, samples), alone: alone(stack, goal, spec, errors, samples) } });
    } else if (type === 'yield') {
      // Search for thicknesses that keep more runs in specification, then measure both designs with the same fresh random errors.
      const { goal, spec, errors, samples, minLayer } = e.data, stack = resolve(e.data.stack);
      const before = check(stack, goal, spec, errors, samples);
      const made = before.pass < 1 ? E.designForYield(stack, goal, spec, { ...errors, minLayer }) : stack; // nothing to gain when every run passes
      const after = made === stack ? before : check(made, goal, spec, errors, samples);
      const better = after.pass > before.pass, best = better ? made : stack;
      self.postMessage({ id, ok: true, better, layers: plainOf(best), before, tolerance: { ...(better ? after : before), alone: alone(best, goal, spec, errors, samples) } });
    }
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};
