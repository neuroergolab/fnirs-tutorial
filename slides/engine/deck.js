/* fNIRS interactive deck engine: navigation, scaling, fragments, speaker view, pen/laser, quizzes, tabs.
   Widgets register with Deck.widget("name", {init(el), enter(el), leave(el)}) and are attached to any
   element with data-widget="name". init runs once, the first time its slide is shown. */
(function () {
  const W = 1920, H = 1080;
  const Deck = (window.Deck = { widgets: {}, idx: 0 });
  let slides, stage, cur = 0, chan;

  Deck.widget = (name, def) => { Deck.widgets[name] = def; };

  function fit() {
    const s = Math.min(window.innerWidth / W, window.innerHeight / H);
    stage.style.transform = `scale(${s})`;
    Deck.scale = s;
  }

  function frags(sl) { return [...sl.querySelectorAll(".frag")]; }

  function show(i, fromEnd) {
    i = Math.max(0, Math.min(slides.length - 1, i));
    const prev = slides[cur];
    if (prev && prev !== slides[i]) { prev.classList.remove("active"); callWidgets(prev, "leave"); }
    cur = i; Deck.idx = i;
    const sl = slides[i];
    sl.classList.add("active");
    frags(sl).forEach((f) => f.classList.toggle("shown", !!fromEnd));
    callWidgets(sl, "enter");
    document.getElementById("num").textContent = `${i + 1} / ${slides.length}`;
    history.replaceState(null, "", "#" + (i + 1));
    clearDraw();
    broadcast();
    document.dispatchEvent(new CustomEvent("deck:show", { detail: i }));
  }

  function callWidgets(sl, what) {
    sl.querySelectorAll("[data-widget]").forEach((el) => {
      const def = Deck.widgets[el.dataset.widget];
      if (!def) { console.warn("no widget", el.dataset.widget); return; }
      try {
        if (what === "enter" && !el._inited) { el._inited = true; def.init && def.init(el); }
        def[what] && def[what](el);
      } catch (e) { console.error(el.dataset.widget, e); }
    });
  }

  function next() {
    const hidden = frags(slides[cur]).filter((f) => !f.classList.contains("shown"));
    if (hidden.length) { hidden[0].classList.add("shown"); broadcast(); return; }
    if (cur < slides.length - 1) show(cur + 1);
  }
  function prev() {
    const shown = frags(slides[cur]).filter((f) => f.classList.contains("shown"));
    if (shown.length) { shown[shown.length - 1].classList.remove("shown"); return; }
    if (cur > 0) show(cur - 1, true);
  }
  Deck.go = (n) => show(n);
  Deck.goId = (id) => { const k = slides.findIndex((s) => s.id === id); if (k >= 0) show(k); };

  /* ---------- speaker view (opens a second window; synced with BroadcastChannel) ---------- */
  function notesOf(sl) { const a = sl && sl.querySelector("aside.notes"); return a ? a.innerHTML : "<i>No notes</i>"; }
  function titleOf(sl) { if (!sl) return "—"; const h = sl.querySelector("h1,h2"); return sl.dataset.title || (h ? h.textContent : sl.id); }
  function broadcast() {
    if (!chan) return;
    chan.postMessage({ i: cur, n: slides.length, title: titleOf(slides[cur]), next: titleOf(slides[cur + 1]), notes: notesOf(slides[cur]),
      fr: frags(slides[cur]).filter((f) => !f.classList.contains("shown")).length });
  }
  function speaker() {
    const w = window.open("", "speaker", "width=1100,height=800");
    if (!w) { alert("Allow pop-ups to open the speaker view"); return; }
    w.document.write(`<!doctype html><title>Speaker view</title><style>
      body{font:20px/1.5 "Avenir Next",Arial,sans-serif;background:#12141a;color:#e9ecf2;margin:0;padding:24px 32px}
      #t{font-size:64px;font-weight:700;color:#f0b44c;font-variant-numeric:tabular-nums} h1{font-size:30px;margin:4px 0}
      .nx{color:#9aa3b5} #notes{font-size:24px;background:#1c1f28;border-radius:12px;padding:18px 24px;margin-top:16px}
      button{font:700 18px Arial;padding:8px 16px;border-radius:8px;margin-right:8px;cursor:pointer}</style>
      <div style="display:flex;justify-content:space-between;align-items:center"><div id="t">00:00</div>
      <div><button id="pv">◀ Prev</button><button id="nx">Next ▶</button><button id="rs">Reset timer</button></div></div>
      <div id="pos" class="nx"></div><h1 id="cur"></h1><div class="nx">Next: <span id="next"></span></div><div id="notes"></div>`);
    w.document.close();
    const start = { t: Date.now() };
    const tick = () => { const s = Math.floor((Date.now() - start.t) / 1000); w.document.getElementById("t").textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
    w.setInterval(tick, 1000);
    w.document.getElementById("rs").onclick = () => (start.t = Date.now());
    w.document.getElementById("nx").onclick = () => next();
    w.document.getElementById("pv").onclick = () => prev();
    w.addEventListener("keydown", onKey);
    Deck._speaker = w;
    const upd = () => { if (w.closed) return; const d = w.document;
      d.getElementById("pos").textContent = `Slide ${cur + 1} / ${slides.length}` + (frags(slides[cur]).filter((f) => !f.classList.contains("shown")).length ? " · more builds on this slide" : "");
      d.getElementById("cur").textContent = titleOf(slides[cur]); d.getElementById("next").textContent = titleOf(slides[cur + 1]); d.getElementById("notes").innerHTML = notesOf(slides[cur]); };
    Deck._updSpeaker = upd; upd();
  }
  const _bc = broadcast;
  broadcast = function () { _bc(); if (Deck._updSpeaker) Deck._updSpeaker(); };

  /* ---------- pen + laser ---------- */
  let drawMode = false, laserMode = false, dctx, drawing = false;
  function clearDraw() { if (dctx) dctx.clearRect(0, 0, W, H); }
  function stagePt(e) { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / Deck.scale, (e.clientY - r.top) / Deck.scale]; }
  function setMode() {
    const m = document.getElementById("mode");
    document.getElementById("draw").classList.toggle("on", drawMode);
    m.style.display = drawMode || laserMode ? "block" : "none";
    m.textContent = drawMode ? "PEN · D to stop · C to clear" : "LASER · L to stop";
    document.getElementById("laser").style.display = "none";
    stage.style.cursor = laserMode ? "none" : "";
  }

  /* ---------- keyboard ---------- */
  function onKey(e) {
    const t = document.activeElement, typing = t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA");
    const k = e.key;
    if (k === "PageDown") { e.preventDefault(); return next(); }
    if (k === "PageUp") { e.preventDefault(); return prev(); }
    if (typing && t.type !== "checkbox" && t.type !== "button") { if (k === "Escape") t.blur(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (k === "ArrowRight" || k === " " || k === "ArrowDown") { e.preventDefault(); next(); }
    else if (k === "ArrowLeft" || k === "ArrowUp") { e.preventDefault(); prev(); }
    else if (k === "Home") show(0);
    else if (k === "End") show(slides.length - 1);
    else if (k === "f" || k === "F") { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); }
    else if (k === "s" || k === "S") speaker();
    else if (k === "o" || k === "O" || k === "Escape") toggleOverview(k === "Escape" ? false : undefined);
    else if (k === "d" || k === "D") { drawMode = !drawMode; laserMode = false; setMode(); }
    else if (k === "l" || k === "L") { laserMode = !laserMode; drawMode = false; setMode(); }
    else if (k === "c" || k === "C") clearDraw();
    else if (k === "b" || k === "B" || k === ".") { const b = document.getElementById("blackout"); b.style.display = b.style.display === "block" ? "none" : "block"; }
    else if (k === "?" || k === "h" || k === "H") { const h = document.getElementById("help"); h.style.display = h.style.display === "block" ? "none" : "block"; }
  }

  function toggleOverview(force) {
    const ov = document.getElementById("overview");
    const on = force === undefined ? ov.style.display !== "block" : force;
    ov.style.display = on ? "block" : "none";
    if (!on) return;
    const g = ov.querySelector(".grid"); g.innerHTML = "";
    slides.forEach((s, i) => {
      const d = document.createElement("div"); d.className = "item" + (i === cur ? " cur" : "");
      d.innerHTML = `<b>${i + 1}</b>${titleOf(s)}`; d.onclick = () => { toggleOverview(false); show(i); }; g.appendChild(d);
    });
  }

  /* ---------- small components: quiz, tabs, checklists, code copy, jump links ---------- */
  function components() {
    document.querySelectorAll(".quiz").forEach((q) => {
      q.querySelectorAll(".opt").forEach((o, i) => {
        o.insertAdjacentHTML("afterbegin", `<span class="k">${"ABCD"[i]}</span>`);
        o.onclick = () => {
          q.classList.add("revealed");
          q.querySelectorAll(".opt").forEach((x) => x.classList.add(x.hasAttribute("data-correct") ? "right" : "wrong"));
        };
      });
      const r = document.createElement("button"); r.className = "btn"; r.textContent = "Reset"; r.style.marginTop = "18px";
      r.onclick = () => { q.classList.remove("revealed"); q.querySelectorAll(".opt").forEach((x) => x.classList.remove("right", "wrong")); };
      q.appendChild(r);
    });
    document.querySelectorAll(".tabset").forEach((ts) => {
      const btns = ts.querySelectorAll(".tabs button"), panes = ts.querySelectorAll(".pane");
      btns.forEach((b, i) => (b.onclick = () => { btns.forEach((x) => x.classList.remove("on")); panes.forEach((x) => x.classList.remove("on")); b.classList.add("on"); panes[i].classList.add("on"); }));
    });
    document.querySelectorAll(".check li").forEach((li) => (li.onclick = () => li.classList.toggle("done")));
    document.querySelectorAll("pre.code").forEach((pre) => {
      const raw = pre.textContent.replace(/^\n/, "");
      pre.innerHTML = highlight(raw, pre.dataset.lang || "py");
      const b = document.createElement("button"); b.className = "copy"; b.textContent = "copy";
      b.onclick = (e) => { e.stopPropagation(); navigator.clipboard && navigator.clipboard.writeText(raw); b.textContent = "copied"; setTimeout(() => (b.textContent = "copy"), 1200); };
      pre.appendChild(b);
    });
    document.addEventListener("click", (e) => { const a = e.target.closest("[data-goto]"); if (a) Deck.goId(a.dataset.goto); });
  }

  function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function highlight(src, lang) {
    const cm = lang === "m" ? "%" : "#";
    const kw = lang === "m" ? /\b(function|end|for|if|else|elseif|while|return|true|false)\b/g : /\b(import|from|as|def|for|in|if|else|elif|return|with|while|True|False|None|lambda|print)\b/g;
    return src.split("\n").map((line) => {
      // split off comment (not inside a string — good enough for teaching snippets)
      let code = line, com = "";
      const m = line.match(lang === "m" ? /(^|[^'])%/ : /(^|[^"'])#/);
      if (m) { const at = m.index + m[1].length; code = line.slice(0, at); com = line.slice(at); }
      let h = esc(code).replace(/("[^"]*"|'[^']*')/g, '<span class="s">$1</span>').replace(kw, '<span class="k">$1</span>');
      return h + (com ? `<span class="c">${esc(com)}</span>` : "");
    }).join("\n");
  }
  Deck.highlight = highlight;

  /* ---------- boot ---------- */
  window.addEventListener("DOMContentLoaded", () => {
    stage = document.getElementById("stage");
    slides = [...document.querySelectorAll("section.slide")];
    Deck.slides = slides;
    stage.insertAdjacentHTML("beforeend", `<canvas id="draw" width="${W}" height="${H}"></canvas><div id="laser"></div><div id="blackout"></div><div id="mode"></div>
      <div id="chrome"><span id="num"></span></div>`);
    document.body.insertAdjacentHTML("beforeend", `<div id="overview"><div class="grid"></div></div><div id="help"><b>Keys</b><br>
      <kbd>→</kbd> <kbd>Space</kbd> <kbd>PgDn</kbd> next / build &nbsp; <kbd>←</kbd> <kbd>PgUp</kbd> back<br>
      <kbd>O</kbd> overview &nbsp; <kbd>F</kbd> fullscreen &nbsp; <kbd>S</kbd> speaker view (notes + timer)<br>
      <kbd>L</kbd> laser pointer &nbsp; <kbd>D</kbd> pen &nbsp; <kbd>C</kbd> clear ink &nbsp; <kbd>B</kbd> black screen<br>
      Sliders: click a slider, use arrow keys, press <kbd>Esc</kbd> to return the arrows to the slides.<br><kbd>?</kbd> toggles this help</div>`);
    dctx = document.getElementById("draw").getContext("2d");
    const dc = document.getElementById("draw");
    dc.addEventListener("pointerdown", (e) => { drawing = true; const [x, y] = stagePt(e); dctx.beginPath(); dctx.moveTo(x, y); dctx.strokeStyle = "#ff3b3b"; dctx.lineWidth = 6; dctx.lineCap = "round"; });
    dc.addEventListener("pointermove", (e) => { if (!drawing) return; const [x, y] = stagePt(e); dctx.lineTo(x, y); dctx.stroke(); });
    window.addEventListener("pointerup", () => (drawing = false));
    stage.addEventListener("pointermove", (e) => { if (!laserMode) return; const l = document.getElementById("laser"); const [x, y] = stagePt(e); l.style.display = "block"; l.style.left = x + "px"; l.style.top = y + "px"; });
    // range sliders hand the arrow keys back to the deck once released with the mouse
    document.addEventListener("change", (e) => { if (e.target.type === "range" && e.target._mouse) { e.target.blur(); e.target._mouse = false; } });
    document.addEventListener("pointerdown", (e) => { if (e.target.type === "range") e.target._mouse = true; });
    components();
    window.addEventListener("resize", fit); fit();
    window.addEventListener("keydown", onKey);
    if ("BroadcastChannel" in window) chan = new BroadcastChannel("fnirs-deck");
    const h = parseInt(location.hash.slice(1), 10);
    show(isFinite(h) ? h - 1 : 0);
  });
})();

/* ---------- shared widget: countdown timer for hands-on blocks (data-min="10") ---------- */
Deck.widget("timer", {
  init(el) {
    const total = +(el.dataset.min || 10) * 60; let left = total, iv = null;
    el.innerHTML = `<div class="big" data-r="t" style="font-size:180px;font-variant-numeric:tabular-nums"></div>
      <div class="ctl"><button class="btn primary" data-r="go">Start</button><button class="btn" data-r="m">−1 min</button><button class="btn" data-r="p">+1 min</button><button class="btn" data-r="r">Reset</button></div>`;
    const t = el.querySelector('[data-r="t"]'), go = el.querySelector('[data-r="go"]');
    const show = () => { const m = Math.floor(Math.abs(left) / 60), s = Math.abs(left) % 60; t.textContent = `${left < 0 ? "+" : ""}${m}:${String(s).padStart(2, "0")}`; t.style.color = left <= 0 ? "#c62f38" : left < 60 ? "#d98a04" : ""; };
    go.onclick = () => { if (iv) { clearInterval(iv); iv = null; go.textContent = "Start"; } else { iv = setInterval(() => { left--; show(); }, 1000); go.textContent = "Pause"; } };
    el.querySelector('[data-r="m"]').onclick = () => { left -= 60; show(); }; el.querySelector('[data-r="p"]').onclick = () => { left += 60; show(); };
    el.querySelector('[data-r="r"]').onclick = () => { left = total; show(); };
    show();
  },
});
