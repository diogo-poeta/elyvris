// Check of atlas-mie.js against stored Elyvris Resonance Atlas points.
// The reference (atlas-mie-reference.json) comes from resonance-atlas/tools/export_explorer.py:
// inputs and results read from the stored, hash-checked Atlas data (atlas-v1).
//
// Run it in a browser on the local site: open any page, then in the console
//   const r = await import('./scripts/check-atlas-mie.mjs'); await r.run()
// It returns { pass, cases, worstCoefficient, worstQ, failures }.

import { mieCoefficients, efficiencies } from "../atlas-mie.js";

// Coefficient rule: |a_js - a_atlas| / (largest |a_n| or |b_n| of that sphere) <= 1e-12.
// Why this scale: a coefficient changes any observable in proportion to its absolute size, and the
// upward psi_n recurrence (in the Atlas and here) amplifies float64 rounding in the last one or two
// orders near n_stop. There, coefficients of size ~1e-10 to 3e-7 differ by up to ~6e-6 of their own
// size between two float64 codes, while the difference is ~1e-14 of the sphere's largest coefficient.
// (This rule replaced a per-coefficient relative rule after the first run showed exactly that;
// first run, 29 Nov 2026: Q worst 2.5e-14, scaled coefficient worst 1.9e-14.)
const COEF_TOL = 1e-12;
const Q_TOL = 1e-12;     // relative error of Q_ext, Q_sca, Q_back

export async function run() {
  const ref = await (await fetch(new URL("./atlas-mie-reference.json", import.meta.url))).json();
  let worstCoefficient = 0, worstQ = 0;
  const failures = [];
  for (const c of ref.cases) {
    const x = 2 * Math.PI * c.n_medium * c.radius_nm / c.wavelength_nm;
    const m = [c.n_particle[0] / c.n_medium, c.n_particle[1] / c.n_medium];
    const co = mieCoefficients(x, m);
    if (co.nStop !== c.n_stop) failures.push(`${c.block} r=${c.radius_nm} wl=${c.wavelength_nm}: n_stop ${co.nStop} vs ${c.n_stop}`);
    const largest = Math.max(...c.a.concat(c.b).map((t) => Math.hypot(t[0], t[1])));
    for (const key of ["a", "b"]) {
      c[key].forEach((t, j) => {
        const p = co[key][j];
        const err = Math.hypot(p[0] - t[0], p[1] - t[1]) / largest;
        worstCoefficient = Math.max(worstCoefficient, err);
        if (err > COEF_TOL) failures.push(`${c.block} r=${c.radius_nm} wl=${c.wavelength_nm.toFixed(3)}: ${key}${j + 1} rel. err ${err.toExponential(2)}`);
      });
    }
    const q = efficiencies(co);
    for (const k of ["Q_ext", "Q_sca", "Q_back"]) {
      const err = Math.abs(q[k] - c[k]) / Math.max(Math.abs(c[k]), 1e-300);
      worstQ = Math.max(worstQ, err);
      if (err > Q_TOL) failures.push(`${c.block} r=${c.radius_nm} wl=${c.wavelength_nm.toFixed(3)}: ${k} rel. err ${err.toExponential(2)}`);
    }
  }
  return { pass: failures.length === 0, cases: ref.cases.length, worstCoefficient, worstQ, failures: failures.slice(0, 20) };
}
