// Home hero scene: a beam of amber light falls through three thin violet layers,
// bends a little in each (Snell's law, n = 1.5) and leaves the last one unfolded
// into a faint spectrum. The pointer tilts the beam gently. Quiet by design:
// about 30 frames a second, paused when the tab is hidden or the hero is off screen,
// and a single still frame with reduced motion.
(() => {
  'use strict';
  const canvas = document.getElementById('hero-scene');
  const hero = canvas && canvas.closest('.hero');
  const copy = hero && hero.querySelector('.hero-copy');
  const ctx = canvas && canvas.getContext('2d');
  if (!ctx) return;

  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = name => getComputedStyle(root).getPropertyValue(name).trim();
  const BEAM = css('--beam') || '#EFB653';
  const VIOLET = css('--violet') || '#A38CD9';
  // Spectrum, red (least bent) to violet (most bent): illustration colours, as in the intro.
  const SPECTRUM = ['#E2734B', '#EFB653', '#E8D27A', '#7CCFB0', '#79A9D8', '#A38CD9', '#6A4D95'];
  const N_LAYER = 1.5;
  const TILT = 0.42;            // vertical squash of a layer seen from above
  const INTRO = 1.9;            // seconds for the light to switch on

  let W = 0, H = 0, dpr = 1, geo = null;
  let px = 0, py = 0, tx = 0, ty = 0;          // pointer, smoothed and target, in -1..1
  let t = 0, last = 0, frame = 0, running = false, visible = true, onScreen = true;
  let start = reduced ? -INTRO : null;          // time the light switched on

  const rgba = (hex, a) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
  };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3);

  function layout() {
    const r = hero.getBoundingClientRect();
    W = Math.round(r.width); H = Math.round(r.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const c = copy.getBoundingClientRect();
    const wide = W >= 860;
    if (wide) {
      const a = clamp(W * 0.14, 150, 230);
      const cx = Math.max(W * 0.69, c.right - r.left + a + 56);
      const top = H * 0.27, gap = clamp(H * 0.12, 70, 112);
      geo = { wide, a, cx, ys: [top, top + gap, top + gap * 2], T: 7, theta: 0.30, fadeTop: 0 };
    } else {
      // Phones: the scene sits in the space the stylesheet leaves under the text.
      const free = c.bottom - r.top + 36;
      const room = Math.max(160, H - free);
      const a = clamp(Math.min(W * 0.3, room * 0.36), 70, 140);
      const gap = clamp(room * 0.12, 26, 50);
      const y0 = free + a * TILT;
      geo = { wide, a, cx: W * 0.54, ys: [y0, y0 + gap, y0 + gap * 2], T: 5, theta: 0.24, fadeTop: free - 40 };
    }
  }

  // The path of light: source above the canvas, through each layer, out of the last.
  function trace(theta) {
    const { a, cx, ys, T } = geo;
    const thetaIn = Math.asin(Math.sin(theta) / N_LAYER);
    const layers = ys.map((y, i) => {
      const depth = (i + 1) * (geo.wide ? 7 : 4);
      return { x: cx + px * depth, y: y + py * depth * 0.6 + Math.sin(t * 0.5 + i * 1.7) * 1.6 };
    });
    // The beam meets the first layer a little left of its centre.
    let x = layers[0].x - a * 0.22, y = layers[0].y;
    const pts = [[x - (y + 40) * Math.tan(theta), -40], [x, y]];
    const hits = [];
    layers.forEach((L, i) => {
      if (i > 0) {
        x += (L.y - y) * Math.tan(theta); y = L.y;
        pts.push([x, y]);
      }
      hits.push([x, y]);
      x += T * Math.tan(thetaIn); y += T;
      pts.push([x, y]);
    });
    return { layers, pts, hits, exit: [x, y] };
  }

  function polyLength(pts) {
    let s = 0;
    for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return s;
  }
  // Point at distance d along the polyline.
  function along(pts, d) {
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (d <= l) { const f = d / l; return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f, i]; }
      d -= l;
    }
    const p = pts[pts.length - 1];
    return [p[0], p[1], pts.length];
  }

  function rhombus(L, a, dy = 0) {
    const k = a * TILT;
    ctx.beginPath();
    ctx.moveTo(L.x - a, L.y + dy); ctx.lineTo(L.x, L.y - k + dy); ctx.lineTo(L.x + a, L.y + dy); ctx.lineTo(L.x, L.y + k + dy);
    ctx.closePath();
  }

  function drawLayer(L, i, alpha) {
    const { a, T } = geo;
    const k = a * TILT;
    const strong = i === 1 ? 1 : 0.7;     // the middle layer is the strong one, as in the mark
    ctx.globalAlpha = alpha;
    // Side faces: the thickness of the layer.
    ctx.beginPath();
    ctx.moveTo(L.x - a, L.y); ctx.lineTo(L.x, L.y + k); ctx.lineTo(L.x + a, L.y);
    ctx.lineTo(L.x + a, L.y + T); ctx.lineTo(L.x, L.y + k + T); ctx.lineTo(L.x - a, L.y + T);
    ctx.closePath();
    ctx.fillStyle = VIOLET; ctx.globalAlpha = alpha * 0.16 * strong; ctx.fill();
    // Top face.
    rhombus(L, a);
    ctx.globalAlpha = alpha * 0.055 * strong; ctx.fill();
    ctx.strokeStyle = VIOLET; ctx.lineWidth = 1; ctx.globalAlpha = alpha * 0.55 * strong; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(L.x - a, L.y + T); ctx.lineTo(L.x, L.y + k + T); ctx.lineTo(L.x + a, L.y + T);
    ctx.globalAlpha = alpha * 0.3 * strong; ctx.stroke();
  }

  // A soft spot of light where the beam meets a surface.
  function glow(x, y, r, colour, alpha, squash = TILT) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(1, squash);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    // Smooth falloff (roughly Gaussian), so the edge never shows as a ring.
    [[0, 1], [0.2, 0.7], [0.45, 0.3], [0.7, 0.08], [1, 0]].forEach(([o, v]) => g.addColorStop(o, rgba(colour, v)));
    ctx.globalAlpha = alpha; ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
    ctx.fillRect(-r, -r, 2 * r, 2 * r);
    ctx.restore();
  }

  function strokeBeam(pts, len, width, alpha, colour) {
    ctx.beginPath();
    let d = 0;
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (d + l >= len) { const p = along(pts, len); ctx.lineTo(p[0], p[1]); break; }
      ctx.lineTo(pts[i][0], pts[i][1]); d += l;
    }
    ctx.lineWidth = width; ctx.globalAlpha = alpha; ctx.strokeStyle = colour; ctx.stroke();
  }

  // The spectrum: an offscreen canvas holds the fan, faded with distance,
  // and is laid over the scene with additive light.
  const fanCanvas = document.createElement('canvas');
  const fctx = fanCanvas.getContext('2d');

  function paintFan(exit, theta, fanA) {
    fanCanvas.width = canvas.width; fanCanvas.height = canvas.height;
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const reach = Math.hypot(W, H);
    const fade = geo.wide ? H * 0.7 : Math.max(180, H - exit[1] + 40);
    const spread = (geo.wide ? 0.5 : 0.56) * (0.2 + 0.8 * fanA);
    const dirs = SPECTRUM.map((_, k) => {
      const phi = theta - 0.02 + spread * (k / (SPECTRUM.length - 1));
      return [Math.sin(phi), Math.cos(phi)];
    });
    for (let k = 0; k < SPECTRUM.length; k++) {
      const shimmer = reduced ? 1 : 0.78 + 0.22 * Math.sin(t * 0.5 - k * 0.75);
      const d1 = dirs[Math.min(SPECTRUM.length - 1, k + 1)];
      fctx.beginPath();
      fctx.moveTo(exit[0], exit[1]);
      fctx.lineTo(exit[0] + dirs[k][0] * reach, exit[1] + dirs[k][1] * reach);
      fctx.lineTo(exit[0] + d1[0] * reach, exit[1] + d1[1] * reach);
      fctx.closePath();
      fctx.fillStyle = SPECTRUM[k];
      fctx.globalAlpha = (k === SPECTRUM.length - 1 ? 0 : 0.2) * shimmer;
      fctx.fill();
      // Each colour's own ray.
      fctx.beginPath();
      fctx.moveTo(exit[0], exit[1]);
      fctx.lineTo(exit[0] + dirs[k][0] * reach, exit[1] + dirs[k][1] * reach);
      fctx.strokeStyle = SPECTRUM[k]; fctx.lineWidth = 1.2; fctx.globalAlpha = 0.7 * shimmer;
      fctx.stroke();
    }
    // Fade with distance from the last layer.
    fctx.globalCompositeOperation = 'destination-in';
    const mean = dirs[3];
    const g = fctx.createLinearGradient(exit[0], exit[1], exit[0] + mean[0] * fade, exit[1] + mean[1] * fade);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.3, 'rgba(0,0,0,.6)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    fctx.globalAlpha = 1; fctx.fillStyle = g;
    fctx.fillRect(0, 0, W, H);
    fctx.globalCompositeOperation = 'source-over';
    return dirs;
  }

  function render() {
    const P = start === null ? 0 : t - start;
    const layerA = ease(P / 0.7);
    const beamF = ease((P - 0.25) / 0.9);
    const fanA = ease((P - 1.0) / (INTRO - 1.0));

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';

    const wander = reduced ? 0 : Math.sin(t * 0.11) * 0.035;
    const theta = geo.theta + px * 0.09 + wander;
    const { layers, pts, hits, exit } = trace(theta);
    const total = polyLength(pts);
    const lit = total * beamF;

    // Faint violet air around the layers.
    ctx.globalCompositeOperation = 'lighter';
    glow(layers[1].x, layers[1].y, geo.a * 2.4, VIOLET, 0.1 * layerA, 0.75);

    // The beam, fading in from the top edge: a wide soft pass, then the core.
    if (lit > 0) {
      const g = ctx.createLinearGradient(0, geo.fadeTop, 0, hits[0][1] - geo.a * TILT * 0.5);
      g.addColorStop(0, 'rgba(239,182,83,0)');
      g.addColorStop(1, BEAM);
      strokeBeam(pts, lit, 16, 0.035, g);
      strokeBeam(pts, lit, 5, 0.10, g);
      strokeBeam(pts, lit, 1.6, 0.95, g);
    }
    ctx.globalCompositeOperation = 'source-over';

    // The layers, over the beam: it shows through them.
    layers.forEach((L, i) => drawLayer(L, i, layerA));

    ctx.globalCompositeOperation = 'lighter';
    // Light where the beam meets each layer.
    hits.forEach((h, i) => {
      const reached = along(pts, lit);
      if (lit <= 0 || reached[1] < h[1] - 1) return;
      const r = geo.a * (geo.wide ? 0.34 : 0.4);
      glow(h[0], h[1], r, BEAM, 0.42 - i * 0.06);
      glow(h[0], h[1] + geo.T, r * 0.6, BEAM, 0.18);
    });

    // The spectrum.
    if (fanA > 0) {
      const dirs = paintFan(exit, theta, fanA);
      ctx.globalAlpha = fanA;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(fanCanvas, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      glow(exit[0], exit[1], geo.a * 0.32, '#FFFFFF', 0.1 * fanA);

      // Every few seconds a pulse of light runs down the beam and unfolds into colours.
      if (!reduced) {
        const period = 7.5, speed = geo.wide ? 300 : 220;
        const s = ((t - start - INTRO) % period) * speed;
        if (s >= 0 && s < total) {
          const p = along(pts, s);
          const fadeIn = clamp((p[1] - geo.fadeTop) / Math.max(1, hits[0][1] - geo.fadeTop), 0, 1) ** 2;
          glow(p[0], p[1], 22, BEAM, 0.55 * fadeIn, 1);
        } else if (s >= total) {
          const d = s - total, life = clamp(1 - d / (geo.wide ? H * 0.5 : H * 0.32), 0, 1);
          if (life > 0) dirs.forEach((dir, k) => glow(exit[0] + dir[0] * d, exit[1] + dir[1] * d, 14, SPECTRUM[k], 0.5 * life, 1));
        }
      }
    }
    ctx.globalCompositeOperation = 'source-over';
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

  function switchOn() {
    if (start !== null) return;
    start = t;
    if (reduced) render();
  }

  function resize() {
    layout();
    render();
  }

  resize();
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(hero);
  else addEventListener('resize', resize);

  if (reduced) { start = -INTRO; t = 0; render(); return; }

  // The light switches on once the intro has lifted (at once when there is no intro).
  if (root.classList.contains('ey-done')) switchOn();
  else document.addEventListener('ey-intro-done', switchOn, { once: true });
  setTimeout(switchOn, 1200);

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
