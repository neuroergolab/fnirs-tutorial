/* Finger-tapping experiment that runs inside the deck: no LSL, no Python.
   Play → instructions → practice → experimenter starts the recording (SPACE) → 2-min rest →
   16 blocks (8 left + 8 right, shuffled; 10 s tap, 20–25 s jittered rest) → downloads a timestamps CSV.
   Q or Esc stops early and still downloads the CSV. Same event codes as session1/lsl_finger_tapping.py. */
(function () {
  const T = { task: 10, rest: [20, 25], perHand: 8, baseline: 120, pracTap: 10, pracRest: 5, ready: 5 };
  window.TAPRUN_T = T;   // timings, exposed for quick tests
  const CODES = { "TAP LEFT": 2, "TAP RIGHT": 3, REST: 1, START: 10, END: 11 };
  const LEFT = "#FF5A5F", RIGHT = "#4DA3FF";
  const SCREENS = [
    "Welcome!<br><br>In this task you will tap your fingers and rest,<br>about 11 minutes in total.",
    "<b>RESTING</b><br><br>When you see the cross <b>+</b><br>keep your eyes on it, relax,<br>and keep your head and hands still.<br>Please don't talk.",
    "<b>TAPPING</b><br><br><span style='color:" + LEFT + "'>TAP LEFT</span> or <span style='color:" + RIGHT + "'>TAP RIGHT</span>:<br>touch your thumb to each finger in turn<br>(index → middle → ring → little),<br>about 2 taps a second, with that hand only.<br>Keep the other hand still.<br><br>Next: a short practice.",
  ];

  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  const iso = (ms) => { const d = new Date(ms), o = -d.getTimezoneOffset(); return new Date(ms + o * 60000).toISOString().replace("Z", "") + (o >= 0 ? "+" : "-") + pad(Math.floor(Math.abs(o) / 60)) + ":" + pad(Math.abs(o) % 60); };

  function run(pid, skipPractice) {
    const ov = document.createElement("div");
    ov.style.cssText = "position:fixed;inset:0;z-index:99999;background:#000;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;font-family:Helvetica,Arial,sans-serif;cursor:none;user-select:none";
    const big = document.createElement("div"), small = document.createElement("div");
    big.style.cssText = "font-weight:700;line-height:1.3"; small.style.cssText = "position:absolute;bottom:4vh;font-size:2.2vh;color:#888";
    ov.append(big, small); document.body.appendChild(ov);
    if (ov.requestFullscreen) ov.requestFullscreen().catch(() => {});

    const rows = [], t0wall = Date.now(), perf0 = performance.now();
    let tStart = null, stopped = false, spaceWait = null, timer = null;
    const wall = (p) => t0wall + (p - perf0);
    const log = (phase, event, planned, p) => {
      if (event === "START") tStart = p;
      rows.push({ phase, event, code: phase === "run" ? CODES[event] : "", t: tStart == null ? "" : ((p - tStart) / 1000).toFixed(3), planned: planned == null ? "" : planned.toFixed(2), unix: Math.round(wall(p)), clock: iso(wall(p)) });
    };
    const show = (html, color = "#fff", size = "16vh") => new Promise((res) => { big.innerHTML = html; big.style.color = color; big.style.fontSize = size; requestAnimationFrame(() => requestAnimationFrame(() => res(performance.now()))); });
    const until = (pAbs) => new Promise((res, rej) => { const tick = () => { if (stopped) return rej("stop"); const left = pAbs - performance.now(); if (left <= 1) return res(); timer = setTimeout(tick, Math.min(left - 1, 200)); }; tick(); });
    const space = (hint) => new Promise((res, rej) => { small.textContent = hint; spaceWait = { res: () => { small.textContent = ""; res(); }, rej }; });

    const onKey = (e) => {
      e.stopImmediatePropagation(); e.preventDefault();
      if (e.key === "Escape" || e.key === "q" || e.key === "Q") stop();
      else if (e.key === " " && spaceWait) { const w = spaceWait; spaceWait = null; w.res(); }
    };
    window.addEventListener("keydown", onKey, true);

    function download(aborted) {
      const head = "phase,event,code,time_from_start_s,planned_duration_s,unix_ms,wall_clock";
      const body = rows.map((r) => [r.phase, r.event, r.code, r.t, r.planned, r.unix, r.clock].join(",")).join("\n");
      const blob = new Blob([head + "\n" + body + "\n"], { type: "text/csv" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `${pid || "P00"}_tapping_${stamp(new Date(t0wall))}${aborted ? "_STOPPED" : ""}.csv`;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }
    function close() { window.removeEventListener("keydown", onKey, true); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); ov.remove(); }
    let done = false;
    function stop() {
      if (done) { close(); return; } done = true; stopped = true; clearTimeout(timer);
      log("stopped", "STOPPED", null, performance.now()); download(true); close();
      if (spaceWait) { const w = spaceWait; spaceWait = null; w.rej("stop"); }
    }

    (async () => {
      try {
        if (!skipPractice) {
          for (let i = 0; i < SCREENS.length; i++) { log("instructions", "screen" + (i + 1), null, await show(SCREENS[i], "#fff", "4.4vh")); await space("press SPACE to continue"); }
          for (const [hand, col] of [["TAP LEFT", LEFT], ["TAP RIGHT", RIGHT]]) {
            let p = await show("+"); log("practice", "REST", T.pracRest, p); await until(p + T.pracRest * 1000);
            p = await show(hand, col); log("practice", hand, T.pracTap, p); await until(p + T.pracTap * 1000);
          }
          log("instructions", "practice_done", null, await show("Practice done.<br><br>Any questions? Ask now.<br><br>First the cross for 2 minutes: just rest.<br>Then the tapping starts.<br><br>Please wait for the experimenter.", "#fff", "4.4vh"));
          await space("experimenter: press SPACE");
        }
        log("instructions", "wait_for_recording", null, await show("EXPERIMENTER:<br>start the Aurora recording,<br>then press SPACE", "#FFD166", "6vh"));
        await space("");
        for (let k = T.ready; k > 0; k--) { const p = await show("Get ready<br><br>Rest first: eyes on the cross<br><br>" + k, "#fff", "6vh"); await until(p + 1000); }

        // the run: events are scheduled on an absolute timeline so small delays don't add up
        const blocks = shuffle(Array(T.perHand).fill("TAP LEFT").concat(Array(T.perHand).fill("TAP RIGHT")));
        let p = await show("+"); log("run", "START", T.baseline, p);
        let next = p + T.baseline * 1000;
        for (const b of blocks) {
          await until(next); p = await show(b, b === "TAP LEFT" ? LEFT : RIGHT); log("run", b, T.task, p); next += T.task * 1000;
          const r = T.rest[0] + Math.random() * (T.rest[1] - T.rest[0]);
          await until(next); p = await show("+"); log("run", "REST", r, p); next += r * 1000;
        }
        await until(next); p = await show("Done, thank you!<br><br>Please stay still<br>until the experimenter comes in.", "#fff", "6vh"); log("run", "END", null, p);
        done = true; download(false);
        small.textContent = "CSV downloaded · press SPACE to close"; await space("CSV downloaded · press SPACE to close"); close();
      } catch (e) { if (e !== "stop") { console.error(e); stop(); } }
    })();
  }

  Deck.widget("taprun", { init(el) {
    el.innerHTML = `<div class="row" style="gap:12px;align-items:center;flex-wrap:wrap">
      <button class="btn primary" data-r="play">▶ Play the experiment</button>
      <label class="small" style="font-size:19px">ID <input data-r="pid" value="P01" style="font:inherit;width:80px;padding:4px 8px;border:1.5px solid var(--line);border-radius:8px"></label>
      <label class="small" style="font-size:19px"><input type="checkbox" data-r="skip"> skip practice</label></div>`;
    const pid = el.querySelector('[data-r="pid"]');
    pid.addEventListener("keydown", (e) => e.stopPropagation());
    el.querySelector('[data-r="play"]').onclick = (e) => { e.currentTarget.blur(); run(pid.value.trim().replace(/[^\w-]/g, "") || "P00", el.querySelector('[data-r="skip"]').checked); };
  } });
})();
