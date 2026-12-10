// Home hero scene: one beam of light runs through the four tools of Elyvris, in the order
// of the doors below, zigzagging down as the beam in the mark does.
//   01 Studio    it lands on a metasurface of nine pillars, which sends out wavefronts and steers it on;
//   02 Coatings  it crosses a thin-film stack that shimmers with interference colour and reflects a little;
//   03 Atlas     it meets a nanosphere, which resonates and scatters it in two lobes;
//   04 Research  it unfolds into a spectrum on a page, where the measured curve draws itself.
// A pulse of light runs down the path every few seconds and wakes each one in turn; the first
// starts at once. The pointer shifts the scene gently. About 30 frames a second, paused when the
// tab is hidden or the hero is off screen, and a single still frame with reduced motion.
(() => {
  'use strict';
  const canvas = document.getElementById('hero-scene');
  const hero = canvas && canvas.closest('.hero');
  const copy = hero && hero.querySelector('.hero-copy');
  const inner = hero && hero.querySelector('.hero-in');
  const ctx = canvas && canvas.getContext('2d');
  if (!ctx || !copy) return;

  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = name => getComputedStyle(root).getPropertyValue(name).trim();
  const BEAM = css('--beam') || '#EFB653';
  const VIOLET = css('--violet') || '#A38CD9';
  const CREAM = '#F2EEE5';
  const MONO = css('--mono') || 'monospace';
  const SANS = css('--sans') || 'sans-serif';
  // Spectrum, red to violet: illustration colours.
  const SPECTRUM = ['#E2734B', '#EFB653', '#E8D27A', '#7CCFB0', '#79A9D8', '#A38CD9'];
  // Where each tool sits in the scene's box (0..1), and how far it moves with the pointer.
  const PLACES = [
    { name: 'Studio', does: 'Build nanostructures in 3D', u: 0.27, v: 0.13, depth: 1.4 },
    { name: 'Coatings', does: 'Design thin-film coatings', u: 0.74, v: 0.36, depth: 0.8 },
    { name: 'Atlas', does: 'Map optical resonances', u: 0.28, v: 0.6, depth: 1.2 },
    { name: 'Research', does: 'Read the published work', u: 0.7, v: 0.8, depth: 0.6 }
  ];
  const PERIOD = 7;      // seconds between pulses
  const TRAVEL = 2.4;    // seconds for a pulse to run the whole path
  const FIRST = 0.12;    // the first pulse leaves almost at once

  let W = 0, H = 0, dpr = 1, box = null, s = 1, wide = true, speed = 1;
  let px = 0, py = 0, tx = 0, ty = 0;          // pointer, smoothed and target, in -1..1
  let t = 0, last = 0, frame = 0, running = false, visible = true, onScreen = true;

  const rgba = (hex, a) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
  };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  // How awake a tool is, from the moment the pulse reaches it (tau in seconds): a quick rise, a slow fade.
  const wake = tau => (tau < 0 ? 0 : tau < 0.18 ? tau / 0.18 : Math.exp(-(tau - 0.18) / 0.85));

  function layout() {
    const r = hero.getBoundingClientRect();
    W = Math.round(r.width); H = Math.round(r.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const c = copy.getBoundingClientRect();
    const inR = (inner || copy).getBoundingClientRect();
    wide = W >= 860;
    if (wide) {
      const x0 = Math.max(W * 0.48, c.right - r.left + 56);
      const x1 = Math.max(x0 + 280, inR.right - r.left);
      box = { x: x0, y: H * 0.06, w: x1 - x0, h: H - H * 0.06 - 118 };
    } else {
      // Phones: the scene sits in the space the stylesheet leaves under the text.
      const top = c.bottom - r.top + 30;
      box = { x: 16, y: top, w: W - 32, h: Math.max(220, H - top - 34) };
    }
    s = clamp(Math.min(box.w * 0.2, box.h * 0.165), 44, 132);
    const p = path(0, 0);
    speed = p.len / TRAVEL;
  }

  // ---------- geometry ----------
  function places() {
    return PLACES.map((P, i) => ({
      x: box.x + box.w * P.u + px * P.depth * (wide ? 7 : 3),
      y: box.y + box.h * P.v + py * P.depth * (wide ? 4.5 : 2) + (reduced ? 0 : Math.sin(t * 0.55 + i * 1.4) * 1.4)
    }));
  }
  const PILLAR_H = 0.3, LAYERS = [0.07, 0.11, 0.06, 0.1], SUBSTRATE = 0.2;
  const stackDepth = () => (LAYERS.reduce((a, b) => a + b, 0) + SUBSTRATE) * s;
  function page(P) {
    const w = 1.6 * s, h = 1.08 * s;
    const left = P.x - w / 2, top = P.y - h / 2;
    const pl = left + 0.1 * w, pr = left + w - 0.08 * w, yb = top + h - 0.17 * h, yt = top + 0.33 * h;
    return { left, top, w, h, pl, pr, yb, yt, fan: [pl + (pr - pl) * 0.16, top - 0.5 * s] };
  }

  // The path of light, from above the canvas to the spectrum's origin.
  function path() {
    const Ps = places();
    const [A, B, C, D] = Ps;
    const hit1 = [A.x, A.y - PILLAR_H * s];
    const top2 = [B.x, B.y];
    const out2 = [B.x - 0.05 * s, B.y + stackDepth()];
    const mid3 = [C.x, C.y];
    const fan4 = page(D).fan;
    const start = [hit1[0] - 0.95 * s, Math.min(box.y, hit1[1]) - (wide ? 90 : 40)];
    const pts = [start, hit1, top2, out2, mid3, fan4];
    const at = [0];
    for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + dist(pts[i - 1], pts[i]));
    return { Ps, pts, at, len: at[at.length - 1] };
  }
  function along(pts, at, d) {
    for (let i = 1; i < pts.length; i++) {
      if (d <= at[i]) { const f = (d - at[i - 1]) / Math.max(1e-6, at[i] - at[i - 1]); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]; }
    }
    return pts[pts.length - 1].slice();
  }

  // ---------- drawing helpers ----------
  function glow(x, y, r, colour, alpha, squash = 1) {
    if (alpha <= 0.002 || r <= 0) return;
    ctx.save();
    ctx.translate(x, y); ctx.scale(1, squash);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    [[0, 1], [0.2, 0.7], [0.45, 0.3], [0.7, 0.08], [1, 0]].forEach(([o, v]) => g.addColorStop(o, rgba(colour, v)));
    ctx.globalAlpha = Math.min(1, alpha); ctx.fillStyle = g;
    ctx.fillRect(-r, -r, 2 * r, 2 * r);
    ctx.restore();
  }
  function strokePath(pts, at, upTo, width, alpha, style) {
    if (upTo <= 0) return;
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      if (upTo <= at[i]) { const p = along(pts, at, upTo); ctx.lineTo(p[0], p[1]); break; }
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.lineWidth = width; ctx.globalAlpha = alpha; ctx.strokeStyle = style; ctx.stroke();
  }
  function rhombus(x, y, a, k) {
    ctx.beginPath(); ctx.moveTo(x - a, y); ctx.lineTo(x, y - k); ctx.lineTo(x + a, y); ctx.lineTo(x, y + k); ctx.closePath();
  }
  function sides(x, y, a, k, th) {
    ctx.beginPath();
    ctx.moveTo(x - a, y); ctx.lineTo(x, y + k); ctx.lineTo(x + a, y);
    ctx.lineTo(x + a, y + th); ctx.lineTo(x, y + k + th); ctx.lineTo(x - a, y + th);
    ctx.closePath();
  }
  function label(i, x, y, align, awake, appear) {
    const size = wide ? clamp(s * 0.095, 10.5, 12) : 10;
    ctx.font = `500 ${size}px ${MONO}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0.14em';
    ctx.textAlign = align; ctx.textBaseline = 'top';
    const text = `0${i + 1}  ${PLACES[i].name.toUpperCase()}`;
    ctx.globalAlpha = 0.62 * appear; ctx.fillStyle = '#9AA0AB';
    ctx.fillText(text, x, y);
    if (awake > 0.01) { ctx.globalAlpha = awake * appear; ctx.fillStyle = BEAM; ctx.fillText(text, x, y); }
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    // What the tool does, on wide screens.
    if (wide && s >= 80) {
      ctx.font = `400 ${clamp(s * 0.11, 12, 13.5)}px ${SANS}`;
      ctx.globalAlpha = (0.6 + 0.3 * awake) * appear; ctx.fillStyle = '#B9BDC6';
      ctx.fillText(PLACES[i].does, x, y + size * 1.75);
    }
  }

  // ---------- the four tools ----------
  // 01 Studio: a metasurface, nine pillars on a plate. Rings spread from where the light lands.
  function studio(P, awake, tau, front, appear) {
    const a = 1.0 * s, k = a * 0.5, hp = PILLAR_H * s, rp = 0.085 * s;
    if (!front) {
      ctx.globalAlpha = appear;
      sides(P.x, P.y, a, k, 0.05 * s); ctx.fillStyle = rgba(VIOLET, 0.13); ctx.fill();
      rhombus(P.x, P.y, a, k); ctx.fillStyle = rgba(VIOLET, 0.05); ctx.fill();
      ctx.strokeStyle = rgba(VIOLET, 0.5); ctx.lineWidth = 1; ctx.stroke();
      if (awake > 0) {
        ctx.save(); rhombus(P.x, P.y, a, k); ctx.clip();
        ctx.globalCompositeOperation = 'lighter';
        for (let j = 0; j < 3; j++) {
          const f = ((tau * 0.75 + j / 3) % 1);
          ctx.beginPath(); ctx.ellipse(P.x, P.y, f * a * 1.15, f * k * 1.15, 0, 0, Math.PI * 2);
          ctx.strokeStyle = BEAM; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.55 * (1 - f) * Math.min(1, awake * 1.4) * appear; ctx.stroke();
        }
        ctx.restore();
      }
    }
    const cells = [];
    for (let gu = -1; gu <= 1; gu++) for (let gv = -1; gv <= 1; gv++) cells.push([gu, gv]);
    cells.sort((m, n) => (m[0] + m[1]) - (n[0] + n[1]));
    for (const [gu, gv] of cells) {
      if ((gu + gv >= 0) !== front) continue;
      const x = P.x + (gu - gv) * a * 0.31, y = P.y + (gu + gv) * k * 0.31;
      const lit = wake(tau - Math.hypot(gu, gv) * 0.12) * (awake > 0 ? 1 : 0);
      ctx.globalAlpha = appear;
      // Body.
      ctx.beginPath();
      ctx.ellipse(x, y, rp, rp * 0.5, 0, 0, Math.PI);
      ctx.lineTo(x - rp, y - hp);
      ctx.ellipse(x, y - hp, rp, rp * 0.5, 0, Math.PI, 0, true);
      ctx.closePath();
      const g = ctx.createLinearGradient(x - rp, 0, x + rp, 0);
      g.addColorStop(0, '#1C1A2A'); g.addColorStop(0.45, '#2A2440'); g.addColorStop(1, '#15151F');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = rgba(VIOLET, 0.55); ctx.lineWidth = 1; ctx.stroke();
      // Top.
      ctx.beginPath(); ctx.ellipse(x, y - hp, rp, rp * 0.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = rgba(CREAM, 0.16 + 0.5 * lit); ctx.fill();
      if (lit > 0.02) { ctx.fillStyle = rgba(BEAM, 0.85 * lit); ctx.fill(); }
      ctx.strokeStyle = rgba(VIOLET, 0.7); ctx.stroke();
    }
  }

  // 02 Coatings: four thin films on a substrate. The top face shimmers; a little light reflects.
  function coatings(P, awake, tau, appear, inDir) {
    const a = 0.82 * s, k = a * 0.5;
    let y = P.y + stackDepth();
    // Substrate, then the films from the bottom up.
    const slabs = [{ th: SUBSTRATE * s, fill: rgba('#1A1F29', 0.95), edge: 'rgba(236,231,220,.16)' }];
    LAYERS.slice().reverse().forEach((th, i) => slabs.push({ th: th * s, fill: i % 2 ? rgba(CREAM, 0.16) : rgba(VIOLET, 0.3), edge: rgba(i % 2 ? CREAM : VIOLET, 0.42) }));
    ctx.globalAlpha = appear;
    for (const L of slabs) {
      y -= L.th;
      sides(P.x, y, a, k, L.th); ctx.fillStyle = L.fill; ctx.fill();
      ctx.strokeStyle = L.edge; ctx.lineWidth = 1; ctx.stroke();
    }
    // Top face: interference colour drifting across it.
    rhombus(P.x, P.y, a, k);
    ctx.fillStyle = '#14131D'; ctx.fill();
    const shift = reduced ? 0.3 : (Math.sin(t * 0.35) + 1) / 2;
    const g = ctx.createLinearGradient(P.x - a, P.y - k, P.x + a, P.y + k);
    SPECTRUM.forEach((c, i) => g.addColorStop(clamp(i / (SPECTRUM.length - 1) * 0.7 + shift * 0.3, 0, 1), rgba(c, 0.16 + 0.12 * awake)));
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = rgba(CREAM, 0.45); ctx.lineWidth = 1; ctx.stroke();
    // The reflected light: weak, brighter as the pulse arrives.
    const len = 1.05 * s, rx = inDir[0], ry = -inDir[1];
    const end = [P.x + rx * len, P.y + ry * len];
    const rg = ctx.createLinearGradient(P.x, P.y, end[0], end[1]);
    rg.addColorStop(0, rgba(BEAM, 1)); rg.addColorStop(1, rgba(BEAM, 0));
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(end[0], end[1]);
    ctx.strokeStyle = rg; ctx.lineWidth = 1.3; ctx.globalAlpha = (0.22 + 0.6 * awake) * appear; ctx.stroke();
    // Light at each interface as the pulse crosses the stack.
    let d = 0;
    LAYERS.forEach((th, i) => {
      const w = wake(tau - i * 0.06);
      glow(P.x - 0.05 * s * (d / stackDepth()), P.y + d, s * 0.32, BEAM, 0.38 * w * appear, 0.5);
      d += th * s;
    });
    ctx.globalCompositeOperation = 'source-over';
  }

  // 03 Atlas: a nanosphere. At resonance it scatters the light in two lobes, and wavefronts leave it.
  function atlas(P, awake, tau, appear, inDir) {
    const R = 0.3 * s;
    const axis = Math.atan2(inDir[1], inDir[0]);
    ctx.globalCompositeOperation = 'lighter';
    glow(P.x, P.y, R * 3.2, VIOLET, 0.12 * appear);
    // Scattering pattern of a small sphere: strongest along the beam, forwards and back.
    const reach = s * (0.18 + 0.62 * awake);
    ctx.beginPath();
    for (let i = 0; i <= 72; i++) {
      const phi = (i / 72) * Math.PI * 2;
      const c = Math.cos(phi - axis);
      const r = R + reach * (0.2 + 0.8 * c * c);
      const x = P.x + Math.cos(phi) * r, y = P.y + Math.sin(phi) * r;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath();
    const lg = ctx.createRadialGradient(P.x, P.y, R, P.x, P.y, R + reach);
    lg.addColorStop(0, rgba(BEAM, 0.22)); lg.addColorStop(1, rgba(VIOLET, 0));
    ctx.fillStyle = lg; ctx.globalAlpha = appear; ctx.fill();
    ctx.strokeStyle = rgba(VIOLET, 0.35 + 0.3 * awake); ctx.lineWidth = 1; ctx.stroke();
    if (awake > 0) {
      for (let j = 0; j < 2; j++) {
        const f = ((tau * 0.6 + j / 2) % 1);
        ctx.beginPath(); ctx.arc(P.x, P.y, R + f * s * 1.25, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(BEAM, 1); ctx.lineWidth = 1; ctx.globalAlpha = 0.4 * (1 - f) * Math.min(1, awake * 1.5) * appear; ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    // The sphere.
    const sg = ctx.createRadialGradient(P.x - R * 0.35, P.y - R * 0.4, R * 0.05, P.x, P.y, R);
    sg.addColorStop(0, '#F2EEE5'); sg.addColorStop(0.28, '#C9B8F0'); sg.addColorStop(0.7, '#5E4C8C'); sg.addColorStop(1, '#241D38');
    ctx.globalAlpha = appear;
    ctx.beginPath(); ctx.arc(P.x, P.y, R, 0, Math.PI * 2); ctx.fillStyle = sg; ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    glow(P.x, P.y, R * 1.7, BEAM, 0.45 * awake * appear);
    ctx.globalCompositeOperation = 'source-over';
  }

  // 04 Research: a page. The light unfolds into a spectrum on its axis and the measured curve draws itself.
  function research(P, awake, appear, drawn, runner) {
    const G = page(P);
    ctx.globalAlpha = appear;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(G.left, G.top, G.w, G.h, 6) : ctx.rect(G.left, G.top, G.w, G.h);
    const pg = ctx.createLinearGradient(0, G.top, 0, G.top + G.h);
    pg.addColorStop(0, 'rgba(236,231,220,.085)'); pg.addColorStop(1, 'rgba(236,231,220,.035)');
    ctx.fillStyle = pg; ctx.fill();
    ctx.strokeStyle = 'rgba(236,231,220,.28)'; ctx.lineWidth = 1; ctx.stroke();
    // Title and text lines.
    ctx.fillStyle = 'rgba(236,231,220,.42)';
    ctx.fillRect(G.pl, G.top + 0.1 * G.h, G.w * 0.5, 3);
    ctx.fillStyle = 'rgba(236,231,220,.18)';
    ctx.fillRect(G.pl, G.top + 0.18 * G.h, G.w * 0.66, 2); ctx.fillRect(G.pl, G.top + 0.24 * G.h, G.w * 0.4, 2);
    // Axes.
    ctx.beginPath(); ctx.moveTo(G.pl, G.yt - 4); ctx.lineTo(G.pl, G.yb); ctx.lineTo(G.pr, G.yb);
    ctx.strokeStyle = 'rgba(236,231,220,.4)'; ctx.stroke();
    // The spectrum along the axis.
    const sg = ctx.createLinearGradient(G.pl, 0, G.pr, 0);
    SPECTRUM.forEach((c, i) => sg.addColorStop(i / (SPECTRUM.length - 1), c));
    ctx.fillStyle = sg; ctx.globalAlpha = (0.35 + 0.5 * awake) * appear * Math.max(0.15, drawn);
    ctx.fillRect(G.pl + 1, G.yb + 3, G.pr - G.pl - 1, 3);
    // The measured curve: two resonances.
    const lor = (f, f0, w) => 1 / (1 + ((f - f0) / w) ** 2);
    const curve = f => G.yb - (0.1 + 0.82 * lor(f, 0.63, 0.06) + 0.32 * lor(f, 0.27, 0.1)) * (G.yb - G.yt);
    if (drawn > 0) {
      ctx.beginPath();
      const n = 90, m = Math.round(n * drawn);
      for (let i = 0; i <= m; i++) { const f = i / n, x = G.pl + (G.pr - G.pl) * f; i ? ctx.lineTo(x, curve(f)) : ctx.moveTo(x, curve(f)); }
      ctx.strokeStyle = BEAM; ctx.lineWidth = 2; ctx.globalAlpha = appear; ctx.stroke();
      // A soft fill under the curve.
      ctx.lineTo(G.pl + (G.pr - G.pl) * (m / n), G.yb); ctx.lineTo(G.pl, G.yb); ctx.closePath();
      const af = ctx.createLinearGradient(0, G.yt, 0, G.yb);
      af.addColorStop(0, rgba(BEAM, 0.22)); af.addColorStop(1, rgba(BEAM, 0));
      ctx.fillStyle = af; ctx.fill();
      if (runner >= 0 && runner <= 1) {
        ctx.globalCompositeOperation = 'lighter';
        glow(G.pl + (G.pr - G.pl) * runner, curve(runner), s * 0.13, BEAM, 0.8 * appear);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    return G;
  }

  // The fan: from its origin over the page, one ray for each colour, landing on the axis.
  function fan(G, alpha, q) {
    const n = SPECTRUM.length;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const end = [G.pl + (G.pr - G.pl) * ((i + 0.5) / n), G.yb + 3];
      const g = ctx.createLinearGradient(G.fan[0], G.fan[1], end[0], end[1]);
      g.addColorStop(0, rgba(SPECTRUM[i], 0.9)); g.addColorStop(1, rgba(SPECTRUM[i], 0.25));
      ctx.beginPath(); ctx.moveTo(G.fan[0], G.fan[1]); ctx.lineTo(end[0], end[1]);
      ctx.strokeStyle = g; ctx.lineWidth = 1; ctx.globalAlpha = alpha * 0.8; ctx.stroke();
      if (q >= 0 && q <= 1) glow(G.fan[0] + (end[0] - G.fan[0]) * q, G.fan[1] + (end[1] - G.fan[1]) * q, s * 0.09, SPECTRUM[i], 0.7 * (1 - q * 0.6));
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';

    const { Ps, pts, at, len } = path();
    const appear = reduced ? 1 : ease(t / 0.45);
    // The current pulse: where it is, and how long since it reached each tool.
    const n = reduced ? 0 : Math.floor((t - FIRST) / PERIOD);
    const since = reduced ? (at[4] + 0.55 * speed) / speed : t - FIRST - Math.max(0, n) * PERIOD;
    const p = n < 0 ? -1 : since * speed;
    const hitAt = [at[1], at[2], at[4], at[5]];
    const tau = hitAt.map(d => (p < 0 ? -1 : (p - d) / speed));
    const awake = reduced ? [0.55, 0.55, 0.55, 0.4] : tau.map(wake);
    // The beam draws itself in with the first pulse, then stays.
    const lit = reduced || n >= 1 ? len : Math.max(0, Math.min(p, len));
    // The page's curve draws once, after the first pulse reaches it; later pulses run along it.
    const firstAtPage = FIRST + at[5] / speed;
    const drawn = reduced ? 1 : ease((t - firstAtPage) / 1.1);
    const runner = reduced || n < 1 ? -1 : (tau[3] - 0.25) / 1.3;
    const dirIn2 = [(pts[2][0] - pts[1][0]) / dist(pts[1], pts[2]), (pts[2][1] - pts[1][1]) / dist(pts[1], pts[2])];
    const dirIn3 = [(pts[4][0] - pts[3][0]) / dist(pts[3], pts[4]), (pts[4][1] - pts[3][1]) / dist(pts[3], pts[4])];

    // Soft air around the scene.
    ctx.globalCompositeOperation = 'lighter';
    glow(box.x + box.w * 0.5, box.y + box.h * 0.48, Math.max(box.w, box.h) * 0.62, VIOLET, 0.07 * appear);
    ctx.globalCompositeOperation = 'source-over';

    // Behind the beam: Studio's plate and back pillars, the page.
    studio(Ps[0], awake[0], tau[0], false, appear);
    const G = research(Ps[3], awake[3], appear, drawn, runner);

    // The beam: fades in from the top, a wide soft pass, then the core.
    ctx.globalCompositeOperation = 'lighter';
    const bg = ctx.createLinearGradient(0, pts[0][1], 0, pts[1][1]);
    bg.addColorStop(0, rgba(BEAM, 0)); bg.addColorStop(1, BEAM);
    strokePath(pts, at, lit, 14, 0.035, bg);
    strokePath(pts, at, lit, 5, 0.09, bg);
    strokePath(pts, at, lit, 1.5, 0.85, bg);
    ctx.globalCompositeOperation = 'source-over';

    // Over the beam: the front pillars, the films, the sphere.
    studio(Ps[0], awake[0], tau[0], true, appear);
    coatings(Ps[1], awake[1], tau[1], appear, dirIn2);
    atlas(Ps[2], awake[2], tau[2], appear, dirIn3);

    // Light where the beam lands on Studio, and the spectrum once it reaches the page.
    ctx.globalCompositeOperation = 'lighter';
    glow(pts[1][0], pts[1][1], s * 0.4, BEAM, (0.3 + 0.5 * awake[0]) * (lit >= at[1] ? 1 : 0), 0.5);
    ctx.globalCompositeOperation = 'source-over';
    const reached = lit >= len;
    const q = reduced || p < len ? -1 : (p - len) / (0.6 * s * 2.4);
    if (reached) fan(G, (0.22 + 0.55 * awake[3]) * appear, q);

    // The travelling pulse.
    if (!reduced && p >= 0 && p < len) {
      const pos = along(pts, at, p);
      const fade = clamp((pos[1] - pts[0][1]) / Math.max(1, pts[1][1] - pts[0][1]), 0, 1) ** 2;
      ctx.globalCompositeOperation = 'lighter';
      glow(pos[0], pos[1], s * 0.2, BEAM, 0.75 * fade);
      glow(pos[0], pos[1], s * 0.06, '#FFFFFF', 0.5 * fade);
      ctx.globalCompositeOperation = 'source-over';
    }

    // Names, beside each tool.
    const A = Ps[0], B = Ps[1], C = Ps[2];
    label(0, A.x - 1.0 * s, A.y + 0.5 * s + 0.18 * s, 'left', awake[0], appear);
    label(1, B.x + 0.82 * s, B.y + stackDepth() + 0.41 * s + 0.16 * s, 'right', awake[1], appear);
    label(2, C.x - 0.3 * s - 0.55 * s, C.y + 0.3 * s + 0.42 * s, 'left', awake[2], appear);
    label(3, G.left, G.top + G.h + 0.14 * s, 'left', awake[3], appear);
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    const dt = (now - last) / 1000;
    if (dt < 1 / 32) return;                       // about 30 frames a second is plenty
    last = now;
    t += Math.min(dt, 0.1);
    px += (tx - px) * Math.min(1, dt * 1.6);
    py += (ty - py) * Math.min(1, dt * 1.6);
    render();
  }

  function update() {
    const want = !reduced && visible && onScreen && W > 0;
    if (want === running) return;
    running = want;
    if (running) { last = performance.now(); frame = requestAnimationFrame(tick); }
    else cancelAnimationFrame(frame);
  }

  function resize() { layout(); render(); }

  resize();
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(hero);
  else addEventListener('resize', resize);
  if (reduced) return;

  addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    tx = clamp(event.clientX / innerWidth * 2 - 1, -1, 1);
    ty = clamp(event.clientY / innerHeight * 2 - 1, -1, 1);
  }, { passive: true });
  document.addEventListener('pointerleave', () => { tx = 0; ty = 0; });
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; update(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => { onScreen = entries[0].isIntersecting; update(); }).observe(hero);
  }
  update();
})();
