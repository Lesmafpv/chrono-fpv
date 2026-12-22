/* Chrono FPV — écrans de la calibration en vol (calcul : c5-flycal.js). La page donne les pilotes, le signal et reçoit le résultat.
 * C5FlyUI.open(ctx) : ctx = { pilots: [{ name, gate }], pilot, box, step, say(fr, en), beep(hz, ms), connected(), Detector, floor: détecteur neuf,
 *   note(i) -> texte ou "", nextGate() -> nom, onApply(i, résultat, nom), onClose() } ; rend { feed(i, db, mesure), close() }.
 */
(function (root) {
  "use strict";
  function L(fr, en) { return root.C5LANG === "en" ? en : fr; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function n1(v) { var t = (Math.round(v * 10) / 10).toFixed(1); return root.C5LANG === "en" ? t : t.replace(".", ","); }
  function n0(v) { return String(Math.round(v)); }
  function $(id) { return document.getElementById(id); }
  var DEF_PASSES = 6, MIN_PASSES = 4, MAX_PASSES = 60, MIN_REC_S = 8;

  // Schéma vu de dessus : le circuit passe dans la gate, puis revient à côté.
  function scheme() {
    var path = "M60 92 H150 C196 92 206 40 164 36 H70 C24 36 16 60 34 74 C44 82 50 62 88 62 H142 C172 62 176 118 142 122 H56 C20 122 20 92 60 92 Z";
    return '<svg class="c5f-map" viewBox="0 26 220 114" role="img" aria-label="' + L("Circuit vu de dessus : il passe dans la gate, puis tout près d'elle.", "Track seen from above: it goes through the gate, then close to it.") + '">' +
      '<path d="' + path + '" fill="none" stroke="var(--line2)" stroke-width="3" stroke-dasharray="5 5"/>' +
      '<line x1="100" y1="78" x2="100" y2="106" stroke="var(--ok)" stroke-width="6" stroke-linecap="round"/>' +
      '<rect x="94" y="88" width="12" height="8" rx="2" fill="var(--panel2)" stroke="var(--text)" stroke-width="1.5"/>' +
      '<text x="100" y="135" text-anchor="middle" font-size="10" fill="var(--ok)">' + L("ta gate, récepteur dessous", "your gate, receiver below") + "</text>" +
      '<circle cx="100" cy="62" r="6" fill="none" stroke="var(--warn)" stroke-width="2"/><text x="100" y="52" text-anchor="middle" font-size="10" fill="var(--warn)">' + L("passe tout près", "passes close by") + "</text>" +
      '<circle class="c5f-dot" r="5" fill="var(--accent)"><animateMotion dur="6s" repeatCount="indefinite" path="' + path + '"/></circle></svg>';
  }

  // Courbe du vol : gate en vert (numérotée), autres bosses en orange.
  function draw(cv, tr, res) {
    if (!cv || !tr.t.length) return;
    var W = cv.clientWidth || 320, H = 150, dpr = root.devicePixelRatio || 1; cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + "px";
    var g = cv.getContext("2d"), css = getComputedStyle(document.documentElement), col = function (n, d) { return (css.getPropertyValue(n) || "").trim() || d; };
    g.scale(dpr, dpr); g.clearRect(0, 0, W, H);
    var t0 = tr.t[0], t1 = tr.t[tr.t.length - 1], hi = [], lo = [], mx = -1e9, mn = 1e9, i, x, v;
    for (i = 0; i < tr.t.length; i++) { x = Math.min(W - 1, Math.floor((tr.t[i] - t0) / (t1 - t0 || 1) * W)); v = tr.v[i]; if (hi[x] === undefined || v > hi[x]) hi[x] = v; if (lo[x] === undefined || v < lo[x]) lo[x] = v; if (v > mx) mx = v; if (v < mn) mn = v; }
    var top = 24, Y = function (d) { return top + (mx - d) / Math.max(6, mx - mn) * (H - top - 6); }, X = function (t) { return (t - t0) / (t1 - t0 || 1) * W; };
    g.strokeStyle = col("--accent", "#39f"); g.globalAlpha = 0.9; g.lineWidth = 1.2; g.beginPath();
    for (x = 0; x < W; x++) if (hi[x] !== undefined) { g.moveTo(x + 0.5, Y(hi[x])); g.lineTo(x + 0.5, Y(lo[x]) + 0.6); }
    g.stroke(); g.globalAlpha = 1;
    var lvl = function (t) { var b = -1e9, k = Math.floor(X(t)); for (var q = k - 6; q <= k + 6; q++) if (hi[q] !== undefined && hi[q] > b) b = hi[q]; return Y(b); };
    if (!res) return;
    g.font = "700 11px sans-serif"; g.textAlign = "center";
    res.bumps.forEach(function (p) { if (p.gate || p.peakDb < res.gate - 14) return; g.strokeStyle = col("--warn", "#fa0"); g.lineWidth = 2; g.beginPath(); g.arc(X(p.t), lvl(p.t) - 6, 4, 0, 7); g.stroke(); });
    res.passes.forEach(function (p, k) { var px = Math.max(8, Math.min(W - 8, X(p.t))), py = lvl(p.t); g.fillStyle = col("--ok", "#3c7"); g.beginPath(); g.arc(px, py - 8, 8, 0, 7); g.fill(); g.fillStyle = col("--bg", "#000"); g.fillText(String(k + 1), px, py - 4); });
  }

  // Le verdict et ses conseils, à partir du résultat de l'analyse.
  function verdict(r) {
    var side = r.side ? Math.round(r.side.u * 100) : 0, tips = [];
    var place = L("Rapproche le récepteur du passage, blinde le côté qui regarde l'autre branche du circuit, puis recommence.", "Move the receiver closer to the pass, shield the side facing the other part of the track, then start again.");
    if (r.clip > 0.02) tips.push(L("Le récepteur sature près de la gate : baisse la puissance du VTX ou éloigne-le un peu, la gate se détachera mieux.", "The receiver saturates near the gate: lower the VTX power or move it back a little, the gate will stand out more."));
    if (r.level === "good") return { c: "ok", t: L("Gate bien reconnue", "Gate clearly recognised"), d: r.side
      ? L("L'autre endroit le plus fort du circuit est " + n0(r.gapDb) + " dB en dessous de la gate.", "The next strongest spot on the track is " + n0(r.gapDb) + " dB below the gate.")
      : L("Aucun autre endroit du circuit ne ressemble à ta gate.", "No other spot on the track looks like your gate."), tips: tips };
    if (r.side) tips.push(place);
    if (r.irr > 0.25) tips.push(L("Tes tours étaient assez irréguliers : refais-la à un rythme plus constant si le résultat ne te convient pas.", "Your laps were rather uneven: do it again at a steadier pace if the result doesn't suit you."));
    var near = r.side ? L("Un autre endroit du circuit (vers " + side + " % du tour) arrive à " + n0(Math.max(0, r.gapDb)) + " dB de la gate.", "Another spot on the track (around " + side + "% of the lap) gets within " + n0(Math.max(0, r.gapDb)) + " dB of the gate.") : L("Les passages ne se détachent pas tous nettement.", "Not every pass stands out clearly.");
    if (r.level === "fair") return { c: "mid", t: L("Gate reconnue, marge moyenne", "Gate recognised, medium margin"), d: near + " " + L("L'appli a appris à l'ignorer, mais une erreur reste possible.", "The app has learned to ignore it, but a mistake is still possible."), tips: tips };
    return { c: "bad", t: L("Gate difficile à distinguer", "Gate hard to tell apart"), d: near + " " + L("Il y aura sûrement des faux tours ou des passages manqués.", "Expect false laps or missed passes."), tips: tips };
  }
  function failText(r, want) {
    if (r.code === "short") return L("Enregistrement trop court : il n'y a pas assez de signal à analyser.", "Recording too short: there isn't enough signal to analyse.");
    if (r.code === "nosignal") return L("Aucun passage net dans ce vol. Vérifie le canal du pilote, la puissance du VTX (pas de pit mode) et la place du récepteur.", "No clear pass in this flight. Check the pilot's channel, the VTX power (no pit mode) and where the receiver sits.");
    return L("Je ne retrouve pas " + want + " passages réguliers dans ce vol. Vérifie le nombre, ou recommence en enchaînant les tours sans t'arrêter.", "I can't find " + want + " regular passes in this flight. Check the number, or start again, flying the laps without stopping.");
  }

  function open(ctx) {
    var F = root.C5FlyCal, S = { step: "intro", i: ctx.pilot || 0, rec: null, tr: null, res: null, n: DEF_PASSES, last: null, live: [], lastAt: 0, t0: 0, timer: null, lock: null };
    var box = ctx.box;
    function stopTimer() { if (S.timer) { clearInterval(S.timer); S.timer = null; } }
    function unlock() { try { if (S.lock) S.lock.release(); } catch (e) {} S.lock = null; }
    function close() { stopTimer(); unlock(); S.step = "closed"; root.document.body.classList.remove("calib-run"); ctx.onClose(); }
    function liveDb() { if (performance.now() - S.lastAt > 1500 || !S.live.length) return null; var a = S.live.slice().sort(function (x, y) { return x - y; }); return a[a.length >> 1]; }
    function liveTick() {
      var v = liveDb(), e = $("c5fLive"), b = $("c5fBar");
      if (e) e.textContent = v === null ? L("aucune mesure : vérifie le canal du pilote", "no reading: check the pilot's channel") : n0(v) + " dB";
      if (b) b.style.width = v === null ? "0" : Math.max(2, Math.min(100, (v + 95) * 1.5)) + "%";
    }
    function meter() { return '<div class="c5f-live"><span>' + L("Signal de ton drone", "Your quad's signal") + '</span><b id="c5fLive">–</b></div><div class="calib-bar"><i id="c5fBar"></i></div>'; }

    function intro() {
      stopTimer(); unlock(); S.step = "intro"; S.rec = null; S.res = null; ctx.step.textContent = ""; root.document.body.classList.remove("calib-run");
      var who = ctx.pilots.length > 1 ? '<div class="card"><h2>' + L("Quel pilote ?", "Which pilot?") + '</h2><div class="seg" id="calPilot">' + ctx.pilots.map(function (p, i) { return '<button data-i="' + i + '" class="' + (i === S.i ? "on" : "") + '">' + esc(p.name) + "</button>"; }).join("") + "</div></div>" : "";
      box.innerHTML = '<div class="card">' + scheme() + '<p style="margin-top:10px">' + L("Fais quelques tours normaux : l'appli apprend à reconnaître ta gate, et à ignorer les endroits du circuit qui lui ressemblent.", "Fly a few normal laps: the app learns to recognise your gate, and to ignore the spots on the track that look like it.") + "</p>" +
        '<ol class="c5f-steps"><li>' + L("Pose le récepteur à sa place définitive, avec son blindage si tu en as un.", "Put the receiver in its final place, with its shield if you have one.") + "</li><li>" +
        L("Allume un seul drone, VTX à la puissance de course (pas de pit mode), quelques secondes avant de décoller.", "Power a single quad, VTX at race power (no pit mode), a few seconds before take-off.") + "</li><li>" +
        L("Décolle et pose-toi loin de la gate, à 2 m ou plus si tu peux.", "Take off and land away from the gate, 2 m or more if you can.") + "</li><li>" +
        L("Fais <b>5 tours</b> de tout le circuit, à ton rythme : tu passes donc <b>6 fois</b> dans la gate. Compte tes passages.", "Fly <b>5 laps</b> of the whole track at your own pace: you go through the gate <b>6 times</b>. Count your passes.") + "</li></ol></div>" +
        who + '<div class="card">' + meter() + "</div>" +
        '<button class="primary big" id="calGo">' + L("Commencer l'enregistrement", "Start recording") + '</button><button id="calCancel">' + L("Annuler", "Cancel") + "</button>";
      var seg = $("calPilot"); if (seg) seg.onclick = function (e) { var b = e.target.closest("button"); if (b) { S.i = +b.dataset.i; S.live = []; intro(); } };
      $("calGo").onclick = record; $("calCancel").onclick = close;
      S.timer = setInterval(liveTick, 200);
    }

    function record() {
      if (liveDb() === null) { var e = $("c5fLive"); if (e) { e.classList.remove("c5f-shake"); void e.offsetWidth; e.classList.add("c5f-shake"); } return; }
      stopTimer(); S.step = "rec"; S.rec = new F.Recorder(); S.t0 = performance.now(); S.res = null;
      ctx.step.textContent = L("vol", "flight"); root.document.body.classList.add("calib-run"); ctx.beep(880, 140);
      ctx.say("Enregistrement. Fais cinq tours, puis pose-toi.", "Recording. Fly five laps, then land.");
      try { var w = navigator.wakeLock && navigator.wakeLock.request("screen"); if (w && w.then) w.then(function (l) { if (S.step === "rec") S.lock = l; else l.release(); }, function () {}); } catch (e2) {}
      box.innerHTML = '<div class="card"><p class="c5f-rec"><i></i>' + L("Enregistrement en cours", "Recording") + '</p><div class="calib-level" id="c5fTime">0:00</div>' +
        '<p style="text-align:center;margin:8px 0 0">' + L("Fais <b>5 tours</b> normaux (6 passages dans la gate), puis pose-toi.", "Fly <b>5 normal laps</b> (6 passes through the gate), then land.") + '</p><p class="muted" style="text-align:center;margin:4px 0 0">' +
        L("Tu peux en faire plus : retiens le nombre de passages.", "You can fly more: just remember how many passes.") + '</p><canvas id="c5fSpark" class="c5f-cv"></canvas></div><div class="card">' + meter() + '<p class="calib-warn" id="c5fLost" hidden></p></div>' +
        '<button class="primary big" id="calStop">' + L("J'ai fini de voler", "I've finished flying") + '</button><button id="calCancel">' + L("Annuler", "Cancel") + "</button>";
      $("calStop").onclick = finish; $("calCancel").onclick = intro;
      S.timer = setInterval(function () {
        liveTick();
        var s = Math.floor((performance.now() - S.t0) / 1000), e = $("c5fTime"); if (e) e.textContent = Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2);
        var lost = performance.now() - S.lastAt > 3000, w2 = $("c5fLost");
        if (w2) { w2.hidden = !lost; if (lost) w2.textContent = L("Plus de mesures : vérifie la connexion du récepteur.", "No more readings: check the receiver's connection."); }
        var tr = S.rec.trace(), k = Math.max(0, tr.t.length - 5000); draw($("c5fSpark"), { t: tr.t.slice(k), v: tr.v.slice(k) }, null);
        if (s >= F.MAX_S) finish();
      }, 250);
    }

    function finish() {
      if (S.step !== "rec") return;
      if (S.rec.duration() < MIN_REC_S) { var w = $("c5fLost"); if (w) { w.hidden = false; w.textContent = L("Vol trop court : fais au moins 3 tours complets.", "Flight too short: fly at least 3 full laps."); } return; }
      stopTimer(); unlock(); S.tr = S.rec.trace(); ctx.beep(1320, 160); count();
    }

    function count() {
      S.step = "count"; ctx.step.textContent = L("passages", "passes");
      box.innerHTML = '<div class="card" style="text-align:center"><h1>' + L("Combien de fois es-tu passé dans la gate ?", "How many times did you go through the gate?") + '</h1><p class="muted">' + L("Compte tous les passages, le tout premier compris.", "Count every pass, the very first one included.") + "</p>" +
        '<div class="stepper c5f-step"><button id="calMinus" aria-label="' + L("Un passage de moins", "One pass fewer") + '">−</button><output id="calN"></output><button id="calPlus" aria-label="' + L("Un passage de plus", "One pass more") + '">+</button></div><p class="muted" id="calLaps"></p></div>' +
        '<button class="primary big" id="calAnalyse">' + L("Analyser le vol", "Analyse the flight") + '</button><div class="row"><button id="calRedo">' + L("Refaire le vol", "Fly again") + '</button><button id="calCancel">' + L("Annuler", "Cancel") + "</button></div>";
      var up = function () { $("calN").textContent = S.n; $("calLaps").textContent = "= " + (S.n - 1) + L(" tours complets", " full laps"); }; up();
      $("calMinus").onclick = function () { S.n = Math.max(MIN_PASSES, S.n - 1); up(); }; $("calPlus").onclick = function () { S.n = Math.min(MAX_PASSES, S.n + 1); up(); };
      $("calAnalyse").onclick = function () { this.disabled = true; this.textContent = L("Analyse…", "Analysing…"); setTimeout(analyse, 30); };
      $("calRedo").onclick = intro; $("calCancel").onclick = close;
    }

    function analyse() {
      if (S.step === "closed") return;
      try { S.res = F.analyze(ctx.Detector, S.tr, S.n); } catch (e) { console.error(e); S.res = { ok: false, code: "error" }; }
      try {   // les 10 dernières calibrations, pour comprendre un échec plus tard
        var log = JSON.parse(localStorage.getItem("c5x.calLog") || "[]"), r = S.res;
        log.push({ at: Date.now(), kind: "fly", ok: r.ok, code: r.code, pilot: ctx.pilots[S.i].name, n: S.n, alt: r.alt || undefined, level: r.level, gate: r.gate && Math.round(r.gate * 10) / 10, gap: r.gapDb && Math.round(r.gapDb * 10) / 10, T: r.T && Math.round(r.T * 100) / 100, irr: r.irr && Math.round(r.irr * 100) / 100, clip: Math.round((S.tr.clip || 0) * 1000) / 1000, s: Math.round(S.rec.duration()) });
        localStorage.setItem("c5x.calLog", JSON.stringify(log.slice(-10)));
      } catch (e2) {}
      result();
    }

    function result() {
      S.step = "result"; ctx.step.textContent = L("résultat", "result");
      var r = S.res, p = ctx.pilots[S.i], multi = ctx.pilots.length > 1, h = "";
      var foot = '<div class="row"><button id="calCount">' + L("Changer le nombre", "Change the number") + '</button><button id="calRedo">' + L("Refaire le vol", "Fly again") + '</button></div><button class="ghost" id="calSend">' + L("Envoyer le signal du vol (pour analyse)", "Send the flight signal (for analysis)") + '</button><button id="calCancel">' + L("Annuler", "Cancel") + "</button>";
      if (!r.ok) {
        ctx.say("Calibration impossible.", "Calibration failed.");
        h = '<div class="card c5f-v bad"><h1>' + L("Calibration impossible", "Calibration failed") + "</h1><p>" + failText(r, S.n) + "</p>" + (r.alt ? '<button id="calAlt" style="width:100%;margin-top:8px">' + L("Essayer avec " + r.alt + " passages", "Try with " + r.alt + " passes") + "</button>" : "") + '<canvas id="c5fCv" class="c5f-cv"></canvas></div>' + foot;
      } else {
        var v = verdict(r), nt = ctx.note(S.i);
        ctx.say(r.level === "poor" ? "Calibration faite, mais la gate est difficile à distinguer." : "Calibration terminée.", r.level === "poor" ? "Calibration done, but the gate is hard to tell apart." : "Calibration done.");
        h = '<div class="card c5f-v ' + v.c + '" id="c5fVerdict"><h1>' + v.t + "</h1><p>" + v.d + "</p>" + v.tips.map(function (t) { return '<p class="c5f-tip">' + t + "</p>"; }).join("") + "</div>" +
          (r.alt ? '<div class="notice" id="c5fAlt">' + L("Le signal ressemble plutôt à <b>" + r.alt + " passages</b>. Tu en as annoncé " + S.n + ".", "The signal looks more like <b>" + r.alt + " passes</b>. You said " + S.n + ".") + '<button id="calAlt" style="width:100%;margin-top:8px">' + L("Refaire l'analyse avec " + r.alt, "Analyse again with " + r.alt) + "</button></div>" : "") +
          '<div class="card"><h2>' + L("Ton vol", "Your flight") + (multi ? " · " + esc(p.name) : "") + '</h2><canvas id="c5fCv" class="c5f-cv"></canvas><p class="muted c5f-leg"><i class="g"></i>' + L("passages dans la gate", "passes through the gate") + (r.side ? ' <i class="o"></i>' + L("autres endroits, ignorés", "other spots, ignored") : "") + "</p>" +
          '<p class="c5f-laps">' + r.laps.map(function (l, i) { return "<span>" + L("Tour ", "Lap ") + (i + 1) + " <b>" + l.toFixed(2) + "</b></span>"; }).join("") + '</p><p class="muted">' + L("Vérifie que ces tours correspondent à ton vol.", "Check that these laps match your flight.") + "</p></div>" +
          '<div class="card">' + (nt ? '<p class="calib-warn" id="calOthers" style="margin:0 0 10px">' + esc(nt) + "</p>" : "") + '<label style="display:block;color:var(--soft)">' + L("Nom de cette gate", "Name of this gate") + '<input type="text" id="calGateName" maxlength="24" autocomplete="off" placeholder="' + L("ex. Salon RaceGOW", "e.g. Living room RaceGOW") + '" value="' + esc(p.gate || ctx.nextGate()) + '" style="margin-top:6px"></label></div>' +
          '<button class="' + (r.level === "poor" ? "" : "primary ") + 'big" id="calApply">' + (r.level === "poor" ? L("Appliquer quand même", "Apply anyway") : L("Appliquer", "Apply")) + "</button>" + foot;
      }
      box.innerHTML = h;
      draw($("c5fCv"), S.tr, r.ok ? r : null);
      if ($("calAlt")) $("calAlt").onclick = function () { S.n = r.alt; analyse(); };
      if ($("calApply")) $("calApply").onclick = function () { var nm = ($("calGateName").value || "").trim(); stopTimer(); S.step = "closed"; root.document.body.classList.remove("calib-run"); ctx.onApply(S.i, r, nm); };
      $("calCount").onclick = count; $("calRedo").onclick = intro; $("calCancel").onclick = close; $("calSend").onclick = send;
      try { box.parentNode.parentNode.scrollTop = 0; } catch (e) {}
    }

    // Le signal de ce vol dans un fichier, pour vérifier la calibration sur un vrai circuit : aucun nom de pilote dedans.
    function send() {
      var N = root.C5Native || root.C5WebN, tr = S.tr, r = S.res || {}, d = new Date(), z = function (n) { return ("0" + n).slice(-2); };
      var o = { format: "chrono-fpv-vol", v: 1, date: d.toISOString(), passes: S.n, t0: Math.round(tr.t[0] * 1e4) / 1e4, dtMs: tr.t.map(function (t, i) { return i ? Math.round((t - tr.t[i - 1]) * 1e4) / 10 : 0; }), dB10: tr.v.map(function (v) { return Math.round(v * 10); }), clip: tr.clip,
        result: r.ok ? { level: r.level, passes: r.passes.map(function (p) { return [Math.round((p.t - tr.t[0]) * 1000) / 1000, Math.round(p.peakDb * 10) / 10]; }), model: r.model, alt: r.alt } : { code: r.code } };
      var name = "chrono-fpv-vol-" + d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + "-" + z(d.getHours()) + "h" + z(d.getMinutes()) + ".json";
      try { if (N && N.backupShare) N.backupShare(name, JSON.stringify(o)); else if (N && N.saveFile) N.saveFile(name, JSON.stringify(o)); } catch (e) { console.error(e); }
    }

    intro();
    return {
      feed: function (i, db, x) {
        if (i !== S.i || !isFinite(db)) return;
        S.lastAt = performance.now(); S.live.push(db); if (S.live.length > 25) S.live.shift();
        if (S.step === "rec") S.rec.push(x.t, db, !!(x.clips > 0 || x.clip));
      },
      // Le récepteur a redémarré : ses temps repartent de zéro, le vol enregistré n'est plus utilisable.
      clockReset: function () { if (S.step !== "rec") return; intro(); if (root.C5X && root.C5X.say) root.C5X.say(L("Le récepteur a redémarré : recommence l'enregistrement.", "The receiver restarted: start the recording again.")); },
      close: close, state: function () { return { step: S.step, n: S.n, res: S.res, rec: S.rec ? S.rec.t.length : 0 }; },
      back: function () { if (S.step === "rec" || S.step === "count" || S.step === "result") intro(); else close(); },
    };
  }
  root.C5FlyUI = { open: open, draw: draw, verdict: verdict };
})(window);
