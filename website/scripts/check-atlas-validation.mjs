// Check of atlas-mie.js against published reference cases (atlas-validation.js): the BHMIE sample
// calculation of Bohren & Huffman (1983) and Table 1 of Du, Appl. Opt. 43, 1951 (2004).
// Pass rule: every value, rounded to the digits the source prints, equals the source
// (difference at most half a unit in the last printed digit).
//
// Run it in a browser on the local site: open atlas.html, then in the console
//   const v = await import('./scripts/check-atlas-validation.mjs'); v.run()
// It returns { pass, cases, worstRelative, failures }.
// First run, 29 Nov 2026: 14 of 14 cases agree. Worst relative difference 1.4e-6: the BHMIE values
// are printed with 6 digits only, so this is their rounding (Du's cases: at most 2.5e-7).

import { sphere } from "../atlas-mie.js";
import { runCases } from "../atlas-validation.js";

export function run() {
  const rows = runCases(sphere);
  const failures = [];
  let worstRelative = 0;
  for (const r of rows) {
    for (const k of r.checks) {
      worstRelative = Math.max(worstRelative, k.rel);
      if (!k.ok) failures.push(`${r.id}: ${k.key} page ${k.page.toPrecision(9)} vs ${k.text}`);
    }
  }
  return { pass: failures.length === 0, cases: rows.length, worstRelative, failures };
}
