// Runs designs and tolerance checks off the page's main thread.
importScripts('coating-engine.js?v=11', 'coating-own.js?v=2');
const E = self.CoatingEngine;
let base = null, lib = null; // the site's materials; the same with the visitor's own ones of this message

function resolve(plain) {
  return { layers: plain.layers.map(l => ({ material: lib[l.material], thickness: l.thickness })), substrate: lib[plain.substrate] };
}
const plainOf = stack => stack.layers.map(l => ({ material: l.material.id, thickness: l.thickness }));

// What a set of simulated runs shows, without the thousands of single values.
const summary = (t, spec, goal) => ({ p10: t.p10, p50: t.p50, p90: t.p90, worst: t.worst, pass: E.yieldOf(t, spec, goal) });
// Sampling step of the simulated runs, nm: thick stacks have finer fringes.
const stepOf = stack => stack.layers.length > 16 ? 1 : 2;
// What to expect of a first run, before the index of the films is confirmed.
const first = (stack, goal, spec, errors) => E.firstRun(stack, goal, spec, { ...errors, step: stepOf(stack) });
// The share of runs in specification when only one kind of error is present, for each kind that is not zero.
function alone(stack, goal, spec, errors, samples, seed) {
  return ['spread', 'run', 'index'].filter(k => errors[k] > 0).map(k => ({ kind: k, size: errors[k],
    pass: E.yieldOf(E.tolerance(stack, goal, { spread: 0, run: 0, index: 0, [k]: errors[k], samples, seed, step: stepOf(stack) }), spec, goal) }));
}
function check(stack, goal, spec, errors, samples, seed) { // seed: other random errors than the usual ones
  const t = E.tolerance(stack, goal, { ...errors, samples, seed, step: stepOf(stack) });
  return { ...summary(t, spec, goal), band: t.band, nominal: E.bandR(stack, goal, E.fineStep(stack, goal)), ...errors, spec, samples };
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
      const stack = resolve(e.data.stack), goal = e.data.goal;
      const r = E.refine(stack, goal, E.goalGrid(goal, Math.min(2, 2 * E.fineStep(stack, goal))), { minThickness: e.data.minLayer || 0 });
      self.postMessage({ id, ok: true, layers: plainOf(r.stack) });
    } else if (type === 'report') {
      // Everything the tolerance report needs, in one pass.
      const { goal, spec, spread, run, index, samples, yieldTarget } = e.data, stack = resolve(e.data.stack), errors = { spread, run, index }, step = stepOf(stack);
      const main = check(stack, goal, spec, errors, samples);
      const budget = [0.005, 0.01, 0.02, 0.03, 0.05].map(s => ({ spread: s, ...summary(E.tolerance(stack, goal, { spread: s, run, index, samples, step }), spec, goal) }));
      const limit = E.maxSpread(stack, goal, spec, { yieldTarget, run, index, samples, step });
      const impact = E.layerImpact(stack, goal, { delta: spread, step: goal.kind === 'filter' ? Math.min(2, 2 * E.fineStep(stack, goal)) : 2 });
      const angles = [0, 10, 20, 30, 45, 60].map(angle => ({ angle, ...E.bandR(stack, { ...goal, angle }, Math.min(2, 2 * E.fineStep(stack, goal))) }));
      const nominal = E.bandR(stack, goal, Math.min(2, 2 * E.fineStep(stack, goal)));
      self.postMessage({ id, ok: true, report: { band: main.band, main, budget, limit, impact, angles, alone: alone(stack, goal, spec, errors, samples), first: first(stack, goal, spec, errors), nominal: nominal.mean, worst: nominal.worst, meanT: nominal.meanT, farT: nominal.farT } });
    } else if (type === 'tolerance') {
      const { goal, spec, errors, samples, seed } = e.data, stack = resolve(e.data.stack);
      self.postMessage({ id, ok: true, tolerance: { ...check(stack, goal, spec, errors, samples, seed), alone: alone(stack, goal, spec, errors, samples, seed), first: first(stack, goal, spec, errors) } });
    } else if (type === 'yield') {
      // Search for thicknesses that keep more runs in specification, then measure both designs with the same fresh random errors.
      const { goal, spec, errors, samples, minLayer } = e.data, stack = resolve(e.data.stack);
      const before = check(stack, goal, spec, errors, samples);
      const made = before.pass < 1 ? E.designForYield(stack, goal, spec, { ...errors, minLayer }) : stack; // nothing to gain when every run passes
      const after = made === stack ? before : check(made, goal, spec, errors, samples);
      const better = after.pass > before.pass, best = better ? made : stack;
      self.postMessage({ id, ok: true, better, layers: plainOf(best), before, tolerance: { ...(better ? after : before), alone: alone(best, goal, spec, errors, samples), first: first(best, goal, spec, errors) } });
    }
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};
