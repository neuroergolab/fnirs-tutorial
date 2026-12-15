/* Homer3 GUI simulator — a schematic re-creation for teaching (not Homer3 itself).
   Control and menu names follow the Homer3 wiki (github.com/BUNPC/Homer3/wiki).
   Runs on window.PIPE (the MNE fNIRS motor recording). <div data-widget="homergui" style="height:…px"></div> */
(function () {
  const P = window.PIPE, HBO = "#d1343e", HBR = "#2563b8", HBT = "#23864a", AMB = "#d98a04";
  const $ = (el, s) => el.querySelector(s), $$ = (el, s) => [...el.querySelectorAll(s)];
  const CHC = ["#1f77b4", "#d62728", "#2ca02c", "#9467bd", "#ff7f0e", "#17becf", "#8c564b", "#e377c2"];
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);

  /* ---------- function registry ---------- */
  const REG = {
    run: {
      hmrR_Intensity2OD: { help: "Converts raw intensity to optical density: dOD = −log(I / mean I).", p: {} },
      hmrR_PruneChannels: { help: "Marks a channel inactive if its mean intensity is outside dRange, its SNR (mean/std) is below SNRthresh, or its source–detector distance (mm) is outside SDrange.", p: { dRange: "1e4 1e7", SNRthresh: "2", SDrange: "0 45" } },
      hmrR_MotionArtifactByChannel: { help: "Flags motion per channel: a change within tMotion seconds larger than AMPthresh (OD) or STDEVthresh × the signal's std. Masks ±tMask s around it.", p: { tMotion: "0.5", tMask: "1", STDEVthresh: "50", AMPthresh: "5" } },
      hmrR_MotionCorrectSpline: { help: "Fits a smoothing spline (p) to each flagged segment and subtracts it, then re-joins the segments.", p: { p: "0.99" } },
      hmrR_MotionCorrectWavelet: { help: "Removes outlying wavelet coefficients (iqr). Not simulated on this page.", p: { iqr: "1.5" }, sim: false },
      hmrR_MotionCorrectPCArecurse: { help: "Removes principal components of motion segments. Not simulated on this page.", p: { nSV: "0.97" }, sim: false },
      hmrR_StimRejection: { help: "Excludes stimuli whose tRange window overlaps flagged motion or manually excluded time.", p: { tRange: "-2 20" } },
      hmrR_BandpassFilt: { help: "Band-pass filter with cut-offs hpf and lpf (Hz).", p: { hpf: "0.01", lpf: "0.5" } },
      hmrR_OD2Conc: { help: "Modified Beer–Lambert law: OD → HbO, HbR, HbT. ppf = partial pathlength factor per wavelength (Homer3 default 1 1).", p: { ppf: "1 1" } },
      hmrR_BlockAvg: { help: "Averages the concentration data in trange (s) around every active stimulus of each condition.", p: { trange: "-2 20" } },
      hmrR_GLM: { help: "General linear model: HRF basis functions, drift and short-separation regressors (channels closer than rhoSD_ssThresh mm). Simulated here as short-channel regression + drift removal + averaging.", p: { trange: "-2 20", driftOrder: "3", rhoSD_ssThresh: "15" } },
    },
    subj: { hmrS_RunAvg: { help: "Averages the HRFs of all runs of a subject.", p: {} } },
    group: { hmrG_SubjAvg: { help: "Averages the HRFs of all subjects in the group.", p: {} } },
  };
  const DEFAULT_RUN = ["hmrR_Intensity2OD", "hmrR_BandpassFilt", "hmrR_OD2Conc", "hmrR_BlockAvg"];
  const lvlOf = (f) => (f.startsWith("hmrR") ? "run" : f.startsWith("hmrS") ? "subj" : "group");
  const num = (s) => String(s).trim().split(/[\s,_]+/).map(Number);

  const CSS = `.hg{display:flex;flex-direction:column;gap:10px;font-family:-apple-system,"Segoe UI",Arial,sans-serif;font-size:17px;color:#1d1f24}
  .hg .cmd{display:flex;gap:10px;align-items:center;background:#1e1e1e;color:#e6e6e6;border-radius:10px;padding:8px 14px;font:16px "SF Mono",Menlo,monospace}
  .hg .cmd b{color:#9cdcfe;font-weight:500}.hg .cmd button{margin-left:auto}
  .hg .win{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;background:#ececec;border:1px solid #9a9a9a;border-radius:10px;overflow:hidden;box-shadow:0 6px 20px rgba(0,0,0,.12)}
  .hg .tb{height:30px;background:linear-gradient(#e8e8e8,#d6d6d6);border-bottom:1px solid #aaa;display:flex;align-items:center;gap:8px;padding:0 12px;font-size:15px;color:#333}
  .hg .tb i{width:12px;height:12px;border-radius:50%;display:inline-block;background:#c9c9c9}.hg .tb span{margin-left:10px}
  .hg .mb{display:flex;gap:2px;background:#f4f4f4;border-bottom:1px solid #c2c2c2;padding:2px 6px;position:relative}
  .hg .mb>div{position:relative}.hg .mb>div>b{display:block;padding:4px 14px;font-weight:500;cursor:pointer;border-radius:4px}.hg .mb>div>b:hover,.hg .mb>div.open>b{background:#cfe3ff}
  .hg .dd{display:none;position:absolute;top:100%;left:0;min-width:300px;background:#fff;border:1px solid #999;box-shadow:0 6px 18px rgba(0,0,0,.2);z-index:20;padding:4px 0}
  .hg .mb>div.open .dd{display:block}.hg .dd a{display:block;padding:6px 18px;cursor:pointer;color:#111;text-decoration:none}.hg .dd a:hover{background:#2f6fd6;color:#fff}.hg .dd a.dis{color:#aaa;pointer-events:none}.hg .dd hr{border:0;border-top:1px solid #ddd;margin:4px 0}
  .hg .body{flex:1;min-height:0;display:grid;grid-template-columns:330px 1fr 360px;gap:8px;padding:8px}
  .hg fieldset{border:1px solid #b3b3b3;border-radius:6px;padding:6px 10px 8px;margin:0 0 8px;background:#f3f3f3}.hg legend{font-size:14px;color:#444;padding:0 4px}
  .hg .lb{background:#fff;border:1px solid #9a9a9a;font:15px "SF Mono",Menlo,monospace;overflow:auto}.hg .lb div{padding:2px 8px;cursor:pointer;white-space:pre}.hg .lb div.sel{background:#2f6fd6;color:#fff}
  .hg button.w{font:15px -apple-system,"Segoe UI",Arial;padding:4px 12px;border:1px solid #888;border-radius:5px;background:linear-gradient(#fff,#e4e4e4);cursor:pointer;color:#111}.hg button.w:active{background:#d0d0d0}.hg button.w:disabled{color:#aaa}
  .hg label{display:inline-flex;gap:5px;align-items:center;margin-right:10px;cursor:pointer}.hg .row2{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px}
  .hg .plotw{position:relative;background:#fff;border:1px solid #9a9a9a;min-height:0}.hg .plotw canvas{position:absolute;inset:0;width:100%;height:100%}
  .hg .probe{position:relative;background:#fff;border:1px solid #9a9a9a;height:300px}.hg .probe canvas{position:absolute;inset:0;width:100%;height:100%;cursor:pointer}
  .hg .status{font:14px "SF Mono",Menlo,monospace;background:#fff;border:1px solid #9a9a9a;padding:6px 8px;overflow:auto;flex:1;min-height:0;white-space:pre-wrap}
  .hg .status .e{color:#c62f38}.hg .status .w{color:#a26400}.hg .status .ok{color:#23864a}
  .hg .modal{position:absolute;inset:0;background:rgba(0,0,0,.25);display:none;align-items:center;justify-content:center;z-index:30}.hg .modal.on{display:flex}
  .hg .dlg{background:#ececec;border:1px solid #888;border-radius:8px;box-shadow:0 10px 40px rgba(0,0,0,.35);min-width:460px;max-width:96%;max-height:94%;display:flex;flex-direction:column;overflow:hidden}
  .hg .dlg>h4{margin:0;padding:6px 12px;background:linear-gradient(#e8e8e8,#d6d6d6);border-bottom:1px solid #aaa;font-size:15px;font-weight:600}.hg .dlg>.c{padding:12px 14px;overflow:auto}
  .hg .dlg .btns{display:flex;gap:8px;justify-content:flex-end;padding:8px 12px;border-top:1px solid #ccc}
  .hg .tour{display:flex;gap:12px;align-items:center;background:#16181d;color:#fff;border-radius:10px;padding:8px 14px;font-size:21px;min-height:60px}
  .hg .tour b{color:#f2b705;font:700 18px "SF Mono",Menlo,monospace;white-space:nowrap}.hg .tour .tx{flex:1;line-height:1.3}.hg .tour button{font:700 16px -apple-system,Arial;padding:6px 12px;border-radius:8px;border:2px solid #fff;background:transparent;color:#fff;cursor:pointer;white-space:nowrap}.hg .tour button.do{background:#f2b705;border-color:#f2b705;color:#1b1300}
  .hg .hl{outline:4px solid #f2b705!important;outline-offset:2px;border-radius:6px;animation:hgp 1.2s infinite}@keyframes hgp{50%{outline-color:rgba(242,183,5,.35)}}
  .hg .off{opacity:.45;pointer-events:none}.hg .grey{position:absolute;inset:0;background:rgba(236,236,236,.85);display:flex;align-items:center;justify-content:center;font-size:22px;color:#555;z-index:15}
  .hg table.pt{border-collapse:collapse;font-size:15px}.hg table.pt td{padding:3px 6px;border-bottom:1px solid #ddd}.hg table.pt input{width:120px;font:15px "SF Mono",Menlo,monospace}
  .hg .three{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px}.hg .cfg{font:13px "SF Mono",Menlo,monospace;background:#fff;border:1px solid #aaa;padding:6px;white-space:pre;max-height:150px;overflow:auto}`;
  if (!document.getElementById("hg-css")) { const s = document.createElement("style"); s.id = "hg-css"; s.textContent = CSS; document.head.appendChild(s); }

  Deck.widget("homergui", { init(el) {
    el.classList.add("hg");
    const S = { launched: false, elem: "run", stream: { run: DEFAULT_RUN.slice(), subj: ["hmrS_RunAvg"], group: ["hmrG_SubjAvg"] }, params: {}, saved: true,
      calc: null, type: "Raw", hrf: false, wl: { 760: false, 850: true }, hb: { hbo: true, hbr: true, hbt: false }, sel: [P.pairs.findIndex((p) => p.sd === "S1_D1")], cond: 3,
      excl: [], exclMode: false, showMA: false, inject: true, stims: P.events().map((e) => ({ t: e.t, c: e.c, on: true })), pending: null, x0: 0, x1: 600 };
    Object.values(REG).forEach((L) => Object.entries(L).forEach(([f, d]) => (S.params[f] = Object.assign({}, d.p))));
    const run = "sub-01_run01.snirf";
    el.innerHTML = `<div class="cmd"><span>&gt;&gt; <b>cd</b> Homer3; <b>setpaths</b></span><span>&gt;&gt; <b>cd</b> ~/data/fnirs_motor; <b>Homer3</b></span><button class="w" data-a="launch">▶ run</button><label style="color:#ccc;margin-left:16px"><input type="checkbox" data-a="inject" checked> add synthetic motion (demo)</label></div>
    <div class="win"><div class="tb"><i></i><i></i><i></i><span>Homer3: fnirs_motor (schematic re-creation for teaching)</span></div>
      <div class="mb">${["File", "Tools", "View"].map((m) => `<div data-m="${m}"><b>${m}</b><div class="dd"></div></div>`).join("")}</div>
      <div class="body">
        <div style="display:flex;flex-direction:column;min-height:0">
          <fieldset data-p="elem"><legend>Current Processing Element</legend><div class="row2" style="margin:0 0 6px"><label><input type="radio" name="lv" value="group">Group</label><label><input type="radio" name="lv" value="subj">Subj</label><label><input type="radio" name="lv" value="run" checked>Run</label></div>
            <div class="lb" data-r="tree" style="height:84px"></div><div class="row2"><button class="w" data-a="calc">Calculate</button><button class="w" data-a="opts">Edit Options</button></div></fieldset>
          <fieldset data-p="ptype"><legend>Plot Type</legend><div class="row2" style="margin:0"><label><input type="radio" name="pt" value="Raw" checked>Raw</label><label><input type="radio" name="pt" value="OD">OD</label><label><input type="radio" name="pt" value="Conc">Conc</label><label><input type="checkbox" data-a="hrf">HRF</label></div>
            <div class="row2"><div class="lb" data-r="wl" style="width:110px;height:52px"></div><div class="lb" data-r="hb" style="width:110px;height:76px"></div></div>
            <div class="row2"><span>condition</span><select data-a="cond">${[1, 2, 3].map((c) => `<option value="${c}" ${c === 3 ? "selected" : ""}>${P.condName(c)}</option>`).join("")}</select></div></fieldset>
          <fieldset data-p="motion"><legend>Motion Artifacts</legend><label><input type="checkbox" data-a="excl">Exclude Time</label><div class="row2"><button class="w" data-a="showma">Show Excluded by Chan</button></div></fieldset>
        </div>
        <div class="plotw" data-p="plot"><canvas data-r="plot"></canvas></div>
        <div style="display:flex;flex-direction:column;gap:8px;min-height:0"><div class="probe" data-p="probe"><canvas data-r="probe"></canvas></div><div class="status" data-r="status"></div></div>
      </div>
      <div class="grey" data-r="grey">Homer3 is not running. Type the two commands above (press ▶ run).</div>
      <div class="modal" data-r="modal"><div class="dlg" data-r="dlg"></div></div></div>
    <div class="tour"><b data-r="tn"></b><span class="tx" data-r="tt"></span><button data-t="prev">◀</button><button class="do" data-t="do">Show me</button><button data-t="next">▶</button></div>`;

    const log = [], status = (s, k = "") => { log.push(`<span class="${k}">${esc(s)}</span>`); $(el, '[data-r="status"]').innerHTML = log.slice(-30).join("\n"); $(el, '[data-r="status"]').scrollTop = 1e6; };
    const MENU = {
      File: [["Export ▸ HRF…", () => dlgExport()], ["Export ▸ Export to SNIRF…", () => { needCalc() && status(`Exported derivatives/homer/${run} (processed data).`, "ok"); }], "-", ["Reset Curr Proc Element", () => dlgReset(false)], ["Reset Group Folder", () => dlgReset(true)]],
      Tools: [["Edit Processing Stream", () => dlgStream()], ["Edit Stimulus", () => dlgStim()], ["Plot Probe", () => dlgProbe()], ["Edit Stim in TSV File", null]],
      View: [["Fit plot to data", () => { S.x0 = S.x1 = 0; draw(); }], ["Clear status messages", () => { log.length = 0; status("—"); }]],
    };
    $$(el, ".mb>div").forEach((d) => { const m = d.dataset.m; $(d, ".dd").innerHTML = MENU[m].map((it, i) => (it === "-" ? "<hr>" : `<a data-i="${i}" class="${it[1] ? "" : "dis"}">${it[0]}</a>`)).join("");
      $(d, "b").onclick = (e) => { e.stopPropagation(); const o = d.classList.contains("open"); $$(el, ".mb>div").forEach((x) => x.classList.remove("open")); if (!o) d.classList.add("open"); };
      $$(d, ".dd a").forEach((a) => (a.onclick = (e) => { e.stopPropagation(); d.classList.remove("open"); MENU[m][+a.dataset.i][1](); })); });
    el.addEventListener("click", (e) => { $$(el, ".mb>div").forEach((x) => x.classList.remove("open")); const b = e.target.closest("button"); if (b) setTimeout(() => b.blur(), 0); });
    const menuEl = (m) => $(el, `.mb>div[data-m="${m}"]`);

    /* ---------- dialogs ---------- */
    const modal = $(el, '[data-r="modal"]'), dlg = $(el, '[data-r="dlg"]');
    const open = (title, html, btns, w) => { dlg.style.width = w || ""; dlg.innerHTML = `<h4>${title}</h4><div class="c">${html}</div><div class="btns">${btns.map((b, i) => `<button class="w" data-b="${i}">${b[0]}</button>`).join("")}</div>`;
      btns.forEach((b, i) => ($(dlg, `[data-b="${i}"]`).onclick = () => { if (b[1] && b[1]() === false) return; close(); })); modal.classList.add("on"); };
    const close = () => modal.classList.remove("on");

    const launch = () => { S.launched = false; S.calc = null; $(el, '[data-r="grey"]').style.display = "flex"; $(el, '[data-r="grey"]').textContent = "Loading group folder: fnirs_motor …";
      setTimeout(() => open("Load Processing Options", `<p>No processing options file (<b>.cfg</b>) was found in this group folder.<br>Select a .cfg file, or press <b>Cancel</b>.</p>`, [["Open…", () => (status("(no .cfg files in this demo folder)", "w"), false)], ["Cancel", () => setTimeout(defaultCfg, 50)]]), 400); };
    const defaultCfg = () => open("Loading default config file", `<p>Homer3 will generate a default processing stream config file:<br><span class="mono">${DEFAULT_RUN.join(" → ")}</span></p>`, [["OK", () => { S.stream.run = DEFAULT_RUN.slice(); S.launched = true; $(el, '[data-r="grey"]').style.display = "none";
      status("Group folder: fnirs_motor · 1 subject · 1 run (" + run + ")"); status("Processing stream: default (" + DEFAULT_RUN.length + " run-level functions). Nothing calculated yet."); render(); }]]);

    const dlgStream = () => { let lvl = "run", reg = null, cur = null;
      const paint = () => { const L = S.stream[lvl];
        $(dlg, '[data-r="reg"]').innerHTML = Object.keys(REG[lvl]).map((f) => `<div class="${f === reg ? "sel" : ""}" data-f="${f}">${f}</div>`).join("");
        $(dlg, '[data-r="cur"]').innerHTML = L.map((f, i) => `<div class="${i === cur ? "sel" : ""}" data-i="${i}">${f}</div>`).join("") || "<div style='color:#999'>(empty)</div>";
        const f = cur !== null ? L[cur] : reg; $(dlg, '[data-r="help"]').textContent = f ? `${f}\n\n${REG[lvlOf(f)][f].help}${Object.keys(S.params[f]).length ? "\n\nparameters: " + Object.entries(S.params[f]).map(([k, v]) => `${k} = [${v}]`).join(", ") : ""}` : "Click a function to see its help.";
        $(dlg, '[data-r="cfg"]').textContent = cfgText();
        $$(dlg, '[data-r="reg"] div').forEach((d) => (d.onclick = () => { reg = d.dataset.f; cur = null; paint(); }));
        $$(dlg, '[data-r="cur"] div[data-i]').forEach((d) => (d.onclick = () => { cur = +d.dataset.i; paint(); })); };
      open("ProcStreamEditGUI: Edit Processing Stream", `<div class="row2" style="margin:0 0 8px"><b>Registry Functions</b>&nbsp; level: ${["run", "subj", "group"].map((l) => `<label><input type="radio" name="sl" value="${l}" ${l === "run" ? "checked" : ""}>${{ run: "Run", subj: "Subj", group: "Group" }[l]}</label>`).join("")}</div>
        <div class="three"><div><div class="lb" data-r="reg" style="height:270px"></div><div class="row2"><button class="w" data-x="add">Add →</button></div></div>
        <div><b>Current Processing Stream</b><div class="lb" data-r="cur" style="height:250px;margin-top:4px"></div><div class="row2"><button class="w" data-x="up">Up</button><button class="w" data-x="down">Down</button><button class="w" data-x="del">Delete</button><button class="w" data-x="clr">Clear All</button></div></div>
        <div><b>Help</b><div class="lb" data-r="help" style="height:150px;white-space:pre-wrap;padding:6px;margin-top:4px;font-family:inherit"></div><b style="display:block;margin-top:6px">.cfg preview</b><div class="cfg" data-r="cfg"></div></div></div>
        <div class="row2"><span>Presets (Load):</span><button class="w" data-x="ld:default">default</button><button class="w" data-x="ld:motion">+ pruning &amp; motion</button><button class="w" data-x="ld:glm">GLM</button></div>`,
        [["Save", () => { S.saved = true; status("Saved processOpt_tutorial.cfg (" + S.stream.run.length + " run functions).", "ok"); return false; }], ["Exit", () => { status("Processing stream: " + S.stream.run.join(" → ")); if (S.calc) status("Stream changed: press Calculate to re-run.", "w"); render(); }]], "1200px");
      $$(dlg, 'input[name="sl"]').forEach((r) => (r.onchange = () => { lvl = r.value; reg = cur = null; paint(); }));
      $$(dlg, "[data-x]").forEach((b) => (b.onclick = () => { const L = S.stream[lvl], x = b.dataset.x;
        if (x === "add" && reg) { L.push(reg); cur = L.length - 1; } if (x === "del" && cur !== null) { L.splice(cur, 1); cur = null; } if (x === "clr") { L.length = 0; cur = null; }
        if ((x === "up" && cur > 0) || (x === "down" && cur !== null && cur < L.length - 1)) { const j = x === "up" ? cur - 1 : cur + 1; [L[cur], L[j]] = [L[j], L[cur]]; cur = j; }
        if (x.startsWith("ld:")) { lvl = "run"; S.stream.run = preset(x.slice(3)); $$(dlg, 'input[name="sl"]').forEach((r) => (r.checked = r.value === "run")); cur = null; }
        S.saved = false; paint(); }));
      paint(); };
    const preset = (k) => ({ default: DEFAULT_RUN.slice(), motion: ["hmrR_Intensity2OD", "hmrR_PruneChannels", "hmrR_MotionArtifactByChannel", "hmrR_MotionCorrectSpline", "hmrR_StimRejection", "hmrR_BandpassFilt", "hmrR_OD2Conc", "hmrR_BlockAvg"],
      glm: ["hmrR_Intensity2OD", "hmrR_PruneChannels", "hmrR_MotionArtifactByChannel", "hmrR_MotionCorrectSpline", "hmrR_OD2Conc", "hmrR_GLM"] })[k];
    const cfgText = () => ["% group", ...S.stream.group.map((f) => "@ " + f), "", "% subj", ...S.stream.subj.map((f) => "@ " + f), "", "% run", ...S.stream.run.map((f) => "@ " + f + " " + Object.entries(S.params[f]).map(([k, v]) => `${k} ${v.trim().replace(/\s+/g, "_")}`).join(" "))].join("\n");

    const dlgOpts = () => { const L = S.stream.run; if (!L.some((f) => Object.keys(S.params[f]).length)) return status("No parameters to edit in this stream.", "w");
      open("ProcStreamOptionsGUI: " + run, `<table class="pt">${L.map((f) => `<tr><td colspan="2" style="padding-top:8px"><b title="${esc(REG.run[f].help)}">${f}</b></td></tr>` + Object.entries(S.params[f]).map(([k, v]) => `<tr><td style="padding-left:24px">${k}</td><td><input data-f="${f}" data-k="${k}" value="${v}"></td></tr>`).join("")).join("")}</table><p class="small" style="color:#555;margin-top:10px">Hover a function name for its description. Edit a box, then EXIT and press Calculate.</p>`,
        [["EXIT", () => { $$(dlg, "input[data-f]").forEach((i) => (S.params[i.dataset.f][i.dataset.k] = i.value)); status("Options updated. Press Calculate.", "w"); }]], "640px"); };

    const dlgStim = () => { if (S.elem !== "run") return status("Edit Stimulus works on runs only: select " + run + " first.", "e");
      const st = S.stims.map((s) => Object.assign({}, s)); let selI = -1;
      const paint = () => { const c = $(dlg, "canvas"), w = c.clientWidth, h = c.clientHeight; c.width = w * 2; c.height = h * 2; const g = c.getContext("2d"); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, w, h);
        const T = P.n / P.fs, X = (t) => 10 + (t / T) * (w - 20); g.strokeStyle = "#999"; g.beginPath(); g.moveTo(10, h - 20); g.lineTo(w - 10, h - 20); g.stroke();
        st.forEach((s, i) => { g.strokeStyle = P.condColor[s.c]; g.lineWidth = i === selI ? 4 : 2; g.setLineDash(s.on ? [] : [4, 4]); g.beginPath(); g.moveTo(X(s.t), 8); g.lineTo(X(s.t), h - 20); g.stroke(); g.setLineDash([]); });
        g.fillStyle = "#555"; g.font = "13px Menlo"; for (let t = 0; t <= T; t += 500) g.fillText(t + " s", X(t) - 10, h - 4);
        $(dlg, '[data-r="tbl"]').innerHTML = [1, 2, 3].map((c) => `<div><b style="color:${P.condColor[c]}">${P.condName(c)}</b> · ${st.filter((s) => s.c === c && s.on).length} active, ${st.filter((s) => s.c === c && !s.on).length} off</div>`).join("");
        $(dlg, '[data-r="selinfo"]').innerHTML = selI < 0 ? "Click a mark (or type its time) to select it." : `Selected: t = ${st[selI].t.toFixed(1)} s · ${P.condName(st[selI].c)} · value ${st[selI].on ? 1 : -1}`; };
      open("StimEditGUI: " + run, `<canvas style="width:100%;height:150px;background:#fff;border:1px solid #999;cursor:pointer"></canvas>
        <div class="row2"><span>Add/Edit stims (s):</span><input data-r="tin" style="width:180px" placeholder="e.g. 400 or 22:25:347"><button class="w" data-x="add">Enter</button><select data-r="newc">${[1, 2, 3].map((c) => `<option value="${c}">${P.condName(c)}</option>`).join("")}</select></div>
        <div class="row2"><span data-r="selinfo"></span></div><div class="row2"><button class="w" data-x="tog">Toggle active on/off</button><button class="w" data-x="del">Delete</button><span>relabel:</span>${[1, 2, 3].map((c) => `<button class="w" data-x="rl:${c}">${P.condName(c)}</button>`).join("")}</div>
        <div class="row2" data-r="tbl" style="gap:20px"></div><p style="color:#a26400;margin:8px 0 0">Changes have no effect until you press <b>Save to file</b>.</p>`,
        [["Save to file", () => { S.stims = st; status(`Stims saved to ${run}: ${st.filter((s) => s.on).length} active, ${st.filter((s) => !s.on).length} toggled off.`, "ok"); if (S.calc) status("Press Calculate to update the HRFs.", "w"); render(); }], ["Close (discard)", () => status("Stim edits discarded (not saved).", "w")]], "1300px");
      const c = $(dlg, "canvas"); c.onclick = (e) => { const r = c.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * c.clientWidth, T = P.n / P.fs; let b = -1, bd = 8; st.forEach((s, i) => { const d = Math.abs(10 + (s.t / T) * (c.clientWidth - 20) - x); if (d < bd) { bd = d; b = i; } }); selI = b; paint(); };
      $$(dlg, "[data-x]").forEach((b) => (b.onclick = () => { const x = b.dataset.x;
        if (x === "add") { const v = $(dlg, '[data-r="tin"]').value.trim(), cc = +$(dlg, '[data-r="newc"]').value; let ts = [];
          if (/^[\d.]+:[\d.]+:[\d.]+$/.test(v)) { const [a, s, z] = v.split(":").map(Number); for (let t = a; t <= z + 1e-9; t += s) ts.push(t); } else if (!isNaN(+v) && v !== "") ts = [+v];
          ts.forEach((t) => { const k = st.findIndex((s) => Math.abs(s.t - t) < 0.5); if (k >= 0) { st[k].c = cc; selI = k; } else { st.push({ t, c: cc, on: true }); selI = st.length - 1; } }); st.sort((a, b) => a.t - b.t); }
        if (selI >= 0) { if (x === "tog") st[selI].on = !st[selI].on; if (x === "del") { st.splice(selI, 1); selI = -1; } if (x.startsWith("rl:")) st[selI].c = +x.slice(3); }
        paint(); }));
      paint(); };

    const dlgProbe = () => { if (!needCalc(true)) return; let ys = 1, xs = 1, marks = true, hidden = false, cond = S.cond;
      const paint = () => { const c = $(dlg, "canvas"), w = c.clientWidth, h = c.clientHeight; c.width = w * 2; c.height = h * 2; const g = c.getContext("2d"); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, w, h);
        const pr = proj(w, h, 50), R = S.calc, bw = 92 * xs, bh = 62; let big = 0.05; P.long.forEach((pi) => { const H = R.hrf(pi, cond); if (H) ["hbo", "hbr", "hbt"].forEach((kk) => S.hb[kk] && H[kk].forEach((v) => (big = Math.max(big, Math.abs(v))))); });
        P.pairs.forEach((p, pi) => { if (p.short) return; const pruned = R.pruned.has(pi); if (pruned && !hidden) return; const [mx, my] = pr(p.mid), H = R.hrf(pi, cond); if (!H) return;
          const amp = (big * 1.05) / ys, X = (t) => mx - bw / 2 + ((t - H.t[0]) / (H.t[H.t.length - 1] - H.t[0])) * bw, Y = (v) => my - (v / amp) * (bh / 2);
          if (marks) { g.strokeStyle = "#ccc"; g.lineWidth = 1; g.beginPath(); g.moveTo(X(H.t[0]), my); g.lineTo(X(H.t[H.t.length - 1]), my); g.moveTo(X(0), my - bh / 2); g.lineTo(X(0), my + bh / 2); g.stroke(); }
          [["hbo", HBO], ["hbr", HBR], ["hbt", HBT]].forEach(([k, col]) => { if (!S.hb[k]) return; g.strokeStyle = col; g.lineWidth = 1.6; g.setLineDash(pruned ? [3, 3] : []); g.beginPath(); H[k].forEach((v, i) => (i ? g.lineTo(X(H.t[i]), Y(v)) : g.moveTo(X(H.t[i]), Y(v)))); g.stroke(); g.setLineDash([]); });
          g.fillStyle = "#666"; g.font = "11px Menlo"; g.fillText(P.label(pi), mx - bw / 2, my + bh / 2 + 10); });
        g.fillStyle = "#333"; g.font = "14px -apple-system,Arial"; g.fillText(`${P.condName(cond)} · ${S.elem === "run" ? run : S.elem === "subj" ? "sub-01 (avg of runs)" : "group (avg of subjects)"} · y ±${((big * 1.05) / ys).toFixed(2)} µM (ppf ${R.o.ppf})`, 10, 18);
        if (marks) g.fillText("time markers: stim onset (vertical) and zero (horizontal)", 10, h - 8); };
      open("PlotProbeGUI", `<canvas style="width:100%;height:430px;background:#fff;border:1px solid #999"></canvas><div class="row2"><span>Y</span><button class="w" data-x="y+">+</button><button class="w" data-x="y-">−</button><span>X</span><button class="w" data-x="x+">+</button><button class="w" data-x="x-">−</button>
        <label><input type="checkbox" data-x="marks" checked>Show Time Markers</label><label><input type="checkbox" data-x="hid">show Hidden Measurements</label><select data-x="cond">${[1, 2, 3].map((c) => `<option value="${c}" ${c === cond ? "selected" : ""}>${P.condName(c)}</option>`).join("")}</select>
        <span style="color:${HBO}">■ HbO</span><span style="color:${HBR}">■ HbR</span><span style="color:${HBT}">■ HbT</span></div>`,
        [["Duplicate Plot", () => { const a = document.createElement("a"); a.href = $(dlg, "canvas").toDataURL("image/png"); a.download = "plotprobe.png"; a.click(); return false; }], ["EXIT", null]], "1350px");
      $$(dlg, "[data-x]").forEach((b) => { const x = b.dataset.x; const f = () => { if (x === "y+") ys *= 1.4; if (x === "y-") ys /= 1.4; if (x === "x+") xs *= 1.2; if (x === "x-") xs /= 1.2; if (x === "marks") marks = b.checked; if (x === "hid") hidden = b.checked; if (x === "cond") cond = +b.value; paint(); };
        b.tagName === "BUTTON" ? (b.onclick = f) : (b.onchange = f); });
      paint(); };

    const dlgExport = () => { if (!needCalc(true)) return;
      open("ExportDataGUI", `<table class="pt"><tr><td>Data Type</td><td><select data-r="dt"><option>HRF</option><option>Subjects HRF mean</option></select></td></tr>
        <tr><td>Processing Element Selection</td><td><label><input type="radio" name="pe" checked>Current Proc Element Only</label><br><label><input type="radio" name="pe">Current Proc Element And All Under It</label></td></tr>
        <tr><td>Time Range Selection (mean)</td><td><input data-r="t0" value="3" style="width:70px"> to <input data-r="t1" value="10" style="width:70px"> s</td></tr></table>
        <p style="color:#555">HRF → one tab-separated .txt per element (time × channel × Hb). Subjects HRF mean → one table, one value per subject × channel × condition.</p>`,
        [["SUBMIT", () => { const R = S.calc, dt = $(dlg, '[data-r="dt"]').value, t0 = +$(dlg, '[data-r="t0"]').value, t1 = +$(dlg, '[data-r="t1"]').value, L = P.long.filter((pi) => !R.pruned.has(pi));
          let txt; if (dt === "HRF") { const H0 = R.hrf(L[0], S.cond); const cols = ["time"]; L.forEach((pi) => ["HbO", "HbR", "HbT"].forEach((k) => cols.push(`${P.label(pi)}_${k}_${P.condName(S.cond)}`)));
            txt = cols.join("\t") + "\n" + Array.from(H0.t, (t, i) => [t.toFixed(3), ...L.flatMap((pi) => { const H = R.hrf(pi, S.cond); return [H.hbo[i], H.hbr[i], H.hbt[i]].map((v) => (v * 1e-6).toExponential(4)); })].join("\t")).join("\n");
          } else { txt = "subject\tchannel\tcondition\tHbO\tHbR\tHbT\n" + L.flatMap((pi) => [1, 2, 3].map((c) => { const H = R.hrf(pi, c), m = (k) => { let s = 0, n = 0; H.t.forEach((t, i) => { if (t >= t0 && t <= t1) { s += H[k][i]; n++; } }); return ((s / n) * 1e-6).toExponential(4); }; return ["sub-01", P.label(pi), P.condName(c), m("hbo"), m("hbr"), m("hbt")].join("\t"); })).join("\n"); }
          const name = dt === "HRF" ? `sub-01_run01_HRF.txt` : `fnirs_motor_HRFmean_${t0}-${t1}s.txt`; V.download(name, txt); status(`Exported ${name} (values in M).`, "ok"); }], ["Cancel", null]], "760px"); };

    const dlgReset = (all) => open("Reset", `<p>${all ? "Reset Group Folder: delete all processed results (derivatives/homer) for the whole group?" : `Reset Curr Proc Element: delete processed results for <b>${S.elem === "run" ? run : S.elem}</b>?`}<br>Raw .snirf files are not changed.</p>`,
      [["Yes", () => { S.calc = null; S.excl = []; status(all ? "Group folder reset. Processing stream kept; results cleared." : "Current element reset.", "w"); render(); }], ["No", null]]);

    /* ---------- the processing (simulated on PIPE) ---------- */
    const proj = (w, h, pad) => { const pts = P.pairs.flatMap((p) => [p.src, p.det]); const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = Math.min((w - 2 * pad) / (x1 - x0), (h - 2 * pad) / (y1 - y0));
      return (p) => [w / 2 + (p[0] - (x0 + x1) / 2) * k, h / 2 - (p[1] - (y0 + y1) / 2) * k]; };
    const needCalc = (hrf) => { if (!S.calc) { status("Nothing calculated yet: press Calculate.", "e"); return false; } if (hrf && !S.calc.hasHRF) { status("No HRF: the stream has no hmrR_BlockAvg or hmrR_GLM.", "e"); return false; } return true; };
    const calculate = () => { const L = S.stream.run, has = (f) => L.includes(f), idx = (f) => L.indexOf(f), pr = S.params, errs = [];
      if (!has("hmrR_Intensity2OD")) errs.push("hmrR_Intensity2OD is missing: every later step needs dod.");
      if (has("hmrR_OD2Conc") && idx("hmrR_OD2Conc") < idx("hmrR_Intensity2OD")) errs.push("hmrR_OD2Conc runs before hmrR_Intensity2OD: move it down.");
      ["hmrR_BlockAvg", "hmrR_GLM"].forEach((f) => { if (has(f) && (!has("hmrR_OD2Conc") || idx(f) < idx("hmrR_OD2Conc"))) errs.push(`${f} needs concentration data: put hmrR_OD2Conc before it.`); });
      ["hmrR_MotionCorrectSpline", "hmrR_StimRejection"].forEach((f) => { if (has(f) && (!has("hmrR_MotionArtifactByChannel") || idx(f) < idx("hmrR_MotionArtifactByChannel"))) errs.push(`${f} needs motion flags (tIncCh): add hmrR_MotionArtifactByChannel before it.`); });
      if (errs.length) { errs.forEach((e) => status("ERROR " + e, "e")); return; }
      status(`Calculating ${S.elem === "run" ? run : S.elem === "subj" ? "sub-01 and all runs under it" : "group and all elements under it"} …`);
      L.filter((f) => REG.run[f].sim === false).forEach((f) => status(`${f}: not simulated on this page (step skipped).`, "w"));
      const pruned = new Set();
      if (has("hmrR_PruneChannels")) { const [d0, d1] = num(pr.hmrR_PruneChannels.dRange), snr = num(pr.hmrR_PruneChannels.SNRthresh)[0], [s0, s1] = num(pr.hmrR_PruneChannels.SDrange);
        P.pairs.forEach((p, pi) => { const bad = [760, 850].some((wl) => { const x = P.I[p.ch[wl]], m = V.mean(x); return m < d0 || m > d1 || m / V.std(x) < snr; }) || p.dist < s0 || p.dist > s1; if (bad) pruned.add(pi); });
        const nl = P.long.filter((pi) => pruned.has(pi)).length; status(`hmrR_PruneChannels: ${nl} of ${P.long.length} long channels pruned${P.shorts.some((pi) => pruned.has(pi)) ? " (short channels too)" : ""}.`, nl ? "w" : "ok");
        if (nl === P.long.length) status("All channels pruned! dRange [1e4 1e7] assumes another intensity unit; this NIRx recording is in volts (~0.1). Try dRange 1e-4 10.", "e"); }
      const o = { inject: S.inject, motion: has("hmrR_MotionCorrectSpline") ? "spline" : "none", ssr: has("hmrR_GLM"), ppf: num(pr.hmrR_OD2Conc.ppf)[0] || 1 };
      const filt = has("hmrR_BandpassFilt") ? num(pr.hmrR_BandpassFilt.hpf)[0] : has("hmrR_GLM") ? 0.01 : 0, lpf = has("hmrR_BandpassFilt") ? num(pr.hmrR_BandpassFilt.lpf)[0] : has("hmrR_GLM") ? 0.5 : 0;
      // motion flags per channel
      const tInc = {}; if (has("hmrR_MotionArtifactByChannel")) { const q = pr.hmrR_MotionArtifactByChannel, tM = num(q.tMotion)[0], tK = num(q.tMask)[0], sd = num(q.STDEVthresh)[0], amp = num(q.AMPthresh)[0], w = Math.max(1, Math.round(tM * P.fs)), mk = Math.round(tK * P.fs);
        const od = P.odInj({ inject: S.inject }); let tot = 0;
        P.pairs.forEach((p, pi) => { const bad = new Uint8Array(P.n); [760, 850].forEach((wl) => { const x = od[p.ch[wl]], d1 = new Float64Array(P.n - 1); for (let i = 1; i < P.n; i++) d1[i - 1] = x[i] - x[i - 1]; const s = V.std(d1);
          for (let i = 0; i + w < P.n; i++) { const d = Math.abs(x[i + w] - x[i]); if (d > amp || d > sd * s) for (let j = Math.max(0, i - mk); j < Math.min(P.n, i + w + mk); j++) bad[j] = 1; } });
          const segs = []; let a = -1; for (let i = 0; i <= P.n; i++) { if (i < P.n && bad[i]) { if (a < 0) a = i; } else if (a >= 0) { segs.push([a / P.fs, i / P.fs]); a = -1; } } tInc[pi] = segs; tot += segs.length; });
        status(`hmrR_MotionArtifactByChannel: ${tot} motion segments flagged${S.inject ? " (synthetic artifacts on S1–D1, S5–D5, S3–D2, S6–D8)" : ""}.`, tot ? "w" : "ok"); if (!tot) status("No motion found: lower AMPthresh (e.g. 0.05) or STDEVthresh to see detection.", "w"); }
      if (has("hmrR_MotionCorrectSpline")) status("hmrR_MotionCorrectSpline: applied (spline-style correction).", "ok");
      const raw = P.hb(o), dc = P.pairs.map((p, pi) => (filt || lpf ? { hbo: V.bandpass(raw[pi].hbo, P.fs, filt, lpf), hbr: V.bandpass(raw[pi].hbr, P.fs, filt, lpf) } : raw[pi]));
      if (has("hmrR_BandpassFilt")) status(`hmrR_BandpassFilt: ${filt}–${lpf} Hz.`, "ok"); if (has("hmrR_OD2Conc")) status(`hmrR_OD2Conc: ppf = [${pr.hmrR_OD2Conc.ppf}]${o.ppf === 1 ? " (amplitudes 6× those of MNE's default ppf 6)" : ""}.`, "ok");
      if (has("hmrR_GLM")) status("hmrR_GLM (simulated): short-separation regression + drift removal, then averaging.", "ok");
      const hasHRF = has("hmrR_BlockAvg") || has("hmrR_GLM"), tr = num((has("hmrR_GLM") ? pr.hmrR_GLM : pr.hmrR_BlockAvg).trange);
      const rejWin = has("hmrR_StimRejection") ? num(pr.hmrR_StimRejection.tRange) : null;
      const allSeg = Object.values(tInc).flat().concat(S.excl);
      const stimOK = (s) => s.on && !S.excl.some(([a, b]) => s.t >= a && s.t <= b) && !(rejWin && allSeg.some(([a, b]) => s.t + rejWin[1] >= a && s.t + rejWin[0] <= b));
      const cacheH = {}; const hrf = (pi, c) => { if (!hasHRF) return null; const k = pi + "|" + c; if (cacheH[k]) return cacheH[k];
        const n0 = Math.round(tr[0] * P.fs), n1 = Math.round(tr[1] * P.fs), t = Float64Array.from({ length: n1 - n0 + 1 }, (_, i) => (n0 + i) / P.fs), out = { t, n: 0, hbo: new Float64Array(t.length), hbr: new Float64Array(t.length) };
        S.stims.filter((s) => s.c === c && stimOK(s)).forEach((s) => { const i0 = Math.round(s.t * P.fs); if (i0 + n0 < 0 || i0 + n1 >= P.n) return; out.n++;
          ["hbo", "hbr"].forEach((kk) => { const x = dc[pi][kk]; let b = 0, nb = 0; for (let i = n0; i < 0; i++) { b += x[i0 + i]; nb++; } b = nb ? b / nb : 0; for (let i = 0; i < t.length; i++) out[kk][i] += x[i0 + n0 + i] - b; }); });
        ["hbo", "hbr"].forEach((kk) => out[kk].forEach((v, i) => (out[kk][i] = out.n ? v / out.n : 0))); out.hbt = out.hbo.map((v, i) => v + out.hbr[i]); return (cacheH[k] = out); };
      if (hasHRF) { const n = [1, 2, 3].map((c) => S.stims.filter((s) => s.c === c && stimOK(s)).length); status(`${has("hmrR_GLM") ? "hmrR_GLM" : "hmrR_BlockAvg"}: trange [${tr}] s · trials used ${n.map((v, i) => P.condName(i + 1) + " " + v).join(", ")}.`, "ok"); }
      else status("No hmrR_BlockAvg / hmrR_GLM: no HRF will be available.", "w");
      if (S.elem !== "run") status(`${S.elem === "subj" ? "hmrS_RunAvg" : "hmrS_RunAvg → hmrG_SubjAvg"}: 1 run / 1 subject in this demo, so the average equals the run.`, "ok");
      status("Results saved: derivatives/homer/groupResults.mat (+ one .mat per subject and run).", "ok");
      S.calc = { o, filt, lpf, pruned, tInc, dc, hrf, hasHRF, od: has("hmrR_Intensity2OD"), conc: has("hmrR_OD2Conc") }; render(); };

    /* ---------- drawing ---------- */
    const plot = new V.Plot($(el, '[data-r="plot"]'), { pad: [84, 16, 34, 52] });
    const drawProbe = () => { const c = $(el, '[data-r="probe"]'), w = c.clientWidth, h = c.clientHeight; if (!w) return; c.width = w * 2; c.height = h * 2; const g = c.getContext("2d"); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, w, h);
      const pr = proj(w, h, 26), R = S.calc;
      P.pairs.forEach((p, pi) => { if (p.short) return; const [a, b] = [pr(p.src), pr(p.det)], k = S.sel.indexOf(pi), pruned = R && R.pruned.has(pi); g.strokeStyle = k >= 0 ? CHC[k % CHC.length] : "#9a9a9a"; g.lineWidth = k >= 0 ? 5 : 2; g.setLineDash(pruned ? [5, 4] : []); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.setLineDash([]); });
      const seen = {}; P.pairs.forEach((p) => { [["S" + p.s, p.src, "#d62728"], ...(p.short ? [] : [["D" + p.d, p.det, "#1f4fbf"]])].forEach(([n, q, col]) => { if (seen[n]) return; seen[n] = 1; const [x, y] = pr(q); g.fillStyle = col; g.font = "bold 13px Menlo"; g.textAlign = "center"; g.fillText(n.slice(1), x, y + 5); g.textAlign = "left"; }); });
      g.fillStyle = "#555"; g.font = "12px -apple-system,Arial"; g.fillText("Probe Geometry: click channels (red = source, blue = detector)", 6, h - 6); };
    const draw = () => { drawProbe(); const R = S.calc, sel = S.sel.filter((pi) => !P.pairs[pi].short); plot.clear();
      const msg = (s) => { plot.x(0, 1).y(0, 1).frame({ xticks: [], yticks: [] }); plot.text(0.5, 0.5, s, { align: "center", size: 20 }); };
      if (!S.launched) return msg("");
      if (S.hrf) { if (!R || !R.hasHRF) return msg(R ? "No HRF in this stream (needs hmrR_BlockAvg or hmrR_GLM)" : "Press Calculate first");
        const Hs = sel.map((pi) => R.hrf(pi, S.cond)); const all = Hs.flatMap((H) => ["hbo", "hbr", "hbt"].filter((k) => S.hb[k]).flatMap((k) => Array.from(H[k]))); const m = Math.max(0.05, ...all.map(Math.abs)) * 1.15;
        plot.x(Hs[0].t[0], Hs[0].t[Hs[0].t.length - 1]).y(-m, m).frame({ xlabel: "time (s)", ylabel: "ΔHb (µM, ppf " + R.o.ppf + ")", title: `HRF · ${P.condName(S.cond)} · n = ${Hs[0].n} trials` }); plot.vline(0, { color: "#888" }); plot.hline(0, { color: "#ccc" });
        Hs.forEach((H, j) => [["hbo", []], ["hbr", [8, 5]], ["hbt", [2, 4]]].forEach(([k, d]) => S.hb[k] && plot.line(H.t, H[k], { color: CHC[S.sel.indexOf(sel[j]) % CHC.length], w: 2.5, dash: d })));
        plot.legend([["HbO solid · HbR dashed · HbT dotted", "#333"]]); return; }
      const series = []; sel.forEach((pi) => { const col = CHC[S.sel.indexOf(pi) % CHC.length], p = P.pairs[pi];
        if (S.type === "Raw") [760, 850].forEach((wl, j) => S.wl[wl] && series.push({ y: P.I[p.ch[wl]], col, d: j ? [] : [6, 4] }));
        if (S.type === "OD") { if (!R || !R.od) return; const od = P.odMC({ inject: S.inject, motion: R.o.motion }); [760, 850].forEach((wl, j) => S.wl[wl] && series.push({ y: R.filt || R.lpf ? V.bandpass(od[p.ch[wl]], P.fs, R.filt, R.lpf) : od[p.ch[wl]], col, d: j ? [] : [6, 4] })); }
        if (S.type === "Conc") { if (!R || !R.conc) return; const d = R.dc[pi]; if (S.hb.hbo) series.push({ y: d.hbo, col, d: [] }); if (S.hb.hbr) series.push({ y: d.hbr, col, d: [8, 5] }); if (S.hb.hbt) series.push({ y: d.hbo.map((v, i) => v + d.hbr[i]), col, d: [2, 4] }); } });
      if (S.type !== "Raw" && (!R || (S.type === "OD" && !R.od) || (S.type === "Conc" && !R.conc))) return msg(R ? `No ${S.type} data in this stream` : "Press Calculate to compute " + S.type);
      if (S.elem !== "run") return msg("Group / Subj levels hold HRFs only: tick HRF");
      if (!series.length) return msg("Select a channel on the probe (and a wavelength / Hb type)");
      const T = P.n / P.fs, x0 = S.x1 > S.x0 ? S.x0 : 0, x1 = S.x1 > S.x0 ? S.x1 : T, i0 = Math.floor(x0 * P.fs), i1 = Math.ceil(x1 * P.fs);
      let lo = 1e9, hi = -1e9; series.forEach((s) => { for (let i = i0; i < i1; i++) { lo = Math.min(lo, s.y[i]); hi = Math.max(hi, s.y[i]); } }); const pad = (hi - lo) * 0.08 || 0.01;
      plot.x(x0, x1).y(lo - pad, hi + pad).frame({ xlabel: "time (s)  ·  drag = zoom (or exclude, with Exclude Time on) · double-click = whole run", ylabel: { Raw: "intensity (V)", OD: "OD (a.u.)", Conc: "ΔHb (µM)" }[S.type], title: `${S.type}: ${sel.map((pi) => P.label(pi)).join(", ")}` });
      S.excl.forEach(([a, b]) => plot.vspan(a, b, { color: "#ff6fa8", alpha: 0.35 }));
      if (S.showMA && R) sel.forEach((pi) => (R.tInc[pi] || []).forEach(([a, b]) => plot.vspan(a, b, { color: "#ff9ec4", alpha: 0.45 })));
      S.stims.forEach((s) => s.t >= x0 && s.t <= x1 && plot.vline(s.t, { color: P.condColor[s.c], dash: s.on && !S.excl.some(([a, b]) => s.t >= a && s.t <= b) ? [] : [4, 4], w: 1.5 }));
      series.forEach((s) => plot.line({ t0: 0, dt: 1 / P.fs }, s.y, { color: s.col, w: 1.6, dash: s.d })); };
    const lists = () => { $(el, '[data-r="tree"]').innerHTML = [["group", "fnirs_motor"], ["subj", "  sub-01"], ["run", "    " + run]].map(([k, l]) => `<div data-k="${k}" class="${S.elem === k ? "sel" : ""}">${l}</div>`).join("");
      $$(el, '[data-r="tree"] div').forEach((d) => (d.onclick = () => setElem(d.dataset.k)));
      $(el, '[data-r="wl"]').innerHTML = [760, 850].map((w) => `<div data-w="${w}" class="${S.wl[w] ? "sel" : ""}">${w} nm</div>`).join("");
      $(el, '[data-r="hb"]').innerHTML = [["hbo", "HbO"], ["hbr", "HbR"], ["hbt", "HbT"]].map(([k, l]) => `<div data-h="${k}" class="${S.hb[k] ? "sel" : ""}">${l}</div>`).join("");
      $$(el, '[data-r="wl"] div').forEach((d) => (d.onclick = () => { S.wl[d.dataset.w] = !S.wl[d.dataset.w]; render(); }));
      $$(el, '[data-r="hb"] div').forEach((d) => (d.onclick = () => { S.hb[d.dataset.h] = !S.hb[d.dataset.h]; render(); }));
      $(el, '[data-r="wl"]').classList.toggle("off", S.type === "Conc" && !S.hrf); $(el, '[data-r="hb"]').classList.toggle("off", S.type !== "Conc" && !S.hrf); };
    const setElem = (k) => { S.elem = k; $$(el, 'input[name="lv"]').forEach((r) => (r.checked = r.value === k)); if (k !== "run" && !S.hrf) { S.hrf = true; $(el, '[data-a="hrf"]').checked = true; } render(); };
    const render = () => { lists(); draw(); };

    /* ---------- wiring ---------- */
    $(el, '[data-a="launch"]').onclick = () => launch();
    $(el, '[data-a="inject"]').onchange = (e) => { S.inject = e.target.checked; S.calc && status("Data changed: press Calculate.", "w"); render(); };
    $(el, '[data-a="calc"]').onclick = () => calculate(); $(el, '[data-a="opts"]').onclick = () => dlgOpts();
    $$(el, 'input[name="lv"]').forEach((r) => (r.onchange = () => setElem(r.value)));
    $$(el, 'input[name="pt"]').forEach((r) => (r.onchange = () => { S.type = r.value; render(); }));
    $(el, '[data-a="hrf"]').onchange = (e) => { S.hrf = e.target.checked; render(); }; $(el, '[data-a="cond"]').onchange = (e) => { S.cond = +e.target.value; render(); };
    $(el, '[data-a="excl"]').onchange = (e) => { S.exclMode = e.target.checked; status(S.exclMode ? "Exclude Time on: drag across the data plot." : "Exclude Time off."); };
    $(el, '[data-a="showma"]').onclick = () => { S.showMA = !S.showMA; if (S.showMA && (!S.calc || !Object.keys(S.calc.tInc).length)) status("No motion flags: add hmrR_MotionArtifactByChannel and Calculate.", "w"); render(); };
    const pc = $(el, '[data-r="probe"]'); pc.onclick = (e) => { const [x, y] = V.local(e, pc), pr = proj(pc.clientWidth, pc.clientHeight, 26); let b = -1, bd = 26;
      P.pairs.forEach((p, pi) => { if (p.short) return; const [mx, my] = pr(p.mid), d = Math.hypot(mx - x, my - y); if (d < bd) { bd = d; b = pi; } }); if (b < 0) return;
      const k = S.sel.indexOf(b); if (k >= 0) S.sel.splice(k, 1); else S.sel.push(b); render(); };
    const cv = $(el, '[data-r="plot"]'); let drag = null;
    cv.addEventListener("pointerdown", (e) => { if (S.hrf || !S.launched) return; const [x] = V.local(e, cv); drag = { a: plot.ix(x), b: plot.ix(x) }; });
    cv.addEventListener("pointermove", (e) => { if (!drag) return; const [x] = V.local(e, cv); drag.b = plot.ix(x); draw(); plot.vspan(Math.min(drag.a, drag.b), Math.max(drag.a, drag.b), { color: S.exclMode ? "#ff6fa8" : "#2f6fd6", alpha: 0.25 }); });
    window.addEventListener("pointerup", () => { if (!drag) return; const a = Math.min(drag.a, drag.b), b = Math.max(drag.a, drag.b); drag = null; if (b - a < 1) return draw();
      if (S.exclMode) { S.excl.push([a, b]); status(`Excluded ${a.toFixed(0)}–${b.toFixed(0)} s. Stims inside become dashed; press Calculate.`, "w"); } else { S.x0 = a; S.x1 = b; } draw(); });
    cv.addEventListener("dblclick", (e) => { const [x] = V.local(e, cv), t = plot.ix(x), k = S.excl.findIndex(([a, b]) => t >= a && t <= b);
      if (k >= 0 && S.exclMode) { open("Excluded time", `<p>Remove the excluded segment ${S.excl[k][0].toFixed(0)}–${S.excl[k][1].toFixed(0)} s?</p>`, [["Yes", () => { S.excl.splice(k, 1); draw(); }], ["No", null]]); } else { S.x0 = S.x1 = 0; draw(); } });

    /* ---------- guided tour ---------- */
    const hl = (sel) => { $$(el, ".hl").forEach((x) => x.classList.remove("hl")); if (sel) [].concat(sel).forEach((s) => { const t = typeof s === "string" ? $(el, s) : s; t && t.classList.add("hl"); }); };
    const pick = (v, name) => { const r = $(el, `input[name="${name}"][value="${v}"]`); r.checked = true; r.dispatchEvent(new Event("change")); };
    const TOUR = [
      { t: "In MATLAB: cd to the Homer3 folder and run setpaths (every new MATLAB session), then cd to your data folder and type Homer3.", h: ".cmd", act: () => launch() },
      { t: "No .cfg in the folder: press Cancel, then OK, and Homer3 writes a default stream (Intensity2OD → BandpassFilt → OD2Conc → BlockAvg).", h: '[data-r="dlg"]', act: () => { if (!modal.classList.contains("on")) launch(); } },
      { t: "Data tree: any folder holding .snirf files is a group; subjects come from sub-folders or file names; each .snirf is a run.", h: '[data-p="elem"]', act: () => { close(); if (!S.launched) { S.launched = true; $(el, '[data-r="grey"]').style.display = "none"; } setElem("run"); } },
      { t: "Look first: Plot Type Raw, wavelength 850 nm, click channels on the probe. Stim marks are the coloured vertical lines.", h: ['[data-p="ptype"]', '[data-p="probe"]'], act: () => { pick("Raw", "pt"); S.hrf = false; $(el, '[data-a="hrf"]').checked = false; S.wl = { 760: false, 850: true }; S.sel = [P.pairs.findIndex((p) => p.sd === "S1_D1"), P.pairs.findIndex((p) => p.sd === "S5_D7")].filter((i) => i >= 0); render(); } },
      { t: "Tools → Edit Processing Stream. Registry on the left, your stream in the middle. Load the '+ pruning & motion' preset, or Add / Up / Down by hand, then Save → .cfg.", h: () => menuEl("Tools"), act: () => dlgStream() },
      { t: "Edit Options: every parameter is an edit box. Note ppf = 1 1 (Homer3) vs 6 (MNE), and dRange 1e4 1e7, which does not suit this volt-scale NIRx data.", h: '[data-a="opts"]', act: () => { close(); if (S.stream.run.length === 4) S.stream.run = preset("motion"); dlgOpts(); } },
      { t: "Calculate runs the stream on the selected element and everything under it. Read the status window: what was pruned, flagged, kept?", h: ['[data-a="calc"]', '[data-r="status"]'], act: () => { close(); fixParams(); calculate(); } },
      { t: "Conc shows HbO (solid), HbR (dashed), HbT (dotted); multi-select in the Hb list. Then tick HRF for the block average of the chosen condition.", h: '[data-p="ptype"]', act: () => { pick("Conc", "pt"); S.hb = { hbo: true, hbr: true, hbt: false }; S.hrf = true; $(el, '[data-a="hrf"]').checked = true; render(); } },
      { t: "Motion Artifacts: 'Show Excluded by Chan' shades flagged motion; 'Exclude Time' + drag removes a segment by hand (stims inside turn dashed).", h: '[data-p="motion"]', act: () => { S.hrf = false; $(el, '[data-a="hrf"]').checked = false; pick("OD", "pt"); S.wl = { 760: false, 850: true }; S.showMA = true; S.sel = [P.pairs.findIndex((p) => p.sd === "S1_D1")]; render(); } },
      { t: "Tools → Edit Stimulus (runs only): click a mark, Toggle active on/off (value 1 → −1), relabel, add by time (start:step:end). Nothing changes until 'Save to file'.", h: () => menuEl("Tools"), act: () => { setElem("run"); dlgStim(); } },
      { t: "Tools → Plot Probe: every channel's HRF laid out on the probe. Scale with + / −, show pruned channels with 'show Hidden Measurements', 'Duplicate Plot' to save.", h: () => menuEl("Tools"), act: () => { close(); if (!S.calc) calculate(); dlgProbe(); } },
      { t: "File → Export → HRF: Data Type 'HRF' (time courses) or 'Subjects HRF mean' (one value per window) → tab-separated .txt for your statistics.", h: () => menuEl("File"), act: () => { close(); if (!S.calc) calculate(); dlgExport(); } },
      { t: "Outputs live in derivatives/homer (groupResults.mat + one .mat per subject/run). File → Reset Curr Proc Element / Reset Group Folder clears them; raw .snirf is never changed.", h: () => menuEl("File"), act: () => { close(); menuEl("File").classList.add("open"); } },
    ];
    const fixParams = () => { const q = S.params;
      if (S.stream.run.includes("hmrR_PruneChannels") && q.hmrR_PruneChannels.dRange === "1e4 1e7") { q.hmrR_PruneChannels.dRange = "1e-4 10"; status("Tour: dRange set to 1e-4 10 (volt-scale NIRx data).", "w"); }
      if (S.stream.run.includes("hmrR_MotionArtifactByChannel") && q.hmrR_MotionArtifactByChannel.AMPthresh === "5") { q.hmrR_MotionArtifactByChannel.AMPthresh = "0.05"; status("Tour: AMPthresh set to 0.05 OD so this recording's artifacts are flagged. Thresholds are data-dependent: check them.", "w"); } };
    let k = 0; const tour = () => { const s = TOUR[k]; $(el, '[data-r="tn"]').textContent = `${k + 1}/${TOUR.length}`; $(el, '[data-r="tt"]').textContent = s.t; hl(typeof s.h === "function" ? s.h() : s.h); };
    $(el, '[data-t="prev"]').onclick = (e) => { e.currentTarget.blur(); k = Math.max(0, k - 1); tour(); };
    $(el, '[data-t="next"]').onclick = (e) => { e.currentTarget.blur(); k = Math.min(TOUR.length - 1, k + 1); tour(); };
    $(el, '[data-t="do"]').onclick = (e) => { e.currentTarget.blur(); TOUR[k].act(); tour(); };
    this.goStep = (i) => { k = cl(i); close();
      if (k >= 2 && !S.launched) { S.launched = true; $(el, '[data-r="grey"]').style.display = "none"; status("Group folder: fnirs_motor · 1 subject · 1 run (" + run + ")"); }
      if (k >= 7 && !S.calc) { if (S.stream.run.join() === DEFAULT_RUN.join()) S.stream.run = preset("motion"); fixParams(); calculate(); }
      tour(); TOUR[k].act(); tour(); }; const cl = (i) => Math.max(0, Math.min(TOUR.length - 1, i));
    this.render = render; this.tour = tour; status("Homer3 not running."); tour(); render();
    new ResizeObserver(() => draw()).observe(cv); el.homer = this; },
    enter() { this.render(); } });
})();
