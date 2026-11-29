// Atlas explorer (atlas.html): published reference cases for the Mie code (atlas-mie.js).
// Tier 1, exact maths: homogeneous spheres in a non-absorbing medium, whose efficiencies are
// printed in the literature. The page recalculates every case live with sphere() and compares.
// Tier 2, published simulations: features that two papers computed for one sphere each (further
// down in this file, runTier2).
//
// Where the numbers come from (checked 29 Nov 2026). The original book and paper were NOT read for
// this check; the values are taken from two open-source Mie codes that test themselves against them:
// - Bohren & Huffman, "Absorption and Scattering of Light by Small Particles" (Wiley, 1983): the
//   sample calculation of the BHMIE program, m = 1.55, r = 0.525 um, wavelength 0.6328 um.
//   Values as asserted in miepython, tests/test_mie.py, test_03_bh_dielectric
//   (https://github.com/scottprahl/miepython).
// - H. Du, "Mie-scattering calculation", Appl. Opt. 43, 1951-1956 (2004), doi:10.1364/AO.43.001951,
//   Table 1, cases a to m, as transcribed in scattnlay, tests/test_bulk_sphere.cc
//   (https://github.com/ovidiopr/scattnlay). miepython's tests list the same spheres as Wiscombe's
//   MIEV0 test cases; their Q values agree with Du's to the printed digits, except Q_sca of case j,
//   1.236575 in miepython against 1.236574 in Du (this page gives 1.2365743).
// The refractive index is written m = n + ik with k >= 0 for an absorbing sphere, as everywhere in
// the Atlas (some sources write n - ik for the same material; the physics is the same).
// Reference values are kept as text, so that the number of printed digits is known.

import { mieCoefficients, efficiencies, hemispheres } from "./atlas-mie.js";

export const SOURCES = {
  bh: "Bohren & Huffman (1983), BHMIE sample calculation",
  du: "Du (2004), Table 1",
};

export const CASES = [
  { id: "BH", src: "bh", wl: 0.6328, radius: 0.525, m: [1.55, 0], ref: { Q_ext: "3.10543", Q_sca: "3.10543", Q_back: "2.92534" } },
  { id: "a", src: "du", x: 0.099, m: [0.75, 0], ref: { Q_ext: "7.417859e-06", Q_sca: "7.417859e-06" } },
  { id: "b", src: "du", x: 0.101, m: [0.75, 0], ref: { Q_ext: "8.033538e-06", Q_sca: "8.033538e-06" } },
  { id: "c", src: "du", x: 10, m: [0.75, 0], ref: { Q_ext: "2.232265", Q_sca: "2.232265" } },
  { id: "d", src: "du", x: 1000, m: [0.75, 0], ref: { Q_ext: "1.997908", Q_sca: "1.997908" } },
  { id: "e", src: "du", x: 100, m: [1.33, 1e-5], ref: { Q_ext: "2.101321", Q_sca: "2.096594" } },
  { id: "f", src: "du", x: 10000, m: [1.33, 1e-5], ref: { Q_ext: "2.004089", Q_sca: "1.723857" } },
  { id: "g", src: "du", x: 0.055, m: [1.5, 1], ref: { Q_ext: "0.10149104", Q_sca: "1.131687e-05" } },
  { id: "h", src: "du", x: 0.056, m: [1.5, 1], ref: { Q_ext: "0.1033467", Q_sca: "1.216311e-05" } },
  { id: "i", src: "du", x: 100, m: [1.5, 1], ref: { Q_ext: "2.097502", Q_sca: "1.283697" } },
  { id: "j", src: "du", x: 10000, m: [1.5, 1], ref: { Q_ext: "2.004368", Q_sca: "1.236574" } },
  { id: "k", src: "du", x: 1, m: [10, 10], ref: { Q_ext: "2.532993", Q_sca: "2.049405" } },
  { id: "l", src: "du", x: 100, m: [10, 10], ref: { Q_ext: "2.071124", Q_sca: "1.836785" } },
  { id: "m", src: "du", x: 10000, m: [10, 10], ref: { Q_ext: "2.005914", Q_sca: "1.795393" } },
];

// Digits printed after the decimal point of a reference written as text, and its power of ten:
// "2.232265" -> 6 decimals, exponent 0; "7.417859e-06" -> 6 decimals, exponent -6.
function digitsOf(text) {
  const [mant, exp = "0"] = text.toLowerCase().split("e");
  return { decimals: (mant.split(".")[1] || "").length, exponent: Number(exp), mant };
}

// Significant digits printed: "0.10149104" -> 8, "7.417859e-06" -> 7.
export function significantDigits(text) {
  return digitsOf(text).mant.replace(/^[-+]?[0.]*/, "").replace(".", "").length;
}

// Half a unit in the last printed digit: the largest difference that still rounds to the same text.
export function halfLastDigit(text) {
  const { decimals, exponent } = digitsOf(text);
  return 0.5 * 10 ** (exponent - decimals);
}

// Recalculate every case with the page's own sphere() and compare with the printed values.
// "ok" means: the page's value, rounded to the digits the source prints, equals the source.
export function runCases(sphere) {
  return CASES.map((c) => {
    const t0 = performance.now();
    // Size parameter x = 2 pi r n_medium / wavelength. With wavelength 2 pi, radius x and n_medium 1,
    // sphere() gets exactly the x of the table.
    const q = c.wl ? sphere(c.wl, c.radius, c.m, 1) : sphere(2 * Math.PI, c.x, c.m, 1);
    const ms = performance.now() - t0;
    const checks = Object.entries(c.ref).map(([key, text]) => {
      const ref = Number(text), page = q[key];
      const diff = Math.abs(page - ref);
      return { key, text, ref, page, rel: diff / Math.abs(ref), ok: diff <= halfLastDigit(text) * (1 + 1e-9) };
    });
    return { ...c, x: c.x ?? (2 * Math.PI * c.radius) / c.wl, ms, checks, ok: checks.every((k) => k.ok) };
  });
}

// ================================================================== tier 2: published simulations
// Sources (both papers read on 29 Nov 2026):
// - Y. H. Fu et al., "Directional visible light scattering by silicon nanoparticles",
//   Nat. Commun. 4, 1527 (2013), doi:10.1038/ncomms2538, Fig. 1 and its text: a silicon sphere of
//   radius 75 nm in free space, Mie theory. Forward = backward at 603 nm (magnetic dipole) and
//   500 nm (electric dipole); forward/backward ratio "~8 at 660 nm" (maximum) and "below 0.5 at
//   564 nm" (minimum). Not stated in the paper: (1) the formula for its "forward and backward
//   scattering cross-sections" (read here as the power scattered into each half, theta below and
//   above 90 degrees, which reproduces their numbers); (2) the silicon optical constants (here
//   Green 2008, the Atlas dataset; the Atlas's Gate 1 found that the dataset moves features by
//   5-11 nm, hence the 10 nm rule).
// - A. E. Miroshnichenko et al., "Nonradiating anapole modes in dielectric nanoparticles",
//   Nat. Commun. 6, 8069 (2015), doi:10.1038/ncomms9069, Fig. 2 and its text: a sphere of
//   refractive index n = 4 at wavelength 550 nm. The electric-dipole scattering vanishes
//   (P_sph = 0, the anapole) at diameter "~204 nm"; the dipole moment induced inside the particle
//   (the Cartesian dipole p) vanishes at diameter "around 196 nm". Not stated: the surrounding
//   medium (air assumed here).

// Root of f between lo and hi (f(lo) and f(hi) of opposite sign), by bisection to full precision.
function bisect(f, lo, hi) {
  let flo = f(lo);
  for (let i = 0; i < 200 && hi - lo > 1e-15 * Math.abs(hi); i++) {
    const mid = (lo + hi) / 2, fm = f(mid);
    if (fm === 0) return mid;
    if (Math.sign(fm) === Math.sign(flo)) { lo = mid; flo = fm; } else hi = mid;
  }
  return (lo + hi) / 2;
}

// First sign change of f on a fine scan of [lo, hi], refined by bisection.
function firstRoot(f, lo, hi, steps = 2000) {
  let x0 = lo, f0 = f(lo);
  for (let i = 1; i <= steps; i++) {
    const x1 = lo + (hi - lo) * i / steps, f1 = f(x1);
    if (Math.sign(f1) !== Math.sign(f0)) return bisect(f, x0, x1);
    x0 = x1; f0 = f1;
  }
  return NaN;
}

// Highest (sign = 1) or lowest (sign = -1) sample of y with from < wl < to, refined with a parabola
// through the three samples around it. Returns { at, value }.
function extremum(wl, y, from, to, sign = 1) {
  let best = -1;
  for (let i = 1; i < wl.length - 1; i++) {
    if (wl[i] <= from || wl[i] >= to) continue;
    if (best < 0 || sign * y[i] > sign * y[best]) best = i;
  }
  const [a, b, c] = [y[best - 1], y[best], y[best + 1]];
  const d = 0.5 * (a - c) / (a - 2 * b + c);           // vertex offset, in grid steps
  return { at: wl[best] + d * (wl[best + 1] - wl[best]), value: b - 0.25 * (a - c) * d };
}

// Where y crosses `level`, by linear interpolation between samples.
function crossings(wl, y, level) {
  const out = [];
  for (let i = 0; i + 1 < wl.length; i++) {
    const p = y[i] - level, q = y[i + 1] - level;
    if (p * q < 0) out.push(wl[i] + (wl[i + 1] - wl[i]) * p / (p - q));
  }
  return out;
}

// Fu et al. (2013): forward and backward halves of a silicon sphere, r = 75 nm, in air, with the
// optical constants stored in the Atlas block atlas-data/Si_Green2008__air.json (1 nm grid).
export function fuFeatures(block, radius = 75) {
  const { start, step, count } = block.wavelength_nm;
  const wl = [], ratio = [];
  let sumCheck = 0;                                     // worst |Q_fwd + Q_bwd - Q_sca| / Q_sca
  for (let i = 0; i < count; i++) {
    const w = start + i * step;
    if (w < 400 || w > 900) continue;
    const nMed = block.n_medium[i];
    const c = mieCoefficients(2 * Math.PI * nMed * radius / w, [block.n[i] / nMed, block.k[i] / nMed]);
    const h = hemispheres(c), q = efficiencies(c).Q_sca;
    sumCheck = Math.max(sumCheck, Math.abs(h.Q_fwd + h.Q_bwd - q) / q);
    wl.push(w); ratio.push(h.Q_fwd / h.Q_bwd);
  }
  const equal = crossings(wl, ratio, 1);
  const near = (t) => equal.reduce((best, v) => (Math.abs(v - t) < Math.abs(best - t) || Number.isNaN(best) ? v : best), NaN);
  return {
    equalMD: near(603), equalED: near(500),
    max: extremum(wl, ratio, 600, 800, 1), min: extremum(wl, ratio, 500, 603, -1),
    sumCheck,
  };
}

// Miroshnichenko et al. (2015): sphere of index n at one wavelength (nm), in air.
// - Anapole: the Mie coefficient a1 is zero where its numerator is zero,
//   m psi1(mx) psi1'(x) - psi1(x) psi1'(mx) = 0 (Bohren & Huffman eq. 4.53), with
//   psi1(z) = sin z / z - cos z. The page's own mieCoefficients() then gives |a1| at that size.
// - Cartesian dipole p: the volume integral of the polarisation inside the sphere,
//   p = eps0 (eps - 1) times the integral of E_inside over the sphere. In Bohren & Huffman's
//   expansion of the internal field (eq. 4.40) only the n = 1 electric term has a non-zero volume
//   integral, and it is proportional to j1(mx): the angular average of N_e11 is (2/3) j0(mkr), and
//   the integral of j0(t) t^2 dt is t^2 j1(t). So p = 0 where j1(mx) = 0, that is mx = 4.4934...
//   The Atlas's Python check (check_benchmarks.py, G2.5b) integrates the internal field
//   numerically instead and finds the minimum of |p| at 196.75 nm on a 0.25 nm grid.
const psi1 = (z) => Math.sin(z) / z - Math.cos(z);
const dpsi1 = (z) => Math.cos(z) / z - Math.sin(z) / (z * z) + Math.sin(z);
export function anapoleFeatures(wavelength = 550, n = 4) {
  const numerator = (x) => n * psi1(n * x) * dpsi1(x) - psi1(x) * dpsi1(n * x);
  const xA = firstRoot(numerator, 0.5, 1.6);
  const a1 = mieCoefficients(xA, [n, 0]).a[0];
  const t = firstRoot((z) => Math.sin(z) - z * Math.cos(z), 4, 4.7);   // first zero of j1
  return {
    D_a1: xA * wavelength / Math.PI,
    a1abs: Math.hypot(a1[0], a1[1]),
    D_p: (t / n) * wavelength / Math.PI,
  };
}

// The six published features, each with the rule used to call the page's value consistent.
export function runTier2(siBlock) {
  const t0 = performance.now();
  const fu = fuFeatures(siBlock);
  const an = anapoleFeatures();
  const ms = performance.now() - t0;
  const nm = (v) => `${v.toFixed(1)} nm`;
  const rows = [
    { src: "fu", what: "Forward = backward (magnetic dipole)", published: "603 nm", rule: "within 10 nm",
      page: nm(fu.equalMD), ok: Math.abs(fu.equalMD - 603) <= 10 },
    { src: "fu", what: "Forward = backward (electric dipole)", published: "500 nm", rule: "within 10 nm",
      page: nm(fu.equalED), ok: Math.abs(fu.equalED - 500) <= 10 },
    { src: "fu", what: "Largest forward / backward ratio", published: "~8 at 660 nm", rule: "7 to 9, within 10 nm",
      page: `${fu.max.value.toFixed(2)} at ${nm(fu.max.at)}`,
      ok: fu.max.value >= 7 && fu.max.value <= 9 && Math.abs(fu.max.at - 660) <= 10 },
    { src: "fu", what: "Smallest forward / backward ratio", published: "below 0.5 at 564 nm", rule: "below 0.5, within 10 nm",
      page: `${fu.min.value.toFixed(2)} at ${nm(fu.min.at)}`,
      ok: fu.min.value < 0.5 && Math.abs(fu.min.at - 564) <= 10 },
    { src: "mi", what: "Electric-dipole scattering vanishes (a1 = 0, the anapole)", published: "diameter ~204 nm",
      rule: "within 2 nm", page: `${an.D_a1.toFixed(2)} nm (|a1| = ${an.a1abs.toExponential(0)})`,
      ok: Math.abs(an.D_a1 - 204) <= 2 && an.a1abs < 1e-10 },
    { src: "mi", what: "Dipole moment inside the sphere vanishes (Cartesian p = 0)", published: "diameter around 196 nm",
      rule: "within 2 nm", page: `${an.D_p.toFixed(2)} nm`, ok: Math.abs(an.D_p - 196) <= 2 },
  ];
  return { rows, fu, an, ms, ok: rows.every((r) => r.ok) && fu.sumCheck < 1e-12 };
}
