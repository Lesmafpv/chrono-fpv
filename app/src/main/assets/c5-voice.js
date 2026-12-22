/* Chrono FPV (appli Android non officielle pour FPVGate C5MK) — commandes vocales (1.1.1).
 *
 * « Chrono pause » (entraînement : changement de batterie), « Chrono go » ou « Chrono reprise »,
 * « Chrono stop » (à dire deux fois). La reconnaissance (Vosk, hors ligne) est faite côté Android
 * (VoiceCommands.kt) ; ce module décide si une phrase entendue est une commande valable MAINTENANT :
 *   - seule une commande qui a un sens dans l'état actuel agit (en vol : pause ou stop ; en pause :
 *     go / reprise ou stop). Une confusion de la reconnaissance (« pause » prise pour « go » en vol)
 *     est donc ignorée : il suffit de répéter ;
 *   - « stop » doit être répété dans les 6 s : une seule erreur n'arrête jamais une session ;
 *   - chaque commande acceptée est confirmée à voix haute.
 * Le chronométrage lui-même ne change pas : pause = les passages sont ignorés et le tour en cours
 * n'est pas compté ; go = le prochain passage démarre un nouveau tour (crochets c5Pause / c5Unpause /
 * c5Stop de timer.html). Licence du projet : CC BY-NC-SA 4.0.
 */
(function (root) {
  "use strict";

  // ---- logique pure (testée sous Node : app/src/test/js/voice.test.mjs) --------------------------
  var STOP_CONFIRM_MS = 6000;
  // Texte reconnu -> commande. Il faut « chrono » juste avant le mot (ordre exact) : « c'est un bon
  // chrono », « stop » seul ou « stop chrono » ne sont jamais des commandes.
  // Modèle anglais : « chrono » n'est pas dans son vocabulaire, il entend « chronos » (même son).
  function parse(text) {
    var m = /(?:^|\s)chronos? (pause|go|reprise|resume|stop|reprendre|restart)(?=\s|$)/.exec(String(text || "").toLowerCase());
    if (!m) return null;
    if (m[1] === "reprise" || m[1] === "resume") return "go";
    if (m[1] === "reprendre" || m[1] === "restart") return "again";   // 1.0 bêta 4 : relancer une session
    return m[1];
  }
  // st : { running, paused, raced, stopArmedAt, waiting } ; now en ms. waiting : session arrêtée, écran des
  // résultats affiché et écoute encore active (WAIT_MS).
  // Retour : { act: "pause" | "go" | "stop" | "arm" | "again" | "none", say: clé du texte à dire (ou null) }.
  function decide(cmd, st, now) {
    if (!cmd || !st) return { act: "none", say: null };
    // « Chrono reprendre » / « Chrono restart » : après l'arrêt, relance une nouvelle session (même réglage) ;
    // pendant une pause, reprend comme « go » ; en plein vol, rien.
    if (cmd === "again") {
      if (!st.running) return st.waiting ? { act: "again", say: "again" } : { act: "none", say: null };
      return st.paused ? { act: "go", say: "resumed" } : { act: "none", say: null };
    }
    if (!st.running) return { act: "none", say: null };
    if (cmd === "stop") {
      if (st.stopArmedAt && now - st.stopArmedAt <= STOP_CONFIRM_MS) return { act: "stop", say: "stopped" };
      return { act: "arm", say: "confirmStop" };
    }
    if (cmd === "pause") {
      if (st.paused) return { act: "none", say: null };            // déjà en pause (ou « go » mal compris)
      if (st.raced) return { act: "none", say: "noPauseRace" };    // une course ne se met pas en pause
      return { act: "pause", say: "paused" };
    }
    if (cmd === "go") {
      if (!st.paused) return { act: "none", say: null };           // rien à reprendre (ou « pause » mal compris)
      return { act: "go", say: "resumed" };
    }
    return { act: "none", say: null };
  }
  var SAY = {
    paused: { fr: "Pause. Dites chrono go pour reprendre.", en: "Paused. Say chrono go to resume." },
    resumed: { fr: "C'est reparti. Le prochain passage lance un nouveau tour.", en: "Back on. The next pass starts a new lap." },
    confirmStop: { fr: "Arrêter la session ? Redites chrono stop.", en: "Stop the session? Say chrono stop again." },
    stopped: { fr: "Session arrêtée. Dites chrono reprendre pour en relancer une.", en: "Session stopped. Say chrono restart to start a new one." },
    again: { fr: "Nouvelle session.", en: "New session." },
    againFail: { fr: "Impossible de relancer la session. Vérifiez le récepteur.", en: "Couldn't start a new session. Check the receiver." },
    noPauseRace: { fr: "La pause n'existe qu'en entraînement.", en: "Pause is for practice only." },
  };
  var WAIT_MS = 5 * 60 * 1000;   // écoute après un arrêt vocal (« Chrono stop » deux fois), pour « Chrono reprendre »
  var logic = { parse: parse, decide: decide, SAY: SAY, STOP_CONFIRM_MS: STOP_CONFIRM_MS, WAIT_MS: WAIT_MS };
  if (typeof module === "object" && module.exports) { module.exports = logic; return; }

  // ---- dans l'appli ----------------------------------------------------------------------------------
  var N = root.C5Native || null;
  var $ = function (id) { return document.getElementById(id); };
  var KEY = "c5x.voicecmd";
  var cfg = (function () { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
  cfg.enabled = !!cfg.enabled;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }
  function L(fr, en) { return root.C5LANG === "en" ? en : fr; }
  function hooks() { try { return root.C5X && C5X.hooksRef ? C5X.hooksRef() : {}; } catch (e) { return {}; } }
  function voiceLang() { try { return (JSON.parse(localStorage.getItem("c5x.prefs")) || {}).voiceLang === "en" ? "en" : "fr"; } catch (e) { return "fr"; } }
  var st = { listening: false, downloading: false, progress: 0, installed: false, mic: false, stopArmedAt: 0, lastHeard: "", testing: false, msg: "", waitUntil: 0,
    lang: "fr", phoneLang: "fr", bytes: 42233323 };
  var seq = 0;
  function speak(key) {
    var t = SAY[key]; if (!t || !N) return;
    var l = voiceLang();
    try { if (N.tutoSpeak) N.tutoSpeak(t[l], 1.15, l === "en" ? "en-US" : "fr-FR", "vc" + (++seq)); } catch (e) {}
  }
  function refresh() {
    try {
      var s = JSON.parse(N && N.voiceStatus ? N.voiceStatus() : "{}");
      st.installed = !!s.installed; st.mic = !!s.mic; st.downloading = !!s.downloading; st.listening = !!s.listening;
      if (s.lang) st.lang = s.lang; if (s.phoneLang) st.phoneLang = s.phoneLang; if (s.bytes) st.bytes = s.bytes;
    } catch (e) {}
  }
  function running() { var h = hooks(); return !!(h.isRunning && h.isRunning()); }

  function onHeard(text) {
    st.lastHeard = text;
    if (st.testing) { renderSettings(); }
    var cmd = parse(text), h = hooks();
    if (!cmd) return;
    if (st.testing && !running() && !waiting()) { st.msg = L("Commande reconnue : ", "Command recognised: ") + L("« ", "“") + text.replace(/^\[unk\]\s*/, "") + L(" »", "”"); renderSettings(); return; }
    var state = { running: running(), paused: !!(h.c5Paused && h.c5Paused()), raced: !!(h.c5Raced && h.c5Raced()), stopArmedAt: st.stopArmedAt, waiting: waiting() };
    var d = decide(cmd, state, Date.now());
    if (root.C5Diag) try { C5Diag.log("Commande vocale : « " + text + " » -> " + d.act); } catch (e) {}
    if (d.act === "arm") st.stopArmedAt = Date.now();
    if (d.act === "pause" && !(h.c5Pause && h.c5Pause())) return;
    if (d.act === "go" && !(h.c5Unpause && h.c5Unpause())) return;
    if (d.act === "stop") { st.stopArmedAt = 0; st.voiceStopped = true; speak(d.say); if (h.c5Stop) h.c5Stop(); return; }
    if (d.act === "again") {
      if (!(h.c5Again && h.c5Again())) { speak("againFail"); return; }
      speak(d.say);
      setTimeout(function () { if (!running()) speak("againFail"); }, 2500);   // départ refusé (récepteur…)
      return;
    }
    if (d.say) speak(d.say);
    renderRun();
  }

  // ---- écran de course : bandeau PAUSE et témoin d'écoute -------------------------------------------
  function renderRun() {
    var run = $("scrRun"); if (!run) return;
    var b = $("c5vRun");
    if (!b) {
      b = document.createElement("div"); b.id = "c5vRun"; b.className = "c5v-run";
      run.insertBefore(b, run.firstChild);
    }
    var h = hooks(), paused = !!(h.c5Paused && h.c5Paused());
    var html = "";
    if (paused) html += '<div class="c5v-pause"><b>' + L("PAUSE", "PAUSED") + "</b><span>" + L("Dites « Chrono go » ou touchez :", "Say “Chrono go” or tap:") + '</span><button class="primary" id="c5vGo">' + L("Reprendre", "Resume") + "</button></div>";
    if (cfg.enabled && st.micBusy) html += '<div class="c5v-mic">' + MIC + "<span>" + L("Micro indisponible (utilisé par une autre appli ?) : commandes vocales en attente, nouvel essai automatique", "Microphone unavailable (used by another app?): voice commands on hold, retrying automatically") + "</span></div>";
    if (cfg.enabled && st.listening) html += '<div class="c5v-mic">' + MIC + "<span>" + L("Écoute : « Chrono pause » · « Chrono stop » (deux fois)", "Listening: “Chrono pause” · “Chrono stop” (twice)") + "</span></div>";
    if (b.innerHTML !== html) {
      b.innerHTML = html;
      if ($("c5vGo")) $("c5vGo").onclick = function () { var hh = hooks(); if (hh.c5Unpause && hh.c5Unpause()) { speak("resumed"); renderRun(); } };
    }
    b.hidden = !html;
  }
  // ---- après l'arrêt : écoute de « Chrono reprendre » sur l'écran des résultats (WAIT_MS au plus) -------
  function resultsShown() { var r = $("scrResults"); return !!(r && !r.hidden); }
  function waiting() { return st.waitUntil > Date.now() && resultsShown(); }
  function startWait() {
    if (!cfg.enabled || !st.installed || !st.mic) { stopListen(); return; }
    st.waitUntil = Date.now() + WAIT_MS;
    startListen();
    try { if (N && N.voiceWait) N.voiceWait(true); } catch (e) {}
    renderWait();
  }
  function endWait(keepListening) {
    if (!st.waitUntil) return;
    st.waitUntil = 0;
    try { if (N && N.voiceWait) N.voiceWait(false); } catch (e) {}
    if (!keepListening && !st.testing) stopListen();
    renderWait();
  }
  function renderWait() {
    var r = $("scrResults"); if (!r) return;
    var b = $("c5vWait");
    if (!b) { b = document.createElement("div"); b.id = "c5vWait"; b.className = "c5v-run"; r.insertBefore(b, r.firstChild); }
    var html = "";
    if (st.waitUntil && cfg.enabled) {
      var min = Math.max(1, Math.ceil((st.waitUntil - Date.now()) / 60000));
      var w = st.lang === "en" ? "Chrono restart" : "Chrono reprendre";
      html = '<div class="c5v-mic">' + MIC + "<span>" + L("Dites « " + w + " » pour relancer une session · écoute encore " + min + " min",
        "Say “" + w + "” to start a new session · listening for " + min + " more min") + '</span><button class="ghost" id="c5vWaitOff">' + L("Arrêter", "Stop") + "</button></div>";
    }
    if (b.innerHTML !== html) {
      b.innerHTML = html;
      if ($("c5vWaitOff")) $("c5vWaitOff").onclick = function () { endWait(false); };
    }
    b.hidden = !html;
  }
  var MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';

  // ---- réglages (Réglages › Affichage et voix › Commandes vocales) ----------------------------------
  function mb(n) { return Math.round(n / 1e6) + L(" Mo", " MB"); }
  function settingsHtml() {
    refresh();
    var model = st.downloading ? L("Téléchargement… ", "Downloading… ") + st.progress + " %" : st.installed ? L("installé", "installed") : L("à télécharger (", "to download (") + mb(st.bytes) + L(", une seule fois)", ", once)");
    var fr = st.lang === "fr";
    return '<p class="muted" style="margin:0 0 10px">' + (fr
        ? L("Pendant une session, dites « Chrono pause » pour changer de batterie (entraînement), « Chrono go » ou « Chrono reprise » pour repartir, et « Chrono stop » deux fois pour arrêter. Après « Chrono stop », « Chrono reprendre » relance une nouvelle session (écoute 5 min sur l'écran des résultats). Reconnaissance sur le téléphone, sans Internet.",
          "During a session, say “Chrono pause” to change batteries (practice), “Chrono go” or “Chrono reprise” to carry on, and “Chrono stop” twice to stop. After “Chrono stop”, “Chrono reprendre” starts a new session (listening for 5 min on the results screen). Recognition runs on the phone, no internet.")
        : L("Pendant une session, dites « Chrono pause » pour changer de batterie (entraînement), « Chrono go » ou « Chrono resume » pour repartir, et « Chrono stop » deux fois pour arrêter, en anglais. Après « Chrono stop », « Chrono restart » relance une nouvelle session (écoute 5 min sur l'écran des résultats). Reconnaissance sur le téléphone, sans Internet.",
          "During a session, say “Chrono pause” to change batteries (practice), “Chrono go” or “Chrono resume” to carry on, and “Chrono stop” twice to stop. After “Chrono stop”, “Chrono restart” starts a new session (listening for 5 min on the results screen). Recognition runs on the phone, no internet.")) + "</p>" +
      '<label class="check"><input type="checkbox" id="c5vOn"' + (cfg.enabled ? " checked" : "") + ">" + L("Activer les commandes vocales", "Turn on voice commands") + "</label>" +
      '<p style="margin:10px 0 6px;color:var(--soft)">' + L("Langue reconnue", "Recognised language") + "</p>" +
      '<div class="seg" id="c5vLang"><button data-v="fr" class="' + (fr ? "on" : "") + '">Français</button><button data-v="en" class="' + (fr ? "" : "on") + '">English</button></div>' +
      '<p class="muted" style="margin:6px 0 0;font-size:13px">' + (st.lang === st.phoneLang ? L("Choisie d'après la langue du téléphone : un seul modèle est téléchargé.", "Picked from the phone's language: only one model is downloaded.")
        : L("Changer de langue remplace le modèle (l'autre est supprimé).", "Changing language replaces the model (the other one is deleted).")) + "</p>" +
      '<div class="c5x-kvs" style="margin-top:8px"><div class="c5x-kv"><span>' + L("Modèle de reconnaissance", "Recognition model") + "</span><b id=\"c5vModel\">" + (fr ? "FR · " : "EN · ") + model + "</b></div>" +
      '<div class="c5x-kv"><span>' + L("Micro", "Microphone") + "</span><b>" + (st.mic ? L("autorisé", "allowed") : L("pas encore autorisé", "not allowed yet")) + "</b></div></div>" +
      (st.downloading ? '<div class="c5v-bar"><i style="width:' + st.progress + '%"></i></div><button id="c5vCancel" style="width:100%;margin-top:8px">' + L("Annuler", "Cancel") + "</button>" : "") +
      (st.installed ? '<button class="ghost" id="c5vTuto" style="width:100%;margin-top:10px">' + L("Comment ça marche ? (tutoriel)", "How does it work? (tour)") + "</button>" : "") +
      (cfg.enabled && st.installed && st.mic ? '<button id="c5vTest" style="width:100%;margin-top:10px">' + (st.testing ? L("Arrêter le test", "Stop the test") : L("Tester (dites « Chrono pause »)", "Test (say “Chrono pause”)")) + "</button>" : "") +
      (st.testing ? '<p style="margin:8px 0 0;color:var(--soft)">' + L("Entendu : ", "Heard: ") + "<b>" + (st.lastHeard ? escapeHtml(st.lastHeard) : "…") + "</b></p>" : "") +
      (st.msg ? '<p style="margin:8px 0 0;color:var(--accent)" id="c5vMsg">' + escapeHtml(st.msg) + "</p>" : "") +
      '<p class="muted" style="margin-top:8px;font-size:13px">' + L("Gardez le téléphone près de vous (1 à 2 m) : à côté de la gate, le bruit des drones gêne la reconnaissance. L'écoute s'arrête pendant que l'appli parle. Consommation : environ 1 à 3 % de batterie par heure de session.",
        "Keep the phone near you (1–2 m): next to the gate, the quads' noise gets in the way. Listening pauses while the app speaks. Battery: about 1–3% per hour of session.") + "</p>" +
      (st.installed && !st.downloading ? '<button class="ghost" id="c5vDelete" style="width:100%;margin-top:6px">' + L("Supprimer le modèle (libère ", "Delete the model (frees ") + mb(45e6) + ")</button>" : "");
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function renderSettings() {
    var box = $("c5vSec"); if (!box) return;
    box.innerHTML = settingsHtml();
    bind();
  }
  function bind() {
    if ($("c5vOn")) $("c5vOn").onchange = function () {
      cfg.enabled = this.checked; save(); st.msg = "";
      if (cfg.enabled) ensureReady(); else { stopListen(); }
      renderSettings();
    };
    if ($("c5vLang")) $("c5vLang").onclick = function (e) {
      var b = e.target.closest("button"); if (!b || b.dataset.v === st.lang || st.downloading) return;
      st.msg = ""; try { N.voiceSetLang(b.dataset.v); } catch (x) {}
    };
    if ($("c5vCancel")) $("c5vCancel").onclick = function () { try { N.voiceCancel(); } catch (e) {} };
    if ($("c5vTuto")) $("c5vTuto").onclick = function () { if (root.C5Tuto && C5Tuto.voiceGuide) C5Tuto.voiceGuide(); };
    if ($("c5vDelete")) $("c5vDelete").onclick = function () { cfg.enabled = false; save(); try { N.voiceDelete(); } catch (e) {} };
    if ($("c5vTest")) $("c5vTest").onclick = function () {
      if (st.testing) { st.testing = false; if (!running()) stopListen(); }
      else { st.testing = true; st.lastHeard = ""; st.msg = ""; startListen(); }
      renderSettings();
    };
  }
  // Activé : autorisation du micro, puis modèle (téléchargé une fois).
  function ensureReady() {
    refresh();
    if (!st.mic) { try { N.voiceMic(); } catch (e) {} return; }
    if (!st.installed && !st.downloading) { st.progress = 0; try { N.voiceDownload(); } catch (e) {} }
  }
  function startListen() { refresh(); if (st.installed && st.mic) try { N.voiceStart(); } catch (e) {} }
  function stopListen() { try { if (N && N.voiceStop) N.voiceStop(); } catch (e) {} }

  // Événements venus d'Android (VoiceCommands.kt)
  function onEv(j) {
    var e = {}; try { e = JSON.parse(j) || {}; } catch (x) { return; }
    switch (e.t) {
      case "heard": onHeard(e.text || ""); return;
      case "progress": st.downloading = true; st.progress = e.p | 0; { var m = $("c5vModel"); if (m) m.textContent = L("Téléchargement… ", "Downloading… ") + st.progress + " %"; var bar = document.querySelector(".c5v-bar i"); if (bar) bar.style.width = st.progress + "%"; } return;
      case "unzip": st.msg = L("Installation du modèle…", "Installing the model…"); renderSettings(); return;
      case "model":
        st.downloading = false;
        st.msg = e.ok ? L("Modèle installé. Les commandes marcheront à la prochaine session.", "Model installed. Commands will work from the next session.")
          : e.deleted ? L("Modèle supprimé.", "Model deleted.") : L("Téléchargement impossible : ", "Download failed: ") + (e.m || "");
        if (!e.ok && !e.deleted) { cfg.enabled = false; save(); }
        renderSettings(); if (e.ok && running()) startListen();
        // 1.0 bêta 4 : modèle installé -> tutoriel des commandes vocales (mots et règles d'arrêt / de relance)
        if (e.ok && !running() && root.C5Tuto && C5Tuto.voiceGuide) setTimeout(function () { try { C5Tuto.voiceGuide(); } catch (x) {} }, 700);
        return;
      case "mic":
        if (e.ok) { st.mic = true; ensureReady(); }
        else { cfg.enabled = false; save(); st.msg = L("Micro refusé : les commandes vocales restent désactivées.", "Microphone refused: voice commands stay off."); }
        renderSettings(); return;
      case "lang":
        st.lang = e.lang || st.lang; refresh();
        if (cfg.enabled && !st.installed) ensureReady();
        renderSettings(); return;
      case "listening": st.listening = !!e.ok; st.micBusy = !e.ok && e.m === "busy"; renderRun(); if ($("c5vSec")) renderSettings(); return;
      case "error": st.msg = L("Erreur de l'écoute : ", "Listening error: ") + (e.m || ""); renderSettings(); return;
    }
  }

  // Session : écoute pendant la course seulement (option activée).
  // Après un arrêt vocal seulement (« Chrono stop » deux fois) : écoute « Chrono reprendre » tant que les
  // résultats sont affichés (5 min au plus). Arrêt au doigt : l'écoute s'arrête tout de suite.
  function init() {
    var run = $("scrRun");
    if (run) new MutationObserver(function () {
      if (!run.hidden) { st.stopArmedAt = 0; st.voiceStopped = false; endWait(true); if (cfg.enabled) startListen(); renderRun(); }
      else setTimeout(function () {
        var byVoice = st.voiceStopped; st.voiceStopped = false;
        if (byVoice && run.hidden && resultsShown() && cfg.enabled) startWait();
        else if (!st.testing) stopListen();
      }, 0);
    }).observe(run, { attributes: true, attributeFilter: ["hidden"] });
    setInterval(function () {
      if (run && !run.hidden) renderRun();
      if (st.waitUntil) { if (!waiting()) endWait(false); else renderWait(); }
    }, 1000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(init, 0); });
  else setTimeout(init, 0);

  root.C5Voice = Object.assign({}, logic, {
    _ev: onEv, settingsHtml: function () { return '<div id="c5vSec">' + settingsHtml() + "</div>"; }, bind: bind,
    enabled: function () { return cfg.enabled; }, state: function () { return JSON.parse(JSON.stringify(st)); },
  });
})(this);
