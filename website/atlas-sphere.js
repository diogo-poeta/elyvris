// Atlas explorer: a drawing of the chosen sphere and the light it scatters.
// Sphere and wavelength in the medium are drawn to the same scale (0.2 px per nm). The lobe around the sphere is the
// exact far-field pattern in the plane of E and k: |S2(theta)|^2 from the Mie coefficients
// (Bohren & Huffman eq. 4.74, with pi_n and tau_n from eq. 4.47), the same calculation as the spectrum.
// The light comes from the left, polarised vertically; theta = 0 is the forward direction (to the right).

import { mieCoefficients } from "./atlas-mie.js";

const NS = "http://www.w3.org/2000/svg";
const W = 340, H = 210, CX = 206, CY = 105, PX = 0.2;

const make = (tag, attrs, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.append(e);
  return e;
};

// |S2(theta)|^2 in the E-k plane, theta from 0 (forward) to pi (backward), at steps + 1 angles.
export function pattern(wl, r, nk, nMed, steps = 180) {
  const x = 2 * Math.PI * nMed * r / wl;
  const c = mieCoefficients(x, [nk[0] / nMed, nk[1] / nMed]);
  const out = [];
  for (let s = 0; s <= steps; s++) {
    const th = Math.PI * s / steps, mu = Math.cos(th);
    let piPrev = 0, piN = 1, re = 0, im = 0;
    for (let n = 1; n <= c.a.length; n++) {
      if (n > 1) { const next = ((2 * n - 1) * mu * piN - n * piPrev) / (n - 1); piPrev = piN; piN = next; }
      const tau = n * mu * piN - (n + 1) * piPrev, f = (2 * n + 1) / (n * (n + 1));
      const a = c.a[n - 1], b = c.b[n - 1];
      re += f * (a[0] * tau + b[0] * piN); im += f * (a[1] * tau + b[1] * piN);
    }
    out.push(re * re + im * im);
  }
  return out;   // one side; the pattern is symmetric about the axis
}

// Approximate colour of a vacuum wavelength (visible 380 to 780 nm); outside it, a dim tint and a name.
export function wavelengthColour(wl) {
  if (wl < 380) return { rgb: "rgb(150,130,230)", band: "ultraviolet", visible: false };
  if (wl > 780) return { rgb: "rgb(190,70,70)", band: wl > 1000 ? "infrared" : "near infrared", visible: false };
  let r = 0, g = 0, b = 0;
  if (wl < 440) { r = (440 - wl) / 60; b = 1; }
  else if (wl < 490) { g = (wl - 440) / 50; b = 1; }
  else if (wl < 510) { g = 1; b = (510 - wl) / 20; }
  else if (wl < 580) { r = (wl - 510) / 70; g = 1; }
  else if (wl < 645) { r = 1; g = (645 - wl) / 65; }
  else r = 1;
  const f = wl < 420 ? 0.4 + 0.6 * (wl - 380) / 40 : wl > 700 ? 0.4 + 0.6 * (780 - wl) / 80 : 1;
  const c = (v) => Math.round(255 * Math.pow(v * f, 0.8));
  return { rgb: `rgb(${c(r)},${c(g)},${c(b)})`, band: "visible", visible: true };
}

/**
 * spec: { wl, r, nk: [n, k], nMed, colour (dominant multipole), strength (0..1, Q_sca here / highest Q_sca), still }
 */
export function render(svg, spec) {
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.textContent = "";
  const defs = make("defs", {}, svg);
  const grad = make("radialGradient", { id: "as-ball", cx: "38%", cy: "34%", r: "70%" }, defs);
  make("stop", { offset: 0, "stop-color": "#ffffff", "stop-opacity": 0.55 }, grad);
  make("stop", { offset: 0.45, "stop-color": spec.colour, "stop-opacity": 0.55 }, grad);
  make("stop", { offset: 1, "stop-color": spec.colour, "stop-opacity": 0.18 }, grad);
  const R = Math.max(1.5, spec.r * PX), LOBE = Math.min(70, 96 - R);
  const clip = make("clipPath", { id: "as-left" }, defs);
  make("rect", { x: 0, y: 0, width: Math.max(0, CX - R - 6), height: H }, clip);

  // Axis and scale bar
  make("line", { x1: 8, x2: W - 8, y1: CY, y2: CY, class: "as-axis" }, svg);
  const bar = 100 * PX;
  make("path", { d: `M${W - 14 - bar} ${H - 14} h${bar} M${W - 14 - bar} ${H - 18} v8 M${W - 14} ${H - 18} v8`, class: "as-scale" }, svg);
  make("text", { x: W - 14 - bar / 2, y: H - 22, class: "as-cap", "text-anchor": "middle" }, svg).textContent = "100 nm";

  // Incoming plane wave, polarised vertically, moving to the right by one wavelength per cycle.
  // Drawn at its wavelength in the medium, lambda / n_medium, to the same scale as the sphere.
  const lam = spec.wl / spec.nMed * PX, col = wavelengthColour(spec.wl);
  const amp = 16, x0 = -lam * 2;
  let d = `M${x0} ${CY}`;
  for (let x = x0; x <= CX; x += 2) d += ` L${x.toFixed(1)} ${(CY - amp * Math.sin(2 * Math.PI * (x - x0) / lam)).toFixed(2)}`;
  const gw = make("g", { "clip-path": "url(#as-left)" }, svg);
  const wave = make("path", { d, class: "as-wave", stroke: col.rgb }, gw);
  if (!spec.still) make("animateTransform", { attributeName: "transform", type: "translate", from: "0 0", to: `${lam.toFixed(2)} 0`, dur: "1.4s", repeatCount: "indefinite" }, wave);
  make("path", { d: `M14 ${CY - 30} v-16 m-4 5 l4 -5 l4 5`, class: "as-arrow" }, svg);
  make("text", { x: 22, y: CY - 38, class: "as-sym" }, svg).textContent = "E";
  make("path", { d: `M14 ${CY + 34} h18 m-5 -4 l5 4 l-5 4`, class: "as-arrow" }, svg);
  make("text", { x: 36, y: CY + 38, class: "as-sym" }, svg).textContent = "k";

  // Far-field pattern in the E-k plane, as a polar curve outside the sphere.
  const I = pattern(spec.wl, spec.r, spec.nk, spec.nMed), top = Math.max(...I) || 1;
  const pts = [];
  for (let s = 0; s < I.length; s++) {
    const th = Math.PI * s / (I.length - 1), rho = R + LOBE * I[s] / top;
    pts.push([CX + rho * Math.cos(th), CY - rho * Math.sin(th)]);
  }
  for (let s = I.length - 2; s > 0; s--) { const [x, y] = pts[s]; pts.push([x, 2 * CY - y]); }
  const lobe = "M" + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L") + " Z";
  make("path", { d: lobe, class: "as-lobe", fill: spec.colour, stroke: spec.colour, style: `fill-opacity:${(0.1 + 0.18 * spec.strength).toFixed(3)}` }, svg);

  // Scattered light: rings leaving the sphere, brighter when it scatters more.
  if (!spec.still) {
    for (let i = 0; i < 3; i++) {
      const ring = make("circle", { cx: CX, cy: CY, r: R + 2, class: "as-ring", stroke: spec.colour, "stroke-opacity": 0 }, svg);
      const begin = `${(i * 0.6).toFixed(1)}s`, op = (0.15 + 0.65 * spec.strength).toFixed(2);
      make("animate", { attributeName: "r", from: R + 2, to: R + LOBE + 10, dur: "1.8s", begin, repeatCount: "indefinite" }, ring);
      make("animate", { attributeName: "stroke-opacity", values: `${op};0`, dur: "1.8s", begin, repeatCount: "indefinite" }, ring);
    }
  }

  // The sphere, to scale
  make("circle", { cx: CX, cy: CY, r: R, fill: "url(#as-ball)", class: "as-ball", stroke: spec.colour }, svg);

  // Captions
  make("text", { x: 8, y: 16, class: "as-lab" }, svg).textContent = `λ ${Math.round(spec.wl)} nm`;
  make("text", { x: 8, y: 30, class: "as-cap" }, svg).textContent = spec.nMed > 1.001 ? `${col.band} · ${Math.round(spec.wl / spec.nMed)} nm in medium` : col.band;
  make("text", { x: W - 8, y: 16, class: "as-lab", "text-anchor": "end" }, svg).textContent = `r ${spec.r} nm`;
}
