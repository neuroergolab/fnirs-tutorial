/* Session 1 widgets: physics, design, montage, cap, Aurora signal optimisation, sampling rate, LSL, quality, files, troubleshooting */
(function () {
  const W = Deck.widget, HBO = "#d1343e", HBR = "#2563b8", AMB = "#d98a04", GREY = "#9aa0ab", OK = "#23864a", WARN = "#d98a04", BAD = "#c62f38";
  const $ = (el, s) => el.querySelector(s), $$ = (el, s) => [...el.querySelectorAll(s)];
  const POS = window.POS1010;
  const dist3 = (a, b) => { const p = POS.mm[a], q = POS.mm[b]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  const seg = (el, r, fn) => $$(el, `[data-r="${r}"] button`).forEach((b) => (b.onclick = () => { $$(el, `[data-r="${r}"] button`).forEach((x) => x.classList.remove("on")); b.classList.add("on"); fn(b.dataset.v); }));
  // the motor montage of the example dataset (Luke et al.), 8 sources × 8 detectors + 8 short channels
  const MOTOR = { S: ["C1", "FC3", "CP3", "C5", "C2", "FC4", "CP4", "C6"], D: ["FC1", "CP1", "C3", "FC5", "FC2", "CP2", "C4", "FC6"] };

  /* ---------- light in tissue (diffusion approximation, qualitative) ---------- */
  W("photon", { init(el) {
    el.innerHTML = `<div class="row" style="height:100%;gap:30px"><div class="col grow"><div class="plotbox grow"><canvas class="plot" data-r="c"></canvas></div>
      <div class="ctl"><label>distance <input type="range" data-r="d" min="5" max="60" step="1" value="30" style="width:220px"><output></output></label>
      <button class="btn" data-v="8">8 mm</button><button class="btn" data-v="30">30 mm</button><button class="btn" data-v="50">50 mm</button></div></div>
      <div class="col" style="width:470px;gap:18px" data-r="side"></div></div>`;
    const cv = $(el, '[data-r="c"]'), mu = 0.12; // μeff ≈ sqrt(3 μa (μa+μs')) with μa 0.01, μs' 1 mm⁻¹
    const layers = [[0, 5, "scalp", "#f2c9b8"], [5, 12, "skull", "#ece3cf"], [12, 14, "CSF", "#d8e9f2"], [14, 20, "grey matter", "#e7b8c2"], [20, 45, "white matter", "#f3e6e9"]];
    const G = (r) => Math.exp(-mu * r) / (r + 3); // 3 mm softening: the diffusion approximation fails right next to an optode
    let d = 30;
    const draw = () => { const w = cv.clientWidth, h = cv.clientHeight; cv.width = w * 2; cv.height = h * 2; const g = cv.getContext("2d"); g.setTransform(2, 0, 0, 2, 0, 0);
      const span = 80, sx = (w - 60) / span, Z = 40, sz = (h - 70) / Z, x0 = 30 + (span - d) / 2 * sx, y0 = 50, X = (mm) => x0 + mm * sx, Y = (mm) => y0 + mm * sz;
      layers.forEach(([a, b, n, c]) => { g.fillStyle = c; g.fillRect(0, Y(a), w, (b - a) * sz); g.fillStyle = "#6b7280"; g.font = '18px "Avenir Next", Arial'; g.fillText(n, 10, Y(a) + 20); });
      // sensitivity map
      let tot = 0, brain = 0, sumz = 0; const cells = []; const step = 1;
      for (let z = 0.5; z < Z; z += step) for (let x = -(span - d) / 2; x < d + (span - d) / 2; x += step) { const v = G(Math.hypot(x, z)) * G(Math.hypot(x - d, z)); cells.push([x, z, v]); tot += v; sumz += v * z; if (z >= 14) brain += v; }
      const vmax = Math.max(...cells.map((c) => c[2]));
      cells.forEach(([x, z, v]) => { const a = Math.pow(v / vmax, 0.35); if (a < 0.04) return; g.fillStyle = `rgba(209,52,62,${a * 0.85})`; g.fillRect(X(x - step / 2), Y(z - step / 2), sx * step + 0.6, sz * step + 0.6); });
      g.fillStyle = "#16181d"; g.fillRect(X(-3), y0 - 26, 6 * sx, 22); g.fillStyle = "#fff"; g.font = '700 16px "Avenir Next"'; g.textAlign = "center"; g.fillText("S", X(0), y0 - 10);
      g.fillStyle = HBR; g.fillRect(X(d - 3), y0 - 26, 6 * sx, 22); g.fillStyle = "#fff"; g.fillText("D", X(d), y0 - 10); g.textAlign = "left";
      g.strokeStyle = "#16181d"; g.lineWidth = 2; g.beginPath(); g.moveTo(X(0), y0 - 34); g.lineTo(X(d), y0 - 34); g.stroke(); g.fillStyle = "#16181d"; g.font = '700 18px "Avenir Next"'; g.fillText(d + " mm", X(d / 2) - 25, y0 - 40);
      const light = (Math.exp(-mu * d) / (d * d)) / (Math.exp(-mu * 30) / 900), frac = brain / tot, depth = sumz / tot;
      const bar = (lab, v, max, txt, col) => `<div><div class="small" style="display:flex;justify-content:space-between;gap:12px"><b>${lab}</b><span class="mono" style="white-space:nowrap">${txt}</span></div><div style="height:22px;background:#ece7dc;border-radius:11px;overflow:hidden"><div style="height:100%;width:${Math.min(100, (100 * v) / max)}%;background:${col}"></div></div></div>`;
      $(el, '[data-r="side"]').innerHTML = bar("light at the detector", Math.log10(light) + 3, 5, light >= 1 ? light.toFixed(1) + "× vs 30 mm" : "1/" + (1 / light).toFixed(0) + " of 30 mm", light < 0.05 ? BAD : OK) +
        bar("sensitivity inside the brain", frac, 0.12, (100 * frac).toFixed(0) + " %", frac < 0.02 ? BAD : frac < 0.04 ? WARN : OK) + bar("mean sampling depth", depth, 20, depth.toFixed(1) + " mm", AMB) +
        `<div class="card small">${d < 12 ? "<b>Short channel.</b> Nearly all sensitivity in scalp and skull: perfect for measuring the systemic signal you want to remove." : d < 25 ? "Mostly superficial. Brain signal is a small fraction." : d <= 40 ? "<b>The sweet spot (adults).</b> Enough light and real sensitivity to cortex." : "Deeper, but light falls ~exponentially: the signal sinks into the noise."}</div>
        <p class="hint">Rule of thumb: depth ≈ distance / 2 (here it's the sensitivity-weighted mean, lower).</p>`; };
    V.bind(el, '[data-r="d"]', (v) => { d = v; draw(); }, (v) => v + " mm");
    $$(el, "button[data-v]").forEach((b) => (b.onclick = () => { const r = $(el, '[data-r="d"]'); r.value = b.dataset.v; r.dispatchEvent(new Event("input")); }));
    this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- absorption spectrum ---------- */
  /* interactive "why 760 + 850" explainer (not on a slide now; use data-widget="spectrumWhy") */
  W("spectrumWhy", { init(el) {
    /* Why ~760 + 850 nm? Tissue absorption (Prahl Hb, Hale & Querry water) → light left after 3 cm (diffusion approximation),
       and how much noise the 2×2 Beer–Lambert inversion adds for a wavelength pair (shot noise ∝ 1/√light). Qualitative model. */
    const O = window.OPTICS, VIO = "#7048c8", TEAL = "#0f8a8a";
    const lerp = (xs, ys, x) => { let i = 1; while (i < xs.length - 1 && xs[i] < x) i++; const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys[i - 1] + t * (ys[i] - ys[i - 1]); };
    const C_O = 42e-6, C_R = 18e-6, WF = 0.75, RHO = 3;   // µM-scale Hb (SO2 70 %), 75 % water, 3 cm
    const eo = (l) => lerp(O.wl, O.hbo, l), er = (l) => lerp(O.wl, O.hbr, l), ew = (l) => WF * lerp(O.waterWl, O.water, l);
    const mua = (l) => Math.LN10 * (eo(l) * C_O + er(l) * C_R) + ew(l), mus = (l) => 10 * Math.pow(l / 800, -1.2);
    const light = (l) => { const a = mua(l); return Math.exp(-Math.sqrt(3 * a * (a + mus(l))) * RHO); };
    const LMAX = Math.max(...O.wl.map(light)), rel = (l) => light(l) / LMAX;
    const err = (a, b) => { const d = eo(a) * er(b) - er(a) * eo(b); if (Math.abs(a - b) < 4 || Math.abs(d) < 1e-6) return Infinity;
      const s1 = 1 / Math.sqrt(rel(a)), s2 = 1 / Math.sqrt(rel(b));
      return Math.max(Math.hypot(er(b) * s1, er(a) * s2), Math.hypot(eo(b) * s1, eo(a) * s2)) / Math.abs(d); };
    const REF = err(760, 850), G0 = 650, G1 = 1000, GS = 5, NG = (G1 - G0) / GS + 1;
    const grid = []; for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) grid.push(err(G0 + i * GS, G0 + j * GS) / REF);
    const STEPS = [
      [605, 630, "Red light", "Below ~650 nm haemoglobin absorbs strongly: after 3 cm only a tiny fraction of the light is left."],
      [760, 975, "Too far", "Above ~950 nm water takes over: the head is ~75 % water, so light dies again."],
      [700, 900, "The window", "Between ~650 and 950 nm both haemoglobin and water absorb little: light survives centimetres of tissue."],
      [795, 810, "Both at 800", "Near 800 nm HbO and HbR absorb about equally: two such wavelengths can't tell them apart, so the noise explodes."],
      [760, 850, "760 + 850", "One wavelength on each side of 800 nm, both inside the window: NIRSport2's choice, close to the best pairs (~690 + 830)."]];
    el.innerHTML = `<div class="col" style="height:100%;gap:14px">
      <div class="ctl"><span class="seg" data-r="steps">${STEPS.map((s, i) => `<button data-v="${i}">${i + 1} · ${s[2]}</button>`).join("")}</span></div>
      <p data-r="cap" style="font-size:26px;margin:0;min-height:36px"></p>
      <div class="row grow" style="gap:28px">
        <div class="plotbox grow" style="position:relative"><canvas class="plot" data-r="c"></canvas></div>
        <div class="col" style="width:560px;gap:14px">
          <div class="card" style="padding:12px 20px"><div class="small muted" style="font-size:20px">light left after 3 cm of head (vs the best wavelength)</div><div data-r="bars"></div></div>
          <div class="card" style="padding:12px 20px;flex:1;min-height:0;display:flex;flex-direction:column"><div class="small muted" style="font-size:20px">noise in ΔHbO / ΔHbR for every pair (dark = worse): click one</div>
            <div style="position:relative;flex:1;min-height:0"><canvas data-r="h" style="width:100%;height:100%;cursor:crosshair"></canvas></div>
            <div data-r="score" style="font-size:24px;margin-top:6px"></div></div>
        </div></div></div>`;
    const cv = $(el, '[data-r="c"]'), p = new V.Plot(cv, { pad: [96, 24, 30, 70] }), hc = $(el, '[data-r="h"]');
    const st = { a: 760, b: 850, anim: 0 };
    const fmtLight = (r) => r > 0.1 ? Math.round(r * 100) + " %" : r > 1e-3 ? (r * 100).toFixed(1) + " %" : "10" + String(Math.round(Math.log10(r))).replace("-", "⁻").replace(/\d/g, (d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]);
    const drawPlot = () => { const ls = O.wl.filter((l) => l >= 600);
      p.clear().x(600, 1000).y(0, 0.5).vspan(650, 950, { color: "#23864a", alpha: 0.06 });
      p.frame({ xlabel: "wavelength (nm): the near-infrared 'optical window' is shaded", ylabel: "absorption in tissue, μa (1/cm)" });
      p.line(ls, ls.map((l) => Math.LN10 * eo(l) * C_O), { color: HBO, w: 4 }); p.line(ls, ls.map((l) => Math.LN10 * er(l) * C_R), { color: HBR, w: 4 });
      p.line(ls, ls.map(ew), { color: "#2a9fd6", w: 4, dash: [10, 7] });
      p.legend([["HbO (oxygenated)", HBO], ["HbR (deoxygenated)", HBR], ["water", "#2a9fd6"]]);
      p.text(800, 0.47, "≈ 800 nm: HbO and HbR absorb equally", { align: "center", size: 19 });
      const close = Math.abs(st.a - st.b) < 90;
      [[st.a, VIO, 0.42], [st.b, TEAL, close ? 0.37 : 0.42]].forEach(([l, c, y]) => { p.vline(l, { color: c, w: 3, dash: [] }); p.text(l + 7, y, `${Math.round(l)} nm`, { color: c, bold: true, size: 21 }); }); };
    const drawHeat = () => { const w = hc.clientWidth, h = hc.clientHeight; if (hc.width !== w * 2 || hc.height !== h * 2) { hc.width = w * 2; hc.height = h * 2; }
      const g = hc.getContext("2d"); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, w, h); const L = 44, B = h - 30, S = Math.min(w - L - 8, B - 6), T = B - S, cell = S / NG;
      for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) { const v = grid[j * NG + i]; g.fillStyle = !isFinite(v) ? "#d9d4ca" : V.cmapSeq(Math.min(1, Math.max(0, Math.log10(v) / 1.3)));
        g.fillRect(L + i * cell, B - (j + 1) * cell, cell + 0.6, cell + 0.6); }
      const X = (l) => L + ((l - G0) / (G1 - G0 + GS)) * S + cell / 2, Y = (l) => B - ((l - G0) / (G1 - G0 + GS)) * S - cell / 2;
      g.fillStyle = "#3d4350"; g.font = '15px "Avenir Next"'; g.textAlign = "center"; [700, 800, 900, 1000].forEach((l) => { g.fillText(l, X(l), B + 17); g.save(); g.translate(L - 18, Y(l)); g.fillText(l, 0, 4); g.restore(); });
      g.fillText("λ₁ (nm)", L + S / 2, B + 30 - 1); g.save(); g.translate(12, T + S / 2); g.rotate(-Math.PI / 2); g.fillText("λ₂ (nm)", 0, 0); g.restore();
      g.strokeStyle = "#16181d"; g.lineWidth = 2; g.strokeRect(X(760) - 7, Y(850) - 7, 14, 14);
      g.fillStyle = "#16181d"; g.beginPath(); g.arc(X(st.a), Y(st.b), 7, 0, 7); g.fill(); g.strokeStyle = "#fff"; g.stroke();
      this._heat = { L, B, S }; };
    const fmtX = (v) => !isFinite(v) || v > 1000 ? "> 1000×" : v < 10 ? v.toFixed(1) + "×" : Math.round(v) + "×";
    const side = () => { const bar = (l, c) => { const r = rel(l), w = Math.max(0.5, 100 * (1 + Math.log10(r) / 12));
        return `<div style="display:flex;align-items:center;gap:12px;margin-top:8px"><b style="color:${c};width:90px;font-size:22px">${Math.round(l)} nm</b><div style="flex:1;height:20px;background:#ece7dc;border-radius:10px;overflow:hidden"><div style="height:100%;width:${Math.min(100, w)}%;background:${r > 0.05 ? OK : r > 1e-4 ? WARN : BAD}"></div></div><span class="mono" style="width:80px;text-align:right;font-size:20px">${fmtLight(r)}</span></div>`; };
      $(el, '[data-r="bars"]').innerHTML = bar(st.a, VIO) + bar(st.b, TEAL) + ``;
      const v = err(st.a, st.b) / REF;
      $(el, '[data-r="score"]').innerHTML = `<b>${Math.round(st.a)} + ${Math.round(st.b)} nm</b>: noise ${fmtX(v)} that of 760 + 850 ${v <= 1.2 ? '<span class="pill tag-ok">good pair</span>' : v < 3 ? '<span class="pill tag-warn">workable</span>' : '<span class="pill tag-bad">poor</span>'}`; };
    const draw = () => { drawPlot(); drawHeat(); side(); };
    const go = (a, b) => { cancelAnimationFrame(st.anim); const a0 = st.a, b0 = st.b, t0 = performance.now();
      const step = (t) => { const k = Math.min(1, (t - t0) / 700), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; st.a = a0 + (a - a0) * e; st.b = b0 + (b - b0) * e; draw(); if (k < 1) st.anim = requestAnimationFrame(step); };
      st.anim = requestAnimationFrame(step); };
    seg(el, "steps", (v) => { const s = STEPS[+v]; $(el, '[data-r="cap"]').textContent = s[3]; go(s[0], s[1]); });
    let drag = null;
    cv.addEventListener("pointerdown", (e) => { const [x] = V.local(e, cv), l = p.ix(x); if (l < 600 || l > 1000) return; drag = Math.abs(l - st.a) < Math.abs(l - st.b) ? "a" : "b"; st[drag] = Math.round(l); draw(); cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", (e) => { if (!drag) return; const [x] = V.local(e, cv); st[drag] = Math.max(600, Math.min(1000, Math.round(p.ix(x)))); draw(); });
    cv.addEventListener("pointerup", () => (drag = null)); cv.style.cursor = "ew-resize";
    hc.addEventListener("click", (e) => { const H = this._heat; if (!H) return; const [x, y] = V.local(e, hc), f = (q) => G0 + Math.round(((q / H.S) * (G1 - G0 + GS)) / GS - 0.5) * GS;
      const a = f(x - H.L), b = f(H.B - y); if (a >= G0 && a <= G1 && b >= G0 && b <= G1) go(a, b); });
    $(el, '[data-r="cap"]').innerHTML = "Drag the two wavelengths, click the map, or step through the story.";
    this.draw = draw; }, enter() { this.draw(); } });

  W("spectrum", { init(el) {
    el.innerHTML = `<div class="plotbox" style="height:100%"><canvas class="plot" data-r="c"></canvas></div>`;
    const p = new V.Plot($(el, '[data-r="c"]'), { pad: [96, 24, 30, 64] }), E = window.EXT; let hov = null;
    const draw = () => { p.clear().x(650, 950).y(0, 700).vspan(650, 950, { color: "#fff", alpha: 0 }).vline(760, { color: "#7048c8", w: 3, dash: [], label: "760 nm" }).vline(850, { color: "#0f8a8a", w: 3, dash: [], label: "850 nm" });
      p.frame({ xlabel: "wavelength (nm): the near-infrared 'optical window'", ylabel: "absorption" }); p.line(E.wl, E.hbo, { color: HBO, w: 4 }); p.line(E.wl, E.hbr, { color: HBR, w: 4 }); p.legend([["HbO (oxygenated)", HBO], ["HbR (deoxygenated)", HBR]]);
      p.text(800, 650, "≈ 800 nm: both absorb equally (isosbestic)", { align: "center", size: 19 });
      if (hov) { const i = Math.round((hov - 650) / 5), o = E.hbo[i], r = E.hbr[i]; p.vline(hov, { color: "#111", w: 1.5 }); p.text(hov + 6, 560, `${hov} nm: HbR/HbO = ${(r / o).toFixed(2)}`, { bold: true, size: 20 }); } };
    $(el, "canvas").addEventListener("pointermove", (e) => { const [x] = V.local(e, e.target); const wl = Math.round(p.ix(x) / 5) * 5; hov = wl >= 650 && wl <= 950 ? wl : null; draw(); });
    this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- experimental design builder ---------- */
  W("design", { init(el) {
    el.innerHTML = `<div class="col" style="height:100%;gap:14px"><div class="ctl"><label>task <input type="range" data-r="task" min="2" max="30" value="10"><output></output></label>
      <label>rest <input type="range" data-r="rest" min="4" max="40" value="20"><output></output></label><label>jitter ± <input type="range" data-r="jit" min="0" max="10" value="3"><output></output></label>
      <span class="small muted" style="margin-left:auto;display:flex;gap:22px;align-items:center">16 blocks, alternating:
        <span><i style="display:inline-block;width:22px;height:16px;border-radius:3px;background:${AMB};opacity:.45;vertical-align:-2px"></i> condition A task</span>
        <span><i style="display:inline-block;width:22px;height:16px;border-radius:3px;background:${HBR};opacity:.45;vertical-align:-2px"></i> condition B task</span>
        <span>white = rest</span></span></div>
      <div class="plotbox grow"><canvas class="plot" data-r="c"></canvas></div><div class="grid4" data-r="out"></div></div>`;
    const p = new V.Plot($(el, '[data-r="c"]'), { pad: [104, 20, 30, 56] }), st = { task: 10, rest: 20, jit: 3, n: 16 };
    const draw = () => { const rnd = V.rng(3), on = []; let t = 30; for (let i = 0; i < st.n; i++) { on.push(t); t += st.task + st.rest + (rnd() * 2 - 1) * st.jit; } const T = t + 15, fs = 5, n = Math.round(T * fs);
      const y = V.convolveBoxcar(n, fs, on, st.task); const ym = Math.max(...y) || 1;
      const back = st.rest - st.jit >= 12, f = 1 / (st.task + st.rest), mins = T / 60;
      const box = (lab, v, tag, cls) => `<div class="card" style="padding:14px 18px"><div class="small muted">${lab}</div><div class="big" style="font-size:54px">${v}</div>${tag ? `<span class="pill ${cls}">${tag}</span>` : ""}</div>`;
      $(el, '[data-r="out"]').innerHTML = box("total duration", mins.toFixed(1) + " min", mins > 20 ? "fatigue / cap discomfort" : "ok", mins > 20 ? "tag-warn" : "tag-ok") +
        box("task frequency", f.toFixed(3) + " Hz", `high-pass ≤ ${(f / 3).toFixed(3)} Hz`, "tag-ok") + box("trials (per condition, 2 cond.)", st.n / 2, st.n / 2 < 10 ? "low for averaging" : "ok", st.n / 2 < 10 ? "tag-warn" : "tag-ok") +
        box("signal returns to baseline?", back ? "yes" : "no", back ? "rest ≥ ~12 s" : "responses overlap: use a GLM", back ? "tag-ok" : "tag-bad");
      p.clear().x(0, Math.min(T, 420)).y(-0.25, 1.25); on.forEach((o, k) => p.vspan(o, o + st.task, { color: k % 2 ? HBR : AMB, alpha: 0.22 }));
      p.frame({ xlabel: "time (s), first 7 minutes", ylabel: "predicted HbO", ny: 3 }); p.line({ t0: 0, dt: 1 / fs }, y.map((v) => v / ym), { color: HBO, w: 3.5 }); };
    ["task", "rest", "jit"].forEach((k) => V.bind(el, `[data-r="${k}"]`, (v) => { st[k] = v; draw(); }, (v) => v + " s"));
    this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- montage builder on 10-10 positions ---------- */
  W("montage", { init(el) {
    /* click a 10-10 position: empty → source → detector → empty. Channels = source–detector pairs 20–40 mm apart on the template head. */
    const LO = 20, HI = 40;
    el.innerHTML = `<div class="row" style="height:100%;gap:30px"><div class="plotbox" style="width:880px;position:relative"><canvas class="plot" data-r="c"></canvas><div class="tip" data-r="tip"></div></div>
      <div class="col grow" style="gap:22px;justify-content:center">
      <div class="card" style="padding:18px 24px"><h3 style="margin:0 0 10px">Click a position on the head</h3><p class="small" style="margin:0;line-height:1.7">
        1st click: <b style="color:${HBO}">● source</b><br>2nd click: <b style="color:${HBR}">■ detector</b><br>3rd click: remove</p></div>
      <div class="ctl"><button class="btn" data-p="motor">load the motor example</button><button class="btn" data-p="clear">clear</button></div>
      <div class="grid3" data-r="out" style="gap:14px"></div><p class="small" data-r="msg" style="margin:0"></p></div></div>`;
    const cv = $(el, '[data-r="c"]'), tip = $(el, '[data-r="tip"]'), st = { S: [], D: [] };
    const labels = Object.keys(POS.xy).filter((n) => Math.hypot(...POS.xy[n]) < 1.12);
    let head, chans = [];
    const compute = () => { chans = []; st.S.forEach((s, i) => st.D.forEach((d, j) => { const L = dist3(s, d); if (L >= LO && L <= HI) chans.push({ s: i, d: j, L }); })); };
    const draw = () => { compute(); head = new V.Head(cv); head.clear().outline();
      labels.forEach((n) => { const used = st.S.includes(n) || st.D.includes(n); if (!used) { head.dot(POS.xy[n], { r: 5, color: "#c9c2b4", stroke: "none" }); head.label(POS.xy[n], n, { size: 12, dy: 14 }); } });
      chans.forEach((c) => head.seg(POS.xy[st.S[c.s]], POS.xy[st.D[c.d]], { color: c.L < 25 ? AMB : "#3d4350", w: 5 }));
      st.S.forEach((n, i) => head.dot(POS.xy[n], { r: 16, color: HBO, label: "S" + (i + 1), lsize: 13 }));
      st.D.forEach((n, i) => head.dot(POS.xy[n], { r: 14, color: HBR, square: true, label: "D" + (i + 1), lsize: 12 }));
      const card = (v, l) => `<div class="card" style="padding:10px 16px"><div class="big" style="font-size:46px">${v}</div><div class="small" style="font-size:21px">${l}</div></div>`;
      $(el, '[data-r="out"]').innerHTML = card(chans.length, "channels") + card(`${st.S.length}·${st.D.length}`, "sources · detectors") +
        card(chans.length ? (chans.reduce((a, c) => a + c.L, 0) / chans.length).toFixed(0) + " mm" : "–", "mean distance");
      const short = chans.filter((c) => c.L < 25).length;
      $(el, '[data-r="msg"]').innerHTML = `A source and a detector 20–40 mm apart form a channel (grey line).${short ? ` <b style="color:${AMB}">${short} amber</b>: under 25 mm, so they see mostly scalp.` : ""}`; };
    const near = (e) => { const [x, y] = V.local(e, cv); let b = null, bd = 18; labels.forEach((n) => { const [px, py] = head.P(POS.xy[n]); const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; b = n; } }); return { b, x, y }; };
    cv.addEventListener("click", (e) => { const { b } = near(e); if (!b) return;
      if (st.S.includes(b)) { st.S = st.S.filter((n) => n !== b); st.D.push(b); } else if (st.D.includes(b)) st.D = st.D.filter((n) => n !== b); else st.S.push(b); draw(); });
    cv.addEventListener("pointermove", (e) => { const { b, x, y } = near(e); if (!b) { tip.style.display = "none"; return; } const near3 = chans.filter((c) => st.S[c.s] === b || st.D[c.d] === b).map((c) => `S${c.s + 1}–D${c.d + 1} ${c.L.toFixed(0)} mm`);
      tip.style.display = "block"; tip.style.left = x + 16 + "px"; tip.style.top = y + 10 + "px"; tip.innerHTML = `<b>${b}</b>${near3.length ? "<br>" + near3.join("<br>") : ""}`; });
    cv.style.cursor = "pointer";
    $$(el, "[data-p]").forEach((b) => (b.onclick = () => { if (b.dataset.p === "clear") { st.S = []; st.D = []; } else { st.S = MOTOR.S.slice(); st.D = MOTOR.D.slice(); } draw(); }));
    this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- finger-tapping montage (static): MOTOR layout, channels 20–40 mm, coloured by fOLD's top region ---------- */
  W("tapmontage", { init(el) {
    el.innerHTML = `<div class="col" style="height:100%;gap:10px"><div class="plotbox grow" style="position:relative"><canvas class="plot" data-r="c"></canvas></div>
      <div class="row small" style="gap:30px;align-items:center;font-size:20px"><span><i style="display:inline-block;width:30px;height:7px;background:#7048c8;vertical-align:middle"></i> mostly premotor / motor (BA 6, 4)</span>
      <span><i style="display:inline-block;width:30px;height:7px;background:#9aa0ab;vertical-align:middle"></i> mostly sensory / parietal</span></div></div>`;
    const cv = $(el, '[data-r="c"]'), F = window.FOLD.Brodmann, MOT = "#7048c8", SEN = "#9aa0ab";
    const top = (a, b) => { let best = ["", 0]; for (const k in F) { const r = F[k].find((r) => (r[0] === a && r[1] === b) || (r[0] === b && r[1] === a)); if (r && r[2] > best[1]) best = [k.split(" ")[0], r[2]]; } return best[0]; };
    const ch = []; MOTOR.S.forEach((s, i) => MOTOR.D.forEach((d, j) => { const L = dist3(s, d); if (L >= 20 && L <= 40) ch.push({ s, d, mot: ["4", "6"].includes(top(s, d)) }); }));
    this.draw = () => { const h = new V.Head(cv, { zoom: 1.0, cy: 0.1 }); h.clear().outline(); const g = h.g;
      Object.keys(POS.xy).filter((n) => Math.hypot(...POS.xy[n]) < 1.02 && !MOTOR.S.includes(n) && !MOTOR.D.includes(n)).forEach((n) => { h.dot(POS.xy[n], { r: 3.5, color: "#c9c2b4", stroke: "none" }); });
      ["Cz", "Fz", "Pz"].forEach((n) => h.label(POS.xy[n], n, { size: 14, dy: 14 }));
      ch.forEach((c) => h.seg(POS.xy[c.s], POS.xy[c.d], { color: c.mot ? MOT : SEN, w: 7 }));
      MOTOR.S.forEach((n, i) => { const [x, y] = h.P(POS.xy[n]); 
        h.dot(POS.xy[n], { r: 18, color: HBO, label: "S" + (i + 1), lsize: 13 }); });
      MOTOR.D.forEach((n, i) => { h.dot(POS.xy[n], { r: 16, color: HBR, square: true, label: "D" + (i + 1), lsize: 12 }); });
      g.save(); g.textAlign = "center"; g.font = '700 19px "Avenir Next", Arial'; g.fillStyle = "#16181d";
      const [lx] = h.P([-0.5, 0]), [rx] = h.P([0.5, 0]), [, ty] = h.P([0, 0.62]);
      g.fillText("left hemisphere", lx, ty); g.fillText("right hemisphere", rx, ty); g.font = '17px "Avenir Next", Arial'; g.fillStyle = "#6b7280";
      g.fillText("controls the right hand", lx, ty + 22); g.fillText("controls the left hand", rx, ty + 22);
      g.restore(); };
  }, enter() { this.draw(); } });

  /* ---------- cap fitting: size + Cz ---------- */
  W("capfit", { init(el) {
    /* schematic top view: overall size ∝ circumference, length ∝ nasion–inion, width ∝ ear-to-ear; 10 % marks on both arcs */
    const CIR = "#7048c8", NI = HBO, LR = HBR;
    const sl = (k, lab, col, min, max, step, val) => `<label style="color:${col}"><span style="display:inline-block;width:14px;height:14px;border-radius:50%;background:${col}"></span>${lab}
      <input type="range" data-r="${k}" min="${min}" max="${max}" step="${step}" value="${val}" style="accent-color:${col}"><output style="color:${col}"></output></label>`;
    el.innerHTML = `<div class="row" style="height:100%;gap:36px"><div class="plotbox" style="width:820px"><canvas class="plot" data-r="c"></canvas></div>
      <div class="col grow" style="gap:20px"><div class="ctl" style="flex-direction:column;align-items:flex-start;gap:14px">
        ${sl("circ", "head circumference", CIR, 46, 64, 0.5, 57)}${sl("ni", "nasion → inion", NI, 30, 42, 0.5, 36)}${sl("lr", "ear → ear (preauricular)", LR, 30, 42, 0.5, 35)}</div>
      <div class="card" data-r="out" style="font-size:26px;line-height:1.55"></div>
      <p class="hint" style="margin:0">10-20 rule: Cz is halfway along both lines; Fpz and Oz are 10 % in from nasion and inion; T7/T8 are 10 % in from the ears.</p></div></div>`;
    const st = { circ: 57, ni: 36, lr: 35 }, cv = $(el, '[data-r="c"]');
    const tag = (g, x, y, t, col, o = {}) => { g.save(); g.font = `${o.bold ? 700 : 600} ${o.size || 19}px "Avenir Next", Arial`; g.textAlign = o.align || "center"; g.textBaseline = "middle";
      const w = g.measureText(t).width + 14, x0 = o.align === "left" ? x : o.align === "right" ? x - w : x - w / 2;
      g.fillStyle = "rgba(255,253,248,.92)"; g.beginPath(); g.roundRect(x0 - (o.align === "left" ? 0 : 0), y - 14, w, 28, 6); g.fill();
      g.fillStyle = col; g.fillText(t, o.align === "left" ? x + 7 : o.align === "right" ? x - 7 : x, y + 1); g.restore(); };
    const draw = () => { const w = cv.clientWidth, h = cv.clientHeight; cv.width = w * 2; cv.height = h * 2; const g = cv.getContext("2d"); g.setTransform(2, 0, 0, 2, 0, 0);
      const cx = w / 2, cy = h / 2, R0 = (Math.min(w, h) / 2 - 64) / 1.22, sc = 1 + 0.6 * (st.circ - 57) / 57,
        A = R0 * sc * (1 + 0.8 * (st.lr - 36) / 36), B = R0 * sc * (1 + 0.8 * (st.ni - 36) / 36);
      // ears, nose, outline (= circumference)
      g.lineWidth = 3; g.strokeStyle = "#3d4350"; g.fillStyle = "#fffdf8";
      [-1, 1].forEach((s) => { g.beginPath(); g.ellipse(cx + s * (A + 4), cy, 0.08 * A, 0.18 * B, 0, 0, 7); g.fill(); g.stroke(); });
      g.beginPath(); g.moveTo(cx - 0.1 * A, cy - 0.99 * B); g.lineTo(cx, cy - B - 0.12 * B); g.lineTo(cx + 0.1 * A, cy - 0.99 * B); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(cx, cy, A, B, 0, 0, 7); g.fill(); g.strokeStyle = CIR; g.lineWidth = 5; g.stroke();
      // the two measured lines with 10 % ticks
      const line = (x1, y1, x2, y2, col) => { g.save(); g.strokeStyle = col; g.lineWidth = 3; g.setLineDash([9, 6]); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.restore();
        for (let i = 1; i < 10; i++) if (i !== 5) { const t = i / 10; g.fillStyle = col; g.beginPath(); g.arc(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, i === 1 || i === 9 ? 0 : 5, 0, 7); g.fill(); } };
      line(cx, cy - B, cx, cy + B, NI); line(cx - A, cy, cx + A, cy, LR);
      const dot = (x, y, r, col, lab, tc = "#fff") => { g.fillStyle = col; g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
        g.fillStyle = tc; g.font = `700 ${r > 15 ? 15 : 11}px "Avenir Next", Arial`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(lab, x, y + 0.5); };
      dot(cx, cy - 0.8 * B, 14, NI, "Fpz"); dot(cx, cy + 0.8 * B, 14, NI, "Oz"); dot(cx - 0.8 * A, cy, 14, LR, "T7"); dot(cx + 0.8 * A, cy, 14, LR, "T8");
      dot(cx, cy - B, 7, NI, ""); dot(cx, cy + B, 7, NI, ""); dot(cx - A, cy, 7, LR, ""); dot(cx + A, cy, 7, LR, "");
      dot(cx, cy, 20, AMB, "Cz", "#1b1300");
      // dimension arrows with the distance on them
      const f = (v) => v.toFixed(1) + " cm";
      const dim = (x1, y1, x2, y2, col, t, side) => { g.save(); g.strokeStyle = g.fillStyle = col; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
        const an = Math.atan2(y2 - y1, x2 - x1); [[x1, y1, an + Math.PI], [x2, y2, an]].forEach(([x, y, a]) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x - 12 * Math.cos(a - 0.4), y - 12 * Math.sin(a - 0.4)); g.lineTo(x - 12 * Math.cos(a + 0.4), y - 12 * Math.sin(a + 0.4)); g.closePath(); g.fill(); });
        g.restore(); const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        if (side === "up") tag(g, mx, my - 18, t, col, { bold: true }); else tag(g, mx + (side === "left" ? -10 : 10), my, t, col, { bold: true, align: side === "left" ? "right" : "left" }); };
      dim(cx + 34, cy - B, cx + 34, cy - 22, NI, f(st.ni / 2), "right");
      dim(cx - 34, cy - B, cx - 34, cy - 0.8 * B, NI, f(st.ni / 10), "left");
      dim(cx - A, cy + 44, cx - 22, cy + 44, LR, f(st.lr / 2), "up");
      dim(cx - A, cy - 46, cx - 0.8 * A, cy - 46, LR, f(st.lr / 10), "up");
      g.save(); g.fillStyle = "#6b7280"; g.font = '16px "Avenir Next", Arial'; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("nasion", cx, cy - 1.12 * B - 16); g.fillText("inion", cx, cy + B + 18); g.restore();
      const ang = Math.PI * 0.75; tag(g, cx + A * Math.cos(ang), cy + B * Math.sin(ang), f(st.circ), CIR, { bold: true });
      const sizes = [54, 56, 58, 60, 62], best = sizes.reduce((a, b) => (Math.abs(b - st.circ) < Math.abs(a - st.circ) ? b : a));
      $(el, '[data-r="out"]').innerHTML = `<b>Cz</b>: <span style="color:${NI}">${f(st.ni / 2)} behind the nasion</span> <i>and</i> <span style="color:${LR}">${f(st.lr / 2)} from either ear</span><br>
        <b>Fpz</b>: <span style="color:${NI}">${f(st.ni / 10)} above the nasion</span><br><b>T7/T8</b>: <span style="color:${LR}">${f(st.lr / 10)} above each ear</span><br>
        <b>Cap</b>: <span style="color:${CIR}">closest size ≈ <b>${best} cm</b></span> <span class="muted small">(use your lab's cap set; between sizes, try both)</span>`; };
    ["circ", "ni", "lr"].forEach((k) => V.bind(el, `[data-r="${k}"]`, (v) => { st[k] = v; draw(); }, (v) => v + " cm"));
    this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- Aurora signal optimisation simulator ---------- */
  const LVL = { sig: (v) => (v > 3 ? 0 : v > 0.5 ? 1 : 2), cv: (v) => (v < 2.5 ? 0 : v < 7.5 ? 1 : 2), dn: (v) => (v >= 3 && v <= 12 ? 0 : v > 12 && v <= 20 ? 1 : 2) };
  const COL = [OK, WARN, BAD], NAME = ["excellent", "acceptable", "critical"];
  W("optim", { init(el) {
    el.innerHTML = `<div class="row" style="height:100%;gap:28px"><div class="col" style="width:900px"><div class="plotbox grow" style="position:relative"><canvas class="plot" data-r="c"></canvas><div class="tip" data-r="tip"></div></div>
      <div class="ctl"><span class="seg" data-r="view"><button data-v="sig" class="on">signal level</button><button data-v="cv">C.V.</button><button data-v="dn">dark noise</button></span><span class="hint" data-r="def">click an optode to fix it</span></div></div>
      <div class="col grow"><div class="ctl"><button class="btn primary" data-r="run">▶ Run signal optimisation</button><button class="btn" data-r="new">New participant</button></div>
      <div class="ctl"><label><input type="checkbox" data-r="cap"> overcap on</label><label><input type="checkbox" data-r="lights" checked> room lights on</label></div>
      <div class="ctl" data-r="tool"><span class="seg" data-r="act"><button data-v="hair" class="on">part hair</button><button data-v="seat">re-seat / half-turn spring top</button></span></div>
      <div class="grid3" data-r="score" style="gap:12px"></div><div class="card small" data-r="log" style="flex:1;overflow:hidden"></div></div></div>`;
    const cv = $(el, '[data-r="c"]'), tip = $(el, '[data-r="tip"]');
    const opt = [...MOTOR.S.map((n, i) => ({ id: "S" + (i + 1), lab: n, src: true })), ...MOTOR.D.map((n, i) => ({ id: "D" + (i + 1), lab: n, src: false }))];
    const CH = [[1, 1], [1, 2], [1, 3], [2, 1], [2, 3], [2, 4], [3, 2], [3, 3], [4, 3], [4, 4], [5, 5], [5, 6], [5, 7], [6, 5], [6, 7], [6, 8], [7, 6], [7, 7], [8, 7], [8, 8]];
    const st = { view: "sig", act: "hair", cap: false, lights: true, seed: 11, clock: 0, ran: false, res: null, log: [] };
    const newP = () => { const r = V.rng(st.seed); opt.forEach((o) => { o.hair = r() < 0.55 ? 0.4 + 0.6 * r() : 0.1 * r(); o.loose = r() < 0.2; o.exposed = r(); }); st.clock = 0; st.ran = false; st.res = null; st.log = ["New participant: fit the cap, then run optimisation."]; };
    const measure = () => { const r = V.rng(st.seed * 7 + st.clock); const get = (id) => opt.find((o) => o.id === id);
      const amb = st.lights && !st.cap ? 1 : st.lights || !st.cap ? 0.3 : 0.05;
      const dn = {}; opt.filter((o) => !o.src).forEach((o) => (dn[o.id] = 4 + 6 * r() + amb * o.exposed * 28 + (o.loose ? 6 * amb : 0)));
      const ch = CH.map(([s, d]) => { const S = get("S" + s), D = get("D" + d), q = (1 - 0.85 * S.hair) * (1 - 0.85 * D.hair) * (S.loose ? 0.25 : 1) * (D.loose ? 0.25 : 1);
        const sig = 9 * q * (0.7 + 0.6 * r()), cvv = 0.8 + 1.5 * r() + (S.loose || D.loose ? 9 : 0) + 4 * (1 - q) + (dn["D" + d] > 20 ? 3 : 0); return { s, d, sig, cv: cvv }; });
      return { ch, dn }; };
    const draw = () => { const h = new V.Head(cv, { cy: 0.06 }); h.R = Math.min((h.w - 40) / 1.9, (h.h - 40) / 0.82); h.clear(); const g = h.g, [cx, cy] = h.P([0, 0]);
      g.save(); g.strokeStyle = "#c9c2b4"; g.lineWidth = 2; g.setLineDash([6, 6]); g.beginPath(); g.arc(cx, cy, h.R, Math.PI * 0.9, Math.PI * 2.1); g.stroke(); g.restore();
      const P = (o) => POS.xy[o.lab], R = st.res;
      CH.forEach(([s, d], k) => { const a = opt[s - 1], b = opt[8 + d - 1]; let col = "#b9b3a7";
        if (R && st.view !== "dn") { const c = R.ch[k]; col = COL[st.view === "sig" ? LVL.sig(c.sig) : LVL.cv(c.cv)]; } h.seg(P(a), P(b), { color: col, w: 9 }); });
      opt.forEach((o) => { let col = o.src ? HBO : HBR; if (R && st.view === "dn" && !o.src) col = COL[LVL.dn(R.dn[o.id])];
        h.dot(P(o), { r: o.src ? 17 : 15, square: !o.src, color: col, label: o.id, lsize: 12, stroke: o.hair > 0.35 || o.loose ? "#111" : "#fff", lw: o.hair > 0.35 || o.loose ? 1 : 2 }); });
      h.g.fillStyle = "#3d4350"; h.g.font = '700 20px "Avenir Next"'; h.g.fillText(R ? { sig: "Signal level (mV)", cv: "Coefficient of variation (%)", dn: "Dark noise per detector (µV)" }[st.view] : "Not optimised yet", 16, 30);
      const cnt = [0, 0, 0]; if (R) R.ch.forEach((c) => cnt[Math.max(LVL.sig(c.sig), LVL.cv(c.cv))]++);
      const dnBad = R ? Object.values(R.dn).filter((v) => LVL.dn(v) === 2).length : 0;
      const card = (v, l, c) => `<div class="card" style="padding:12px 16px"><div class="big" style="font-size:52px;color:${c}">${v}</div><div class="small">${l}</div></div>`;
      $(el, '[data-r="score"]').innerHTML = card(R ? cnt[0] : "–", "excellent channels", OK) + card(R ? cnt[1] : "–", "acceptable", WARN) + card(R ? cnt[2] : "–", "critical", BAD) +
        card(R ? dnBad : "–", "detectors: critical dark noise", BAD) + card(Math.floor(st.clock / 60) + ":" + String(st.clock % 60).padStart(2, "0"), "set-up time used", "#16181d") + card(R && cnt[2] === 0 && dnBad === 0 ? "✓" : "…", "ready to record?", R && cnt[2] === 0 && dnBad === 0 ? OK : "#9aa0ab");
      $(el, '[data-r="log"]').innerHTML = st.log.slice(-7).map((l) => `<div>${l}</div>`).join(""); };
    const run = () => { st.clock += 30; st.res = measure(); st.ran = true; st.log.push(`⏱ optimisation run (${st.res.ch.length} channels)`); draw(); };
    cv.addEventListener("click", (e) => { const [x, y] = V.local(e, cv); const h = new V.Head(cv, { cy: 0.06 }); h.R = Math.min((h.w - 40) / 1.9, (h.h - 40) / 0.82);
      let b = null, bd = 26; opt.forEach((o) => { const [px, py] = h.P(POS.xy[o.lab]); const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; b = o; } }); if (!b) return;
      st.clock += 20; if (st.act === "hair") { b.hair = Math.max(0, b.hair - 0.45); st.log.push(`${b.id} (${b.lab}): parted hair under the grommet`); } else { b.loose = false; st.log.push(`${b.id} (${b.lab}): re-seated, spring top half-turn`); }
      if (st.res) st.log.push("<span class='muted'>re-run optimisation to update the values</span>"); draw(); });
    cv.addEventListener("pointermove", (e) => { if (!st.res) { tip.style.display = "none"; return; } const [x, y] = V.local(e, cv); const h = new V.Head(cv, { cy: 0.06 }); h.R = Math.min((h.w - 40) / 1.9, (h.h - 40) / 0.82);
      let best = null, bd = 22; CH.forEach(([s, d], k) => { const a = h.P(POS.xy[opt[s - 1].lab]), b = h.P(POS.xy[opt[8 + d - 1].lab]); const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const dd = Math.hypot(m[0] - x, m[1] - y); if (dd < bd) { bd = dd; best = k; } });
      if (best === null) { tip.style.display = "none"; return; } const c = st.res.ch[best]; tip.style.display = "block"; tip.style.left = x + 14 + "px"; tip.style.top = y + 8 + "px";
      tip.innerHTML = `S${c.s}–D${c.d}: ${c.sig.toFixed(2)} mV (${NAME[LVL.sig(c.sig)]}) · C.V. ${c.cv.toFixed(1)} % (${NAME[LVL.cv(c.cv)]})`; });
    $(el, '[data-r="run"]').onclick = run; $(el, '[data-r="new"]').onclick = () => { st.seed++; newP(); draw(); };
    $(el, '[data-r="cap"]').onchange = (e) => { st.cap = e.target.checked; st.clock += 15; st.log.push(st.cap ? "overcap on" : "overcap off"); draw(); };
    $(el, '[data-r="lights"]').onchange = (e) => { st.lights = e.target.checked; st.log.push(st.lights ? "lights on" : "lights dimmed"); draw(); };
    const DEF = { sig: "signal level: light reaching each detector", cv: "C.V.: how much each signal wobbles", dn: "dark noise: detector reading with sources off (room light, electronics)" };
    seg(el, "view", (v) => { st.view = v; $(el, '[data-r="def"]').textContent = DEF[v] + " · click an optode to fix it"; draw(); }); seg(el, "act", (v) => (st.act = v));
    newP(); this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- threshold classifier ---------- */
  W("thresholds", { init(el) {
    el.innerHTML = `<div class="col" style="gap:16px">${[["sig", "Signal level", 0, 8, 0.05, 2, "mV", "How much source light reaches the detector. Low = hair or poor contact."],
      ["cv", "Coefficient of variation", 0, 15, 0.1, 5, "%", "How much the signal wobbles: its SD as a % of its mean. High = loose optode or movement."],
      ["dn", "Dark noise", 0, 30, 0.5, 15, "µV", "What a detector reads with every source off: its own electronic noise plus room light leaking in. High = cover the cap, dim the lights."]].map(([k, l, a, b, s, v, u, d]) =>
      `<div><b>${l}</b><div class="small muted" style="font-size:19px;line-height:1.3;margin-top:2px">${d}</div><div class="row" style="align-items:center;gap:12px;margin-top:4px;flex-wrap:nowrap"><label class="ctl" style="gap:10px;flex-wrap:nowrap;font-size:22px"><input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}" value="${v}" style="width:200px"><output data-u="${u}" style="min-width:86px;white-space:nowrap"></output></label><span class="pill" data-o="${k}" style="font-size:20px;padding:4px 14px"></span></div></div>`).join("")}</div>`;
    $$(el, "input").forEach((i) => { const f = () => { const v = +i.value, k = i.dataset.k, l = LVL[k](v), o = $(el, `[data-o="${k}"]`); i.parentElement.querySelector("output").textContent = v + " " + i.parentElement.querySelector("output").dataset.u; o.textContent = NAME[l]; o.className = "pill " + ["tag-ok", "tag-warn", "tag-bad"][l]; }; i.addEventListener("input", f); f(); }); } });

  /* ---------- sampling rate vs LED pulse ---------- */
  W("srate", { init(el) {
    el.innerHTML = `<div class="col" style="height:100%;gap:14px"><div class="ctl"><label>sampling rate <input type="range" data-r="fs" min="1" max="20" step="0.5" value="8"><output></output></label>
      <label>illumination steps <input type="range" data-r="st" min="1" max="16" value="8"><output></output></label></div>
      <div class="row grow" style="gap:24px"><div class="plotbox grow"><canvas class="plot" data-r="c"></canvas></div><div class="col" style="width:460px" data-r="out"></div></div></div>`;
    const p = new V.Plot($(el, '[data-r="c"]'), { pad: [70, 20, 30, 56] }), st = { fs: 8, st: 8 };
    const draw = () => { const sig = (t) => 0.6 * Math.sin(2 * Math.PI * 1.1 * t) + 0.35 * Math.sin(2 * Math.PI * 0.25 * t), T = 8, tt = Float64Array.from({ length: 800 }, (_, i) => (i * T) / 800);
      const pulse = 1000 / (st.fs * st.st), noise = 0.5 * Math.sqrt(12.5 / pulse), r = V.rng(5), ts = [], ys = []; for (let t = 0; t < T; t += 1 / st.fs) { ts.push(t); ys.push(sig(t) + noise * 0.25 * r.n()); }
      p.clear().x(0, T).y(-1.8, 1.8).frame({ xlabel: "time (s)", ylabel: "signal (a.u.)", title: "true heartbeat + breathing (grey) and what you sample" });
      p.line(tt, Array.from(tt, sig), { color: GREY, w: 2 }); p.line(ts, ys, { color: HBO, w: 2.5 }); p.dots(ts, ys, { color: HBO, r: 4 });
      const card = (v, l, c) => `<div class="card" style="padding:14px 18px"><div class="big" style="font-size:56px;margin-bottom:8px;color:${c || "inherit"}">${v}</div><div class="small">${l}</div></div>`;
      $(el, '[data-r="out"]').innerHTML = card(pulse.toFixed(1) + " ms", "LED pulse = 1 / (rate × steps)") + card((100 * pulse / (1000 / (8 * 8))).toFixed(0) + " %", "light per sample vs 8 Hz × 8 steps", pulse < 10 ? BAD : OK) +
        card(st.fs >= 3 ? "yes" : "no", "heartbeat (~1.1 Hz) resolvable? needs > 2.2 Hz", st.fs >= 3 ? OK : BAD) + `<p class="hint">Faster isn't better: shorter pulses mean less light. Pick it in pilots, then keep it fixed for every participant.</p>`; };
    V.bind(el, '[data-r="fs"]', (v) => { st.fs = v; draw(); }, (v) => v + " Hz"); V.bind(el, '[data-r="st"]', (v) => { st.st = v; draw(); });
    this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- LSL marker simulator ---------- */
  W("lsl", { init(el) {
    el.innerHTML = `<div class="col" style="height:100%;gap:18px"><div class="row" style="gap:24px">
      <div class="card" style="flex:1"><h3>Stimulus PC (pylsl outlet)</h3><div class="ctl"><label>stream name <input type="text" data-r="out" value="Trigger" style="width:200px"></label></div>
        <div class="ctl" style="margin-top:12px"><button class="btn" data-m="1">1 rest</button><button class="btn" data-m="2">2 left</button><button class="btn" data-m="3">3 right</button><button class="btn" data-m="10">10 start</button><button class="btn" data-m="11">11 end</button></div>
        <div class="ctl" style="margin-top:12px"><label>custom <input type="text" data-r="cust" value="300" style="width:140px"></label><button class="btn" data-r="send">send</button><button class="btn" data-r="auto">▶ run paradigm</button></div></div>
      <div class="card" style="width:220px;display:flex;flex-direction:column;justify-content:center;align-items:center"><div style="font-size:60px">⇄</div><div class="small">same network</div><label class="small"><input type="checkbox" data-r="net" checked> connected</label></div>
      <div class="card" style="flex:1"><h3>Aurora (Trigger in)</h3><div class="ctl"><label>Trigger in name <input type="text" data-r="in" value="Trigger" style="width:200px"></label><button class="btn" data-r="test">Test connection</button></div>
        <p class="small" data-r="status" style="margin-top:12px"></p><label class="small"><input type="checkbox" data-r="rec" checked> LabRecorder also recording (.xdf)</label></div></div>
      <div class="plotbox" style="height:170px"><canvas class="plot" data-r="tl"></canvas></div><div class="grow" style="overflow:hidden"><table class="t" data-r="log" style="font-size:21px"></table></div></div>`;
    const tl = new V.Plot($(el, '[data-r="tl"]'), { pad: [40, 20, 20, 44] }), log = []; let t0 = performance.now(), auto = null;
    const ok = () => $(el, '[data-r="net"]').checked && $(el, '[data-r="out"]').value === $(el, '[data-r="in"]').value;
    const status = () => { const s = $(el, '[data-r="status"]'), a = $(el, '[data-r="out"]').value, b = $(el, '[data-r="in"]').value;
      s.innerHTML = ok() ? `<span class="pill tag-ok">resolving stream "${b}"</span>` : a.toLowerCase() === b.toLowerCase() && a !== b ? `<span class="pill tag-bad">no stream "${b}": names are case-sensitive ("${a}")</span>` : `<span class="pill tag-bad">no stream named "${b}" found</span>`; };
    const draw = () => { const now = (performance.now() - t0) / 1000; tl.clear().x(Math.max(0, now - 60), Math.max(60, now)).y(0, 1).frame({ xlabel: "Aurora time (s)", yticks: [], grid: false });
      log.forEach((m) => { if (!m.rx) return; tl.vline(m.t, { color: m.stored === 12 && m.val !== "12" ? BAD : [GREY, GREY, HBR, AMB][m.stored] || "#3d4350", dash: [], w: 3, label: String(m.stored), dy: 10, size: 20 }); });
      $(el, '[data-r="log"]').innerHTML = `<tr><th>sent at (LSL clock)</th><th>value sent</th><th>Aurora stored</th><th>.tri / _lsl.tri</th><th>XDF (LabRecorder)</th></tr>` +
        log.slice(-5).reverse().map((m) => `<tr><td class="mono">${m.t.toFixed(3)} s</td><td class="mono">${m.val}</td><td>${m.rx ? `<b class="mono" style="color:${m.stored === 12 && m.val !== "12" ? BAD : "inherit"}">${m.stored}</b>${m.stored === 12 && m.val !== "12" ? " (fallback)" : ""}` : `<span style="color:${BAD}">lost</span>`}</td><td>${m.rx ? "✓" : "–"}</td><td>${m.xdf ? "✓ raw value" : "–"}</td></tr>`).join(""); };
    const send = (val) => { const t = (performance.now() - t0) / 1000, n = Number(val), valid = Number.isInteger(n) && n >= 0 && n <= 255, rx = ok();
      log.push({ t, val: String(val), rx, stored: valid ? n : 12, xdf: $(el, '[data-r="rec"]').checked && $(el, '[data-r="net"]').checked }); draw(); };
    $$(el, "[data-m]").forEach((b) => (b.onclick = () => send(b.dataset.m))); $(el, '[data-r="send"]').onclick = () => send($(el, '[data-r="cust"]').value.trim());
    $(el, '[data-r="test"]').onclick = () => { status(); if (ok()) send(1); };
    ["out", "in"].forEach((k) => $(el, `[data-r="${k}"]`).addEventListener("input", status)); $(el, '[data-r="net"]').onchange = status;
    $(el, '[data-r="auto"]').onclick = (e) => { if (auto) { clearInterval(auto); auto = null; e.target.textContent = "▶ run paradigm"; return; } let k = 0; send(10); e.target.textContent = "■ stop";
      auto = setInterval(() => { k++; send(k % 2 ? (Math.random() < 0.5 ? 2 : 3) : 1); }, 2500); };
    setInterval(() => { if (el.closest("section").classList.contains("active")) draw(); }, 500);
    this.status = status; this.draw = draw; }, enter() { this.status(); this.draw(); } });

  /* ---------- quality inspector (synthetic channels) ---------- */
  const KINDS = { good: "good contact", hair: "poor contact (hair)", motion: "motion artifacts", light: "ambient light leak", sat: "saturated detector", flat: "dead / disconnected" };
  W("quality", { init(el) {
    el.innerHTML = `<div class="col" style="height:100%;gap:14px"><div class="ctl"><span class="seg" data-r="k">${Object.entries(KINDS).map(([k, v], i) => `<button data-v="${k}" ${i ? "" : 'class="on"'}>${v}</button>`).join("")}</span></div>
      <div class="ctl"><button class="btn primary" data-r="myst">mystery channel</button><button class="btn" data-r="rev">reveal</button><span class="readout" data-r="what"></span></div>
      <div class="row grow" style="gap:20px"><div class="col grow" style="gap:14px"><div class="plotbox grow"><canvas class="plot" data-r="raw"></canvas></div><div class="plotbox grow"><canvas class="plot" data-r="card"></canvas></div></div>
      <div class="col" style="width:400px;gap:12px" data-r="m"></div></div></div>`;
    const fs = 10, T = 60, n = fs * T, raw = new V.Plot($(el, '[data-r="raw"]'), { pad: [80, 20, 30, 50] }), card = new V.Plot($(el, '[data-r="card"]'), { pad: [80, 20, 30, 50] });
    const st = { kind: "good", hidden: false, seed: 1 };
    const gen = (kind, seed) => { const r = V.rng(seed), t = Float64Array.from({ length: n }, (_, i) => i / fs), hr = 1.0 + 0.3 * r(), ph = r() * 6;
      const phys = (i) => 0.012 * Math.sin(2 * Math.PI * hr * t[i] + ph) + 0.01 * Math.sin(2 * Math.PI * 0.25 * t[i]) + 0.008 * Math.sin(2 * Math.PI * 0.1 * t[i] + 1);
      const mk = (k, amp) => Float64Array.from(t, (_, i) => { let v = 1 + amp * phys(i) * (kind === "hair" ? 0.15 : 1) + 0.0015 * r.n() * (kind === "hair" ? 8 : 1);
        if (kind === "hair") v += 0.07 * r.n(); if (kind === "light") v += 0.02 * Math.sin(2 * Math.PI * 4.7 * t[i] + k) + 0.006 * r.n();
        if (kind === "motion") { [14, 31, 47].forEach((s) => { const d = t[i] - s; if (d > 0) v += (s === 31 ? 0.06 : 0.12 * Math.exp(-d * 2)) * (k ? 1 : 1.3); }); }
        if (kind === "sat") v = Math.min(v, 1.004); if (kind === "flat") v = 1 + 0.0004 * r.n(); return v; });
      return { a: mk(0, 0.9), b: mk(1, 1.2), level: { good: 4.2, hair: 0.35, motion: 3.1, light: 2.4, sat: 9.9, flat: 0.01 }[kind] }; };
    const draw = () => { const g = gen(st.kind, st.seed), cA = V.bandpass(g.a, fs, 0.7, 1.45), cB = V.bandpass(g.b, fs, 0.7, 1.45), sci = V.corr(cA, cB);
      const w = V.welch(cA, fs, 256); let pk = 0; w.p.forEach((v, k) => { if (w.f[k] > 0.7 && w.f[k] < 1.45) pk = Math.max(pk, v); }); const tot = w.p.reduce((a, b) => a + b, 0) * (w.f[1] - w.f[0]);
      const psp = pk * (w.f[1] - w.f[0]) / (tot || 1), cvv = st.kind === "flat" ? NaN : 100 * V.std(g.a.slice(0, 15)) / V.mean(g.a.slice(0, 15));
      const lo = Math.min(...g.a, ...g.b), hi = Math.max(...g.a, ...g.b);
      raw.clear().x(0, T).y(lo - 0.005, hi + 0.005).frame({ xlabel: "time (s)", ylabel: "intensity / mean", title: "raw intensity, both wavelengths" }); raw.line({ t0: 0, dt: 1 / fs }, g.a, { color: "#7048c8", w: 1.6 }); raw.line({ t0: 0, dt: 1 / fs }, g.b, { color: "#0f8a8a", w: 1.6 });
      const za = V.std(cA) || 1, zb = V.std(cB) || 1; card.clear().x(20, 30).y(-3.5, 3.5).frame({ xlabel: "time (s), 10 s zoom", ylabel: "z", title: "heartbeat band (0.7–1.45 Hz)" });
      card.line({ t0: 0, dt: 1 / fs }, cA.map((v) => v / za), { color: "#7048c8", w: 2.4 }); card.line({ t0: 0, dt: 1 / fs }, cB.map((v) => v / zb), { color: "#0f8a8a", w: 2.4 });
      const m = (lab, v, tag, cls) => `<div class="card" style="padding:12px 18px"><div class="small muted">${lab}</div><div class="big" style="font-size:50px">${v}</div><span class="pill ${cls}">${tag}</span></div>`;
      const keep = st.kind === "good";
      $(el, '[data-r="m"]').innerHTML = m("SCI (760 vs 850 heartbeat r)", isFinite(sci) ? sci.toFixed(2) : "–", sci >= 0.75 ? "≥ 0.75 good" : "< 0.75 poor", sci >= 0.75 ? "tag-ok" : "tag-bad") +
        m("signal level (Aurora)", g.level.toFixed(2) + " mV", g.level > 9 ? "near saturation" : NAME[LVL.sig(g.level)], g.level > 9 ? "tag-bad" : ["tag-ok", "tag-warn", "tag-bad"][LVL.sig(g.level)]) + (isNaN(cvv) ? m("C.V. (1.5 s)", "–", "no light: undefined", "tag-bad") : m("C.V. (1.5 s)", cvv.toFixed(1) + " %", NAME[LVL.cv(cvv)], ["tag-ok", "tag-warn", "tag-bad"][LVL.cv(cvv)])) +
        (st.hidden ? `<div class="card"><b>Keep or reject?</b> Vote, then reveal.</div>` : `<div class="card" style="border-color:${keep ? OK : BAD}"><b>${keep ? "Keep" : "Fix or reject"}</b><br><span class="small">${{ good: "Pulse visible, both wavelengths agree.", hair: "Little light, no shared pulse: part the hair, reseat.", motion: "Spikes/shifts: note the time, consider correction or exclusion.", light: "Fast oscillation, high dark noise: overcap, dim lights.", sat: "Clipped peaks: brightness too high (re-run optimisation).", flat: "No physiology at all: check cable / optode." }[st.kind]}</span></div>`);
      $(el, '[data-r="what"]').textContent = st.hidden ? "channel ??? (PSP " + psp.toFixed(2) + ")" : `${KINDS[st.kind]} · PSP ${psp.toFixed(2)}`; };
    seg(el, "k", (v) => { st.kind = v; st.hidden = false; draw(); });
    $(el, '[data-r="myst"]').onclick = () => { const ks = Object.keys(KINDS); st.kind = ks[Math.floor(Math.random() * ks.length)]; st.seed = Math.floor(Math.random() * 1000); st.hidden = true; $$(el, '[data-r="k"] button').forEach((b) => b.classList.remove("on")); draw(); };
    $(el, '[data-r="rev"]').onclick = () => { st.hidden = false; $$(el, '[data-r="k"] button').forEach((b) => b.classList.toggle("on", b.dataset.v === st.kind)); draw(); };
    this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- Aurora output files ---------- */
  const FILES = [["2026-12-09_001/", "One folder per recording (date_run).", ""], ["…_001.snirf", "Standard file: data, probe, stimuli. <b>Use this for analysis and sharing.</b>", "MNE read_raw_snirf · Homer3 SnirfClass · MATLAB/h5py"],
    ["…_001.wl1 / .wl2", "Raw detector readings per wavelength (760 / 850 nm), NIRx native.", "MNE read_raw_nirx (whole folder)"], ["…_001_config.hdr, .config_json", "Header: sampling rate, channel list, triggers, settings.", "text editor · read_raw_nirx"],
    ["…_001_probeInfo.mat", "Probe geometry for the montage.", "MATLAB · NIRS toolboxes"], ["digpts.txt", "Optode positions (template or digitised) for AtlasViewer.", "AtlasViewer · Homer3"],
    ["…_001.tri", "Triggers with sample index: hardware/TTL.", "text editor"], ["…_001_lsl.tri", "LSL and manual markers.", "text editor · read_raw_nirx"], ["…_001_description.json", "Subject information.", "text editor"],
    ["…_001.nirs", "Homer2-style MATLAB file (legacy).", "Homer2/3 · load('-mat')"], ["…_001.acc", "Accelerometer (if recorded).", "text / toolboxes"], ["XXX.xdf (LabRecorder)", "Every LSL stream together on one clock: markers, Aurora data, EEG, eye-tracking…", "pyxdf · MNE (via pyxdf) · EEGLAB"]];
  W("files", { init(el) {
    el.innerHTML = `<div class="row" style="height:100%;gap:30px"><div class="col" style="width:640px;gap:8px">${FILES.map((f, i) => `<button class="btn" data-i="${i}" style="text-align:left;font-family:var(--mono);font-size:21px;padding:8px 16px;${i ? "margin-left:30px" : ""}">${f[0]}</button>`).join("")}</div>
      <div class="col grow"><div class="card" style="font-size:30px;min-height:240px" data-r="d"></div><div class="card small" style="border-color:${WARN};background:#fff6e2"><b>Standalone / Wi-Fi mode:</b> before a new session the device deletes its oldest recordings until ~1.5 GB is free. Download onboard data after every session. Back up raw data to two places.</div></div></div>`;
    const pick = (i) => { $$(el, "[data-i]").forEach((b) => b.classList.toggle("on", +b.dataset.i === i)); const f = FILES[i]; $(el, '[data-r="d"]').innerHTML = `<div class="mono" style="font-size:28px;margin-bottom:14px">${f[0]}</div><p>${f[1]}</p>${f[2] ? `<p class="small muted">Read with: ${f[2]}</p>` : ""}`; };
    $$(el, "[data-i]").forEach((b) => (b.onclick = () => pick(+b.dataset.i))); pick(1); } });

  /* ---------- troubleshooting ---------- */
  const TROUBLE = [["Red signal level on a few channels", ["Hair under the grommet: move it away with a blunt tool", "Gently move the head so the optodes comb through the hair", "Half-turn the spring tops (dual-tip optodes)", "Check the optode is in the right hole for the montage"]],
    ["Red signal level on a whole region", ["Cap shifted or wrong size: recheck Cz and cap size", "Cable pulling the optodes: cable trees, stabilisers, Velcro strap", "Thick/dark hair: more patience, part hair systematically"]],
    ["Critical dark noise", ["Ambient light: overcap or opaque shower cap", "Dim the room lights, close blinds", "Check detector type in Settings → Preferences (sets thresholds)"]],
    ["High C.V. but good signal level", ["Participant moving or talking: wait, then re-run", "Loose optode: re-seat; check stabiliser links"]],
    ["Channel saturates", ["Re-run signal optimisation (it re-adjusts source brightness)", "Make sure optode isn't touching a neighbouring source"]],
    ["No triggers arriving", ["LSL names must match exactly (case-sensitive)", "Same network? Firewall? Press Test connection", "Marker must be an integer 0–255 (else stored as 12)", "TTL: check the trigger cable / parallel port adaptor"]]];
  W("trouble", { init(el) {
    el.innerHTML = `<div class="row" style="height:100%;gap:30px"><div class="col" style="width:620px;gap:12px">${TROUBLE.map((t, i) => `<button class="btn" data-i="${i}" style="text-align:left">${t[0]}</button>`).join("")}</div><div class="card grow" data-r="d"></div></div>`;
    const pick = (i) => { $$(el, "[data-i]").forEach((b) => b.classList.toggle("on", +b.dataset.i === i)); $(el, '[data-r="d"]').innerHTML = `<h3 style="font-size:34px">${TROUBLE[i][0]}</h3><ul class="check">${TROUBLE[i][1].map((x) => `<li>${x}</li>`).join("")}</ul>`; $$(el, ".check li").forEach((li) => (li.onclick = () => li.classList.toggle("done"))); };
    $$(el, "[data-i]").forEach((b) => (b.onclick = () => pick(+b.dataset.i))); pick(0); } });
})();
