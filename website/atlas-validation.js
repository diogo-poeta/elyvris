// Atlas explorer (atlas.html): published reference cases for the Mie code (atlas-mie.js).
// Tier 1, exact maths: homogeneous spheres in a non-absorbing medium, whose efficiencies are
// printed in the literature. The page recalculates every case live with sphere() and compares.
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
