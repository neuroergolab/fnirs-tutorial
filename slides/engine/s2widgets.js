/* Session 2 widgets — all driven by window.PIPE (engine/pipeline.js) */
(function () {
  const P = window.PIPE, W = Deck.widget, HBO = "#d1343e", HBR = "#2563b8", AMB = "#d98a04", GREY = "#9aa0ab";
  const $ = (el, s) => el.querySelector(s), $$ = (el, s) => [...el.querySelectorAll(s)];
  const pairIdx = (sd) => P.pairs.findIndex((p) => p.sd === sd);
  const longOpts = (sel) => P.longOrdered.map((pi) => `<option value="${pi}" ${pi === sel ? "selected" : ""}>${P.label(pi)} (${P.pairs[pi].hemi})</option>`).join("");
  const DEF = pairIdx("S1_D1");
  const sl = (x, t0, t1) => x.slice(Math.round(t0 * P.fs), Math.round(t1 * P.fs)); // left motor cortex: strong response to right-hand tapping

  /* ---------- montage picker (head view zoomed on the optodes) ---------- */
  function Montage(canvas, o = {}) {
    const m = { sel: o.sel ?? DEF, o };
    m.draw = () => {
      const h = new V.Head(canvas, { cy: 0.06, dark: o.dark }); const w = h.w, hh = h.h;
      h.R = Math.min((w - 40) / 1.9, (hh - 40) / 0.82); h.clear();
      const g = h.g, [cx, cy] = h.P([0, 0]); g.save(); g.strokeStyle = "#c9c2b4"; g.lineWidth = 2; g.setLineDash([6, 6]); g.beginPath(); g.arc(cx, cy, h.R, Math.PI * 0.9, Math.PI * 2.1); g.stroke(); g.restore();
      h.label([0, 0.98], "front", { size: 15 }); h.label([-0.95, 0.12], "L", { size: 20, color: "#3d4350" }); h.label([0.95, 0.12], "R", { size: 20, color: "#3d4350" });
      const show = o.pairs || P.pairs.map((_, i) => i);
      show.forEach((pi) => { const p = P.pairs[pi]; if (p.short) return; const col = o.color ? o.color(pi) : "#8a8f9b";
        if (pi === m.sel) h.seg(p.src, p.det, { color: AMB, w: 16, alpha: 0.55 }); h.seg(p.src, p.det, { color: col, w: o.width ? o.width(pi) : 7 }); });
      const seen = {};
      P.pairs.forEach((p) => { if (!seen["S" + p.s]) { seen["S" + p.s] = 1; h.dot(p.src, { r: 13, color: HBO, label: "S" + p.s, lsize: 11 }); }
        if (p.short) { const [x, y] = h.P(p.src); g.save(); g.strokeStyle = o.shortColor ? o.shortColor(P.pairs.indexOf(p)) : "#1f2937"; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 19, 0, 7); g.stroke(); g.restore(); }
        else if (!seen["D" + p.d]) { seen["D" + p.d] = 1; h.dot(p.det, { r: 11, color: HBR, square: true, label: "D" + p.d, lsize: 10 }); } });
      m.h = h;
    };
    canvas.addEventListener("click", (e) => { if (!m.h) return; const [x, y] = V.local(e, canvas); let best = -1, bd = 40;
      P.pairs.forEach((p, pi) => { if (p.short && !o.allowShort) return; const [px, py] = m.h.P(p.mid); const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = pi; } });
      if (best >= 0) { m.sel = best; m.draw(); o.onPick && o.onPick(best); } });
    canvas.style.cursor = "pointer";
    return m;
  }
  P.Montage = Montage;

  /* ---------- pipeline state bar ---------- */
  W("pipebar", { init(el) { P.on(() => this.enter(el)); },
    enter(el) { const s = P.state, bad = P.long.filter((pi) => !P.good(pi)).length;
      const chip = (txt, on, go) => `<span class="chip ${on ? "on" : "off"}" ${go ? `data-go="${go}"` : ""}>${txt}</span>`;
      el.innerHTML = chip("raw intensity → OD", true) + chip(s.prune ? `prune SCI < ${s.sciThr.toFixed(2)} (${bad} bad)` : "no pruning", s.prune, "sci") +
        chip(s.inject ? "⚠ synthetic motion injected" : "no injected motion", s.inject, "motion") + chip("motion: " + { none: "none", tddr: "TDDR", spline: "spline-style" }[s.motion], s.motion !== "none", "motion") +
        chip("short-channel regression" + (s.ssrHP ? " (drift-free β)" : ""), s.ssr, "ssr") + chip("MBLL ppf = " + s.ppf, true, "mbll") + chip(`band-pass ${s.hp}–${s.lp} Hz`, true, "filter");
      $$(el, "[data-go]").forEach((c) => { c.style.cursor = "pointer"; c.onclick = () => Deck.goId(c.dataset.go); }); } });

  /* ---------- SNIRF explorer ---------- */
  const SNIRF = [
    ["/formatVersion", 0, "Spec version string, e.g. \"1.1\".", "f['formatVersion'][()]", "acq.formatVersion"],
    ["/nirs/metaDataTags", 0, "Subject ID, date, units (LengthUnit 'mm', TimeUnit 's'), plus any custom tags.", "raw.info['subject_info'], raw.info['meas_date']", "acq.metaDataTags"],
    ["/nirs/data1/dataTimeSeries", 0, "The numbers: <b>time × channels</b> matrix. Raw intensity for Aurora exports (dataType 1 = CW amplitude).", "raw.get_data()  # channels × time", "acq.data.dataTimeSeries"],
    ["/nirs/data1/time", 0, "Time stamps in seconds (or [start, step]).", "raw.times", "acq.data.time"],
    ["/nirs/data1/measurementList{i}", 0, "One entry per column: <b>sourceIndex, detectorIndex, wavelengthIndex</b>, dataType. This is how a column becomes 'S1–D1 760 nm'.", "raw.ch_names  # 'S1_D1 760'", "acq.data.measurementList(i)"],
    ["/nirs/probe", 0, "Wavelengths [760 850], source/detector positions (2D and 3D), landmark labels.", "raw.info['chs'][i]['loc']; raw.get_montage()", "acq.probe.sourcePos3D, detectorPos3D"],
    ["/nirs/stim{j}", 0, "One group per condition: <b>name</b> + data rows [onset, duration, amplitude]. Your LSL / trigger markers end up here.", "raw.annotations", "acq.stim(j).name, acq.stim(j).data"],
    ["/nirs/aux{k}", 0, "Auxiliary signals: accelerometer, respiration belt, pulse… (Aurora writes accelerometer here if recorded).", "(separate misc channels)", "acq.aux"],
  ];
  W("snirf", { init(el) {
    el.innerHTML = `<div class="row" style="height:100%;gap:36px"><div class="col" style="width:640px;gap:10px" data-r="tree"></div>
      <div class="col grow"><div class="card" style="min-height:180px"><h3 data-r="path" class="mono" style="font-size:28px"></h3><p data-r="what" style="font-size:28px"></p></div>
      <div class="grid2" style="gap:20px"><div><div class="kicker" style="margin-bottom:8px">MNE-Python</div><pre class="code" data-r="py" style="white-space:pre-wrap"></pre></div>
      <div><div class="kicker" style="margin-bottom:8px">Homer3 (SnirfClass)</div><pre class="code" data-r="m" style="white-space:pre-wrap"></pre></div></div>
      <p class="hint" style="margin-top:16px">Real file: open any .snirf in HDFView or <span class="mono">h5py</span>. It's just HDF5.</p></div></div>`;
    const tree = $(el, '[data-r="tree"]');
    SNIRF.forEach((r, i) => { const b = document.createElement("button"); b.className = "btn"; b.style.cssText = `text-align:left;font-family:var(--mono);font-size:22px;padding:10px 16px;margin-left:${(r[0].split("/").length - 2) * 28}px`;
      b.textContent = r[0]; b.onclick = () => pick(i); tree.appendChild(b); });
    const pick = (i) => { $$(tree, "button").forEach((b, k) => b.classList.toggle("on", k === i)); const r = SNIRF[i];
      $(el, '[data-r="path"]').textContent = r[0]; $(el, '[data-r="what"]').innerHTML = r[2];
      $(el, '[data-r="py"]').innerHTML = Deck.highlight(r[3], "py"); $(el, '[data-r="m"]').innerHTML = Deck.highlight(r[4], "m"); };
    pick(2); } });

  /* ---------- raw browser ---------- */
  W("rawbrowser", { init(el) {
    el.innerHTML = `<div class="row" style="height:100%;gap:30px"><div class="col" style="width:560px"><div class="plotbox" style="height:380px"><canvas class="plot" data-r="head"></canvas></div>
      <div class="card readout" data-r="info" style="font-size:23px;line-height:1.5"></div><p class="hint">Click a channel (line between S and D). Rings = 8 mm short channels.</p></div>
      <div class="col grow"><div class="ctl"><span class="seg" data-r="view"><button data-v="int" class="on">intensity</button><button data-v="od">optical density</button></span>
      <span class="seg" data-r="win"><button data-v="60">60 s</button><button data-v="300" class="on">5 min</button><button data-v="2975">all 50 min</button></span>
      <label>start <input type="range" data-r="start" min="0" max="2900" step="5" value="200"><output></output></label></div>
      <div class="plotbox grow"><canvas class="plot" data-r="plot"></canvas></div>
      <div class="ctl small"><span><span class="dot" style="background:#6b7280"></span> Control</span><span><span class="dot" style="background:#2563b8"></span> Tapping/Left</span><span><span class="dot" style="background:#d98a04"></span> Tapping/Right</span><span class="muted">(5 s blocks, from the triggers)</span></div></div></div>`;
    const st = { view: "int", win: 300, start: 200 };
    const plot = new V.Plot($(el, '[data-r="plot"]'), { pad: [96, 20, 34, 56] });
    const draw = () => { const p = P.pairs[mont.sel], t = P.t, i1 = Math.min(st.start + st.win, P.n / P.fs);
      const ys = [760, 850].map((wl) => st.view === "int" ? P.I[p.ch[wl]] : P.od()[p.ch[wl]]);
      let lo = 1e9, hi = -1e9; const a = Math.floor(st.start * P.fs), b = Math.min(P.n - 1, Math.floor(i1 * P.fs)); ys.forEach((y) => { for (let i = a; i <= b; i++) { if (y[i] < lo) lo = y[i]; if (y[i] > hi) hi = y[i]; } });
      const pad = (hi - lo) * 0.08; plot.clear().x(st.start, i1).y(lo - pad, hi + pad);
      P.D.events.forEach((e) => { if (e.t + 5 > st.start && e.t < i1) plot.vspan(e.t, e.t + 5, { color: P.condColor[e.c], alpha: 0.22 }); });
      plot.frame({ xlabel: "time (s)", ylabel: st.view === "int" ? "detected light (V)" : "OD = −log(I / mean)" });
      plot.line({ t0: 0, dt: 1 / P.fs }, ys[0], { color: "#7048c8", w: 1.6 }); plot.line({ t0: 0, dt: 1 / P.fs }, ys[1], { color: "#0f8a8a", w: 1.6 });
      plot.legend([["760 nm", "#7048c8"], ["850 nm", "#0f8a8a"]]);
      $(el, '[data-r="info"]').innerHTML = `<b>${P.label(mont.sel)}</b> · ${p.dist} mm ${p.short ? "<span class='pill tag-warn'>short</span>" : ""}<br>SCI (MNE) ${p.sciMNE.toFixed(2)} · mean I<sub>760</sub> ${(V.mean(P.I[p.ch[760]]) * 1000).toFixed(0)} mV<br>fs ${P.fs.toFixed(2)} Hz (from 7.81) · ${P.D.events.length} triggers`; };
    const mont = Montage($(el, '[data-r="head"]'), { allowShort: true, onPick: draw });
    $$(el, '[data-r="view"] button').forEach((b) => (b.onclick = () => { $$(el, '[data-r="view"] button').forEach((x) => x.classList.remove("on")); b.classList.add("on"); st.view = b.dataset.v; draw(); }));
    $$(el, '[data-r="win"] button').forEach((b) => (b.onclick = () => { $$(el, '[data-r="win"] button').forEach((x) => x.classList.remove("on")); b.classList.add("on"); st.win = +b.dataset.v; if (st.win > 2000) st.start = 0; draw(); }));
    V.bind(el, '[data-r="start"]', (v) => { st.start = v; draw(); }, (v) => v + " s");
    this.draw = () => { mont.draw(); draw(); };
  }, enter() { this.draw(); } });

  /* ---------- SCI ---------- */
  W("sci", { init(el) {
    el.innerHTML = `<div class="row" style="height:100%;gap:30px"><div class="col" style="width:600px"><div class="plotbox" style="height:420px"><canvas class="plot" data-r="head"></canvas></div>
      <div class="ctl"><label><input type="checkbox" data-r="prune" checked> prune bad channels</label><label>SCI threshold <input type="range" data-r="thr" min="0" max="1" step="0.01" value="0.5"><output></output></label></div>
      <div class="card readout" data-r="info" style="font-size:22px"></div></div>
      <div class="col grow"><div class="plotbox" style="height:300px"><canvas class="plot" data-r="hist"></canvas></div><div class="plotbox grow"><canvas class="plot" data-r="card"></canvas></div>
      <p class="hint">SCI = correlation of the 760 and 850 nm signals band-passed to the heartbeat (0.7–1.45 Hz). Good optode contact → both wavelengths see the same pulse.</p></div></div>`;
    const hist = new V.Plot($(el, '[data-r="hist"]'), { pad: [70, 20, 34, 56] }), card = new V.Plot($(el, '[data-r="card"]'), { pad: [80, 20, 40, 56] });
    const draw = () => { const sci = P.sci(), thr = P.state.sciThr;
      mont.o.color = (pi) => (sci[pi] < thr ? "#c62f38" : V.cmapQual(Math.max(0, (sci[pi] - 0.3) / 0.7))); mont.o.shortColor = (pi) => (sci[pi] < thr ? "#c62f38" : "#1f2937"); mont.draw();
      const bins = 20, cnt = new Array(bins).fill(0); sci.forEach((v) => cnt[Math.min(bins - 1, Math.max(0, Math.floor(v * bins)))]++);
      hist.clear().x(0, 1).y(0, Math.max(...cnt) + 1).frame({ xlabel: "scalp coupling index", ylabel: "# channels", ny: 3 });
      cnt.forEach((c, i) => hist.clip((g) => { g.fillStyle = (i + 0.5) / bins < thr ? "#c62f38" : "#23864a"; g.fillRect(hist.px(i / bins) + 1, hist.py(c), hist.px(1 / bins) - hist.px(0) - 2, hist.py(0) - hist.py(c)); }));
      hist.vline(thr, { color: "#111", label: "threshold " + thr.toFixed(2), w: 3 });
      const p = P.pairs[mont.sel], od = P.od(), a = V.bandpass(od[p.ch[760]], P.fs, 0.7, 1.45, { tlo: 0.1, thi: 0.15 }), b = V.bandpass(od[p.ch[850]], P.fs, 0.7, 1.45, { tlo: 0.1, thi: 0.15 });
      const t0 = 600, t1 = 615, za = V.std(a), zb = V.std(b);
      card.clear().x(t0, t1).y(-3.5, 3.5).frame({ xlabel: "time (s) — 15 s zoom", ylabel: "z (cardiac band)", title: `${P.label(mont.sel)}: r = SCI = ${sci[mont.sel].toFixed(2)}` });
      card.line({ t0: 0, dt: 1 / P.fs }, a.map((v) => v / za), { color: "#7048c8", w: 2.5 }); card.line({ t0: 0, dt: 1 / P.fs }, b.map((v) => v / zb), { color: "#0f8a8a", w: 2.5 });
      card.legend([["760 nm", "#7048c8"], ["850 nm", "#0f8a8a"]]);
      const bad = P.pairs.map((_, i) => i).filter((i) => sci[i] < thr);
      $(el, '[data-r="info"]').innerHTML = `<b>${bad.length}</b> of ${P.pairs.length} channels below ${thr.toFixed(2)}${bad.length ? ": " + bad.map(P.label).join(", ") : ""}<br>selected ${P.label(mont.sel)}: SCI here ${sci[mont.sel].toFixed(2)} · MNE ${p.sciMNE.toFixed(2)}`; };
    const mont = Montage($(el, '[data-r="head"]'), { allowShort: true, onPick: draw });
    V.bind(el, '[data-r="thr"]', (v) => { P.set("sciThr", v); draw(); }, (v) => v.toFixed(2));
    $(el, '[data-r="prune"]').onchange = (e) => P.set("prune", e.target.checked);
    this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- noise anatomy (PSD) ---------- */
  W("psd", { init(el) {
    el.innerHTML = `<div class="row" style="height:100%;gap:30px"><div class="col" style="width:520px"><div class="plotbox" style="height:340px"><canvas class="plot" data-r="head"></canvas></div>
      <div class="ctl"><label><input type="checkbox" data-r="short" checked> overlay its short channel</label><span class="seg" data-r="ch"><button data-v="hbo" class="on">HbO</button><button data-v="hbr">HbR</button></span></div>
      <div class="card small" data-r="bands"></div></div><div class="plotbox grow"><canvas class="plot" data-r="psd"></canvas></div></div>`;
    const st = { ch: "hbo", short: true }, plot = new V.Plot($(el, '[data-r="psd"]'), { pad: [96, 24, 30, 64] });
    const isi = (() => { const t = P.D.events.map((e) => e.t); const d = t.slice(1).map((v, i) => v - t[i]); return V.median(d); })();
    const draw = () => { const hb = P.hb(), pi = mont.sel, p = P.pairs[pi];
      const A = V.welch(hb[pi][st.ch], P.fs, 1024), B = V.welch(hb[p.nearShort][st.ch], P.fs, 1024);
      let mx = 0, mn = 1e9; A.p.forEach((v, k) => { if (A.f[k] > 0.004) { mx = Math.max(mx, v); mn = Math.min(mn, v); } });
      plot.clear().x(0, 1.95).log().y(mn / 3, mx * 5);
      plot.vspan(0, 1 / isi * 1.5, { color: "#23864a", alpha: 0.12 }); plot.vspan(0.08, 0.12, { color: "#7048c8", alpha: 0.16 }); plot.vspan(0.2, 0.35, { color: "#0f8a8a", alpha: 0.14 }); plot.vspan(0.8, 1.6, { color: HBO, alpha: 0.1 });
      plot.frame({ xlabel: "frequency (Hz)", ylabel: "power (µM²/Hz)" });
      if (st.short) plot.line(B.f, B.p, { color: GREY, w: 2.2 }); plot.line(A.f, A.p, { color: st.ch === "hbo" ? HBO : HBR, w: 2.6 });
      [["task", 0.012, "#23864a"], ["Mayer", 0.085, "#7048c8"], ["breathing", 0.21, "#0f8a8a"], ["heartbeat", 0.82, HBO]].forEach(([s, x, c], k) => plot.text(plot.px(x), plot.T + 16 + (k < 3 ? k * 24 : 0), s, { px: true, color: c, bold: true, size: 20 }));
      plot.legend([[P.label(pi) + " (" + p.dist + " mm)", st.ch === "hbo" ? HBO : HBR]].concat(st.short ? [["short " + P.label(p.nearShort) + " (8 mm)", GREY]] : []), { y: plot.T + 50 });
      $(el, '[data-r="bands"]').innerHTML = `<b>Task</b> ≈ 1/${isi.toFixed(0)} s = ${(1 / isi).toFixed(3)} Hz<br><b>Mayer waves</b> ≈ 0.1 Hz (blood pressure)<br><b>Breathing</b> ≈ 0.2–0.3 Hz<br><b>Heartbeat</b> ≈ 1 Hz<br><span class="muted">Short channels see the scalp: physiology, no brain.</span>`; };
    const mont = Montage($(el, '[data-r="head"]'), { onPick: draw });
    $(el, '[data-r="short"]').onchange = (e) => { st.short = e.target.checked; draw(); };
    $$(el, '[data-r="ch"] button').forEach((b) => (b.onclick = () => { $$(el, '[data-r="ch"] button').forEach((x) => x.classList.remove("on")); b.classList.add("on"); st.ch = b.dataset.v; draw(); }));
    this.draw = () => { mont.draw(); draw(); }; }, enter() { this.draw(); } });

  /* ---------- motion ---------- */
  W("motion", { init(el) {
    el.innerHTML = `<div class="col" style="height:100%;gap:16px"><div class="ctl"><label><input type="checkbox" data-r="inj"> inject synthetic motion artifacts</label>
      <span class="seg" data-r="m"><button data-v="none">none</button><button data-v="tddr">TDDR</button><button data-v="spline">spline-style</button></span>
      <span class="seg" data-r="pair"><button data-v="S1_D1" class="on">S1–D1</button><button data-v="S5_D5">S5–D5</button><button data-v="S3_D2">S3–D2</button><button data-v="S6_D8">S6–D8</button></span><span class="readout" data-r="rms"></span></div>
      <div class="plotbox" style="height:300px"><canvas class="plot" data-r="full"></canvas></div><div class="row grow" style="gap:24px"><div class="plotbox grow"><canvas class="plot" data-r="z1"></canvas></div><div class="plotbox grow"><canvas class="plot" data-r="z2"></canvas></div></div></div>`;
    const st = { pair: "S1_D1" }, full = new V.Plot($(el, '[data-r="full"]'), { pad: [90, 20, 30, 56] }), z = [new V.Plot($(el, '[data-r="z1"]'), { pad: [90, 20, 30, 56] }), new V.Plot($(el, '[data-r="z2"]'), { pad: [90, 20, 30, 56] })];
    const draw = () => { const s = P.state, pi = pairIdx(st.pair), ch = P.pairs[pi].ch[850];
      $(el, '[data-r="inj"]').checked = s.inject; $$(el, '[data-r="m"] button').forEach((b) => b.classList.toggle("on", b.dataset.v === s.motion));
      const before = P.odMC({ motion: "none" })[ch], after = P.odMC()[ch], clean = P.odMC({ inject: false, motion: "none" })[ch];
      const lim = (x) => { let lo = 1e9, hi = -1e9; x.forEach((v) => { if (v < lo) lo = v; if (v > hi) hi = v; }); return [lo, hi]; };
      const [lo, hi] = lim(before); full.clear().x(0, P.n / P.fs).y(lo, hi);
      const arts = P.artifacts.filter((a) => a.pair === st.pair); if (s.inject) arts.forEach((a) => full.vline(a.t, { color: "#c62f38", label: a.kind }));
      full.frame({ xlabel: "time (s)", ylabel: "OD 850 nm" }); full.line({ t0: 0, dt: 1 / P.fs }, before, { color: GREY, w: 1.4 }); if (s.motion !== "none") full.line({ t0: 0, dt: 1 / P.fs }, after, { color: "#0f8a8a", w: 1.6 });
      full.legend([["uncorrected", GREY]].concat(s.motion !== "none" ? [[{ tddr: "TDDR", spline: "spline-style" }[s.motion], "#0f8a8a"]] : []));
      if (arts.length < 2) z[1].clear();
      arts.slice(0, 2).forEach((a, k) => { const p = z[k], t0 = a.t - 40, t1 = a.t + 60, i0 = Math.round(t0 * P.fs), i1 = Math.round(t1 * P.fs);
        const seg = [...before.slice(i0, i1), ...after.slice(i0, i1)]; let l = Math.min(...seg), h = Math.max(...seg);
        p.clear().x(t0, t1).y(l - 0.005, h + 0.005).frame({ xlabel: "time (s)", title: `${a.kind} at ${a.t} s` + (s.inject ? "" : " (tick 'inject')") });
        p.line({ t0: 0, dt: 1 / P.fs }, clean, { color: "#23864a", w: 1.5, dash: [5, 4] }); p.line({ t0: 0, dt: 1 / P.fs }, before, { color: GREY, w: 2 }); if (s.motion !== "none") p.line({ t0: 0, dt: 1 / P.fs }, after, { color: "#0f8a8a", w: 2.6 });
        p.legend([["truth (no artifact)", "#23864a"]]); });
      let e1 = 0, e0 = 0; const mc = V.mean(clean), ma = V.mean(after), mb = V.mean(before); for (let i = 0; i < clean.length; i++) { e1 += (after[i] - ma - clean[i] + mc) ** 2; e0 += (before[i] - mb - clean[i] + mc) ** 2; }
      $(el, '[data-r="rms"]').textContent = s.inject ? `error vs truth: ${Math.sqrt(e0 / clean.length).toFixed(4)} → ${Math.sqrt(e1 / clean.length).toFixed(4)}` : ""; };
    $(el, '[data-r="inj"]').onchange = (e) => { P.set("inject", e.target.checked); draw(); };
    $$(el, '[data-r="m"] button').forEach((b) => (b.onclick = () => { P.set("motion", b.dataset.v); draw(); }));
    $$(el, '[data-r="pair"] button').forEach((b) => (b.onclick = () => { $$(el, '[data-r="pair"] button').forEach((x) => x.classList.remove("on")); b.classList.add("on"); st.pair = b.dataset.v; draw(); }));
    this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- short-channel regression ---------- */
  W("ssr", { init(el) {
    el.innerHTML = `<div class="row" style="height:100%;gap:30px"><div class="col" style="width:520px"><div class="plotbox" style="height:330px"><canvas class="plot" data-r="head"></canvas></div>
      <div class="ctl"><label><input type="checkbox" data-r="on" checked> short-channel regression</label><label><input type="checkbox" data-r="hp"> fit β on drift-free data (≥ 0.01 Hz)</label></div>
      <span class="seg" data-r="cond"><button data-v="2">Tapping/Left</button><button data-v="3" class="on">Tapping/Right</button><button data-v="1">Control</button></span>
      <div class="card readout small" data-r="info"></div></div>
      <div class="col grow"><div class="plotbox" style="height:300px"><canvas class="plot" data-r="ts"></canvas></div><div class="plotbox grow"><canvas class="plot" data-r="ep"></canvas></div></div></div>`;
    const st = { cond: 3 }, ts = new V.Plot($(el, '[data-r="ts"]'), { pad: [90, 20, 30, 56] }), ep = new V.Plot($(el, '[data-r="ep"]'), { pad: [90, 20, 34, 56] });
    const draw = () => { const pi = mont.sel, p = P.pairs[pi], sh = P.pairs[p.nearShort], od = P.odMC(), yr = od[p.ch[850]], xr = od[sh.ch[850]];
      const y = V.bandpass(yr, P.fs, 0.01, 0.7), x = V.bandpass(xr, P.fs, 0.01, 0.7), rRaw = V.corr(yr, xr);
      ts.clear().x(900, 1100); const seg = [...sl(y, 900, 1100), ...sl(x, 900, 1100)]; ts.y(Math.min(...seg), Math.max(...seg));
      P.events().forEach((e) => { if (e.t > 890 && e.t < 1100) ts.vspan(e.t, e.t + 5, { color: P.condColor[e.c], alpha: 0.2 }); });
      ts.frame({ xlabel: "time (s)", ylabel: "OD 850 nm (0.01–0.7 Hz)", title: `long ${P.label(pi)} vs short ${P.label(p.nearShort)}:  r = ${V.corr(y, x).toFixed(2)} here, ${rRaw.toFixed(2)} on raw OD (drift)` });
      ts.line({ t0: 0, dt: 1 / P.fs }, x, { color: GREY, w: 2 }); ts.line({ t0: 0, dt: 1 / P.fs }, y, { color: "#0f8a8a", w: 2 });
      const off = P.epochs(pi, st.cond, { ssr: false }), on = P.epochs(pi, st.cond, { ssr: true }); const all = [...off.hboMean, ...on.hboMean, ...off.hbrMean, ...on.hbrMean];
      ep.clear().x(-5, 15).y(Math.min(...all) * 1.2 - 0.02, Math.max(...all) * 1.2 + 0.02); ep.vspan(0, 5, { color: "#999", alpha: 0.15 }); ep.frame({ xlabel: "time from onset (s)", ylabel: "Δ concentration (µM)", title: `${P.condName(st.cond)} block average, n = ${on.n}` });
      ep.hline(0, { dash: [] }); ep.line(off.t, off.hboMean, { color: HBO, w: 2.2, dash: [7, 5], alpha: 0.7 }); ep.line(off.t, off.hbrMean, { color: HBR, w: 2.2, dash: [7, 5], alpha: 0.7 });
      ep.line(on.t, on.hboMean, { color: HBO, w: 3.5 }); ep.line(on.t, on.hbrMean, { color: HBR, w: 3.5 }); ep.legend([["HbO with SSR", HBO], ["HbO without (dashed)", "#e59aa0"], ["HbR with SSR", HBR]]);
      P.odSSR({ ssr: true }); const b = p.ssrBeta850 ?? 0; $(el, '[data-r="info"]').innerHTML = `long ${p.dist} mm · short ${sh.dist} mm<br>y<sub>clean</sub> = y<sub>long</sub> − β·y<sub>short</sub>, β (850 nm) = <b>${b.toFixed(2)}</b>` +
        (b < 0 ? `<br><span class="pill tag-warn">β &lt; 0: slow drift dominates the fit</span>` : ""); };
    const mont = Montage($(el, '[data-r="head"]'), { onPick: draw });
    $(el, '[data-r="on"]').onchange = (e) => P.set("ssr", e.target.checked);
    $(el, '[data-r="hp"]').onchange = (e) => P.set("ssrHP", e.target.checked);
    $$(el, '[data-r="cond"] button').forEach((b) => (b.onclick = () => { $$(el, '[data-r="cond"] button').forEach((x) => x.classList.remove("on")); b.classList.add("on"); st.cond = +b.dataset.v; draw(); }));
    P.on((k) => { if ((k === "ssr" || k === "ssrHP") && el.closest("section").classList.contains("active")) draw(); });
    this.draw = () => { $(el, '[data-r="on"]').checked = P.state.ssr; $(el, '[data-r="hp"]').checked = P.state.ssrHP; mont.draw(); draw(); }; }, enter() { this.draw(); } });

  /* ---------- MBLL ---------- */
  W("mbll", { init(el) {
    const E = window.EXT;
    el.innerHTML = `<div class="row" style="height:100%;gap:36px"><div class="col" style="width:760px"><div class="plotbox" style="height:420px"><canvas class="plot" data-r="spec"></canvas></div>
      <div class="ctl"><label>λ₁ <input type="range" data-r="l1" min="650" max="950" step="5" value="760"><output></output></label><label>λ₂ <input type="range" data-r="l2" min="650" max="950" step="5" value="850"><output></output></label></div>
      <div class="readout" data-r="cond"></div></div>
      <div class="col grow"><div class="card" style="font-size:26px"><div class="mono" style="font-size:24px">ΔOD(λ) = [ε<sub>HbO</sub>(λ)·Δ[HbO] + ε<sub>HbR</sub>(λ)·Δ[HbR]] · d · ppf</div>
      <table class="eqkey" style="font-size:17px;line-height:1.25;margin-top:8px;border-collapse:collapse">
        <tr><td class="mono">ΔOD(λ)</td><td>change in optical density at wavelength λ: what we <b>measure</b> (unitless)</td></tr>
        <tr><td class="mono">λ</td><td>wavelength (760, 850 nm): one equation each → 2 equations, 2 unknowns</td></tr>
        <tr><td class="mono">ε<sub>HbO</sub>, ε<sub>HbR</sub></td><td>extinction coefficients: how strongly HbO / HbR absorb at λ (curves, left)</td></tr>
        <tr><td class="mono">Δ[HbO], Δ[HbR]</td><td>concentration changes: the two <b>unknowns</b> we solve for (µM)</td></tr>
        <tr><td class="mono">d</td><td>source–detector distance (mm)</td></tr>
        <tr><td class="mono">ppf</td><td>DPF (light scatters: path ≈ 6 × d) × partial volume (share in brain)</td></tr>
      </table>
      <div class="ctl" style="margin-top:14px"><label>ΔOD(λ₁) ×10⁻³ <input type="range" data-r="o1" min="-20" max="20" step="0.5" value="4"><output></output></label>
      <label>ΔOD(λ₂) ×10⁻³ <input type="range" data-r="o2" min="-20" max="20" step="0.5" value="8"><output></output></label>
      <label>distance d (mm) <input type="range" data-r="d" min="10" max="50" step="1" value="30"><output></output></label>
      <label>ppf <input type="range" data-r="ppf" min="1" max="8" step="0.5" value="6"><output></output></label>
      <button class="btn" data-ppf="1" style="font-size:19px;padding:6px 14px">Homer3: 1</button><button class="btn" data-ppf="6" style="font-size:19px;padding:6px 14px">MNE: 6</button></div></div>
      <div class="grid2" style="gap:20px"><div class="card"><div class="muted small">Δ[HbO]</div><div class="big hbo-t" data-r="hbo" style="font-size:64px;white-space:nowrap"></div></div><div class="card"><div class="muted small">Δ[HbR]</div><div class="big hbr-t" data-r="hbr" style="font-size:64px;white-space:nowrap"></div></div></div>
      <p class="small muted" data-r="note"></p></div></div>`;
    const spec = new V.Plot($(el, '[data-r="spec"]'), { pad: [96, 20, 30, 60] });
    const st = { l1: 760, l2: 850, o1: 4, o2: 8, d: 30, ppf: 6 };
    const eps = (w) => { const i = E.wl.indexOf(w); return [E.hbo[i], E.hbr[i]]; };
    const draw = () => { spec.clear().x(650, 950).y(0, 700).vline(st.l1, { color: "#7048c8", w: 3, dash: [], label: st.l1 + " nm" }).vline(st.l2, { color: "#0f8a8a", w: 3, dash: [], label: st.l2 + " nm" });
      spec.frame({ xlabel: "wavelength (nm)", ylabel: "absorption (MNE units)" }); spec.line(E.wl, E.hbo, { color: HBO, w: 3.5 }); spec.line(E.wl, E.hbr, { color: HBR, w: 3.5 }); spec.legend([["HbO", HBO], ["HbR", HBR]]);
      spec.text(800, 640, "isosbestic ≈ 800 nm", { size: 18, align: "center" });
      const e1 = eps(st.l1), e2 = eps(st.l2), L = st.d / 1000, M = [[e1[0] * L * st.ppf, e1[1] * L * st.ppf], [e2[0] * L * st.ppf, e2[1] * L * st.ppf]], det = M[0][0] * M[1][1] - M[0][1] * M[1][0];
      const o1 = st.o1 * 1e-3, o2 = st.o2 * 1e-3, hbo = ((M[1][1] * o1 - M[0][1] * o2) / det) * 1e-3 * 1e6, hbr = ((-M[1][0] * o1 + M[0][0] * o2) / det) * 1e-3 * 1e6;
      const n1 = Math.hypot(...M[0]) * Math.hypot(...M[1]), cond = Math.abs(det) / n1; // 1 = orthogonal rows, 0 = singular
      $(el, '[data-r="hbo"]').textContent = (hbo >= 0 ? "+" : "") + hbo.toFixed(2) + " µM"; $(el, '[data-r="hbr"]').textContent = (hbr >= 0 ? "+" : "") + hbr.toFixed(2) + " µM";
      $(el, '[data-r="cond"]').innerHTML = `how well the two wavelengths separate HbO from HbR: <b>${(cond * 100).toFixed(0)}%</b> ${cond < 0.15 ? "<span class='pill tag-bad'>nearly singular: noise explodes</span>" : cond < 0.35 ? "<span class='pill tag-warn'>weak</span>" : "<span class='pill tag-ok'>good</span>"}`;
      $(el, '[data-r="note"]').textContent = st.ppf === 1 ? "ppf = 1: Homer3's default. Units become µM·mm: not comparable with MNE." : `Amplitude ∝ 1/ppf. This slider also sets the ppf for the whole deck.`; };
    ["l1", "l2", "o1", "o2", "d"].forEach((k) => V.bind(el, `[data-r="${k}"]`, (v) => { st[k] = v; draw(); }));
    const ppfEl = V.bind(el, '[data-r="ppf"]', (v) => { st.ppf = v; P.set("ppf", v); draw(); });
    $$(el, "[data-ppf]").forEach((b) => (b.onclick = () => { ppfEl.value = b.dataset.ppf; ppfEl.dispatchEvent(new Event("input")); }));
    this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- filter playground ---------- */
  W("filter", { init(el) {
    el.innerHTML = `<div class="col" style="height:100%;gap:14px"><div class="ctl"><label>high-pass <input type="range" data-r="hp" min="0" max="100" value="50"><output></output></label>
      <label>low-pass <input type="range" data-r="lp" min="0.08" max="1.9" step="0.01" value="0.7"><output></output></label>
      <label>channel <select data-r="ch">${longOpts(DEF)}</select></label><button class="btn" data-r="mne">MNE tutorial 0.05–0.7</button><button class="btn" data-r="hom">Homer3 0.01–0.5</button></div>
      <div class="row" style="gap:24px;height:330px"><div class="plotbox grow"><canvas class="plot" data-r="psd"></canvas></div><div class="plotbox grow"><canvas class="plot" data-r="ep"></canvas></div></div>
      <div class="plotbox grow"><canvas class="plot" data-r="ts"></canvas></div></div>`;
    const psd = new V.Plot($(el, '[data-r="psd"]'), { pad: [90, 20, 30, 60] }), ep = new V.Plot($(el, '[data-r="ep"]'), { pad: [86, 20, 34, 60] }), ts = new V.Plot($(el, '[data-r="ts"]'), { pad: [90, 20, 30, 56] });
    const hpOf = (v) => +(0.001 * Math.pow(200, v / 100)).toPrecision(2); // 0.001 … 0.2 Hz, log
    const hpEl = $(el, '[data-r="hp"]'), lpEl = $(el, '[data-r="lp"]');
    const sync = () => { hpEl.value = Math.round((100 * Math.log(P.state.hp / 0.001)) / Math.log(200)); lpEl.value = P.state.lp; hpEl.parentElement.querySelector("output").textContent = P.state.hp + " Hz"; lpEl.parentElement.querySelector("output").textContent = P.state.lp + " Hz"; };
    const draw = V.raf(() => { const pi = +$(el, '[data-r="ch"]').value, s = P.state, raw = P.hb()[pi].hbo, f = P.hbF()[pi].hbo;
      const A = V.welch(raw, P.fs, 1024), B = V.welch(f, P.fs, 1024); let mx = 0; A.p.forEach((v, k) => { if (A.f[k] > 0.004) mx = Math.max(mx, v); });
      psd.clear().x(0, 1.95).log().y(mx * 1e-6, mx * 3).vspan(s.hp, s.lp, { color: "#23864a", alpha: 0.12 }).frame({ xlabel: "frequency (Hz)", ylabel: "HbO power" });
      psd.line(A.f, A.p, { color: GREY, w: 2 }); psd.line(B.f, B.p, { color: HBO, w: 2.5 }); psd.legend([["before", GREY], ["after", HBO]]);
      const e = P.epochs(pi, 3), e2 = P.epochs(pi, 2), all = [...e.hboMean, ...e.hbrMean, ...e2.hboMean];
      ep.clear().x(-5, 15).y(Math.min(...all) - 0.05, Math.max(...all) + 0.05).vspan(0, 5, { color: "#999", alpha: 0.15 }).frame({ xlabel: "time from onset (s)", ylabel: "µM", title: "block average" });
      ep.hline(0, { dash: [] }); ep.line(e.t, e.hboMean, { color: HBO, w: 3 }); ep.line(e.t, e.hbrMean, { color: HBR, w: 3 }); ep.line(e2.t, e2.hboMean, { color: AMB, w: 2.5, dash: [6, 4] });
      ep.legend([["HbO right tap", HBO], ["HbR right tap", HBR], ["HbO left tap", AMB]]);
      const t0 = 1000, t1 = 1200; const seg = [...sl(raw, t0, t1)].map((v) => v - V.mean(raw)); ts.clear().x(t0, t1).y(Math.min(...seg), Math.max(...seg));
      P.events().forEach((ev) => { if (ev.t > t0 - 5 && ev.t < t1) ts.vspan(ev.t, ev.t + 5, { color: P.condColor[ev.c], alpha: 0.22 }); });
      ts.frame({ xlabel: "time (s)", ylabel: "HbO (µM)" }); const m = V.mean(raw); ts.line({ t0: 0, dt: 1 / P.fs }, raw.map((v) => v - m), { color: GREY, w: 1.3 }); ts.line({ t0: 0, dt: 1 / P.fs }, f, { color: HBO, w: 2.8 }); });
    hpEl.addEventListener("input", () => { P.set("hp", hpOf(+hpEl.value)); sync(); draw(); }); lpEl.addEventListener("input", () => { P.set("lp", +lpEl.value); sync(); draw(); });
    $(el, '[data-r="ch"]').onchange = draw;
    $(el, '[data-r="mne"]').onclick = () => { P.set("hp", 0.05); P.set("lp", 0.7); sync(); draw(); }; $(el, '[data-r="hom"]').onclick = () => { P.set("hp", 0.01); P.set("lp", 0.5); sync(); draw(); };
    this.draw = () => { sync(); draw(); }; }, enter() { this.draw(); } });

  /* ---------- block average + topography ---------- */
  W("blockavg", { init(el) {
    el.innerHTML = `<div class="row" style="height:100%;gap:28px"><div class="col" style="width:540px;gap:12px"><div class="plotbox" style="height:300px"><canvas class="plot" data-r="head"></canvas></div>
      <div class="plotbox" style="height:300px"><canvas class="plot" data-r="topo"></canvas></div><div class="ctl"><label>map at <input type="range" data-r="tt" min="-5" max="15" step="0.5" value="6"><output></output></label></div></div>
      <div class="col grow"><div class="ctl"><span class="seg" data-r="cond"><button data-v="1">Control</button><button data-v="2">Tapping/Left</button><button data-v="3" class="on">Tapping/Right</button></span>
      <label><input type="checkbox" data-r="trials"> single trials</label><label><input type="checkbox" data-r="base" checked> baseline-correct</label><span class="readout" data-r="n"></span></div>
      <div class="plotbox grow"><canvas class="plot" data-r="ep"></canvas></div></div></div>`;
    const st = { cond: 3, trials: false, base: true, tt: 6 }, ep = new V.Plot($(el, '[data-r="ep"]'), { pad: [96, 24, 34, 60] });
    const draw = () => { const pi = mont.sel, o = { baseline: st.base }, e = P.epochs(pi, st.cond, o);
      let lo = Math.min(...e.hboMean, ...e.hbrMean), hi = Math.max(...e.hboMean, ...e.hbrMean); if (st.trials) e.hbo.concat(e.hbr).forEach((x) => x.forEach((v) => { lo = Math.min(lo, v); hi = Math.max(hi, v); }));
      const pad = (hi - lo) * 0.1 + 0.02; ep.clear().x(-5, 15).y(lo - pad, hi + pad).vspan(0, 5, { color: "#999", alpha: 0.15 }).vline(st.tt, { color: AMB, w: 2.5 });
      ep.frame({ xlabel: "time from onset (s)", ylabel: "Δ concentration (µM)", title: `${P.label(pi)} · ${P.condName(st.cond)}` + (P.good(pi) ? "" : "  (pruned channel!)") }); ep.hline(0, { dash: [] });
      if (st.trials) { e.hbo.forEach((x) => ep.line(e.t, x, { color: HBO, w: 1, alpha: 0.25 })); e.hbr.forEach((x) => ep.line(e.t, x, { color: HBR, w: 1, alpha: 0.25 })); }
      ep.band(e.t, e.hboMean.map((v, i) => v - e.hboSE[i]), e.hboMean.map((v, i) => v + e.hboSE[i]), { color: HBO, alpha: 0.2 }); ep.band(e.t, e.hbrMean.map((v, i) => v - e.hbrSE[i]), e.hbrMean.map((v, i) => v + e.hbrSE[i]), { color: HBR, alpha: 0.2 });
      ep.line(e.t, e.hboMean, { color: HBO, w: 4 }); ep.line(e.t, e.hbrMean, { color: HBR, w: 4 }); ep.legend([["HbO ± SE", HBO], ["HbR ± SE", HBR]]);
      $(el, '[data-r="n"]').textContent = `n = ${e.n} trials`;
      // topography of HbO at time tt across good long channels
      const pts = [], vals = []; P.long.forEach((k) => { if (!P.good(k)) return; const ek = P.epochs(k, st.cond, o), i = Math.round((st.tt + 5) * P.fs); pts.push(P.pairs[k].mid); vals.push(ek.hboMean[i]); });
      const hc = $(el, '[data-r="topo"]'), h = new V.Head(hc, { cy: 0.06 }); h.R = Math.min((h.w - 30) / 1.9, (h.h - 50) / 0.8); h.clear();
      h.interp(pts, vals, { vmin: -0.25, vmax: 0.25, reach: 0.3, step: 4 }); pts.forEach((p) => h.dot(p, { r: 4, color: "#111", stroke: "none" }));
      h.g.fillStyle = "#3d4350"; h.g.font = '700 18px "Avenir Next", Arial'; h.g.fillText(`HbO at ${st.tt} s (±0.25 µM)`, 10, 22); };
    const mont = Montage($(el, '[data-r="head"]'), { onPick: draw });
    $$(el, '[data-r="cond"] button').forEach((b) => (b.onclick = () => { $$(el, '[data-r="cond"] button').forEach((x) => x.classList.remove("on")); b.classList.add("on"); st.cond = +b.dataset.v; draw(); }));
    $(el, '[data-r="trials"]').onchange = (e) => { st.trials = e.target.checked; draw(); }; $(el, '[data-r="base"]').onchange = (e) => { st.base = e.target.checked; draw(); };
    V.bind(el, '[data-r="tt"]', V.raf((v) => { st.tt = v; draw(); }), (v) => v + " s");
    this.draw = () => { mont.draw(); draw(); }; }, enter() { this.draw(); } });

  /* ---------- GLM ---------- */
  W("glm", { init(el) {
    el.innerHTML = `<div class="col" style="height:100%;gap:14px"><div class="ctl"><label>HRF peak <input type="range" data-r="pk" min="3" max="9" step="0.5" value="5"><output></output></label>
      <label><input type="checkbox" data-r="sr" checked> short-channel regressors</label><span class="seg" data-r="nm"><button data-v="ols">OLS</button><button data-v="ar" class="on">AR(8) pre-whitened</button></span>
      <label>channel <select data-r="ch">${longOpts(DEF)}</select></label></div>
      <div class="row grow" style="gap:22px"><div class="plotbox" style="width:330px"><canvas class="plot" data-r="dm"></canvas></div>
      <div class="col grow" style="gap:14px"><div class="plotbox" style="height:290px"><canvas class="plot" data-r="fit"></canvas></div><div class="row grow" style="gap:16px">
      <div class="plotbox grow"><canvas class="plot" data-r="t1"></canvas></div><div class="plotbox grow"><canvas class="plot" data-r="t2"></canvas></div><div class="plotbox grow"><canvas class="plot" data-r="t3"></canvas></div><div class="col" style="width:330px;gap:6px"><div class="card readout small" data-r="tab" style="padding:16px 18px"></div></div></div></div></div></div>`;
    const st = { hrfPeak: 5, shortReg: true, noise: "ar" }, fit = new V.Plot($(el, '[data-r="fit"]'), { pad: [80, 20, 34, 56] });
    const draw = V.raf(() => { const pi = +$(el, '[data-r="ch"]').value, r = P.glm(pi, "hbo", st), dm = P.design(st), y = P.hb()[pi].hbo;
      // design matrix image
      const c = $(el, '[data-r="dm"]'), w = c.clientWidth, h = c.clientHeight; c.width = w * 2; c.height = h * 2; const g = c.getContext("2d"); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, w, h);
      const show = dm.names.map((n, i) => i).filter((i) => !dm.names[i].startsWith("drift_") || +dm.names[i].slice(6) <= 6), cw = (w - 30) / show.length, top = 120, bh = h - top - 14;
      show.forEach((ci, k) => { const col = dm.cols[ci]; let lo = Math.min(...col), hi = Math.max(...col); if (hi === lo) { lo -= 1; hi += 1; }
        for (let yy = 0; yy < bh; yy += 2) { const v = col[Math.floor((yy / bh) * P.n)]; const q = Math.round(255 * (1 - (v - lo) / (hi - lo))); g.fillStyle = `rgb(${q},${q},${q})`; g.fillRect(15 + k * cw, top + yy, cw - 2, 2); }
        g.save(); g.translate(15 + k * cw + cw / 2, top - 8); g.rotate(-Math.PI / 2.4); g.fillStyle = k < 3 ? [GREY, HBR, AMB][k] : "#3d4350"; g.font = `${k < 3 ? "700 " : ""}15px "Avenir Next", Arial`; g.fillText(dm.names[ci].replace("Tapping/", "Tap "), 0, 0); g.restore(); });
      g.fillStyle = "#6b7280"; g.font = '15px "Avenir Next"'; g.fillText(`design matrix: ${dm.names.length} columns`, 12, 18); g.fillText(`(${dm.names.filter((n) => n.startsWith("drift_")).length} cosine drifts, first 6 shown)`, 12, 38);
      const t0 = 1000, t1 = 1300, m = V.mean(y); fit.clear().x(t0, t1); const seg = sl(y, t0, t1).map((v) => v - m); fit.y(Math.min(...seg), Math.max(...seg));
      P.events().forEach((e) => { if (e.t > t0 - 5 && e.t < t1) fit.vspan(e.t, e.t + 5, { color: P.condColor[e.c], alpha: 0.22 }); });
      fit.frame({ xlabel: "time (s)", ylabel: "HbO (µM)", title: `${P.label(pi)}: data and model fit` }); fit.line({ t0: 0, dt: 1 / P.fs }, y.map((v) => v - m), { color: GREY, w: 1.3 });
      const mf = V.mean(r.fit); fit.line({ t0: 0, dt: 1 / P.fs }, r.fit.map((v) => v - mf), { color: HBO, w: 2.6 }); fit.legend([["data", GREY], ["Xβ", HBO]]);
      const lr = V.contrast(r, [0, 1, -1]);
      $(el, '[data-r="tab"]').innerHTML = `<table class="t" style="font-size:19px"><tr><th>HbO</th><th>β</th><th>t</th></tr>` + [0, 1, 2].map((i) => `<tr><td>${dm.names[i].replace("Tapping/", "Tap ")}</td><td>${(r.beta[i]).toFixed(3)}</td><td><b>${r.t[i].toFixed(1)}</b></td></tr>`).join("") + `<tr><td>Left − Right</td><td>${lr.effect.toFixed(3)}</td><td><b>${lr.t.toFixed(1)}</b></td></tr></table>`;
      // t maps
      const maps = [["Tapping/Left", (R) => R.t[1]], ["Tapping/Right", (R) => R.t[2]], ["Left − Right", (R) => V.contrast(R, [0, 1, -1]).t]];
      maps.forEach(([nm, fn], k) => { const cv = $(el, `[data-r="t${k + 1}"]`), hh = new V.Head(cv, { cy: 0.06 }); hh.R = Math.min((hh.w - 20) / 1.9, (hh.h - 50) / 0.8); hh.clear();
        const pts = [], vals = []; P.long.forEach((q) => { if (!P.good(q)) return; pts.push(P.pairs[q].mid); vals.push(fn(P.glm(q, "hbo", st))); });
        const lim = Math.max(4, ...vals.map(Math.abs)); hh.interp(pts, vals, { vmin: -lim, vmax: lim, reach: 0.3, step: 4 }); pts.forEach((p) => hh.dot(p, { r: 3.5, color: "#111", stroke: "none" }));
        hh.g.fillStyle = "#3d4350"; hh.g.font = '700 19px "Avenir Next", Arial'; hh.g.fillText(nm, 10, 22); hh.g.font = '16px "Avenir Next", Arial'; hh.g.fillText(`t, colour ±${lim.toFixed(0)}`, 10, 44); }); });
    V.bind(el, '[data-r="pk"]', (v) => { st.hrfPeak = v; draw(); }, (v) => v + " s");
    $(el, '[data-r="sr"]').onchange = (e) => { st.shortReg = e.target.checked; draw(); }; $(el, '[data-r="ch"]').onchange = draw;
    $$(el, '[data-r="nm"] button').forEach((b) => (b.onclick = () => { $$(el, '[data-r="nm"] button').forEach((x) => x.classList.remove("on")); b.classList.add("on"); st.noise = b.dataset.v; draw(); }));
    this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- activation metrics ---------- */
  function metricsFor(e, a, b) { // e: epochs, window [a,b] s
    const out = {}; ["hbo", "hbr"].forEach((k) => { const m = e[k + "Mean"], idx = []; e.t.forEach((t, i) => { if (t >= a && t <= b) idx.push(i); });
      let s = 0, pk = k === "hbo" ? -1e9 : 1e9, tp = 0; idx.forEach((i) => { s += m[i]; if ((k === "hbo" && m[i] > pk) || (k === "hbr" && m[i] < pk)) { pk = m[i]; tp = e.t[i]; } });
      out[k] = { mean: s / idx.length, peak: pk, ttp: tp, auc: s / P.fs }; }); return out; }
  P.metricsFor = metricsFor;
  W("metrics", { init(el) {
    el.innerHTML = `<div class="row" style="height:100%;gap:28px"><div class="col grow"><div class="ctl"><label>window start <input type="range" data-r="a" min="-2" max="12" step="0.5" value="3"><output></output></label>
      <label>end <input type="range" data-r="b" min="0" max="15" step="0.5" value="10"><output></output></label><label>channel <select data-r="ch">${longOpts(DEF)}</select></label></div>
      <div class="plotbox grow"><canvas class="plot" data-r="ep"></canvas></div></div>
      <div class="col" style="width:600px"><div data-r="tab"></div><button class="btn primary" data-r="dl">⬇ Download tidy CSV: all channels × conditions</button>
      <p class="hint">One row per subject · channel · condition · chroma · metric. Ready for R, pandas, JASP, SPSS.</p></div></div>`;
    const st = { a: 3, b: 10 }, ep = new V.Plot($(el, '[data-r="ep"]'), { pad: [96, 24, 34, 60] });
    const draw = V.raf(() => { const pi = +$(el, '[data-r="ch"]').value, E = [1, 2, 3].map((c) => P.epochs(pi, c)); const all = E.flatMap((e) => [...e.hboMean, ...e.hbrMean]);
      ep.clear().x(-5, 15).y(Math.min(...all) - 0.05, Math.max(...all) + 0.05).vspan(st.a, st.b, { color: AMB, alpha: 0.18 }).vspan(0, 5, { color: "#999", alpha: 0.1 });
      ep.frame({ xlabel: "time from onset (s)", ylabel: "HbO (µM)", title: P.label(pi) + " — shaded = analysis window" }); ep.hline(0, { dash: [] });
      E.forEach((e, k) => { ep.line(e.t, e.hboMean, { color: [GREY, HBR, AMB][k], w: 3.5 }); const mm = metricsFor(e, st.a, st.b).hbo; ep.dots([mm.ttp], [mm.peak], { color: [GREY, HBR, AMB][k], r: 8, alpha: 1 }); });
      ep.legend([["Control", GREY], ["Tapping/Left", HBR], ["Tapping/Right", AMB]]);
      const rows = E.map((e, k) => [P.condName(k + 1), metricsFor(e, st.a, st.b).hbo]);
      $(el, '[data-r="tab"]').innerHTML = `<table class="t"><tr><th>HbO</th><th>mean</th><th>peak</th><th>t-peak</th><th>AUC</th></tr>` + rows.map(([n, m]) => `<tr><td>${n.replace("Tapping/", "Tap ")}</td><td>${m.mean.toFixed(3)}</td><td>${m.peak.toFixed(3)}</td><td>${m.ttp.toFixed(1)} s</td><td>${m.auc.toFixed(2)}</td></tr>`).join("") + `</table><p class="small muted" style="margin-top:10px">µM; AUC in µM·s. Peak = dot on the curve.</p>`; });
    V.bind(el, '[data-r="a"]', (v) => { st.a = Math.min(v, st.b - 0.5); draw(); }, (v) => v + " s"); V.bind(el, '[data-r="b"]', (v) => { st.b = Math.max(v, st.a + 0.5); draw(); }, (v) => v + " s");
    $(el, '[data-r="ch"]').onchange = draw;
    $(el, '[data-r="dl"]').onclick = () => { const L = ["subject,channel,hemisphere,condition,chroma,metric,value"]; P.long.forEach((pi) => { if (!P.good(pi)) return; [1, 2, 3].forEach((c) => { const m = metricsFor(P.epochs(pi, c), st.a, st.b);
      ["hbo", "hbr"].forEach((k) => ["mean", "peak", "ttp", "auc"].forEach((mt) => L.push(["sub-01", P.pairs[pi].sd, P.pairs[pi].hemi, P.condName(c), k, mt, m[k][mt].toFixed(5)].join(",")))); }); });
      V.download(`sub-01_activation_${st.a}-${st.b}s.csv`, L.join("\n")); };
    this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- export ---------- */
  W("export", { init(el) {
    el.innerHTML = `<div class="col" style="gap:16px"><button class="btn" data-r="ts">⬇ Processed HbO/HbR time series (CSV)</button><button class="btn" data-r="ep">⬇ Block averages, all channels (CSV)</button>
      <button class="btn" data-r="glm">⬇ GLM results: β, t per channel × condition (CSV)</button><button class="btn" data-r="cfg">⬇ Pipeline settings (JSON)</button><p class="hint" data-r="msg">Files are computed live from the current pipeline settings.</p></div>`;
    const good = () => P.long.filter((pi) => P.good(pi));
    $(el, '[data-r="ts"]').onclick = () => { const H = P.hbF(), g = good(), L = ["time," + g.flatMap((pi) => [P.pairs[pi].sd + " hbo", P.pairs[pi].sd + " hbr"]).join(",")];
      for (let i = 0; i < P.n; i++) L.push((i / P.fs).toFixed(3) + "," + g.flatMap((pi) => [H[pi].hbo[i].toFixed(5), H[pi].hbr[i].toFixed(5)]).join(",")); V.download("sub-01_haemo_processed.csv", L.join("\n")); };
    $(el, '[data-r="ep"]').onclick = () => { const L = ["channel,condition,chroma,time,mean,se,n"]; good().forEach((pi) => [1, 2, 3].forEach((c) => { const e = P.epochs(pi, c);
      ["hbo", "hbr"].forEach((k) => e.t.forEach((t, i) => L.push([P.pairs[pi].sd, P.condName(c), k, t.toFixed(3), e[k + "Mean"][i].toFixed(5), e[k + "SE"][i].toFixed(5), e.n].join(",")))); })); V.download("sub-01_block_averages.csv", L.join("\n")); };
    $(el, '[data-r="glm"]').onclick = () => { const L = ["channel,chroma,condition,beta,t"]; good().forEach((pi) => ["hbo", "hbr"].forEach((k) => { const r = P.glm(pi, k); [0, 1, 2].forEach((i) => L.push([P.pairs[pi].sd, k, r.names[i], r.beta[i].toFixed(5), r.t[i].toFixed(3)].join(","))); }));
      V.download("sub-01_glm.csv", L.join("\n")); };
    $(el, '[data-r="cfg"]').onclick = () => V.download("pipeline_settings.json", JSON.stringify(Object.assign({ data: P.D.source, software: "fNIRS interactive deck (JS re-implementation of the MNE-NIRS tutorial steps)" }, P.state), null, 2));
  } });

  /* ---------- connectivity ---------- */
  W("conn", { init(el) {
    el.innerHTML = `<div class="row" style="height:100%;gap:30px"><div class="col" style="width:640px"><div class="plotbox" style="height:600px;padding:6px"><canvas class="plot" data-r="hm"></canvas></div>
      <div class="row" style="gap:10px;align-items:center"><canvas data-r="cb" style="width:70px;height:60px"></canvas><span class="hint">Pearson r · left hemisphere block, then right · click a cell</span></div></div>
      <div class="col grow"><div class="ctl"><span class="seg" data-r="mode"><button data-v="naive" class="on">1 · naive</button><button data-v="task">2 · task regressed</button><button data-v="ar">3 · + AR pre-whitening</button></span>
      <span class="seg" data-r="chroma"><button data-v="hbo" class="on">HbO</button><button data-v="hbr">HbR</button></span></div>
      <div class="grid3" data-r="big"></div><div class="plotbox grow"><canvas class="plot" data-r="ts"></canvas></div><p class="small" data-r="pair" style="margin:0"></p></div></div>`;
    const st = { mode: "naive", chroma: "hbo", sel: [2, 12] }, ts = new V.Plot($(el, '[data-r="ts"]'), { pad: [70, 20, 34, 56] });
    let hit;
    const draw = V.raf(() => { const C = P.connData(st.mode, st.chroma), nL = C.idx.filter((pi) => P.pairs[pi].hemi === "L").length;
      hit = V.heatmap($(el, '[data-r="hm"]'), C.R, { sel: st.sel, groups: [nL] }); V.colorbar($(el, '[data-r="cb"]'));
      $(el, '[data-r="big"]').innerHTML = ["naive", "task", "ar"].map((m, k) => { const v = P.connData(m, st.chroma).meanAbs; return `<div class="card" style="padding:16px 20px;${m === st.mode ? "border-color:#d98a04;background:#fff6e2" : ""}"><div class="big" style="font-size:72px;color:${["#c62f38", "#d98a04", "#23864a"][k]}">${v.toFixed(2)}</div><div class="small">mean |r| · ${["naive", "task regressed", "+ pre-whitening"][k]}</div></div>`; }).join("");
      const [i, j] = st.sel, a = C.X[i], b = C.X[j], za = V.std(a), zb = V.std(b), ma = V.mean(a), mb = V.mean(b), t0 = 1000, t1 = 1150;
      ts.clear().x(t0, t1).y(-4, 4).frame({ xlabel: "time (s)", ylabel: "z", title: `${P.label(C.idx[i])} vs ${P.label(C.idx[j])}: r = ${C.R[i][j].toFixed(2)}` });
      const off = st.mode === "ar" ? Math.round(2 * P.fs) : 0; // whitened series are shorter by p samples
      ts.line({ t0: off / P.fs, dt: 1 / P.fs }, a.map((v) => (v - ma) / za), { color: "#7048c8", w: 2 }); ts.line({ t0: off / P.fs, dt: 1 / P.fs }, b.map((v) => (v - mb) / zb), { color: "#0f8a8a", w: 2 });
      $(el, '[data-r="pair"]').textContent = { naive: "Naive: filtered task data. The shared task response and systemic physiology make everything correlate.", task: "GLM residuals: the task-evoked response is removed (background connectivity).", ar: "AR(2 s) pre-whitening: removes serial autocorrelation, which inflates r between slow signals (Santosa et al. 2017)." }[st.mode]; });
    $(el, '[data-r="hm"]').addEventListener("click", (e) => { const [x, y] = V.local(e, e.target), h = hit && hit(x, y); if (h && h[0] !== h[1]) { st.sel = h; draw(); } });
    $(el, '[data-r="hm"]').style.cursor = "pointer";
    const segs = (r, k) => $$(el, `[data-r="${r}"] button`).forEach((b) => (b.onclick = () => { $$(el, `[data-r="${r}"] button`).forEach((x) => x.classList.remove("on")); b.classList.add("on"); st[k] = b.dataset.v; draw(); }));
    segs("mode", "mode"); segs("chroma", "chroma"); this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- graph toy ---------- */
  W("graphtoy", { init(el) {
    el.innerHTML = `<div class="row" style="height:100%;gap:30px"><div class="col" style="width:760px"><div class="plotbox grow"><canvas class="plot" data-r="g"></canvas></div>
      <div class="ctl"><button class="btn" data-p="ring">ring</button><button class="btn" data-p="star">hub (star)</button><button class="btn" data-p="two">two modules</button><button class="btn" data-p="full">complete</button><button class="btn" data-p="none">clear</button></div>
      <p class="hint">Click between two nodes to add or remove the edge.</p></div><div class="col grow" data-r="m"></div></div>`;
    const n = 8, pos = Array.from({ length: n }, (_, i) => [Math.cos((2 * Math.PI * i) / n - Math.PI / 2), Math.sin((2 * Math.PI * i) / n - Math.PI / 2)]);
    let A = Array.from({ length: n }, () => new Uint8Array(n)); const add = (i, j) => (A[i][j] = A[j][i] = 1);
    const preset = (p) => { A = Array.from({ length: n }, () => new Uint8Array(n));
      if (p === "ring") for (let i = 0; i < n; i++) add(i, (i + 1) % n); if (p === "star") for (let i = 1; i < n; i++) add(0, i); if (p === "full") for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) add(i, j);
      if (p === "two") { [[0, 1], [1, 2], [2, 3], [0, 2], [1, 3], [0, 3], [4, 5], [5, 6], [6, 7], [4, 6], [5, 7], [3, 4]].forEach(([a, b]) => add(a, b)); } draw(); };
    const cv = $(el, '[data-r="g"]'); let geo;
    const draw = () => { const w = cv.clientWidth, h = cv.clientHeight; cv.width = w * 2; cv.height = h * 2; const g = cv.getContext("2d"); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, w, h);
      const R = Math.min(w, h) / 2 - 60, P2 = pos.map(([x, y]) => [w / 2 + x * R, h / 2 + y * R]); geo = P2; const M = V.graphMetrics(A);
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { g.beginPath(); g.moveTo(...P2[i]); g.lineTo(...P2[j]); if (A[i][j]) { g.strokeStyle = "#3d4350"; g.lineWidth = 5; g.setLineDash([]); } else { g.strokeStyle = "#e1dbcf"; g.lineWidth = 1.5; g.setLineDash([5, 6]); } g.stroke(); }
      g.setLineDash([]); const bmax = Math.max(...M.bc, 1e-9);
      P2.forEach(([x, y], i) => { g.beginPath(); g.arc(x, y, 22 + M.deg[i] * 3, 0, 7); g.fillStyle = V.cat[M.comm[i] % 8]; g.fill(); if (M.bc[i] === bmax && bmax > 0) { g.lineWidth = 6; g.strokeStyle = "#111"; g.stroke(); }
        g.fillStyle = "#fff"; g.font = '700 22px "Avenir Next", Arial'; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(i + 1, x, y); });
      const fin = (v) => (isFinite(v) ? v.toFixed(2) : "∞");
      $(el, '[data-r="m"]').innerHTML = `<table class="t"><tr><th>Metric</th><th>Value</th><th>Meaning</th></tr>
        <tr><td>edges · density</td><td class="mono">${M.m} · ${(M.m / 28).toFixed(2)}</td><td>how many of the 28 possible links exist</td></tr>
        <tr><td>degree (node size)</td><td class="mono">${M.deg.join(" ")}</td><td>links per node</td></tr>
        <tr><td>clustering C</td><td class="mono">${M.C.toFixed(2)}</td><td>are my neighbours connected to each other?</td></tr>
        <tr><td>path length L</td><td class="mono">${fin(M.L)}</td><td>average steps between nodes</td></tr>
        <tr><td>global efficiency E</td><td class="mono">${M.E.toFixed(2)}</td><td>mean 1/steps (works if disconnected)</td></tr>
        <tr><td>modularity Q (colours)</td><td class="mono">${M.Q.toFixed(2)}</td><td>how well it splits into communities</td></tr>
        <tr><td>betweenness (black ring)</td><td class="mono">${M.bc.map((v) => v.toFixed(2)).join(" ")}</td><td>share of shortest paths through a node: hubs</td></tr></table>`; };
    cv.addEventListener("click", (e) => { const [x, y] = V.local(e, cv); let best = null, bd = 30;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const [ax, ay] = geo[i], [bx, by] = geo[j], L2 = (bx - ax) ** 2 + (by - ay) ** 2, u = Math.max(0.1, Math.min(0.9, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2)), d = Math.hypot(ax + u * (bx - ax) - x, ay + u * (by - ay) - y); if (d < bd) { bd = d; best = [i, j]; } }
      if (best) { const [i, j] = best; A[i][j] = A[j][i] = A[i][j] ? 0 : 1; draw(); } });
    $$(el, "[data-p]").forEach((b) => (b.onclick = () => preset(b.dataset.p))); preset("two"); this.draw = draw; }, enter() { this.draw(); } });

  /* ---------- graph on the real data ---------- */
  W("graph", { init(el) {
    el.innerHTML = `<div class="row" style="height:100%;gap:28px"><div class="col" style="width:820px"><div class="plotbox grow"><canvas class="plot" data-r="g"></canvas></div>
      <div class="readout small" data-r="node">Click a node.</div></div><div class="col grow"><div class="ctl"><label>density <input type="range" data-r="d" min="0.05" max="0.5" step="0.05" value="0.2"><output></output></label>
      <span class="seg" data-r="mode"><button data-v="naive">naive</button><button data-v="task">task regr.</button><button data-v="ar" class="on">pre-whitened</button></span></div>
      <div class="grid3" data-r="cards" style="gap:12px"></div><div class="plotbox" style="height:300px;flex:none"><canvas class="plot" data-r="curve"></canvas></div></div></div>`;
    const st = { d: 0.2, mode: "ar", node: -1 }, curve = new V.Plot($(el, '[data-r="curve"]'), { pad: [70, 20, 34, 56] }), cv = $(el, '[data-r="g"]'); let geo = [];
    const rand = (n, m) => { let c = 0, l = 0, e = 0, k = 0; for (let s = 1; s <= 20; s++) { const G = V.graphMetrics(V.randomGraph(n, m, s * 7919)); c += G.C; e += G.E; if (isFinite(G.L)) { l += G.L; k++; } } return { C: c / 20, E: e / 20, L: k ? l / k : Infinity }; };
    const draw = V.raf(() => { const C = P.connData(st.mode, "hbo"), n = C.idx.length, Aw = C.R.map((r) => r.map((v) => Math.abs(v)));
      const A = V.thresholdDensity(Aw, st.d), M = V.graphMetrics(A), Rd = rand(n, M.m), sigma = (M.C / Rd.C) / (M.L / Rd.L);
      const hd = new V.Head(cv, { cy: 0.06 }); hd.R = Math.min((hd.w - 40) / 1.9, (hd.h - 40) / 0.82); hd.clear();
      const g = hd.g, [cx, cy] = hd.P([0, 0]); g.save(); g.strokeStyle = "#c9c2b4"; g.lineWidth = 2; g.setLineDash([6, 6]); g.beginPath(); g.arc(cx, cy, hd.R, Math.PI * 0.9, Math.PI * 2.1); g.stroke(); g.restore();
      const pts = C.idx.map((pi) => P.pairs[pi].mid); geo = pts.map((p) => hd.P(p));
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (A[i][j]) { const hl = st.node === i || st.node === j; hd.seg(pts[i], pts[j], { color: hl ? "#111" : P.pairs[C.idx[i]].hemi !== P.pairs[C.idx[j]].hemi ? "#d98a04" : "#7b8190", w: hl ? 4 : 2.2, alpha: st.node >= 0 && !hl ? 0.25 : 0.8 }); }
      pts.forEach((p, i) => hd.dot(p, { r: 9 + M.deg[i] * 1.6, color: V.cat[M.comm[i] % 8], lw: i === st.node ? 5 : 2, stroke: i === st.node ? "#111" : "#fff" }));
      hd.label([-0.85, 0.5], "left", { size: 22, color: "#3d4350" }); hd.label([0.85, 0.5], "right", { size: 22, color: "#3d4350" });
      const card = (lab, v, sub) => `<div class="card" style="padding:10px 16px"><div class="big" style="font-size:48px">${v}</div><div class="small">${lab}</div><div class="hint" style="font-size:18px">${sub}</div></div>`;
      $(el, '[data-r="cards"]').innerHTML = card("clustering C", M.C.toFixed(2), `random: ${Rd.C.toFixed(2)}`) + card("global efficiency", M.E.toFixed(2), `random: ${Rd.E.toFixed(2)}`) + card("modularity Q", M.Q.toFixed(2), `${new Set(M.comm).size} modules (colours)`) +
        card("path length L", isFinite(M.L) ? M.L.toFixed(2) : "∞", `random: ${isFinite(Rd.L) ? Rd.L.toFixed(2) : "∞"}`) + card("small-world σ", isFinite(sigma) ? sigma.toFixed(2) : "–", "(C/C<sub>r</sub>)/(L/L<sub>r</sub>), > 1") + card("edges", M.m, `${n} nodes · amber = between hemispheres`);
      if (!this._curve || this._curve.mode !== st.mode) { const ds = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5]; this._curve = { mode: st.mode, ds, v: ds.map((d) => V.graphMetrics(V.thresholdDensity(Aw, d))) }; }
      const cvd = this._curve; curve.clear().x(0.05, 0.5).y(0, 1).vline(st.d, { color: AMB, w: 3 }).frame({ xlabel: "edge density", title: "same data, different threshold → different 'network'" });
      curve.line(cvd.ds, cvd.v.map((m) => m.C), { color: "#2563b8", w: 3 }); curve.line(cvd.ds, cvd.v.map((m) => m.E), { color: AMB, w: 3 }); curve.line(cvd.ds, cvd.v.map((m) => m.Q), { color: "#23864a", w: 3 });
      curve.legend([["clustering", "#2563b8"], ["efficiency", AMB], ["modularity", "#23864a"]], { y: curve.B - 70 });
      if (st.node >= 0 && st.node < n) $(el, '[data-r="node"]').innerHTML = `<b>${P.label(C.idx[st.node])}</b> (${P.pairs[C.idx[st.node]].hemi}) · degree ${M.deg[st.node]} · clustering ${M.clust[st.node].toFixed(2)} · betweenness ${M.bc[st.node].toFixed(3)} · module ${M.comm[st.node] + 1}`; });
    cv.addEventListener("click", (e) => { const [x, y] = V.local(e, cv); let b = -1, bd = 30; geo.forEach(([px, py], i) => { const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; b = i; } }); st.node = b; draw(); });
    V.bind(el, '[data-r="d"]', (v) => { st.d = v; draw(); }, (v) => (v * 100).toFixed(0) + " %");
    $$(el, '[data-r="mode"] button').forEach((b) => (b.onclick = () => { $$(el, '[data-r="mode"] button').forEach((x) => x.classList.remove("on")); b.classList.add("on"); st.mode = b.dataset.v; draw(); }));
    this.draw = draw; }, enter() { this.draw(); } });
})();
