/* Session 2: the GLM from first principles. One idea per slide, each with one live plot.
   Runs on window.PIPE (the MNE fNIRS motor recording) and the helpers in viz.js (V.ols, V.arFit, V.convolveBoxcar, ...).
   Task regressors are scaled to a peak of 1 on these slides, so β reads as "the size of the response's peak, in µM". */
(function () {
  const P = window.PIPE; if (!P) return;
  const W = Deck.widget, HBO = "#d1343e", HBR = "#2563b8", AMB = "#d98a04", GREY = "#9aa0ab";
  const $ = (el, s) => el.querySelector(s), $$ = (el, s) => [...el.querySelectorAll(s)];
  const pairIdx = (sd) => P.pairs.findIndex((p) => p.sd === sd);
  const longOpts = (sel) => P.longOrdered.map((pi) => `<option value="${pi}" ${pi === sel ? "selected" : ""}>${P.label(pi)} (${P.pairs[pi].hemi})</option>`).join("");
  const DEF = pairIdx("S1_D1");            // left motor cortex: responds to right-hand tapping
  const CONDS = [1, 2, 3];                 // Control, Tapping/Left, Tapping/Right (columns 0, 1, 2 of P.design)
  const condOpts = (sel) => CONDS.map((c) => `<option value="${c}" ${c === sel ? "selected" : ""}>${P.condName(c)}</option>`).join("");
  const short = (c) => P.condName(c).replace("Tapping/", "Tap ");
  const peakOf = (x) => { let m = 0; for (const v of x) if (Math.abs(v) > m) m = Math.abs(v); return m || 1; };

  // two-sided p-value from a t-value; with thousands of samples the t distribution is practically normal
  const erfc = (x) => { const t = 1 / (1 + 0.3275911 * x), y = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))); return y * Math.exp(-x * x); };
  const pOf = (t) => erfc(Math.abs(t) / Math.SQRT2);
  const fmtP = (p) => (p < 0.001 ? "< 0.001" : p.toFixed(3));
  const tTag = (t) => (Math.abs(t) >= 1.96 ? `<span class="pill tag-ok" style="font-size:18px;padding:2px 10px">p &lt; 0.05</span>` : `<span class="pill" style="font-size:18px;padding:2px 10px">n.s.</span>`);

  // seeded noise, so every reload shows the same "data"
  const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let z = Math.imul(seed ^ (seed >>> 15), 1 | seed); z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z; return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };   // mulberry32
  const gauss = (r) => { let s = 0; for (let k = 0; k < 6; k++) s += r(); return (s - 3) * Math.SQRT2; };
  const ease = (k) => 1 - (1 - k) ** 3;

  /* ---------- start here: the signal is a mix; the GLM finds how much of each ingredient (toy data) ---------- */
  W("glmmix", { init(el) {
    const fs = 4, T = 240, n = T * fs, t = Float64Array.from({ length: n }, (_, i) => i / fs);
    const task = (() => { const x = V.convolveBoxcar(n, fs, [15, 55, 95, 135, 175, 210], 10, 5); const m = peakOf(x); return x.map((v) => v / m); })();
    const drift = t.map((v) => Math.sin((2 * Math.PI * v) / 320 + 0.5));
    const scalp = t.map((v) => Math.sin(2 * Math.PI * 0.1 * v) * (0.65 + 0.35 * Math.sin((2 * Math.PI * v) / 70)));
    const ING = [{ name: "response to tapping", sub: "the brain: what you want", x: task, col: HBO },
                 { name: "slow drift", sub: "instrument, posture", x: drift, col: "#7a5c2e" },
                 { name: "scalp signal", sub: "Mayer waves, skin blood flow", x: scalp, col: "#2f7d8c" }];
    el.innerHTML = `<div class="col" style="height:100%;gap:8px">
      <div class="ctl"><button class="btn" data-r="fit">▶ GLM: find the amounts</button><button class="btn" data-r="zero">reset to 0</button><button class="btn" data-r="new">new hidden recipe</button></div>
      <div class="plotbox" style="height:300px"><canvas class="plot" data-r="pl"></canvas></div>
      ${ING.map((g, k) => `<div class="row" style="gap:14px;align-items:center;height:86px"><div style="width:250px;line-height:1.15"><b style="color:${g.col};font-size:22px">${g.name}</b><br><span class="muted" style="font-size:17px">${g.sub}</span></div>
        <div class="plotbox grow" style="height:86px"><canvas class="plot" data-r="c${k}"></canvas></div>
        <label style="width:300px;font-size:21px">amount β<sub>${k + 1}</sub> <input type="range" data-r="b${k}" min="0" max="1.5" step="0.01" value="0" style="width:130px"><output></output></label></div>`).join("")}
      <div class="readout" data-r="ro" style="font-size:22px"></div></div>`;
    const pl = new V.Plot($(el, '[data-r="pl"]'), { pad: [70, 20, 14, 40] }), sm = ING.map((_, k) => new V.Plot($(el, `[data-r="c${k}"]`), { pad: [10, 10, 6, 6] }));
    let truth, y, b = [0, 0, 0], solved = false, anim = 0;
    const make = (seed) => { const r = rng(seed); truth = [0.3 + Math.round(r() * 6) / 10, 0.5 + Math.round(r() * 8) / 10, 0.2 + Math.round(r() * 6) / 10];
      y = Float64Array.from({ length: n }, (_, i) => truth[0] * task[i] + truth[1] * drift[i] + truth[2] * scalp[i] + 0.2 * gauss(r)); };
    const lsq = () => V.ols(ING.map((g) => g.x), y).beta;
    const draw = () => { const mix = Float64Array.from({ length: n }, (_, i) => b[0] * task[i] + b[1] * drift[i] + b[2] * scalp[i]);
      let sse = 0, sst = 0; const my = V.mean(y); for (let i = 0; i < n; i++) { sse += (y[i] - mix[i]) ** 2; sst += (y[i] - my) ** 2; }
      pl.clear().x(0, T).y(-2.4, 2.6).frame({ xlabel: "time (s)", ylabel: "HbO (a.u.)" });
      pl.line({ t0: 0, dt: 1 / fs }, y, { color: GREY, w: 2 }); pl.line({ t0: 0, dt: 1 / fs }, mix, { color: "#1f2430", w: 3 });
      pl.legend([["measured signal (the only thing you record)", GREY], ["your mix: β₁·response + β₂·drift + β₃·scalp", "#1f2430"]]);
      ING.forEach((g, k) => { sm[k].clear().x(0, T).y(-1.6, 1.6); sm[k].hline(0, { color: "#d8d2c6", dash: [] });
        sm[k].line({ t0: 0, dt: 1 / fs }, g.x, { color: g.col, w: 1.2, alpha: 0.35 }); sm[k].line({ t0: 0, dt: 1 / fs }, g.x.map((v) => v * b[k]), { color: g.col, w: 3 }); });
      const pct = Math.max(0, 100 * (1 - sse / sst)), near = b.every((v, k) => Math.abs(v - truth[k]) < 0.06);
      $(el, '[data-r="ro"]').innerHTML = `mismatch Σ(signal − mix)² = <b>${sse.toFixed(0)}</b> · your mix explains <b>${pct.toFixed(0)}%</b> of the signal` +
        (solved ? ` · hidden recipe was <b>${truth.map((v) => v.toFixed(1)).join(" / ")}</b>: GLM found <b>${b.map((v) => v.toFixed(2)).join(" / ")}</b> <span class="pill tag-ok">recovered</span>` : near ? ` <span class="pill tag-ok">very close!</span>` : ""); };
    const bEls = ING.map((_, k) => V.bind(el, `[data-r="b${k}"]`, (v) => { b[k] = v; solved = false; draw(); }, (v) => v.toFixed(2)));
    const setB = (nb) => { b = nb.slice(); bEls.forEach((e, k) => { e.value = b[k]; e.parentElement.querySelector("output").textContent = b[k].toFixed(2); }); };
    const glide = (to, done) => { cancelAnimationFrame(anim); const from = b.slice(), t0 = performance.now();
      const step = (tt) => { const k = Math.min(1, (tt - t0) / 1100); setB(from.map((v, i) => v + (to[i] - v) * ease(k))); draw(); if (k < 1) anim = requestAnimationFrame(step); else done && done(); }; anim = requestAnimationFrame(step); };
    let seed = 5; make(seed);
    $(el, '[data-r="fit"]').onclick = () => glide(lsq(), () => { solved = true; draw(); });
    $(el, '[data-r="zero"]').onclick = () => { solved = false; glide([0, 0, 0]); };
    $(el, '[data-r="new"]').onclick = () => { make(seed += 101); solved = false; setB([0, 0, 0]); draw(); };
    this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- how least squares finds β: the same fit seen over time and as a scatter plot (toy data) ---------- */
  W("glmls", { init(el) {
    const n = 120, t = Array.from({ length: n }, (_, i) => i), r = rng(21);
    const x = (() => { const v = V.convolveBoxcar(n, 1, [8, 38, 68, 98], 10, 5); const m = peakOf(v); return Array.from(v, (q) => q / m); })();
    const y = x.map((v) => 0.6 * v + 0.13 * gauss(r)), best = x.reduce((s, v, i) => s + v * y[i], 0) / x.reduce((s, v) => s + v * v, 0);
    el.innerHTML = `<div class="col" style="height:100%;gap:12px"><div class="ctl"><label>β <input type="range" data-r="b" min="0" max="1.2" step="0.01" value="0.2"><output></output></label>
      <button class="btn" data-r="fit">least squares: find the best β</button><span class="muted" style="font-size:19px">hover the left plot</span></div>
      <div class="row grow" style="gap:16px"><div class="plotbox grow"><canvas class="plot" data-r="a"></canvas></div><div class="plotbox" style="width:430px"><canvas class="plot" data-r="s"></canvas></div></div>
      <div class="readout" data-r="ro"></div></div>`;
    const A = new V.Plot($(el, '[data-r="a"]'), { pad: [70, 16, 16, 56] }), S = new V.Plot($(el, '[data-r="s"]'), { pad: [70, 16, 16, 56] }); let b = 0.2, hov = 52, anim = 0;
    const draw = () => { const yl = [-0.45, 1.1];
      A.clear().x(0, n).y(...yl).frame({ xlabel: "time (s)", ylabel: "HbO (a.u.)" });
      A.clip((g) => { g.strokeStyle = AMB; g.globalAlpha = 0.6; g.lineWidth = 2; t.forEach((ti, i) => { g.beginPath(); g.moveTo(A.px(ti), A.py(y[i])); g.lineTo(A.px(ti), A.py(b * x[i])); g.stroke(); }); });
      A.line(t, x.map((v) => b * v), { color: HBO, w: 3.5 }); A.dots(t, y, { r: 4, color: "#3d4350" });
      A.vline(hov, { color: "#1f2430", dash: [3, 4], w: 1 }); A.dots([hov], [y[hov]], { r: 9, color: "#1f2430", alpha: 1 });
      A.legend([["measured y(t)", "#3d4350"], ["β × prediction x(t)", HBO], ["errors", AMB]]);
      S.clear().x(-0.15, 1.1).y(...yl).frame({ xlabel: "prediction x  (at the same moment)", ylabel: "measured y" });
      S.clip((g) => { g.strokeStyle = AMB; g.globalAlpha = 0.6; g.lineWidth = 2; x.forEach((xi, i) => { g.beginPath(); g.moveTo(S.px(xi), S.py(y[i])); g.lineTo(S.px(xi), S.py(b * xi)); g.stroke(); }); });
      S.line([-0.15, 1.1], [-0.15 * b, 1.1 * b], { color: HBO, w: 3.5 }); S.dots(x, y, { r: 4, color: "#3d4350" }); S.dots([x[hov]], [y[hov]], { r: 9, color: "#1f2430", alpha: 1 });
      S.text(S.x0 + 0.05, 1.0, `slope = β = ${b.toFixed(2)}`, { size: 20, bold: true, color: HBO });
      const sse = x.reduce((s, v, i) => s + (y[i] - b * v) ** 2, 0), sMin = x.reduce((s, v, i) => s + (y[i] - best * v) ** 2, 0);
      $(el, '[data-r="ro"]').innerHTML = `t = ${hov} s: prediction x = <b>${x[hov].toFixed(2)}</b>, measured y = <b>${y[hov].toFixed(2)}</b> · sum of squared errors = <b>${sse.toFixed(2)}</b> ` +
        (Math.abs(b - best) < 0.011 ? `<span class="pill tag-ok">smallest possible: least-squares β = ${best.toFixed(2)}</span>` : `(smallest possible: ${sMin.toFixed(2)})`); };
    const bEl = V.bind(el, '[data-r="b"]', (v) => { b = v; draw(); }, (v) => v.toFixed(2));
    $(el, '[data-r="a"]').addEventListener("mousemove", (e) => { const rc = e.target.getBoundingClientRect(), k = Deck.scale || 1; const ti = Math.round(A.ix((e.clientX - rc.left) / k)); if (ti >= 0 && ti < n && ti !== hov) { hov = ti; draw(); } });
    $(el, '[data-r="fit"]').onclick = () => { cancelAnimationFrame(anim); const b0 = b, t0 = performance.now();
      const step = (tt) => { const k = Math.min(1, (tt - t0) / 900); b = b0 + (best - b0) * ease(k); bEl.value = b; bEl.parentElement.querySelector("output").textContent = b.toFixed(2); draw(); if (k < 1) anim = requestAnimationFrame(step); };
      anim = requestAnimationFrame(step); };
    this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- 1. the predicted response: boxcar ⊗ HRF ---------- */
  W("glmhrf", { init(el) {
    el.innerHTML = `<div class="col" style="height:100%;gap:14px"><div class="ctl"><label>task duration <input type="range" data-r="dur" min="1" max="30" step="1" value="5"><output></output></label>
      <label>HRF peak <input type="range" data-r="pk" min="3" max="8" step="0.5" value="5"><output></output></label>
      <label>2nd block starts at <input type="range" data-r="b2" min="0" max="30" step="1" value="0"><output></output></label></div>
      <div class="plotbox grow"><canvas class="plot" data-r="pl"></canvas></div></div>`;
    const st = { dur: 5, pk: 5, b2: 0 }, pl = new V.Plot($(el, '[data-r="pl"]'), { pad: [104, 24, 24, 64] }), dt = 0.05, T = 50, n = Math.round(T / dt);
    const resp = (on, dur) => { const h = Float64Array.from({ length: n }, (_, i) => V.hrf(i * dt, st.pk)), out = new Float64Array(n);
      for (let i = 0; i < n; i++) { const t = i * dt; if (t < on || t >= on + dur) continue; for (let k = 0; i + k < n; k++) out[i + k] += h[k] * dt; } return out; };
    const draw = () => { const one = resp(2, st.dur), norm = peakOf(one), two = st.b2 > 0 ? resp(2 + st.b2, st.dur) : null;
      const h = Float64Array.from({ length: n }, (_, i) => V.hrf(i * dt - 2, st.pk)), hn = peakOf(h);
      const sum = two ? one.map((v, i) => (v + two[i]) / norm) : one.map((v) => v / norm), top = Math.max(1.25, ...sum) * 1.1;
      pl.clear().x(0, T).y(-0.35, top);
      pl.vspan(2, 2 + st.dur, { color: AMB, alpha: 0.22 }); if (two) pl.vspan(2 + st.b2, 2 + st.b2 + st.dur, { color: AMB, alpha: 0.22 });
      pl.frame({ xlabel: "time (s)", ylabel: "predicted HbO change (relative)" }); pl.hline(0, { color: "#c9c2b4", dash: [] });
      pl.line({ t0: 0, dt }, h.map((v) => v / hn), { color: GREY, w: 2, dash: [8, 6] });
      if (two) { pl.line({ t0: 0, dt }, one.map((v) => v / norm), { color: HBO, w: 1.8, dash: [3, 4] }); pl.line({ t0: 0, dt }, two.map((v) => v / norm), { color: HBO, w: 1.8, dash: [3, 4] }); }
      pl.line({ t0: 0, dt }, sum, { color: HBO, w: 4.5 });
      pl.legend([["task on (boxcar)", AMB], ["HRF: response to a brief event", GREY], [two ? "prediction = sum of both blocks" : "prediction = boxcar ⊗ HRF", HBO]]);
      pl.text(2 + st.dur / 2, top * 0.93, `${st.dur} s of tapping`, { align: "center", size: 18, color: "#7a4d00" }); };
    V.bind(el, '[data-r="dur"]', (v) => { st.dur = v; draw(); }, (v) => v + " s"); V.bind(el, '[data-r="pk"]', (v) => { st.pk = v; draw(); }, (v) => v + " s");
    V.bind(el, '[data-r="b2"]', (v) => { st.b2 = v; draw(); }, (v) => (v ? `+${v} s` : "off"));
    this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- 2. one regressor: scale it (β) to fit the real data ---------- */
  W("glmone", { init(el) {
    el.innerHTML = `<div class="col" style="height:100%;gap:14px"><div class="ctl"><label>channel <select data-r="ch">${longOpts(DEF)}</select></label><label>condition <select data-r="c">${condOpts(3)}</select></label></div>
      <div class="ctl"><label>β <input type="range" data-r="b" min="-0.3" max="0.6" step="0.005" value="0"><output></output></label><button class="btn" data-r="fit">least squares: find the best β</button></div>
      <div class="plotbox grow"><canvas class="plot" data-r="pl"></canvas></div><div class="readout" data-r="ro"></div></div>`;
    const pl = new V.Plot($(el, '[data-r="pl"]'), { pad: [90, 24, 24, 64] }), bEl = $(el, '[data-r="b"]'); let b = 0, anim = 0, cache = {};
    const get = () => { const pi = +$(el, '[data-r="ch"]').value, c = +$(el, '[data-r="c"]').value, key = pi + "|" + c + "|" + P.state.ppf + P.state.ssr + P.state.motion;
      if (cache.key === key) return cache;
      const y0 = V.bandpass(P.hb()[pi].hbo, P.fs, 0.01, 0.2), my = V.mean(y0), y = Float64Array.from(y0, (v) => v - my);
      const x0 = V.convolveBoxcar(P.n, P.fs, P.events(c).map((e) => e.t), 5, 5), pk = peakOf(x0), mx = V.mean(x0), x = Float64Array.from(x0, (v) => (v - mx) / pk);
      let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < P.n; i++) { sxy += x[i] * y[i]; sxx += x[i] * x[i]; syy += y[i] * y[i]; }
      const lim = Math.max(0.15, 3 * Math.abs(sxy / sxx)); bEl.min = (-lim * 0.6).toFixed(3); bEl.max = lim.toFixed(3); bEl.step = (lim / 200).toPrecision(2);
      // window to show: the 300 s where the regressor tracks the data best (the fit itself always uses the whole recording)
      const win = Math.round(300 * P.fs), hop = Math.round(20 * P.fs); let bestT0 = 1000, bestR = -2;
      for (let a = 0; a + win < P.n; a += hop) { let p = 0, q = 0, r = 0; for (let i = a; i < a + win; i++) { p += x[i] * y[i]; q += x[i] * x[i]; r += y[i] * y[i]; } const rr = p / Math.sqrt(q * r + 1e-30); if (rr > bestR) { bestR = rr; bestT0 = a / P.fs; } }
      return (cache = { key, pi, c, x, y, best: sxy / sxx, sxx, sxy, syy, t0: Math.round(bestT0) }); };
    const draw = () => { const d = get(), t0 = d.t0, t1 = d.t0 + 300; const seg = d.y.slice(Math.round(t0 * P.fs), Math.round(t1 * P.fs)); const lo = Math.min(...seg), hi = Math.max(...seg);
      pl.clear().x(t0, t1).y(Math.min(lo, -0.1 * hi), hi * 1.15);
      P.events().forEach((e) => { if (e.t > t0 - 5 && e.t < t1) pl.vspan(e.t, e.t + 5, { color: P.condColor[e.c], alpha: e.c === d.c ? 0.3 : 0.1 }); });
      pl.frame({ xlabel: "time (s) · the 5-min window where this fit is clearest · shaded: blocks (dark = chosen condition)", ylabel: "HbO (µM)" });
      pl.line({ t0: 0, dt: 1 / P.fs }, d.y, { color: GREY, w: 1.6 }); pl.line({ t0: 0, dt: 1 / P.fs }, d.x.map((v) => v * b), { color: HBO, w: 3.5 });
      pl.legend([["data (HbO, smoothed 0.01–0.2 Hz)", GREY], [`β × predicted response (${short(d.c)})`, HBO]]);
      const sse = d.syy - 2 * b * d.sxy + b * b * d.sxx, r2 = 1 - sse / d.syy, r2b = (d.sxy * d.sxy) / (d.sxx * d.syy);
      $(el, '[data-r="ro"]').innerHTML = `β = <b>${b.toFixed(3)} µM</b> · variance explained R² = <b>${(Math.max(r2, -9.99) * 100).toFixed(1)}%</b> ${Math.abs(b - d.best) <= +bEl.step ? `<span class="pill tag-ok">least-squares β</span>` : `(best: ${(r2b * 100).toFixed(1)}%)`}`; };
    const setB = (v) => { b = v; bEl.value = v; bEl.parentElement.querySelector("output").textContent = v.toFixed(3); draw(); };
    bEl.addEventListener("input", () => setB(+bEl.value));
    $(el, '[data-r="fit"]').onclick = () => { cancelAnimationFrame(anim); const b0 = b, best = get().best, t0 = performance.now();
      const step = (t) => { const k = Math.min(1, (t - t0) / 900); setB(b0 + (best - b0) * (1 - (1 - k) ** 3)); if (k < 1) anim = requestAnimationFrame(step); }; anim = requestAnimationFrame(step); };
    $$(el, "select").forEach((s) => (s.onchange = () => setB(0)));
    this.draw = () => { get(); setB(b); }; }, enter() { this.draw(); } });

  /* ---------- 3. the design matrix: add the other things that explain the signal ---------- */
  W("glmdesign", { init(el) {
    el.innerHTML = `<div class="col" style="height:100%;gap:12px"><div class="ctl"><label>channel <select data-r="ch">${longOpts(DEF)}</select></label>
      <label><input type="checkbox" data-g="task" checked> task: Control, Left, Right</label><label><input type="checkbox" data-g="drift"> slow drift (cosines)</label>
      <label><input type="checkbox" data-g="short"> short channels (scalp)</label><span class="muted" style="font-size:20px">+ constant (always)</span></div>
      <div class="plotbox grow"><canvas class="plot" data-r="pl"></canvas></div><div class="readout" data-r="ro" style="font-size:21px"></div></div>`;
    const pl = new V.Plot($(el, '[data-r="pl"]'), { pad: [90, 24, 24, 64] });
    const draw = V.raf(() => { const pi = +$(el, '[data-r="ch"]').value, dm = P.design({ shortReg: true }), on = (g) => $(el, `[data-g="${g}"]`).checked;
      const pick = dm.names.map((nm, i) => i).filter((i) => { const nm = dm.names[i]; return nm === "constant" || (i < 3 ? on("task") : nm.startsWith("drift_") ? on("drift") : nm.startsWith("Short") ? on("short") : false); });
      const cols = pick.map((i) => { if (i >= 3) return dm.cols[i]; const pk = peakOf(dm.cols[i]); return Float64Array.from(dm.cols[i], (v) => v / pk); });
      const y = P.hb({ ssr: false })[pi].hbo, r = V.ols(cols, y), m = V.mean(y); let tss = 0, rss = 0; for (let i = 0; i < y.length; i++) { tss += (y[i] - m) ** 2; rss += r.resid[i] ** 2; }
      const lo = Math.min(...y), hi = Math.max(...y); pl.clear().x(0, P.n / P.fs).y(lo, hi + (hi - lo) * 0.12);
      pl.frame({ xlabel: "time (s): the whole recording, unfiltered", ylabel: "HbO (µM)" }); pl.line({ t0: 0, dt: 1 / P.fs }, y, { color: GREY, w: 1.2 }); pl.line({ t0: 0, dt: 1 / P.fs }, r.fit, { color: HBO, w: 2.2 });
      pl.legend([["data", GREY], ["model fit Xβ", HBO]]);
      const task = pick.map((i, k) => [i, k]).filter(([i]) => i < 3);
      $(el, '[data-r="ro"]').innerHTML = `<b>${pick.length}</b> columns · variance explained R² = <b>${((1 - rss / tss) * 100).toFixed(1)}%</b>` +
        (task.length ? " · task β (µM): " + task.map(([i, k]) => `${short(CONDS[i])} <b>${r.beta[k].toFixed(3)}</b>`).join(" · ") : " · <span class='hbo-t'>no task columns: nothing to measure</span>"); });
    $(el, '[data-r="ch"]').onchange = draw; $$(el, "[data-g]").forEach((c) => (c.onchange = draw));
    this.draw = draw; }, enter() { this.draw(); } });

  /* shared: the full GLM (AR noise model) with task β rescaled to "peak of the response, in µM" */
  const fitScaled = (pi, chroma, noise = "ar") => { const r = P.glm(pi, chroma, { noise }), dm = P.design({}), s = [0, 1, 2].map((i) => peakOf(dm.cols[i]));
    return { r, beta: s.map((k, i) => r.beta[i] / k), se: s.map((k, i) => r.se[i] / k), t: [0, 1, 2].map((i) => r.t[i]) }; };

  /* ---------- 4a. SE and t: rerun the same experiment with fresh noise; β wobbles, SE is the size of the wobble (toy data) ---------- */
  W("glmse", { init(el) {
    const n = 240, x = (() => { const v = V.convolveBoxcar(n, 1, [10, 40, 70, 100, 130, 160, 190, 215], 10, 5); const m = peakOf(v); return Float64Array.from(v, (q) => q / m); })(), ones = new Float64Array(n).fill(1);
    let sx = 0, sxx = 0; x.forEach((v) => { sx += v; sxx += v * v; }); const NSD = 0.6, seTrue = NSD / Math.sqrt(sxx - (sx * sx) / n);   // white noise, SD 0.6
    el.innerHTML = `<div class="col" style="height:100%;gap:10px"><div class="ctl"><span class="seg" data-r="tr"><button data-v="0.2" class="on">real response: 0.2</button><button data-v="0">no response</button></span>
      <button class="btn" data-r="one">rerun the experiment</button><button class="btn" data-r="many">rerun × 50</button><button class="btn" data-r="clr">clear</button></div>
      <div class="plotbox" style="height:230px"><canvas class="plot" data-r="run"></canvas></div>
      <div class="plotbox grow"><canvas class="plot" data-r="hist"></canvas></div><div class="readout" data-r="ro" style="font-size:21px"></div></div>`;
    const R = new V.Plot($(el, '[data-r="run"]'), { pad: [70, 16, 12, 48] }), H = new V.Plot($(el, '[data-r="hist"]'), { pad: [70, 16, 16, 56] });
    let bt = 0.2, runs = [], last = null, seed = 3;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const once = () => { const y = Float64Array.from(x, (v) => bt * v + NSD * gauss(r)), o = V.ols([x, ones], y); last = { y, b: o.beta[0], c: o.beta[1], se: o.se[0], t: o.t[0] }; runs.push(last.b); };
    const draw = () => { const L = last;
      R.clear().x(0, n).y(-2.2, 2.6).frame({ xlabel: "time (s) · this run's data", ylabel: "signal" });
      if (L) { R.line({ t0: 0, dt: 1 }, L.y, { color: GREY, w: 1.4 }); R.line({ t0: 0, dt: 1 }, x.map((v) => L.c + L.b * v), { color: HBO, w: 3 }); R.legend([["data = response + noise", GREY], [`fit: β = ${L.b.toFixed(2)}`, HBO]]); }
      const lo = -0.45, hi = 0.65, bw = 0.025, cnt = {}; H.clear().x(lo, hi);
      const stack = runs.map((v) => { const k = Math.round(v / bw); cnt[k] = (cnt[k] || 0) + 1; return [k * bw, cnt[k]]; }), top = Math.max(8, ...Object.values(cnt)) + 1.5;
      H.y(0, top).frame({ xlabel: "β from each rerun", ylabel: "number of runs" });
      H.vspan(bt - 1.96 * seTrue, bt + 1.96 * seTrue, { color: "#23864a", alpha: 0.1 });
      H.vline(0, { color: "#1f2430", dash: [], w: 2 }); H.vline(bt, { color: "#23864a", dash: [8, 5], w: 2.5 });
      H.dots(stack.map((q) => q[0]), stack.map((q) => q[1] - 0.5), { r: 6, color: "#6b7280", alpha: 0.85 });
      if (L) { const yy = top - 0.8; H.clip((g) => { g.strokeStyle = HBO; g.lineWidth = 3; g.beginPath(); g.moveTo(H.px(L.b - 1.96 * L.se), H.py(yy)); g.lineTo(H.px(L.b + 1.96 * L.se), H.py(yy)); g.stroke(); });
        H.dots([L.b], [yy], { r: 8, color: HBO, alpha: 1 }); H.text(L.b, yy - 0.9, "this run: β ± 1.96·SE", { align: "center", size: 17, color: HBO }); }
      H.text(bt, 0.9, bt ? " true β" : " true β = 0", { size: 18, color: "#23864a" });
      const sd = runs.length > 2 ? Math.sqrt(runs.reduce((s, v) => s + (v - V.mean(runs)) ** 2, 0) / (runs.length - 1)) : NaN, sig = runs.length ? runs.filter((v) => Math.abs(v / seTrue) > 1.96).length / runs.length : 0;
      $(el, '[data-r="ro"]').innerHTML = (L ? `this run: β = <b>${L.b.toFixed(2)}</b>, SE = <b>${L.se.toFixed(2)}</b> (estimated from this run alone), t = β/SE = <b>${L.t.toFixed(1)}</b> ${tTag(L.t)}` : "press rerun") +
        (runs.length > 2 ? `<br>${runs.length} runs: β spreads by <b>${sd.toFixed(2)}</b> (≈ SE) · significant in <b>${Math.round(100 * sig)}%</b> of runs` : ""); };
    $$(el, '[data-r="tr"] button').forEach((bn) => (bn.onclick = () => { $$(el, '[data-r="tr"] button').forEach((q) => q.classList.toggle("on", q === bn)); bt = +bn.dataset.v; runs = []; last = null; once(); draw(); }));
    $(el, '[data-r="one"]').onclick = () => { once(); draw(); };
    $(el, '[data-r="many"]').onclick = () => { let k = 0; const step = () => { for (let j = 0; j < 2 && k < 50; j++, k++) once(); draw(); if (k < 50) setTimeout(step, 30); }; step(); };
    $(el, '[data-r="clr"]').onclick = () => { runs = []; last = null; draw(); };
    once(); this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- 4. reading the output: β, SE, t, p ---------- */
  W("glmread", { init(el) {
    el.innerHTML = `<div class="col" style="height:100%;gap:12px"><div class="ctl"><label>channel <select data-r="ch">${longOpts(DEF)}</select></label><span class="muted" style="font-size:20px">full GLM: task + drift + short channels, AR noise model</span></div>
      <div class="plotbox" style="height:400px"><canvas class="plot" data-r="pl"></canvas></div><div data-r="tab"></div></div>`;
    const pl = new V.Plot($(el, '[data-r="pl"]'), { pad: [90, 24, 30, 54] });
    const draw = V.raf(() => { const pi = +$(el, '[data-r="ch"]').value, F = { hbo: fitScaled(pi, "hbo"), hbr: fitScaled(pi, "hbr") };
      const ext = Math.max(0.05, ...["hbo", "hbr"].flatMap((k) => F[k].beta.map((b, i) => Math.abs(b) + 1.96 * F[k].se[i]))) * 1.15;
      pl.clear().x(-0.5, 2.5).y(-ext, ext); pl.frame({ ylabel: "β (µM)  ±95% CI", xticks: [], grid: true }); pl.hline(0, { dash: [], color: "#3d4350" });
      pl.clip((g) => { [0, 1, 2].forEach((i) => [["hbo", HBO, -0.17], ["hbr", HBR, 0.17]].forEach(([k, col, off]) => { const b = F[k].beta[i], ci = 1.96 * F[k].se[i], x = i + off, w = 0.28;
        g.fillStyle = col; g.globalAlpha = 0.75; g.fillRect(pl.px(x - w / 2), Math.min(pl.py(b), pl.py(0)), pl.px(x + w / 2) - pl.px(x - w / 2), Math.abs(pl.py(b) - pl.py(0)));
        g.globalAlpha = 1; g.strokeStyle = "#16181d"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(pl.px(x), pl.py(b - ci)); g.lineTo(pl.px(x), pl.py(b + ci));
        g.moveTo(pl.px(x - 0.05), pl.py(b - ci)); g.lineTo(pl.px(x + 0.05), pl.py(b - ci)); g.moveTo(pl.px(x - 0.05), pl.py(b + ci)); g.lineTo(pl.px(x + 0.05), pl.py(b + ci)); g.stroke(); })); });
      CONDS.forEach((c, i) => pl.text(i, -ext * 0.9, P.condName(c), { align: "center", size: 20, bold: true }));
      pl.legend([["HbO", HBO], ["HbR", HBR]]);
      $(el, '[data-r="tab"]').innerHTML = `<table class="t tight" style="font-size:21px"><tr><th>${P.label(pi)}</th><th>chroma</th><th>β (µM)</th><th>SE</th><th>t = β / SE</th><th>p</th><th></th></tr>` +
        CONDS.flatMap((c, i) => ["hbo", "hbr"].map((k) => `<tr><td>${k === "hbo" ? P.condName(c) : ""}</td><td class="${k}-t">${k === "hbo" ? "HbO" : "HbR"}</td><td class="mono">${F[k].beta[i].toFixed(3)}</td><td class="mono">${F[k].se[i].toFixed(3)}</td><td class="mono"><b>${F[k].t[i].toFixed(1)}</b></td><td class="mono">${fmtP(pOf(F[k].t[i]))}</td><td>${tTag(F[k].t[i])}</td></tr>`)).join("") + "</table>"; });
    $(el, '[data-r="ch"]').onchange = draw; this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- 5. noise with memory: fake experiments show OLS false positives; the AR model fixes them ---------- */
  W("glmar", { init(el) {
    el.innerHTML = `<div class="col" style="height:100%;gap:12px"><div class="ctl"><label>channel <select data-r="ch">${longOpts(DEF)}</select></label><button class="btn" data-r="more">run 40 more fake experiments</button><span class="muted" data-r="prog" style="font-size:20px"></span></div>
      <div class="plotbox grow"><canvas class="plot" data-r="pl"></canvas></div>
      <div class="grid2" style="gap:20px"><div class="card" style="padding:12px 22px"><div class="muted small">“significant” with OLS</div><div class="big" data-r="f1" style="font-size:60px;color:#6b7280"></div></div>
      <div class="card" style="padding:12px 22px"><div class="muted small">“significant” with the AR noise model</div><div class="big hbo-t" data-r="f2" style="font-size:60px"></div></div></div></div>`;
    const pl = new V.Plot($(el, '[data-r="pl"]'), { pad: [90, 24, 24, 64] }); let st = null, job = 0;
    const reset = () => { const pi = +$(el, '[data-r="ch"]').value; st = { pi, tO: [], tA: [], seed: 1000 + pi, y: P.hb({ ssr: false })[pi].hbo, dm: P.design({}) }; };
    const rnd = () => ((st.seed = (st.seed * 16807) % 2147483647) / 2147483647);
    const one = () => { const T = P.n / P.fs, on = Array.from({ length: 30 }, () => 20 + rnd() * (T - 60));   // 30 blocks at random times: nothing happened then
      const X = [V.convolveBoxcar(P.n, P.fs, on, 5, 5), ...st.dm.cols];                                      // the real task columns stay in the model
      const o = V.ols(X, st.y), a = V.arFit(o.resid, P.state.arOrder ?? 8), r = V.ols(X.map((c) => V.arWhiten(c, a)), V.arWhiten(st.y, a));
      st.tO.push(o.t[0]); st.tA.push(r.t[0]); };
    const pct = (ts) => (ts.length ? Math.round((100 * ts.filter((t) => Math.abs(t) > 1.96).length) / ts.length) + "%" : "–");
    const draw = () => { const lim = Math.max(8, Math.ceil(Math.max(...st.tO.map(Math.abs), 0) + 0.5)), bw = 0.5, nb = Math.round((2 * lim) / bw);
      const hist = (ts) => { const h = new Array(nb).fill(0); ts.forEach((t) => { const k = Math.floor((t + lim) / bw); if (k >= 0 && k < nb) h[k]++; }); return h.map((v) => v / Math.max(1, ts.length) / bw); };
      const hO = hist(st.tO), hA = hist(st.tA), top = Math.max(0.45, ...hO, ...hA) * 1.12;
      pl.clear().x(-lim, lim).y(0, top); pl.vspan(-lim, -1.96, { color: AMB, alpha: 0.12 }); pl.vspan(1.96, lim, { color: AMB, alpha: 0.12 });
      pl.frame({ xlabel: "t-value of a fake condition (no real response)", ylabel: "share of fake experiments" });
      pl.clip((g) => { [[hO, GREY, 0.55], [hA, HBO, 0.55]].forEach(([h, col, al]) => { g.fillStyle = col; g.globalAlpha = al; h.forEach((v, k) => { const x0 = -lim + k * bw; g.fillRect(pl.px(x0) + 1, pl.py(v), pl.px(x0 + bw) - pl.px(x0) - 2, pl.py(0) - pl.py(v)); }); }); g.globalAlpha = 1; });
      const xs = Array.from({ length: 401 }, (_, i) => -lim + (i * 2 * lim) / 400); pl.line(xs, xs.map((x) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI)), { color: "#23864a", w: 3, dash: [8, 6] });
      pl.vline(-1.96, { color: "#7a4d00", dash: [4, 4] }); pl.vline(1.96, { color: "#7a4d00", dash: [4, 4], label: "|t| > 1.96: “significant”" });
      pl.legend([["OLS", GREY], ["AR noise model", HBO], ["what a fair test gives", "#23864a"]]);
      $(el, '[data-r="f1"]').textContent = pct(st.tO); $(el, '[data-r="f2"]').textContent = pct(st.tA);
      $(el, '[data-r="prog"]').textContent = `${st.tO.length} fake experiments on ${P.label(st.pi)} · a fair test: 5%`; };
    const run = (k) => { const my = ++job; let left = k; const step = () => { if (my !== job) return; for (let i = 0; i < 2 && left > 0; i++, left--) one(); draw(); if (left > 0) setTimeout(step, 0); }; step(); };
    $(el, '[data-r="more"]').onclick = () => run(40);
    $(el, '[data-r="ch"]').onchange = () => { reset(); run(40); };
    this.start = () => { if (!st) { reset(); run(40); } else draw(); }; }, enter() { this.start(); } });

  /* ---------- 6. contrasts: compare conditions ---------- */
  const CONTRASTS = [
    ["Left tapping", [0, 1, 0]], ["Right tapping", [0, 0, 1]], ["Left − Right", [0, 1, -1]], ["Tapping − Control", [-1, 0.5, 0.5]],
  ];
  W("glmcon", { init(el) {
    el.innerHTML = `<div class="col" style="height:100%;gap:12px"><div class="ctl"><span class="seg" data-r="cs">${CONTRASTS.map((c, i) => `<button data-i="${i}" class="${i === 2 ? "on" : ""}">${c[0]}</button>`).join("")}</span></div>
      <div class="row" style="gap:10px;align-items:stretch" data-r="vec"></div>
      <div class="row grow" style="gap:20px"><div class="plotbox grow"><canvas class="plot" data-r="map"></canvas></div><div class="card readout small" data-r="ro" style="width:380px;padding:16px 18px"></div></div></div>`;
    let ci = 2;
    const draw = V.raf(() => { const [name, c] = CONTRASTS[ci], dm = P.design({});
      $(el, '[data-r="vec"]').innerHTML = `<div class="muted" style="font-size:20px;align-self:center;width:150px">contrast<br>vector c</div>` + dm.names.slice(0, 3).map((nm, i) => `<div class="card" style="padding:8px 14px;text-align:center;min-width:150px"><div class="muted" style="font-size:17px">${nm}</div><div class="mono" style="font-size:30px;font-weight:700;color:${c[i] > 0 ? HBO : c[i] < 0 ? HBR : "#9aa0ab"}">${c[i] > 0 ? "+" : ""}${c[i]}</div></div>`).join("") +
        `<div class="card" style="padding:8px 14px;text-align:center"><div class="muted" style="font-size:17px">drift, short, constant</div><div class="mono" style="font-size:30px;font-weight:700;color:#9aa0ab">0 … 0</div></div>`;
      const cv = $(el, '[data-r="map"]'), hh = new V.Head(cv, { cy: 0.06 }); hh.R = Math.min((hh.w - 30) / 1.9, (hh.h - 60) / 0.8); hh.clear();
      const pts = [], vals = [], rows = []; P.long.forEach((q) => { if (!P.good(q)) return; const r = P.glm(q, "hbo", {}), k = V.contrast(r, c); pts.push(P.pairs[q].mid); vals.push(k.t); rows.push([P.label(q), k.t]); });
      const lim = Math.max(4, ...vals.map(Math.abs)); hh.interp(pts, vals, { vmin: -lim, vmax: lim, reach: 0.3, step: 4 }); pts.forEach((p, k) => hh.dot(p, { r: Math.abs(vals[k]) >= 1.96 ? 6 : 3.5, color: "#111", stroke: "none" }));
      hh.g.fillStyle = "#3d4350"; hh.g.font = '700 22px "Avenir Next", Arial'; hh.g.fillText(`HbO t-map: ${name}`, 14, 28); hh.g.font = '18px "Avenir Next", Arial';
      hh.g.fillText(`red = positive, blue = negative · colour ±${lim.toFixed(0)} · big dots: |t| ≥ 1.96`, 14, 54);
      hh.label([-0.95, 0.12], "L", { size: 22, color: "#3d4350" }); hh.label([0.95, 0.12], "R", { size: 22, color: "#3d4350" });
      rows.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
      $(el, '[data-r="ro"]').innerHTML = `<b>effect = c · β</b><br><span style="font-size:19px">${c.map((v, i) => (v ? `${v > 0 && i ? "+ " : v < 0 ? "− " : ""}${Math.abs(v) === 1 ? "" : Math.abs(v) + "·"}β<sub>${short(CONDS[i])}</sub>` : "")).filter(Boolean).join(" ")}</span><br><br><b>strongest channels</b><br>` +
        rows.slice(0, 6).map(([l, t]) => `${l}: t = <b class="${t > 0 ? "hbo" : "hbr"}">${t.toFixed(1)}</b>`).join("<br>"); });
    $$(el, '[data-r="cs"] button').forEach((b) => (b.onclick = () => { $$(el, '[data-r="cs"] button').forEach((x) => x.classList.remove("on")); b.classList.add("on"); ci = +b.dataset.i; draw(); }));
    this.draw = draw; }, enter() { this.draw(); } });
})();
