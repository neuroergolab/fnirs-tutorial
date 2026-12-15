/* Tiny plotting, DSP and graph toolkit for the interactive decks. No dependencies, works offline. */
(function () {
  const V = (window.V = {});

  /* ======================= colours ======================= */
  V.css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const lerp = (a, b, t) => a + (b - a) * t;
  function ramp(stops) {
    return (t) => {
      t = Math.max(0, Math.min(1, t));
      const k = Math.min(stops.length - 2, Math.floor(t * (stops.length - 1)));
      const u = t * (stops.length - 1) - k, a = stops[k], b = stops[k + 1];
      return `rgb(${Math.round(lerp(a[0], b[0], u))},${Math.round(lerp(a[1], b[1], u))},${Math.round(lerp(a[2], b[2], u))})`;
    };
  }
  V.cmapDiv = ramp([[33, 74, 150], [92, 144, 204], [214, 228, 240], [247, 247, 247], [245, 214, 200], [214, 96, 77], [160, 24, 40]]);
  V.cmapSeq = ramp([[252, 244, 226], [250, 205, 120], [232, 132, 48], [190, 60, 40], [110, 20, 50]]);
  V.cmapQual = ramp([[198, 47, 56], [217, 138, 4], [35, 134, 74]]); // bad→ok
  V.cat = ["#2563b8", "#d98a04", "#23864a", "#7048c8", "#d1343e", "#0f8a8a", "#a3612a", "#c2417f"];

  /* ======================= canvas plot ======================= */
  function nice(lo, hi, n = 5) {
    const span = hi - lo || 1, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) || 10 * mag;
    const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9 * span; v += step) out.push(+v.toPrecision(12));
    return out;
  }
  V.nice = nice;
  V.fmtPow = (e) => e >= -3 && e <= 4 ? String(+Math.pow(10, e).toPrecision(1)) : "10" + String(e).replace("-", "⁻").replace(/\d/g, (d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]);
  V.fmt = (v, d) => { if (v === 0) return "0"; const a = Math.abs(v); if (d !== undefined) return v.toFixed(d); return a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : a >= 1 ? v.toFixed(2) : a >= 0.01 ? v.toFixed(3) : v.toExponential(1); };

  class Plot {
    constructor(canvas, o = {}) {
      this.c = canvas; this.o = Object.assign({ pad: [86, 26, 24, 64], dark: false, font: 20 }, o);
      this.ctx = canvas.getContext("2d"); this.resize();
    }
    resize() {
      const w = this.c.clientWidth || 600, h = this.c.clientHeight || 300;
      if (this.c.width !== w * 2 || this.c.height !== h * 2) { this.c.width = w * 2; this.c.height = h * 2; }
      this.W = w; this.H = h; this.ctx.setTransform(2, 0, 0, 2, 0, 0);
      const [l, r, t, b] = this.o.pad; this.L = l; this.R = w - r; this.T = t; this.B = h - b;
      return this;
    }
    x(a, b) { this.x0 = a; this.x1 = b; return this; }
    y(a, b) { if (a === b) { a -= 1; b += 1; } this.y0 = a; this.y1 = b; return this; }
    log(on = true) { this.ylog = on; return this; }
    px(x) { return this.L + ((x - this.x0) / (this.x1 - this.x0)) * (this.R - this.L); }
    py(y) { if (this.ylog) { y = Math.log10(Math.max(y, 1e-30)); return this.B - ((y - Math.log10(this.y0)) / (Math.log10(this.y1) - Math.log10(this.y0))) * (this.B - this.T); }
      return this.B - ((y - this.y0) / (this.y1 - this.y0)) * (this.B - this.T); }
    ix(px) { return this.x0 + ((px - this.L) / (this.R - this.L)) * (this.x1 - this.x0); }
    clear() { this.resize(); const g = this.ctx; g.clearRect(0, 0, this.W, this.H); return this; }
    ink() { return this.o.dark ? "#c9cfdb" : "#3d4350"; }
    grid() { return this.o.dark ? "#2d3240" : "#e6e1d6"; }
    frame(o = {}) {
      const g = this.ctx, f = this.o.font; g.save();
      g.font = `${f}px "Avenir Next", Arial, sans-serif`; g.fillStyle = this.ink(); g.strokeStyle = this.grid(); g.lineWidth = 1;
      const xt = o.xticks || nice(this.x0, this.x1, o.nx || 6);
      let yt;
      if (this.ylog) { yt = []; for (let e = Math.ceil(Math.log10(this.y0)); e <= Math.log10(this.y1); e++) yt.push(Math.pow(10, e)); }
      else yt = o.yticks || nice(this.y0, this.y1, o.ny || 4);
      g.textAlign = "center"; g.textBaseline = "top";
      xt.forEach((v) => { const X = this.px(v); if (X < this.L - 1 || X > this.R + 1) return; if (o.grid !== false) { g.beginPath(); g.moveTo(X, this.T); g.lineTo(X, this.B); g.stroke(); } g.fillText(o.xfmt ? o.xfmt(v) : V.fmt(v), X, this.B + 8); });
      g.textAlign = "right"; g.textBaseline = "middle";
      yt.forEach((v) => { const Y = this.py(v); if (Y < this.T - 1 || Y > this.B + 1) return; if (o.grid !== false) { g.beginPath(); g.moveTo(this.L, Y); g.lineTo(this.R, Y); g.stroke(); } g.fillText(this.ylog ? V.fmtPow(Math.round(Math.log10(v))) : o.yfmt ? o.yfmt(v) : V.fmt(v), this.L - 10, Y); });
      g.strokeStyle = this.ink(); g.lineWidth = 1.5; g.beginPath(); g.moveTo(this.L, this.T); g.lineTo(this.L, this.B); g.lineTo(this.R, this.B); g.stroke();
      if (o.xlabel) { g.textAlign = "center"; g.textBaseline = "bottom"; g.fillText(o.xlabel, (this.L + this.R) / 2, this.H - 4); }
      if (o.ylabel) { g.save(); g.translate(18, (this.T + this.B) / 2); g.rotate(-Math.PI / 2); g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(o.ylabel, 0, 0); g.restore(); }
      if (o.title) { g.textAlign = "left"; g.textBaseline = "top"; g.font = `700 ${f}px "Avenir Next", Arial`; g.fillText(o.title, this.L + 8, this.T + 4); }
      g.restore(); return this;
    }
    clip(fn) { const g = this.ctx; g.save(); g.beginPath(); g.rect(this.L, this.T, this.R - this.L, this.B - this.T); g.clip(); fn(g); g.restore(); return this; }
    /* xs may be an array or {t0, dt}; long series are min/max decimated per pixel */
    line(xs, ys, o = {}) {
      const n = ys.length, X = typeof xs === "object" && !Array.isArray(xs) && !(xs instanceof Float32Array) && !(xs instanceof Float64Array) ? (i) => xs.t0 + i * xs.dt : (i) => xs[i];
      return this.clip((g) => {
        g.strokeStyle = o.color || this.ink(); g.lineWidth = o.w || 2; g.globalAlpha = o.alpha ?? 1; g.setLineDash(o.dash || []); g.lineJoin = "round";
        g.beginPath();
        const width = this.R - this.L;
        let i0 = 0, i1 = n - 1;
        if (o.t0 === undefined && typeof xs === "object" && xs.dt) { i0 = Math.max(0, Math.floor((this.x0 - xs.t0) / xs.dt) - 1); i1 = Math.min(n - 1, Math.ceil((this.x1 - xs.t0) / xs.dt) + 1); }
        const cnt = i1 - i0 + 1;
        if (cnt > width * 3) {
          let col = -1, mn = 0, mx = 0, first = true;
          for (let i = i0; i <= i1; i++) {
            const c = Math.floor(this.px(X(i))), v = ys[i];
            if (c !== col) { if (col >= 0) { if (first) { g.moveTo(col, this.py(mn)); first = false; } g.lineTo(col, this.py(mn)); g.lineTo(col, this.py(mx)); } col = c; mn = mx = v; }
            else { if (v < mn) mn = v; if (v > mx) mx = v; }
          }
          g.lineTo(col, this.py(mn)); g.lineTo(col, this.py(mx));
        } else {
          let started = false;
          for (let i = i0; i <= i1; i++) { const v = ys[i]; if (!isFinite(v)) { started = false; continue; } const px = this.px(X(i)), py = this.py(v); started ? g.lineTo(px, py) : g.moveTo(px, py); started = true; }
        }
        g.stroke();
      });
    }
    band(xs, lo, hi, o = {}) {
      return this.clip((g) => { g.fillStyle = o.color || "#999"; g.globalAlpha = o.alpha ?? 0.2; g.beginPath();
        for (let i = 0; i < xs.length; i++) g.lineTo(this.px(xs[i]), this.py(hi[i]));
        for (let i = xs.length - 1; i >= 0; i--) g.lineTo(this.px(xs[i]), this.py(lo[i]));
        g.closePath(); g.fill(); });
    }
    vspan(a, b, o = {}) { return this.clip((g) => { g.fillStyle = o.color || "#999"; g.globalAlpha = o.alpha ?? 0.15; g.fillRect(this.px(a), this.T, this.px(b) - this.px(a), this.B - this.T); }); }
    hspan(a, b, o = {}) { return this.clip((g) => { g.fillStyle = o.color || "#999"; g.globalAlpha = o.alpha ?? 0.15; g.fillRect(this.L, this.py(b), this.R - this.L, this.py(a) - this.py(b)); }); }
    vline(x, o = {}) { return this.clip((g) => { g.strokeStyle = o.color || this.ink(); g.lineWidth = o.w || 1.5; g.setLineDash(o.dash || [6, 5]); g.beginPath(); g.moveTo(this.px(x), this.T); g.lineTo(this.px(x), this.B); g.stroke();
      if (o.label) { g.setLineDash([]); g.fillStyle = o.color || this.ink(); g.font = `${o.size || 18}px "Avenir Next", Arial`; g.textAlign = o.align || "left"; g.textBaseline = "top"; g.fillText(o.label, this.px(x) + (o.align === "right" ? -6 : 6), this.T + (o.dy || 6)); } }); }
    hline(y, o = {}) { return this.clip((g) => { g.strokeStyle = o.color || this.ink(); g.lineWidth = o.w || 1.5; g.setLineDash(o.dash || [6, 5]); g.beginPath(); g.moveTo(this.L, this.py(y)); g.lineTo(this.R, this.py(y)); g.stroke(); }); }
    dots(xs, ys, o = {}) { return this.clip((g) => { g.fillStyle = o.color || this.ink(); g.globalAlpha = o.alpha ?? 0.8; for (let i = 0; i < xs.length; i++) { g.beginPath(); g.arc(this.px(xs[i]), this.py(ys[i]), o.r || 3, 0, 7); g.fill(); } }); }
    text(x, y, s, o = {}) { const g = this.ctx; g.save(); g.fillStyle = o.color || this.ink(); g.font = `${o.bold ? "700 " : ""}${o.size || 20}px "Avenir Next", Arial`; g.textAlign = o.align || "left"; g.textBaseline = o.base || "middle";
      g.fillText(s, o.px ? x : this.px(x), o.px ? y : this.py(y)); g.restore(); return this; }
    legend(items, o = {}) { const g = this.ctx; g.save(); g.font = `${o.size || 19}px "Avenir Next", Arial`; let x = o.x ?? this.R - 10, y = o.y ?? this.T + 14; g.textAlign = "right"; g.textBaseline = "middle";
      items.forEach(([lab, col]) => { g.fillStyle = this.ink(); g.fillText(lab, x - 34, y); g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 28, y); g.lineTo(x, y); g.stroke(); y += 26; }); g.restore(); return this; }
  }
  V.Plot = Plot;

  /* matrix heatmap; returns a hit-test function (x,y in css px) -> [i,j] */
  V.heatmap = function (canvas, M, o = {}) {
    const w = canvas.clientWidth, h = canvas.clientHeight; canvas.width = w * 2; canvas.height = h * 2;
    const g = canvas.getContext("2d"); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, w, h);
    const n = M.length, pad = o.pad || 4, size = Math.min(w, h) - 2 * pad, cs = size / n, x0 = pad + (w - size - 2 * pad) / 2, y0 = pad;
    const vmin = o.vmin ?? -1, vmax = o.vmax ?? 1, cm = o.cmap || V.cmapDiv;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = M[i][j]; g.fillStyle = isFinite(v) ? cm((v - vmin) / (vmax - vmin)) : "#888"; g.fillRect(x0 + j * cs, y0 + i * cs, cs + 0.5, cs + 0.5); }
    if (o.sel) { g.strokeStyle = "#111"; g.lineWidth = 3; g.strokeRect(x0 + o.sel[1] * cs, y0 + o.sel[0] * cs, cs, cs); g.strokeRect(x0 + o.sel[0] * cs, y0 + o.sel[1] * cs, cs, cs); }
    if (o.groups) { g.strokeStyle = "rgba(0,0,0,.55)"; g.lineWidth = 2; o.groups.forEach((k) => { g.beginPath(); g.moveTo(x0 + k * cs, y0); g.lineTo(x0 + k * cs, y0 + size); g.moveTo(x0, y0 + k * cs); g.lineTo(x0 + size, y0 + k * cs); g.stroke(); }); }
    return (x, y) => { const j = Math.floor((x - x0) / cs), i = Math.floor((y - y0) / cs); return i >= 0 && j >= 0 && i < n && j < n ? [i, j] : null; };
  };

  V.colorbar = function (canvas, o = {}) {
    const w = canvas.clientWidth, h = canvas.clientHeight; canvas.width = w * 2; canvas.height = h * 2;
    const g = canvas.getContext("2d"); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, w, h);
    const cm = o.cmap || V.cmapDiv, bw = 22, top = 12, bot = h - 12;
    for (let y = top; y < bot; y++) { g.fillStyle = cm(1 - (y - top) / (bot - top)); g.fillRect(4, y, bw, 1.5); }
    g.fillStyle = o.dark ? "#c9cfdb" : "#3d4350"; g.font = '18px "Avenir Next", Arial'; g.textBaseline = "middle";
    g.fillText(o.hi ?? "+1", bw + 10, top + 4); g.fillText(o.mid ?? "0", bw + 10, (top + bot) / 2); g.fillText(o.lo ?? "−1", bw + 10, bot - 4);
  };

  /* ======================= head map ======================= */
  // positions are in "topomap" units: unit circle = Fpz/T7/T8/Oz, +y = front
  class Head {
    constructor(canvas, o = {}) { this.c = canvas; this.o = Object.assign({ zoom: 1, cx: 0, cy: 0, dark: false }, o); this.resize(); }
    resize() { const w = this.c.clientWidth, h = this.c.clientHeight; if (this.c.width !== w * 2 || this.c.height !== h * 2) { this.c.width = w * 2; this.c.height = h * 2; } this.g = this.c.getContext("2d"); this.g.setTransform(2, 0, 0, 2, 0, 0);
      this.w = w; this.h = h; this.R = (Math.min(w, h) / 2 - 30) * this.o.zoom; return this; }
    P(p) { return [this.w / 2 + (p[0] - this.o.cx) * this.R, this.h / 2 - (p[1] - this.o.cy) * this.R]; }
    inv(x, y) { return [(x - this.w / 2) / this.R + this.o.cx, -(y - this.h / 2) / this.R + this.o.cy]; }
    clear() { this.g.clearRect(0, 0, this.w, this.h); return this; }
    outline() {
      const g = this.g, [cx, cy] = this.P([0, 0]), R = this.R;
      g.save(); g.strokeStyle = this.o.dark ? "#8b93a5" : "#3d4350"; g.lineWidth = 3; g.fillStyle = this.o.dark ? "#1c1f28" : "#fffdf8";
      g.beginPath(); g.moveTo(cx - 0.1 * R, cy - 0.99 * R); g.lineTo(cx, cy - 1.12 * R); g.lineTo(cx + 0.1 * R, cy - 0.99 * R); g.stroke();
      [-1, 1].forEach((s) => { g.beginPath(); g.ellipse(cx + s * 1.02 * R, cy, 0.07 * R, 0.17 * R, 0, 0, 7); g.fill(); g.stroke(); });
      g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.stroke(); g.restore(); return this;
    }
    // inverse-distance interpolation of values at points, drawn inside the head
    interp(pts, vals, o = {}) {
      const g = this.g, step = o.step || 6, vmin = o.vmin ?? -1, vmax = o.vmax ?? 1, cm = o.cmap || V.cmapDiv, [cx, cy] = this.P([0, 0]);
      g.save(); g.beginPath(); g.arc(cx, cy, this.R, 0, 7); g.clip();
      const P = pts.map((p) => this.P(p)), maxd = (o.reach || 0.35) * this.R;
      for (let y = cy - this.R; y < cy + this.R; y += step) for (let x = cx - this.R; x < cx + this.R; x += step) {
        let sw = 0, sv = 0, near = 1e9;
        for (let k = 0; k < P.length; k++) { if (!isFinite(vals[k])) continue; const d2 = (P[k][0] - x) ** 2 + (P[k][1] - y) ** 2 + 1; near = Math.min(near, d2); const w = 1 / (d2 * d2); sw += w; sv += w * vals[k]; }
        if (Math.sqrt(near) > maxd) continue;
        const a = Math.max(0, 1 - Math.sqrt(near) / maxd);
        g.globalAlpha = Math.min(1, a * 1.8); g.fillStyle = cm((sv / sw - vmin) / (vmax - vmin)); g.fillRect(x, y, step + 0.5, step + 0.5);
      }
      g.restore(); return this;
    }
    dot(p, o = {}) { const g = this.g, [x, y] = this.P(p); g.save(); g.fillStyle = o.color || "#333"; g.strokeStyle = o.stroke || "#fff"; g.lineWidth = o.lw || 2;
      g.beginPath(); if (o.square) g.rect(x - o.r, y - o.r, 2 * o.r, 2 * o.r); else g.arc(x, y, o.r || 6, 0, 7); g.fill(); if (o.stroke !== "none") g.stroke();
      if (o.label) { g.fillStyle = o.lcolor || "#fff"; g.font = `700 ${o.lsize || 14}px "Avenir Next", Arial`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(o.label, x, y + 0.5); }
      g.restore(); return [x, y]; }
    seg(a, b, o = {}) { const g = this.g, A = this.P(a), B = this.P(b); g.save(); g.strokeStyle = o.color || "#333"; g.globalAlpha = o.alpha ?? 1; g.lineWidth = o.w || 3; g.setLineDash(o.dash || []); g.beginPath(); g.moveTo(...A); g.lineTo(...B); g.stroke(); g.restore(); }
    label(p, s, o = {}) { const g = this.g, [x, y] = this.P(p); g.save(); g.fillStyle = o.color || "#6b7280"; g.font = `${o.size || 13}px "Avenir Next", Arial`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(s, x, y + (o.dy || 0)); g.restore(); }
  }
  V.Head = Head;

  /* ======================= DSP ======================= */
  V.mean = (x) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i]; return s / x.length; };
  V.std = (x) => { const m = V.mean(x); let s = 0; for (let i = 0; i < x.length; i++) s += (x[i] - m) ** 2; return Math.sqrt(s / (x.length - 1)); };
  V.median = (x) => { const a = Float64Array.from(x).sort(), n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; };
  V.corr = (a, b) => { const ma = V.mean(a), mb = V.mean(b); let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < a.length; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; } return sab / Math.sqrt(saa * sbb); };
  V.demean = (x) => { const m = V.mean(x); return Float64Array.from(x, (v) => v - m); };

  function fft(re, im, inv) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = ((inv ? 2 : -2) * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
      for (let i = 0; i < n; i += len) { let cr = 1, ci = 0;
        for (let j = 0; j < len / 2; j++) { const ar = re[i + j], ai = im[i + j], br = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci, bi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr;
          re[i + j] = ar + br; im[i + j] = ai + bi; re[i + j + len / 2] = ar - br; im[i + j + len / 2] = ai - bi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
    }
    if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }
  V.fft = fft;

  /* zero-phase band-pass via FFT with raised-cosine transition bands (teaching filter; mirrors MNE's FIR behaviour qualitatively) */
  V.bandpass = function (x, fs, lo, hi, o = {}) {
    const n = x.length, padN = Math.min(n, Math.round(fs * 60)), m = V.mean(x);
    let N = 1; while (N < n + 2 * padN) N <<= 1;
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < n; i++) re[padN + i] = x[i] - m;
    for (let i = 0; i < padN; i++) { re[padN - 1 - i] = re[padN + Math.min(i + 1, n - 1)]; re[padN + n + i] = re[padN + n - 2 - Math.min(i, n - 2)]; } // mirror
    fft(re, im);
    const tlo = o.tlo ?? Math.max(lo * 0.5, 0.005), thi = o.thi ?? Math.max(hi * 0.25, 0.05);
    for (let k = 0; k < N; k++) {
      const f = (Math.min(k, N - k) * fs) / N; let gn = 1;
      if (lo > 0) { if (f < lo - tlo / 2) gn = 0; else if (f < lo + tlo / 2) gn *= 0.5 - 0.5 * Math.cos((Math.PI * (f - lo + tlo / 2)) / tlo); }
      if (hi && hi < fs / 2) { if (f > hi + thi / 2) gn = 0; else if (f > hi - thi / 2) gn *= 0.5 + 0.5 * Math.cos((Math.PI * (f - hi + thi / 2)) / thi); }
      re[k] *= gn; im[k] *= gn;
    }
    fft(re, im, true);
    const out = new Float64Array(n); for (let i = 0; i < n; i++) out[i] = re[padN + i] + (lo > 0 ? 0 : m);
    return out;
  };

  V.welch = function (x, fs, seg) {
    seg = seg || 512; const step = seg / 2, win = new Float64Array(seg); let wss = 0;
    for (let i = 0; i < seg; i++) { win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (seg - 1)); wss += win[i] ** 2; }
    const P = new Float64Array(seg / 2 + 1); let cnt = 0;
    for (let s = 0; s + seg <= x.length; s += step) {
      const re = new Float64Array(seg), im = new Float64Array(seg); let m = 0; for (let i = 0; i < seg; i++) m += x[s + i]; m /= seg;
      for (let i = 0; i < seg; i++) re[i] = (x[s + i] - m) * win[i];
      fft(re, im); for (let k = 0; k <= seg / 2; k++) P[k] += (re[k] ** 2 + im[k] ** 2) / (fs * wss) * (k && k < seg / 2 ? 2 : 1); cnt++;
    }
    const f = Float64Array.from({ length: seg / 2 + 1 }, (_, k) => (k * fs) / seg);
    for (let k = 0; k < P.length; k++) P[k] /= cnt;
    return { f, p: P };
  };

  /* small dense linear algebra */
  function solve(A, b) { // Gauss-Jordan, A n×n (array of arrays), returns x and inverse
    const n = A.length, M = A.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)), b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]]; const d = M[c][c] || 1e-12;
      for (let k = c; k <= 2 * n; k++) M[c][k] /= d;
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; if (f) for (let k = c; k <= 2 * n; k++) M[r][k] -= f * M[c][k]; }
    }
    return { x: M.map((r) => r[2 * n]), inv: M.map((r) => r.slice(n, 2 * n)) };
  }
  V.solve = solve;

  /* OLS: X is array of columns (each Float64Array length n). Returns beta, se, t, resid, fit */
  V.ols = function (X, y) {
    const p = X.length, n = y.length, XtX = Array.from({ length: p }, () => new Array(p).fill(0)), Xty = new Array(p).fill(0);
    for (let a = 0; a < p; a++) { const xa = X[a]; for (let i = 0; i < n; i++) Xty[a] += xa[i] * y[i];
      for (let b = a; b < p; b++) { const xb = X[b]; let s = 0; for (let i = 0; i < n; i++) s += xa[i] * xb[i]; XtX[a][b] = XtX[b][a] = s; } }
    const { x: beta, inv } = solve(XtX, Xty);
    const fit = new Float64Array(n); for (let a = 0; a < p; a++) for (let i = 0; i < n; i++) fit[i] += beta[a] * X[a][i];
    const resid = Float64Array.from(y, (v, i) => v - fit[i]); let rss = 0; for (let i = 0; i < n; i++) rss += resid[i] ** 2;
    const s2 = rss / (n - p), se = inv.map((r, i) => Math.sqrt(Math.max(r[i] * s2, 0)));
    return { beta, se, t: beta.map((b, i) => b / se[i]), resid, fit, inv, s2 };
  };
  V.contrast = (res, c) => { let e = 0, v = 0; for (let i = 0; i < c.length; i++) { e += c[i] * res.beta[i]; for (let j = 0; j < c.length; j++) v += c[i] * c[j] * res.inv[i][j]; } return { effect: e, t: e / Math.sqrt(v * res.s2) }; };

  /* AR(p) by Yule-Walker (Levinson-Durbin) */
  V.arFit = function (x, p) {
    const n = x.length, m = V.mean(x), r = new Float64Array(p + 1);
    for (let k = 0; k <= p; k++) { let s = 0; for (let i = k; i < n; i++) s += (x[i] - m) * (x[i - k] - m); r[k] = s / n; }
    let a = new Float64Array(p + 1), e = r[0]; a[0] = 1;
    for (let k = 1; k <= p; k++) { let acc = r[k]; for (let j = 1; j < k; j++) acc -= a[j] * r[k - j]; const kk = acc / e; const na = a.slice(); na[k] = kk; for (let j = 1; j < k; j++) na[j] = a[j] - kk * a[k - j]; a = na; e *= 1 - kk * kk; }
    return Array.from(a.slice(1)); // x[t] ≈ Σ a_k x[t-k]
  };
  V.arWhiten = (x, a) => { const p = a.length, out = new Float64Array(x.length - p); for (let t = p; t < x.length; t++) { let v = x[t]; for (let k = 1; k <= p; k++) v -= a[k - 1] * x[t - k]; out[t - p] = v; } return out; };

  /* TDDR — temporal derivative distribution repair (Fishburn et al. 2019), ported from MNE's _TDDR.
     The 3rd-order Butterworth low-pass at 0.5 Hz is replaced by a zero-phase FFT low-pass. */
  V.tddr = function (x, fs) {
    const n = x.length, m = V.mean(x), sig = Float64Array.from(x, (v) => v - m);
    const low = V.bandpass(sig, fs, 0, 0.5), high = Float64Array.from(sig, (v, i) => v - low[i]);
    const d = new Float64Array(n - 1); for (let i = 0; i < n - 1; i++) d[i] = low[i + 1] - low[i];
    let w = new Float64Array(n - 1).fill(1), mu = Infinity;
    for (let it = 0; it < 50; it++) {
      const mu0 = mu; let sw = 0, swd = 0; for (let i = 0; i < d.length; i++) { sw += w[i]; swd += w[i] * d[i]; } mu = swd / sw;
      const dev = Float64Array.from(d, (v) => Math.abs(v - mu)), sigma = 1.4826 * V.median(dev);
      for (let i = 0; i < d.length; i++) { const r = dev[i] / (sigma * 4.685); w[i] = r < 1 ? (1 - r * r) ** 2 : 0; }
      if (Math.abs(mu - mu0) < 1.5e-8 * Math.max(Math.abs(mu), Math.abs(mu0))) break;
    }
    const out = new Float64Array(n); let acc = 0; out[0] = 0; for (let i = 1; i < n; i++) { acc += w[i - 1] * (d[i - 1] - mu); out[i] = acc; }
    const mo = V.mean(out); for (let i = 0; i < n; i++) out[i] = out[i] - mo + high[i] + m;
    return out;
  };

  /* Spline-style correction (after Scholkmann et al. 2010), simplified for teaching:
     1) flag samples whose moving std exceeds thr × median moving std; 2) in each flagged segment subtract a smooth
     trend (moving average ≈ smoothing spline); 3) shift later data so the segments join without a step. */
  V.splineCorrect = function (x, fs, o = {}) {
    const n = x.length, win = Math.max(3, Math.round((o.win || 2) * fs)), thr = o.thr || 4;
    const msd = new Float64Array(n);
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - win), b = Math.min(n, i + win); let s = 0, s2 = 0; for (let k = a; k < b; k++) { s += x[k]; s2 += x[k] * x[k]; } const c = b - a; msd[i] = Math.sqrt(Math.max(0, s2 / c - (s / c) ** 2)); }
    const med = V.median(msd), bad = Uint8Array.from(msd, (v) => (v > thr * med ? 1 : 0));
    const y = Float64Array.from(x), segs = [];
    for (let i = 0; i < n; ) { if (!bad[i]) { i++; continue; } let j = i; while (j < n && bad[j]) j++; segs.push([i, j]); i = j; }
    const sm = Math.max(3, Math.round(1.5 * fs));
    segs.forEach(([a, b]) => {
      const trend = new Float64Array(b - a);
      for (let i = a; i < b; i++) { let s = 0, c = 0; for (let k = Math.max(a, i - sm); k < Math.min(b, i + sm); k++) { s += x[k]; c++; } trend[i - a] = s / c; }
      for (let i = a; i < b; i++) y[i] = x[i] - trend[i - a];
    });
    // remove steps at segment borders
    for (let s = 0; s < segs.length; s++) {
      const [a, b] = segs[s], pre = a > 0 ? y[a - 1] : y[a];
      const preM = V.mean(y.subarray(Math.max(0, a - sm), Math.max(1, a))), inM = V.mean(y.subarray(a, Math.max(a + 1, Math.min(b, a + sm))));
      const off1 = preM - inM; for (let i = a; i < b; i++) y[i] += off1;
      if (b < n) { const endM = V.mean(y.subarray(Math.max(a, b - sm), b)), postM = V.mean(y.subarray(b, Math.min(n, b + sm))); const off2 = endM - postM; for (let i = b; i < n; i++) y[i] += off2; }
      void pre;
    }
    return { y, segs };
  };

  /* canonical double-gamma HRF (SPM-like) with adjustable peak */
  function gammaFn(z) { // Lanczos
    const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gammaFn(1 - z)); z -= 1; let x = c[0]; for (let i = 1; i < g + 2; i++) x += c[i] / (z + i); const t = z + g + 0.5; return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
  }
  V.hrf = function (t, peak = 5, under = 15, ratio = 6) {
    if (t <= 0) return 0; const a1 = peak + 1, a2 = under + 1;
    return Math.pow(t, a1 - 1) * Math.exp(-t) / gammaFn(a1) - Math.pow(t, a2 - 1) * Math.exp(-t) / gammaFn(a2) / ratio;
  };
  V.convolveBoxcar = function (n, fs, onsets, dur, peak = 5) {
    const box = new Float64Array(n); onsets.forEach((o) => { const a = Math.round(o * fs), b = Math.round((o + dur) * fs); for (let i = Math.max(0, a); i < Math.min(n, b); i++) box[i] = 1; });
    const L = Math.round(32 * fs), h = Float64Array.from({ length: L }, (_, i) => V.hrf(i / fs, peak)); let hs = 0; h.forEach((v) => (hs += v));
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) if (box[i]) for (let k = 0; k < L && i + k < n; k++) out[i + k] += h[k] / hs;
    return out;
  };

  /* ======================= graphs ======================= */
  V.thresholdDensity = function (C, density) { // C: |weights| n×n; keep the strongest edges so that #edges = density × n(n-1)/2
    const n = C.length, e = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) e.push([C[i][j], i, j]);
    e.sort((a, b) => b[0] - a[0]); const m = Math.round(density * e.length), A = Array.from({ length: n }, () => new Uint8Array(n));
    for (let k = 0; k < m; k++) { const [, i, j] = e[k]; A[i][j] = A[j][i] = 1; }
    return A;
  };
  V.nbrs = (A) => A.map((r) => { const o = []; r.forEach((v, j) => v && o.push(j)); return o; });
  V.graphMetrics = function (A) {
    const n = A.length, N = V.nbrs(A), deg = N.map((x) => x.length);
    const clust = N.map((nb, i) => { const k = nb.length; if (k < 2) return 0; let t = 0; for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) if (A[nb[a]][nb[b]]) t++; return (2 * t) / (k * (k - 1)); });
    // BFS distances + Brandes betweenness
    let effSum = 0, Lsum = 0, Lcnt = 0; const bc = new Float64Array(n);
    for (let s = 0; s < n; s++) {
      const S = [], P = Array.from({ length: n }, () => []), sigma = new Float64Array(n), d = new Int32Array(n).fill(-1); sigma[s] = 1; d[s] = 0; const Q = [s];
      while (Q.length) { const v = Q.shift(); S.push(v); for (const w of N[v]) { if (d[w] < 0) { d[w] = d[v] + 1; Q.push(w); } if (d[w] === d[v] + 1) { sigma[w] += sigma[v]; P[w].push(v); } } }
      for (let t = 0; t < n; t++) if (t !== s && d[t] > 0) { effSum += 1 / d[t]; Lsum += d[t]; Lcnt++; }
      const delta = new Float64Array(n); while (S.length) { const w = S.pop(); for (const v of P[w]) delta[v] += (sigma[v] / sigma[w]) * (1 + delta[w]); if (w !== s) bc[w] += delta[w]; }
    }
    const norm = n > 2 ? 1 / ((n - 1) * (n - 2)) : 1; // undirected: each pair counted twice → divide by (n-1)(n-2)
    const comm = V.louvain(A), Q = V.modularity(A, comm);
    return { deg, clust, C: V.mean(clust), E: effSum / (n * (n - 1)), L: Lcnt ? Lsum / Lcnt : Infinity, bc: Array.from(bc, (v) => v * norm), comm, Q, m: deg.reduce((a, b) => a + b, 0) / 2 };
  };
  V.modularity = function (A, c) {
    const n = A.length, k = A.map((r) => r.reduce((a, b) => a + b, 0)), m2 = k.reduce((a, b) => a + b, 0); if (!m2) return 0; let q = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (c[i] === c[j]) q += A[i][j] - (k[i] * k[j]) / m2;
    return q / m2;
  };
  V.louvain = function (A) { // single-level local moving (good enough for ≤ 60 nodes), deterministic order
    const n = A.length, k = A.map((r) => r.reduce((a, b) => a + b, 0)), m2 = k.reduce((a, b) => a + b, 0); const c = Array.from({ length: n }, (_, i) => i);
    if (!m2) return c; const tot = k.slice();
    for (let pass = 0, moved = true; moved && pass < 20; pass++) { moved = false;
      for (let i = 0; i < n; i++) { const ci = c[i]; tot[ci] -= k[i]; const links = {}; for (let j = 0; j < n; j++) if (A[i][j] && j !== i) links[c[j]] = (links[c[j]] || 0) + 1;
        let best = ci, gain = (links[ci] || 0) - (tot[ci] * k[i]) / m2;
        for (const cc in links) { const g = links[cc] - (tot[cc] * k[i]) / m2; if (g > gain + 1e-12) { gain = g; best = +cc; } }
        c[i] = best; tot[best] += k[i]; if (best !== ci) moved = true; } }
    const map = {}; let id = 0; return c.map((x) => (map[x] ??= id++));
  };
  V.randomGraph = function (n, m, seed = 1) { let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const A = Array.from({ length: n }, () => new Uint8Array(n)); let e = 0; while (e < m) { const i = Math.floor(rnd() * n), j = Math.floor(rnd() * n); if (i !== j && !A[i][j]) { A[i][j] = A[j][i] = 1; e++; } } return A; };

  /* misc */
  V.debounce = (fn, ms = 30) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  V.raf = (fn) => { let q = false; return (...a) => { if (q) return; q = true; requestAnimationFrame(() => { q = false; fn(...a); }); }; };
  V.download = (name, text) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  V.rng = (seed = 7) => { let s = seed >>> 0 || 1; const u = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); u.n = () => { const a = u() || 1e-9, b = u(); return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * b); }; return u; };
  // bind a range input to an <output> next to it, call fn on input
  V.bind = (root, sel, fn, fmt) => { const el = root.querySelector(sel); const out = el.parentElement.querySelector("output"); const upd = () => { if (out) out.textContent = fmt ? fmt(+el.value) : el.value; fn && fn(+el.value); }; el.addEventListener("input", upd); if (out) out.textContent = fmt ? fmt(+el.value) : el.value; return el; };
})();
/* pointer position in stage (unscaled) pixels relative to an element */
V.local = (e, el) => { const r = el.getBoundingClientRect(), s = (window.Deck && Deck.scale) || 1; return [(e.clientX - r.left) / s, (e.clientY - r.top) / s]; };
