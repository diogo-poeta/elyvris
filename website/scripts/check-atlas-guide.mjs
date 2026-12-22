// Check of the numbers written in the "Resonance types" text (atlas.html#resonances) against atlas-mie.js
// and the stored Atlas labels for silicon in air (Green 2008).
//
// Run it in a browser on the local site: open any page, then in the console
//   const g = await import('./scripts/check-atlas-guide.mjs'); await g.run()
// It returns { pass, checks, failures }.

import { numbersAt, fano } from "../atlas-guide.js?v=4";

export async function run() {
  const d = await (await fetch(new URL("../atlas-data/Si_Green2008__air.json", import.meta.url))).json();
  const failures = [];
  let checks = 0;
  const is = (what, got, want, tol) => { checks++; if (!(Math.abs(got - want) <= tol)) failures.push(`${what}: ${got} instead of ${want}`); };
  const at = (wl, r = 100) => numbersAt(d, wl, r);
  const share = (wl, key, r) => { const p = at(wl, r); return 100 * p[key] / p.sca; };

  // Peak position and full width at half height of one channel, 100 nm sphere, on the 1 nm grid.
  const peak = (key, lo, hi) => {
    let top = lo;
    for (let w = lo; w <= hi; w++) if (at(w)[key] > at(top)[key]) top = w;
    let a = top, b = top;
    while (at(a)[key] > at(top)[key] / 2) a--;
    while (at(b)[key] > at(top)[key] / 2) b++;
    return { top, width: b - a };
  };
  for (const [key, lo, hi, top, width] of [["md", 700, 850, 771, 54], ["ed", 580, 700, 610, 107], ["mq", 550, 600, 574, 11], ["eq", 470, 520, 492, 11]]) {
    const p = peak(key, lo, hi);
    is(`${key} peak`, p.top, top, 0); is(`${key} width`, p.width, width, 1);
  }
  is("MD share at 771 nm", share(771, "md"), 86, .5);
  is("index at 771 nm", at(771).nk[0], 3.70, .005);
  is("wavelength inside at 771 nm", 771 / at(771).nk[0], 208, 1);
  is("ED share at 610 nm", share(610, "ed"), 91, .5);
  is("ED share at 492 nm", share(492, "ed"), 55, .5);
  is("EQ share at 492 nm", share(492, "eq"), 39, .5);

  // Anapole: the marker at radius 130 nm, the smallest radius with a marker, and |a1| at the longest-wavelength A.
  is("A at 130 nm", d.anapole.filter((m) => m[1] === 130)[0][0], 666, .5);
  is("|a1| at A, 130 nm", at(666, 130).a1, .02, .005);
  is("ED share at A, 130 nm", share(666, "ed", 130), .3, .05);
  checks++; if (!(share(666, "md", 130) > 50)) failures.push("MD is not most of the power at A");
  is("smallest radius with A", Math.min(...d.anapole.map((m) => m[1])), 115, 0);
  for (let r = 115; r <= 185; r++) {
    const wl = Math.max(...d.anapole.filter((m) => m[1] === r).map((m) => m[0])), a1 = at(wl, r).a1;
    checks++; if (a1 < .0035 || a1 > .035) failures.push(`|a1| at A, r = ${r}: ${a1}`);
    let dip = Infinity;
    for (let w = Math.round(wl) - 20; w <= wl + 20; w++) {
      const q = at(w, r).sca;
      if (q < at(w - 1, r).sca && q < at(w + 1, r).sca && Math.abs(w - wl) < Math.abs(dip - wl)) dip = w;
    }
    is(`distance from A to the dip in total scattering, r = ${r}`, Math.abs(dip - wl), 5.5, 2);
  }

  // Kerker points of the 100 nm sphere.
  for (const wl of [838, 547]) {
    checks++;
    if (!d.kerker.some((m) => m[1] === 100 && Math.abs(m[0] - wl) <= .5)) failures.push(`no stored K at ${wl} nm`);
    checks++;
    if (!(at(wl).back <= .01)) failures.push(`Q_back/Q_sca at ${wl} nm: ${at(wl).back}`);
  }

  // Fano: zero at -q, one at 1/q.
  for (const q of [.4, 1, 3]) { is(`Fano dip, q = ${q}`, fano(q, -q), 0, 1e-14); is(`Fano peak, q = ${q}`, fano(q, 1 / q), 1, 1e-14); }
  return { pass: failures.length === 0, checks, failures };
}
