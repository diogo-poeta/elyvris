// Reflectance chart shared by the Coating designer (coating.js) and its report (coating-report.js).
// draw(canvas, options) sizes the canvas to its width on the page, draws, and returns the plot geometry.
(function (root) {
  'use strict';
  const AR_SCALE = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1];

  function draw(cv, o) {
    const dpr = Math.max(o.minDpr || 1, window.devicePixelRatio || 1);
    // A fixed logical width (o.width) scales the whole figure, text included, with the canvas; otherwise it follows the page.
    const w = o.width || cv.clientWidth || 720, h = Math.round(w * (w < 520 ? 0.72 : (o.ratio || 0.52)));
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.height = o.width ? '' : h + 'px';
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const c = o.colours, v = o.view, band = o.band, tol = o.tol;
    const inBand = p => p.nm >= band.from && p.nm <= band.to;

    let ymax = 1;
    if (!o.mirror) {
      // o.scale 'band': fit the design and its spread inside the band, letting the bare substrate run off the top.
      const ref = o.scale === 'band' ? [] : o.bare.map(p => p.R);
      ymax = Math.max(...ref, ...o.design.filter(inBand).map(p => p.R), tol ? Math.max(...tol.map(p => p.p90)) : 0) * 1.15;
      ymax = AR_SCALE.find(s => s >= ymax) || 1;
    }
    const m = { l: 52, r: 14, t: 14, b: 40 }, W = w - m.l - m.r, H = h - m.t - m.b;
    const X = nm => m.l + (nm - v.from) / (v.to - v.from) * W, Y = r => m.t + H - Math.min(1.05, r / ymax) * H;

    g.fillStyle = c.bandFill; g.fillRect(X(band.from), m.t, X(band.to) - X(band.from), H);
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
    if (tol) {
      g.fillStyle = c.tolFill; g.beginPath();
      tol.forEach((p, i) => i ? g.lineTo(X(p.nm), Y(p.p90)) : g.moveTo(X(p.nm), Y(p.p90)));
      [...tol].reverse().forEach(p => g.lineTo(X(p.nm), Y(p.p10))); g.closePath(); g.fill();
    }
    g.save(); g.beginPath(); g.rect(m.l, m.t - 1, W, H + 2); g.clip();
    const line = (arr, colour, width, dash) => {
      g.strokeStyle = colour; g.lineWidth = width; g.setLineDash(dash || []); g.beginPath();
      arr.forEach((p, i) => i ? g.lineTo(X(p.nm), Y(p.R)) : g.moveTo(X(p.nm), Y(p.R))); g.stroke(); g.setLineDash([]);
    };
    line(o.bare, c.ink, 1.25, [5, 4]);
    if (o.design.length && o.showDesign !== false) line(o.design, c.beam, 2.25);
    g.restore();
    return { v, X, Y, m, W, H, ymax };
  }

  root.CoatingChart = Object.freeze({ draw });
})(typeof self !== 'undefined' ? self : this);
