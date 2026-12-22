// Atlas guide: the far field of one multipole alone, in the plane of E (vertical) and k (to the right).
// a_n alone gives S2 ∝ tau_n(theta), b_n alone gives S2 ∝ pi_n(theta) (Bohren & Huffman eqs. 4.47 and 4.74).
const NS = "http://www.w3.org/2000/svg";

// pi_n and tau_n of one order at cos(theta) = mu.
export function angular(order, mu) {
  let piPrev = 0, piN = 1;
  for (let n = 2; n <= order; n++) { const next = ((2 * n - 1) * mu * piN - n * piPrev) / (n - 1); piPrev = piN; piN = next; }
  return { pi: piN, tau: order * mu * piN - (order + 1) * piPrev };
}

export function drawModes(root) {
  for (const svg of root.querySelectorAll(".mode-art:not([data-drawn])")) {
    const order = Number(svg.dataset.order), magnetic = svg.dataset.kind === "b", steps = 360;
    const I = [];
    for (let s = 0; s <= steps; s++) { const a = angular(order, Math.cos(2 * Math.PI * s / steps)); I.push((magnetic ? a.pi : a.tau) ** 2); }
    const top = Math.max(...I), R = 46, pts = I.map((v, s) => {
      const th = 2 * Math.PI * s / steps, rho = R * v / top;
      return `${(60 + rho * Math.cos(th)).toFixed(1)} ${(60 - rho * Math.sin(th)).toFixed(1)}`;
    });
    const add = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); svg.append(e); };
    for (const r of [R / 2, R]) add("circle", { cx: 60, cy: 60, r, class: "mode-ring" });
    add("path", { d: "M8 60H112M60 8V112", class: "mode-axis" });
    add("path", { d: "M" + pts.join("L") + "Z", class: "mode-lobe" });
    add("circle", { cx: 60, cy: 60, r: 1, class: "mode-ball" });
    svg.dataset.drawn = "";
  }
}
