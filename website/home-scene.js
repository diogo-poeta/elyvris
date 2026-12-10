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
    { name: 'Studio', does: 'Build nanostructures in 3D', u: 0.3, v: 0.14, depth: 1.4 },
    { name: 'Coatings', does: 'Design thin-film coatings', u: 0.72, v: 0.35, depth: 0.8 },
    { name: 'Atlas', does: 'Map optical resonances', u: 0.31, v: 0.6, depth: 1.2 },
    { name: 'Research', does: 'Read the published work', u: 0.7, v: 0.81, depth: 0.6 }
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
      box = { x: x0, y: H * 0.06, w: x1 - x0, h: H - H * 0.06 - 84 };
    } else {
      // Phones: the scene sits in the space the stylesheet leaves under the text.
      const top = c.bottom - r.top + 30;
      box = { x: 16, y: top, w: W - 32, h: Math.max(220, H - top - 34) };
    }
    s = clamp(Math.min(box.w * 0.2, box.h * 0.17), 44, 136);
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
    const w = 1.8 * s, h = 1.18 * s;
    const left = P.x - w / 2, top = P.y - h / 2;
    const pl = left + 0.09 * w, pr = left + w - 0.07 * w;
    const sy = top + 0.25 * h, sh = Math.max(4, 0.055 * h);           // the spectrum strip, under the title
    const yt = top + 0.43 * h, yb = top + h - 0.12 * h;               // the plot
    return { left, top, w, h, pl, pr, sy, sh, yt, yb, fan: [left - 0.38 * s, sy + sh / 2] };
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
    // The beam fades in out of the dark a little above Studio, not from the edge of the page.
    // It starts inside the canvas so the header line never cuts it.
    const start = [hit1[0] - 1.5 * s, Math.max(6, hit1[1] - 1.2 * s)];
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
    if (wide && s >= 64) {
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
  }
  // The light at the stack, drawn over it: the incoming beam lands on the top face, crosses the films
  // (seen through them) and leaves from the bottom; a little of it reflects off the top.
  function coatingsLight(P, pIn, pOut, awake, tau, appear, lit) {
    if (lit <= 0) return;
    const a = 0.82 * s, k = a * 0.5;
    const d = [(P.x - pIn[0]), (P.y - pIn[1])], L = Math.hypot(d[0], d[1]) || 1, u = [d[0] / L, d[1] / L];
    const onFace = Math.min(L, 1 / (Math.abs(u[0]) / a + Math.abs(u[1]) / k));   // from the face's edge to the landing point
    ctx.globalCompositeOperation = 'lighter';
    const seg = (x0, y0, x1, y1, w, al) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineWidth = w; ctx.globalAlpha = al * appear; ctx.strokeStyle = BEAM; ctx.stroke(); };
    const sx = P.x - u[0] * onFace, sy = P.y - u[1] * onFace;
    seg(sx, sy, P.x, P.y, 5, 0.09); seg(sx, sy, P.x, P.y, 1.5, 0.85);
    if (lit >= 2) { seg(P.x, P.y, pOut[0], pOut[1], 4, 0.06); seg(P.x, P.y, pOut[0], pOut[1], 1.3, 0.45); }
    // Reflection.
    const len = 1.25 * s, end = [P.x + u[0] * len, P.y - u[1] * len];
    const rg = ctx.createLinearGradient(P.x, P.y, end[0], end[1]);
    rg.addColorStop(0, rgba(BEAM, 1)); rg.addColorStop(1, rgba(BEAM, 0));
    ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(end[0], end[1]);
    ctx.strokeStyle = rg; ctx.lineWidth = 1.4; ctx.globalAlpha = (0.35 + 0.55 * awake) * appear; ctx.stroke();
    glow(P.x, P.y, s * 0.42, BEAM, (0.28 + 0.5 * awake) * appear, 0.5);
    // Light at each interface as the pulse crosses the stack.
    let z = 0;
    LAYERS.forEach((th, i) => {
      z += th * s;
      const f = z / stackDepth();
      glow(P.x + (pOut[0] - P.x) * f, P.y + (pOut[1] - P.y) * f, s * 0.26, BEAM, 0.4 * wake(tau - (i + 1) * 0.06) * appear, 0.5);
    });
    ctx.globalCompositeOperation = 'source-over';
  }

  // 03 Atlas: a nanosphere. At resonance it scatters the light forwards and back, and a wavefront leaves it.
  function atlas(P, awake, tau, appear, inDir) {
    const R = 0.3 * s;
    const axis = Math.atan2(inDir[1], inDir[0]);
    ctx.globalCompositeOperation = 'lighter';
    glow(P.x, P.y, R * 3, VIOLET, 0.1 * appear);
    // Two soft lobes along the beam: how a small sphere scatters light.
    const reach = s * (0.42 + 0.4 * awake);
    for (const turn of [0, Math.PI]) {
      const ang = axis + turn, off = R + reach * 0.38;
      ctx.save();
      ctx.translate(P.x + Math.cos(ang) * off, P.y + Math.sin(ang) * off);
      ctx.rotate(ang); ctx.scale(1, 0.58);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, reach * 0.7);
      g.addColorStop(0, rgba(BEAM, (0.16 + 0.3 * awake) * appear)); g.addColorStop(0.55, rgba(VIOLET, (0.08 + 0.12 * awake) * appear)); g.addColorStop(1, rgba(VIOLET, 0));
      ctx.globalAlpha = 1; ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, reach * 0.7, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // One wavefront leaving the sphere as it resonates.
    if (awake > 0 && tau >= 0) {
      const f = clamp(tau / 1.7, 0, 1);
      ctx.beginPath(); ctx.arc(P.x, P.y, R * 1.1 + f * s * 1.05, 0, Math.PI * 2);
      ctx.strokeStyle = BEAM; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.5 * (1 - f) * appear; ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    // The sphere.
    const sg = ctx.createRadialGradient(P.x - R * 0.35, P.y - R * 0.4, R * 0.05, P.x, P.y, R);
    sg.addColorStop(0, '#F2EEE5'); sg.addColorStop(0.28, '#C9B8F0'); sg.addColorStop(0.7, '#5E4C8C'); sg.addColorStop(1, '#241D38');
    ctx.globalAlpha = appear;
    ctx.beginPath(); ctx.arc(P.x, P.y, R, 0, Math.PI * 2); ctx.fillStyle = sg; ctx.fill();
    ctx.strokeStyle = rgba(VIOLET, 0.5); ctx.lineWidth = 1; ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    glow(P.x, P.y, R * 1.8, BEAM, 0.45 * awake * appear);
    ctx.globalCompositeOperation = 'source-over';
  }

  // 04 Research: a page. The light opens into a spectrum under the title, and the measured curve draws itself.
  function research(P, awake, appear, spread, drawn, runner) {
    const G = page(P);
    ctx.globalAlpha = appear;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(G.left, G.top, G.w, G.h, 7) : ctx.rect(G.left, G.top, G.w, G.h);
    const pg = ctx.createLinearGradient(0, G.top, 0, G.top + G.h);
    pg.addColorStop(0, 'rgba(236,231,220,.09)'); pg.addColorStop(1, 'rgba(236,231,220,.035)');
    ctx.fillStyle = pg; ctx.fill();
    ctx.strokeStyle = 'rgba(236,231,220,.28)'; ctx.lineWidth = 1; ctx.stroke();
    // Title line.
    ctx.fillStyle = 'rgba(236,231,220,.45)'; ctx.fillRect(G.pl, G.top + 0.1 * G.h, G.w * 0.46, 3);
    ctx.fillStyle = 'rgba(236,231,220,.18)'; ctx.fillRect(G.pl, G.top + 0.16 * G.h, G.w * 0.3, 2);
    // The spectrum strip: dim, then lit from the left as the light opens into it.
    const sw = G.pr - G.pl;
    const sg = ctx.createLinearGradient(G.pl, 0, G.pr, 0);
    SPECTRUM.forEach((c, i) => sg.addColorStop(i / (SPECTRUM.length - 1), c));
    ctx.fillStyle = sg;
    ctx.globalAlpha = 0.14 * appear; ctx.fillRect(G.pl, G.sy, sw, G.sh);
    if (spread > 0) { ctx.globalAlpha = (0.6 + 0.35 * awake) * appear; ctx.fillRect(G.pl, G.sy, sw * spread, G.sh); }
    // Axes.
    ctx.globalAlpha = appear;
    ctx.beginPath(); ctx.moveTo(G.pl, G.yt - 2); ctx.lineTo(G.pl, G.yb); ctx.lineTo(G.pr, G.yb);
    ctx.strokeStyle = 'rgba(236,231,220,.4)'; ctx.lineWidth = 1; ctx.stroke();
    // The measured curve: two resonances.
    const lor = (f, f0, w) => 1 / (1 + ((f - f0) / w) ** 2);
    const curve = f => G.yb - (0.08 + 0.84 * lor(f, 0.63, 0.06) + 0.32 * lor(f, 0.27, 0.1)) * (G.yb - G.yt);
    if (drawn > 0) {
      ctx.beginPath();
      const n = 90, m = Math.max(1, Math.round(n * drawn));
      for (let i = 0; i <= m; i++) { const f = i / n, x = G.pl + sw * f; i ? ctx.lineTo(x, curve(f)) : ctx.moveTo(x, curve(f)); }
      ctx.strokeStyle = BEAM; ctx.lineWidth = 2; ctx.globalAlpha = appear; ctx.stroke();
      ctx.lineTo(G.pl + sw * (m / n), G.yb); ctx.lineTo(G.pl, G.yb); ctx.closePath();
      const af = ctx.createLinearGradient(0, G.yt, 0, G.yb);
      af.addColorStop(0, rgba(BEAM, 0.24)); af.addColorStop(1, rgba(BEAM, 0));
      ctx.fillStyle = af; ctx.fill();
      if (runner >= 0 && runner <= 1) {
        ctx.globalCompositeOperation = 'lighter';
        glow(G.pl + sw * runner, curve(runner), s * 0.13, BEAM, 0.8 * appear);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    return G;
  }

  // The light opening into colours: a short, narrow fan from just left of the page into the strip.
  function fan(G, alpha, q) {
    const n = SPECTRUM.length, reach = (G.pr - G.pl) * 0.2;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const end = [G.pl + reach * (0.35 + 0.65 * i / (n - 1)), G.sy + G.sh * (i + 0.5) / n];
      ctx.beginPath(); ctx.moveTo(G.fan[0], G.fan[1]); ctx.lineTo(end[0], end[1]);
      ctx.strokeStyle = SPECTRUM[i]; ctx.lineWidth = 1.1; ctx.globalAlpha = alpha; ctx.stroke();
      if (q >= 0 && q <= 1) glow(G.fan[0] + (end[0] - G.fan[0]) * q, G.fan[1] + (end[1] - G.fan[1]) * q, s * 0.08, SPECTRUM[i], 0.7 * (1 - q * 0.5));
    }
    glow(G.fan[0], G.fan[1], s * 0.16, '#FFFFFF', 0.12 * alpha);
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
    const spread = reduced ? 1 : ease((t - firstAtPage) / 0.7);
    const drawn = reduced ? 1 : ease((t - firstAtPage - 0.3) / 1.1);
    const runner = reduced || n < 1 ? -1 : (tau[3] - 0.25) / 1.3;
    const dirIn2 = [(pts[2][0] - pts[1][0]) / dist(pts[1], pts[2]), (pts[2][1] - pts[1][1]) / dist(pts[1], pts[2])];
    const dirIn3 = [(pts[4][0] - pts[3][0]) / dist(pts[3], pts[4]), (pts[4][1] - pts[3][1]) / dist(pts[3], pts[4])];

    // Soft air around the scene.
    ctx.globalCompositeOperation = 'lighter';
    glow(box.x + box.w * 0.5, box.y + box.h * 0.48, Math.max(box.w, box.h) * 0.62, VIOLET, 0.07 * appear);
    ctx.globalCompositeOperation = 'source-over';

    // Behind the beam: Studio's plate and back pillars, the page.
    studio(Ps[0], awake[0], tau[0], false, appear);
    const G = research(Ps[3], awake[3], appear, spread, drawn, runner);

    // The beam: fades in out of the dark, a wide soft pass, then the core.
    ctx.globalCompositeOperation = 'lighter';
    const bg = ctx.createLinearGradient(pts[0][0], pts[0][1], pts[1][0], pts[1][1]);
    bg.addColorStop(0, rgba(BEAM, 0)); bg.addColorStop(0.6, rgba(BEAM, 0.25)); bg.addColorStop(1, BEAM);
    strokePath(pts, at, lit, 14, 0.035, bg);
    strokePath(pts, at, lit, 5, 0.09, bg);
    strokePath(pts, at, lit, 1.5, 0.85, bg);
    ctx.globalCompositeOperation = 'source-over';

    // Over the beam: the front pillars, the films, the sphere.
    studio(Ps[0], awake[0], tau[0], true, appear);
    coatings(Ps[1], awake[1], tau[1], appear, dirIn2);
    coatingsLight(Ps[1], pts[1], pts[3], awake[1], tau[1], appear, lit >= at[3] ? 2 : lit >= at[2] ? 1 : 0);
    atlas(Ps[2], awake[2], tau[2], appear, dirIn3);

    // Light where the beam lands on Studio, and the spectrum once it reaches the page.
    ctx.globalCompositeOperation = 'lighter';
    glow(pts[1][0], pts[1][1], s * 0.4, BEAM, (0.3 + 0.5 * awake[0]) * (lit >= at[1] ? 1 : 0), 0.5);
    ctx.globalCompositeOperation = 'source-over';
    const reached = lit >= len;
    const q = reduced || p < len ? -1 : (p - len) / (0.5 * s);
    if (reached) fan(G, (0.45 + 0.5 * awake[3]) * appear, q);

    // The travelling pulse.
    if (!reduced && p >= 0 && p < len) {
      const pos = along(pts, at, p);
      const fade = clamp(p / Math.max(1, at[1]), 0, 1) ** 2;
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
