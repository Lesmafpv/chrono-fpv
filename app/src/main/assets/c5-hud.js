// FPVGate C5MK - écran de course de l'appli Android (v3.7) :
//   chiffres stables, écart en direct et barre de progression du tour,
//   flash plein écran + vibration + bandeau « MEILLEUR TOUR », départ façon F1,
//   cartes de tours et mini graphique, courbe du signal dans chaque couloir,
//   pastille d'état (connexion, antenne, signal), résumé de fin de session
//   partageable en image, plein écran immersif, mode paysage « pit board ».
// Chargé dans <head> après c5-extras.js. Le script du chronomètre l'appelle via
// window.C5X.hud ; sans ce fichier, la page garde son comportement d'origine.
(function () {
  "use strict";
  var N = window.C5Native || null;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var EN = function () { return window.C5LANG === "en"; };
  function L(fr, en) { return EN() ? en : fr; }
  function pref(k, d) { var v = window.C5X && C5X.pref ? C5X.pref(k) : undefined; return v === undefined ? d : v; }
  function fmt(s) {
    if (s == null || !isFinite(s)) return "–";
    if (s >= 60) { var m = Math.floor(s / 60); return m + ":" + (s - 60 * m).toFixed(2).padStart(5, "0"); }
    return s.toFixed(2);
  }
  var r2 = function (x) { return Math.round(x * 100) / 100; };   // écarts calculés sur les temps affichés
  function sgn(d, dec) { return (d > 0 ? "+" : d < 0 ? "−" : "±") + Math.abs(d).toFixed(dec == null ? 2 : dec); }
  function stats(laps) {
    if (!laps.length) return { best: null, worst: null, avg: null, sd: null };
    var best = Math.min.apply(null, laps), worst = Math.max.apply(null, laps);
    var avg = laps.reduce(function (a, b) { return a + b; }, 0) / laps.length;
    var sd = laps.length > 1 ? Math.sqrt(laps.reduce(function (a, b) { return a + (b - avg) * (b - avg); }, 0) / (laps.length - 1)) : null;
    return { best: best, worst: worst, avg: avg, sd: sd };
  }
  function vibrate(pattern) {
    if (pref("haptics", true) === false) return;
    try {
      if (N && N.vibratePattern) N.vibratePattern(pattern.join(","));
      else if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (e) {}
  }
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  // ---- styles -----------------------------------------------------------------------------
  var css = [
    ':root{--gold:#ffc531;--gold-ink:#1a1200;--slow:#ff5a5f}',
    'html[data-theme=soleil]{--gold:#c98a00;--gold-ink:#fff;--slow:#d11a2a}',
    // chiffres stables : chaque chiffre dans une case de largeur fixe (polices sans chiffres tabulaires)
    '.dg{display:inline-block;width:var(--dgw,auto);text-align:center}',
    '#runClock.c5x-cd{font:800 26px/1 var(--mono);color:var(--text);font-variant-numeric:tabular-nums}#runClock.c5x-cd-low{color:var(--warn)}',
    '.c5x-clockrow{display:flex;align-items:center;gap:10px;min-width:0}',
    '.c5x-clockrow .clock{white-space:nowrap}',
    '.c5x-live{margin-left:auto;font:700 22px/1 var(--mono);padding:8px 12px;border-radius:12px;white-space:nowrap;font-variant-numeric:tabular-nums;' +
      'color:var(--ok);background:color-mix(in srgb,var(--ok) 15%,transparent);border:1px solid color-mix(in srgb,var(--ok) 45%,transparent)}',
    '.c5x-live.over{color:var(--slow);background:color-mix(in srgb,var(--slow) 15%,transparent);border-color:color-mix(in srgb,var(--slow) 45%,transparent)}',
    '.lanes.n3 .c5x-live,.lanes.n4 .c5x-live{font-size:15px;padding:5px 8px}',
    // progression : le meilleur tour est au repère (80 %), le dépassement vire au rouge
    '.c5x-prog{position:relative;height:10px !important;border-radius:5px !important;overflow:visible !important}',
    '.c5x-prog i{border-radius:5px;background:var(--ok) !important;transition:background .2s}',
    '.c5x-prog.over i{background:var(--slow) !important}',
    '.c5x-prog b{position:absolute;left:80%;top:-4px;bottom:-4px;width:3px;margin-left:-1px;border-radius:2px;background:var(--gold,var(--warn));display:none}',
    '.c5x-prog.ref b{display:block}',
    // cartes de tours
    '.lane .recent{flex-wrap:nowrap !important;overflow-x:auto;gap:8px !important;padding-bottom:2px;scrollbar-width:none;min-height:0 !important}',
    '.lane .recent::-webkit-scrollbar{display:none}',
    '.c5x-lc{flex:0 0 auto;min-width:74px;display:grid;gap:1px;padding:7px 10px;border-radius:12px;background:var(--panel2);border:1px solid var(--line2);text-align:left}',
    '.c5x-lc span{font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}',
    '.c5x-lc b{font:700 18px/1.15 var(--mono);color:var(--text);font-variant-numeric:tabular-nums}',
    '.c5x-lc i{font:600 12px var(--mono);font-style:normal;color:var(--slow)}',
    '.c5x-lc.best{background:color-mix(in srgb,var(--gold,var(--warn)) 16%,var(--panel2));border-color:var(--gold,var(--warn))}',
    '.c5x-lc.best b,.c5x-lc.best i{color:var(--gold,var(--warn))}',
    '.c5x-lc.slow{opacity:.45}',
    '.c5x-lc.new{animation:c5x-pop .45s ease-out}',
    '@keyframes c5x-pop{from{transform:scale(.8);opacity:0}to{transform:none;opacity:1}}',
    // mini graphique des tours
    '.c5x-bars{margin-top:10px}.c5x-bars:empty{display:none}.c5x-bars svg{display:block;width:100%;height:46px}',
    // courbe du signal
    '.c5x-spark{display:block;width:100%;height:46px;margin-top:10px;border-radius:8px;background:var(--panel2)}',
    '#scrRun .lane .meter{display:none}',
    'body.c5x-big #scrRun .c5x-bars,body.c5x-big #scrRun .c5x-spark{display:none}',
    'body.c5x-big #scrRun .c5x-clockrow{flex-direction:column;align-items:center;gap:0}',
    'body.c5x-big #scrRun .c5x-live{margin:0 0 8px;font-size:28px}',
    // flash plein écran et bandeau « meilleur tour »
    '#c5xFlashFx{position:fixed;inset:0;z-index:60;pointer-events:none;opacity:0}',
    '#c5xFlashFx.on{animation:c5x-fx .5s ease-out}',
    '@keyframes c5x-fx{from{opacity:.55}to{opacity:0}}',
    '#c5xBanner{position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top));z-index:61;transform:translate(-50%,-160%);pointer-events:none;' +
      'min-width:min(86vw,360px);padding:12px 18px;border-radius:16px;text-align:center;color:var(--gold-ink);' +
      'background:linear-gradient(135deg,#fff1b0 0%,var(--gold,var(--warn)) 45%,#d99a00 100%);box-shadow:0 12px 40px rgba(255,190,40,.45);transition:transform .35s cubic-bezier(.2,1.3,.4,1)}',
    '#c5xBanner.on{transform:translate(-50%,0)}',
    '#c5xBanner .k{font:800 13px/1 var(--mono);letter-spacing:.22em;text-transform:uppercase}',
    '#c5xBanner .t{font:800 40px/1.05 var(--mono);font-variant-numeric:tabular-nums;margin-top:4px}',
    '#c5xBanner .d{font:700 15px/1 var(--mono);margin-top:2px;opacity:.85}',
    // départ façon F1
    'html #countdown.c5x-f1{display:grid;place-items:center;align-content:center;gap:28px;background:rgba(0,0,0,.92)}',
    '.c5x-gantry{display:flex;gap:min(3vw,16px);padding:14px min(3vw,16px);background:#0d0d0d;border-radius:14px;border:2px solid #222;box-shadow:0 0 0 6px #050505}',
    '.c5x-pod{display:grid;gap:min(2vw,10px);padding:min(2vw,10px);background:#161616;border-radius:10px;border:1px solid #2a2a2a}',
    '.c5x-pod i{display:block;width:min(11vw,58px);height:min(11vw,58px);border-radius:50%;background:radial-gradient(circle at 40% 35%,#3a1010,#1a0505 70%);' +
      'box-shadow:inset 0 0 8px #000;transition:background .05s}',
    '.c5x-pod.on i{background:radial-gradient(circle at 40% 35%,#ffd0d0 0%,#ff2a2a 35%,#b30000 75%);box-shadow:0 0 18px 4px rgba(255,30,30,.75),inset 0 0 6px rgba(0,0,0,.3)}',
    '.c5x-f1txt{font:800 min(9vw,44px)/1 var(--mono);letter-spacing:.2em;color:#9a9a9a;text-transform:uppercase}',
    'html #countdown.c5x-f1.go .c5x-f1txt{color:var(--ok);font-size:min(22vw,120px);letter-spacing:.05em}',
    // pastille d'état dans l'en-tête
    '.c5x-pill{display:inline-flex;align-items:center;gap:8px;padding:5px 10px;border-radius:999px;border:1px solid var(--line2);background:var(--panel);min-width:0}',
    '.c5x-pill #connText{font-size:13px}',
    '.c5x-pill .sig{display:inline-flex;align-items:flex-end;gap:2px;height:14px}',
    '.c5x-pill .sig i{display:block;width:4px;border-radius:1px;background:color-mix(in srgb,var(--muted) 35%,transparent)}',
    '.c5x-pill .sig i:nth-child(1){height:5px}.c5x-pill .sig i:nth-child(2){height:8px}.c5x-pill .sig i:nth-child(3){height:11px}.c5x-pill .sig i:nth-child(4){height:14px}',
    '.c5x-pill .sig i.on{background:var(--ok)}.c5x-pill .sig.hot i.on{background:var(--gold,var(--warn))}',
    '.c5x-pill .grp{display:inline-flex;align-items:center;gap:4px}',
    '.c5x-pill .bq{display:inline-flex;align-items:center;gap:4px;cursor:pointer;font:700 11px/1 var(--mono);letter-spacing:.06em;padding:3px 6px 3px 5px;border-radius:6px;background:var(--panel2);color:var(--soft)}',
    '.c5x-pill .bq[hidden],.c5x-pill .sep2[hidden]{display:none}',
    '.c5x-pill .sep2{width:1px;height:16px;background:var(--line2)}',
    '.c5x-pill .bq i{display:block;width:8px;height:8px;border-radius:50%;flex:none;background:color-mix(in srgb,var(--muted) 45%,transparent)}',
    '.c5x-pill .bq.q4 i{background:var(--ok);box-shadow:0 0 6px var(--ok)}.c5x-pill .bq.q3 i{background:#a3e635;box-shadow:0 0 6px #a3e635}',
    '.c5x-pill .bq.q2 i{background:var(--gold,var(--warn));box-shadow:0 0 6px var(--gold,var(--warn))}.c5x-pill .bq.q1 i{background:#fb923c;box-shadow:0 0 6px #fb923c}',
    '.c5x-pill .bq.q0 i{background:var(--bad);box-shadow:0 0 6px var(--bad)}',
    '.c5x-pill .ant{font:700 11px/1 var(--mono);letter-spacing:.06em;padding:3px 6px;border-radius:6px;background:var(--panel2);color:var(--soft)}',
    '.c5x-pill .ant.ext{color:var(--accent-ink,#000);background:var(--accent)}',
    '.c5x-pill .sep{width:1px;height:14px;background:var(--line2)}',
    '@media (max-width:420px){.c5x-pill.live #connText{display:none}}',
    // résumé de fin de session
    '.c5x-res{display:grid;gap:12px;padding:14px 0;border-top:1px solid var(--line)}.c5x-res:first-of-type{border-top:0;padding-top:4px}',
    '.c5x-res-h{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.c5x-res-h b{font-size:20px}.c5x-res-h .place{font:800 22px var(--mono);color:var(--gold,var(--warn))}',
    '.c5x-rt{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}',
    '.c5x-rt div{background:var(--panel2);border-radius:12px;padding:10px 12px;border:1px solid var(--line)}',
    '.c5x-rt span{display:block;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}',
    '.c5x-rt b{display:block;font:700 28px/1.15 var(--mono);color:var(--text);font-variant-numeric:tabular-nums}',
    '.c5x-rt b small{font-size:14px;color:var(--muted);margin-left:3px}',
    '.c5x-rt .gold{border-color:var(--gold,var(--warn));background:color-mix(in srgb,var(--gold,var(--warn)) 12%,var(--panel2))}.c5x-rt .gold b{color:var(--gold,var(--warn))}',
    '.c5x-rchart svg{display:block;width:100%;height:auto}',
    '.c5x-rgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(78px,1fr));gap:8px}',
    '.c5x-rgrid .c5x-lc{min-width:0}',
    '.c5x-share{width:100%;margin-top:6px}',
    // plein écran paysage : « pit board »
    '@media (orientation:landscape) and (max-height:560px){',
    '  body.c5x-running header,body.c5x-running footer,body.c5x-running #scrRun .runbar,body.c5x-running #signalCard,body.c5x-running .notice{display:none !important}',
    '  body.c5x-running main{max-width:none !important;padding:8px 14px calc(8px + env(safe-area-inset-bottom)) !important}',
    '  body.c5x-running #scrRun{height:calc(100vh - 16px);grid-template-rows:minmax(0,1fr) auto;gap:8px}',
    '  body.c5x-running #scrRun .lanes{height:100%;min-height:0;grid-auto-rows:minmax(0,1fr);gap:8px}',
    '  body.c5x-running #scrRun .lanes.n2,body.c5x-running #scrRun .lanes.n3,body.c5x-running #scrRun .lanes.n4{grid-template-columns:repeat(2,minmax(0,1fr))}',
    '  body.c5x-running #scrRun .lane{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:auto minmax(0,1fr) auto;column-gap:18px;padding:10px 16px;min-height:0;overflow:hidden}',
    '  body.c5x-running #scrRun .lane .top{grid-column:1/-1}',
    '  body.c5x-running #scrRun .c5x-clockrow{grid-column:1;flex-direction:column;align-items:flex-start;justify-content:center;gap:4px;min-height:0}',
    '  body.c5x-running #scrRun .c5x-live{margin:0;font-size:min(4.2vw,9vh)}',
    '  body.c5x-running #scrRun .lane .clock{font-size:min(calc(var(--pitk,19) * 1vw),58vh) !important;line-height:.95 !important;margin:0 !important;text-align:left !important}',
    '  body.c5x-running #scrRun .lanes:not(.n1) .lane .clock{font-size:min(calc(var(--pitk,19) * .42vw),22vh) !important}',
    '  body.c5x-running #scrRun .lanes:not(.n1) .c5x-live{font-size:min(2vw,5vh)}',
    '  body.c5x-running #scrRun .lane .stats{grid-column:2;grid-row:2;flex-direction:column;justify-content:center;gap:6px !important;font-size:min(2.4vw,5vh) !important}',
    '  body.c5x-running #scrRun .lane .stats b{display:block;font-size:min(7vw,15vh) !important;line-height:1}',
    '  body.c5x-running #scrRun .lanes:not(.n1) .lane .stats b{font-size:min(3vw,7vh) !important}',
    '  body.c5x-running #scrRun .lane .stats .c5x-delta{display:none}',
    '  body.c5x-running #scrRun .c5x-prog{grid-column:1/-1;grid-row:3;margin:6px 0 2px !important}',
    // 3 et 4 pilotes : deux rangées de cases, tout est réduit pour que rien ne se recouvre (AN-28)
    '  body.c5x-running #scrRun .lanes:not(.n1):not(.n2) .lane{padding:6px 12px;column-gap:12px}',
    '  body.c5x-running #scrRun .lanes:not(.n1):not(.n2) .lane .name,body.c5x-running #scrRun .lanes:not(.n1):not(.n2) .lane .lapno{font-size:min(16px,5vh) !important;line-height:1.15}',
    '  body.c5x-running #scrRun .lanes:not(.n1):not(.n2) .lane .clock{font-size:min(calc(var(--pitk,19) * .38vw),15vh) !important}',
    '  body.c5x-running #scrRun .lanes:not(.n1):not(.n2) .c5x-live{display:none !important}',
    '  body.c5x-running #scrRun .lanes:not(.n1):not(.n2) .lane .stats{gap:1px !important;font-size:min(1.6vw,3.6vh) !important;align-items:flex-end;white-space:nowrap}',
    '  body.c5x-running #scrRun .lanes:not(.n1):not(.n2) .lane .stats b{display:inline !important;font-size:min(2.6vw,5.6vh) !important}',
    '  body.c5x-running #scrRun .lanes:not(.n1):not(.n2) .c5x-prog{margin:3px 0 0 !important}',
    '  body.c5x-running #scrRun .recent,body.c5x-running #scrRun .c5x-bars,body.c5x-running #scrRun .c5x-spark{display:none !important}',
    '  body.c5x-running #btnStop{min-height:44px;padding:6px 12px;font-size:14px}',
    '}',
  ].join("\n");
  var st = document.createElement("style");
  st.textContent = css;
  document.head.appendChild(st);

  // ---- chiffres stables -------------------------------------------------------------------
  function clock(el, text) {
    if (!el || el._t === text) return;
    el._t = text;
    el.innerHTML = String(text).replace(/\d/g, '<span class="dg">$&</span>');
  }

  // ---- couloirs : écart en direct, progression, courbe du signal ---------------------------
  var marks = {};   // passages par pilote (performance.now()) pour la courbe
  var SPARK_S = 8;
  function tick(lane, o) {
    if (!lane) return;
    var e = o.elapsed, b = o.best;
    if (lane.live) {
      if (b && e != null) {
        var d = e - b;
        lane.live.hidden = false;
        var txt = sgn(d, d > -10 && d < 10 ? 2 : 1);
        if (lane.live._t !== txt) { lane.live._t = txt; lane.live.textContent = txt; }
        lane.live.classList.toggle("over", d > 0);
      } else lane.live.hidden = true;
    }
    if (lane.prog) {
      var f = b && e != null ? e / b : 0;
      lane.prog.firstChild.style.width = Math.min(1, f * 0.8) * 100 + "%";
      lane.prog.classList.toggle("over", f > 1);
      lane.prog.classList.toggle("ref", !!b);
    }
    if (lane.spark && o.det) spark(lane, o.det);
  }
  function spark(lane, det) {
    var now = performance.now(), h = lane._h || (lane._h = []);
    h.push([now, det.above()]);
    while (h.length && h[0][0] < now - SPARK_S * 1000) h.shift();
    var c = lane.spark;
    if (!c.offsetParent) return;   // caché (grand chrono, paysage)
    var dpr = window.devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    var g = c.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    var cs = getComputedStyle(document.documentElement);
    var top = Math.max(det.enterDb * 1.6, 12, Math.max.apply(null, h.map(function (p) { return p[1]; })) * 1.1);
    var x = function (t) { return W - (now - t) / (SPARK_S * 1000) * W; };
    var y = function (v) { return H - 3 - Math.max(0, v) / top * (H - 6); };
    // seuils
    g.setLineDash([5, 4]); g.lineWidth = 1.2;
    g.strokeStyle = cs.getPropertyValue("--warn").trim() || "#ffb547";
    g.beginPath(); g.moveTo(0, y(det.enterDb)); g.lineTo(W, y(det.enterDb)); g.stroke();
    g.strokeStyle = cs.getPropertyValue("--muted").trim() || "#888";
    g.beginPath(); g.moveTo(0, y(det.exitDb)); g.lineTo(W, y(det.exitDb)); g.stroke();
    g.setLineDash([]);
    // passages comptés
    (marks[lane.idx] || []).forEach(function (t) {
      if (t < now - SPARK_S * 1000) return;
      g.strokeStyle = cs.getPropertyValue("--gold").trim() || "#ffc531"; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x(t), 2); g.lineTo(x(t), H - 2); g.stroke();
    });
    if (h.length < 2) return;
    var col = lane.color || cs.getPropertyValue("--accent").trim();
    g.beginPath();
    h.forEach(function (p, k) { if (k) g.lineTo(x(p[0]), y(p[1])); else g.moveTo(x(p[0]), y(p[1])); });
    g.lineWidth = 2; g.strokeStyle = col; g.lineJoin = "round"; g.stroke();
    g.lineTo(x(h[h.length - 1][0]), H); g.lineTo(x(h[0][0]), H); g.closePath();
    g.globalAlpha = 0.18; g.fillStyle = col; g.fill(); g.globalAlpha = 1;
  }

  // ---- cartes de tours et mini graphique ------------------------------------------------------
  function lapCard(t, k, s, isNew, start) {
    if (start) return '<div class="c5x-lc' + (isNew ? " new" : "") + '"><span>' + L("Tour ", "Lap ") + (k + 1) + "</span><b>" + fmt(t) + "</b><i style=\"color:var(--muted)\">" + L("départ", "start") + "</i></div>";   // du GO à la gate : hors record
    var cls = "c5x-lc" + (t === s.best ? " best" : t === s.worst && s.n >= 3 ? " slow" : "") + (isNew ? " new" : "");
    var d = t === s.best ? "★ " + L("record", "best") : sgn(r2(t) - r2(s.best));
    return '<div class="' + cls + '"><span>' + L("Tour ", "Lap ") + (k + 1) + "</span><b>" + fmt(t) + "</b><i>" + d + "</i></div>";
  }
  function consec(list, n) {
    n = n || 3; var best = null;
    for (var k = 0; k + n <= list.length; k++) { var sum = 0; for (var j = k; j < k + n; j++) sum += list[j]; if (best === null || sum < best) best = sum; }
    return best;
  }
  function modeName(d) {
    var min = d.timeMin || 3;
    switch (d.mode) {
      case "race": return L("Course · ", "Race · ") + d.lapsToWin + L(" tours", " laps");
      case "timed": return L("Max de tours · ", "Most laps · ") + min + " min";
      case "bestlap": return L("Meilleur tour · ", "Best lap · ") + min + " min";
      case "consec3": return L("3 consécutifs · ", "3 in a row · ") + min + " min";
      default: return L("Entraînement", "Practice");
    }
  }
  function laps(lane, list, mode, goLap) {
    if (!lane) return;
    if (mode === "consec3") {   // l'écart est remplacé par les 3 meilleurs tours consécutifs
      var cs = lane.el.querySelector(".c5x-delta"), c3 = consec(list);
      if (cs) { cs.firstChild.textContent = L("3 consécutifs ", "3 in a row "); cs.querySelector("b").textContent = c3 === null ? "–" : fmt(c3); cs.querySelector("b").className = ""; }
    }
    var rec = goLap ? list.slice(1) : list, s = stats(rec); s.n = rec.length;
    var html = "";
    for (var k = list.length - 1; k >= Math.max(0, list.length - 12); k--) html += lapCard(list[k], k, s, k === list.length - 1, goLap && k === 0);
    lane.recent.innerHTML = html;
    lane.recent.scrollLeft = 0;
    if (lane.bars) lane.bars.innerHTML = rec.length >= 2 ? barsSvg(rec.slice(-24), s, 46) : "";
  }
  function barsSvg(list, s, H, opts) {
    opts = opts || {};
    var W = 400, n = list.length, gap = n > 16 ? 2 : 4, bw = Math.min(H * 0.9, 36, (W - gap * (n - 1)) / n), used = n * bw + gap * (n - 1);
    var lo = s.best * 0.9, hi = s.worst, span = Math.max(0.01, hi - lo);
    var out = '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" role="img" aria-label="' + L("Temps des tours", "Lap times") + '">';
    var ya = H - (s.avg - lo) / span * (H - 4);
    list.forEach(function (t, k) {
      var h = Math.max(3, (t - lo) / span * (H - 4));
      var fill = t === s.best ? "var(--gold,var(--warn))" : "var(--accent)";
      var op = t === s.best ? 1 : t === s.worst && n >= 3 ? 0.35 : 0.7;
      out += '<rect x="' + (k * (bw + gap)).toFixed(1) + '" y="' + (H - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2" fill="' + fill + '" opacity="' + op + '"/>';
    });
    if (opts.avgLine !== false) out += '<line x1="0" x2="' + used.toFixed(1) + '" y1="' + ya.toFixed(1) + '" y2="' + ya.toFixed(1) + '" stroke="var(--text)" stroke-width="1" stroke-dasharray="4 4" opacity=".5" vector-effect="non-scaling-stroke"/>';
    return out + "</svg>";
  }

  // ---- passage : flash, vibration, bandeau record -----------------------------------------
  var bannerT = null;
  function fx() {
    var el = $("c5xFlashFx");
    if (!el) { el = document.createElement("div"); el.id = "c5xFlashFx"; document.body.appendChild(el); }
    return el;
  }
  function pass(o) {
    (marks[o.i] = marks[o.i] || []).push(performance.now());
    if (marks[o.i].length > 20) marks[o.i].shift();
    var gold = o.newBest;
    var col = gold ? "var(--gold,var(--warn))" : o.color || "var(--accent)";
    var el = fx();
    el.style.background = "radial-gradient(circle at 50% 40%, color-mix(in srgb," + col + " 70%,transparent) 0%, color-mix(in srgb," + col + " 35%,transparent) 60%, transparent 100%)";
    el.classList.remove("on"); void el.offsetWidth; el.classList.add("on");
    vibrate(gold ? [70, 60, 70, 60, 200] : o.kind === "lap" ? [70] : [40]);
    if (gold) {
      var b = $("c5xBanner");
      if (!b) { b = document.createElement("div"); b.id = "c5xBanner"; b.setAttribute("role", "status"); document.body.appendChild(b); }
      b.innerHTML = '<div class="k">★ ' + L("Meilleur tour", "Best lap") + (o.name ? " · " + esc(o.name) : "") + "</div>" +
        '<div class="t">' + fmt(o.lapS) + '</div><div class="d">' + sgn(r2(o.lapS) - r2(o.prevBest)) + " s</div>";
      b.classList.remove("on"); void b.offsetWidth; b.classList.add("on");
      clearTimeout(bannerT);
      bannerT = setTimeout(function () { b.classList.remove("on"); }, 2600);
    }
  }

  // ---- départ façon F1 ----------------------------------------------------------------------
  // 5 feux qui s'allument un par un (1 s), puis s'éteignent tous après un délai
  // aléatoire : c'est le départ. Renvoie true au départ, false si la session est arrêtée.
  var lightsSeq = 0;
  async function lights(box, o) {
    var me = ++lightsSeq, alive = function () { return me === lightsSeq && o.running(); };
    var pods = "";
    for (var k = 0; k < 5; k++) pods += '<div class="c5x-pod"><i></i><i></i></div>';
    box.className = "c5x-f1";
    box.innerHTML = '<div class="c5x-gantry">' + pods + '</div><div class="c5x-f1txt">' + L("Prêt", "Ready") + "</div>";
    box.dataset.osd = "[     ]";
    box.hidden = false;
    var txt = box.querySelector(".c5x-f1txt"), el = box.querySelectorAll(".c5x-pod");
    var stop = function () { if (me === lightsSeq) { box.hidden = true; box.className = ""; delete box.dataset.osd; } return false; };
    o.say("Ready");
    await wait(1300);
    for (k = 0; k < 5; k++) {
      if (!alive()) return stop();
      el[k].classList.add("on");
      box.dataset.osd = "[" + "#####".slice(0, k + 1) + "     ".slice(k + 1) + "]";
      txt.textContent = String(k + 1);
      o.beep(520, 160, 0.18);
      vibrate([30]);
      await wait(1000);
    }
    txt.textContent = "";
    await wait(400 + Math.random() * 1600);   // délai aléatoire avant l'extinction
    if (!alive()) return stop();
    if (o.hold && !(await o.hold())) return stop();   // aucune mesure du récepteur : pas de GO (AN-13)
    if (!alive()) return stop();
    el.forEach(function (p) { p.classList.remove("on"); });
    o.go();
    box.classList.add("go");
    box.dataset.osd = "GO";
    txt.textContent = "GO";
    o.beep(1320, 500, 0.25);
    vibrate([180]);
    o.say("Go", { now: true });
    setTimeout(function () { if (me === lightsSeq) { box.hidden = true; box.className = ""; delete box.dataset.osd; } }, 800);
    return true;
  }

  // ---- résumé de fin de session ---------------------------------------------------------------
  var lastRes = null;
  function results(card, data) {
    lastRes = data;
    var race = data.mode && data.mode !== "practice";
    var html = "<h2>" + (race ? L("Résultats de la course", "Race results") : L("Résumé de la session", "Session summary")) + "</h2>" +
      '<p class="muted" style="margin:-4px 0 4px">' + esc(modeName(data)) + "</p>";
    data.pilots.forEach(function (p, place) {
      var rec = p.goLap ? p.laps.slice(1) : p.laps, s = stats(rec); s.n = rec.length;   // tour du départ hors record et moyennes
      html += '<div class="c5x-res"><div class="c5x-res-h">' + (race ? '<span class="place">' + (place + 1) + ".</span>" : "") +
        '<b style="color:' + p.color + '">' + esc(p.name) + '</b><span class="muted">' + esc(p.ch) + (p.droneName ? " · " + esc(p.droneName) : "") +
        " · " + p.laps.length + " " + L(p.laps.length > 1 ? "tours" : "tour", p.laps.length === 1 ? "lap" : "laps") + "</span></div>";
      if (!p.laps.length) { html += '<p class="muted">' + L("Aucun tour.", "No laps.") + "</p></div>"; return; }
      var c3 = consec(rec);
      var tile = function (cls, k, v) { return "<div" + (cls ? ' class="' + cls + '"' : "") + "><span>" + k + "</span><b>" + v + "</b></div>"; };
      var tBest = tile(data.mode === "consec3" || data.mode === "timed" ? "" : "gold", "★ " + L("Meilleur tour", "Best lap"), s.best === null ? "–" : fmt(s.best) + "<small>s</small>");
      var tC3 = tile(data.mode === "consec3" ? "gold" : "", L("3 consécutifs", "3 in a row"), c3 === null ? "–" : fmt(c3) + "<small>s</small>");
      var tLaps = tile(data.mode === "timed" ? "gold" : "", L("Tours", "Laps"), String(p.laps.length));
      var tAvg = tile("", L("Moyenne", "Average"), s.avg === null ? "–" : fmt(s.avg) + "<small>s</small>");
      var tReg = tile("", L("Régularité", "Consistency"), s.sd == null ? "–" : "±" + s.sd.toFixed(2) + "<small>s</small>");
      var tTot = tile("", L("Temps total", "Total time"), p.total != null ? fmt(p.total) + "<small>s</small>" : "–");
      var tiles = data.mode === "consec3" ? [tC3, tBest, tAvg, tLaps]
        : data.mode === "timed" ? [tLaps, tBest, tAvg, tC3]
        : data.mode === "race" ? [tBest, tTot, tAvg, tReg]
        : [tBest, tAvg, tReg, p.laps.length >= 3 ? tC3 : tLaps];
      html += '<div class="c5x-rt">' + tiles.join("") + "</div>";
      if (rec.length >= 2) html += '<div class="c5x-rchart">' + barsSvg(rec.slice(-40), s, 90) + "</div>";
      html += '<div class="c5x-rgrid">' + p.laps.map(function (t, k) { return lapCard(t, k, s, false, p.goLap && k === 0); }).join("") + "</div></div>";
    });
    var any = data.pilots.some(function (p) { return p.laps.length; });
    if (any) html += '<button class="c5x-share" id="c5xShare"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-4px;margin-right:8px"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>' + L("Partager le résumé en image", "Share the summary as an image") + "</button>";
    card.innerHTML = html;
    var sh = $("c5xShare");
    if (sh) sh.onclick = function () { shareImage(lastRes); };
  }

  var FONT = { competition: "Chakra Petch", neon: "Chakra Petch", osd: "Barlow Condensed", soleil: "Archivo", oled: "Orbitron", classique: "IBM Plex Sans" };
  var BODY = { competition: "Inter", neon: "Inter", osd: "Share Tech Mono", soleil: "Space Grotesk", oled: "Rajdhani", classique: "IBM Plex Sans" };
  async function shareImage(data) {
    if (!data) return;
    var theme = document.documentElement.dataset.theme || "neon";
    var cs = getComputedStyle(document.documentElement);
    var v = function (k, d) { return cs.getPropertyValue(k).trim() || d; };
    var C = { bg: v("--bg", "#07080a"), panel: v("--panel2", "#171b20"), line: v("--line2", "#2a3139"), text: v("--text", "#eef1f3"),
              muted: v("--muted", "#8d959e"), accent: v("--accent", "#3dff8f"), gold: v("--gold", "#ffc531") };
    var F = FONT[theme] || "sans-serif", B = BODY[theme] || "sans-serif";
    try { await Promise.all(["700 40px \"" + F + "\"", "800 40px \"" + F + "\"", "600 40px \"" + B + "\"", "700 40px \"" + B + "\""].map(function (f) { return document.fonts.load(f); })); } catch (e) {}
    var ps = data.pilots.filter(function (p) { return p.laps.length; }).slice(0, 4);
    var W = 1080, rowH = ps.length > 2 ? 380 : ps.length === 2 ? 470 : 720, H = 230 + rowH * ps.length + 90;
    var c = document.createElement("canvas"); c.width = W; c.height = H;
    var g = c.getContext("2d");
    var font = function (w, px, fam) { g.font = w + " " + px + 'px "' + fam + '", sans-serif'; };
    var rr = function (x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
    g.fillStyle = C.accent; g.fillRect(0, 0, W, 12);
    // en-tête
    g.fillStyle = C.text; font("800", 64, F); g.textBaseline = "alphabetic";
    g.fillText("CHRONO FPV", 64, 120);
    g.fillStyle = C.muted; font("600", 34, B);
    var when = new Intl.DateTimeFormat(EN() ? "en-GB" : "fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(data.date));
    var mode = modeName(data);
    g.fillText(when.charAt(0).toUpperCase() + when.slice(1) + "  ·  " + mode, 64, 176);
    var y0 = 230;
    ps.forEach(function (p, idx) {
      var rec = p.goLap ? p.laps.slice(1) : p.laps, s = stats(rec), y = y0 + idx * rowH, compact = ps.length > 1;
      g.fillStyle = C.panel; rr(48, y, W - 96, rowH - 30, 28); g.fill();
      g.strokeStyle = C.line; g.lineWidth = 2; g.stroke();
      g.fillStyle = p.color; g.fillRect(48, y + 28, 8, 64);
      g.fillStyle = C.text; font("700", 46, B);
      var head = (data.mode && data.mode !== "practice" ? (idx + 1) + ". " : "") + p.name;
      g.fillText(head, 84, y + 76);
      g.fillStyle = C.muted; font("600", 30, B);
      g.fillText(p.ch + (p.droneName ? " · " + p.droneName : "") + " · " + p.laps.length + " " + L(p.laps.length > 1 ? "tours" : "tour", p.laps.length === 1 ? "lap" : "laps"), 84, y + 120);
      // meilleur tour, en grand
      // valeur principale selon le mode : meilleur tour, 3 consécutifs ou nombre de tours
      var c3 = consec(rec);
      var head2 = data.mode === "consec3" ? [L("3 CONSÉCUTIFS", "3 IN A ROW"), c3 === null ? "–" : fmt(c3)]
        : data.mode === "timed" ? [L("TOURS", "LAPS"), String(p.laps.length)] : [L("MEILLEUR TOUR", "BEST LAP"), fmt(s.best)];
      g.fillStyle = C.gold; font("700", 28, B); g.fillText("★ " + head2[0], 84, y + (compact ? 178 : 200));
      font("800", compact ? 96 : 150, F); g.fillText(head2[1], 80, y + (compact ? 268 : 340));
      // statistiques à droite
      var sx = compact ? 620 : 84, sy = compact ? y + 160 : y + 400;
      var side = data.mode === "consec3" || data.mode === "timed"
        ? [[L("MEILLEUR TOUR", "BEST LAP"), fmt(s.best)], [L("MOYENNE", "AVERAGE"), fmt(s.avg)],
           data.mode === "timed" ? [L("3 CONSÉCUTIFS", "3 IN A ROW"), c3 === null ? "–" : fmt(c3)] : [L("TOURS", "LAPS"), String(p.laps.length)]]
        : [[L("MOYENNE", "AVERAGE"), fmt(s.avg)], [L("RÉGULARITÉ", "CONSISTENCY"), s.sd == null ? "–" : "±" + s.sd.toFixed(2)],
           [p.total != null ? L("TOTAL", "TOTAL") : L("TOURS", "LAPS"), p.total != null ? fmt(p.total) : String(p.laps.length)]];
      side.forEach(function (kv, k) {
        var x = compact ? sx : sx + k * 300, yy = compact ? sy + k * 62 : sy;
        g.fillStyle = C.muted; font("700", compact ? 22 : 26, B); g.fillText(kv[0], x, yy);
        g.fillStyle = C.text; font("700", compact ? 36 : 54, F); g.fillText(kv[1], x, yy + (compact ? 36 : 60));
      });
      // barres des tours
      var bx = 84, bw = W - 168, by = y + rowH - (compact ? 74 : 200), bh = compact ? 30 : 150;
      if (!compact || ps.length <= 2) {
        if (compact) { by = y + rowH - 80; bh = 34; }
        var list = rec.slice(-40), n = list.length, gap = n > 20 ? 4 : 8, w = Math.min(64, (bw - gap * (n - 1)) / n);
        var lo = s.best * 0.9, span = Math.max(0.01, s.worst - lo);
        list.forEach(function (t, k) {
          var h = Math.max(4, (t - lo) / span * bh);
          g.globalAlpha = t === s.best ? 1 : t === s.worst && n >= 3 ? 0.35 : 0.75;
          g.fillStyle = t === s.best ? C.gold : C.accent;
          rr(bx + k * (w + gap), by + bh - h, w, h, Math.min(6, w / 2)); g.fill();
        });
        g.globalAlpha = 1;
      }
    });
    g.fillStyle = C.muted; font("600", 26, B);
    g.fillText("FPVGate C5MK · Chrono FPV", 64, H - 50);
    var data64 = c.toDataURL("image/png");
    var name = "chrono-fpv-" + new Date(data.date).toISOString().slice(0, 16).replace(/[:T]/g, "-") + ".png";
    if (N && N.shareImage) { try { N.shareImage(data64.split(",")[1], name); return; } catch (e) {} }
    var a = document.createElement("a"); a.href = data64; a.download = name; a.click();
  }

  // ---- pastille d'état (en-tête) ----------------------------------------------------------------
  function pill() {
    var dot = $("dot"), txt = $("connText");
    if (!dot || !txt || $("c5xPill")) return;
    var p = document.createElement("span");
    p.className = "c5x-pill"; p.id = "c5xPill";
    dot.parentNode.insertBefore(p, dot);
    p.appendChild(dot); p.appendChild(txt);
    p.insertAdjacentHTML("beforeend", '<span class="sep" hidden></span><span class="grp"><span class="sig" hidden aria-label="Signal"><i></i><i></i><i></i><i></i></span><span class="ant" hidden></span></span><span class="sep2" hidden></span><span class="bq" hidden role="button" tabindex="0"><i></i>BT</span>');
    var sig = p.querySelector(".sig"), ant = p.querySelector(".ant"), sep = p.querySelector(".sep"), bq = p.querySelector(".bq"), sep2 = p.querySelector(".sep2");
    // Voyant de la liaison Bluetooth (Bluetooth seulement) : vert excellente, vert clair bonne, jaune moyenne, orange faible, rouge mauvaise.
    var bqGo = function () { if (window.C5X && C5X.linkToast) C5X.linkToast(); };
    bq.addEventListener("click", bqGo);
    bq.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); bqGo(); } });
    // Niveau de réception et antenne : une zone cliquable qui mène directement au choix de l'antenne.
    var goAnt = function () { if (p.classList.contains("live") && window.C5X && C5X.goAntenna) C5X.goAntenna(); };
    [sig, ant].forEach(function (el) {
      el.setAttribute("role", "button"); el.tabIndex = 0;
      el.addEventListener("click", goAnt);
      el.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); goAnt(); } });
    });
    sig.setAttribute("aria-label", L("Signal · antenne", "Signal · antenna"));
    setInterval(function () {
      var h = window.C5X && C5X.hooksRef ? C5X.hooksRef() : {};
      var con = !!(h.c5Connected && h.c5Connected());
      var lv = 0, hot = false;
      if (con && h.sig) {
        (h.sig() || []).forEach(function (q) {
          if (!q || !q.enter) return;
          var r = q.above / q.enter;
          lv = Math.max(lv, r >= 1 ? 4 : r >= 0.66 ? 3 : r >= 0.33 ? 2 : r >= 0.1 ? 1 : 0);
          if (r >= 1) hot = true;
        });
      }
      sig.hidden = sep.hidden = !con;
      var q = con && window.C5X && C5X.linkQuality ? C5X.linkQuality() : null;
      bq.hidden = sep2.hidden = !q;
      if (q) { bq.className = "bq " + (q.lvl === null ? "" : "q" + q.lvl); bq.title = q.text; bq.setAttribute("aria-label", q.text); }
      sig.classList.toggle("hot", hot);
      [].forEach.call(sig.children, function (b, k) { b.classList.toggle("on", k < lv); });
      var a = con && window.C5X && C5X.antState ? C5X.antState() : null;
      ant.hidden = !(a === "int" || a === "ext" || a === "old");
      ant.textContent = a === "ext" ? "IPEX" : L("INT", "INT");
      ant.classList.toggle("ext", a === "ext");
      ant.title = a === "ext" ? L("Antenne externe (IPEX)", "External antenna (IPEX)") : L("Antenne intégrée", "Built-in antenna");
      p.classList.toggle("live", con);
    }, 250);
  }

  // ---- plein écran immersif pendant la session ------------------------------------------------
  var imm = false;
  function syncImmersive() {
    var on = document.body.classList.contains("c5x-running") && pref("immersive", true) !== false;
    if (on === imm) return;
    imm = on;
    if (N && N.setImmersive) try { N.setImmersive(on); } catch (e) {}
  }

  document.addEventListener("DOMContentLoaded", function () {
    pill();
    new MutationObserver(syncImmersive).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  });

  window.C5X = window.C5X || {};
  window.C5X.hud = { clock: clock, tick: tick, laps: laps, pass: pass, lights: lights, results: results, share: function () { shareImage(lastRes); }, syncImmersive: syncImmersive };
})();
