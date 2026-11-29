// Exact Mie theory for one homogeneous sphere, in the browser.
//
// A line-by-line port of atlas/mie.py from the Elyvris Resonance Atlas, so a spectrum drawn on
// this page is the same calculation the Atlas stores.
// The method is from Bohren & Huffman, "Absorption and Scattering of Light by Small Particles"
// (Wiley, 1983), section 4.8 and appendix A.
//   * D_n(mx), the log-derivative of psi_n(mx), comes from a DOWNWARD recurrence. The start
//     order is floor(1.5 max(n_stop, ceil|mx|)) + 50, as in the Atlas.
//   * psi_n(x) and chi_n(x) come from an UPWARD recurrence, and xi_n = psi_n - i chi_n.
//   * Orders run to n_stop = floor(x + 4 x^(1/3) + 2) (Wiscombe 1980).
// Conventions: exp(-i w t); k >= 0 means absorption; x = 2 pi n_med r / lambda; m = n_p / n_med.
// JavaScript numbers are float64, like the Atlas.

// Complex numbers are plain [re, im] pairs.
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a, b) => {
  // Smith's algorithm, to avoid overflow when |b| is large or small.
  if (Math.abs(b[0]) >= Math.abs(b[1])) {
    const r = b[1] / b[0], d = b[0] + b[1] * r;
    return [(a[0] + a[1] * r) / d, (a[1] - a[0] * r) / d];
  }
  const r = b[0] / b[1], d = b[0] * r + b[1];
  return [(a[0] * r + a[1]) / d, (a[1] * r - a[0]) / d];
};
const scale = (a, s) => [a[0] * s, a[1] * s];
const abs2 = (a) => a[0] * a[0] + a[1] * a[1];

/**
 * Mie coefficients a_n, b_n for size parameter x (real, > 0) and relative index m = [re, im].
 * Returns { x, m, nStop, a: [[re, im], ...], b: [...] }, where a[0] is a_1, the electric dipole.
 */
export function mieCoefficients(x, m) {
  if (!(x > 0)) throw new Error("size parameter must be positive");
  const nStop = Math.floor(x + 4 * Math.cbrt(x) + 2);
  const mx = scale(m, x);
  const nStart = Math.floor(1.5 * Math.max(nStop, Math.ceil(Math.hypot(mx[0], mx[1])))) + 50;

  // D_{n-1} = n/mx - 1/(D_n + n/mx), from D = 0 at the start order.
  const D = new Array(nStop + 1);
  let Dn = [0, 0];
  for (let n = nStart; n >= 1; n--) {
    const en = div([n, 0], mx);
    Dn = sub(en, div([1, 0], add(Dn, en)));          // this is now D_{n-1}
    if (n - 1 <= nStop) D[n - 1] = Dn;
  }

  let psi0 = Math.cos(x), psi1 = Math.sin(x);          // psi_{-1}, psi_0
  let chi0 = -Math.sin(x), chi1 = Math.cos(x);         // chi_{-1}, chi_0
  let xi1 = [psi1, -chi1];
  const a = [], b = [];
  for (let n = 1; n <= nStop; n++) {
    const psi = (2 * n - 1) * psi1 / x - psi0;
    const chi = (2 * n - 1) * chi1 / x - chi0;
    const xi = [psi, -chi];
    const ta = add(div(D[n], m), [n / x, 0]);
    const tb = add(mul(D[n], m), [n / x, 0]);
    a.push(div(sub(scale(ta, psi), [psi1, 0]), sub(mul(ta, xi), xi1)));
    b.push(div(sub(scale(tb, psi), [psi1, 0]), sub(mul(tb, xi), xi1)));
    psi0 = psi1; psi1 = psi;
    chi0 = chi1; chi1 = chi;
    xi1 = [psi1, -chi1];
  }
  return { x, m, nStop, a, b };
}

/**
 * Efficiencies (Bohren & Huffman eqs. 4.61, 4.62 and the backscattering sum):
 *   Q_sca  = (2/x^2) sum (2n+1)(|a_n|^2 + |b_n|^2)
 *   Q_ext  = (2/x^2) sum (2n+1) Re(a_n + b_n)
 *   Q_abs  = Q_ext - Q_sca
 *   Q_back = (1/x^2) |sum (2n+1)(-1)^n (a_n - b_n)|^2
 * plus each multipole's partial scattering efficiency Q_sca_a[j], Q_sca_b[j] (j = n - 1).
 */
export function efficiencies(c) {
  const { x, a, b } = c;
  const pref = 2 / (x * x);
  let qSca = 0, qExt = 0, back = [0, 0];
  const qScaA = [], qScaB = [];
  for (let j = 0; j < a.length; j++) {
    const n = j + 1, w = 2 * n + 1, sign = n % 2 ? -1 : 1;
    const sa = pref * w * abs2(a[j]), sb = pref * w * abs2(b[j]);
    qScaA.push(sa); qScaB.push(sb);
    qSca += sa + sb;
    qExt += pref * w * (a[j][0] + b[j][0]);
    back = add(back, scale(sub(a[j], b[j]), w * sign));
  }
  return { Q_ext: qExt, Q_sca: qSca, Q_abs: qExt - qSca, Q_back: abs2(back) / (x * x),
           Q_sca_a: qScaA, Q_sca_b: qScaB };
}

// Gauss-Legendre nodes and weights on [-1, 1] (Newton iteration on the Legendre polynomial P_N).
function gaussLegendre(N) {
  const nodes = new Float64Array(N), weights = new Float64Array(N);
  for (let i = 0; i < Math.ceil(N / 2); i++) {
    let z = Math.cos(Math.PI * (i + 0.75) / (N + 0.5)), dp = 1;
    for (let it = 0; it < 100; it++) {
      let p1 = 1, p2 = 0;
      for (let j = 1; j <= N; j++) { const p3 = p2; p2 = p1; p1 = ((2 * j - 1) * z * p2 - (j - 1) * p3) / j; }
      dp = N * (z * p1 - p2) / (z * z - 1);
      const step = p1 / dp;
      z -= step;
      if (Math.abs(step) < 1e-16) break;
    }
    nodes[i] = -z; nodes[N - 1 - i] = z;
    weights[i] = weights[N - 1 - i] = 2 / ((1 - z * z) * dp * dp);
  }
  return { nodes, weights };
}

/**
 * Power scattered into the forward half (theta < 90 deg) and the backward half (theta > 90 deg),
 * as efficiencies (cross-section / pi r^2). With mu = cos(theta):
 *   Q_fwd = (1/x^2) integral from 0 to 1 of (|S1|^2 + |S2|^2) dmu,   Q_bwd: the same from -1 to 0,
 * the same for unpolarised and for linearly polarised light (after the integral over azimuth).
 * S1, S2 are the amplitude functions (Bohren & Huffman eq. 4.74), with pi_n, tau_n from their
 * eq. 4.47. The integrand is a polynomial in mu of degree <= 2 n_stop, so Gauss-Legendre with more
 * than n_stop points is exact up to rounding. Check: Q_fwd + Q_bwd = Q_sca.
 */
export function hemispheres(c) {
  const { x, a, b } = c, N = a.length;
  const nMu = Math.max(16, N + 2);
  const { nodes, weights } = gaussLegendre(nMu);
  const out = [0, 0];
  for (const [half, shift] of [[0, 1], [1, -1]]) {        // mu in [0, 1], then [-1, 0]
    for (let i = 0; i < nMu; i++) {
      const mu = (nodes[i] + shift) / 2, w = weights[i] / 2;
      let piPrev = 0, piN = 1, S1 = [0, 0], S2 = [0, 0];
      for (let n = 1; n <= N; n++) {
        if (n > 1) { const next = ((2 * n - 1) * mu * piN - n * piPrev) / (n - 1); piPrev = piN; piN = next; }
        const tau = n * mu * piN - (n + 1) * piPrev;
        const f = (2 * n + 1) / (n * (n + 1));
        S1 = add(S1, scale(add(scale(a[n - 1], piN), scale(b[n - 1], tau)), f));
        S2 = add(S2, scale(add(scale(a[n - 1], tau), scale(b[n - 1], piN)), f));
      }
      out[half] += w * (abs2(S1) + abs2(S2));
    }
  }
  return { Q_fwd: out[0] / (x * x), Q_bwd: out[1] / (x * x) };
}

/** One sphere: vacuum wavelength and radius in nm, particle index [n, k], real medium index. */
export function sphere(wavelengthNm, radiusNm, nParticle, nMedium) {
  const x = 2 * Math.PI * nMedium * radiusNm / wavelengthNm;
  const m = [nParticle[0] / nMedium, nParticle[1] / nMedium];
  return efficiencies(mieCoefficients(x, m));
}
