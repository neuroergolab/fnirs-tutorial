/* Session 1, montage design: region reachability (fOLD), fOLD channel explorer, NIRSite walkthrough.
   Data: window.FOLD (data/fold.js, from fOLD-public 10-10.xls), window.POS1010 (data/positions.js). */
(function () {
  const W = Deck.widget, HBO = "#d1343e", HBR = "#2563b8", OK = "#23864a", WARN = "#d98a04", BAD = "#c62f38";
  const $ = (el, s) => el.querySelector(s), $$ = (el, s) => [...el.querySelectorAll(s)];
  const F = window.FOLD, POS = window.POS1010;
  const best = (atlas, key) => (F[atlas][key] ? Math.max(...F[atlas][key].map((r) => r[2])) : 0);
  const findKey = (atlas, prefix) => Object.keys(F[atlas]).find((k) => k === prefix || k.startsWith(prefix + " "));
  const short = (k) => k.replace(/^(\d+) - /, "BA $1 · ").replace(/, part of.*|part of.*/, "");

  /* ---------- can fNIRS see it? best fOLD specificity per region ---------- */
  /* ---------- where the named regions sit: fOLD channels (specificity ≥ 30 %) drawn on the 10-10 head, static ---------- */
  const AREAS = [
    { keys: [["Brodmann", "10"]], name: "Frontopolar", ba: "BA 10", does: "planning, juggling goals", col: "#7048c8", side: 0 },
    { keys: [["Brodmann", "9"], ["Brodmann", "46"]], name: "Dorsolateral prefrontal (DLPFC)", ba: "BA 9, 46", does: "working memory, attention", col: "#d98a04", side: 1 },
    { keys: [["Brodmann", "45"]], name: "Inferior frontal (Broca)", ba: "BA 45", does: "speech, language (mostly left)", col: "#0f8a8a", side: -1 },
    { keys: [["Brodmann", "6"]], name: "Premotor + SMA", ba: "BA 6", does: "planning movement", col: "#2563b8", side: -1 },
    { keys: [["Brodmann", "4"]], name: "Primary motor (M1)", ba: "BA 4", does: "executing movement", col: "#d1343e", side: 1 },
    { keys: [["Brodmann", "17"]], name: "Primary visual (V1)", ba: "BA 17", does: "first stage of vision", col: "#23864a", side: 0 }];
  const hull = (pts) => { const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p;
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
    p.forEach((q) => { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); });
    p.slice().reverse().forEach((q) => { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); });
    return lo.slice(0, -1).concat(up.slice(0, -1)); };
  W("regionmap", { init(el) {
    const TH = 0.3;
    AREAS.forEach((A) => { A.ch = []; A.reach = A.keys.map(([a, k]) => { const key = findKey(a, k); (F[a][key] || []).forEach((r) => r[2] >= TH && A.ch.push(r)); return [k, best(a, key)]; });
      A.mid = A.ch.map((r) => [(POS.xy[r[0]][0] + POS.xy[r[1]][0]) / 2, (POS.xy[r[0]][1] + POS.xy[r[1]][1]) / 2]);
      const top = A.ch.slice().sort((x, y) => y[2] - x[2]), pos = [];
      top.forEach((r) => [r[0], r[1]].forEach((n) => { if ((/z$/.test(n) || /[13579]$/.test(n)) && !pos.includes(n)) pos.push(n); }));
      A.pos = pos.slice(0, 3); });
    const pill = (v) => { const c = v >= 0.5 ? OK : v >= 0.2 ? WARN : BAD; return `<b style="color:${c}">${Math.round(v * 100)} %</b>`; };
    el.innerHTML = `<div class="row" style="height:100%;gap:30px"><div class="plotbox" style="width:660px"><canvas class="plot" data-r="c"></canvas></div>
      <div class="col grow" style="gap:14px;justify-content:center"><table class="t tight" style="font-size:22px"><tr><th></th><th>Region</th><th>Known for</th><th>Over*</th><th>Reach</th></tr>` +
      AREAS.map((A) => `<tr><td style="width:24px"><i style="display:inline-block;width:20px;height:20px;border-radius:5px;background:${A.col};vertical-align:-2px"></i></td>
        <td style="font-size:22px"><b>${A.name}</b><br><span class="muted">${A.ba}</span></td><td style="font-size:22px">${A.does}</td><td class="mono" style="white-space:nowrap">${A.pos.join(" ")}</td>
        <td style="white-space:nowrap">${A.reach.map(([k, v]) => (A.reach.length > 1 ? `<span class="muted">BA ${k}</span> ` : "") + pill(v)).join("<br>")}</td></tr>`).join("") +
      `</table><div class="small muted">* 10-10 positions over the left side; the right side mirrors them.<br>Too deep to show up: cingulate (BA 32), insula, hippocampus (reach 0–5 %).</div></div></div>`;
    const cv = $(el, '[data-r="c"]');
    this.draw = () => { const h = new V.Head(cv, { zoom: 0.92 }); h.clear().outline(); const g = h.g;
      Object.keys(POS.xy).filter((n) => Math.hypot(...POS.xy[n]) < 1.02).forEach((n) => h.dot(POS.xy[n], { r: 3, color: "#c9c2b4", stroke: "none" }));
      const tmp = document.createElement("canvas"); tmp.width = cv.width; tmp.height = cv.height; const t = tmp.getContext("2d");
      AREAS.forEach((A) => { t.setTransform(1, 0, 0, 1, 0, 0); t.clearRect(0, 0, tmp.width, tmp.height); t.setTransform(2, 0, 0, 2, 0, 0);
        t.fillStyle = t.strokeStyle = A.col; t.lineWidth = 34; t.lineJoin = t.lineCap = "round";
        [-1, 1].forEach((sd) => { const P = A.mid.filter((m) => m[0] * sd >= -0.04); if (!P.length) return; const H = hull(P).map((q) => h.P(q));
          t.beginPath(); H.forEach(([x, y], i) => (i ? t.lineTo(x, y) : t.moveTo(x, y))); if (H.length > 2) t.closePath(); else if (H.length === 1) t.lineTo(H[0][0] + 0.1, H[0][1]); t.fill(); t.stroke(); });
        g.save(); const [hx, hy] = h.P([0, 0]); g.beginPath(); g.arc(hx, hy, h.R - 1.5, 0, 7); g.clip(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.38; g.drawImage(tmp, 0, 0); g.restore(); });
      g.save(); g.font = '700 17px "Avenir Next", Arial'; g.textAlign = "center"; g.textBaseline = "middle";
      AREAS.forEach((A) => { const P = A.mid.filter((m) => (A.side === 0 ? true : m[0] * A.side > 0.02)); const c = [P.reduce((s, m) => s + m[0], 0) / P.length, P.reduce((s, m) => s + m[1], 0) / P.length];
        if (A.side === 0) c[0] = 0; const [x, y] = h.P(c), tx = A.ba.replace(", ", "/"), w = g.measureText(tx).width + 14;
        g.fillStyle = "#fffdf8"; g.strokeStyle = A.col; g.lineWidth = 2; g.beginPath(); g.roundRect(x - w / 2, y - 13, w, 26, 6); g.fill(); g.stroke(); g.fillStyle = A.col; g.fillText(tx, x, y + 1); });
      g.fillStyle = "#6b7280"; g.font = '17px "Avenir Next", Arial'; const [cx0, cy0] = h.P([0, 0]); g.fillText("left", cx0 - h.R - 26, cy0 - h.R * 0.32); g.fillText("right", cx0 + h.R + 26, cy0 - h.R * 0.32); g.restore(); };
  }, enter() { this.draw(); } });

  /* ---------- fOLD explorer: region → channels on the 10-10 grid ---------- */
  const PRESETS = [["46", "DLPFC", "BA 46"], ["6", "Premotor", "BA 6"], ["4", "Motor M1", "BA 4"], ["45", "Broca", "BA 45"], ["17", "V1", "BA 17"]];
  W("fold", { init(el) {
    const TH = 0.2;
    el.innerHTML = `<div class="row" style="height:100%;gap:30px"><div class="plotbox" style="width:820px;position:relative"><canvas class="plot" data-r="c"></canvas><div class="tip" data-r="tip"></div></div>
      <div class="col grow" style="gap:18px">
      <div class="ctl" style="gap:8px;flex-wrap:nowrap">${PRESETS.map((p, i) => `<button class="btn" data-p="${i}" style="font-size:20px;padding:6px 12px">${p[1]} <span style="font-weight:500;opacity:.65">${p[2]}</span></button>`).join("")}</div>
      <div class="card" style="padding:16px 22px"><h3 style="margin:0 0 6px">What is specificity?</h3><p class="small" style="margin:0">A channel's light passes through several patches of cortex.
        <b>Specificity</b> = the share of what the channel measures that comes from <i>your</i> region. <span data-r="ex"></span> fOLD computed it by simulating light paths on a standard head.</p></div>
      <div class="card grow" style="padding:14px 22px;overflow:hidden"><div class="small muted" style="margin-bottom:8px">best channels (source–detector), drawn on the head if ≥ ${TH * 100} %</div><div data-r="tab" class="col" style="gap:7px"></div></div></div></div>`;
    const cv = $(el, '[data-r="c"]'), tip = $(el, '[data-r="tip"]'), st = { key: findKey("Brodmann", "46"), p: 0 };
    const all = Object.keys(POS.xy).filter((n) => Math.hypot(...POS.xy[n]) < 1.34);
    let head, sel = [];
    const draw = () => { const rowsAll = F.Brodmann[st.key] || []; sel = rowsAll.filter((r) => r[2] >= TH);
      $$(el, "[data-p]").forEach((b) => b.classList.toggle("primary", +b.dataset.p === st.p));
      head = new V.Head(cv, { zoom: 0.76 }); head.clear().outline();
      const S = [...new Set(sel.map((r) => r[0]))], D = [...new Set(sel.map((r) => r[1]))];
      all.forEach((n) => { if (!S.includes(n) && !D.includes(n)) head.dot(POS.xy[n], { r: 3.5, color: "#c9c2b4", stroke: "none" }); });
      sel.slice().reverse().forEach((r) => head.seg(POS.xy[r[0]], POS.xy[r[1]], { color: V.cmapSeq(0.35 + 0.65 * Math.min(1, r[2] / 0.8)), w: 4 + 10 * r[2] }));
      S.forEach((n) => head.dot(POS.xy[n], { r: 13, color: HBO, label: n, lsize: 10 })); D.forEach((n) => head.dot(POS.xy[n], { r: 12, color: HBR, square: true, label: n, lsize: 10 }));
      const top = rowsAll[0], P = PRESETS[st.p];
      $(el, '[data-r="ex"]').innerHTML = top ? `E.g. <b>${top[0]}–${top[1]}: ${(top[2] * 100).toFixed(0)} %</b>, so about ${top[2] >= 0.6 ? "most" : top[2] >= 0.4 ? "half" : "a quarter"} of its signal is ${P[2]}; the rest is neighbouring cortex.` : "";
      $(el, '[data-r="tab"]').innerHTML = rowsAll.slice(0, 6).map((r) => `<div style="display:flex;align-items:center;gap:14px;font-size:22px"><span class="mono" style="width:120px">${r[0]}–${r[1]}</span>
        <span style="flex:1;height:20px;background:var(--paper2);border-radius:6px;overflow:hidden"><span style="display:block;height:100%;width:${r[2] * 100}%;background:${V.cmapSeq(0.35 + 0.65 * Math.min(1, r[2] / 0.8))}"></span></span>
        <b class="mono" style="width:60px;text-align:right">${(r[2] * 100).toFixed(0)} %</b></div>`).join("") || "<i>no channels</i>"; };
    cv.addEventListener("pointermove", (e) => { const [x, y] = V.local(e, cv); let b = null, bd = 16; all.forEach((n) => { const [px, py] = head.P(POS.xy[n]); const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; b = n; } });
      if (!b) { tip.style.display = "none"; return; } tip.style.display = "block"; tip.style.left = x + 16 + "px"; tip.style.top = y + 10 + "px"; tip.innerHTML = `<b>${b}</b>`; });
    $$(el, "[data-p]").forEach((b) => (b.onclick = () => { st.p = +b.dataset.p; st.key = findKey("Brodmann", PRESETS[st.p][0]); draw(); }));
    this.draw = draw; }, enter() { this.draw(); } });
})();
