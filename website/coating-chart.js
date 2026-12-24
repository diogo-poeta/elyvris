// Reflectance chart shared by the Coating designer (coating.js) and its report (coating-report.js).
// draw(canvas, options) sizes the canvas to its width on the page, draws, and returns the plot geometry.
// o.key: the quantity drawn, 'R' (default) or 'T'. o.full: an axis from 0 to 100 %. o.block: a second band, { from, to }, that a filter blocks.
// o.target: a level to reach in the band. o.limits: [{ from, to, value }], the limits of the specification.
// Options the report leaves out (o.fx, o.cursor) add the designer's screen effects: band edges, a filled curve with a soft glow,
// and a crosshair with points on both curves.
(function (root) {
  'use strict';
  const AR_SCALE = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1];

  // R (or T) at nm on a sampled spectrum, by linear interpolation.
  function at(arr, nm, key = 'R') {
    if (!arr.length) return NaN;
    let i = arr.findIndex(p => p.nm >= nm);
    if (i <= 0) return arr[Math.max(0, i)][key];
    const a = arr[i - 1], b = arr[i], f = (nm - a.nm) / (b.nm - a.nm || 1);
    return a[key] + (b[key] - a[key]) * f;
  }

  // Top of the reflectance axis. o.scale 'band': fit the design and its spread inside the band, letting the bare substrate run off the top.
  function scale(o) {
    if (o.full) return 1;
    const inBand = p => p.nm >= o.band.from && p.nm <= o.band.to;
    const ref = o.scale === 'band' ? [] : o.bare.map(p => p.R);
    const top = Math.max(...ref, ...o.design.filter(inBand).map(p => p.R), o.tol ? Math.max(...o.tol.map(p => p.p90)) : 0, ...(o.limits || []).map(l => l.value)) * 1.15;
    return AR_SCALE.find(s => s >= top) || 1;
  }

  function draw(cv, o) {
    const dpr = Math.max(o.minDpr || 1, window.devicePixelRatio || 1);
    // A fixed logical width (o.width) scales the whole figure, text included, with the canvas; otherwise it follows the page.
    // o.height: a box of fixed height to fill (the fitted first screen of the designer).
    const w = o.width || cv.clientWidth || 720, h = Math.round(o.height || w * (w < 520 ? 0.72 : (o.ratio || 0.52)));
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    cv.style.height = o.width ? '' : h + 'px';
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const c = o.colours, key = o.key || 'R', v = o.view, band = o.band, tol = o.tol, fx = o.fx || null;
    const showDesign = o.design.length && o.showDesign !== false;

    const ymax = o.ymax || scale(o); // a caller animating between designs holds the scale still
    const m = { l: 52, r: 14, t: 14, b: 40 }, W = w - m.l - m.r, H = h - m.t - m.b;
    const X = nm => m.l + (nm - v.from) / (v.to - v.from) * W, Y = r => m.t + H - Math.min(1.05, r / ymax) * H;

    // The blocked band of a filter: hatched, so it differs from the pass band without its colour
    if (o.block) {
      const a = Math.max(m.l, X(o.block.from)), b = Math.min(m.l + W, X(o.block.to));
      g.save(); g.beginPath(); g.rect(a, m.t, b - a, H); g.clip(); g.fillStyle = c.blockFill || c.grid; g.fillRect(a, m.t, b - a, H);
      g.strokeStyle = c.grid; g.lineWidth = 1; g.beginPath(); for (let x = a - H; x < b; x += 9) { g.moveTo(x, m.t + H); g.lineTo(x + H, m.t); } g.stroke(); g.restore();
    }
    // The target band
    const bx0 = X(band.from), bx1 = X(band.to);
    if (fx) {
      const gr = g.createLinearGradient(0, m.t, 0, m.t + H);
      gr.addColorStop(0, c.bandFill); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(bx0, m.t, bx1 - bx0, H);
    } else { g.fillStyle = c.bandFill; g.fillRect(bx0, m.t, bx1 - bx0, H); }

    g.font = '12px ui-monospace, Menlo, Consolas, monospace'; g.fillStyle = c.ink; g.strokeStyle = c.grid; g.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const r = ymax * i / 5, y = Y(r);
      g.beginPath(); g.moveTo(m.l, y); g.lineTo(m.l + W, y); g.stroke();
      g.textAlign = 'right'; g.fillText((r * 100).toFixed(ymax < 0.02 ? 2 : ymax < 0.1 ? 1 : 0) + ' %', m.l - 8, y + 4);
    }
    const span = v.to - v.from, tick = [10, 20, 25, 50, 100, 200, 250, 500].find(s => span / s <= 8) || 500;
    g.textAlign = 'center';
    for (let nm = Math.ceil(v.from / tick) * tick; nm <= v.to; nm += tick) {
      const x = X(nm); g.beginPath(); g.moveTo(x, m.t); g.lineTo(x, m.t + H); g.stroke(); g.fillText(String(nm), x, m.t + H + 18);
    }
    g.fillText('Wavelength (nm)', m.l + W / 2, h - 4);
    if (fx) {
      g.save(); g.strokeStyle = c.bandEdge; g.setLineDash([3, 4]);
      for (const x of [bx0, bx1, ...(o.block ? [X(o.block.from), X(o.block.to)] : [])]) { g.beginPath(); g.moveTo(x + .5, m.t); g.lineTo(x + .5, m.t + H); g.stroke(); }
      g.restore();
    }
    if (tol) {
      g.fillStyle = c.tolFill; g.beginPath();
      tol.forEach((p, i) => i ? g.lineTo(X(p.nm), Y(p.p90)) : g.moveTo(X(p.nm), Y(p.p90)));
      [...tol].reverse().forEach(p => g.lineTo(X(p.nm), Y(p.p10))); g.closePath(); g.fill();
    }
    g.save(); g.beginPath(); g.rect(m.l, m.t - 1, W, H + 2); g.clip();
    const path = arr => { g.beginPath(); arr.forEach((p, i) => i ? g.lineTo(X(p.nm), Y(p[key])) : g.moveTo(X(p.nm), Y(p[key]))); };
    const line = (arr, colour, width, dash) => { g.strokeStyle = colour; g.lineWidth = width; g.setLineDash(dash || []); path(arr); g.stroke(); g.setLineDash([]); };
    line(o.bare, c.ink, 1.25, [5, 4]);
    if (showDesign) {
      if (fx) {
        // Light under the curve, strongest where the curve is.
        const gr = g.createLinearGradient(0, m.t, 0, m.t + H);
        gr.addColorStop(0, c.areaTop); gr.addColorStop(1, 'rgba(0,0,0,0)');
        path(o.design); g.lineTo(X(o.design[o.design.length - 1].nm), m.t + H); g.lineTo(X(o.design[0].nm), m.t + H); g.closePath();
        g.fillStyle = gr; g.fill();
        g.shadowColor = c.glow; g.shadowBlur = 12;
      }
      line(o.design, c.beam, 2.25);
      g.shadowBlur = 0;
    }
    g.restore();

    // A wanted level, and the limits on the worst value: each drawn across its band only.
    const level = (from, to, y, colour, width, dash) => { g.strokeStyle = colour; g.lineWidth = width; g.setLineDash(dash); g.beginPath(); g.moveTo(X(from), Y(y)); g.lineTo(X(to), Y(y)); g.stroke(); g.setLineDash([]); };
    if (o.target != null) level(band.from, band.to, o.target, c.ink, 1, [2, 3]);
    for (const l of o.limits || []) if (l.value <= ymax) level(l.from, l.to, l.value, c.limit || c.ink, 1.5, [7, 4]);

    // Crosshair: a guide at the pointer's wavelength and a point on each curve.
    if (o.cursor != null && o.cursor >= v.from && o.cursor <= v.to) {
      const x = X(o.cursor);
      g.strokeStyle = c.cursor || c.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(x + .5, m.t); g.lineTo(x + .5, m.t + H); g.stroke();
      const dot = (r, fill, ring) => { const y = Y(r); if (y < m.t - 2 || y > m.t + H + 2) return; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); g.lineWidth = 2; g.strokeStyle = ring; g.stroke(); };
      dot(at(o.bare, o.cursor, key), c.ring || '#0A0D12', c.ink);
      if (showDesign) dot(at(o.design, o.cursor, key), c.beam, c.ring || '#0A0D12');
    }
    return { v, X, Y, m, W, H, ymax };
  }

  root.CoatingChart = Object.freeze({ draw, at, scale });
})(typeof self !== 'undefined' ? self : this);
