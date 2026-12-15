/* Chrono FPV (appli Android non officielle pour FPVGate C5MK) — tutoriel guidé vocal et aides
 * contextuelles (1.1.1).
 *
 * Indépendant du chronométrage : ce module ne lit que des états (C5X.tutoCtx) et ne fait que de la
 * navigation (onglets Chrono / Historique). Pendant le tutoriel, une couche transparente bloque tous
 * les appuis sur l'appli : aucune action (calibration, mode, réglage, départ) ne peut être déclenchée.
 * Il se ferme si une session démarre. La voix passe par le moteur TTS d'Android (C5Native.tutoSpeak),
 * phrase par phrase, sans jamais bloquer la page ; sans voix disponible, le texte suffit.
 * Mémorisation : localStorage « c5x.tuto » { state: new | later | running | paused | done | skipped,
 * step, voice, rate, laterAt }.
 * Contenu (textes FR / EN) : c5-tuto-content.js. Licence du projet : CC BY-NC-SA 4.0.
 */
(function () {
  "use strict";
  var KEY = "c5x.tuto", N = window.C5Native || null, C = window.C5TutoContent;
  if (!C) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  function lang() { return window.C5LANG === "en" ? "en" : "fr"; }
  function L(fr, en) { return lang() === "en" ? en : fr; }
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  var st = Object.assign({ state: "new", step: 0, voice: true, rate: 1.3 }, load());
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  // Vitesse par défaut passée de 1,0 à 1,3 (demande de l'utilisateur) : une vitesse 1,0 enregistrée
  // avant ce changement était l'ancien défaut, pas un choix ; une vitesse choisie ensuite est gardée.
  if (!st.v) { if (Number(st.rate) === 1) st.rate = 1.3; st.v = 2; save(); }
  if (st.state === "running") { st.state = "paused"; save(); }   // appli fermée pendant le tutoriel
  var STEPS = C.STEPS, NSTEP = STEPS.length;

  function ctx() {
    var c = null;
    try { c = window.C5X && C5X.tutoCtx ? C5X.tutoCtx() : null; } catch (e) {}
    return c || { con: false, ble: false, pilots: [], defaultPilots: true, allDefault: true, gateTh: false, sens: "medium", sensLabel: "", mode: "practice", fmtVisible: false, sessions: 0, running: false };
  }
  function running() { var r = $("scrRun"); return !!(r && !r.hidden); }

  // ---- voix -------------------------------------------------------------------------------------
  function langTag() { return lang() === "en" ? "en-US" : "fr-FR"; }
  function voiceInfo() {
    var i = { ready: false };
    try { if (N && N.ttsInfo) i = JSON.parse(N.ttsInfo(langTag())) || i; } catch (e) {}
    if (!N || !N.tutoSpeak) return { ok: false, why: L("Voix indisponible ici : explications écrites seulement.", "Voice unavailable here: written explanations only.") };
    if (!i.ready) return { ok: false, why: L("Moteur de synthèse vocale indisponible sur ce téléphone : explications écrites seulement.", "No text-to-speech engine on this phone: written explanations only.") };
    if (i.lang && i.lang !== "ok") return { ok: false, why: L("Voix française non installée (Paramètres Android › Synthèse vocale) : explications écrites seulement.", "English voice not installed (Android settings › Text-to-speech): written explanations only.") };
    return { ok: true, offline: i.offline, why: i.offline === false ? L("La voix de ce téléphone a besoin d'Internet. Hors connexion, le texte reste affiché.", "This phone's voice needs the internet. Offline, the text stays on screen.") : "" };
  }
  var seq = 0;
  // Un « lecteur » = un texte découpé en phrases, lu une à une ; pause / reprise à la phrase près.
  function Reader(text, onSentence) {
    this.parts = C.sentences(text); this.idx = 0; this.tok = -1; this.paused = false; this.done = false; this.onSentence = onSentence || function () {};
  }
  Reader.prototype.play = function (from) {
    if (typeof from === "number") this.idx = from;
    this.paused = false; this.done = false; this.next();
  };
  Reader.prototype.next = function () {
    if (this.paused) return;
    if (this.idx >= this.parts.length) { this.done = true; this.tok = -1; this.onSentence(-1); return; }
    this.tok = ++seq; this.onSentence(this.idx);
    try { N.tutoSpeak(this.parts[this.idx], Number(st.rate) || 1.3, langTag(), String(this.tok)); }
    catch (e) { this.fail(); }
  };
  Reader.prototype.stop = function () { this.tok = -1; try { if (N && N.tutoStop) N.tutoStop(); } catch (e) {} this.onSentence(-1); };
  Reader.prototype.pause = function () { this.paused = true; this.stop(); };
  Reader.prototype.fail = function () { this.tok = -1; this.done = true; this.onSentence(-1); voiceFailed = true; refreshNote(); };
  Reader.prototype.event = function (id, type) {
    if (String(this.tok) !== String(id)) return false;   // ancienne phrase (arrêtée) : ignorée
    if (type === "done") { this.idx++; this.next(); }
    else if (type === "error") this.fail();
    return true;
  };
  var reader = null, helpReader = null, voiceFailed = false;
  function canSpeak() { return st.voice && !voiceFailed && voiceInfo().ok && !running(); }

  // ---- tutoriel ------------------------------------------------------------------------------------
  var tut = null;   // { i, from } quand ouvert
  var ov = null;
  function build() {
    if (ov) return ov;
    ov = document.createElement("div");
    ov.id = "c5xTuto"; ov.className = "c5x-tuto"; ov.hidden = true;
    ov.innerHTML = '<div class="c5x-tshade"></div><div class="c5x-tspot"></div>' +
      '<div class="c5x-tbub" role="dialog" aria-modal="true" aria-labelledby="c5xTTitle">' +
        '<div class="c5x-tbtop"><span class="c5x-tstep" id="c5xTStep"></span><button class="c5x-tx" id="c5xTQuit"></button></div>' +
        '<div class="c5x-tprog"><i id="c5xTProg"></i></div>' +
        '<h2 id="c5xTTitle"></h2><div class="c5x-ttext" id="c5xTText" aria-live="polite"></div><p class="c5x-tnote" id="c5xTNote"></p>' +
        '<div class="c5x-tctl"><button id="c5xTReplay"></button><button id="c5xTPause"></button><button id="c5xTVoice"></button></div>' +
        '<div class="c5x-tnav"><button id="c5xTPrev"></button><button class="primary" id="c5xTNext"></button></div>' +
      "</div>";
    document.body.appendChild(ov);
    // La couche bloque tous les appuis sur l'appli (aucune action possible pendant le tutoriel).
    ov.querySelector(".c5x-tshade").addEventListener("click", function (e) { e.stopPropagation(); });
    $("c5xTQuit").onclick = function () { quit(); };
    $("c5xTPrev").onclick = function () { if (tut && tut.i > 0) go(tut.i - 1); };
    $("c5xTNext").onclick = function () { if (!tut) return; if (tut.i >= tut.steps.length - 1) finish(); else go(tut.i + 1); };
    $("c5xTReplay").onclick = function () { if (reader) { voiceFailed = false; if (canSpeak()) reader.play(0); renderCtl(); } };
    $("c5xTPause").onclick = function () {
      if (!reader) return;
      if (reader.paused) { if (canSpeak()) reader.play(); else reader.paused = false; }
      else reader.pause();
      renderCtl();
    };
    $("c5xTVoice").onclick = function () {
      st.voice = !st.voice; save();
      if (!st.voice) { if (reader) reader.stop(); }
      else if (reader && canSpeak()) reader.play(reader.done ? 0 : reader.idx);
      renderCtl(); refreshNote();
    };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", function () { if (tut) requestAnimationFrame(place); }, { passive: true });
    return ov;
  }
  var ICON = {
    replay: '<path d="M4 12a8 8 0 1 0 2.3-5.7L4 8.6M4 4v4.6h4.6"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    play: '<path d="M7 5.5v13l11-6.5z"/>',
    on: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
    off: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M17 9l5 6M22 9l-5 6"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/>',
  };
  function ic(k) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[k] + "</svg>"; }

  function renderCtl() {
    if (!tut) return;
    var sp = canSpeak(), p = reader && reader.paused;
    $("c5xTReplay").innerHTML = ic("replay") + "<span>" + L("Réécouter", "Replay") + "</span>";
    $("c5xTPause").innerHTML = ic(p ? "play" : "pause") + "<span>" + (p ? L("Reprendre", "Resume") : L("Pause", "Pause")) + "</span>";
    $("c5xTVoice").innerHTML = ic(st.voice ? "on" : "off") + "<span>" + (st.voice ? L("Voix", "Voice") : L("Muet", "Muted")) + "</span>";
    $("c5xTVoice").setAttribute("aria-pressed", String(!!st.voice));
    $("c5xTReplay").disabled = !sp; $("c5xTPause").disabled = !sp;
    $("c5xTQuit").innerHTML = ic("x"); $("c5xTQuit").setAttribute("aria-label", L("Quitter le tutoriel", "Quit the tour"));
    $("c5xTPrev").textContent = L("Précédent", "Previous"); $("c5xTPrev").disabled = tut.i === 0;
    $("c5xTNext").textContent = tut.i < tut.steps.length - 1 ? L("Suivant", "Next") : (tut.main || tut.kind === "voice") ? L("Terminer", "Finish") : L("Installer maintenant", "Install now");
  }
  function refreshNote() {
    var n = $("c5xTNote"); if (!n) return;
    var v = voiceInfo(), t = "";
    if (!st.voice) t = L("Voix coupée : le tutoriel continue par écrit.", "Voice off: the tour carries on in writing.");
    else if (voiceFailed) t = L("La voix n'a pas pu être lue : explications écrites seulement.", "The voice couldn't play: written explanations only.");
    else if (!v.ok || v.why) t = v.why;
    n.textContent = t; n.hidden = !t;
  }
  function showText(parts) {
    $("c5xTText").innerHTML = parts.map(function (s, k) { return '<span data-k="' + k + '">' + esc(s) + "</span>"; }).join(" ");
  }
  function mark(k) { markIn($("c5xTText"), k); }
  // Phrase lue : surlignée, et gardée visible dans la zone de texte (sans faire défiler la page).
  function markIn(box, k) {
    if (!box) return;
    [].forEach.call(box.children, function (s) {
      var on = Number(s.dataset.k) === k;
      s.classList.toggle("on", on);
      if (on) {
        var top = s.offsetTop - box.offsetTop, bot = top + s.offsetHeight;
        if (top < box.scrollTop || bot > box.scrollTop + box.clientHeight) box.scrollTop = Math.max(0, top - 8);
      }
    });
  }

  // Écran de l'étape : navigation seulement (onglets), jamais d'action.
  function goScreen(name) {
    if (name === "stay") return;   // tutoriel des commandes vocales : reste dans les réglages
    var hist = $("c5xHistory"), tabs = function (t) { var b = document.querySelector('#c5xTabs button[data-tab="' + t + '"]'); if (b) b.click(); };
    if (name === "history") { if (!hist || hist.hidden) tabs("hist"); }
    else {
      var open = ["c5xHistory", "c5xPrefs", "c5xCoach"].some(function (id) { return $(id) && !$(id).hidden; });
      if (open) tabs("chrono");
      var setup = $("scrSetup");
      if (setup && setup.hidden && !running()) { try { var h = C5X.hooksRef && C5X.hooksRef(); if (h && h.showSetup) h.showSetup(); } catch (e) {} }
    }
  }
  function targets(step) {
    var sels = step.target(ctx()) || [], els = [];
    sels.forEach(function (s) { try { [].forEach.call(document.querySelectorAll(s), function (e) { if (e.offsetParent !== null && !e.closest("[hidden]")) els.push(e); }); } catch (x) {} });
    return els;
  }
  function union(els) {
    var r = null;
    els.forEach(function (e) {
      var b = e.getBoundingClientRect(); if (!b.width && !b.height) return;
      r = r ? { top: Math.min(r.top, b.top), left: Math.min(r.left, b.left), bottom: Math.max(r.bottom, b.bottom), right: Math.max(r.right, b.right) } : { top: b.top, left: b.left, bottom: b.bottom, right: b.right };
    });
    return r;
  }
  function place() {
    if (!tut || !ov) return;
    var step = tut.steps[tut.i], els = targets(step), r = union(els), spot = ov.querySelector(".c5x-tspot"), bub = ov.querySelector(".c5x-tbub");
    ov.classList.toggle("nospot", !r);
    if (!r) { spot.hidden = true; bub.className = "c5x-tbub mid"; return; }
    var pad = 6;
    spot.hidden = false;
    spot.style.top = (r.top - pad) + "px"; spot.style.left = Math.max(4, r.left - pad) + "px";
    spot.style.width = (Math.min(innerWidth - 4, r.right + pad) - Math.max(4, r.left - pad)) + "px";
    spot.style.height = (r.bottom - r.top + 2 * pad) + "px";
    bub.className = "c5x-tbub " + ((r.top + r.bottom) / 2 < innerHeight * 0.5 ? "low" : "high");
  }
  function scrollTo(step) {
    var els = targets(step); if (!els.length) { window.scrollTo(0, 0); return; }
    var r = union(els), head = document.querySelector("header"), top = (head ? head.getBoundingClientRect().height : 60) + 14;
    window.scrollTo(0, Math.max(0, window.scrollY + r.top - top));
  }
  function go(i) {
    if (!tut) return;
    tut.i = Math.max(0, Math.min(tut.steps.length - 1, i));
    if (tut.main) { st.step = tut.i; st.state = "running"; save(); }
    var step = tut.steps[tut.i], n = tut.steps.length;
    if (reader) reader.stop();
    goScreen(step.screen);
    // l'écran de l'étape doit être rendu avant de lire les états et de viser la zone
    setTimeout(function () {
      if (!tut) return;
      var c = ctx(), text = step.text(c, lang());
      $("c5xTStep").textContent = (tut.main ? L("Étape ", "Step ") : tut.kind === "voice" ? L("Commandes vocales · ", "Voice commands · ") : L("Firmware · ", "Firmware · ")) + (tut.i + 1) + " / " + n;
      $("c5xTProg").style.width = ((tut.i + 1) / n * 100) + "%";
      $("c5xTTitle").textContent = step.title[lang()];
      reader = new Reader(text, mark);
      showText(reader.parts);
      scrollTo(step); place();
      setTimeout(place, 120);
      renderCtl(); refreshNote();
      if (canSpeak()) reader.play(0);
    }, step.screen === "history" ? 180 : 60);
  }
  function start(from) {
    if (running()) { try { C5X.toast(L("Le tutoriel est disponible hors session.", "The tour is available outside a session.")); } catch (e) {} return false; }
    closeHelp(); closePropose();
    build(); voiceFailed = false;
    tut = { i: 0, steps: STEPS, main: true };
    ov.hidden = false; document.body.classList.add("c5x-tuto-open");
    go(typeof from === "number" ? from : 0);
    return true;
  }
  function close(state) {
    if (!tut) return;
    if (reader) reader.stop();
    reader = null;
    var main = tut.main, kind = tut.kind;
    if (main) { st.state = state; save(); }
    tut = null; ov.hidden = true; document.body.classList.remove("c5x-tuto-open");
    if (kind === "voice") return;   // reste dans les réglages, là où il a été ouvert
    goScreen("home"); window.scrollTo(0, 0);
    if (!main) setTimeout(propose, 1500);   // proposition du tutoriel éventuellement mise de côté
  }
  function quit() { close("paused"); }   // progression gardée : « Reprendre » dans les réglages
  function finish() {
    if (tut && tut.kind === "voice") { close(); return; }
    if (tut && !tut.main) { close(); try { C5X.fwInstall(); } catch (e) {} return; }   // l'utilisateur a touché « Installer maintenant »
    st.step = 0; close("done");
  }
  // Guide « Installer le firmware » : carte vue, firmware muet. auto = ouvert par la détection
  // (pas par-dessus le tutoriel ni pendant une session).
  function fwGuide(auto) {
    if (running()) return false;
    if (tut) { if (auto || !tut.main) return false; quit(); }
    closeHelp(); closePropose();
    build(); voiceFailed = false;
    tut = { i: 0, steps: C.FW_STEPS, main: false };
    ov.hidden = false; document.body.classList.add("c5x-tuto-open");
    go(0);
    return true;
  }

  // Tutoriel des commandes vocales (1.0 bêta 4) : à la fin de l'installation du modèle, ou depuis la section.
  function voiceGuide() {
    if (running()) return false;
    if (tut) { if (!tut.main) return false; quit(); }
    closeHelp(); closePropose();
    build(); voiceFailed = false;
    tut = { i: 0, steps: C.VOICE_STEPS, main: false, kind: "voice" };
    ov.hidden = false; document.body.classList.add("c5x-tuto-open");
    go(0);
    return true;
  }

  // ---- aides contextuelles (icône ⓘ) ---------------------------------------------------------------
  var hb = null;
  function helpBtn(key) {
    return '<button type="button" class="c5x-thelp" data-help="' + key + '" aria-label="' + esc(L("Aide : ", "Help: ") + C.HELP[key].title[lang()]) + '">' + ic("help") + "</button>";
  }
  function showHelp(key) {
    var h = C.HELP[key]; if (!h || tut) return;
    closeHelp();
    hb = document.createElement("div"); hb.className = "c5x-thelpbox"; hb.id = "c5xTHelp";
    var text = h.text(ctx(), lang());
    helpReader = new Reader(text, function (k) { if (hb) markIn(hb.querySelector(".c5x-ttext"), k); });
    hb.innerHTML = '<div class="c5x-tshade"></div><div class="c5x-tbub low" role="dialog" aria-modal="true" aria-labelledby="c5xTHelpT">' +
      '<div class="c5x-tbtop"><span class="c5x-tstep">' + L("Aide", "Help") + '</span><button class="c5x-tx" id="c5xTHelpX" aria-label="' + L("Fermer", "Close") + '">' + ic("x") + "</button></div>" +
      '<h2 id="c5xTHelpT">' + esc(h.title[lang()]) + '</h2><div class="c5x-ttext">' + helpReader.parts.map(function (s, k) { return '<span data-k="' + k + '">' + esc(s) + "</span>"; }).join(" ") + "</div>" +
      '<div class="c5x-tnav"><button id="c5xTHelpR">' + ic("replay") + "<span>" + L("Réécouter", "Replay") + '</span></button><button class="primary" id="c5xTHelpC">' + L("Fermer", "Close") + "</button></div></div>";
    document.body.appendChild(hb);
    hb.querySelector(".c5x-tshade").onclick = closeHelp;
    $("c5xTHelpX").onclick = closeHelp; $("c5xTHelpC").onclick = closeHelp;
    $("c5xTHelpR").onclick = function () { voiceFailed = false; if (canSpeak()) helpReader.play(0); };
    $("c5xTHelpR").disabled = !canSpeak();
    if (canSpeak()) helpReader.play(0);
  }
  function closeHelp() {
    if (helpReader) helpReader.stop();
    helpReader = null;
    if (hb) { hb.remove(); hb = null; }
  }
  // Un seul écouteur, en capture : l'appui sur ⓘ ne déclenche jamais la carte ou le bouton dessous.
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".c5x-thelp");
    if (!b) return;
    e.stopPropagation(); e.preventDefault();
    showHelp(b.dataset.help);
  }, true);
  function addHelp(el, key, cls) {
    if (!el || el.querySelector(':scope > .c5x-thelp[data-help="' + key + '"]')) return;
    el.insertAdjacentHTML("beforeend", helpBtn(key));
    if (cls) el.lastElementChild.classList.add(cls);
  }
  function decorateHome() {
    addHelp($("c5xRxCard"), "rx", "c5x-thc"); addHelp($("c5xHomePilots"), "pilots", "c5x-thc"); addHelp($("c5xHomeCalib"), "calib", "c5x-thc");
    var q = function (s) { return document.querySelector(s); };
    addHelp(q("#c5xHomeMode > .c5x-hlbl"), "mode"); addHelp(q("#c5xHmFmtBox > .c5x-hlbl"), "format");
    addHelp(q("#c5xHsPreset > .c5x-hlbl"), "sens"); addHelp(q("#c5xHsGate > .c5x-hlbl"), "gate");
    addHelp(q("#c5xHomeSensBox .c5x-hrow > .c5x-hlbl"), "minlap");
    addHelp(q("#lapsBox > h2"), "laps"); addHelp(q("#timeBox > h2"), "laps");
    addHelp(q("#c5xHistory > .c5x-top h1"), "history");
  }
  var PREF_TITLES = { sens: ["Sensibilité de détection", "Detection sensitivity"], minlap: ["Temps de tour minimum", "Minimum lap time"], calib: ["Calibration de la gate", "Gate calibration"] };
  function decoratePrefs() {
    var body = $("c5xPrefsBody"); if (!body) return;
    [].forEach.call(body.querySelectorAll("h2"), function (h) {
      var t = h.childNodes[0] && h.childNodes[0].nodeType === 3 ? h.childNodes[0].nodeValue.trim() : h.textContent.trim();
      Object.keys(PREF_TITLES).forEach(function (k) { if (PREF_TITLES[k].indexOf(t) >= 0) { h.classList.add("c5x-thas"); addHelp(h, k); } });
    });
  }

  // ---- proposition au démarrage (une fois ; « Plus tard » : de nouveau au prochain lancement après 20 h)
  var pr = null;
  function closePropose() { if (pr) { pr.remove(); pr = null; } }
  function propose() {
    if (!(st.state === "new" || (st.state === "later" && Date.now() - (st.laterAt || 0) > 20 * 3600e3))) return;
    var busy = running() || tut || hb || ($("c5xRecov") && $("c5xRecov").offsetParent !== null) || ($("calib") && !$("calib").hidden) ||
      (window.C5Flash && C5Flash.isOpen && C5Flash.isOpen()) || document.querySelector(".c5x-sheet");
    if (busy) { setTimeout(propose, 2500); return; }
    pr = document.createElement("div"); pr.className = "c5x-thelpbox c5x-tprop"; pr.id = "c5xTPropose";
    pr.innerHTML = '<div class="c5x-tshade"></div><div class="c5x-tbub mid" role="dialog" aria-modal="true" aria-labelledby="c5xTPropT">' +
      '<div class="c5x-tpropic">' + ic("help") + "</div>" +
      '<h2 id="c5xTPropT">' + L("Découvrir Chrono FPV ?", "Discover Chrono FPV?") + "</h2>" +
      '<p class="c5x-ttext">' + L("Un petit parcours guidé, avec la voix, pour découvrir l'appli en quelques minutes. Rien n'est modifié pendant la visite.",
        "A short guided tour, with voice, to discover the app in a few minutes. Nothing is changed during the tour.") + "</p>" +
      '<button class="primary" id="c5xTPropGo" style="width:100%">' + L("Commencer", "Start") + "</button>" +
      '<div class="c5x-tnav"><button id="c5xTPropLater">' + L("Plus tard", "Later") + '</button><button id="c5xTPropNo">' + L("Ne plus proposer", "Don't ask again") + "</button></div>" +
      '<p class="muted" style="margin:8px 0 0;font-size:13px">' + L("Toujours disponible dans Réglages › À propos et support.", "Always available in Settings › About and support.") + "</p></div>";
    document.body.appendChild(pr);
    pr.querySelector(".c5x-tshade").addEventListener("click", function (e) { e.stopPropagation(); });
    $("c5xTPropGo").onclick = function () { closePropose(); start(0); };
    $("c5xTPropLater").onclick = function () { st.state = "later"; st.laterAt = Date.now(); save(); closePropose(); };
    $("c5xTPropNo").onclick = function () { st.state = "skipped"; save(); closePropose(); };
  }

  // ---- réglages (Réglages › À propos et support › Tutoriel guidé) ------------------------------------
  function statusText() {
    switch (st.state) {
      case "done": return L("Terminé.", "Finished.");
      case "skipped": return L("Ignoré (« Ne plus proposer »).", "Skipped (“Don't ask again”).");
      case "paused": return L("Interrompu à l'étape ", "Stopped at step ") + (st.step + 1) + " / " + NSTEP + ".";
      default: return L("Pas encore fait.", "Not done yet.");
    }
  }
  function settingsHtml() {
    var v = voiceInfo(), resume = st.state === "paused" && st.step > 0;
    return '<p class="muted" style="margin:0 0 10px">' + L("Un parcours en 9 étapes, avec la voix, sur les vrais écrans de l'appli. Rien n'est modifié pendant la visite.",
        "A 9-step tour, with voice, on the app's real screens. Nothing is changed during the tour.") + "</p>" +
      '<div class="c5x-kvs"><div class="c5x-kv"><span>' + L("État", "Status") + '</span><b id="c5xTutStatus">' + esc(statusText()) + "</b></div>" +
      '<div class="c5x-kv"><span>' + L("Voix", "Voice") + "</span><b>" + esc(v.ok ? (v.offline === false ? L("disponible (Internet requis)", "available (needs internet)") : L("disponible", "available")) : L("indisponible : texte seulement", "unavailable: text only")) + "</b></div></div>" +
      '<button class="primary" id="c5xTutGo" style="width:100%;margin-top:12px">' + (resume ? L("Reprendre à l'étape ", "Resume at step ") + (st.step + 1) : L("Lancer le tutoriel", "Start the tour")) + "</button>" +
      ((resume || st.state === "done") ? '<button id="c5xTutRestart" style="width:100%;margin-top:8px">' + L("Recommencer depuis le début", "Restart from the beginning") + "</button>" : "") +
      '<label class="check" style="margin-top:8px"><input type="checkbox" id="c5xTutVoice"' + (st.voice ? " checked" : "") + ">" + L("Voix du tutoriel et des aides", "Voice for the tour and help") + "</label>" +
      '<label style="display:block;margin-top:6px;color:var(--soft)">' + L("Vitesse de la voix : ", "Voice speed: ") + '<b id="c5xTutRateOut">' + fmtRate() + "</b>" +
      '<input type="range" id="c5xTutRate" min="0.7" max="1.5" step="0.1" value="' + (Number(st.rate) || 1.3) + '"></label>' +
      '<p class="muted" style="margin-top:8px">' + L("Les icônes ⓘ de l'accueil et des réglages expliquent chaque fonction à tout moment.", "The ⓘ icons on the home screen and in settings explain each feature at any time.") + "</p>";
  }
  function fmtRate() { var r = (Number(st.rate) || 1.3).toFixed(1); return (lang() === "en" ? r : r.replace(".", ",")) + " ×"; }
  function bindSettings() {
    if (!$("c5xTutGo")) return;
    $("c5xTutGo").onclick = function () { start(st.state === "paused" ? st.step : 0); };
    if ($("c5xTutRestart")) $("c5xTutRestart").onclick = function () { st.step = 0; save(); start(0); };
    $("c5xTutVoice").onchange = function () { st.voice = this.checked; save(); };
    $("c5xTutRate").oninput = function () { st.rate = Number(this.value); st.v = 2; save(); $("c5xTutRateOut").textContent = fmtRate(); };
  }

  // ---- branchements ------------------------------------------------------------------------------
  function init() {
    decorateHome();
    var body = $("c5xPrefsBody");
    if (body) new MutationObserver(function () { decoratePrefs(); }).observe(body, { childList: true });
    var hist = $("c5xHistory");
    if (hist) new MutationObserver(function () { decorateHome(); }).observe(hist, { attributes: true, attributeFilter: ["hidden"] });
    // Une session démarre : tutoriel et aide se ferment (la voix est au chrono).
    var run = $("scrRun");
    if (run) new MutationObserver(function () { if (!run.hidden) { if (tut) quit(); closeHelp(); closePropose(); } }).observe(run, { attributes: true, attributeFilter: ["hidden"] });
    setTimeout(propose, 1800);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(init, 0); });
  else setTimeout(init, 0);

  window.C5Tuto = {
    start: start, quit: quit, fwGuide: fwGuide, voiceGuide: voiceGuide, isOpen: function () { return !!tut; },
    ttsEvent: function (id, type) { if (reader && reader.event(id, type)) return; if (helpReader) helpReader.event(id, type); },
    back: function () { if (hb) { closeHelp(); return true; } if (pr) { closePropose(); return true; } if (tut) { quit(); return true; } return false; },
    settingsHtml: settingsHtml, bindSettings: bindSettings, showHelp: showHelp,
    state: function () { return JSON.parse(JSON.stringify(st)); },
  };
})();
