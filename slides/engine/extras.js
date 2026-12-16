/* Shared extras for both decks: topic bar, click-to-reveal recap cards, live title visual, links to the Homer3 simulator */
(function () {
  // topic bar: every section across the top, sized by its slide count; click to jump; the fills are the progress bar
  const buildBar = () => {
    const slides = Deck.slides || [...document.querySelectorAll("section.slide")], secs = [];
    slides.forEach((s, i) => {
      const num = s.classList.contains("divider") && s.querySelector(".num");
      if (num || !secs.length) secs.push({ id: s.id, n: num ? num.textContent.trim() : "", label: num ? (s.dataset.short || s.querySelector("h1").textContent.trim()) : "Intro", from: i, to: i });
      else secs[secs.length - 1].to = i;
    });
    const bar = document.createElement("nav"); bar.id = "topbar";
    bar.innerHTML = secs.map((x, k) => `<a data-k="${k}" style="flex:${x.to - x.from + 1}" title="${x.n ? x.n + " · " : ""}${x.label}"><span>${x.n ? `<b>${x.n}</b>` : ""}${x.label}</span><i><u></u></i></a>`).join("");
    document.getElementById("stage").appendChild(bar);
    const links = [...bar.children];
    links.forEach((a, k) => (a.onclick = () => Deck.goId(secs[k].id)));
    const upd = (i) => { const sl = slides[i];
      bar.classList.toggle("hidden", i === 0 || !!sl.dataset.nobar);
      bar.classList.toggle("ondark", sl.classList.contains("dark"));
      secs.forEach((x, k) => { const p = i > x.to ? 1 : i < x.from ? 0 : (i - x.from + 1) / (x.to - x.from + 1);
        links[k].classList.toggle("cur", i >= x.from && i <= x.to); links[k].classList.toggle("done", i > x.to);
        links[k].querySelector("u").style.width = p * 100 + "%"; }); };
    document.addEventListener("deck:show", (e) => upd(e.detail));
    upd(Deck.idx || 0);
  };
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", () => setTimeout(buildBar, 0)) : setTimeout(buildBar, 0);

  // recap cards: click to reveal
  document.addEventListener("click", (e) => { const f = e.target.closest(".flip"); if (f) f.classList.toggle("on");
    const h = e.target.closest("[data-hstep],[data-hsim]"); if (h) Deck.openHomerSim(h.dataset.hstep); });

  // The Homer3 GUI simulator lives in its own tab (homer3_sim.html). Every link reuses that one tab; with a step,
  // only the URL hash changes, so the tab jumps to that tour step without reloading and keeps the student's work.
  Deck.openHomerSim = (step) => {
    const url = "homer3_sim.html" + (step !== undefined ? `#step=${step}&t=${Date.now()}` : "");
    const w = window.open(url, "homer3sim"); if (w) w.focus(); };

  // live title visual: the real recording, replayed fast on the montage
  Deck.widget("hero", { init(el) { const P = window.PIPE; if (!P) return; el.innerHTML = '<canvas style="width:100%;height:100%"></canvas>'; const cv = el.querySelector("canvas"), hb = P.hbF().map((h) => h.hbo);
      const L = P.long, all = L.flatMap((pi) => Array.from(hb[pi].filter((_, i) => i % 7 === 0)).map(Math.abs)).sort((a, b) => a - b), sc = all[Math.floor(all.length * 0.97)] || 1, speed = 12;
      const col = (v) => { const x = Math.max(-1, Math.min(1, v / sc)); const a = [246, 243, 236], b = x > 0 ? [209, 52, 62] : [37, 99, 184], k = Math.abs(x); return `rgb(${a.map((c, j) => Math.round(c + (b[j] - c) * k)).join(",")})`; };
      const S1 = P.pairs.findIndex((p) => p.sd === "S1_D1"); let t0 = null, raf = 0;
      const frame = (ts) => { if (t0 === null) t0 = ts; const w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== w * 2 || cv.height !== h * 2) { cv.width = w * 2; cv.height = h * 2; } const g = cv.getContext("2d"); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, w, h);
        const ts_ = 200 + ((ts - t0) / 1000) * speed, i = Math.floor(ts_ * P.fs) % P.n, T = P.n / P.fs;
        const pts = P.pairs.flatMap((p) => [p.src, p.det]), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), H = h * 0.62, k = Math.min((w - 80) / (x1 - x0), (H - 60) / (y1 - y0));
        const pr = (p) => [w / 2 + (p[0] - (x0 + x1) / 2) * k, H / 2 - (p[1] - (y0 + y1) / 2) * k];
        g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 2; g.beginPath(); g.ellipse(w / 2, H / 2 + H * 0.28, w * 0.48, H * 0.75, 0, Math.PI, 2 * Math.PI); g.stroke();
        L.forEach((pi) => { const p = P.pairs[pi], [a, b] = [pr(p.src), pr(p.det)]; g.strokeStyle = col(hb[pi][i]); g.lineWidth = 12; g.lineCap = "round"; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); });
        const seen = {}; P.pairs.forEach((p) => { if (!seen["S" + p.s]) { seen["S" + p.s] = 1; const [x, y] = pr(p.src); g.fillStyle = "#d1343e"; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
          if (!p.short && !seen["D" + p.d]) { seen["D" + p.d] = 1; const [x, y] = pr(p.det); g.fillStyle = "#2563b8"; g.fillRect(x - 8, y - 8, 16, 16); } });
        // trace
        const ty = H + 40, th = h - ty - 40, win = 90, a0 = ts_ - win; g.strokeStyle = "rgba(255,255,255,.2)"; g.lineWidth = 1; g.beginPath(); g.moveTo(20, ty + th / 2); g.lineTo(w - 20, ty + th / 2); g.stroke();
        P.events().forEach((e) => { const tt = e.t + Math.floor(ts_ / T) * T; [tt, tt - T].forEach((u) => { if (u > a0 && u < ts_) { const x = 20 + ((u - a0) / win) * (w - 40); g.fillStyle = P.condColor[e.c]; g.globalAlpha = 0.35; g.fillRect(x, ty, ((5 / win) * (w - 40)), th); g.globalAlpha = 1; } }); });
        g.strokeStyle = "#ff6b74"; g.lineWidth = 2.5; g.beginPath(); for (let s = 0; s <= 300; s++) { const u = a0 + (s / 300) * win, j = ((Math.floor(u * P.fs) % P.n) + P.n) % P.n, v = hb[S1][j]; const x = 20 + (s / 300) * (w - 40), y = ty + th / 2 - (v / sc) * th * 0.45; s ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
        g.fillStyle = "#aeb5c4"; g.font = '16px "Avenir Next", Arial'; g.fillText(`real recording, ${speed}× speed · t = ${(ts_ % T).toFixed(0)} s · HbO: red ↑ blue ↓ · trace: S1–D1 · shading = tapping blocks`, 20, h - 10);
        raf = requestAnimationFrame(frame); };
      this.start = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }; this.stop = () => cancelAnimationFrame(raf); },
    enter() { this.start && this.start(); }, leave() { this.stop && this.stop(); } });
})();

/* ---------- return pill: after any jump (▶ show me in the GUI, section chips, plan links), one click or Backspace goes back ---------- */
(function () {
  let back = null, pill = null;
  const title = (i) => { const s = document.querySelectorAll("section.slide")[i]; if (!s) return ""; const h = s.querySelector("h1,h2"); return s.dataset.title || (h ? h.textContent.trim() : ""); };
  const hide = () => { back = null; if (pill) pill.style.display = "none"; };
  const ret = () => { if (back === null) return; const k = back; hide(); Deck.go(k); };
  const showPill = () => {
    if (!pill) { pill = document.createElement("button"); pill.className = "backpill"; pill.addEventListener("click", (e) => { e.stopPropagation(); ret(); }); document.body.appendChild(pill); }
    const t = title(back); pill.innerHTML = `↩ Back to slide ${back + 1}${t ? ": " + t.replace(/</g, "&lt;").slice(0, 48) : ""} <span>Backspace</span>`; pill.style.display = "flex";
  };
  // capture phase: record where we are before the jump handlers run
  document.addEventListener("click", (e) => {
    if (e.target.closest(".backpill")) return;
    const j = e.target.closest("[data-hstep],[data-goto]"); if (!j) return;
    const from = Deck.idx; setTimeout(() => { if (Deck.idx !== from) { back = from; showPill(); } }, 0);
  }, true);
  window.addEventListener("keydown", (e) => { if (e.key === "Backspace" && back !== null && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); ret(); } });
  // returning by any route (arrows, overview) clears it
  setInterval(() => { if (back !== null && Deck.idx === back) hide(); }, 300);
})();
