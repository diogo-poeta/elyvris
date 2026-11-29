// Check of atlas-mie.js against published values (atlas-validation.js).
// Tier 1, exact maths: the BHMIE sample calculation of Bohren & Huffman (1983) and Table 1 of
//   Du, Appl. Opt. 43, 1951 (2004). Pass rule: every value, rounded to the digits the source
//   prints, equals the source (difference at most half a unit in the last printed digit).
// Tier 2, published simulations: Fu et al., Nat. Commun. 4, 1527 (2013) and Miroshnichenko et al.,
//   Nat. Commun. 6, 8069 (2015). Pass rule: each feature within the rule shown on the page, and
//   the forward + backward halves add up to the total scattering to 1e-12.
//
// Run it in a browser on the local site: open atlas.html, then in the console
//   const v = await import('./scripts/check-atlas-validation.mjs'); await v.run()
// It returns { pass, cases, worstRelative, tier2, failures }.
// First runs, 29 Nov 2026: tier 1, 14 of 14 cases agree; worst relative difference 1.4e-6, which is
// the rounding of the 6-digit BHMIE values (Du's cases: at most 2.5e-7). Tier 2, 6 of 6 consistent:
// 603.0 / 498.5 nm, F/B 7.51 at 658.7 nm and 0.41 at 565.1 nm, D = 204.03 nm (a1 = 0) and
// 196.67 nm (p = 0); halves add up to 7.5e-16.

import { sphere } from "../atlas-mie.js";
import { runCases, runTier2 } from "../atlas-validation.js";

export async function run() {
  const rows = runCases(sphere);
  const failures = [];
  let worstRelative = 0;
  for (const r of rows) {
    for (const k of r.checks) {
      worstRelative = Math.max(worstRelative, k.rel);
      if (!k.ok) failures.push(`tier 1, ${r.id}: ${k.key} page ${k.page.toPrecision(9)} vs ${k.text}`);
    }
  }
  const si = await (await fetch(new URL("../atlas-data/Si_Green2008__air.json", import.meta.url))).json();
  const t2 = runTier2(si);
  for (const r of t2.rows) if (!r.ok) failures.push(`tier 2: ${r.what}: page ${r.page}, published ${r.published}`);
  if (!(t2.fu.sumCheck < 1e-12)) failures.push(`tier 2: forward + backward differ from Q_sca by ${t2.fu.sumCheck}`);
  return {
    pass: failures.length === 0, cases: rows.length, worstRelative,
    tier2: t2.rows.map((r) => `${r.what}: ${r.page} (published ${r.published})`), failures,
  };
}
