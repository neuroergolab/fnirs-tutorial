/* Session 2: a live fNIRS pipeline on the real MNE motor dataset, mirroring the MNE-NIRS tutorial order:
   intensity → OD → (SCI pruning) → (motion correction) → (short-channel regression) → MBLL(ppf) → band-pass → epochs / GLM.
   Every stage is cached by the settings it depends on, so widgets can ask for "the data with SSR off" cheaply. */
(function () {
  const D = window.S2DATA; if (!D) return;
  const P = (window.PIPE = { D, fs: D.fs, n: D.n, listeners: [] });
  P.t = Float64Array.from({ length: D.n }, (_, i) => i / D.fs);
  P.state = { prune: true, sciThr: 0.5, inject: false, motion: "tddr", ssr: true, ssrHP: false, ppf: 6, hp: 0.05, lp: 0.7 };
  P.set = (k, v) => { if (P.state[k] === v) return; P.state[k] = v; P.listeners.forEach((f) => f(k)); };
  P.on = (f) => P.listeners.push(f);
  P.condName = (c) => D.conditions[String(c)];
  P.condColor = { 1: "#6b7280", 2: "#2563b8", 3: "#d98a04" };

  /* ---- decode intensities ---- */
  P.I = D.chans.map((c) => { const b = atob(c.b64), q = new Uint16Array(b.length / 2);
    for (let i = 0; i < q.length; i++) q[i] = b.charCodeAt(2 * i) | (b.charCodeAt(2 * i + 1) << 8);
    return Float64Array.from(q, (v) => c.lo + (v / 65535) * (c.hi - c.lo)); });

  /* ---- source-detector pairs ---- */
  const bySd = {};
  D.chans.forEach((c, i) => { (bySd[c.sd] ||= { sd: c.sd, s: c.s, d: c.d, dist: c.dist, src: c.src, det: c.det, ch: {} }).ch[c.wl] = i; });
  P.pairs = Object.values(bySd).map((p) => Object.assign(p, { short: p.dist < 15, mid: [(p.src[0] + p.det[0]) / 2, (p.src[1] + p.det[1]) / 2],
    sciMNE: Math.min(D.chans[p.ch[760]].sci, D.chans[p.ch[850]].sci), hemi: p.src[0] < 0 ? "L" : "R" }));
  P.long = P.pairs.map((p, i) => i).filter((i) => !P.pairs[i].short);
  P.shorts = P.pairs.map((p, i) => i).filter((i) => P.pairs[i].short);
  // nearest short channel for every pair (MNE uses the closest short channel)
  P.pairs.forEach((p) => { let best = -1, bd = 1e9; P.shorts.forEach((k) => { const q = P.pairs[k], d = Math.hypot(q.mid[0] - p.mid[0], q.mid[1] - p.mid[1]); if (d < bd) { bd = d; best = k; } }); p.nearShort = best; });
  // order long channels: left hemisphere then right, front to back — makes the connectivity matrix readable
  P.longOrdered = P.long.slice().sort((a, b) => (P.pairs[a].hemi === P.pairs[b].hemi ? P.pairs[b].mid[1] - P.pairs[a].mid[1] || P.pairs[a].mid[0] - P.pairs[b].mid[0] : P.pairs[a].hemi === "L" ? -1 : 1));

  /* ---- cache helper ---- */
  const cache = {};
  function cached(name, deps, fn) { const key = name + "|" + JSON.stringify(deps); if (!(key in cache)) { const ks = Object.keys(cache); if (ks.length > 60) delete cache[ks[0]]; cache[key] = fn(); } return cache[key]; }
  const S = (o) => Object.assign({}, P.state, o || {});

  /* ---- stages ---- */
  P.od = () => cached("od", [], () => P.I.map((x) => { const m = V.mean(x); return Float64Array.from(x, (v) => -Math.log(Math.max(v, 1e-9) / m)); }));

  P.sci = () => cached("sci", [], () => { const od = P.od(); return P.pairs.map((p) => {
    const a = V.bandpass(od[p.ch[760]], P.fs, 0.7, 1.45, { tlo: 0.1, thi: 0.15 }), b = V.bandpass(od[p.ch[850]], P.fs, 0.7, 1.45, { tlo: 0.1, thi: 0.15 }); return V.corr(a, b); }); });
  P.good = (pi, o) => { const s = S(o); return !s.prune || P.sci()[pi] >= s.sciThr; };

  // synthetic motion artifacts (clearly labelled in the deck): spikes + baseline shifts on four channels
  P.artifacts = [{ pair: "S1_D1", t: 400, kind: "spike", a: 0.12 }, { pair: "S1_D1", t: 1210, kind: "shift", a: 0.08 }, { pair: "S1_D1", t: 2105, kind: "spike", a: -0.1 },
    { pair: "S5_D5", t: 820, kind: "shift", a: -0.07 }, { pair: "S5_D5", t: 1650, kind: "spike", a: 0.15 }, { pair: "S3_D2", t: 980, kind: "spike", a: 0.1 },
    { pair: "S3_D2", t: 2400, kind: "shift", a: 0.06 }, { pair: "S6_D8", t: 1500, kind: "spike", a: -0.12 }];
  P.odInj = (o) => { const s = S(o); return cached("inj", [s.inject], () => { const od = P.od(); if (!s.inject) return od; const out = od.map((x) => Float64Array.from(x));
    P.artifacts.forEach((a) => { const p = P.pairs.find((q) => q.sd === a.pair); [760, 850].forEach((wl, k) => { const x = out[p.ch[wl]], i0 = Math.round(a.t * P.fs), amp = a.a * (k ? 1 : 1.3);
      if (a.kind === "spike") for (let i = -12; i <= 12; i++) { const j = i0 + i; if (j >= 0 && j < x.length) x[j] += amp * Math.exp(-(i * i) / 18); }
      else for (let j = i0; j < x.length; j++) x[j] += amp * (j - i0 < 6 ? (j - i0) / 6 : 1); }); });
    return out; }); };

  P.odMC = (o) => { const s = S(o); return cached("mc", [s.inject, s.motion], () => { const od = P.odInj(s);
    if (s.motion === "none") return od; if (s.motion === "tddr") return od.map((x) => V.tddr(x, P.fs)); return od.map((x) => V.splineCorrect(x, P.fs).y); }); };

  P.odSSR = (o) => { const s = S(o); return cached("ssr", [s.inject, s.motion, s.ssr, s.ssrHP], () => { const od = P.odMC(s); if (!s.ssr) return od; const out = od.slice();
    P.pairs.forEach((p) => { if (p.short) return; [760, 850].forEach((wl) => { const y = od[p.ch[wl]], x = od[P.pairs[p.nearShort].ch[wl]], my = V.mean(y), mx = V.mean(x);
      // MNE fits β on the raw OD; optionally fit it on drift-free (≥ 0.01 Hz) data, then subtract β·short from the full signal
      const yf = s.ssrHP ? V.bandpass(y, P.fs, 0.01, 0) : y, xf = s.ssrHP ? V.bandpass(x, P.fs, 0.01, 0) : x, myf = V.mean(yf), mxf = V.mean(xf);
      let sxy = 0, sxx = 0; for (let i = 0; i < y.length; i++) { sxy += (xf[i] - mxf) * (yf[i] - myf); sxx += (xf[i] - mxf) ** 2; } const b = sxy / sxx;
      out[p.ch[wl]] = Float64Array.from(y, (v, i) => v - b * (x[i] - mx)); p["ssrBeta" + wl] = b; }); });
    return out; }); };

  // MBLL exactly as MNE: ΔOD = E·L·ppf·Δc  →  Δc = pinv(E·L·ppf)·ΔOD · 1e-3  (Molar); we report µM
  P.mbllMatrix = (dist_mm, ppf) => { const E = D.abs_coef, L = dist_mm / 1000; const EL = [[E[0][0] * L * ppf, E[0][1] * L * ppf], [E[1][0] * L * ppf, E[1][1] * L * ppf]];
    const det = EL[0][0] * EL[1][1] - EL[0][1] * EL[1][0]; return { EL, inv: [[EL[1][1] / det, -EL[0][1] / det], [-EL[1][0] / det, EL[0][0] / det]] }; };
  P.hb = (o) => { const s = S(o); return cached("hb", [s.inject, s.motion, s.ssr, s.ssrHP, s.ppf], () => { const od = P.odSSR(s); return P.pairs.map((p) => {
    const { inv } = P.mbllMatrix(p.dist, s.ppf), a = od[p.ch[760]], b = od[p.ch[850]], hbo = new Float64Array(a.length), hbr = new Float64Array(a.length);
    for (let i = 0; i < a.length; i++) { hbo[i] = (inv[0][0] * a[i] + inv[0][1] * b[i]) * 1e-3 * 1e6; hbr[i] = (inv[1][0] * a[i] + inv[1][1] * b[i]) * 1e-3 * 1e6; }
    return { hbo, hbr }; }); }); };

  P.hbF = (o) => { const s = S(o); return cached("hbf", [s.inject, s.motion, s.ssr, s.ssrHP, s.ppf, s.hp, s.lp], () => P.hb(s).map((h) => ({ hbo: V.bandpass(h.hbo, P.fs, s.hp, s.lp), hbr: V.bandpass(h.hbr, P.fs, s.hp, s.lp) }))); };

  /* ---- epochs / block averages ---- */
  P.events = (c) => D.events.filter((e) => !c || e.c === c);
  P.epochs = (pi, cond, o) => { const s = S(o); const tmin = s.tmin ?? -5, tmax = s.tmax ?? 15, base = s.baseline ?? true;
    const h = P.hbF(s)[pi], n0 = Math.round(tmin * P.fs), n1 = Math.round(tmax * P.fs), t = Float64Array.from({ length: n1 - n0 + 1 }, (_, i) => (n0 + i) / P.fs);
    const res = { t, hbo: [], hbr: [] };
    P.events(cond).forEach((e) => { const c = Math.round(e.t * P.fs); if (c + n0 < 0 || c + n1 >= P.n) return;
      ["hbo", "hbr"].forEach((k) => { const seg = h[k].slice(c + n0, c + n1 + 1); if (base) { let m = 0, cnt = 0; for (let i = 0; i < seg.length; i++) if (t[i] <= 0) { m += seg[i]; cnt++; } m /= cnt; for (let i = 0; i < seg.length; i++) seg[i] -= m; } res[k].push(seg); }); });
    ["hbo", "hbr"].forEach((k) => { const tr = res[k], N = tr.length, m = new Float64Array(t.length), se = new Float64Array(t.length);
      for (let i = 0; i < t.length; i++) { let s1 = 0; for (const x of tr) s1 += x[i]; m[i] = s1 / N; let s2 = 0; for (const x of tr) s2 += (x[i] - m[i]) ** 2; se[i] = Math.sqrt(s2 / (N - 1) / N); }
      res[k + "Mean"] = m; res[k + "SE"] = se; });
    res.n = res.hbo.length; return res; };

  /* ---- GLM ---- */
  P.design = (o) => { const s = S(o); return cached("dm", [s.hrfPeak ?? 5, s.drift ?? 0.005, s.shortReg ?? true, s.inject, s.motion, s.ppf], () => {
    const n = P.n, cols = [], names = [];
    [1, 2, 3].forEach((c) => { cols.push(V.convolveBoxcar(n, P.fs, P.events(c).map((e) => e.t), 5, s.hrfPeak ?? 5)); names.push(P.condName(c)); });
    const T = n / P.fs, K = Math.max(1, Math.floor(2 * T * (s.drift ?? 0.005))); // DCT drift basis up to the high-pass cut-off (like nilearn's cosine drift)
    for (let k = 1; k <= K; k++) { cols.push(Float64Array.from({ length: n }, (_, i) => Math.sqrt(2 / n) * Math.cos((Math.PI * k * (i + 0.5)) / n))); names.push("drift_" + k); }
    if (s.shortReg ?? true) { const h = P.hb(Object.assign({}, s, { ssr: false })); ["hbo", "hbr"].forEach((k) => { const m = new Float64Array(n); P.shorts.forEach((pi) => { const x = h[pi][k]; for (let i = 0; i < n; i++) m[i] += x[i] / P.shorts.length; });
      const mm = V.mean(m); cols.push(Float64Array.from(m, (v) => v - mm)); names.push("Short" + (k === "hbo" ? "HbO" : "HbR")); }); }
    cols.push(new Float64Array(n).fill(1)); names.push("constant");
    return { cols, names }; }); };

  // GLM on unfiltered Hb (drift handled by regressors, as in MNE-NIRS); noise "ols" or "ar" (iterative AR pre-whitening, Cochrane–Orcutt style)
  P.glm = (pi, chroma, o) => { const s = S(o); const noise = s.noise ?? "ar", order = s.arOrder ?? 8;
    return cached("glm", [pi, chroma, noise, order, s.hrfPeak ?? 5, s.drift ?? 0.005, s.shortReg ?? true, s.inject, s.motion, s.ppf, s.ssrInGlm ?? false], () => {
      const dm = P.design(s), y = P.hb(Object.assign({}, s, { ssr: s.ssrInGlm ?? false }))[pi][chroma];
      let res = V.ols(dm.cols, y);
      if (noise === "ar") { const a = V.arFit(res.resid, order); const Xw = dm.cols.map((c) => V.arWhiten(c, a)), yw = V.arWhiten(y, a); const r2 = V.ols(Xw, yw); r2.fit = res.fit; r2.residRaw = res.resid; r2.ar = a; res = r2; }
      res.names = dm.names; return res; }); };

  /* ---- connectivity on long, good channels ---- */
  P.connData = (mode, chroma, o) => { const s = S(o); return cached("conn", [mode, chroma, s.inject, s.motion, s.ssr, s.ssrHP, s.ppf, s.hp, s.lp, s.prune, s.sciThr], () => {
    const idx = P.longOrdered.filter((pi) => P.good(pi, s)); let X;
    if (mode === "naive") X = idx.map((pi) => P.hbF(s)[pi][chroma]);
    else { X = idx.map((pi) => { const r = P.glm(pi, chroma, Object.assign({}, s, { noise: "ols", shortReg: true })); return V.bandpass(r.resid, P.fs, s.hp, s.lp); });
      if (mode === "ar") { const p = Math.round(2 * P.fs); X = X.map((x) => V.arWhiten(x, V.arFit(x, p))); } }
    const n = idx.length, R = Array.from({ length: n }, () => new Array(n).fill(1));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) R[i][j] = R[j][i] = V.corr(X[i], X[j]);
    let sa = 0, c = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { sa += Math.abs(R[i][j]); c++; }
    return { idx, R, X, meanAbs: sa / c }; }); };

  P.label = (pi) => P.pairs[pi].sd.replace("_", "–");
})();
