/* Step-by-step canvas animations made for the Session 1 slides.
   <div data-widget="anim" data-scene="nvc|montage|capfit|optim|lsl" style="height:…px"></div>
   Controls: play/pause, previous/next step, scrub, "pause at each step". */
(function () {
  const HBO = "#d1343e", HBR = "#2563b8", AMB = "#d98a04", INK = "#16181d", MUT = "#6b7280", OK = "#23864a", BAD = "#c62f38", LINE = "#d9d2c3";
  const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const sm = (a, b, t) => { const x = cl((t - a) / (b - a)); return x * x * (3 - 2 * x); };
  const lerp = (a, b, k) => a + (b - a) * k;
  const F = (px, w = 500) => `${w} ${px}px "Avenir Next", "Segoe UI", Arial`;
  const MONO = (px) => `600 ${px}px "SF Mono", Menlo, monospace`;
  const hash = (i) => { const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
  const txt = (g, s, x, y, o = {}) => { g.font = o.font || F(o.size || 20, o.w || 500); g.fillStyle = o.color || INK; g.textAlign = o.align || "left"; g.textBaseline = o.base || "alphabetic"; g.globalAlpha = o.alpha ?? 1; g.fillText(s, x, y); g.globalAlpha = 1; g.textAlign = "left"; g.textBaseline = "alphabetic"; };
  const rr = (g, x, y, w, h, r, fill, stroke, lw = 2) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
  const dot = (g, x, y, r, fill, stroke, lw = 2) => { g.beginPath(); g.arc(x, y, r, 0, 7); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
  const line = (g, x1, y1, x2, y2, col, w = 2, dash = []) => { g.beginPath(); g.setLineDash(dash); g.moveTo(x1, y1); g.lineTo(x2, y2); g.strokeStyle = col; g.lineWidth = w; g.stroke(); g.setLineDash([]); };
  const arrow = (g, x1, y1, x2, y2, col, w = 3) => { line(g, x1, y1, x2, y2, col, w); const a = Math.atan2(y2 - y1, x2 - x1), L = 12 + w * 2; g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - L * Math.cos(a - 0.4), y2 - L * Math.sin(a - 0.4)); g.lineTo(x2 - L * Math.cos(a + 0.4), y2 - L * Math.sin(a + 0.4)); g.closePath(); g.fillStyle = col; g.fill(); };
  const pill = (g, s, x, y, bg, fg = "#fff", size = 18) => { g.font = F(size, 700); const w = g.measureText(s).width + 24; rr(g, x, y - size - 6, w, size + 14, (size + 14) / 2, bg); txt(g, s, x + 12, y + 1, { size, w: 700, color: fg }); return w; };
  // top-view head on the unit circle (front = up)
  const headFrame = (g, cx, cy, R, alpha = 1) => { g.globalAlpha = alpha; g.beginPath(); g.moveTo(cx - R * 0.12, cy - R * 0.99); g.lineTo(cx, cy - R * 1.13); g.lineTo(cx + R * 0.12, cy - R * 0.99); g.strokeStyle = "#3d4350"; g.lineWidth = 2.5; g.stroke();
    [[-1, 0], [1, 0]].forEach(([s]) => { g.beginPath(); g.ellipse(cx + s * R * 1.03, cy, R * 0.06, R * 0.16, 0, 0, 7); g.stroke(); }); dot(g, cx, cy, R, "#fffdf8", "#3d4350", 2.5); g.globalAlpha = 1; };

  /* canonical HRF response to a 10 s block starting at 2 s (normalised) */
  const RESP = (() => { const dt = 0.05, n = Math.round(28 / dt), lg = (a, s) => (a - 1) * Math.log(s) - s, G6 = Math.log(120), G16 = Math.log(1.307674368e12);
    const h = Array.from({ length: n }, (_, i) => { const s = i * dt; return s <= 0 ? 0 : Math.exp(lg(6, s) - G6) - Math.exp(lg(16, s) - G16) / 6; });
    const y = new Float64Array(n); for (let i = 0; i < n; i++) { const t = i * dt; let v = 0; for (let j = 0; j < n; j++) { const u = j * dt; if (u >= 2 && u <= 12 && u <= t) v += h[Math.round((t - u) / dt)] * dt; } y[i] = v; }
    const m = Math.max(...y); const cum = new Float64Array(n); for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + (y[i] / m) * dt;
    return { dt, y: Array.from(y, (v) => v / m), cum, at(t) { return this.y[cl(Math.round(t / dt), 0, n - 1)]; }, cumAt(t) { return this.cum[cl(Math.round(t / dt), 0, n - 1)]; } }; })();

  const SCENES = {};

  /* ---------- 1. neurovascular coupling ---------- */
  SCENES.nvc = { dur: 27, steps: [[0, "Rest: steady blood flow, steady oxygen"], [2, "Task starts: neurons fire within milliseconds"], [4, "Active neurons and astrocytes signal nearby arterioles to dilate"],
    [6.5, "Blood flow rises far more than oxygen use: HbO ↑, HbR ↓ (each brief burst peaks ~5–7 s later)"], [12, "Task ends: neurons go quiet, but the blood response lags behind"], [16, "Back to baseline only after ~15–20 s, sometimes with an undershoot"]],
    draw(g, w, h, t) { const L = w * 0.46, r = RESP.at(t), act = t >= 2 && t <= 12;
      // tissue panel
      rr(g, 12, 12, L - 24, h - 24, 16, "#f6e3e6", LINE); txt(g, "cortex (grey matter)", 30, 44, { size: 18, color: MUT, w: 600 });
      const nx = L * 0.32, ny = h * 0.34;
      // dendrites + axon
      g.strokeStyle = "#7a5a99"; g.lineWidth = 4; [[-70, -50], [-80, 10], [-30, -80], [40, -75], [75, -30]].forEach(([dx, dy]) => { g.beginPath(); g.moveTo(nx, ny); g.quadraticCurveTo(nx + dx * 0.4, ny + dy * 0.7, nx + dx, ny + dy); g.stroke(); });
      g.beginPath(); g.moveTo(nx, ny); g.bezierCurveTo(nx + 60, ny + 40, nx + 120, ny + 20, L * 0.78, ny + 60); g.stroke();
      const flash = act ? 0.5 + 0.5 * Math.sin(t * 22) : 0;
      if (act) { g.save(); g.shadowColor = "#ffd23f"; g.shadowBlur = 30 * flash; dot(g, nx, ny, 30, `rgba(255,210,63,${0.35 + 0.4 * flash})`); g.restore();
        for (let k = 0; k < 4; k++) { const p = ((t * 1.7 + k / 4) % 1); const bx = lerp(nx, L * 0.78, p), by = lerp(ny, ny + 60, p) + Math.sin(p * 3) * 18 - 10; dot(g, bx, by, 5, "#f2b705"); } }
      dot(g, nx, ny, 24, "#9b7bbf", "#5a3f7a", 3); txt(g, "neuron", nx, ny + 52, { size: 18, align: "center", color: "#5a3f7a", w: 600 });
      // vessel
      const vy = h * 0.72, base = 22, rad = base * (1 + 0.5 * cl(r, -0.2, 1)), x0 = 30, x1 = L - 30;
      g.fillStyle = "#f9d7d9"; g.strokeStyle = "#b5545c"; g.lineWidth = 3; g.beginPath(); g.roundRect(x0, vy - rad, x1 - x0, 2 * rad, rad); g.fill(); g.stroke();
      txt(g, "arteriole", x0 + 6, vy + rad + 28, { size: 18, color: "#8d3a41", w: 600 });
      const shift = t * 0.035 + 0.11 * RESP.cumAt(t);
      for (let i = 0; i < 46; i++) { const p = (i / 46 + shift) % 1, oxy = hash(i) < 0.55 + 0.4 * cl(r, 0, 1); dot(g, lerp(x0 + 10, x1 - 10, p), vy + (hash(i + 99) - 0.5) * rad * 1.5, 7, oxy ? HBO : HBR); }
      if (t >= 4 && t < 16) { g.globalAlpha = sm(4, 5, t) * (1 - sm(14, 16, t)); arrow(g, nx + 10, ny + 40, nx + 30, vy - rad - 10, AMB, 3); txt(g, "dilate!", nx + 44, (ny + vy) / 2 + 10, { size: 20, w: 700, color: AMB }); g.globalAlpha = 1; }
      txt(g, "● HbO   ", x1 - 210, 44, { size: 18, color: HBO, w: 700 }); txt(g, "● HbR", x1 - 110, 44, { size: 18, color: HBR, w: 700 });
      // plot panel
      const px0 = L + 70, px1 = w - 24, py0 = 40, py1 = h - 70, X = (s) => lerp(px0, px1, s / 27), Y = (v) => lerp(py1, py0, (v + 0.45) / 1.6);
      g.fillStyle = "rgba(217,138,4,.16)"; g.fillRect(X(2), py0, X(12) - X(2), py1 - py0); txt(g, "task", X(7), py0 + 24, { size: 18, align: "center", color: AMB, w: 700 });
      line(g, px0, Y(0), px1, Y(0), LINE, 2); line(g, px0, py0, px0, py1, "#3d4350", 2); line(g, px0, py1, px1, py1, "#3d4350", 2);
      for (let s = 0; s <= 25; s += 5) txt(g, String(s), X(s), py1 + 26, { size: 17, align: "center", color: MUT });
      txt(g, "time (s)", (px0 + px1) / 2, py1 + 54, { size: 18, align: "center", color: MUT }); g.save(); g.translate(px0 - 40, (py0 + py1) / 2); g.rotate(-Math.PI / 2); txt(g, "Δ concentration", 0, 0, { size: 18, align: "center", color: MUT }); g.restore();
      [[HBO, 1, 0], [HBR, -0.32, 0.6]].forEach(([c, a, lag]) => { g.beginPath(); for (let s = 0; s <= t; s += 0.1) { const v = a * RESP.at(Math.max(0, s - lag)); s === 0 ? g.moveTo(X(s), Y(v)) : g.lineTo(X(s), Y(v)); } g.strokeStyle = c; g.lineWidth = 4; g.stroke(); });
      line(g, X(t), py0, X(t), py1, INK, 1.5, [5, 5]);
      if (t > 8.5) { g.globalAlpha = sm(8.5, 9.5, t); const pk = RESP.y.indexOf(Math.max(...RESP.y)) * RESP.dt; dot(g, X(pk), Y(1), 7, HBO); txt(g, `peak ≈ ${(pk - 2).toFixed(0)} s after onset (10 s block)`, X(pk) + 14, Y(1) - 10, { size: 19, w: 700 }); g.globalAlpha = 1; }
      txt(g, "HbO", X(Math.min(t, 26)) + 8, Y(RESP.at(t)) - 8, { size: 18, w: 700, color: HBO }); txt(g, "HbR", X(Math.min(t, 26)) + 8, Y(-0.32 * RESP.at(Math.max(0, t - 0.6))) + 24, { size: 18, w: 700, color: HBR }); } };

  /* ---------- 2. montage design ---------- */
  const MOT = { S: ["C1", "FC3", "CP3", "C5", "C2", "FC4", "CP4", "C6"], D: ["FC1", "CP1", "C3", "FC5", "FC2", "CP2", "C4", "FC6"] };
  SCENES.montage = { dur: 21, steps: [[0, "Start from the question: which region? Here, hand motor cortex"], [4, "fOLD: pick 10-10 positions that see the precentral gyrus"], [8, "Place sources (red) and detectors (blue) ~30 mm apart"],
    [12, "Every source–detector pair in range becomes a channel"], [16, "Add a short channel (~8 mm) at every source for scalp signals"]],
    draw(g, w, h, t) { const P = window.POS1010, R = Math.min(h * 0.43, w * 0.3), cx = w * 0.36, cy = h * 0.53, X = (n) => [cx + P.xy[n][0] * R, cy - P.xy[n][1] * R];
      const d3 = (a, b) => Math.hypot(...[0, 1, 2].map((k) => P.mm[a][k] - P.mm[b][k]));
      headFrame(g, cx, cy, R);
      // ROI blobs
      [["C3"], ["C4"]].forEach(([n]) => { const [x, y] = X(n), gr = g.createRadialGradient(x, y, 0, x, y, R * 0.32); gr.addColorStop(0, `rgba(217,138,4,${0.45 * (1 - 0.5 * sm(8, 10, t))})`); gr.addColorStop(1, "rgba(217,138,4,0)"); g.fillStyle = gr; g.beginPath(); g.arc(x, y, R * 0.32, 0, 7); g.fill(); });
      if (t < 5) txt(g, "hand area", X("C3")[0], X("C3")[1] - R * 0.24, { size: 20, align: "center", w: 700, color: "#9a6100", alpha: sm(0.5, 1.5, t) * (1 - sm(4, 5, t)) });
      // 10-10 grid
      const used = new Set([...MOT.S, ...MOT.D]), ga = sm(4, 5, t);
      Object.keys(P.xy).filter((n) => Math.hypot(...P.xy[n]) < 1.05).forEach((n) => { const [x, y] = X(n); if (used.has(n) && t >= 4 && t < 9) { const pul = 0.5 + 0.5 * Math.sin(t * 6); dot(g, x, y, 9 + 4 * pul, null, AMB, 3); }
        dot(g, x, y, 4, `rgba(150,140,125,${ga})`); if (used.has(n) && t >= 4 && t < 9) txt(g, n, x, y - 16, { size: 14, align: "center", w: 700, alpha: ga, color: "#9a6100" }); });
      // channels
      const pairs = []; MOT.S.forEach((s, i) => MOT.D.forEach((d, j) => { const L = d3(s, d); if (L >= 20 && L <= 45) pairs.push([s, d, L]); }));
      pairs.forEach(([s, d], k) => { const p = sm(12 + k * 0.12, 12.6 + k * 0.12, t); if (p <= 0) return; const [x1, y1] = X(s), [x2, y2] = X(d); line(g, x1, y1, lerp(x1, x2, p), lerp(y1, y2, p), "#3d4350", 5); });
      if (t > 14.5) { const [s, d, L] = pairs[0], [x1, y1] = X(s), [x2, y2] = X(d); const a = sm(14.5, 15.2, t), mx = (x1 + x2) / 2, my = (y1 + y2) / 2; g.globalAlpha = a; line(g, mx, my, mx + 10, my - 70, INK, 1.5); g.globalAlpha = 1; pill(g, `${L.toFixed(0)} mm on a template head`, mx - 20, my - 72, INK, "#fff", 16); }
      MOT.S.forEach((n, i) => { const p = sm(8 + i * 0.25, 8.4 + i * 0.25, t); if (!p) return; const [x, y] = X(n); dot(g, x, y, 15 * p, HBO, "#fff", 2); if (p > 0.9) txt(g, "S" + (i + 1), x, y + 5, { size: 12, align: "center", w: 700, color: "#fff" });
        const q = sm(16 + i * 0.2, 16.5 + i * 0.2, t); if (q) dot(g, x, y, 22, null, INK, 3 * q); });
      MOT.D.forEach((n, i) => { const p = sm(10 + i * 0.25, 10.4 + i * 0.25, t); if (!p) return; const [x, y] = X(n), s = 14 * p; g.fillStyle = HBR; g.fillRect(x - s, y - s, 2 * s, 2 * s); if (p > 0.9) txt(g, "D" + (i + 1), x, y + 5, { size: 12, align: "center", w: 700, color: "#fff" }); });
      // side panel
      const sx = w * 0.7, nS = MOT.S.filter((_, i) => t >= 8.4 + i * 0.25).length, nD = MOT.D.filter((_, i) => t >= 10.4 + i * 0.25).length, nC = pairs.filter((_, k) => t >= 12.6 + k * 0.12).length, nSh = MOT.S.filter((_, i) => t >= 16.5 + i * 0.2).length;
      [["sources", nS, HBO], ["detectors", nD, HBR], ["long channels", nC, "#3d4350"], ["short channels", nSh, INK]].forEach(([l, v, c], k) => { const y = h * 0.2 + k * h * 0.17; txt(g, String(v), sx, y + 40, { font: `700 64px "Iowan Old Style", Palatino, serif`, color: c }); txt(g, l, sx + 90, y + 30, { size: 22, color: MUT }); });
      if (t > 17) txt(g, "→ try it yourself on the next slide", sx, h * 0.92, { size: 20, w: 600, color: AMB, alpha: sm(17, 18, t) }); } };

  /* ---------- 3. measuring Cz, fitting the cap, parting hair ---------- */
  SCENES.capfit = { dur: 25, steps: [[0, "Find the nasion (top of the nose) and the inion (bump at the back of the skull)"], [3, "Measure nasion → inion over the top of the head"], [6, "Mark 50 %: Cz lies on this line"],
    [8, "Measure ear to ear (preauricular points); mark 50 %"], [11, "Cz is where the two marks cross"], [13, "Cap on: Cz hole over the mark, symmetric, Fpz 10 % above the nasion"],
    [17, "Under every grommet: part the hair with a blunt tool"], [20, "Lower the optode until it touches skin: light gets in"]],
    draw(g, w, h, t) { const R = Math.min(h * 0.38, w * 0.24), cx = w * 0.3, cy = h * 0.5, NI = 36, LR = 35;
      headFrame(g, cx, cy, R);
      const pts = [[0, -1, "nasion"], [0, 1, "inion"]]; pts.forEach(([x, y, l]) => { const pul = t < 3 ? 0.5 + 0.5 * Math.sin(t * 6) : 0; dot(g, cx + x * R, cy + y * R * 0.97, 7 + 4 * pul, HBO); txt(g, l, cx + 14, cy + y * R * 0.97 + (y < 0 ? 26 : -12), { size: 18, w: 700, color: HBO, alpha: 1 - sm(13, 14, t) }); });
      [[-1, "LPA"], [1, "RPA"]].forEach(([x, l]) => { if (t < 7.5) return; dot(g, cx + x * R * 0.97, cy, 7, HBR); txt(g, l, cx + x * R * 0.97, cy + 44, { size: 18, w: 700, color: HBR, align: "center", alpha: sm(7.5, 8.5, t) }); });
      // tapes
      const tp1 = sm(3, 6, t), tp2 = sm(8.2, 10.8, t);
      if (tp1) { line(g, cx, cy - R * 0.97, cx, cy - R * 0.97 + 2 * R * 0.97 * tp1, "#e9c46a", 12); for (let c = 0; c <= NI * tp1; c += 2) { const y = cy - R * 0.97 + (c / NI) * 2 * R * 0.97; line(g, cx - 6, y, cx + 6, y, "#8a6d1f", c % 10 ? 1 : 2.5); } }
      if (tp2) { line(g, cx - R * 0.97, cy, cx - R * 0.97 + 2 * R * 0.97 * tp2, cy, "#e9c46a", 12); for (let c = 0; c <= LR * tp2; c += 2) { const x = cx - R * 0.97 + (c / LR) * 2 * R * 0.97; line(g, x, cy - 6, x, cy + 6, "#8a6d1f", c % 10 ? 1 : 2.5); } }
      if (t >= 6) { const a = sm(6, 6.6, t); line(g, cx - 26, cy, cx + 26, cy, HBO, 4 * a); txt(g, `${NI / 2} cm`, cx + 34, cy - 14, { size: 19, w: 700, alpha: a * (1 - sm(10.5, 11, t)) }); }
      if (t >= 10.8) { const a = sm(10.8, 11.4, t); line(g, cx, cy - 26, cx, cy + 26, HBR, 4 * a); }
      if (t >= 11) { const a = sm(11, 12, t); dot(g, cx, cy, 16 * a, AMB, "#fff", 3); txt(g, "Cz", cx + 24, cy - 20, { size: 24, w: 800, alpha: a, color: "#9a6100" }); }
      // cap
      if (t >= 13) { const a = sm(13, 15.5, t), off = (1 - a) * -R * 0.7; g.save(); g.globalAlpha = 0.85 * a; g.beginPath(); g.arc(cx, cy + off, R * 0.92, 0, 7); g.fillStyle = "rgba(40,44,54,.18)"; g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
        for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const x = cx + i * R * 0.24, y = cy + off + j * R * 0.24; if (Math.hypot(x - cx, y - cy - off) < R * 0.85) dot(g, x, y, 6, "#fffdf8", INK, 1.5); }
        dot(g, cx, cy + off, 9, AMB, INK, 2); dot(g, cx, cy + off - R * 0.8, 7, INK); g.restore(); if (a > 0.9) txt(g, "Fpz", cx + 14, cy - R * 0.8 + 6, { size: 17, w: 700 }); }
      // readout or hair inset
      const ix = w * 0.58, iw = w - ix - 20, iy = 24, ih = h - 48;
      if (t < 16.5) { const lines = [["nasion → inion", t >= 6 ? `${NI} cm` : "…"], ["Cz from nasion", t >= 6 ? `${NI / 2} cm` : "…"], ["ear → ear", t >= 10.8 ? `${LR} cm` : "…"], ["Cz from each ear", t >= 10.8 ? `${LR / 2} cm` : "…"], ["Fpz above nasion (10 %)", t >= 13 ? `${(NI / 10).toFixed(1)} cm` : "…"]];
        lines.forEach(([l, v], k) => { const y = iy + 50 + k * Math.min(74, (ih - 60) / 5); txt(g, l, ix, y, { size: 21, color: MUT }); txt(g, v, ix + iw - 10, y, { font: MONO(24), align: "right" }); line(g, ix, y + 22, ix + iw - 10, y + 22, LINE, 1.5); }); return; }
      const a0 = sm(16.5, 17.2, t); g.globalAlpha = a0; rr(g, ix, iy, iw, ih, 16, "#fffdf8", LINE); txt(g, "one grommet, side view", ix + 20, iy + 34, { size: 18, w: 600, color: MUT });
      const skin = iy + ih * 0.82, mid = ix + iw / 2, part = sm(17.5, 19.5, t), down = sm(20, 22, t), lit = sm(22, 23.5, t), top = iy + 124, av = skin - top, optH = av * 0.42, gy = top + av * 0.38;
      g.fillStyle = "#f2c9b8"; g.fillRect(ix + 2, skin, iw - 4, iy + ih - skin - 2); txt(g, "scalp", ix + 20, skin + 28, { size: 18, color: "#8d5a49", w: 600 });
      for (let k = 0; k < 26; k++) { const bx = ix + 30 + (k / 25) * (iw - 60), side = bx < mid ? -1 : 1, near = Math.max(0, 1 - Math.abs(bx - mid) / 110), push = side * near * part * 90, hh = av * 0.55;
        g.beginPath(); g.moveTo(bx, skin); g.bezierCurveTo(bx + 8, skin - hh * 0.35, bx + 16 + push * 0.6, skin - hh * 0.7, bx + 24 + push, skin - hh + near * part * hh * 0.25); g.strokeStyle = "#3b2a20"; g.lineWidth = 3; g.stroke(); }
      if (t > 17.2 && t < 20.5) { const tx = mid + Math.sin(t * 5) * 30 * (1 - sm(19.5, 20.2, t)); g.globalAlpha = a0 * (1 - sm(19.8, 20.4, t)); rr(g, tx - 6, gy, 12, skin - gy - 8, 6, "#8b95a5"); txt(g, "blunt tool", tx + 14, gy + 40, { size: 17, w: 600 }); g.globalAlpha = a0; }
      const oy = lerp(top - optH * 0.5, skin - optH, down); rr(g, mid - 60, gy, 120, 18, 6, "#3d4350"); txt(g, "grommet", mid - 70, gy + 14, { size: 17, color: MUT, w: 600, align: "right" });
      g.save(); g.beginPath(); g.rect(ix, top, iw, iy + ih - top); g.clip(); rr(g, mid - 24, oy, 48, optH, 10, HBO, INK, 2); g.restore(); txt(g, "optode", mid + 34, Math.max(top + 20, oy + optH / 2), { size: 18, w: 700 });
      if (lit) { g.save(); g.globalAlpha = lit * 0.6; const gr = g.createRadialGradient(mid, skin, 0, mid, skin, 110); gr.addColorStop(0, "rgba(255,80,80,.9)"); gr.addColorStop(1, "rgba(255,80,80,0)"); g.fillStyle = gr; g.beginPath(); g.rect(ix + 2, skin, iw - 4, iy + ih - skin - 2); g.fill(); g.restore(); }
      const lvl = lerp(0.2, 4.2, lit); rr(g, ix + 20, iy + 54, iw - 40, 26, 13, "#ece7dc"); rr(g, ix + 20, iy + 54, (iw - 40) * cl(lvl / 5), 26, 13, lvl > 3 ? OK : lvl > 0.5 ? AMB : BAD);
      txt(g, `signal level ${lvl.toFixed(1)} mV`, ix + 20, iy + 106, { size: 20, w: 700, color: lvl > 3 ? OK : lvl > 0.5 ? "#9a6100" : BAD }); g.globalAlpha = 1; } };

  /* ---------- 4. Aurora signal optimisation ---------- */
  const CH = [[1, 1], [1, 2], [1, 3], [2, 1], [2, 3], [2, 4], [3, 2], [3, 3], [4, 3], [4, 4], [5, 5], [5, 6], [5, 7], [6, 5], [6, 7], [6, 8], [7, 6], [7, 7], [8, 7], [8, 8]];
  const L0 = CH.map((_, k) => 0.12 + 1.2 * hash(k + 3)), L1 = CH.map((c, k) => (c[1] === 2 ? 0.22 + 0.15 * hash(k) : [4, 13, 17].includes(k) ? 1.2 + 1.3 * hash(k + 7) : 3.6 + 4.5 * hash(k + 11)));
  SCENES.optim = { dur: 18, steps: [[0, "Before optimisation: every source at a default brightness"], [2.5, "Aurora raises each source's brightness and watches its detectors"],
    [10, "Goal: as much light as possible without saturating any detector"], [12, "Then it reports each channel against the thresholds"], [14.5, "Still red? Hair under D2. More light won't fix it: part the hair and re-run"]],
    draw(g, w, h, t) { const top = 132, x0 = 110, x1 = w - 190, y0 = top + 20, y1 = h - 60, Y = (v) => lerp(y1, y0, (Math.log10(v) + 1.3) / (Math.log10(12) + 1.3)), bw = (x1 - x0) / CH.length;
      const prog = (s) => sm(2.5 + (s - 1) * 0.9, 2.5 + s * 0.9, t);
      // sources row
      for (let s = 1; s <= 8; s++) { const x = x0 + (s - 0.5) * ((x1 - x0) / 8), active = t >= 2.5 + (s - 1) * 0.9 && t < 2.5 + s * 0.9, p = prog(s);
        if (active) { g.save(); g.shadowColor = HBO; g.shadowBlur = 25; dot(g, x, 46, 22, HBO); g.restore(); } else dot(g, x, 46, 20, HBO);
        txt(g, "S" + s, x, 52, { size: 16, w: 700, color: "#fff", align: "center" }); rr(g, x - 30, 76, 60, 10, 5, "#ece7dc"); rr(g, x - 30, 76, 60 * (0.25 + 0.75 * p), 10, 5, AMB); }
      txt(g, "brightness", 10, 86, { size: 16, color: MUT });
      // threshold bands
      const showBands = sm(12, 12.8, t);
      [[0.04, 0.5, "rgba(198,47,56,.12)", "critical <0.5 mV"], [0.5, 3, "rgba(217,138,4,.12)", "acceptable"], [3, 12, "rgba(35,134,74,.12)", "excellent >3 mV"]].forEach(([a, b, c, l]) => { g.globalAlpha = showBands; g.fillStyle = c; g.fillRect(x0, Y(b), x1 - x0, Y(a) - Y(b)); txt(g, l.split(" ")[0], x1 + 12, (Y(a) + Y(b)) / 2 + 6, { size: 17, w: 700, color: MUT }); if (l.includes(" ")) txt(g, l.split(" ").slice(1).join(" "), x1 + 12, (Y(a) + Y(b)) / 2 + 28, { size: 15, color: MUT }); g.globalAlpha = 1; });
      line(g, x0, y0, x0, y1, "#3d4350", 2); line(g, x0, y1, x1, y1, "#3d4350", 2);
      [0.1, 0.5, 1, 3, 10].forEach((v) => txt(g, String(v), x0 - 10, Y(v) + 6, { size: 16, align: "right", color: MUT })); g.save(); g.translate(28, (y0 + y1) / 2); g.rotate(-Math.PI / 2); txt(g, "signal level (mV, log)", 0, 0, { size: 17, align: "center", color: MUT }); g.restore();
      CH.forEach(([s, d], k) => { const p = prog(s), v = Math.exp(lerp(Math.log(L0[k]), Math.log(L1[k]), p)), x = x0 + k * bw + bw * 0.18, col = t < 12 ? (p > 0 && p < 1 ? AMB : "#8b95a5") : v > 3 ? OK : v > 0.5 ? AMB : BAD;
        const blink = t >= 14.5 && d === 2 ? 0.4 + 0.6 * Math.abs(Math.sin(t * 5)) : 1; g.globalAlpha = blink; g.fillStyle = col; g.fillRect(x, Y(v), bw * 0.64, y1 - Y(v)); g.globalAlpha = 1;
        txt(g, `${s}-${d}`, x + bw * 0.32, y1 + 22, { size: 13, align: "center", color: d === 2 && t >= 14.5 ? BAD : MUT, w: d === 2 && t >= 14.5 ? 800 : 500 }); });
      if (t >= 10 && t < 12) { g.globalAlpha = sm(10, 10.5, t); line(g, x0, Y(10), x1, Y(10), BAD, 2, [8, 6]); txt(g, "saturation", x0 + 10, Y(10) - 8, { size: 17, w: 700, color: BAD }); g.globalAlpha = 1; }
      if (t >= 12.8) { const c = [0, 0, 0]; CH.forEach((_, k) => c[L1[k] > 3 ? 0 : L1[k] > 0.5 ? 1 : 2]++); let x = x0; [[`${c[0]} excellent`, OK], [`${c[1]} acceptable`, AMB], [`${c[2]} critical`, BAD]].forEach(([s, col]) => { x += pill(g, s, x, top + 4, col, "#fff", 16) + 10; }); } } };

  /* ---------- 5. Lab Streaming Layer ---------- */
  SCENES.lsl = { dur: 22, steps: [[0, "Your stimulus script creates an outlet: a marker stream named \"Trigger\""], [3, "Aurora's Trigger-in looks for a stream with exactly that name"], [6, "At each stimulus onset the script pushes a marker with a timestamp"],
    [9, "Aurora stores the marker at the matching sample of the fNIRS data"], [12, "The two clocks differ; LSL measures the offset and corrects the timestamps"], [16, "LabRecorder can record every stream (markers, fNIRS, EEG…) into one .xdf"],
    [19, "Rules: exact, case-sensitive names · integers 0–255 · same network"]],
    draw(g, w, h, t) { const A = { x: 20, y: 20, w: w * 0.3, h: h * 0.36 }, B = { x: w * 0.6, y: 20, w: w * 0.38, h: h * 0.36 }, C = { x: w * 0.6, y: h * 0.44, w: w * 0.38, h: h * 0.2 };
      const box = (b, title, on, col) => { rr(g, b.x, b.y, b.w, b.h, 16, on ? "#fffdf8" : "#f1ede4", on ? col : LINE, on ? 3 : 2); txt(g, title, b.x + 18, b.y + 34, { size: 21, w: 700, color: on ? INK : MUT }); };
      box(A, "Stimulus PC", true, INK); box(B, "Aurora (NIRSport2)", true, INK); box(C, "LabRecorder", t >= 16, AMB);
      if (t >= 0.5) { g.globalAlpha = sm(0.5, 1.5, t); txt(g, 'StreamOutlet("Trigger")', A.x + 18, A.y + 76, { font: MONO(17), color: "#7048c8" }); pill(g, "Trigger", A.x + 18, A.y + 126, "#7048c8"); g.globalAlpha = 1; }
      if (t >= 3) { g.globalAlpha = sm(3, 3.8, t); txt(g, 'Trigger in: "Trigger"', B.x + 18, B.y + 76, { font: MONO(17), color: "#7048c8" }); g.globalAlpha = 1; }
      const ax = A.x + A.w, ay = A.y + A.h * 0.55, bx = B.x, by = B.y + B.h * 0.55, con = sm(4.2, 5.4, t);
      if (t >= 3 && t < 5.4) for (let k = 0; k < 3; k++) { const r = ((t * 120 + k * 60) % 180); g.globalAlpha = 1 - r / 180; g.beginPath(); g.arc(bx, by, r, Math.PI * 0.6, Math.PI * 1.4); g.strokeStyle = "#7048c8"; g.lineWidth = 2; g.stroke(); g.globalAlpha = 1; }
      if (con) { line(g, ax, ay, lerp(ax, bx, con), lerp(ay, by, con), "#7048c8", 3, con < 1 ? [8, 6] : []); if (con >= 1) txt(g, "connected", (ax + bx) / 2, ay - 14, { size: 17, w: 700, color: "#7048c8", align: "center" }); }
      // data trace
      const tx0 = 40, tx1 = w - 30, ty = h * 0.84, T = (s) => lerp(tx0, tx1, s / 22);
      rr(g, 20, h * 0.7, w - 40, h * 0.28, 14, "#fffdf8", LINE); txt(g, "fNIRS recording (Aurora clock)", 36, h * 0.7 + 28, { size: 17, w: 600, color: MUT });
      g.beginPath(); for (let s = 0; s <= t; s += 0.05) { const y = ty + 10 * Math.sin(s * 7.1) + 6 * Math.sin(s * 1.6); s === 0 ? g.moveTo(T(s), y) : g.lineTo(T(s), y); } g.strokeStyle = HBO; g.lineWidth = 2; g.stroke();
      const sends = [[6.5, 2], [8.5, 3], [10.5, 1], [13.5, 2], [16.8, 3], [18.6, 1]], fly = 0.9;
      sends.forEach(([s0, v]) => { if (t < s0) return; const p = sm(s0, s0 + fly, t); if (p < 1) { const x = lerp(ax, bx, p), y = lerp(ay, by, p); dot(g, x, y, 17, AMB, "#fff", 2); txt(g, String(v), x, y + 6, { size: 17, w: 800, align: "center", color: "#1b1300" }); }
        if (s0 >= 16) { const q = sm(s0, s0 + fly * 1.3, t); if (q < 1) { const x = lerp(ax, C.x, q), y = lerp(ay, C.y + C.h / 2, q); dot(g, x, y, 13, AMB); } }
        if (t >= s0 + fly && t >= 9 - 0.01 || (t >= s0 + fly && s0 > 9)) { line(g, T(s0), h * 0.74, T(s0), h * 0.95, "#3d4350", 2.5); txt(g, String(v), T(s0) + 6, h * 0.76, { size: 16, w: 800 }); } });
      if (t >= 12) { const a = sm(12, 13, t); g.globalAlpha = a; txt(g, "clock 1042.317 s", A.x + 18, A.y + A.h - 22, { font: MONO(17) }); txt(g, "clock 1042.288 s", B.x + 18, B.y + B.h - 22, { font: MONO(17) });
        pill(g, "offset −29 ms → corrected", (ax + bx) / 2 - 130, ay + 56, "#3d4350"); g.globalAlpha = 1; }
      if (t >= 16) { const a = sm(16, 17, t); g.globalAlpha = a; line(g, B.x + B.w / 2, B.y + B.h, B.x + B.w / 2, C.y, HBO, 3, [6, 5]); txt(g, "Aurora data stream", B.x + B.w / 2 + 10, (B.y + B.h + C.y) / 2 + 6, { size: 16, w: 700, color: HBO });
        txt(g, "→ session.xdf (all streams, one clock)", C.x + 18, C.y + 72, { size: 18, w: 600 }); g.globalAlpha = 1; }
      if (t >= 19) { g.globalAlpha = sm(19, 19.8, t); let x = A.x; ['"Trigger" ≠ "trigger"', "0–255 (else 12)", "same network"].forEach((s) => { x += pill(g, s, x, A.y + A.h + 60, BAD, "#fff", 17) + 10; }); g.globalAlpha = 1; } } };

  /* ---------- player widget ---------- */
  const css = document.createElement("style");
  css.textContent = `.anim{display:flex;flex-direction:column;gap:10px;min-height:0}.anim .stagebox{position:relative;flex:1;min-height:0;background:#fffdf8;border:2px solid var(--line,#ddd);border-radius:14px;overflow:hidden}
  .anim canvas{position:absolute;inset:0;width:100%;height:100%}.anim .cap{position:absolute;left:14px;right:14px;bottom:12px;background:rgba(18,20,26,.86);color:#fff;font-size:24px;line-height:1.3;padding:10px 16px;border-radius:10px;pointer-events:none}
  .anim .cap b{color:#f2b705;margin-right:10px;font-family:var(--mono,monospace);font-size:20px}.anim .bar{display:flex;gap:8px;align-items:center;font-size:18px}.anim .bar button{font:700 18px var(--sans,inherit);padding:6px 12px;border-radius:8px;border:2px solid #16181d;background:#fff;cursor:pointer}
  .anim .bar button.pp{background:#16181d;color:#fff;min-width:64px}.anim .bar input[type=range]{flex:1}.anim .dots{display:flex;gap:6px}.anim .dots i{width:14px;height:14px;border-radius:50%;background:#d9d2c3;cursor:pointer}.anim .dots i.on{background:#d98a04}.anim .bar label{display:flex;gap:6px;align-items:center;white-space:nowrap;color:#6b7280}`;
  document.head.appendChild(css);
  Deck.widget("anim", { init(el) { const sc = SCENES[el.dataset.scene]; el.classList.add("anim");
      el.innerHTML = `<div class="stagebox"><canvas></canvas><div class="cap"></div></div><div class="bar"><button data-a="restart" title="restart">⏮</button><button data-a="prev">◀</button><button class="pp" data-a="play">▶</button><button data-a="next">▶|</button><div class="dots">${sc.steps.map((_, i) => `<i data-i="${i}"></i>`).join("")}</div><input type="range" min="0" max="1000" value="0"><label><input type="checkbox" checked> pause at each step</label></div>`;
      const cv = el.querySelector("canvas"), cap = el.querySelector(".cap"), sl = el.querySelector("input[type=range]"), pp = el.querySelector(".pp"), hold = el.querySelector("input[type=checkbox]"), dots = [...el.querySelectorAll(".dots i")];
      const S = { t: 0, play: false, last: 0, raf: 0 }; this.S = S;
      const stepAt = (t) => { let k = 0; sc.steps.forEach(([s], i) => { if (t >= s - 1e-6) k = i; }); return k; };
      const render = () => { const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return; if (cv.width !== W * 2 || cv.height !== H * 2) { cv.width = W * 2; cv.height = H * 2; } const g = cv.getContext("2d"); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, W, H);
        sc.draw(g, W, H - 62, S.t); const k = stepAt(S.t); cap.innerHTML = `<b>${k + 1}/${sc.steps.length}</b>${sc.steps[k][1]}`; dots.forEach((d, i) => d.classList.toggle("on", i <= k)); sl.value = Math.round((1000 * S.t) / sc.dur); pp.textContent = S.play ? "❚❚" : "▶"; };
      const loop = (ts) => { if (!S.play) return; const dt = Math.min(0.1, (ts - (S.last || ts)) / 1000); S.last = ts; const k0 = stepAt(S.t); S.t = Math.min(sc.dur, S.t + dt); const k1 = stepAt(S.t);
        if (hold.checked && k1 !== k0 && S.t > sc.steps[k1][0] + 0.001) { S.t = sc.steps[k1][0] + 0.001; S.play = false; } if (S.t >= sc.dur) S.play = false; render(); if (S.play) S.raf = requestAnimationFrame(loop); };
      const play = (on) => { S.play = on; S.last = 0; cancelAnimationFrame(S.raf); if (on) { if (S.t >= sc.dur - 0.01) S.t = 0; S.raf = requestAnimationFrame(loop); } render(); };
      const go = (k) => { k = cl(k, 0, sc.steps.length - 1); S.t = sc.steps[k][0] + 0.001; play(false); };
      el.querySelector('[data-a="play"]').onclick = (e) => { e.currentTarget.blur(); play(!S.play); };
      el.querySelector('[data-a="restart"]').onclick = (e) => { e.currentTarget.blur(); S.t = 0; play(false); };
      el.querySelector('[data-a="prev"]').onclick = (e) => { e.currentTarget.blur(); const k = stepAt(S.t); go(S.t - sc.steps[k][0] > 0.6 ? k : k - 1); };
      el.querySelector('[data-a="next"]').onclick = (e) => { e.currentTarget.blur(); const k = stepAt(S.t); if (k === sc.steps.length - 1) { S.t = sc.dur; play(false); } else go(k + 1); };
      dots.forEach((d) => (d.onclick = () => go(+d.dataset.i)));
      sl.addEventListener("input", () => { S.t = (sl.value / 1000) * sc.dur; play(false); }); sl.addEventListener("change", () => sl.blur());
      new ResizeObserver(() => render()).observe(cv); this.render = render; this.play = play; },
    enter() { this.render(); }, leave() { this.play(false); } });
  window.ANIM_SCENES = SCENES;
})();
