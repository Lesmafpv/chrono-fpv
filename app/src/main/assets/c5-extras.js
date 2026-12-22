// FPVGate C5MK - options de l'appli Android : thème, couleur d'accent, voix
// française, grand chrono, historique des sessions.
// Chargé dans <head>, après c5-android-shim.js et avant le script du chronomètre.
(function () {
  "use strict";
  var N = window.C5Native || null;
  var PREF_KEY = "c5x.prefs", HIST_KEY = "c5x.history", HIST_MAX = 300;

  var ACCENTS = {
    vert:      { label: "Vert",      c: "#3dff8f" },
    lime:      { label: "Lime",      c: "#c6ff3d" },
    turquoise: { label: "Turquoise", c: "#1de9b6" },
    cyan:      { label: "Cyan",      c: "#46d9ff" },
    bleu:      { label: "Bleu",      c: "#4f9dff" },
    violet:    { label: "Violet",    c: "#a66bff" },
    lavande:   { label: "Lavande",   c: "#c9a7ff" },
    magenta:   { label: "Magenta",   c: "#f040e0" },
    rose:      { label: "Rose",      c: "#ff4f9a" },
    rouge:     { label: "Rouge",     c: "#ff4d5e" },
    orange:    { label: "Orange",    c: "#ff6a1f" },
    ambre:     { label: "Ambre",     c: "#ffb000" },
    jaune:     { label: "Jaune",     c: "#ffd21f" },
  };
  var THEMES = { competition: "Personnalisé", neon: "Néon", oled: "OLED", osd: "OSD", soleil: "Plein soleil", classique: "Classique" };
  var THEME_HINT = {
    competition: "Le look chrono de compétition (bleu nuit, bleu électrique et violet), avec la couleur de fond de ton choix.",
    neon: "Noir profond, accent néon, chiffres façon tableau de bord.",
    osd: "Inspiré de l'OSD des lunettes : police monospace, crochets d'angle, cyan.",
    soleil: "Fond blanc, noir épais, très gros chiffres : pour lire l'écran dehors.",
    classique: "Le look d'origine de la page FPVGate.",
    oled: "Noir pur pour les écrans OLED : très lisible la nuit et plus économe en batterie. Chiffres façon chrono de course.",
  };
  var THEME_ACCENT = { competition: "#2f7bff", neon: "#3dff8f", oled: "#2f8bff", osd: "#46d9ff", soleil: "#ff6a1f" };
  // Couleur secondaire (1.1.1) : imposée par le thème quand l'accent est « Auto », sinon dérivée de l'accent.
  var THEME_ACCENT2 = { competition: "#8a5cff" };
  var BAR = { competition: "#060a16", neon: "#07080a", oled: "#000000", osd: "#0a0f14", soleil: "#ffffff", classique: "#14161a" };

  function loadJson(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function saveJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  // 1.1.1 : thème « Compétition » par défaut pour une nouvelle installation seulement ; un thème déjà
  // enregistré (y compris Néon, l'ancien défaut) est gardé.
  var savedPrefs = loadJson(PREF_KEY, null);
  var prefs = Object.assign({ theme: savedPrefs ? "neon" : "competition", accent: "auto", voiceLang: "fr", voiceRate: 1.1, bigClock: false }, savedPrefs || {});
  function savePrefs() { saveJson(PREF_KEY, prefs); }
  // Tout premier lancement (AN-36) : langue du téléphone (français, sinon anglais), enregistrée tout de suite car
  // c5-i18n.js et les autres modules la relisent. Une installation existante garde sa langue.
  if (!savedPrefs) { prefs.uiLang = prefs.voiceLang = /^fr\b/i.test(navigator.language || "fr") ? "fr" : "en"; savePrefs(); }
  // Réglages des versions 1.1 à 1.3.
  if (prefs.theme === "sombre") prefs.theme = "classique";
  if (prefs.theme === "clair") prefs.theme = "soleil";
  if (!THEMES[prefs.theme]) prefs.theme = "neon";
  if (!/^#[0-9a-f]{6}$/i.test(prefs.bgColor || "")) delete prefs.bgColor;   // couleur de fond du thème Personnalisé (facultative)
  if (!ACCENTS[prefs.accent] && !(prefs.accent === "perso" && /^#[0-9a-f]{6}$/i.test(prefs.customAccent || ""))) prefs.accent = "auto";

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  function fmt(s) {
    if (s == null || !isFinite(s)) return "–";
    if (s >= 60) { var m = Math.floor(s / 60); return m + ":" + (s - 60 * m).toFixed(2).padStart(5, "0"); }
    return s.toFixed(2);
  }

  // ---- styles ------------------------------------------------------------------------
  var css = [
    '--bg:#000;--panel:#000;--panel2:#141414;--line:#ffffff;--line2:#ffffff;--text:#fff;--soft:#f2f2f2;--muted:#e6e6e6;--ok:#00ff6a;--warn:#ffd400;--bad:#ff4b4b}',
    '--bg:#f4f5f7;--panel:#fff;--panel2:#eceef2;--line:#d5d9df;--line2:#b8bec7;--text:#14161a;--soft:#3d434c;--muted:#5a606a;--ok:#1d8a4e;--warn:#a86b00;--bad:#c23b2a}',
    // Écrans ajoutés
    '.c5x-top{display:flex;align-items:center;gap:10px}.c5x-top h1{flex:1;margin:0;font-size:24px}',
    '.c5x-sw{display:flex;flex-wrap:wrap;gap:10px}',
    '.c5x-sw button{width:48px;height:48px;min-height:48px;padding:0;border-radius:50%;border:3px solid transparent}',
    '.c5x-sw button.on{border-color:var(--text);box-shadow:0 0 0 2px var(--bg) inset}',
    '.c5x-sw button,.c5x-perso{border-radius:50% !important;border:3px solid transparent !important}.c5x-sw button.on,.c5x-perso.on{border-color:var(--text) !important}',
    '.c5x-perso{position:relative;width:48px;height:48px;border-radius:50%;border:3px solid transparent;display:grid;place-items:center;background:conic-gradient(#ff4d5e,#ffd21f,#3dff8f,#46d9ff,#a66bff,#f040e0,#ff4d5e);overflow:hidden}',
    '.c5x-perso.on{border-color:var(--text)}',
    '.c5x-perso input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer}',
    '.c5x-perso span{font-size:11px;font-weight:700;color:#0b0b0b;background:rgba(255,255,255,.85);padding:1px 4px;border-radius:4px;pointer-events:none}',
    '.c5x-opts{display:grid;gap:18px}.c5x-opts h2{margin-bottom:8px}',
    // Titres des réglages : bandeau teinté de la couleur d'accent + barre à gauche, séparateur entre sections
    '.c5x-opts>div>h2{display:block;margin:0 0 12px !important;padding:10px 12px;border-left:4px solid var(--accent-fill,var(--accent));border-radius:8px;' +
      'background:color-mix(in srgb,var(--accent-fill,var(--accent)) 18%,transparent);color:var(--text) !important;font-size:14px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;line-height:1.25}',
    '.c5x-opts>div+div{border-top:1px solid var(--line);padding-top:18px}',
    '.c5x-opts label.check{display:flex;align-items:center;gap:10px;color:var(--soft);min-height:44px}',
    '.c5x-opts input[type=checkbox]{width:24px;height:24px;accent-color:var(--accent-fill)}',
    '.c5x-opts input[type=range]{width:100%;accent-color:var(--accent-fill)}',
    '#segMode{grid-auto-flow:row !important;grid-template-columns:repeat(3,minmax(0,1fr)) !important}#segMode button{min-width:0;font-size:14px;padding:6px 4px}',
    '.c5x-pf{display:grid;gap:8px;margin-bottom:10px}.c5x-up{color:var(--ok) !important}.c5x-down{color:var(--bad) !important}',
    '.c5x-trk{padding:10px 0;border-top:1px solid var(--line)}.c5x-trk:first-of-type{border-top:0}.c5x-trk .h{display:flex;justify-content:space-between;align-items:baseline;gap:8px}',
    '.c5x-trk-r{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}.c5x-trk-r div{background:var(--panel2);border-radius:10px;padding:8px 10px;display:grid;gap:2px;min-width:0}',
    '.c5x-trk-r span{font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.06em;font-weight:700}.c5x-trk-r b{font:700 22px var(--mono);color:var(--text)}.c5x-trk-r i{font-style:normal;font-size:12px;color:var(--soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.c5x-q{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.c5x-q label{display:grid;gap:6px;color:var(--soft);font-size:14px;min-width:0}.c5x-q select{min-width:0}',
    '.c5x-list{display:grid;gap:6px}.c5x-item{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--line)}.c5x-item>span{flex:1;min-width:0;overflow-wrap:anywhere}.c5x-item button{min-height:40px;padding:4px 10px;font-size:14px}',
    '.c5x-sess{border-top:1px solid var(--line);padding:12px 0}.c5x-sess:first-child{border-top:0;padding-top:0}',
    '.c5x-sess .h{display:flex;gap:8px;align-items:baseline}.c5x-sess .h b{flex:1}',
    '.c5x-sess .del{min-height:40px;min-width:40px;padding:0 10px}',
    '.c5x-p{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:15px;color:var(--soft);margin-top:4px}',
    '.c5x-p .best{color:var(--ok);font-family:var(--mono)}',
    '.c5x-laps{margin-top:8px}.c5x-chart{width:100%;height:auto;display:block}',
    '.c5x-htabs{display:flex;flex-wrap:wrap;gap:6px;margin:-4px 0 0}',
    '.c5x-htabs button{flex:0 0 auto;min-height:40px;padding:0 14px;border-radius:999px;font-size:14px;background:var(--panel2);border:1px solid var(--line);color:var(--soft)}',
    '.c5x-htabs button.on{background:var(--accent);border-color:var(--accent);color:var(--on-accent,#0b0b0b);font-weight:700}',
    '.c5x-flts{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin-bottom:10px}',
    '.c5x-flt{display:grid;gap:3px;font-size:12px;color:var(--muted)}.c5x-flt select{width:100%;min-height:40px;font-size:14px}',
    '.c5x-warn{color:var(--warn);font-size:13px;margin:6px 0;border-left:3px solid var(--warn);padding-left:8px}',
    '.c5x-h3{font-size:14px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin:16px 0 6px}',
    '.c5x-ov{border-top:1px solid var(--line);padding:12px 0}.c5x-ov .h{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.c5x-ov .h b{flex:1;font-size:17px}',
    '.c5x-ovg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px 10px;margin:8px 0 4px}',
    '.c5x-ovg div{display:grid;align-content:space-between}.c5x-ovg span{font-size:12px;color:var(--muted)}.c5x-ovg b{font-family:var(--mono);font-size:17px;font-variant-numeric:tabular-nums}.c5x-ovg b.gold{color:var(--gold,#ffc531)}',
    '.c5x-ovn{font-size:13px;margin:4px 0 0}.c5x-spread{width:100%;height:28px;display:block}',
    '.c5x-rel{font-size:12px;padding:2px 8px;border-radius:999px;border:1px solid var(--line);color:var(--muted)}.c5x-rel.low{border-color:var(--warn);color:var(--warn)}',
    '.c5x-tag{font-size:11px;padding:1px 6px;border-radius:6px;border:1px solid var(--line);color:var(--muted)}.c5x-tag.warn{border-color:var(--warn);color:var(--warn)}',
    '.c5x-cmp{margin-top:10px}.c5x-cr{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) minmax(0,1fr) 62px;gap:6px;align-items:baseline;padding:7px 0;border-top:1px solid var(--line)}',
    '.c5x-cr span{font-size:13px;color:var(--muted)}.c5x-cr b{font-family:var(--mono);font-variant-numeric:tabular-nums;font-size:15px;overflow:hidden;text-overflow:ellipsis}',
    '.c5x-cr b.win{color:var(--ok)}.c5x-cr i{font-style:normal;font-family:var(--mono);font-size:13px;color:var(--soft);text-align:right}',
    '.c5x-cr.head{border-top:0}.c5x-cr.head b{font-family:inherit;font-size:14px;white-space:nowrap}',
    '.c5x-up{color:var(--ok)}.c5x-down{color:var(--bad)}',
    '.c5x-trk{border-top:1px solid var(--line);padding:10px 0}.c5x-trk .h{display:flex;justify-content:space-between}.c5x-trk-r{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px}',
    '.c5x-trk-r div{display:grid}.c5x-trk-r span{font-size:12px;color:var(--muted)}.c5x-trk-r b{font-family:var(--mono);font-size:20px}.c5x-trk-r i{font-style:normal;font-size:13px;color:var(--soft)}',
    '.c5x-reg{display:flex;gap:8px;align-items:center;justify-content:space-between;border-top:1px solid var(--line);padding:8px 0}',
    '.c5x-recov{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.72);display:grid;place-items:center;padding:16px}',
    '.c5x-recov-in{background:var(--panel);border:1px solid var(--line2);border-radius:16px;padding:18px;max-width:440px;width:100%;max-height:92vh;overflow:auto}',
    '.c5x-recov-in h2{margin:0 0 8px}.c5x-recov-p{font-family:var(--mono);font-size:14px;line-height:1.6;background:var(--panel2);border-radius:10px;padding:8px 10px}',
    '.c5x-group{font-size:13px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin:18px 4px 8px;font-weight:700}.c5x-group:first-child{margin-top:4px}',
    '.c5x-bkc{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:12px 0;text-align:center}',
    '.c5x-bkc div{background:var(--panel2);border-radius:12px;padding:8px 4px;display:grid}.c5x-bkc b{font-family:var(--mono);font-size:20px}.c5x-bkc span{font-size:12px;color:var(--muted)}',
    '.c5x-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.c5x-btns>button{flex:1 1 140px;min-height:48px}',
    '.c5x-small{font-size:13px}.c5x-okmsg{color:var(--ok);font-weight:600;margin:10px 0 0}',
    '.c5x-toast{position:fixed;left:50%;bottom:calc(84px + env(safe-area-inset-bottom));transform:translate(-50%,16px);opacity:0;pointer-events:none;z-index:9500;max-width:min(92vw,440px);background:var(--panel2);color:var(--text);border:1px solid var(--line2);border-radius:14px;padding:12px 16px;font-size:15px;box-shadow:0 8px 28px rgba(0,0,0,.45);transition:opacity .18s ease,transform .18s ease}',
    '.c5x-toast.on{opacity:1;transform:translate(-50%,0)}.c5x-toast.warn{border-color:var(--warn);color:var(--warn)}.c5x-toast.bad{border-color:var(--bad);color:var(--bad)}',
    '.c5x-rxchip{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:600;padding:4px 10px;border-radius:999px;border:1px solid var(--line);color:var(--soft);margin-left:8px;white-space:nowrap}',
    '.c5x-rxchip i{width:8px;height:8px;border-radius:50%;background:var(--muted)}.c5x-rxchip.excellent i,.c5x-rxchip.good i{background:var(--ok)}.c5x-rxchip.medium i{background:var(--warn)}.c5x-rxchip.weak i{background:#ff8a3d}',
    '.c5x-rxchip.critical{border-color:var(--bad);color:var(--bad)}.c5x-rxchip.critical i{background:var(--bad);animation:c5xBlink 1s steps(2) infinite}',
    '@keyframes c5xBlink{50%{opacity:.25}}',
    '.c5x-qbar{display:flex;height:14px;border-radius:7px;overflow:hidden;background:var(--panel2);margin:6px 0}.c5x-qbar i{display:block;height:100%}',
    '.c5x-qleg{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:var(--soft)}.c5x-qleg span{display:inline-flex;align-items:center;gap:5px}.c5x-qleg i{width:10px;height:10px;border-radius:3px;display:inline-block}',
    '.c5x-chk{border-left:3px solid var(--line2);padding:6px 0 6px 10px;margin:8px 0;display:grid;gap:2px}.c5x-chk.warn{border-color:var(--warn)}.c5x-chk b{font-size:15px}.c5x-chk span{font-size:13px;color:var(--soft)}',
    '.c5x-gocalib{width:100%;margin-top:10px;min-height:48px}',
    '.c5x-anoms{display:grid;gap:2px}.c5x-an{display:grid;grid-template-columns:44px 1fr;gap:0 8px;padding:6px 0;border-top:1px solid var(--line)}.c5x-an .t{grid-row:span 2;font-family:var(--mono);color:var(--muted);font-size:13px}.c5x-an b{font-size:14px}.c5x-an span:last-child{font-size:13px;color:var(--soft)}',
    '.c5x-sheet{position:fixed;inset:0;z-index:8000;background:var(--bg);overflow:auto;padding:12px 16px calc(24px + env(safe-area-inset-bottom));animation:c5xIn .16s ease-out}',
    '.c5x-sheet-in{max-width:760px;margin:0 auto;display:grid;gap:14px}.c5x-sheet .c5x-top h1{font-size:24px}',
    'body.c5x-sheet-open{overflow:hidden}',
    '.c5x-rxb{min-height:36px !important;padding:0 10px !important;font-size:13px !important}',
    '.c5x-adv{margin-top:12px}.c5x-adv summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:600;color:var(--soft)}',
    '.c5x-num{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid var(--line)}.c5x-num>span:first-child{display:grid}.c5x-num i{font-style:normal;font-size:12px;color:var(--muted)}',
    '.c5x-num .in{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--muted);white-space:nowrap}.c5x-num input{width:76px;min-height:44px;text-align:right}',
    '@keyframes c5xIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}',
    '.c5x-conf{display:inline-block;font-size:11px;font-weight:700;padding:2px 7px;border-radius:999px;border:1px solid var(--line2);color:var(--muted);white-space:nowrap;vertical-align:middle}',
    '.c5x-conf.medium{border-color:var(--accent);color:var(--accent)}.c5x-conf.high{border-color:var(--ok);color:var(--ok)}.c5x-conf.low{border-style:dashed}',
    '.c5x-dash{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}',
    '.c5x-kpi{display:grid;gap:4px;align-content:start}.c5x-kpi>span{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted)}.c5x-kpi>b{font-size:20px}.c5x-kpi>b.gold{color:var(--gold,#ffc531);font-family:var(--mono)}.c5x-kpi>i{font-style:normal;font-size:13px;color:var(--soft)}',
    '.c5x-reco dl{margin:6px 0 0;display:grid;gap:2px}.c5x-reco dt{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin-top:8px}.c5x-reco dd{margin:0;font-size:15px}.c5x-reco .h{display:flex;justify-content:space-between;align-items:center;gap:8px}',
    '.c5x-goal{margin:6px 0 0;display:grid;gap:2px}.c5x-goal b{font-size:13px;color:var(--accent)}',
    '.c5x-goalrow{border-top:1px solid var(--line);padding:8px 0}.c5x-goalrow:first-of-type{border-top:0}.c5x-goalrow button{min-height:40px;margin-top:4px}',
    '.c5x-sw{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:8px 0;border-top:1px solid var(--line)}.c5x-sw>span:first-child{font-size:15px;flex:1}.c5x-sw>.c5x-conf{flex:0 0 auto;margin-top:2px}.c5x-sw.ok>span:first-child::before{content:"+ ";color:var(--ok);font-weight:700}.c5x-sw.warn>span:first-child::before{content:"• ";color:var(--warn);font-weight:700}',
    '#coGLevel button{font-size:14px;padding:6px 4px}',
    '.c5x-tips{margin:6px 0 0;padding-left:20px;display:grid;gap:4px}',
    '.c5x-steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:6px 0 4px}.c5x-step{display:grid;justify-items:center;gap:4px;text-align:center;font-size:12px;color:var(--muted)}',
    '.c5x-step b{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;border:2px solid var(--line2);font-family:var(--mono)}.c5x-step.done b{background:var(--ok);border-color:var(--ok);color:#06140b}.c5x-step.cur b{border-color:var(--accent);color:var(--accent)}.c5x-step.cur{color:var(--text);font-weight:600}',
    '.c5x-pgm{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--line)}.c5x-pgm.rec b{color:var(--accent)}.c5x-pgm button{flex:0 0 auto;min-height:44px}',
    '.c5x-recoh{border-top:1px solid var(--line);padding:6px 0}.c5x-recoh summary{display:grid;gap:2px;cursor:pointer;min-height:44px;align-content:center}',
    '.c5x-concl{font-size:17px;line-height:1.4;margin:4px 0 10px}.c5x-trn i{font-style:normal;font-size:12px;font-family:var(--mono)}.c5x-trn i.up{color:var(--ok)}.c5x-trn i.down{color:var(--bad)}',
    '.c5x-beta{flex:0 0 auto;font:700 9px/1 var(--mono,monospace);letter-spacing:.08em;padding:3px 5px;border-radius:5px;border:1px solid var(--accent);color:var(--accent);margin-left:6px;align-self:center}',
    '@media (max-width:400px){html[data-theme=oled] header .title{letter-spacing:.03em !important}}',
    '.c5x-betanote{margin:10px 0;padding:10px 12px;border-radius:10px;border:1px solid var(--accent);font-size:14px}',
    '.c5x-updnew b{font-size:16px}.c5x-updnotes{margin:8px 0 0;white-space:pre-line;font-size:14px;color:var(--soft);max-height:220px;overflow:auto;overflow-wrap:anywhere}',
    '.c5x-updbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 8px 8px 14px;margin:0 0 12px;background:var(--panel2);color:var(--text);border:1px solid var(--accent);border-radius:14px;font-size:15px}.c5x-updbar[hidden]{display:none}',
    '.c5x-updbar>span{flex:1;min-width:0}.c5x-updbar button{min-height:44px;padding:0 14px;white-space:nowrap}body.c5x-running .c5x-updbar,body.c5x-big.c5x-running .c5x-updbar{display:none}',
    '#c5xTabs button.c5x-dot{position:relative}#c5xTabs button.c5x-dot::after{content:"";position:absolute;top:8px;left:calc(50% + 9px);width:9px;height:9px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 2px var(--bg,#000)}',
    '.c5x-stat{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-top:10px;text-align:center}',
    '.c5x-stat div{background:var(--panel2);border-radius:8px;padding:8px 4px}.c5x-stat b{display:block;font:600 20px var(--mono);color:var(--text)}',
    '.c5x-stat span{font-size:12px;color:var(--muted)}',
    // Réglages par catégories (v3.8)
    '.c5x-hub{display:grid;gap:10px}',
    '.c5x-cat,.c5x-sumrow{display:flex;align-items:center;gap:14px;width:100%;min-height:78px;padding:14px;text-align:left;border-radius:16px !important;' +
      'background:var(--panel) !important;border:1px solid var(--line) !important;color:var(--text) !important;font:inherit;text-transform:none !important;letter-spacing:0 !important;clip-path:none !important;box-shadow:none !important}',
    '.c5x-cat:active,.c5x-sumrow:active{transform:scale(.985)}',
    '.c5x-cat .ic,.c5x-sumrow .ic{flex:none;width:48px;height:48px;border-radius:14px !important;display:grid;place-items:center;color:var(--accent);' +
      'background:color-mix(in srgb,var(--accent-fill,var(--accent)) 16%,transparent)}',
    '.c5x-cat .ic svg,.c5x-sumrow .ic svg{width:26px;height:26px}',
    '.c5x-cat .tx,.c5x-sumrow .tx{flex:1;min-width:0;display:grid;gap:3px}',
    '.c5x-cat .tx b,.c5x-sumrow .tx b{font-size:17px;font-weight:800;line-height:1.2}',
    '.c5x-cat .tx>span,.c5x-sumrow .tx>span{font-size:14px;line-height:1.35;color:var(--muted);font-weight:500}',
    '.c5x-cat .st{font-style:normal;font-size:13px;font-weight:700;color:var(--accent);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}',
    '.c5x-cat .st:empty{display:none}',
    '.c5x-cat .chev,.c5x-sumrow .chev{flex:none;width:20px;height:20px;color:var(--muted)}',
    '.c5x-sum{display:grid;gap:8px}.c5x-sumrow{min-height:64px;padding:10px 12px;background:var(--panel2) !important}',
    '.c5x-catdesc{margin:-4px 0 0;color:var(--muted);font-size:15px;line-height:1.4}',
    '.c5x-hic svg{width:26px;height:26px;vertical-align:-4px;margin-right:10px;color:var(--accent)}',
    '#c5xPrefs .c5x-top h1{display:flex;align-items:center;min-width:0}',
    '.c5x-hubback{width:100%}',
    '.c5x-sumrow.c5x-fwup{border-color:var(--warn) !important}.c5x-sumrow.c5x-fwup .ic{color:var(--warn);background:color-mix(in srgb,var(--warn) 16%,transparent)}.c5x-sumrow.c5x-fwup .tx b{color:var(--warn)}',
    '.c5x-fwbadge{min-height:0 !important;padding:3px 8px !important;border-radius:999px !important;border:0 !important;background:var(--warn) !important;color:#1a1200 !important;font:800 11px/1 var(--mono) !important;letter-spacing:.04em;text-transform:none !important;box-shadow:none !important;clip-path:none !important}',
    '.c5x-more{margin-top:10px}.c5x-more>summary{display:flex;align-items:center;justify-content:center;min-height:48px;border:1px solid var(--line2);border-radius:12px;cursor:pointer;font-weight:600;color:var(--text);list-style:none}',
    '.c5x-more>summary::-webkit-details-marker{display:none}.c5x-more[open]>summary{margin-bottom:4px}',
    '.c5x-kvs{display:grid}.c5x-kv{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)}',
    '.c5x-kv:last-child{border-bottom:0}.c5x-kv span{color:var(--muted)}.c5x-kv b{text-align:right;color:var(--text);overflow-wrap:anywhere}.c5x-kv b.ok{color:var(--ok)}',
    '.c5x-link{display:flex;align-items:center;justify-content:center;min-height:48px;margin-top:10px;padding:10px 14px;border:1px solid var(--accent-fill,var(--accent));border-radius:12px;color:var(--text) !important;text-decoration:none;font-weight:600;text-align:center}',
    '.c5x-hwl{margin:0;padding-left:20px;line-height:1.45;color:var(--soft)}.c5x-hwl li+li{margin-top:6px}',
    '.c5x-on{color:var(--ok);font-size:12px;text-transform:uppercase;letter-spacing:.06em;margin-left:4px}',
    '.c5x-item button+button{margin-left:0}',
    '#c5xPrefs #setupPilots,#c5xPrefs #signalCard{grid-column:auto !important;grid-row:auto !important}',
    '#c5xSlotSignal #signalCard{background:var(--panel2);margin:0}',
    '#c5xSlotPilots #setupPilots>h2{display:block;margin:0 0 12px;padding:10px 12px;border-left:4px solid var(--accent-fill,var(--accent));border-radius:8px;' +
      'background:color-mix(in srgb,var(--accent-fill,var(--accent)) 18%,transparent);color:var(--text);font-size:14px;font-weight:800;letter-spacing:.09em;text-transform:uppercase}',
    '#c5xSlotSens .seg,#c5xSlotMinLap .stepper{margin-top:0}',
    '#c5xSlotSens>div>h2,#c5xSlotMinLap>div>h2{display:none !important}',
    '#c5xSlotVoice label.check{display:flex;align-items:center;gap:10px;min-height:44px;color:var(--soft)}',
    // Grand chrono
    '#c5xBig{min-height:40px;padding:4px 12px}',
    'body.c5x-big #scrRun .lane{padding:12px 14px}',
    'body.c5x-big #scrRun .lane .clock{font-size:min(calc(var(--bigk,30) * 1vw),44vh);line-height:1;margin:8px 0;text-align:center}',
    'body.c5x-big #scrRun .lanes.n2 .clock{font-size:min(20vw,22vh)}',
    'body.c5x-big #scrRun .lanes.n3 .clock,body.c5x-big #scrRun .lanes.n4 .clock{font-size:min(15vw,13vh)}',
    'body.c5x-big #scrRun .lane .stats{justify-content:space-around;font-size:18px}',
    'body.c5x-big #scrRun .lane .stats b{display:block;font-size:min(12vw,9vh);line-height:1.1}',
    'body.c5x-big #scrRun .lanes.n3 .stats b,body.c5x-big #scrRun .lanes.n4 .stats b{font-size:min(7vw,5vh)}',
    'body.c5x-big #scrRun .lane .name,body.c5x-big #scrRun .lane .lapno{font-size:22px}',
    'body.c5x-big #scrRun .recent,body.c5x-big #scrRun .meter,body.c5x-big #scrRun #signalCard{display:none}',
    'body.c5x-big.c5x-running footer{display:none}',
  ].join("\n");

  function accentColor() {
    if (prefs.accent === "perso" && prefs.customAccent) return prefs.customAccent;
    if (ACCENTS[prefs.accent]) return ACCENTS[prefs.accent].c;
    return THEME_ACCENT[prefs.theme] || null;   // null : bleu d'origine (Classique)
  }
  function applyTheme() {
    var root = document.documentElement, st = root.style;
    root.dataset.theme = prefs.theme;
    var c = accentColor();
    if (c) {
      st.setProperty("--accent", c); st.setProperty("--accent-fill", c); st.setProperty("--accent-fill-hover", c);
      st.setProperty("--accent-dim", "color-mix(in srgb, " + c + " 22%, #000)"); st.setProperty("--accent-ink", inkFor(c));
    } else {
      ["--accent", "--accent-fill", "--accent-fill-hover", "--accent-dim", "--accent-ink"].forEach(function (k) { st.removeProperty(k); });
    }
    var c2 = accent2Color();
    st.setProperty("--accent-2", c2); st.setProperty("--accent-2-ink", inkFor(c2));
    var bg = prefs.theme === "competition" && prefs.bgColor ? bgPalette(prefs.bgColor) : null;
    BG_VARS.forEach(function (k) { if (bg && bg[k]) st.setProperty(k, bg[k]); else st.removeProperty(k); });
    var bar = bg ? bg["--bg"] : BAR[prefs.theme];
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", bar);
    if (N && N.setBars) try { N.setBars(bar, prefs.theme === "soleil"); } catch (e) {}
  }
  // Thème Personnalisé : la couleur choisie donne la teinte du fond (foncé, pour que le texte clair reste lisible)
  // et le halo du dégradé. Sans couleur choisie, rien n'est posé : le thème garde son look d'origine.
  var BG_VARS = ["--bg", "--surface", "--surface-1", "--surface-2", "--surface-inset", "--panel", "--panel2", "--line", "--line2", "--rule", "--rule-strong",
    "--text", "--ink", "--soft", "--ink-2", "--muted", "--ink-3", "--bg-glow", "--bg-glow2", "--bg-glow-k", "--bg-glow2-k"];
  function toHsl(hex) {
    var n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, h = 0, sat = 0;
    if (d) {
      sat = d / (1 - Math.abs(2 * l - 1));
      h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
    }
    return [h, sat, l];
  }
  function hslHex(h, sat, l) {
    l = Math.max(0, Math.min(1, l)); sat = Math.max(0, Math.min(1, sat));
    var c = (1 - Math.abs(2 * l - 1)) * sat, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    var rgb = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return "#" + rgb.map(function (v) { return ("0" + Math.round((v + m) * 255).toString(16)).slice(-2); }).join("");
  }
  function bgPalette(hex) {
    var c = toHsl(hex), h = c[0], sat = Math.min(c[1], 0.75), lb = Math.max(0.035, Math.min(c[2], 0.16)), f = Math.min(1, sat / 0.5);
    var H = function (sa, l) { return hslHex(h, sa, l); };
    var base = H(sat, lb), p1 = H(sat, lb + 0.039), p2 = H(sat, lb + 0.075), l1 = H(sat, lb + 0.125), l2 = H(sat, lb + 0.205);
    var t1 = H(f, 0.96), t2 = H(0.4 * f, 0.84), t3 = H(0.23 * f, 0.61);
    return { "--bg": base, "--surface": base, "--surface-1": p1, "--surface-2": p2, "--surface-inset": H(sat, lb * 0.9), "--panel": p1, "--panel2": p2,
      "--line": l1, "--line2": l2, "--rule": l1, "--rule-strong": l2, "--text": t1, "--ink": t1, "--soft": t2, "--ink-2": t2, "--muted": t3, "--ink-3": t3,
      "--bg-glow": hex, "--bg-glow2": hueShift(hex, 40), "--bg-glow-k": "28%", "--bg-glow2-k": "18%" };
  }
  // Texte noir sur les couleurs claires, blanc sur les foncées (couleur perso).
  function inkFor(hex) {
    var n = parseInt(hex.slice(1), 16), ch = [n >> 16, (n >> 8) & 255, n & 255].map(function (v) {
      v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    var L = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    return (L + 0.05) / 0.05 >= 1.05 / (L + 0.05) ? "#0b0b0b" : "#ffffff";
  }
  // Volume des annonces et comportement de la musique (1.1.1), appliqués côté Android.
  function voiceVol() { var v = Number(prefs.voiceVol); return isFinite(v) ? Math.max(50, Math.min(300, Math.round(v / 10) * 10)) : 100; }
  function voiceAudio() {
    try { if (N && N.setVoiceVolume) N.setVoiceVolume(voiceVol()); } catch (e) {}
    try { if (N && N.setVoiceDuck) N.setVoiceDuck(prefs.voiceDuck === "pause" ? "pause" : "duck"); } catch (e) {}
  }
  voiceAudio();
  function pilotOneColor() { return accentColor() || "#3987e5"; }
  // Couleur secondaire : celle du thème (accent Auto), sinon l'accent décalé de 55° sur le cercle des
  // couleurs (bleu -> violet, vert -> cyan, orange -> rose…) : elle suit donc aussi la couleur perso.
  function accent2Color() {
    if (prefs.accent === "auto" && THEME_ACCENT2[prefs.theme]) return THEME_ACCENT2[prefs.theme];
    return hueShift(accentColor() || "#3987e5", 55);
  }
  function hueShift(hex, deg) {
    var n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, h = 0, sat = 0;
    if (d) {
      sat = d / (1 - Math.abs(2 * l - 1));
      h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h *= 60;
    }
    h = (h + deg + 360) % 360;
    var c = (1 - Math.abs(2 * l - 1)) * sat, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, rgb;
    rgb = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return "#" + rgb.map(function (v) { return ("0" + Math.round((v + m) * 255).toString(16)).slice(-2); }).join("");
  }

  var themeLink = document.createElement("link");
  themeLink.rel = "stylesheet"; themeLink.href = "c5-themes.css";
  document.head.appendChild(themeLink);

  var styleEl = document.createElement("style");
  styleEl.textContent = css;
  document.head.appendChild(styleEl);
  applyTheme();

  // ---- voix française ----------------------------------------------------------------
  function frNum(s) { return String(s).replace(".", ","); }
  function toFrench(t) {
    var m;
    if (t === "Ready") return "Prêt";
    if (/^Ready\. Fly through the gate/.test(t)) return "Prêts. Passez la porte pour démarrer.";
    if (t === "Go") return "Partez !";
    if ((m = /^(.*?)go$/.exec(t))) return m[1] + "c'est parti";
    if ((m = /^(.*?)lap (\d+), ([\d.]+)(, best( three)?)?$/.exec(t)))
      return m[1] + "tour " + m[2] + ", " + frNum(m[3]) + (m[5] ? ", meilleurs 3 tours" : m[4] ? ", record" : "");
    if ((m = /^(.*, )([\d.]+)(, best( three)?)?$/.exec(t)))   // texte court, quand d'autres pilotes attendent (c5-say.js)
      return m[1] + frNum(m[2]) + (m[4] ? ", meilleurs 3 tours" : m[3] ? ", record" : "");
    if ((m = /^(.*?)finished(, position (\d+))?\. (\d+) laps$/.exec(t)))
      return m[1] + "terminé" + (m[2] ? ", " + (m[3] === "1" ? "première place" : "position " + m[3]) : "") + ". " + m[4] + " tours";
    if (t === "Time's up. Last lap") return "Temps écoulé. Dernier tour";
    if (t === "Signal lost") return "Plus de signal";
    if (t === "Weak signal") return "Signal faible";
    if (t === "One minute left") return "Plus qu'une minute";
    if (t === "30 seconds left") return "Plus que 30 secondes";
    if ((m = /^(.*?)finished(, position (\d+))?\. ([\d.]+) seconds$/.exec(t)))
      return m[1] + "terminé" + (m[2] ? ", " + (m[3] === "1" ? "première place" : "position " + m[3]) : "") + ". " + frNum(m[4]) + " secondes";
    return t;
  }
  var synth = window.speechSynthesis;
  if (synth && synth.speak) {
    var speak0 = synth.speak.bind(synth);
    synth.speak = function (u) {
      var fr = prefs.voiceLang === "fr";
      if (fr) u.text = toFrench(u.text);
      u.lang = fr ? "fr-FR" : "en-US";
      u.rate = prefs.voiceRate;
      speak0(u);
    };
  }
  function testVoice() {
    if (!synth || !window.SpeechSynthesisUtterance) return;
    synth.cancel();
    synth.speak(new SpeechSynthesisUtterance(prefs.voiceLang === "fr" ? "lap 3, 12.4, best" : "lap 3, 12.4, best"));
  }

  // ---- modèles de drone et de gate -------------------------------------------------------------
  var DRONES_KEY = "c5x.drones", GATES_KEY = "c5x.gates", TRACKS_KEY = "c5x.tracks";
  // Pistes (tracés) : les records et la progression se comparent à piste égale.
  function tracks() { return loadJson(TRACKS_KEY, []); }
  function trackName(id) { var x = tracks().filter(function (t) { return t.id === id; })[0]; return x ? x.name : ""; }
  function drones() { return loadJson(DRONES_KEY, []); }
  function gates() { return loadJson(GATES_KEY, []); }
  function newId(p) { return p + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
  function droneName(id) { var d = drones().filter(function (x) { return x.id === id; })[0]; return d ? d.name : null; }
  function droneOptions(sel) {
    var en = window.C5LANG === "en";
    return '<option value="">' + (en ? "Drone: not set" : "Drone : non précisé") + "</option>" +
      drones().map(function (d) { return '<option value="' + esc(d.id) + '"' + (d.id === sel ? " selected" : "") + ">" + esc(d.name) + "</option>"; }).join("") +
      '<option value="__manage">' + (en ? "+ Add / manage drones…" : "+ Ajouter / gérer les drones…") + "</option>";
  }
  function saveGate(name, enter, exit) {
    var g = gates(), key = name.trim().toLowerCase();
    var found = g.filter(function (x) { return x.name.trim().toLowerCase() === key; })[0];
    if (found) { found.name = name.trim(); found.enter = enter; found.exit = exit; found.date = Date.now(); }
    else { found = { id: newId("g"), name: name.trim(), enter: enter, exit: exit, date: Date.now() }; g.push(found); }
    saveJson(GATES_KEY, g);
    return found.id;
  }
  function gateName(id) { var x = gates().filter(function (g) { return g.id === id; })[0]; return x ? x.name : ""; }
  function nb1(v) { return window.C5LANG === "en" ? v.toFixed(1) : v.toFixed(1).replace(".", ","); }

  // Pilote sélectionné dans « Paramètres de session » : c'est son drone que le sélecteur « Drone » montre et change.
  var selPilot = 0, delPilot = -1, delTimer = null, editPilot = -1, forceChips = false, addOpen = false;
  // Carte « Paramètres de session » (écran Chrono) : drone du pilote sélectionné, gate et piste.
  function syncQuick() {
    var dSel = $("c5xQDrone"), gSel = $("c5xQGate"), tSel = $("c5xQTrack");
    if (!dSel || !hooks.quick) return;
    if (tSel && document.activeElement !== tSel) {
      var ts = tracks();
      if (prefs.track && !trackName(prefs.track)) { prefs.track = ""; savePrefs(); }
      tSel.innerHTML = '<option value="">' + L("Aucune piste précisée", "No track set") + "</option>" +
        ts.map(function (t) { return '<option value="' + esc(t.id) + '"' + (t.id === prefs.track ? " selected" : "") + ">" + esc(t.name) + "</option>"; }).join("") +
        '<option value="__manage">' + L("+ Ajouter / gérer les pistes…", "+ Add / manage tracks…") + "</option>";
    }
    if (selPilot > (summary() || { pilots: [0] }).pilots.length - 1) selPilot = 0;
    var st = hooks.quick(selPilot), en = window.C5LANG === "en", gs = gates();
    $("c5xQDroneLbl").textContent = st.pilots.length > 1 ? (en ? st.pilots[selPilot] + "'s drone" : "Drone de " + st.pilots[selPilot]) : "Drone";
    if (document.activeElement !== dSel) dSel.innerHTML = droneOptions(st.drone);
    if (document.activeElement !== gSel) {
      var sm = summary(), th0 = sm && sm.thresholds && sm.thresholds[0];
      var curLbl = sm && sm.custom && sm.sens !== "auto" && th0 && !st.gate
        ? (en ? "— custom thresholds (" : "— seuils personnalisés (") + nb1(th0.enterDb) + " / " + nb1(th0.exitDb) + " dB) —"
        : (en ? "— current setting —" : "— réglage actuel —");
      gSel.innerHTML = (gs.length
        ? '<option value="">' + curLbl + "</option>" +
          gs.map(function (g) { return '<option value="' + esc(g.id) + '"' + (g.id === st.gate ? " selected" : "") + ">" + esc(g.name) + " (" + nb1(g.enter) + " / " + nb1(g.exit) + " dB)</option>"; }).join("")
        : '<option value="">' + (sm && sm.custom && sm.sens !== "auto" && th0 && !st.gate ? curLbl + (en ? " · no saved gate" : " · aucune gate enregistrée") : (en ? "No saved gate" : "Aucune gate enregistrée")) + "</option>") +
        '<option value="__calib">' + (en ? "+ Calibrate a gate…" : "+ Calibrer une gate…") + "</option>";
    }
  }
  function scrollToDrones() { var el = $("c5xDrones"); if (el) el.scrollIntoView({ block: "start" }); }
  function openDrones() { openCat("pilots", "c5xDrones"); setTimeout(function () { var i = $("c5xDroneName"); if (i) i.focus(); }, 80); }

  // ---- historique ----------------------------------------------------------------------
  // Historique : lecture prudente (c5-data.js). Un historique illisible n'est jamais
  // écrasé en silence : son texte est d'abord copié (fichier de sauvegarde natif et
  // clé de secours), puis l'appli repart d'une liste vide et le signale.
  var histIssue = null;
  // 1.1.1 : sessions invalides, réparées ou en double : rien n'est effacé. Les invalides partent en
  // quarantaine (QUAR_KEY, comprise dans la sauvegarde complète) avec leurs données brutes, après
  // une copie de sécurité native de tout l'historique d'origine ; les notes s'affichent dans l'Historique.
  var QUAR_KEY = "c5x.history.quarantine", histNotes = [], MIRROR_STALE = "c5x.mirrorStale";
  var NO_COPY = function () { return L("Copie de sécurité impossible (téléphone plein ?) : rien n'a été modifié.", "Safety copy failed (phone full?): nothing was changed."); };
  // 1.0 RC (audit, AN-02) : quand le stockage de la page refuse l'historique (plein), la liste à jour reste
  // ici et dans la copie native ; history() la rend à la place du texte périmé gardé par la page.
  var histMem = null, histRetry = null, histRepairTried = null;
  function histRaw() {
    if (histMem !== null) return histMem;
    try { return localStorage.getItem(HIST_KEY); } catch (e) { return null; }
  }
  function stamp() { return new Date().toISOString().replace(/[:.]/g, "-"); }
  function quarantine(items) {
    var q = [];
    try { q = JSON.parse(localStorage.getItem(QUAR_KEY) || "[]"); if (!Array.isArray(q)) q = []; } catch (e) { q = []; }
    var known = {};
    q.forEach(function (x) { known[JSON.stringify(x.raw)] = 1; });
    items.forEach(function (x) { var k = JSON.stringify(x.raw); if (!known[k]) { known[k] = 1; q.push(x); } });
    localStorage.setItem(QUAR_KEY, JSON.stringify(q));   // lève une exception si le stockage refuse : rien n'est réécrit
    return q.length;
  }
  function history() {
    var raw = histRaw();
    var r = window.C5Data ? C5Data.parseHistory(raw) : { ok: true, list: loadJson(HIST_KEY, []) };
    if (!r.ok && raw) {
      var tag = "history-unreadable-" + stamp() + ".json";
      backup(tag, raw);
      try { localStorage.setItem("c5x.history.unreadable", raw); localStorage.removeItem(HIST_KEY); } catch (e) {}
      histIssue = tag;
    }
    if (r.ok && raw && r.clean === false && raw !== histRepairTried) {   // un seul essai par lancement : pas une copie à chaque écran
      histRepairTried = raw;
      var copy = "history-before-repair-" + stamp() + ".json", now = Date.now();
      try {
        if (backup(copy, raw) === false) throw new Error("copie de sécurité impossible");   // sans copie, rien n'est réécrit
        var items = (r.invalid || []).map(function (x) { return { at: now, why: "invalid", label: x.label, problems: x.problems, raw: x.raw }; })
          .concat((r.duplicates || []).filter(function (d) { return d.identical; }).map(function (d) { return { at: now, why: "duplicate", label: d.label, problems: ["copie identique d'une autre session"], raw: d.raw }; }));
        if (items.length) quarantine(items);
        saveHistory(r.list);   // l'historique d'origine reste dans la copie de sécurité
        (r.invalid || []).forEach(function (x) { histNotes.push(L("Mise de côté (pas effacée) : ", "Set aside (not deleted): ") + x.label + " — " + x.problems.slice(0, 3).join(" ; ")); });
        (r.repaired || []).forEach(function (x) { histNotes.push(L("Réparée : ", "Repaired: ") + x.label + " — " + x.what.join(" ; ")); });
        (r.duplicates || []).forEach(function (d) { histNotes.push((d.identical ? L("Doublon mis de côté : ", "Duplicate set aside: ") : L("Identifiant en double renommé : ", "Duplicate id renamed: ")) + d.label); });
        histNotes.push(L("Copie de l'historique d'origine : « ", "Copy of the original history: “") + copy + L(" ».", "”."));
      } catch (e) {
        histNotes.push(L("Des sessions sont abîmées, mais la mise de côté a échoué : l'historique n'a pas été modifié.", "Some sessions are damaged, but setting them aside failed: the history wasn't changed."));
      }
    }
    return r.list;
  }
  // Ajout d'une session ; au-delà de HIST_MAX sessions, les plus anciennes ne sont plus effacées
  // en silence : elles partent d'abord dans un fichier d'archive natif (1.1.1).
  function addSession(h, s) {
    if (!window.C5Data) return h.concat([s]);
    var out = C5Data.upsert(h, s, HIST_MAX);
    var kept = {};
    out.forEach(function (x) { kept[typeof x.id + ":" + x.id] = 1; });
    var gone = h.filter(function (x) { return x.id !== s.id && !kept[typeof x.id + ":" + x.id]; });
    if (gone.length) {
      var name = "history-archive-" + stamp() + ".json";
      if (!backup(name, JSON.stringify(gone))) return C5Data.upsert(h, s, 0);   // archive non écrite : toutes les sessions restent
      histNotes.push(gone.length + L(" session(s) ancienne(s) archivée(s) dans « ", " old session(s) archived in “") + name + L(" » (limite de ", "” (limit of ") + HIST_MAX + L(" sessions).", " sessions)."));
    }
    return out;
  }
  // Rend vrai si la liste est écrite à au moins un endroit durable (page ou copie native). Sinon elle
  // reste en mémoire, l'utilisateur est prévenu et un nouvel essai a lieu toutes les 30 s.
  function saveHistory(list, quiet) {
    var text = JSON.stringify(list), page = false, copy;
    try { localStorage.setItem(HIST_KEY, text); page = true; histMem = null; } catch (e) { histMem = text; }
    copy = mirrorWrite(text);
    clearTimeout(histRetry); histRetry = null;
    if (page || copy) {
      if (!page && !quiet) toast(L("Stockage de l'appli plein. Tes sessions sont gardées dans la copie de sécurité. Fais une sauvegarde (Réglages › Sauvegarde et restauration), puis supprime d'anciennes sessions.",
        "App storage is full. Your sessions are kept in the safety copy. Make a backup (Settings › Backup and restore), then delete old sessions."), 9000);
      return true;
    }
    if (!quiet) toast(L("Session NON enregistrée : le téléphone n'a plus de place. Libère de l'espace sans fermer l'appli, elle réessaiera toute seule.",
      "Session NOT saved: the phone is out of space. Free up space without closing the app, it will try again by itself."), 12000);
    histRetry = setTimeout(function () {
      if (saveHistory(history(), true)) toast(L("Sessions enregistrées.", "Sessions saved."), 4000);
    }, 30000);
    return false;
  }
  function mirrorWrite(text) {   // copie durable (écriture atomique)
    try { return !!(N && N.historyWrite && N.historyWrite(text)); } catch (e) { return false; }
  }
  // Au démarrage : sessions présentes dans la copie durable mais absentes de la page (fermeture
  // brutale juste après une écriture, stockage de la page vidé) : elles sont remises, jamais perdues.
  function historyMirrorSync() {
    if (!N || !N.historyRead || !window.C5Data) return;
    var m = "";
    try { m = N.historyRead() || ""; } catch (e) { return; }
    var local = history(), stale = false;
    try { stale = localStorage.getItem(MIRROR_STALE) === "1"; } catch (e) {}
    if (stale) {   // restauration dont la copie native n'avait pas pu être écrite : la page fait foi
      if (mirrorWrite(JSON.stringify(local))) { try { localStorage.removeItem(MIRROR_STALE); } catch (e) {} }
      return;
    }
    if (!m) { if (local.length) saveHistory(local); return; }   // première fois : la copie est créée
    var mr = C5Data.parseHistory(m);
    if (!mr.ok) { backup("history-copy-unreadable-" + stamp() + ".json", m); return; }   // gardée à part avant d'être réécrite
    var have = {};
    local.forEach(function (x) { have[typeof x.id + ":" + x.id] = 1; });
    var missing = mr.list.filter(function (x) { return !have[typeof x.id + ":" + x.id]; });
    if (!missing.length) return;
    var merged = local.slice();
    missing.forEach(function (x) { merged = C5Data.upsert(merged, x, 0); });
    saveHistory(merged);
    if (histMem !== null) return;   // stockage plein : normal que la page soit en retard sur la copie, déjà signalé
    histNotes.push(missing.length + L(" session(s) récupérée(s) depuis la copie de sécurité de l'historique.", " session(s) recovered from the history's backup copy."));
  }
  // Copie de sécurité native. true : écrite ; false : échec ; undefined : pas de copie possible ici (version web).
  function backup(name, text) {
    if (!N || !N.backupWrite) return undefined;
    try { return !!N.backupWrite(name, text); } catch (e) { return false; }
  }
  // Piste et gate de la session en cours (session en direct et historique).
  function sessionContext() {
    var o = {};
    if (prefs.track && trackName(prefs.track)) { o.track = prefs.track; o.trackName = trackName(prefs.track); }
    try { var q = hooks.quick ? hooks.quick() : null; if (q && q.gate) { o.gate = q.gate; o.gateName = gateName(q.gate); } } catch (e) {}
    return o;
  }
  // Rend faux si la session n'a pu être écrite nulle part : la page garde alors sa sauvegarde en direct (AN-41).
  function sessionEnded(s) {
    if (!s || !s.pilots || !s.pilots.some(function (p) { return p.laps.length; })) { liveClear(); return true; }
    var h = history();
    if (!s.id) s.id = Date.now();
    s.schema = window.C5Data ? C5Data.SCHEMA : 2;
    var ctx = sessionContext();
    Object.keys(ctx).forEach(function (k) { if (s[k] === undefined) s[k] = ctx[k]; });
    h = addSession(h, s);   // même id : remplacée, jamais en double
    // bilans de réception : le détail seconde par seconde n'est gardé que pour les 40 dernières sessions
    if (window.C5Rx) { var withSeries = 0; for (var hi = h.length - 1; hi >= 0; hi--) { if (h[hi].rx && h[hi].rx.pilots && !h[hi].rx.thinned) { if (++withSeries > 40) { try { h[hi].rx = C5Rx.thin(h[hi].rx); } catch (e) { console.error(e); } } } } }   // un vieux bilan abîmé n'empêche pas d'enregistrer
    lastRx = s; setTimeout(rxResultsButton, 0);
    setTimeout(function () { coachOnSession(s); }, 0);
    var saved = saveHistory(h);
    try { syncRegistry(); } catch (e) { console.error(e); }
    setTimeout(renderRecord, 0);
    return saved;
  }
  // Libellé d'un mode de course (historique, résumé).
  function modeLabel(s) {
    var m = s && s.mode, min = (s && s.timeMin) || 3;
    switch (m) {
      case "race": return L("Course · ", "Race · ") + s.lapsToWin + L(" tours", " laps");
      case "timed": return L("Max de tours · ", "Most laps · ") + min + " min";
      case "bestlap": return L("Meilleur tour · ", "Best lap · ") + min + " min";
      case "consec3": return L("3 consécutifs · ", "3 in a row · ") + min + " min";
      default: return L("Entraînement", "Practice");
    }
  }
  function consec(laps, n) {
    n = n || 3; var best = null;
    for (var k = 0; k + n <= laps.length; k++) {
      var sum = 0; for (var j = k; j < k + n; j++) sum += laps[j];
      if (best === null || sum < best) best = sum;
    }
    return best;
  }
  function stats(laps) {
    if (!laps.length) return { best: null, avg: null };
    var best = Math.min.apply(null, laps), sum = laps.reduce(function (a, b) { return a + b; }, 0);
    return { best: best, avg: sum / laps.length };
  }
  var dateFmt = { format: function (d) {
    return new Intl.DateTimeFormat(window.C5LANG === "en" ? "en-GB" : "fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(d);
  } };

  // ---- Historique (v3.11) : Vue générale, Progression, Comparateur, Records, Sessions ----
  // Les calculs viennent de c5-data.js ; pilotes et drones par identifiant permanent.
  var histTab = "overview", confirmClear = false;
  var hf = { pid: "", drone: "", track: null, period: "all", mode: "*" };   // filtres communs
  var prog = { metric: "best" };
  var cmp = { kind: "pilot", a: "", b: "" };
  var CMP_COL = ["var(--accent)", "#ff9f1c"];

  function droneLabel(key, fallback) {
    if (!key) return L("Sans drone", "No drone");
    if (key.indexOf("n:") === 0) return key.slice(2) || L("Sans drone", "No drone");
    return droneName(key) || fallback || L("Drone supprimé", "Deleted drone");
  }
  function periodFrom(p) { return p === "all" ? 0 : Date.now() - Number(p) * 864e5; }
  function filterFor(extra) {
    var f = { track: hf.track, mode: hf.mode, from: periodFrom(hf.period) };
    if (hf.pid) f.pid = hf.pid;
    if (hf.drone) f.drone = hf.drone;
    Object.keys(extra || {}).forEach(function (k) { f[k] = extra[k]; });
    return f;
  }
  function f2(x) { return x == null || !isFinite(x) ? "–" : x.toFixed(2); }
  function f3(x) { return x == null || !isFinite(x) ? "–" : x.toFixed(3); }
  function pct(x) { return x == null || !isFinite(x) ? "–" : Math.round(x * 100) + " %"; }
  function relBadge(r, nL, nS) {
    var t = nL + " " + L(nL > 1 ? "tours" : "tour", nL === 1 ? "lap" : "laps") + " · " + nS + " session" + (nS > 1 ? "s" : "");
    return '<span class="c5x-rel ' + r + '">' + t + (r === "low" ? L(" · peu de données", " · little data") : "") + "</span>";
  }
  function regularityWord(st) {
    if (st.cv == null) return "";
    return st.cv < 0.03 ? L("très régulier", "very consistent") : st.cv < 0.07 ? L("régulier", "consistent") : st.cv < 0.15 ? L("irrégulier", "inconsistent") : L("très irrégulier", "very inconsistent");
  }
  // Barre de dispersion : meilleur tour (point), quartiles (boîte), médiane (trait).
  function spreadSvg(st, lo, hi) {
    if (!st.n || lo == null || hi == null || hi <= lo) return "";
    var W = 300, x = function (v) { return 6 + (W - 12) * Math.max(0, Math.min(1, (v - lo) / (hi - lo))); };
    var top = Math.min(st.worst, hi);
    return '<svg class="c5x-spread" viewBox="0 0 ' + W + ' 28" role="img" aria-label="' + L("Dispersion des temps", "Lap time spread") + '">' +
      '<line x1="' + x(st.best) + '" x2="' + x(top) + '" y1="14" y2="14" stroke="var(--line2)" stroke-width="2"/>' +
      '<rect x="' + x(st.q1) + '" y="6" width="' + Math.max(2, x(st.q3) - x(st.q1)) + '" height="16" rx="4" fill="color-mix(in srgb,var(--accent) 35%,transparent)" stroke="var(--accent)"/>' +
      '<line x1="' + x(st.median) + '" x2="' + x(st.median) + '" y1="4" y2="24" stroke="var(--text)" stroke-width="2.5"/>' +
      '<circle cx="' + x(st.best) + '" cy="14" r="5" fill="var(--gold,#ffc531)"/></svg>';
  }
  // Courbe(s) dans le temps. lowerIsBetter : l'axe est inversé (plus haut = mieux).
  function lineChart(series, lowerIsBetter, unit) {
    var all = []; series.forEach(function (s) { s.pts.forEach(function (p) { if (isFinite(p.v)) all.push(p); }); });
    if (all.length < 2) return '<p class="muted">' + L("La courbe apparaît à partir de deux sessions.", "The chart appears after two sessions.") + "</p>";
    var W = 400, H = 210, Lm = 50, R = 10, T = 12, B = 26;
    var ys = all.map(function (p) { return p.v; }), ts = all.map(function (p) { return p.date; });
    var lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys), pad = Math.max(unit === "%" ? 0.02 : 0.05, (hi - lo) * 0.15);
    lo -= pad; hi += pad;
    if (unit === "σ" || unit === "%") lo = Math.max(0, lo);   // pas d'écart-type ni de % négatif
    if (unit === "%") hi = Math.min(1, hi);
    var t0 = Math.min.apply(null, ts), t1 = Math.max.apply(null, ts); if (t1 === t0) t1 = t0 + 1;
    var x = function (t) { return Lm + (W - Lm - R) * (t - t0) / (t1 - t0); };
    var y = function (v) { var r = (v - lo) / (hi - lo); return T + (H - T - B) * (lowerIsBetter ? r : 1 - r); };
    var s = '<svg class="c5x-chart" viewBox="0 0 ' + W + " " + H + '" role="img">';
    for (var k = 0; k <= 3; k++) {
      var v = lo + (hi - lo) * k / 3, yy = y(v);
      s += '<line x1="' + Lm + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" stroke="var(--line)" stroke-width="1"/>' +
        '<text x="' + (Lm - 6) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="15" fill="var(--muted)" font-family="var(--mono)">' + (unit === "%" ? Math.round(v * 100) : v.toFixed(unit === "σ" ? 2 : 1)) + "</text>";
    }
    series.forEach(function (sr, si) {
      var pts = sr.pts.filter(function (p) { return isFinite(p.v); });
      if (!pts.length) return;
      // A sous B, plus épais : deux courbes identiques restent visibles toutes les deux
      s += '<polyline fill="none" stroke="' + sr.color + '" stroke-width="' + (series.length > 1 && si === 0 ? 7 : 3) + '" stroke-linejoin="round" points="' + pts.map(function (p) { return x(p.date).toFixed(1) + "," + y(p.v).toFixed(1); }).join(" ") + '"/>';
      pts.forEach(function (p) { s += '<circle cx="' + x(p.date).toFixed(1) + '" cy="' + y(p.v).toFixed(1) + '" r="' + (p.n < 5 ? 3 : 4.5) + '" fill="' + sr.color + '"' + (p.n < 5 ? ' opacity=".5"' : "") + "/>"; });
    });
    var short = new Intl.DateTimeFormat(window.C5LANG === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "short" });
    s += '<text x="' + Lm + '" y="' + (H - 6) + '" font-size="15" fill="var(--muted)">' + short.format(new Date(t0)) + "</text>" +
      '<text x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end" font-size="15" fill="var(--muted)">' + short.format(new Date(t1)) + "</text></svg>";
    return s;
  }

  function renderHistory() {
    var h = history(), box = $("c5xHistBody");
    var notice = histIssue ? '<div class="card" style="border-color:var(--warn)"><p style="color:var(--warn);margin:0">' +
      L("L'ancien historique était illisible : il a été mis de côté (copie de sécurité « ", "The previous history was unreadable: it was set aside (backup copy “") + esc(histIssue) +
      L(" »), rien n'a été effacé.", "”), nothing was deleted.") + "</p></div>" : "";
    var qn = 0;
    try { qn = (JSON.parse(localStorage.getItem(QUAR_KEY) || "[]") || []).length; } catch (e) {}
    if (qn && !histNotes.length) notice += '<div class="card"><p class="muted" style="margin:0">' + qn +
      L(" session(s) abîmée(s) mise(s) de côté : conservée(s) sur le téléphone et dans la sauvegarde complète.", " damaged session(s) set aside: kept on the phone and in the full backup.") + "</p></div>";
    if (histNotes.length) notice += '<div class="card" style="border-color:var(--warn)"><p style="color:var(--warn);margin:0 0 6px"><b>' +
      L("Contrôle de l'historique", "History check") + "</b></p>" + histNotes.slice(0, 8).map(function (t) { return '<p class="muted" style="margin:4px 0;overflow-wrap:anywhere">' + esc(t) + "</p>"; }).join("") +
      (histNotes.length > 8 ? '<p class="muted" style="margin:4px 0">… ' + (histNotes.length - 8) + L(" autre(s)", " more") + "</p>" : "") +
      '<p class="muted" style="margin:6px 0 0">' + L("Les sessions mises de côté restent dans le téléphone et dans la sauvegarde complète.", "Sessions set aside stay on the phone and in the full backup.") + "</p></div>";
    if (!h.length) {
      box.innerHTML = notice + '<div class="card"><p>' + L("Aucune session enregistrée pour l'instant.", "No session saved yet.") + '</p><p class="muted" style="margin-top:8px">' +
        L("Chaque session est sauvegardée pendant qu'elle se déroule et gardée ici, sur ce téléphone.", "Every session is saved while it runs and kept here, on this phone.") + "</p></div>";
      return;
    }
    // pistes présentes : par défaut la plus récente, pour ne pas mélanger les tracés
    var trackIds = [], trackLbl = {};
    h.slice().reverse().forEach(function (s) { var k = s.track || ""; if (trackIds.indexOf(k) < 0) { trackIds.push(k); trackLbl[k] = s.trackName || L("Sans piste", "No track"); } });
    if (hf.track === null || (hf.track !== "*" && trackIds.indexOf(hf.track) < 0)) {
      // piste par défaut : celle choisie au chrono, sinon celle qui a le plus de sessions
      var cnt = {}; h.forEach(function (s) { var k = s.track || ""; cnt[k] = (cnt[k] || 0) + 1; });
      var most = trackIds.slice().sort(function (x, y) { return cnt[y] - cnt[x]; })[0];
      hf.track = trackIds.length < 2 ? "*" : (prefs.track && trackIds.indexOf(prefs.track) >= 0 ? prefs.track : most);
    }
    // pilotes et drones présents
    var pids = [], dids = [];
    h.forEach(function (s) { s.pilots.forEach(function (p) {
      if (!p.laps || !p.laps.length) return;
      if (p.pid && pids.indexOf(p.pid) < 0) pids.push(p.pid);
      var dk = p.drone || ("n:" + (p.droneName || "")); if (dids.indexOf(dk) < 0) dids.push(dk);
    }); });
    var tabs = [["overview", L("Vue générale", "Overview")], ["progress", L("Progression", "Progress")], ["compare", L("Comparateur", "Compare")], ["records", L("Records", "Records")], ["reception", L("Réception", "Reception")], ["sessions", L("Sessions", "Sessions")]];
    var html = notice + '<div class="c5x-htabs" role="tablist">' + tabs.map(function (t) {
      return '<button role="tab" data-htab="' + t[0] + '" class="' + (histTab === t[0] ? "on" : "") + '">' + t[1] + "</button>";
    }).join("") + "</div>";
    // filtres (sauf Records et Sessions)
    var sel = function (id, opts, cur, label) {
      return '<label class="c5x-flt"><span>' + label + '</span><select id="' + id + '">' + opts.map(function (o) {
        return '<option value="' + esc(o[0]) + '"' + (o[0] === cur ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></label>";
    };
    var filtersHtml = '<div class="c5x-flts">' +
      (histTab !== "compare" ? sel("hfPid", [["", L("Tous les pilotes", "All pilots")]].concat(pids.map(function (id) { return [id, pilotName(id)]; })), hf.pid, L("Pilote", "Pilot")) +
        sel("hfDrone", [["", L("Tous les drones", "All drones")]].concat(dids.map(function (id) { return [id, droneLabel(id)]; })), hf.drone, "Drone") : "") +
      sel("hfTrack", [["*", L("Toutes les pistes", "All tracks")]].concat(trackIds.map(function (k) { return [k, trackLbl[k]]; })), hf.track, L("Piste", "Track")) +
      sel("hfPeriod", [["all", L("Depuis le début", "All time")], ["7", L("7 derniers jours", "Last 7 days")], ["30", L("30 derniers jours", "Last 30 days")], ["90", L("3 derniers mois", "Last 3 months")]], hf.period, L("Période", "Period")) +
      sel("hfMode", [["*", L("Tous les types", "All types")], ["practice", L("Entraînement", "Practice")], ["racing", L("Toutes les courses", "All races")], ["race", L("Course (N tours)", "Race (N laps)")],
        ["timed", L("Max de tours", "Most laps")], ["bestlap", L("Meilleur tour", "Best lap")], ["consec3", L("3 consécutifs", "3 in a row")]], hf.mode, L("Type", "Type")) + "</div>";
    var mixWarn = hf.track === "*" && trackIds.length > 1 ? '<p class="c5x-warn">' + L("Plusieurs pistes mélangées : les temps ne sont pas comparables entre eux. Choisis une piste pour comparer.", "Several tracks mixed: times are not comparable. Pick a track to compare.") + "</p>" : "";

    if (histTab === "overview") html += '<div class="card">' + filtersHtml + mixWarn + overviewHtml(h, pids, dids) + "</div>";
    else if (histTab === "progress") html += '<div class="card">' + filtersHtml + mixWarn + progressHtml(h, pids) + "</div>";
    else if (histTab === "compare") html += '<div class="card">' + filtersHtml + compareHtml(h, pids, dids, trackIds) + "</div>";
    else if (histTab === "records") html += recordsHtml(h);
    else if (histTab === "reception") html += '<div class="card">' + filtersHtml + receptionHtml(h, pids) + "</div>";
    else html += sessionsHtml(h);
    box.innerHTML = html;

    box.querySelectorAll("[data-htab]").forEach(function (b) { b.onclick = function () { histTab = b.dataset.htab; renderHistory(); }; });
    var bindSel = function (id, fn) { var e = $(id); if (e) e.onchange = function () { fn(e.value); renderHistory(); }; };
    bindSel("hfPid", function (v) { hf.pid = v; });
    bindSel("hfDrone", function (v) { hf.drone = v; });
    bindSel("hfTrack", function (v) { hf.track = v; });
    bindSel("hfPeriod", function (v) { hf.period = v; });
    bindSel("hfMode", function (v) { hf.mode = v; });
    bindSel("cmpA", function (v) { cmp.a = v; });
    bindSel("cmpB", function (v) { cmp.b = v; });
    var segB = function (id, fn) { var e = $(id); if (e) e.onclick = function (ev) { var b = ev.target.closest("button"); if (!b) return; fn(b.dataset.v); renderHistory(); }; };
    segB("progMetric", function (v) { prog.metric = v; });
    segB("cmpKind", function (v) { cmp.kind = v; cmp.a = cmp.b = ""; });
    segB("rxBy", function (v) { rxCmp.by = v; });
    box.querySelectorAll("[data-rxsess],[data-rxopen]").forEach(function (b) {
      b.onclick = function () { var id = Number(b.dataset.rxsess || b.dataset.rxopen); var ss = history().filter(function (x) { return x.id === id; })[0]; if (ss) openRxReport(ss); };
    });
    if (histTab === "sessions") bindSessions();
  }

  // -- Vue générale : une carte par pilote (et par drone), régularité lisible d'un coup d'œil --
  function overviewHtml(h, pids, dids) {
    var groups = [];
    pids.forEach(function (pid) {
      if (hf.pid && pid !== hf.pid) return;
      var a = C5Data.aggregate(C5Data.rows(h, filterFor({ pid: pid })));
      if (a.nLaps) groups.push({ title: pilotName(pid), sub: "", a: a });
    });
    var dg = [];
    dids.forEach(function (d) {
      if (hf.drone && d !== hf.drone) return;
      var a = C5Data.aggregate(C5Data.rows(h, filterFor({ drone: d })));
      if (a.nLaps) dg.push({ title: droneLabel(d), sub: "", a: a });
    });
    if (!groups.length) return '<p class="muted">' + L("Aucun tour avec ces filtres.", "No laps with these filters.") + "</p>";
    var lo = Infinity, hi = -Infinity;
    groups.concat(dg).forEach(function (g) { lo = Math.min(lo, g.a.stats.best); hi = Math.max(hi, g.a.stats.q3 + (g.a.stats.q3 - g.a.stats.q1) * 1.5); });
    var card = function (g) {
      var st = g.a.stats;
      return '<div class="c5x-ov"><div class="h"><b>' + esc(g.title) + "</b>" + relBadge(g.a.reliability, g.a.nLaps, g.a.nSessions) + "</div>" +
        '<div class="c5x-ovg">' +
        "<div><span>★ " + L("Meilleur", "Best") + '</span><b class="gold">' + fmt(st.best) + "</b></div>" +
        "<div><span>" + L("Moyenne", "Average") + "</span><b>" + fmt(st.mean) + "</b></div>" +
        "<div><span>" + L("Médiane", "Median") + "</span><b>" + fmt(st.median) + "</b></div>" +
        "<div><span>" + L("Écart-type", "Std dev") + "</span><b>" + (st.sd == null ? "–" : "±" + f2(st.sd)) + "</b></div>" +
        "<div><span>" + L("Proches du record", "Near best") + "</span><b>" + pct(st.nearPb) + "</b></div>" +
        "<div><span>3 " + L("consécutifs", "in a row") + "</span><b>" + fmt(st.consec3) + "</b></div></div>" +
        spreadSvg(st, lo, hi) +
        '<p class="muted c5x-ovn">' + (st.cv != null ? L("Régularité : ", "Consistency: ") + "<b>" + regularityWord(st) + "</b> (" + L("variation ", "variation ") + Math.round(st.cv * 1000) / 10 + " %) · " : "") +
          L("moitié des tours entre ", "half the laps between ") + fmt(st.q1) + L(" et ", " and ") + fmt(st.q3) + " s</p></div>";
    };
    return '<p class="muted" style="margin:4px 0 10px;font-size:13px">' + L("Barre : point doré = meilleur tour, boîte = la moitié des tours, trait = médiane. Une boîte courte = un pilote régulier. « Proches du record » : tours à moins de 5 % du meilleur.",
      "Bar: gold dot = best lap, box = the middle half of laps, line = median. A short box = a consistent pilot. “Near best”: laps within 5% of the best.") + "</p>" +
      '<h3 class="c5x-h3">' + L("Pilotes", "Pilots") + "</h3>" + groups.map(card).join("") + byTrackHtml(h) +
      (dg.length ? '<h3 class="c5x-h3">' + L("Drones", "Drones") + "</h3>" + dg.map(card).join("") : "");
  }
  // 1.0 RC : un pilote choisi, toutes pistes : ses performances piste par piste (les temps ne se
  // comparent qu'à piste égale, d'où un tableau par piste plutôt qu'une moyenne mélangée).
  function byTrackHtml(h) {
    if (!hf.pid || hf.track !== "*") return "";
    var keys = [], lbl = {};
    h.slice().reverse().forEach(function (s) { var k = s.track || ""; if (keys.indexOf(k) < 0) { keys.push(k); lbl[k] = s.trackName || L("Sans piste", "No track"); } });
    if (keys.length < 2) return "";
    var rows = keys.map(function (k) {
      var a = C5Data.aggregate(C5Data.rows(h, filterFor({ track: k })));
      return a.nLaps ? '<div class="c5x-kv"><span>' + esc(lbl[k]) + '<br><span class="muted c5x-small">' + a.nSessions + " session" + (a.nSessions > 1 ? "s" : "") +
        (a.stats.cv != null ? " · " + regularityWord(a.stats) : "") + "</span></span><b style=\"white-space:nowrap\">" +
        '<span class="gold">★ ' + fmt(a.stats.best) + "</span> · " + L("méd. ", "med. ") + fmt(a.stats.median) + "</b></div>" : "";
    }).join("");
    return rows ? '<h3 class="c5x-h3">' + L("Par piste", "By track") + '</h3><div class="c5x-kvs c5x-bytrack">' + rows + "</div>" : "";
  }

  // -- Progression : une mesure par session, tendance seulement si elle est fiable --
  function progressHtml(h, pids) {
    var pid = hf.pid || pids[0];
    if (!pid) return "";
    var a = C5Data.aggregate(C5Data.rows(h, filterFor({ pid: pid })));
    var M = { best: [L("Meilleur tour", "Best lap"), "s", true], mean: [L("Moyenne", "Average"), "s", true], sd: [L("Régularité (σ)", "Consistency (σ)"), "σ", true], nearPb: [L("Proches du record", "Near best"), "%", false] };
    var m = M[prog.metric] ? prog.metric : "best";
    var html = (hf.pid ? "" : '<p class="muted" style="margin:0 0 6px">' + L("Pilote : ", "Pilot: ") + "<b>" + esc(pilotName(pid)) + "</b>" + L(" (choisis-en un autre dans les filtres)", " (pick another in the filters)") + "</p>") +
      seg("progMetric", { best: L("Meilleur", "Best"), mean: L("Moyenne", "Average"), sd: L("Régularité", "Consistency"), nearPb: L("Proches", "Near best") }, m) +
      '<p class="muted" style="margin:8px 0 4px;font-size:13px">' + M[m][0] + L(" par session · plus haut = mieux · points pâles = moins de 5 tours", " per session · higher = better · faint dots = under 5 laps") + "</p>";
    html += lineChart([{ color: "var(--accent)", pts: a.series.map(function (p) { return { date: p.date, v: p[m], n: p.n }; }) }], M[m][2], M[m][1]);
    var tr = C5Data.trend(a.series, m);
    var good = tr && (M[m][2] ? tr.delta < 0 : tr.delta > 0);
    html += '<div class="c5x-stat"><div><b>' + fmt(a.stats.best) + "</b><span>record</span></div><div><b>" + a.nSessions + "</b><span>sessions</span></div><div><b>" + a.nLaps + "</b><span>" + L("tours", "laps") + "</span></div>" +
      "<div><b" + (tr ? ' class="' + (good ? "c5x-up" : "c5x-down") + '"' : "") + ">" +
        (tr ? (m === "nearPb" ? (tr.delta > 0 ? "+" : "−") + Math.round(Math.abs(tr.delta) * 100) + " pts" : (tr.delta > 0 ? "+" : "−") + Math.abs(tr.delta).toFixed(2)) : "–") +
        "</b><span>" + (tr ? L("tendance · ", "trend · ") + tr.k + L(" dernières vs ", " last vs ") + tr.k + L(" premières", " first") : L("tendance : pas assez de données", "trend: not enough data")) + "</span></div></div>";
    if (!tr) html += '<p class="muted" style="font-size:13px;margin-top:8px">' + L("Une tendance n'est affichée qu'avec au moins 4 sessions et ", "A trend is only shown with at least 4 sessions and ") + C5Data.MIN_LAPS + L(" tours de chaque côté : en dessous, l'écart pourrait n'être que du hasard.", " laps on each side: below that, the change could just be chance.") + "</p>";
    return html;
  }

  // -- Comparateur : deux pilotes ou deux drones, mêmes filtres, mêmes pistes --
  function compareHtml(h, pids, dids, trackIds) {
    var opts, kindLbl;
    if (cmp.kind === "drone") {
      opts = [];
      dids.forEach(function (d) { opts.push(["d|" + d, droneLabel(d) + L(" (tous pilotes)", " (all pilots)")]); });
      pids.forEach(function (p) { dids.forEach(function (d) {
        if (C5Data.rows(h, { pid: p, drone: d }).length) opts.push(["pd|" + p + "|" + d, droneLabel(d) + " · " + pilotName(p)]);
      }); });
    } else opts = pids.map(function (p) { return ["p|" + p, pilotName(p)]; });
    var ids = opts.map(function (o) { return o[0]; });
    if (ids.indexOf(cmp.a) < 0) cmp.a = ids[0] || "";
    if (ids.indexOf(cmp.b) < 0 || cmp.b === cmp.a) cmp.b = ids.filter(function (x) { return x !== cmp.a; })[0] || "";
    var html = seg("cmpKind", { pilot: L("Pilotes", "Pilots"), drone: "Drones" }, cmp.kind);
    if (opts.length < 2) return html + '<p class="muted" style="margin-top:10px">' + L("Il faut au moins deux ", "You need at least two ") + (cmp.kind === "drone" ? "drones" : L("pilotes", "pilots")) + L(" avec des tours enregistrés.", " with saved laps.") + "</p>";
    var lab = function (k) { return (opts.filter(function (o) { return o[0] === k; })[0] || ["", "?"])[1]; };
    var selHtml = function (id, cur, col) {
      return '<label class="c5x-flt"><span style="color:' + col + '">● ' + (id === "cmpA" ? "A" : "B") + '</span><select id="' + id + '">' +
        opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === cur ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></label>";
    };
    html += '<div class="c5x-flts" style="margin-top:10px">' + selHtml("cmpA", cmp.a, CMP_COL[0]) + selHtml("cmpB", cmp.b, CMP_COL[1]) + "</div>";
    var toF = function (k) {   // filtres communs (piste, période, type) + l'élément comparé
      var p = k.split("|"), f = { track: hf.track, mode: hf.mode, from: periodFrom(hf.period) };
      if (p[0] === "p") f.pid = p[1]; else if (p[0] === "d") f.drone = p[1]; else { f.pid = p[1]; f.drone = p[2]; }
      return f;
    };
    var fa = toF(cmp.a), fb = toF(cmp.b);
    var r = C5Data.compare(h, fa, fb);
    var warns = [];
    if (r.warn.indexOf("tracks") >= 0) warns.push(L("Ces données viennent de plusieurs pistes : choisis une piste dans les filtres, sinon les temps ne sont pas comparables.", "This data comes from several tracks: pick a track in the filters, otherwise times are not comparable."));
    if (r.warn.indexOf("modes") >= 0) warns.push(L("Les deux n'ont pas couru dans les mêmes types de session : filtre par type pour une comparaison juste.", "The two didn't fly the same session types: filter by type for a fair comparison."));
    if (r.warn.indexOf("few") >= 0) warns.push(L("Peu de tours d'un côté au moins : les écarts sont indicatifs.", "Few laps on at least one side: differences are only indicative."));
    if (!r.a.nLaps || !r.b.nLaps) return html + '<p class="muted" style="margin-top:10px">' + L("Pas de tours pour ", "No laps for ") + esc(!r.a.nLaps ? lab(cmp.a) : lab(cmp.b)) + L(" avec ces filtres (piste, période, type).", " with these filters (track, period, type).") + "</p>";
    html += warns.map(function (w) { return '<p class="c5x-warn">' + w + "</p>"; }).join("");
    var row = function (k, label, fmtFn, lowerBetter) {
      var a = r.a.stats[k], b = r.b.stats[k], d = r.diff[k] || (isFinite(a) && isFinite(b) ? { delta: b - a, winner: a === b ? null : ((lowerBetter ? a < b : a > b) ? "a" : "b") } : null);
      if (k === "nearPb" && d) d.winner = a === b ? null : (a > b ? "a" : "b");
      return '<div class="c5x-cr"><span>' + label + "</span><b" + (d && d.winner === "a" ? ' class="win"' : "") + ">" + fmtFn(a) + "</b><b" + (d && d.winner === "b" ? ' class="win"' : "") + ">" + fmtFn(b) + "</b><i>" +
        (d && k !== "nearPb" ? (d.delta > 0 ? "+" : d.delta < 0 ? "−" : "±") + Math.abs(d.delta).toFixed(2) : d ? (d.delta > 0 ? "+" : "−") + Math.round(Math.abs(d.delta) * 100) + " pts" : "") + "</i></div>";
    };
    html += '<div class="c5x-cmp"><div class="c5x-cr head"><span></span><b style="color:' + CMP_COL[0] + '">' + esc(lab(cmp.a)) + '</b><b style="color:' + CMP_COL[1] + '">' + esc(lab(cmp.b)) + "</b><i>B − A</i></div>" +
      row("best", "★ " + L("Meilleur tour", "Best lap"), fmt, true) + row("mean", L("Moyenne", "Average"), fmt, true) + row("median", L("Médiane", "Median"), fmt, true) +
      row("sd", L("Écart-type", "Std dev"), function (x) { return x == null ? "–" : "±" + f2(x); }, true) + row("consec3", "3 " + L("consécutifs", "in a row"), fmt, true) +
      row("nearPb", L("Proches du record", "Near best"), pct, false) +
      '<div class="c5x-cr"><span>' + L("Régularité", "Consistency") + "</span><b>" + esc(regularityWord(r.a.stats) || "–") + "</b><b>" + esc(regularityWord(r.b.stats) || "–") + "</b><i></i></div>" +
      '<div class="c5x-cr"><span>' + L("Tours · sessions", "Laps · sessions") + "</span><b>" + r.a.nLaps + " · " + r.a.nSessions + "</b><b>" + r.b.nLaps + " · " + r.b.nSessions + "</b><i></i></div></div>" +
      '<p class="muted" style="font-size:13px;margin:6px 0 0">' + L("En vert : le meilleur des deux pour la ligne. Écart B − A en secondes (négatif = B plus rapide).", "In green: the better of the two for that row. B − A gap in seconds (negative = B faster).") + "</p>";
    html += '<p class="muted" style="margin:14px 0 4px;font-size:13px">' + L("Meilleur tour par session · plus haut = plus rapide", "Best lap per session · higher = faster") + "</p>" +
      lineChart([{ color: CMP_COL[0], pts: r.a.series.map(function (p) { return { date: p.date, v: p.best, n: p.n }; }) },
                 { color: CMP_COL[1], pts: r.b.series.map(function (p) { return { date: p.date, v: p.best, n: p.n }; }) }], true, "s");
    html += '<p class="muted" style="margin:14px 0 4px;font-size:13px">' + L("Régularité (σ) par session · plus haut = plus régulier", "Consistency (σ) per session · higher = more consistent") + "</p>" +
      lineChart([{ color: CMP_COL[0], pts: r.a.series.map(function (p) { return { date: p.date, v: p.sd, n: p.n }; }) },
                 { color: CMP_COL[1], pts: r.b.series.map(function (p) { return { date: p.date, v: p.sd, n: p.n }; }) }], true, "σ");
    return html;
  }

  // -- Records par piste (tous pilotes) --
  function recordsHtml(h) {
    var rec = {};
    h.forEach(function (s) {
      var k = s.track || "";
      s.pilots.forEach(function (p) {
        if (!p.laps || !p.laps.length) return;
        var r = rec[k] || (rec[k] = { name: s.trackName || L("Sans piste", "No track"), best: null, bestBy: "", c3: null, c3By: "", n: 0, last: 0 });
        var st = C5Data.stats(C5Data.recLaps(s.mode, p)), who = pilotName(p.pid, p.name) + (p.drone || p.droneName ? " · " + droneLabel(p.drone || ("n:" + (p.droneName || "")), p.droneName) : "");
        if (st.best !== null && (r.best === null || st.best < r.best)) { r.best = st.best; r.bestBy = who; }
        if (st.consec3 !== null && (r.c3 === null || st.consec3 < r.c3)) { r.c3 = st.consec3; r.c3By = who; }
      });
      if (rec[k]) { rec[k].n++; rec[k].last = Math.max(rec[k].last, s.date); }
    });
    var keys = Object.keys(rec).sort(function (x, y) { return rec[y].last - rec[x].last; });
    return '<div class="card"><h2>' + L("Records par piste", "Records by track") + "</h2>" + keys.map(function (k) {
      var r = rec[k];
      return '<div class="c5x-trk"><div class="h"><b>' + esc(r.name) + '</b><span class="muted">' + r.n + " session" + (r.n > 1 ? "s" : "") + "</span></div>" +
        '<div class="c5x-trk-r"><div><span>★ ' + L("Meilleur tour", "Best lap") + "</span><b>" + fmt(r.best) + "</b><i>" + esc(r.bestBy) + "</i></div>" +
        "<div><span>" + L("3 consécutifs", "3 in a row") + "</span><b>" + fmt(r.c3) + "</b><i>" + esc(r.c3By || "–") + "</i></div></div></div>";
    }).join("") + (keys.length === 1 && !keys[0] ? '<p class="muted" style="margin-top:8px">' + L("Choisis une piste dans « Paramètres de session » (écran Chrono) pour séparer les records par tracé.", "Pick a track in “Session settings” (Timer screen) to keep records per layout.") + "</p>" : "") + "</div>";
  }

  // -- Sessions enregistrées --
  function sessionsHtml(h) {
    var html = '<div class="card"><h2>' + L("Sessions", "Sessions") + "</h2>";
    h.slice().reverse().forEach(function (s) {
      html += '<div class="c5x-sess" data-id="' + esc(s.id) + '"><div class="h"><b>' + esc(dateFmt.format(new Date(s.date))) +
        '</b><span class="muted">' + esc(modeLabel(s)) + (s.trackName ? " · " + esc(s.trackName) : "") + "</span>" +
        (s.status === "interrupted" ? '<span class="c5x-tag warn">' + L("interrompue", "interrupted") + "</span>" : "") +
        (s.rx && s.rx.pilots ? '<button class="ghost c5x-rxb" data-rxopen="' + esc(s.id) + '" aria-label="' + L("Bilan de réception", "Reception report") + '">' + L("Réception", "Reception") +
          ((s.rx.checks || []).some(function (c) { return c.level === "warn"; }) ? " ⚠" : "") + "</button>" : "") +
        '<button class="ghost del" data-del="' + esc(s.id) + '" aria-label="' + L("Supprimer cette session", "Delete this session") + '">✕</button></div>';
      s.pilots.forEach(function (p) {
        var st = C5Data.stats(C5Data.recLaps(s.mode, p)), nl = (p.laps || []).length;
        var dn = p.drone || p.droneName ? droneLabel(p.drone || ("n:" + (p.droneName || "")), p.droneName) : "";
        html += '<div class="c5x-p"><b>' + esc(pilotName(p.pid, p.name)) + "</b>" + (dn ? "<span>" + esc(dn) + "</span>" : "") + "<span>" + esc(p.ch || "") + "</span><span>" + nl + " " + L(nl > 1 ? "tours" : "tour", nl === 1 ? "lap" : "laps") +
          '</span><span>' + L("meilleur ", "best ") + '<span class="best">' + fmt(st.best) + "</span></span><span>" + L("moyenne ", "average ") + fmt(st.mean) + "</span>" +
          (p.total != null ? "<span>total " + fmt(p.total) + "</span>" : "") + (p.pidBy === "name" ? '<span class="c5x-tag" title="' + L("Ancienne session rattachée par le nom", "Old session matched by name") + '">' + L("par le nom", "by name") + "</span>" : "") + "</div>";
      });
      html += '<details class="c5x-laps"><summary>' + L("Détail des tours", "Lap details") + "</summary>";
      s.pilots.forEach(function (p) {
        if (!p.laps || !p.laps.length) return;
        var st = C5Data.stats(C5Data.recLaps(s.mode, p)), go1 = C5Data.startLap(s.mode, p);
        html += (s.pilots.length > 1 ? '<p style="margin-top:8px"><b>' + esc(pilotName(p.pid, p.name)) + "</b></p>" : "") +
          "<table><tr><th>" + L("Tour", "Lap") + '</th><th class="num">' + L("Temps", "Time") + "</th></tr>" + p.laps.map(function (t, k) {
            var g1 = go1 && k === 0;   // tour du départ : affiché, hors record
            return '<tr class="' + (t === st.best && !g1 ? "best" : "") + '"><td>' + (k + 1) + (g1 ? L(" (départ)", " (start)") : "") + '</td><td class="num">' + fmt(t) + "</td></tr>";
          }).join("") + "</table>";
      });
      html += "</details></div>";
    });
    html += "</div>";
    return html + '<div class="row"><button id="c5xExport">' + L("Exporter tout (CSV)", "Export all (CSV)") + '</button><button class="danger" id="c5xClear">' +
      (confirmClear ? L("Confirmer l'effacement ?", "Confirm deletion?") : L("Tout effacer", "Delete all")) + "</button></div>";
  }
  function bindSessions() {
    var box = $("c5xHistBody");
    box.querySelectorAll("[data-del]").forEach(function (b) {
      b.onclick = function () {
        if (b.dataset.armed) {
          var id = Number(b.dataset.del);
          saveHistory(history().filter(function (s) { return s.id !== id; }));
          renderHistory();
        } else {
          b.dataset.armed = "1"; b.textContent = L("Supprimer ?", "Delete?");
          setTimeout(function () { if (b.isConnected) { delete b.dataset.armed; b.textContent = "✕"; } }, 3000);
        }
      };
    });
    $("c5xExport").onclick = exportAll;
    $("c5xClear").onclick = function () {
      if (confirmClear) {
        confirmClear = false;
        if (backup("history-before-clear-" + Date.now() + ".json", JSON.stringify(history())) === false) toast(NO_COPY(), 5000); else saveHistory([]);
        renderHistory(); return;
      }
      confirmClear = true; renderHistory();
      setTimeout(function () { if (confirmClear) { confirmClear = false; if (!$("c5xHistory").hidden) renderHistory(); } }, 4000);
    };
  }

  function exportAll() {
    var csv = function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; };
    var rows = ["date,mode,statut,piste,pilote,id_pilote,drone,canal,tour,temps_s"];
    history().forEach(function (s) {
      var d = new Date(s.date).toISOString();
      s.pilots.forEach(function (p) {
        (p.laps || []).forEach(function (t, k) {
          rows.push([d, s.mode, s.status || "completed", csv(s.trackName), csv(pilotName(p.pid, p.name)), p.pid || "", csv(p.droneName || (p.drone ? droneName(p.drone) : "")), p.ch || "", k + 1, t.toFixed(3)].join(","));
        });
      });
    });
    var name = "historique-fpvgate-" + new Date().toISOString().slice(0, 10) + ".csv";
    if (N && N.saveFile) N.saveFile(name, rows.join("\n") + "\n");
  }



  // ---- pilotes : identifiants permanents (v3.11) ----------------------------------------------
  // Registre c5x.pilots : [{ id, name, legacy? }]. Le nom n'est qu'une étiquette : les
  // sessions, records, statistiques et comparaisons utilisent l'identifiant.
  var PILOTS_KEY = "c5x.pilots", SCHEMA_KEY = "c5x.schema";
  function registry() { return loadJson(PILOTS_KEY, []); }
  function pilotName(pid, fallback) {
    var p = registry().filter(function (x) { return x.id === pid; })[0];
    if (p) return p.name;
    if (fallback) return fallback;
    // Fiche supprimée : les sessions gardent le nom du pilote ; on reprend celui de la session la plus récente.
    var best = null;
    history().forEach(function (s) { (s.pilots || []).forEach(function (q) {
      if (q.pid === pid && q.name && (!best || (s.date || 0) >= best.d)) best = { d: s.date || 0, n: q.name };
    }); });
    return best ? best.n : "?";
  }
  // Les pilotes configurés (écran Chrono) entrent dans le registre ; un renommage s'y reporte.
  function syncRegistry() {
    var cfg = loadJson("c5mk.timer", {}), reg = registry(), changed = false;
    (cfg.pilots || []).forEach(function (p) {
      if (!p.id) return;
      var r = reg.filter(function (x) { return x.id === p.id; })[0];
      if (!r) { reg.push({ id: p.id, name: p.name }); changed = true; }
      else if (r.name !== p.name) { r.name = p.name; delete r.legacy; changed = true; }
    });
    if (changed) saveJson(PILOTS_KEY, reg);
  }
  // Migration unique vers le schéma 2, avec copie préalable de l'historique d'origine.
  function migrateOnce() {
    if (!window.C5Data || Number(loadJson(SCHEMA_KEY, 1)) >= C5Data.SCHEMA) return null;
    var raw = null;
    try { raw = localStorage.getItem(HIST_KEY); } catch (e) {}
    var h = history();
    if (raw) {
      backup("history-before-v2-" + new Date().toISOString().slice(0, 10) + ".json", raw);
      try { if (!localStorage.getItem("c5x.history.bak-v1")) localStorage.setItem("c5x.history.bak-v1", raw); } catch (e) {}
    }
    var cfg = loadJson("c5mk.timer", {});
    var m = C5Data.migrate(h, registry(), cfg.pilots || [], drones());
    if (!saveHistory(m.history)) return null;   // rien d'écrit : la migration sera refaite au prochain lancement
    saveJson(PILOTS_KEY, m.registry);
    saveJson(SCHEMA_KEY, C5Data.SCHEMA);
    return m.report;
  }

  // Correction manuelle : séparer les sessions rattachées par le nom, ou fusionner deux fiches.
  // Rien n'est supprimé : une copie de l'historique est faite avant chaque correction.
  var regSel = { from: "", into: "" }, regArmed = null, regDel = "", regDelTimer = null;
  function regCounts() {
    var c = {};
    history().forEach(function (s) { s.pilots.forEach(function (p) {
      if (!p.pid) return;
      var x = c[p.pid] || (c[p.pid] = { n: 0, byName: 0 });
      x.n++; if (p.pidBy === "name") x.byName++;
    }); });
    return c;
  }
  var TRASH_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>';
  function regHtml() {
    var reg = registry(), c = regCounts();
    var cfgIds = (loadJson("c5mk.timer", {}).pilots || []).map(function (p) { return p.id; });
    if (!reg.length) return "<h2>" + L("Fiches pilotes", "Pilot records") + '</h2><p class="muted">' + L("Aucune fiche pour l'instant.", "No records yet.") + "</p>";
    var html = "<h2>" + L("Fiches pilotes", "Pilot records") + '</h2><p class="muted" style="margin:0 0 8px">' +
      L("Chaque pilote a un identifiant permanent : le renommer garde son historique. Les anciennes sessions ont été rattachées par le nom ; si deux personnes portaient le même nom, sépare-les ici.",
        "Each pilot has a permanent ID: renaming keeps their history. Old sessions were matched by name; if two people shared a name, split them here.") + "</p>";
    reg.forEach(function (p) {
      var x = c[p.id] || { n: 0, byName: 0 };
      html += '<div class="c5x-reg"><div><b>' + esc(p.name) + "</b>" + (cfgIds.indexOf(p.id) >= 0 ? ' <span class="c5x-tag">' + L("au chrono", "on timer") + "</span>" : "") +
        (p.legacy ? ' <span class="c5x-tag">' + L("ancien", "old") + "</span>" : "") +
        '<div class="muted" style="font-size:13px">' + x.n + " session" + (x.n > 1 ? "s" : "") + (x.byName ? " · " + x.byName + L(" rattachée(s) par le nom", " matched by name") : "") + "</div></div>" +
        (x.byName ? '<button class="ghost" data-detach="' + esc(p.id) + '">' + (regArmed === "d" + p.id ? L("Confirmer", "Confirm") : L("Séparer", "Split")) + "</button>" : "") +
        (cfgIds.indexOf(p.id) >= 0 ? "" : '<button class="ghost c5x-regdel" data-regdel="' + esc(p.id) + '" aria-label="' + L("Supprimer la fiche ", "Delete record ") + esc(p.name) + '" title="' + L("Supprimer la fiche", "Delete record") + '">' + TRASH_SVG + "</button>") + "</div>";
      if (regDel === p.id && cfgIds.indexOf(p.id) < 0) {
        html += '<div class="c5x-regconf" role="alertdialog" aria-label="' + L("Confirmer la suppression de la fiche", "Confirm record deletion") + '"><p>' + L("Supprimer la fiche ", "Delete the record of ") + "<b>" + esc(p.name) + "</b> ?<small>" +
          (x.n ? x.n + " session" + (x.n > 1 ? "s" : "") + L(" gardent leur historique, avec le nom du pilote. Rien d'autre n'est supprimé.", " keep their history, with the pilot's name. Nothing else is deleted.")
            : L("Aucune session n'utilise cette fiche.", "No session uses this record.")) + '</small></p><span><button class="ghost" data-regdelno="1">' + L("Annuler", "Cancel") + '</button>' +
          '<button class="c5x-danger" data-regdelyes="' + esc(p.id) + '">' + L("Supprimer la fiche", "Delete record") + "</button></span></div>";
      }
    });
    html += '<p class="muted c5x-small" style="margin:8px 0 0">' + L("Une fiche « au chrono » ne se supprime pas : retire d'abord ce pilote de la séance (écran Chrono).", "A record marked “on timer” can't be deleted: first remove that pilot from the session (Chrono screen).") + "</p>";
    if (reg.length > 1) {
      var opt = function (cur) { return reg.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === cur ? " selected" : "") + ">" + esc(p.name) + "</option>"; }).join(""); };
      if (!regSel.from) regSel.from = reg[reg.length - 1].id;
      if (!regSel.into || regSel.into === regSel.from) regSel.into = (reg.filter(function (p) { return p.id !== regSel.from; })[0] || {}).id;
      html += '<h3 class="c5x-h3">' + L("Fusionner deux fiches", "Merge two records") + "</h3>" +
        '<div class="c5x-flts"><label class="c5x-flt"><span>' + L("Les sessions de", "Sessions of") + '</span><select id="regFrom">' + opt(regSel.from) + "</select></label>" +
        '<label class="c5x-flt"><span>' + L("vont à", "go to") + '</span><select id="regInto">' + opt(regSel.into) + "</select></label></div>" +
        '<button id="regMerge" style="width:100%;margin-top:8px"' + (regSel.from === regSel.into ? " disabled" : "") + ">" +
          (regArmed === "m" ? L("Confirmer la fusion", "Confirm merge") : L("Fusionner", "Merge")) + "</button>" +
        '<p class="muted" style="font-size:13px;margin:6px 0 0">' + L("À utiliser si le même pilote apparaît en double. Les sessions sont déplacées, aucune n'est supprimée.", "Use it if the same pilot appears twice. Sessions are moved, none is deleted.") + "</p>";
    }
    return html;
  }
  function bindReg() {
    var box = $("c5xRegBox"); if (!box) return;
    var redraw = function () { box.innerHTML = regHtml(); bindReg(); };
    var arm = function (k) { regArmed = k; redraw(); setTimeout(function () { if (regArmed === k) { regArmed = null; if (box.isConnected) redraw(); } }, 4000); };
    var snapshot = function (why) {   // faux : copie impossible, la correction n'est pas faite
      if (backup("history-before-" + why + "-" + Date.now() + ".json", JSON.stringify({ history: history(), pilots: registry() })) !== false) return true;
      regArmed = null; toast(NO_COPY(), 5000); redraw(); return false;
    };
    box.querySelectorAll("[data-regdel]").forEach(function (b) {
      b.onclick = function () {
        regDel = b.dataset.regdel; regArmed = null; clearTimeout(regDelTimer);
        regDelTimer = setTimeout(function () { if (regDel) { regDel = ""; if (box.isConnected) redraw(); } }, 8000);
        redraw();
      };
    });
    box.querySelectorAll("[data-regdelno]").forEach(function (b) { b.onclick = function () { regDel = ""; clearTimeout(regDelTimer); redraw(); }; });
    box.querySelectorAll("[data-regdelyes]").forEach(function (b) {
      b.onclick = function () {
        var id = b.dataset.regdelyes; regDel = ""; clearTimeout(regDelTimer);
        var onTimer = (loadJson("c5mk.timer", {}).pilots || []).some(function (q) { return q.id === id; });
        var reg = registry(), f = reg.filter(function (q) { return q.id === id; })[0];
        if (!f || onTimer) { redraw(); return; }   // protection : une fiche utilisée au chrono ne disparaît jamais
        if (!snapshot("delete-record")) return;    // copie de l'historique et des fiches avant toute suppression
        saveJson(PILOTS_KEY, reg.filter(function (q) { return q.id !== id; }));   // l'historique n'est pas touché
        redraw(); renderPrefs();
        toast(L("Fiche « " + f.name + " » supprimée. Les sessions sont conservées.", "Record “" + f.name + "” deleted. Sessions are kept."), 3200);
      };
    });
    box.querySelectorAll("[data-detach]").forEach(function (b) {
      b.onclick = function () {
        var id = b.dataset.detach;
        if (regArmed !== "d" + id) { arm("d" + id); return; }
        if (!snapshot("split")) return;
        var r = C5Data.detachByName(history(), registry(), id);
        saveHistory(r.history); saveJson(PILOTS_KEY, r.registry);
        regArmed = null; redraw();
      };
    });
    var f = $("regFrom"), t = $("regInto"), m = $("regMerge");
    if (f) f.onchange = function () { regSel.from = f.value; regArmed = null; redraw(); };
    if (t) t.onchange = function () { regSel.into = t.value; regArmed = null; redraw(); };
    if (m) m.onclick = function () {
      if (regSel.from === regSel.into) return;
      if (regArmed !== "m") { arm("m"); return; }
      // une fiche encore utilisée au chrono ne disparaît pas du registre
      var inCfg = (loadJson("c5mk.timer", {}).pilots || []).some(function (p) { return p.id === regSel.from; });
      if (!snapshot("merge")) return;
      var r = C5Data.mergePilots(history(), registry(), regSel.from, regSel.into);
      var reg = r.registry;
      if (inCfg && !reg.some(function (p) { return p.id === regSel.from; })) reg = registry();
      saveHistory(r.history); saveJson(PILOTS_KEY, reg);
      regArmed = null; regSel.from = ""; redraw();
    };
  }

  // ---- sauvegarde complète et restauration (v3.12) -------------------------------------------
  // c5-backup.js fait le format, l'empreinte et les contrôles ; ici l'écran et le stockage.
  var bk = { step: "idle", checked: null, source: "", msg: "", armed: false, busy: false };
  var lsStore = {
    get: function (k) { if (k === HIST_KEY) return histRaw(); try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { localStorage.setItem(k, v); },   // une erreur (stockage plein) remonte : restauration annulée
    remove: function (k) { localStorage.removeItem(k); },
  };
  function bkBuild() { return C5Backup.build(lsStore, { version: appVersion() }); }
  function bkCounts(c) {
    var it = function (n, one, many) { return "<div><b>" + n + "</b><span>" + (n > 1 ? many : one) + "</span></div>"; };
    return '<div class="c5x-bkc">' + it(c.pilots, L("pilote", "pilot"), L("pilotes", "pilots")) + it(c.drones, "drone", "drones") +
      it(c.tracks, L("piste", "track"), L("pistes", "tracks")) + it(c.sessions, "session", "sessions") + "</div>";
  }
  function bkRender() {
    var box = $("c5xBk"); if (!box) return;
    if (!window.C5Backup) { box.innerHTML = '<div class="card">' + L("Module de sauvegarde absent.", "Backup module missing.") + "</div>"; return; }
    var cur = C5Backup.counts(bkBuild().file.data);
    var native = !!(N && N.backupExport);
    var html = '<div class="card c5x-opts"><h2>' + L("Sauvegarder mes données", "Back up my data") + "</h2>" +
      '<p class="muted">' + L("Un fichier avec tout : historique, pilotes et drones (avec leurs identifiants), pistes, gates, réglages du chrono, sensibilité, thème, voix et préférences.", "One file with everything: history, pilots and drones (with their IDs), tracks, gates, timer settings, sensitivity, theme, voice and preferences.") + "</p>" +
      bkCounts(cur) +
      '<div class="c5x-btns"><button class="primary" id="bkSave"' + (native ? "" : " disabled") + ">" + L("Enregistrer le fichier…", "Save the file…") + "</button>" +
      '<button id="bkShare"' + (native ? "" : " disabled") + ">" + L("Envoyer…", "Send…") + "</button></div>" +
      '<p class="muted c5x-small">' + L("« Enregistrer » ouvre le sélecteur Android : mémoire du téléphone, Google Drive, carte SD… « Envoyer » le partage vers un autre téléphone (Quick Share), un PC, un mail. La clé API firmware n'est jamais incluse.",
        "“Save” opens the Android picker: phone storage, Google Drive, SD card… “Send” shares it to another phone (Quick Share), a PC, an email. The firmware API key is never included.") + "</p>" +
      (bk.step === "saved" ? '<p class="c5x-okmsg" role="status">✓ ' + L("Sauvegarde enregistrée et relue.", "Backup saved and checked.") + "</p>" : "") +
      (bk.step === "savefail" ? '<p class="c5x-warn" role="alert">' + L("Sauvegarde non enregistrée : ", "Backup not saved: ") + esc(bk.msg) + "</p>" : "") + "</div>";

    html += '<div class="card c5x-opts"><h2>' + L("Restaurer mes données", "Restore my data") + "</h2>";
    if (bk.step === "checked" && bk.checked) {
      var c = bk.checked.summary;
      var dt = c.createdAt ? new Intl.DateTimeFormat(window.C5LANG === "en" ? "en-GB" : "fr-FR", { dateStyle: "long", timeStyle: "short" }).format(new Date(c.createdAt)) : "?";
      html += '<p class="muted">' + L("Fichier vérifié (empreinte et contenu) : ", "File checked (fingerprint and content): ") + esc(bk.source) + "</p>" +
        '<div class="c5x-kvs">' +
        '<div class="c5x-kv"><span>' + L("Créée le", "Created") + "</span><b>" + esc(dt) + "</b></div>" +
        '<div class="c5x-kv"><span>' + L("Version d'origine", "Original version") + "</span><b>Chrono FPV " + esc(c.appVersion) + L(" · format ", " · format ") + c.formatVersion + "</b></div></div>" +
        bkCounts(c) +
        bk.checked.warnings.map(function (w) { return '<p class="c5x-warn">' + esc(w) + "</p>"; }).join("") +
        '<p class="c5x-warn">' + L("Restaurer remplace toutes les données de ce téléphone par celles du fichier. Une sauvegarde de sécurité de tes données actuelles est faite juste avant : tu pourras revenir en arrière.",
          "Restoring replaces all data on this phone with the file's. A safety backup of your current data is made just before: you can go back.") + "</p>" +
        '<div class="c5x-btns"><button class="danger" id="bkDo">' + (bk.armed ? L("Confirmer : remplacer mes données", "Confirm: replace my data") : L("Restaurer cette sauvegarde", "Restore this backup")) + "</button>" +
        '<button class="ghost" id="bkCancel">' + L("Annuler", "Cancel") + "</button></div>";
    } else {
      html += '<p class="muted">' + L("Choisis un fichier de sauvegarde Chrono FPV : son contenu est vérifié et résumé avant toute modification.", "Pick a Chrono FPV backup file: its content is checked and summarised before anything changes.") + "</p>" +
        '<div class="c5x-btns"><button id="bkPick"' + (native ? "" : " disabled") + ">" + L("Choisir un fichier…", "Choose a file…") + "</button></div>" +
        (bk.step === "bad" ? '<p class="c5x-warn" role="alert">' + esc(bk.msg) + "</p>" : "") +
        (bk.step === "restfail" ? '<p class="c5x-warn" role="alert">' + L("Restauration annulée : ", "Restore cancelled: ") + esc(bk.msg) + "</p>" : "");
    }
    html += "</div>";

    // copies de sécurité (avant restauration, avant migration, historique illisible)
    var list = [];
    try { list = JSON.parse(N && N.backupList ? N.backupList() : "[]"); } catch (e) {}
    html += '<div class="card c5x-opts"><h2>' + L("Copies de sécurité", "Safety copies") + "</h2>" +
      '<p class="muted">' + L("Faites automatiquement par l'appli avant une restauration, une migration ou un effacement. Rien ici n'est effacé par l'appli.", "Made automatically before a restore, a migration or a deletion. The app never deletes these.") + "</p>" +
      (list.length ? list.slice(0, 12).map(function (f) {
        var full = /^avant-restauration|^chrono-fpv/.test(f.name);
        return '<div class="c5x-reg"><div><b style="font-size:14px;word-break:break-all">' + esc(f.name) + '</b><div class="muted c5x-small">' +
          new Intl.DateTimeFormat(window.C5LANG === "en" ? "en-GB" : "fr-FR", { dateStyle: "short", timeStyle: "short" }).format(new Date(f.date)) + " · " + Math.max(1, Math.round(f.size / 1024)) + L(" Ko", " KB") +
          (full ? "" : L(" · copie de l'historique seul", " · history only")) + "</div></div>" +
          '<div class="c5x-btns" style="margin:0;flex:0 0 auto">' + (full ? '<button class="ghost" data-bkres="' + esc(f.name) + '">' + L("Restaurer", "Restore") + "</button>" : "") +
          '<button class="ghost" data-bksend="' + esc(f.name) + '">' + L("Envoyer", "Send") + "</button></div></div>";
      }).join("") : '<p class="muted">' + L("Aucune pour l'instant.", "None yet.") + "</p>") + "</div>";
    box.innerHTML = html;

    var b;
    if ((b = $("bkSave"))) b.onclick = function () {
      var r = bkBuild();
      if (r.problems.length && !confirm(L("Ces données sont illisibles sur ce téléphone et ne seront pas sauvegardées : ", "This data is unreadable on this phone and won't be saved: ") + r.problems.join(", "))) return;
      bk.step = "idle"; N.backupExport(C5Backup.fileName(), r.text);
    };
    if ((b = $("bkShare"))) b.onclick = function () { N.backupShare(C5Backup.fileName(), bkBuild().text); };
    if ((b = $("bkPick"))) b.onclick = function () { bk.step = "idle"; N.backupPick(); };
    if ((b = $("bkCancel"))) b.onclick = function () { bk = { step: "idle" }; bkRender(); };
    if ((b = $("bkDo"))) b.onclick = function () {
      if (!bk.armed) { bk.armed = true; bkRender(); setTimeout(function () { if (bk.armed) { bk.armed = false; bkRender(); } }, 5000); return; }
      bkApply();
    };
    box.querySelectorAll("[data-bkres]").forEach(function (x) { x.onclick = function () { bkInspect(N.backupRead(x.dataset.bkres), x.dataset.bkres); }; });
    box.querySelectorAll("[data-bksend]").forEach(function (x) { x.onclick = function () { N.backupShare(x.dataset.bksend, N.backupRead(x.dataset.bksend)); }; });
  }
  function bkInspect(text, source) {
    var r = C5Backup.inspect(text);
    bk = r.ok ? { step: "checked", checked: r, source: source || "", armed: false } : { step: "bad", msg: r.error };
    bkRender();
    var box = $("c5xBk"); if (box && box.children[1]) box.children[1].scrollIntoView({ block: "start", behavior: "smooth" });
  }
  function bkApply() {
    if (hooks.isRunning && hooks.isRunning()) { bk = { step: "restfail", msg: L("une session est en cours.", "a session is running.") }; bkRender(); return; }
    // 1. copie de sécurité des données actuelles, relue : sans elle, on ne touche à rien
    var safety = bkBuild(), name = "avant-restauration-" + new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19) + ".json";
    var ok = false;
    try { ok = !!(N && N.backupWrite && N.backupWrite(name, safety.text)) && N.backupRead(name) === safety.text; } catch (e) {}
    if (!ok) { bk = { step: "restfail", msg: L("impossible de créer la copie de sécurité de tes données actuelles.", "could not create the safety copy of your current data.") }; bkRender(); return; }
    // 2. remplacement tout-ou-rien
    var r = C5Backup.restore(lsStore, bk.checked);
    if (!r.ok) { bk = { step: "restfail", msg: r.error }; bkRender(); return; }
    // La copie native suit la restauration (AN-04) : sinon les anciennes sessions revenaient au démarrage.
    histMem = null;
    if (N && N.historyWrite && !mirrorWrite(histRaw() || "[]")) { try { localStorage.setItem(MIRROR_STALE, "1"); } catch (e) {} }
    liveClear();
    try { sessionStorage.setItem("c5x.restored", JSON.stringify({ from: bk.source, safety: name, at: Date.now() })); } catch (e) {}
    location.reload();   // la page relit tout (pilotes, réglages, thème) ; une migration éventuelle se fait au démarrage
  }
  function backupEvent(o) {
    if (o.t === "saved") { bk = o.ok ? { step: "saved" } : o.cancel ? { step: "idle" } : { step: "savefail", msg: o.msg || "" }; bkRender(); }
    else if (o.t === "picked") {
      if (!o.ok) { bk = o.cancel ? { step: "idle" } : { step: "bad", msg: L("Lecture du fichier impossible : ", "Could not read the file: ") + (o.msg || "") }; bkRender(); return; }
      bkInspect(N.backupTake(), L("fichier choisi", "chosen file"));
    }
  }
  function restoredNotice() {
    var r = null;
    try { r = JSON.parse(sessionStorage.getItem("c5x.restored")); sessionStorage.removeItem("c5x.restored"); } catch (e) {}
    if (r) toast(L("Données restaurées. Copie de tes anciennes données : ", "Data restored. Copy of your previous data: ") + r.safety, 6000);
  }

  // ---- analyse de la réception (v3.12) ---------------------------------------------------------
  // c5-rx.js analyse les mesures déjà reçues (écoute passive, la détection n'est pas touchée).
  var rxA = null, rxMeta = null, rxLastTick = 0, rxStatus = null, lastRx = null;
  function rxOpts() { return prefs.rx || {}; }
  function rxBegin(pilots, resumed) {
    if (!window.C5Rx) return;
    rxA = C5Rx.create(pilots, rxOpts());
    rxMeta = { receiver: { board: rx.board || null, fw: rx.fw || null, ant: ant.state || null }, partial: !!resumed };
    rxStatus = null; rxChip();
  }
  function rxEnd() {
    if (!rxA) return undefined;
    var r = null;
    try { r = rxA.summary(rxMeta); } catch (e) { console.error(e); }
    rxA = null; rxChip();
    return r && r.records ? r : undefined;
  }
  function rxTick(now) {
    if (!rxA) return;
    var t = Date.now();
    if (t - rxLastTick < 250) return;
    rxLastTick = t;
    var st = rxA.poll(now, prefs.rxAlerts === true);
    rxStatus = st; rxChip();
    st.alerts.forEach(function (a) {
      var s = summary(), name = s && s.pilots.length > 1 && s.pilots[a.i] ? s.pilots[a.i].name + " : " : "";
      var msg = a.kind === "loss" ? L("plus de mesure du récepteur", "no readings from the receiver") : L("passages faibles, proches du seuil", "weak passes, close to the threshold");
      toast("⚠ " + name + msg, 4000, "warn");
      if (prefs.rxAlertVib !== false && N && N.vibratePattern) try { N.vibratePattern("90,80,90"); } catch (e) {}
      if (prefs.rxAlertVoice !== false && hooks.say) try { hooks.say(a.kind === "loss" ? "Signal lost" : "Weak signal"); } catch (e) {}
    });
  }
  var RXL = function () { return { excellent: L("Excellente", "Excellent"), good: L("Bonne", "Good"), medium: L("Moyenne", "Fair"), weak: L("Faible", "Weak"), critical: L("Critique", "Critical") }; };
  var RXC = { excellent: "var(--ok)", good: "color-mix(in srgb,var(--ok) 60%,var(--accent))", medium: "var(--warn)", weak: "#ff8a3d", critical: "var(--bad)" };
  // Pastille « Réception » de l'écran de course : la pire qualité de mesure des pilotes.
  function rxChip() {
    var bar = document.querySelector("#scrRun .runbar"); if (!bar) return;
    var c = $("c5xRxChip");
    if (!c) { c = document.createElement("span"); c.id = "c5xRxChip"; c.className = "c5x-rxchip"; var w = $("runWhat"); if (w) w.insertAdjacentElement("afterend", c); else bar.prepend(c); }
    if (!rxA || !rxStatus) { c.hidden = !rxA; c.className = "c5x-rxchip"; c.innerHTML = '<i></i>' + L("Réception…", "Reception…"); return; }
    var worst = null;
    rxStatus.pilots.forEach(function (p) { if (p.meas && (worst === null || C5Rx.LEVELS.indexOf(p.meas) > C5Rx.LEVELS.indexOf(worst))) worst = p.meas; });
    c.hidden = false;
    c.className = "c5x-rxchip " + (worst || "");
    c.innerHTML = "<i></i>" + (worst ? RXL()[worst] : L("Réception…", "Reception…"));
    c.title = L("Qualité de mesure du récepteur sur les 2 dernières secondes", "Receiver measurement quality over the last 2 seconds");
  }

  // -- bilan d'une session --
  var RX_KIND = function () { return {
    loss: L("Perte de mesure prolongée", "Prolonged loss of readings"), unstable: L("Mesures instables (beaucoup de ratés)", "Unstable readings (many failures)"),
    noise: L("Fond de bruit en hausse (interférence ?)", "Noise floor rising (interference?)"), weakPass: L("Passage faible, proche du seuil", "Weak pass, close to the threshold"),
    clipPass: L("Passage saturé", "Saturated pass"), dropPass: L("Passage nettement plus faible que d'habitude", "Pass much weaker than usual"),
    longLap: L("Tour anormalement long (passage peut-être manqué)", "Unusually long lap (pass possibly missed)"), spikes: L("Pics de bruit proches du seuil (risque de faux tours)", "Noise spikes near the threshold (false lap risk)"),
  }; };
  var RX_CHECK = function () { return {
    noData: [L("Pas assez de mesures pour analyser la réception.", "Not enough readings to analyse reception."), ""],
    linkLoss: [L("Mesures perdues entre la C5 et le téléphone", "Readings lost between the C5 and the phone"), L("Câble USB, adaptateur OTG ou téléphone trop chargé.", "USB cable, OTG adapter or overloaded phone.")],
    fails: [L("Mesures ratées par la C5", "Measurements failed on the C5"), L("Rare en temps normal : si ça dure, redémarre la C5 ou vérifie le firmware.", "Rare normally: if it persists, restart the C5 or check the firmware.")],
    saturation: [L("Saturation au passage", "Saturation at the gate"), L("Le signal dépasse ce que mesure la C5 : antenne de la gate trop près de la trajectoire. Éloigne-la un peu ; les temps restent bons mais la mesure du pic est écrêtée.", "The signal exceeds the C5's range: gate antenna too close to the line. Move it back a little; times stay fine but the peak is clipped.")],
    lowMargin: [L("Passages souvent proches du seuil", "Passes often close to the threshold"), L("Un tour peut être manqué. Refais la calibration de la gate ou baisse la sensibilité d'entrée.", "A lap may be missed. Redo the gate calibration or lower the entry threshold.")],
    floorUnstable: [L("Fond de bruit instable", "Unstable noise floor"), L("Autre émetteur, Wi-Fi ou vidéo proche du canal.", "Another transmitter, Wi-Fi or video near the channel.")],
    spikes: [L("Pics de bruit proches du seuil", "Noise spikes near the threshold"), L("Risque de faux tours : refais la calibration ou augmente le seuil d'entrée.", "False lap risk: redo the calibration or raise the entry threshold.")],
    noPass: [L("Mesures reçues mais aucun passage", "Readings received but no pass"), L("Mauvais canal, drone éteint, ou seuil trop haut : vérifie le canal puis calibre.", "Wrong channel, quad off, or threshold too high: check the channel then calibrate.")],
    fallback: [L("Mode de mesure de secours", "Fallback measuring mode"), L("Signalé par la C5 ; sans effet sur les temps.", "Reported by the C5; no effect on times.")],
  }; };
  function fmtT(t) { if (t == null) return "–"; var m = Math.floor(t / 60); return m + ":" + String(Math.floor(t - 60 * m)).padStart(2, "0"); }
  function rxChecksHtml(rxs, names) {
    var cs = rxs.checks || C5Rx.checks(rxs), T = RX_CHECK();
    if (!cs.length) return '<p class="c5x-okmsg">✓ ' + L("Mesures cohérentes : rien d'anormal dans la liaison ni dans les passages.", "Readings consistent: nothing abnormal in the link or the passes.") + "</p>";
    var calib = cs.some(function (c) { return c.calib; });
    return cs.map(function (c) {
      var t = T[c.k] || [c.k, ""];
      return '<div class="c5x-chk ' + c.level + '"><b>' + (c.i != null && names[c.i] ? esc(names[c.i]) + " · " : "") + t[0] + (c.v != null && (c.k === "linkLoss" || c.k === "fails") ? " (" + c.v + " %)" : "") + "</b><span>" + t[1] + "</span></div>";
    }).join("") + (calib ? '<button class="c5x-gocalib" data-gocalib="1">' + L("Ouvrir la calibration de la gate", "Open the gate calibration") + "</button>" +
      '<p class="muted c5x-small">' + L("Rien n'est modifié automatiquement : c'est toi qui valides les nouveaux seuils.", "Nothing changes automatically: you confirm any new thresholds.") + "</p>" : "");
  }
  function rxChart(p, rxs) {
    var se = p.series; if (!se || !se.mx || se.mx.length < 3) return '<p class="muted">' + L("Courbe non conservée pour cette session (ancienne session allégée).", "Chart not kept for this session (older session, trimmed).") + "</p>";
    var n = se.mx.length, W = 400, H = 170, Lm = 34, R = 6, T = 8, B = 30, band = 8;
    var vals = se.mx.filter(function (v) { return v !== null; }), hi = Math.max(10, Math.max.apply(null, vals.concat([p.enterDb || 0])) * 1.1);
    var x = function (k) { return Lm + (W - Lm - R) * k / Math.max(1, n - 1); }, y = function (v) { return T + (H - T - B - band - 4) * (1 - Math.max(0, v) / hi); };
    var svg = '<svg class="c5x-chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + L("Niveau au-dessus du fond, seconde par seconde", "Level above the floor, second by second") + '">';
    [0, 0.5, 1].forEach(function (f) { var v = hi * f, yy = y(v); svg += '<line x1="' + Lm + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" stroke="var(--line)"/><text x="' + (Lm - 4) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="12" fill="var(--muted)">' + Math.round(v) + "</text>"; });
    if (p.enterDb) svg += '<line x1="' + Lm + '" x2="' + (W - R) + '" y1="' + y(p.enterDb) + '" y2="' + y(p.enterDb) + '" stroke="var(--warn)" stroke-dasharray="5 4"/><text x="' + (W - R) + '" y="' + (y(p.enterDb) - 3) + '" text-anchor="end" font-size="11" fill="var(--warn)">' + L("seuil", "threshold") + "</text>";
    var pts = []; se.mx.forEach(function (v, k) { if (v !== null) pts.push(x(k).toFixed(1) + "," + y(v).toFixed(1)); });
    svg += '<polyline fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" points="' + pts.join(" ") + '"/>';
    p.passes.forEach(function (ps) { if (ps.t == null) return; svg += '<circle cx="' + x(ps.t).toFixed(1) + '" cy="' + y(ps.peak).toFixed(1) + '" r="3.5" fill="' + RXC[ps.level || "good"] + '"/>'; });
    // bande de qualité de mesure, seconde par seconde
    var by = H - B - band + 2, wv = (W - Lm - R) / Math.max(1, n);
    se.q.forEach(function (q, k) { if (q < 0) return; svg += '<rect x="' + (Lm + wv * k).toFixed(1) + '" y="' + by + '" width="' + (wv + 0.6).toFixed(1) + '" height="' + band + '" fill="' + RXC[C5Rx.LEVELS[q]] + '"/>'; });
    (p.anomalies || []).forEach(function (a) { if (a.t == null || a.k === "weakPass") return; svg += '<path d="M' + x(a.t).toFixed(1) + " " + (by - 2) + "l-4 -7h8z" + '" fill="var(--bad)"/>'; });
    svg += '<text x="' + Lm + '" y="' + (H - 6) + '" font-size="12" fill="var(--muted)">0:00</text><text x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end" font-size="12" fill="var(--muted)">' + fmtT(n) + "</text></svg>";
    return svg + '<p class="muted c5x-small">' + L("Courbe : niveau max de chaque seconde au-dessus du fond (dB). Points : passages (couleur = marge au seuil). Bande du bas : qualité de mesure. ▼ : anomalie.",
      "Line: each second's max level above the floor (dB). Dots: passes (colour = margin over the threshold). Bottom band: measurement quality. ▼: anomaly.") + "</p>";
  }
  function rxTimeBar(time) {
    var lv = RXL();
    return '<div class="c5x-qbar">' + C5Rx.LEVELS.map(function (k) { var v = time[k] || 0; return v > 0.001 ? '<i style="width:' + (v * 100).toFixed(1) + "%;background:" + RXC[k] + '" title="' + lv[k] + " " + Math.round(v * 100) + ' %"></i>' : ""; }).join("") + "</div>" +
      '<div class="c5x-qleg">' + C5Rx.LEVELS.map(function (k) { return '<span><i style="background:' + RXC[k] + '"></i>' + lv[k] + " " + Math.round((time[k] || 0) * 100) + " %</span>"; }).join("") + "</div>";
  }
  // Un bilan peut venir d'un fichier importé (AN-08) : aucun de ses textes ne peut porter de balise.
  // Les noms (name) gardent leurs caractères, ils passent par esc() à l'affichage.
  function rxSafe(v, key) {
    if (typeof v === "string") return key === "name" ? v : v.replace(/[<>"'&`]/g, "");
    if (Array.isArray(v)) return v.map(function (x) { return rxSafe(x, key); });
    if (v && typeof v === "object") { var o = {}; Object.keys(v).forEach(function (k) { o[k] = rxSafe(v[k], k); }); return o; }
    return v;
  }
  function rxReportHtml(sess) {
    var r = rxSafe(sess.rx);
    if (!r || !r.pilots || !r.pilots.length) return '<p class="muted">' + L("Pas de bilan de réception pour cette session (enregistrée avant l'arrivée de l'analyse de réception, ou sans mesures).", "No reception report for this session (saved before reception analysis existed, or no readings).") + "</p>";
    var names = r.pilots.map(function (p, i) { return pilotName(p.pid, p.name || (sess.pilots[i] && sess.pilots[i].name)); });
    var rec = r.receiver || {};
    var html = '<div class="card"><h2>' + L("Cohérence des mesures", "Reading consistency") + "</h2>" + rxChecksHtml(r, names) +
      '<p class="muted c5x-small" style="margin-top:10px">' + L("Récepteur", "Receiver") + " : " + esc(recLabel(rec)) +
        (rec.fw ? " · " + esc(rec.fw) : "") + " · " + (r.rateHz ? r.rateHz + L(" mesures/s par pilote", " readings/s per pilot") : "") + (r.lostRecords ? " · " + r.lostRecords + L(" trames perdues", " frames lost") : "") +
        (r.partial ? L(" · bilan depuis la reprise de la session", " · report since the session was resumed") : "") + "</p></div>";
    r.pilots.forEach(function (p, i) {
      var lv = RXL();
      var passLv = {}; p.passes.forEach(function (x) { if (x.level) passLv[x.level] = (passLv[x.level] || 0) + 1; });
      var drops = (p.anomalies || []).filter(function (a) { return a.k === "loss" || a.k === "dropPass" || a.k === "unstable"; }).length;
      html += '<div class="card"><h2>' + esc(names[i]) + "</h2>" +
        '<div class="c5x-ovg">' +
        "<div><span>" + L("Niveau moyen", "Mean level") + "</span><b>" + (p.levelMean == null ? "–" : p.levelMean.toFixed(1)) + "</b></div>" +
        "<div><span>" + L("Minimum", "Minimum") + "</span><b>" + (p.levelMin == null ? "–" : p.levelMin.toFixed(1)) + "</b></div>" +
        "<div><span>" + L("Maximum", "Maximum") + "</span><b>" + (p.levelMax == null ? "–" : p.levelMax.toFixed(1)) + "</b></div>" +
        "<div><span>" + L("Marge médiane", "Median margin") + "</span><b>" + (p.marginMed == null ? "–" : "+" + p.marginMed.toFixed(1)) + "</b></div>" +
        "<div><span>" + L("Chutes importantes", "Major drops") + "</span><b>" + drops + "</b></div>" +
        "<div><span>" + L("Mauvaise réception", "Poor reception") + "</span><b>" + fmtT(p.badS) + "</b></div></div>" +
        '<p class="muted c5x-small">' + L("Niveaux en dB sur l'échelle relative de la C5 (pas des dBm) : à comparer seulement avec le même récepteur, la même antenne et le même gain. Marge = hauteur du pic au-dessus du seuil d'entrée.",
          "Levels in dB on the C5's relative scale (not dBm): only compare with the same receiver, antenna and gain. Margin = peak height over the entry threshold.") + "</p>" +
        '<h3 class="c5x-h3">' + L("Qualité de mesure dans le temps", "Measurement quality over time") + "</h3>" + rxTimeBar(p.time) +
        '<h3 class="c5x-h3">' + L("Passages", "Passes") + " (" + p.passes.length + ")</h3>" +
        '<div class="c5x-qleg">' + ["excellent", "good", "medium", "weak"].map(function (k) { return '<span><i style="background:' + RXC[k] + '"></i>' + lv[k] + " : " + (passLv[k] || 0) + "</span>"; }).join("") +
          (p.rejected && (p.rejected["too-soon"] || p.rejected["too-long"]) ? '<span>' + L("rejetés : ", "rejected: ") + ((p.rejected["too-soon"] || 0) + (p.rejected["too-long"] || 0)) + "</span>" : "") + "</div>" +
        '<h3 class="c5x-h3">' + L("Évolution du signal", "Signal over the session") + "</h3>" + rxChart(p, r) +
        '<h3 class="c5x-h3">' + L("Anomalies", "Anomalies") + "</h3>" + rxAnomHtml(p) + "</div>";
    });
    return html;
  }
  function rxAnomHtml(p) {
    var A = p.anomalies || [];
    if (!A.length) return '<p class="c5x-okmsg">✓ ' + L("Aucune anomalie détectée.", "No anomaly detected.") + "</p>";
    var K = RX_KIND();
    return '<div class="c5x-anoms">' + A.slice(0, 30).map(function (a) {
      var det = a.k === "loss" || a.k === "unstable" || a.k === "noise" ? L("pendant ", "for ") + (a.dur || 0).toFixed(a.dur < 10 ? 1 : 0) + " s" + (a.k === "noise" && a.v ? ", +" + a.v + " dB" : "")
        : a.k === "weakPass" ? L("marge ", "margin ") + (a.v != null ? "+" + a.v.toFixed(1) + " dB" : "")
        : a.k === "dropPass" ? "−" + (a.v || 0).toFixed(1) + L(" dB par rapport à d'habitude", " dB vs usual")
        : a.k === "longLap" ? (a.dur || 0).toFixed(2) + " s (×" + (a.v || 0).toFixed(1) + ")"
        : a.k === "spikes" ? a.v + L(" pic(s)", " spike(s)") : "";
      return '<div class="c5x-an"><span class="t">' + (a.t == null ? "" : fmtT(a.t)) + "</span><b>" + K[a.k] + "</b><span>" + det +
        (a.lap ? " · " + L("tour ", "lap ") + a.lap : a.t == null || a.k === "spikes" ? "" : /Pass$/.test(a.k) ? " · " + L("passage de départ", "start pass") : " · " + L("avant le départ", "before the start")) + "</span></div>";
    }).join("") + (A.length > 30 ? '<p class="muted c5x-small">+' + (A.length - 30) + "</p>" : "") + "</div>";
  }
  // feuille plein écran (bilan de réception), fermée par Retour
  function openSheet(title, html) {
    var o = $("c5xSheet");
    if (!o) { o = document.createElement("div"); o.id = "c5xSheet"; o.className = "c5x-sheet"; document.body.appendChild(o); }
    o.innerHTML = '<div class="c5x-sheet-in"><div class="c5x-top"><button class="ghost" id="c5xSheetBack" aria-label="' + L("Fermer", "Close") + '">←</button><h1>' + title + "</h1></div>" + html + "</div>";
    o.hidden = false; o.scrollTop = 0;
    document.body.classList.add("c5x-sheet-open");
    $("c5xSheetBack").onclick = closeSheet;
    o.querySelectorAll("[data-gocalib]").forEach(function (b) { b.onclick = function () { closeSheet(); openCat("timing", "c5xSlotCalib"); }; });
  }
  function closeSheet() { var o = $("c5xSheet"); if (!o || o.hidden) return false; o.hidden = true; document.body.classList.remove("c5x-sheet-open"); return true; }
  function openRxReport(sess) {
    openSheet(L("Bilan de réception", "Reception report"), '<p class="muted" style="margin:0 0 12px">' + esc(dateFmt.format(new Date(sess.date))) + " · " + esc(modeLabel(sess)) + (sess.trackName ? " · " + esc(sess.trackName) : "") + "</p>" + rxReportHtml(sess));
  }
  var BOARDS = { c5zero: "Waveshare C5-Zero", xiaoc5: "XIAO ESP32-C5", c5mkaio: "C5MK AIO" };
  function recLabel(rc) {
    rc = rc || {};
    var a = rc.ant === "ext" ? "IPEX" : rc.ant === "int" || rc.ant === "old" ? L("antenne intégrée", "built-in antenna") : "";
    return (BOARDS[rc.board] || rc.board || "C5") + (a ? " · " + a : "");
  }
  function rxResultsButton() {
    var csv = $("btnCsv"); if (!csv) return;
    var b = $("c5xRxBtn");
    if (!b) { b = document.createElement("button"); b.id = "c5xRxBtn"; csv.insertAdjacentElement("beforebegin", b); b.onclick = function () { if (lastRx) openRxReport(lastRx); }; }
    b.hidden = !(lastRx && lastRx.rx);
    if (lastRx && lastRx.rx) {
      var cs = lastRx.rx.checks || [];
      b.innerHTML = L("Bilan de réception", "Reception report") + (cs.some(function (c) { return c.level === "warn"; }) ? ' <span class="c5x-tag warn">' + L("à vérifier", "check") + "</span>" : ' <span class="c5x-tag">✓</span>');
    }
  }

  // -- comparaison de la réception (Historique › Réception) --
  var rxCmp = { by: "session" };
  function receptionHtml(h, pids) {
    var rows = [];
    h.slice().reverse().forEach(function (s) {
      if (!s.rx || !s.rx.pilots) return;
      if (hf.track !== "*" && (s.track || "") !== hf.track) return;
      if (hf.mode && hf.mode !== "*" && (hf.mode === "racing" ? s.mode === "practice" : s.mode !== hf.mode)) return;
      if (hf.period !== "all" && s.date < periodFrom(hf.period)) return;
      var srx = rxSafe(s.rx);
      srx.pilots.forEach(function (p, pi) {
        var sp = s.pilots[pi] || {};
        if (hf.pid && (p.pid || sp.pid) !== hf.pid) return;
        var dk = sp.drone || ("n:" + (sp.droneName || ""));
        if (hf.drone && dk !== hf.drone) return;
        rows.push({ s: s, rx: srx, pi: pi, pid: p.pid || sp.pid, drone: dk, track: s.track || "" });
      });
    });
    var html = '<p class="muted c5x-small" style="margin:0 0 8px">' + L("Compare la réception, pas les pilotes : la marge et les pertes dépendent aussi de la place de la gate, de l'antenne, du canal et des autres émetteurs. Les niveaux bruts ne se comparent qu'avec le même récepteur et le même gain.",
      "Compares reception, not pilots: margin and losses also depend on gate position, antenna, channel and other transmitters. Raw levels only compare with the same receiver and gain.") + "</p>";
    if (!rows.length) return html + '<p class="muted">' + L("Aucune session avec bilan de réception pour ces filtres.", "No session with a reception report for these filters.") + "</p>";
    html += seg("rxBy", { session: L("Par session", "By session"), pilot: L("Par pilote", "By pilot"), drone: L("Par drone", "By drone"), receiver: L("Par récepteur", "By receiver") }, rxCmp.by);
    var key = function (r) { return rxCmp.by === "pilot" ? r.pid : rxCmp.by === "drone" ? r.drone : rxCmp.by === "receiver" ? C5Rx.recKey(r.rx.receiver) : String(r.s.id) + "|" + r.pi; };
    var label = function (r) {
      if (rxCmp.by === "pilot") return pilotName(r.pid, r.rx.pilots[r.pi].name);
      if (rxCmp.by === "drone") return droneLabel(r.drone);
      if (rxCmp.by === "receiver") return recLabel(r.rx.receiver);
      return dateFmt.format(new Date(r.s.date)) + " · " + pilotName(r.pid, r.rx.pilots[r.pi].name);
    };
    var groups = [], idx = {};
    rows.forEach(function (r) { var k = key(r); if (!(k in idx)) { idx[k] = groups.length; groups.push({ key: k, label: label(r), items: [], sess: r.s }); } groups[idx[k]].items.push(r); });
    var c = C5Rx.compare(groups.slice(0, 12));
    var W = { receivers: L("Récepteurs ou antennes différents : niveau et marge ne se comparent pas directement.", "Different receivers or antennas: level and margin don't compare directly."),
              gains: L("Gains de mesure différents : les niveaux bruts ne sont pas comparables.", "Different measuring gains: raw levels are not comparable."),
              tracks: L("Plusieurs pistes : la place de la gate change la réception.", "Several tracks: gate placement changes reception."),
              few: L("Moins de 10 passages pour au moins un groupe : écarts indicatifs.", "Fewer than 10 passes for at least one group: differences are only indicative.") };
    html += c.warn.map(function (w) { return '<p class="c5x-warn">' + W[w] + "</p>"; }).join("");
    html += c.groups.map(function (g, gi) {
      var gg = groups[gi];
      return '<div class="c5x-ov"><div class="h"><b>' + esc(g.label) + '</b><span class="c5x-rel' + (g.passes < 10 ? " low" : "") + '">' + g.passes + L(" passages · ", " passes · ") + g.sessions + " session" + (g.sessions > 1 ? "s" : "") + "</span></div>" +
        '<div class="c5x-ovg">' +
        "<div><span>" + L("Marge médiane", "Median margin") + "</span><b>" + (g.marginMed == null ? "–" : "+" + g.marginMed.toFixed(1) + " dB") + "</b></div>" +
        "<div><span>" + L("Passages faibles", "Weak passes") + "</span><b>" + (g.weakPct == null ? "–" : Math.round(g.weakPct * 100) + " %") + "</b></div>" +
        "<div><span>" + L("Pertes / min", "Losses / min") + "</span><b>" + (g.lossPerMin == null ? "–" : g.lossPerMin) + "</b></div></div>" +
        rxTimeBar(g.time) +
        (c.levelComparable && g.floorMed != null ? '<p class="muted c5x-small">' + L("Fond de bruit médian : ", "Median noise floor: ") + g.floorMed.toFixed(1) + " dB</p>" : "") +
        (rxCmp.by === "session" ? '<button class="ghost c5x-small" data-rxsess="' + esc(gg.sess.id) + '" style="margin-top:6px">' + L("Voir le bilan", "View report") + "</button>" : "") + "</div>";
    }).join("");
    return html;
  }

  // -- réglages : Chronométrage › Analyse de la réception --
  function rxSettingsHtml() {
    var o = Object.assign({}, window.C5Rx ? C5Rx.DEFAULTS : {}, prefs.rx || {});
    var num = function (id, v, step, unit, label, hint) {
      return '<label class="c5x-num"><span><b>' + label + "</b><i>" + hint + '</i></span><span class="in"><input type="number" inputmode="decimal" step="' + step + '" id="' + id + '" value="' + v + '">' + unit + "</span></label>";
    };
    return '<label class="check"><input type="checkbox" id="rxAlertChk"' + (prefs.rxAlerts === true ? " checked" : "") + ">" + L("Alertes de réception pendant la course", "Reception alerts during the race") + "</label>" +
      muted(L("Un message discret quand le récepteur ne reçoit plus de mesures, ou après deux passages faibles de suite. Une seule alerte par problème, au plus une toutes les 30 s.",
        "A discreet message when the receiver stops sending readings, or after two weak passes in a row. One alert per problem, at most every 30 s."), 4) +
      '<div id="rxAlertOpts"' + (prefs.rxAlerts === true ? "" : " hidden") + ' style="margin:6px 0 0 30px">' +
        '<label class="check"><input type="checkbox" id="rxVoiceChk"' + (prefs.rxAlertVoice !== false ? " checked" : "") + ">" + L("Annonce vocale", "Voice") + "</label>" +
        '<label class="check"><input type="checkbox" id="rxVibChk"' + (prefs.rxAlertVib !== false ? " checked" : "") + ">" + L("Vibration", "Vibration") + "</label></div>" +
      '<details class="c5x-adv"><summary>' + L("Seuils de l'analyse (avancé)", "Analysis thresholds (advanced)") + "</summary>" +
        muted(L("Les passages sont jugés par rapport à l'écart entre tes seuils d'entrée et de sortie (h). Valeurs par défaut à affiner avec ton matériel.", "Passes are judged against the gap between your entry and exit thresholds (h). Defaults to refine with your hardware."), 4) +
        num("rxPassWeakH", o.passWeakH, 0.5, "× h", L("Passage faible sous", "Weak pass below"), L("marge au-dessus du seuil d'entrée", "margin over the entry threshold")) +
        num("rxPassMediumH", o.passMediumH, 0.5, "× h", L("Passage moyen sous", "Fair pass below"), "") +
        num("rxPassGoodH", o.passGoodH, 0.5, "× h", L("Passage bon sous", "Good pass below"), L("au-delà : excellent", "above: excellent")) +
        num("rxLossS", o.lossS, 0.5, "s", L("Perte prolongée après", "Prolonged loss after"), L("sans aucune mesure valide", "with no valid reading")) +
        num("rxDropDb", o.dropDb, 1, "dB", L("Passage anormalement faible", "Unusually weak pass"), L("sous la médiane des passages précédents", "below the median of earlier passes")) +
        num("rxMeasGood", Math.round(o.measGood * 100), 1, "%", L("Mesure « bonne » dès", "“Good” measuring from"), L("des mesures attendues reçues", "of expected readings received")) +
        num("rxMeasMedium", Math.round(o.measMedium * 100), 1, "%", L("Mesure « moyenne » dès", "“Fair” measuring from"), "") +
        '<button class="ghost" id="rxReset" style="margin-top:8px">' + L("Valeurs par défaut", "Defaults") + "</button></details>";
  }
  function bindRxSettings() {
    var a = $("rxAlertChk"); if (!a) return;
    a.onchange = function () { prefs.rxAlerts = this.checked; savePrefs(); $("rxAlertOpts").hidden = !this.checked; toast(this.checked ? L("Alertes de réception activées", "Reception alerts on") : L("Alertes de réception désactivées", "Reception alerts off"), 1800); };
    $("rxVoiceChk").onchange = function () { prefs.rxAlertVoice = this.checked; savePrefs(); };
    $("rxVibChk").onchange = function () { prefs.rxAlertVib = this.checked; savePrefs(); };
    var map = { rxPassWeakH: ["passWeakH", 1], rxPassMediumH: ["passMediumH", 1], rxPassGoodH: ["passGoodH", 1], rxLossS: ["lossS", 1], rxDropDb: ["dropDb", 1], rxMeasGood: ["measGood", 0.01], rxMeasMedium: ["measMedium", 0.01] };
    Object.keys(map).forEach(function (id) {
      $(id).onchange = function () {
        var v = parseFloat(String(this.value).replace(",", "."));
        prefs.rx = prefs.rx || {};
        if (isFinite(v) && v > 0) prefs.rx[map[id][0]] = v * map[id][1]; else delete prefs.rx[map[id][0]];
        savePrefs();
      };
    });
    $("rxReset").onclick = function () { delete prefs.rx; savePrefs(); var box = $("c5xRxSet"); if (box) { box.innerHTML = "<h2>" + L("Analyse de la réception", "Reception analysis") + "</h2>" + rxSettingsHtml(); bindRxSettings(); box.querySelector("details").open = true; } toast(L("Seuils par défaut rétablis", "Default thresholds restored"), 1800); };
  }

  // ---- Coach FPV (v3.13) ------------------------------------------------------------------------
  // Le moteur (c5-coach.js) calcule tout à partir de l'historique ; ici : l'état conservé
  // (objectifs, programme, observations, recommandations) et l'écran.
  var COACH_KEY = "c5x.coach", coachLast = null;
  var co = { pid: null, ctx: null, tab: "dash", gType: null, gLevel: "medium", progUnit: "week", armed: null };
  function coachLoad() { return window.C5Coach ? C5Coach.migrateState(loadJson(COACH_KEY, null)) : null; }
  function coachSave(st) { saveJson(COACH_KEY, st); }
  // Première ouverture avec un historique existant : le coach l'apprend (observations, recommandations).
  function coachInit() {
    if (!window.C5Coach) return;
    var raw = null; try { raw = localStorage.getItem(COACH_KEY); } catch (e) {}
    if (raw) return;
    try { coachSave(C5Coach.rebuild(history(), Date.now())); } catch (e) { console.error(e); }
  }
  function coachOnSession(s) {
    if (!window.C5Coach || !s || !s.id) return;
    try {
      var r = C5Coach.onSession(coachLoad(), history(), s.id, Date.now());
      coachSave(r.state);
      coachLast = { sid: s.id, results: r.results };
      setTimeout(coachResultsButton, 0);
      r.results.forEach(function (x) {
        x.goals.forEach(function (g) { if (g.done) toast("🎯 " + L("Objectif atteint : ", "Goal reached: ") + C5Coach.GOAL_NAME[g.type], 3500); });
      });
    } catch (e) { console.error(e); }
  }
  var CONF = function () { return { low: L("confiance faible", "low confidence"), medium: L("confiance moyenne", "medium confidence"), high: L("confiance élevée", "high confidence") }; };
  function confChip(c) { return '<span class="c5x-conf ' + esc(c) + '">' + (CONF()[c] || "") + "</span>"; }
  function ctxLabel(c) { return (c.trackName || (c.track ? trackName(c.track) : "") || L("Sans piste", "No track")) + " · " + (c.droneName || droneLabel(c.dk)); }
  function coachPilots() {
    var cfg = loadJson("c5mk.timer", {}), ids = [], h = history();
    (cfg.pilots || []).forEach(function (p) { if (p.id && ids.indexOf(p.id) < 0) ids.push(p.id); });
    // Tous les pilotes enregistrés (fiches du registre c5x.pilots), même sans emplacement actif ni session : même source que partout ailleurs.
    registry().forEach(function (r) { if (r && r.id && ids.indexOf(r.id) < 0) ids.push(r.id); });
    h.forEach(function (s) { s.pilots.forEach(function (p) { if (p.pid && ids.indexOf(p.pid) < 0) ids.push(p.pid); }); });
    return ids;
  }
  function s2c(x) { return x == null || !isFinite(x) ? "–" : fmt(x); }
  function pct0(x) { return x == null || !isFinite(x) ? "–" : Math.round(x * 100) + " %"; }
  function recoHtml(r, compact) {
    if (!r) return "";
    return '<div class="c5x-reco">' + (compact ? "" : '<div class="h"><b>' + L("Recommandation", "Recommendation") + "</b>" + confChip(r.conf) + "</div>") +
      '<dl><dt>' + L("Ce qui a été observé", "What was observed") + "</dt><dd>" + esc(r.observed) + "</dd>" +
      "<dt>" + L("Pourquoi c'est important", "Why it matters") + "</dt><dd>" + esc(r.important) + "</dd>" +
      "<dt>" + L("Ce que tu peux faire", "What you can do") + "</dt><dd>" + esc(r.action) + "</dd>" +
      "<dt>" + L("Comment mesurer", "How to measure it") + "</dt><dd>" + esc(r.measure) + "</dd></dl></div>";
  }
  // Texte d'un objectif dans la langue actuelle (recalculé depuis ses chiffres ; sinon le texte enregistré).
  function goalTxt(g) { try { return (g && g.type && C5Coach.goalText(g)) || (g && g.text) || ""; } catch (e) { return (g && g.text) || ""; } }
  function renderCoach() {
    var box = $("c5xCoachBody"); if (!box) return;
    if (!window.C5Coach) { box.innerHTML = '<div class="card">' + L("Module Coach absent.", "Coach module missing.") + "</div>"; return; }
    var h = history(), st = coachLoad(), pids = coachPilots();
    if (!co.pid || pids.indexOf(co.pid) < 0) co.pid = pids[0] || null;
    if (!co.pid) { box.innerHTML = '<div class="card"><p>' + L("Ajoute un pilote et fais une session : le coach commence à apprendre dès la première.", "Add a pilot and fly a session: the coach starts learning from the first one.") + "</p></div>"; return; }
    var pr = C5Coach.profile(h, co.pid, co.ctx);
    co.ctx = pr.ctx;
    var pst = C5Coach.pilotState(st, co.pid);
    // 1.0 RC : 4 onglets au lieu de 6, sans rien retirer. Le programme est avec les objectifs, l'historique
    // des recommandations avec l'analyse.
    if (co.tab === "program") co.tab = "goals";
    else if (co.tab === "recos") co.tab = "analysis";
    var tabs = [["dash", L("Vue d'ensemble", "Overview")], ["analysis", L("Analyse", "Analysis")], ["goals", L("Objectifs", "Goals")],
                ["progress", L("Progression", "Progress")]];
    var html = '<div class="c5x-flts">' +
      '<label class="c5x-flt"><span>' + L("Pilote", "Pilot") + '</span><select id="coPid">' + pids.map(function (id) { return '<option value="' + esc(id) + '"' + (id === co.pid ? " selected" : "") + ">" + esc(pilotName(id)) + "</option>"; }).join("") + "</select></label>" +
      (pr.contexts.length ? '<label class="c5x-flt"><span>' + L("Piste · drone", "Track · drone") + '</span><select id="coCtx">' + pr.contexts.map(function (c) { return '<option value="' + esc(c.key) + '"' + (c.key === pr.ctx ? " selected" : "") + ">" + esc(ctxLabel(c)) + " (" + c.sessions + ")</option>"; }).join("") + "</select></label>" : "") +
      "</div>" +
      '<div class="c5x-htabs" role="tablist">' + tabs.map(function (t) { return '<button role="tab" data-cotab="' + t[0] + '" class="' + (co.tab === t[0] ? "on" : "") + '">' + t[1] + "</button>"; }).join("") + "</div>";
    if (!pr.sessions) html += '<div class="card"><p>' + L("Pas encore de session exploitable pour ce pilote (au moins 3 tours valides).", "No usable session yet for this pilot (at least 3 valid laps).") + "</p></div>";
    else if (co.tab === "dash") html += coachDash(h, pr, pst);
    else if (co.tab === "analysis") html += coachAnalysis(pr, pst) + coachRecos(pr, pst);
    else if (co.tab === "goals") html += coachGoals(h, pr, pst) + coachProgram(h, pr, pst);
    else html += coachProgress(pr);
    box.innerHTML = html;
    box.querySelectorAll("[data-cotab]").forEach(function (b) { b.onclick = function () { co.tab = b.dataset.cotab; co.armed = null; renderCoach(); }; });
    var e;
    if ((e = $("coPid"))) e.onchange = function () { co.pid = this.value; co.ctx = null; renderCoach(); };
    if ((e = $("coCtx"))) e.onchange = function () { co.ctx = this.value; renderCoach(); };
    if ((e = $("coGType"))) e.onchange = function () { co.gType = this.value; renderCoach(); };
    var lv = $("coGLevel"); if (lv) lv.onclick = function (ev) { var b = ev.target.closest("button"); if (!b) return; co.gLevel = b.dataset.v; renderCoach(); };
    var pu = $("coUnit"); if (pu) pu.onclick = function (ev) { var b = ev.target.closest("button"); if (!b) return; co.progUnit = b.dataset.v; renderCoach(); };
    if ((e = $("coGSet"))) e.onclick = function () {
      var st2 = coachLoad(), g = C5Coach.setGoal(st2, history(), co.pid, co.ctx, co.gType, co.gLevel, Date.now());
      if (g) { coachSave(st2); toast("✓ " + L("Objectif enregistré", "Goal saved"), 1800); co.tab = "goals"; } else toast(L("Pas assez de données pour cet objectif.", "Not enough data for this goal."), 2500, "warn");
      renderCoach();
    };
    box.querySelectorAll("[data-gdel]").forEach(function (b) { b.onclick = function () {
      if (co.armed !== b.dataset.gdel) { co.armed = b.dataset.gdel; b.textContent = L("Confirmer", "Confirm"); return; }
      var st2 = coachLoad(), ps2 = C5Coach.pilotState(st2, co.pid);
      ps2.goals = ps2.goals.filter(function (g) { return g.id !== b.dataset.gdel; }); coachSave(st2); co.armed = null; renderCoach();
    }; });
    box.querySelectorAll("[data-prog]").forEach(function (b) { b.onclick = function () {
      var st2 = coachLoad(), r = C5Coach.startProgram(st2, history(), co.pid, co.ctx, b.dataset.prog, Date.now());
      coachSave(st2); toast(r && r.goal ? "✓ " + L("Programme commencé", "Programme started") : L("Programme commencé : la première cible sera calculée après une session de référence.", "Programme started: the first target comes after a reference session."), 2600);
      co.tab = "goals"; renderCoach();
    }; });
    if ((e = $("coProgStop"))) e.onclick = function () {
      if (co.armed !== "prog") { co.armed = "prog"; this.textContent = L("Confirmer l'arrêt", "Confirm stop"); return; }
      var st2 = coachLoad(), ps2 = C5Coach.pilotState(st2, co.pid);
      if (ps2.program) { ps2.program.status = "stopped"; ps2.program.ended = Date.now(); ps2.goals = ps2.goals.filter(function (g) { return !g.program; }); }
      coachSave(st2); co.armed = null; renderCoach();
    };
    box.querySelectorAll("[data-gopick]").forEach(function (b) { b.onclick = function () { co.tab = "goals"; co.gType = b.dataset.gopick; renderCoach(); }; });
  }
  function lastFor(list, ctx) { for (var k = list.length - 1; k >= 0; k--) if (!ctx || list[k].ctx === ctx) return list[k]; return null; }
  function coachDash(h, pr, pst) {
    var sw = C5Coach.strengths(pr), reco = C5Coach.recommendation(pr, sw, null, null);
    var last = lastFor(pst.recos, pr.ctx);
    var goal = pst.goals.filter(function (g) { return g.ctx === pr.ctx && g.status === "active"; })[0];
    var prog = pst.program && pst.program.ctx === pr.ctx && pst.program.status === "active" ? pst.program : null;
    var trendK = sw.strengths.filter(function (x) { return x.k === "progressing"; })[0] || sw.weaknesses.filter(function (x) { return x.k === "stagnating"; })[0];
    var regL = { very: L("Très régulier", "Very consistent"), good: L("Régulier", "Consistent"), irregular: L("Irrégulier", "Inconsistent"), very_irregular: L("Très irrégulier", "Very inconsistent") };
    var html = '<div class="c5x-dash">' +
      '<div class="card c5x-kpi"><span>' + L("Régularité", "Consistency") + "</span><b>" + (regL[pr.regularity] || "–") + "</b><i>" + (pr.regCv != null ? L("variation ", "variation ") + pct0(pr.regCv) : "") + "</i>" + confChip(pr.conf) + "</div>" +
      '<div class="card c5x-kpi"><span>' + L("Progression récente", "Recent progress") + "</span><b>" +
        (trendK ? (trendK.k === "progressing" ? "↗ " + L("en progrès", "improving") : "→ " + L("palier", "plateau")) : "→ " + L("stable", "steady")) + "</b><i>" +
        (trendK && trendK.k === "progressing" ? "−" + fmt(trendK.data.perSession) + L(" s / session", " s / session") : trendK ? L("pas de record depuis ", "no record for ") + trendK.data.sessions + " sessions" : L("pas de tendance nette", "no clear trend")) + "</i>" +
        confChip(trendK ? trendK.conf : "low") + "</div>" +
      '<div class="card c5x-kpi"><span>' + L("Record", "Best") + '</span><b class="gold">' + s2c(pr.pb) + "</b><i>" + pr.sessions + " sessions · " + pr.laps + L(" tours valides", " valid laps") + "</i></div>" +
      "</div>";
    html += '<div class="card"><h2>' + L("Objectif actuel", "Current goal") + "</h2>" +
      (goal ? '<p class="c5x-goal"><b>' + C5Coach.GOAL_NAME[goal.type] + " · " + C5Coach.LEVEL_NAME[goal.level] + "</b>" + esc(goalTxt(goal)) + "</p>" + (goal.attempts ? '<p class="muted c5x-small">' + goal.attempts + L(" tentative(s) comptée(s)", " attempt(s) counted") + "</p>" : "")
        : '<p class="muted">' + L("Aucun objectif. Le coach propose : ", "No goal. The coach suggests: ") + "<b>" + C5Coach.GOAL_NAME[reco.type] + '</b>.</p><button data-gopick="' + reco.type + '" class="primary" style="width:100%;margin-top:8px">' + L("Choisir un objectif", "Choose a goal") + "</button>") + "</div>";
    html += '<div class="card"><h2>' + L("Dernière analyse", "Latest analysis") + "</h2>" +
      (last ? '<p class="muted c5x-small">' + esc(dateFmt.format(new Date(last.at))) + "</p><p>" + esc(last.conclusion || "") + "</p>" : '<p class="muted">' + L("Elle apparaîtra après ta prochaine session.", "It will appear after your next session.") + "</p>") + "</div>";
    html += '<div class="card"><h2>' + L("Recommandation principale", "Main recommendation") + "</h2>" + recoHtml(reco, false) + "</div>";
    var nextHtml;
    if (prog) {
      var stp = C5Coach.PROGRAMS[prog.kind].steps[prog.step], pg = pst.goals.filter(function (g) { return g.id === prog.goal; })[0];
      nextHtml = '<p><b>' + esc(prog.name) + " · " + L("séance ", "session ") + (prog.step + 1) + "/4</b></p><ul class=\"c5x-tips\">" + stp.tips.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" +
        (pg ? '<p class="c5x-goal"><b>' + L("Cible", "Target") + "</b>" + esc(goalTxt(pg)) + "</p>" : "");
    } else nextHtml = '<p class="muted">' + L("Pas de programme en cours. Programme conseillé : ", "No programme running. Suggested: ") + "<b>" + esc(C5Coach.PROGRAMS[reco.type === "record" ? "progression" : reco.type].name) + '</b>.</p><button data-prog="' + (reco.type === "record" ? "progression" : reco.type) + '" style="width:100%;margin-top:8px">' + L("Commencer ce programme", "Start this programme") + "</button>";
    html += '<div class="card"><h2>' + L("Prochaine séance proposée", "Next suggested session") + "</h2>" + nextHtml + "</div>";
    if (pr.radioSessions) html += '<p class="muted c5x-small">' + pr.radioSessions + L(" session(s) perturbée(s) par la réception sont comptées à part (moins représentatives).", " session(s) disturbed by reception are kept apart (less representative).") + "</p>";
    return html;
  }
  function coachAnalysis(pr, pst) {
    var sw = C5Coach.strengths(pr), T = C5Coach.SW_TEXT;
    var item = function (x, cls) { return '<div class="c5x-sw ' + cls + '"><span>' + esc(T[x.k] ? T[x.k](x.data) : x.k) + "</span>" + confChip(x.conf) + "</div>"; };
    var m = pr.recent || {};
    var html = '<div class="card"><h2>' + L("Profil du pilote", "Pilot profile") + " · " + esc(ctxLabel(pr.contexts.filter(function (c) { return c.key === pr.ctx; })[0] || {})) + "</h2>" +
      '<div class="c5x-ovg">' +
      "<div><span>" + L("Tour médian récent", "Recent median lap") + "</span><b>" + s2c(m.median) + "</b></div>" +
      "<div><span>" + L("Moyenne récente", "Recent average") + "</span><b>" + s2c(m.mean) + "</b></div>" +
      "<div><span>" + L("Écart-type", "Std dev") + "</span><b>" + (m.sd != null ? "±" + m.sd.toFixed(2) : "–") + "</b></div>" +
      "<div><span>" + L("Tours rapides", "Fast laps") + "</span><b>" + pct0(pr.fastShare) + "</b></div>" +
      "<div><span>" + L("Bons tours reproduits", "Good laps repeated") + "</span><b>" + pct0(pr.goodShare) + "</b></div>" +
      "<div><span>" + L("Écart entre sessions", "Session-to-session") + "</span><b>" + pct0(pr.betweenSessions) + "</b></div></div>" +
      '<p class="muted c5x-small">' + L("Récent = 5 dernières sessions sans problème de réception. Tours rapides : à 2 % de ton record. Bons tours reproduits : à 3 % de ton meilleur de la session.",
        "Recent = last 5 sessions without reception problems. Fast laps: within 2% of your record. Good laps repeated: within 3% of the session best.") + "</p></div>";
    html += '<div class="card"><h2>' + L("Points forts", "Strengths") + "</h2>" + (sw.strengths.length ? sw.strengths.map(function (x) { return item(x, "ok"); }).join("") : '<p class="muted">' + L("Pas encore assez de sessions pour l'affirmer.", "Not enough sessions to say yet.") + "</p>") + "</div>";
    html += '<div class="card"><h2>' + L("Axes d'amélioration", "Areas to work on") + "</h2>" + (sw.weaknesses.length ? sw.weaknesses.map(function (x) { return item(x, "warn"); }).join("") : '<p class="muted">' + L("Rien de récurrent pour l'instant.", "Nothing recurring for now.") + "</p>") +
      '<p class="muted c5x-small">' + L("Une tendance n'est retenue que si elle se répète sur plusieurs sessions : une mauvaise session isolée ne change pas ton programme.", "A trend is kept only if it repeats over several sessions: one bad session doesn't change your programme.") + "</p></div>";
    html += '<div class="card"><h2>' + L("Ce que le coach a appris", "What the coach has learned") + "</h2>" +
      (pst.obs.length ? pst.obs.map(function (o) { return '<div class="c5x-sw"><span>' + esc(o.text) + "</span>" + confChip(o.conf) + "</div>"; }).join("") : '<p class="muted">' + L("Aucune habitude assez étayée pour l'instant (il faut plusieurs sessions concordantes).", "No habit backed by enough data yet (several consistent sessions needed).") + "</p>") + "</div>";
    if (pr.tracks.length > 1) html += '<div class="card"><h2>' + L("Régularité par piste", "Consistency by track") + '</h2><p class="muted c5x-small">' + L("Les temps ne se comparent pas d'une piste à l'autre : seule la régularité l'est.", "Times don't compare across tracks: only consistency does.") + "</p>" +
      pr.tracks.map(function (t) { return '<div class="c5x-kv"><span>' + esc(t.name) + " · " + t.sessions + " sessions</span><b>" + pct0(t.cv) + " " + confChip(t.conf) + "</b></div>"; }).join("") + "</div>";
    if (pr.drones.length > 1) html += '<div class="card"><h2>' + L("Drones sur cette piste", "Drones on this track") + "</h2>" +
      pr.drones.map(function (d) { return '<div class="c5x-kv"><span>' + esc(d.name || droneLabel(d.dk)) + " · " + d.sessions + " sessions</span><b>" + L("médiane ", "median ") + s2c(d.median) + " · " + pct0(d.cv) + " " + confChip(d.conf) + "</b></div>"; }).join("") + "</div>";
    return html;
  }
  function coachGoals(h, pr, pst) {
    var sw = C5Coach.strengths(pr), rec = C5Coach.recommendType(pr, sw).type;
    if (!co.gType) co.gType = rec;
    var ps = C5Coach.pilotSessions(h, co.pid), ref = C5Coach.reference(ps, pr.ctx, null);
    var prev = C5Coach.makeGoal(co.gType, co.gLevel, ref, pr.ctx);
    var act = pst.goals.filter(function (g) { return g.ctx === pr.ctx; });
    var html = '<div class="card"><h2>' + L("Objectifs en cours", "Active goals") + "</h2>" + (act.length ? act.map(function (g) {
      return '<div class="c5x-goalrow"><p class="c5x-goal"><b>' + C5Coach.GOAL_NAME[g.type] + " · " + C5Coach.LEVEL_NAME[g.level] + (g.program ? L(" · programme", " · programme") : "") + "</b>" + esc(goalTxt(g)) + "</p>" +
        '<p class="muted c5x-small">' + (g.attempts ? g.attempts + L(" tentative(s) comptée(s)", " attempt(s) counted") : L("pas encore tenté", "not tried yet")) + "</p>" +
        (g.program ? "" : '<button class="ghost" data-gdel="' + esc(g.id) + '">' + L("Retirer", "Remove") + "</button>") + "</div>";
    }).join("") : '<p class="muted">' + L("Aucun.", "None.") + "</p>") + "</div>";
    html += '<div class="card"><h2>' + L("Nouvel objectif", "New goal") + "</h2>" +
      '<label class="c5x-flt"><span>' + L("Type", "Type") + '</span><select id="coGType">' + C5Coach.GOAL_TYPES.map(function (t) { return '<option value="' + t + '"' + (t === co.gType ? " selected" : "") + ">" + C5Coach.GOAL_NAME[t] + (t === rec ? L(" (conseillé)", " (suggested)") : "") + "</option>"; }).join("") + "</select></label>" +
      '<div style="margin-top:10px">' + seg("coGLevel", { easy: L("Facile", "Easy"), medium: L("Intermédiaire", "Medium"), hard: L("Ambitieux", "Ambitious") }, co.gLevel) + "</div>" +
      (prev ? '<p class="c5x-goal" style="margin-top:12px"><b>' + L("Cible", "Target") + "</b>" + esc(C5Coach.goalText(prev)) + "</p>" +
        '<p class="muted c5x-small">' + (prev.basis === "sessions" ? L("Calculé sur tes " + prev.ref.sessions + " dernières sessions : facile ≈ réussi dans 8 sessions sur 10, intermédiaire ≈ 1 sur 2, ambitieux ≈ 1 sur 4.", "Based on your last " + prev.ref.sessions + " sessions: easy ≈ reached 8 times in 10, medium ≈ 1 in 2, ambitious ≈ 1 in 4.")
          : L("Calculé sur tes " + prev.ref.laps + " derniers tours valides.", "Based on your last " + prev.ref.laps + " valid laps.")) + "</p>" +
        '<button class="primary" id="coGSet" style="width:100%;margin-top:10px">' + L("Choisir cet objectif", "Pick this goal") + "</button>"
        : '<p class="muted" style="margin-top:10px">' + L("Pas assez de tours de référence pour cet objectif (il faut au moins 6 tours valides sans problème de réception" + (co.gType === "constance" ? ", et des séries de 6 tours" : "") + ").", "Not enough reference laps for this goal.") + "</p>") +
      '<p class="muted c5x-small">' + L("Pas de pénalité : un objectif non atteint reste en place. Après deux réussites larges, le niveau proposé monte ; après deux échecs, il baisse. Une session perturbée par la réception ne compte pas comme un échec.",
        "No penalty: an unmet goal stays. After two clear successes the suggested level goes up; after two misses it goes down. A session disturbed by reception never counts as a miss.") + "</p></div>";
    var done = pst.done.filter(function (g) { return g.ctx === pr.ctx; }).slice(-15).reverse();
    html += '<div class="card"><h2>' + L("Objectifs atteints", "Goals reached") + " (" + pst.done.filter(function (g) { return g.ctx === pr.ctx; }).length + ")</h2>" + (done.length ? done.map(function (g) {
      return '<div class="c5x-sw ok"><span><b>' + C5Coach.GOAL_NAME[g.type] + " · " + C5Coach.LEVEL_NAME[g.level] + "</b> — " + esc(goalTxt(g)) + "</span><i class=\"muted c5x-small\">" + (g.doneAt ? esc(dateFmt.format(new Date(g.doneAt))) : "") + "</i></div>";
    }).join("") : '<p class="muted">' + L("Pas encore.", "Not yet.") + "</p>") + "</div>";
    return html;
  }
  function coachProgram(h, pr, pst) {
    var p = pst.program && pst.program.ctx === pr.ctx ? pst.program : null;
    var html = "";
    if (p && p.status === "active") {
      var steps = C5Coach.PROGRAMS[p.kind].steps, pg = pst.goals.filter(function (g) { return g.id === p.goal; })[0];
      html += '<div class="card"><h2>' + esc(p.name) + "</h2>" + '<div class="c5x-steps">' + steps.map(function (st, i) {
        return '<div class="c5x-step' + (i < p.step ? " done" : i === p.step ? " cur" : "") + '"><b>' + (i < p.step ? "✓" : i + 1) + "</b><span>" + (st.type === "eval" ? L("Bilan", "Review") : C5Coach.GOAL_NAME[st.type]) + "</span></div>";
      }).join("") + "</div>" +
        "<h3 class=\"c5x-h3\">" + L("Séance ", "Session ") + (p.step + 1) + "</h3><ul class=\"c5x-tips\">" + steps[p.step].tips.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" +
        (pg ? '<p class="c5x-goal"><b>' + L("Cible mesurée", "Measured target") + " · " + C5Coach.LEVEL_NAME[pg.level] + "</b>" + esc(goalTxt(pg)) + "</p>" : steps[p.step].type === "eval" ? "" : '<p class="muted">' + L("La cible sera calculée dès qu'il y aura assez de tours de référence.", "The target comes once there are enough reference laps.") + "</p>") +
        '<p class="muted c5x-small">' + L("Si la cible n'est pas atteinte deux fois, elle est revue à la baisse. Aucune pénalité.", "If the target is missed twice it is eased. No penalty.") + "</p>" +
        (p.history.length ? '<h3 class="c5x-h3">' + L("Séances faites", "Sessions done") + "</h3>" + p.history.slice(-6).reverse().map(function (e) {
          var R = { done: L("cible atteinte → séance suivante", "target reached → next session"), notYet: L("pas encore atteinte", "not reached yet"), eased: L("cible revue à la baisse", "target eased"), notCounted: L("non comptée (réception)", "not counted (reception)"), evaluated: L("bilan fait", "reviewed") };
          return '<div class="c5x-kv"><span>' + esc(dateFmt.format(new Date(e.at))) + " · " + L("séance ", "session ") + (e.step + 1) + "</span><b>" + (R[e.result] || e.result) + "</b></div>";
        }).join("") : "") +
        '<button class="ghost" id="coProgStop" style="width:100%;margin-top:12px">' + L("Arrêter ce programme", "Stop this programme") + "</button></div>";
    }
    if (p && p.status === "completed" && p.evaluation) {
      var b = p.evaluation.before || {}, a = p.evaluation.after || {};
      var row = function (lbl, x, y, f, lower) { var d = x != null && y != null ? y - x : null; return '<div class="c5x-cr"><span>' + lbl + "</span><b>" + f(x) + "</b><b" + (d != null && (lower ? d < 0 : d > 0) ? ' class="win"' : "") + ">" + f(y) + "</b><i>" + (d == null ? "" : (d > 0 ? "+" : "−") + (lbl.indexOf("%") >= 0 ? Math.abs(Math.round(d * 100)) : Math.abs(d).toFixed(2))) + "</i></div>"; };
      html += '<div class="card"><h2>' + L("Bilan du programme", "Programme review") + " · " + esc(p.name) + '</h2><div class="c5x-cmp"><div class="c5x-cr head"><span></span><b>' + L("Départ", "Start") + "</b><b>" + L("Bilan", "Review") + "</b><i>Δ</i></div>" +
        row(L("Tour médian", "Median lap"), b.median, a.median, s2c, true) + row(L("Temps moyen", "Average"), b.mean, a.mean, s2c, true) +
        row(L("Variation (%)", "Variation (%)"), b.cv, a.cv, pct0, true) + row(L("Record", "Best"), b.pb, a.pb, s2c, true) + "</div>" +
        '<p class="muted c5x-small">' + L("Départ : tes sessions avant le programme. Bilan : la séance d'évaluation. Une seule séance peut varier : regarde aussi la Progression.", "Start: your sessions before the programme. Review: the evaluation session. One session can vary: also check Progress.") + "</p></div>";
    }
    var sw = C5Coach.strengths(pr), rec = C5Coach.recommendType(pr, sw).type; if (rec === "record") rec = "progression";
    if (!p || p.status !== "active") html += '<div class="card"><h2>' + L("Choisir un programme", "Choose a programme") + "</h2>" + ["regularity", "constance", "progression", "endurance"].map(function (k) {
      var P = C5Coach.PROGRAMS[k];
      return '<div class="c5x-pgm' + (k === rec ? " rec" : "") + '"><div><b>' + esc(P.name) + "</b>" + (k === rec ? ' <span class="c5x-conf medium">' + L("conseillé", "suggested") + "</span>" : "") +
        '<p class="muted c5x-small">' + P.steps.map(function (st) { return st.type === "eval" ? L("bilan", "review") : C5Coach.GOAL_NAME[st.type].toLowerCase(); }).join(" → ") + "</p></div>" +
        '<button data-prog="' + k + '">' + L("Commencer", "Start") + "</button></div>";
    }).join("") + '<p class="muted c5x-small">' + L("4 séances sur la piste et le drone choisis en haut. Chaque cible est recalculée sur tes derniers tours au début de la séance.", "4 sessions on the track and drone chosen above. Each target is recalculated from your latest laps when the session starts.") + "</p></div>";
    return html;
  }
  function coachProgress(pr) {
    var S = co.progUnit === "month" ? pr.monthly : pr.weekly;
    var html = '<div class="card">' + seg("coUnit", { week: L("Par semaine", "By week"), month: L("Par mois", "By month") }, co.progUnit) +
      '<p class="muted c5x-small" style="margin:10px 0 4px">' + L("Tour médian et meilleur tour · plus haut = plus rapide", "Median and best lap · higher = faster") + "</p>" +
      lineChart([{ color: "var(--accent)", pts: S.map(function (x) { return { date: x.date, v: x.median, n: x.n }; }) }, { color: "var(--gold,#ffc531)", pts: S.map(function (x) { return { date: x.date, v: x.best, n: x.n }; }) }], true, "s") +
      '<p class="muted c5x-small" style="margin:12px 0 4px">' + L("Régularité (variation des temps) · plus haut = plus régulier", "Consistency (lap variation) · higher = more consistent") + "</p>" +
      lineChart([{ color: "var(--accent)", pts: S.map(function (x) { return { date: x.date, v: x.cv, n: x.n }; }) }], true, "%") +
      '<p class="muted c5x-small">' + S.length + (co.progUnit === "month" ? L(" mois", " months") : L(" semaines", " weeks")) + " · " + L("sessions perturbées par la réception exclues · points pâles : moins de 5 tours", "sessions disturbed by reception excluded · faint dots: under 5 laps") + "</p></div>";
    var PH = { progress: L("Progression", "Progress"), flat: L("Palier", "Plateau"), decline: L("Ralentissement", "Slowdown") };
    html += '<div class="card"><h2>' + L("Périodes", "Phases") + "</h2>" + (pr.phases.length ? pr.phases.slice(-8).reverse().map(function (ph) {
      var f = new Intl.DateTimeFormat(window.C5LANG === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "short" });
      return '<div class="c5x-kv"><span>' + f.format(new Date(ph.from)) + " → " + f.format(new Date(ph.to)) + " · " + ph.sessions + " sessions</span><b class=\"" + (ph.kind === "progress" ? "ok" : ph.kind === "decline" ? "warn" : "") + "\">" + PH[ph.kind] + "</b></div>";
    }).join("") : '<p class="muted">' + L("Il faut au moins 4 sessions comparables.", "At least 4 comparable sessions are needed.") + "</p>") + "</div>";
    return html;
  }
  function coachRecos(pr, pst) {
    var list = pst.recos.filter(function (r) { return r.ctx === pr.ctx; }).slice(-20).reverse();
    var html = '<div class="card"><h2>' + L("Historique des recommandations", "Recommendation history") + "</h2>" + (list.length ? list.map(function (r) {
      return '<details class="c5x-recoh"><summary><span class="muted c5x-small">' + esc(dateFmt.format(new Date(r.at))) + "</span><b>" + esc(r.conclusion || r.observed) + "</b></summary>" + recoHtml(r, false) + "</details>";
    }).join("") : '<p class="muted">' + L("Aucune pour l'instant.", "None yet.") + "</p>") + "</div>";
    var log = pst.obsLog.slice(-12).reverse();
    var W = { added: L("nouvelle", "new"), updated: L("corrigée", "updated"), removed: L("retirée (plus étayée)", "removed (no longer supported)") };
    html += '<div class="card"><h2>' + L("Évolution de ce que le coach a appris", "Changes in what the coach learned") + "</h2>" + (log.length ? log.map(function (l) {
      return '<div class="c5x-sw"><span><b>' + W[l.what] + "</b> — " + esc(l.text) + "</span><i class=\"muted c5x-small\">" + esc(dateFmt.format(new Date(l.at))) + "</i></div>";
    }).join("") : '<p class="muted">' + L("Rien pour l'instant.", "Nothing yet.") + "</p>") + "</div>";
    return html;
  }
  // -- bilan d'entraînement de fin de session --
  function trainingReportHtml(res) {
    var h = history(), sx = h.filter(function (x) { return x.id === res.sid; })[0];
    return res.results.map(function (r) {
      var an = r.analysis, m = an.cur.m, rm = an.refMetrics;
      var delta = function (a, b, lower) { if (a == null || b == null) return ""; var d = a - b; return ' <i class="' + ((lower ? d < 0 : d > 0) ? "up" : d === 0 ? "" : "down") + '">' + (d > 0 ? "+" : "−") + Math.abs(d).toFixed(2) + "</i>"; };
      var html = '<div class="card"><h2>' + esc(pilotName(r.pid, an.cur.name)) + " · " + esc(an.cur.trackName || L("sans piste", "no track")) + " · " + esc(an.cur.droneName || droneLabel(an.cur.dk)) + "</h2>" +
        '<p class="c5x-concl">' + esc(C5Coach.conclusion(an)) + "</p>" +
        '<div class="c5x-ovg c5x-trn">' +
        "<div><span>★ " + L("Meilleur", "Best") + '</span><b class="gold">' + s2c(m.best) + "</b>" + (rm ? delta(m.best, rm.best, true) : "") + "</div>" +
        "<div><span>" + L("Moyenne", "Average") + "</span><b>" + s2c(m.mean) + "</b>" + (rm ? delta(m.mean, rm.mean, true) : "") + "</div>" +
        "<div><span>" + L("Médiane", "Median") + "</span><b>" + s2c(m.median) + "</b>" + (rm ? delta(m.median, rm.median, true) : "") + "</div>" +
        "<div><span>" + L("Écart-type", "Std dev") + "</span><b>" + (m.sd != null ? "±" + m.sd.toFixed(2) : "–") + "</b>" + (rm && m.sd != null && rm.sd != null ? delta(m.sd, rm.sd, true) : "") + "</div>" +
        "<div><span>" + L("Tours", "Laps") + "</span><b>" + an.cur.laps.length + "</b></div>" +
        "<div><span>" + L("Tours valides", "Valid laps") + "</span><b>" + an.cur.valid.length + "</b></div></div>" +
        (rm ? '<p class="muted c5x-small">' + L("Écarts par rapport à tes ", "Differences vs your ") + an.ref.length + L(" sessions précédentes comparables (même piste, même drone).", " previous comparable sessions (same track, same drone).") + "</p>" : "") +
        (an.cur.laps.length !== an.cur.valid.length ? '<p class="muted c5x-small">' + L("Tours écartés de l'analyse : ", "Laps left out of the analysis: ") + an.cur.flags.map(function (f, i) { return f ? (i + 1) + " (" + (f === "radio" ? L("réception", "reception") : f === "start" ? L("départ", "start") : L("atypique", "atypical")) + ")" : null; }).filter(Boolean).join(", ") + ".</p>" : "") +
        '<h3 class="c5x-h3">' + L("Ce que montrent les données", "What the data shows") + "</h3>" +
        an.findings.map(function (f) { return '<div class="c5x-sw' + (f.k === "radioCaveat" ? " warn" : "") + '"><span>' + esc(C5Coach.findingText(f)) + "</span>" + confChip(f.conf) + "</div>"; }).join("") +
        (r.goals.length ? '<h3 class="c5x-h3">' + L("Objectifs", "Goals") + "</h3>" + r.goals.filter(function (g, i, all) { return all.findIndex(function (o) { return o.type === g.type && o.text === g.text; }) === i; }).map(function (g) {
          return '<div class="c5x-sw ' + (g.done ? "ok" : "") + '"><span><b>' + (g.done ? "✓ " + L("Atteint", "Reached") : g.counted ? L("Pas encore", "Not yet") : L("Non compté", "Not counted")) + "</b> — " + esc(g.text) + " <i class=\"muted\">(" + esc(g.measured) + ")</i></span></div>";
        }).join("") + r.levelChanges.map(function (c) { return '<p class="muted c5x-small">' + C5Coach.GOAL_NAME[c.type] + " : " + (c.change > 0 ? L("prochain objectif un cran plus ambitieux.", "next goal one step harder.") : L("prochain objectif un cran plus accessible.", "next goal one step easier.")) + "</p>"; }).join("") : "") +
        '<h3 class="c5x-h3">' + L("Pour la suite", "Next") + "</h3>" + recoHtml(r.reco, true) + "</div>";
      return html;
    }).join("") || '<div class="card"><p>' + L("Pas de pilote analysable dans cette session.", "No analysable pilot in this session.") + "</p></div>";
  }
  function coachResultsButton() {
    var csv = $("btnCsv"); if (!csv) return;
    var b = $("c5xCoachBtn");
    if (!b) {
      b = document.createElement("button"); b.id = "c5xCoachBtn"; b.className = "primary";
      csv.insertAdjacentElement("beforebegin", b);
      b.onclick = function () { if (coachLast) openSheet(L("Bilan d'entraînement", "Training report"), trainingReportHtml(coachLast)); };
    }
    b.hidden = !(coachLast && coachLast.results && coachLast.results.length);
    b.textContent = L("Bilan d'entraînement", "Training report");
  }

  // ---- session en cours : sauvegarde continue et récupération (v3.11) ---------------------
  var LIVE_KEY = "c5x.live";
  function liveSave(snap) {
    var txt = JSON.stringify(snap);
    try { if (N && N.liveWrite) N.liveWrite(txt); } catch (e) {}
    try { localStorage.setItem(LIVE_KEY, txt); } catch (e) {}
  }
  function liveClear() {
    try { if (N && N.liveClear) N.liveClear(); } catch (e) {}
    try { localStorage.removeItem(LIVE_KEY); } catch (e) {}
  }
  function liveLoad() {
    if (!window.C5Data) return null;
    var a = null, b = null;
    try { a = C5Data.parseLive(N && N.liveRead ? N.liveRead() : null); } catch (e) {}
    try { b = C5Data.parseLive(localStorage.getItem(LIVE_KEY)); } catch (e) {}
    return C5Data.newerLive(a, b);
  }
  // Au lancement : une session restée « en cours » = interrompue (appli fermée par Android,
  // arrêt forcé, téléphone éteint). On propose de la reprendre, de la garder ou de l'abandonner.
  var recov = null;
  function checkRecovery() {
    var live = liveLoad();
    if (!live) return;
    if (history().some(function (s) { return s.id === live.id && s.status === "completed"; })) { liveClear(); return; }   // déjà enregistrée
    if (!C5Data.liveLapCount(live) && live.mode === "practice") { liveClear(); return; }   // rien à garder
    recov = live;
    renderRecovery();
  }
  function keepInterrupted() {
    if (!recov) return;
    if (C5Data.liveLapCount(recov)) {
      var ih = C5Data.liveToHistory(recov, "interrupted");
      var h = addSession(history(), ih);
      if (!saveHistory(h)) return;   // pas écrite : la proposition reste affichée
      coachOnSession(ih);
    }
    liveClear(); recov = null; closeRecovery(); renderRecord();
  }
  function closeRecovery() { var o = $("c5xRecov"); if (o) o.remove(); clearInterval(recovTimer); }
  var recovTimer = null, recovArmed = false;
  function renderRecovery() {
    if (!recov) return;
    var o = $("c5xRecov");
    if (!o) { o = document.createElement("div"); o.id = "c5xRecov"; o.className = "c5x-recov"; document.body.appendChild(o); }
    var con = !!(hooks.c5Connected && hooks.c5Connected());
    var can = C5Data.canResume(recov, con), canIfCon = C5Data.canResume(recov, true);
    var n = C5Data.liveLapCount(recov);
    var dt = new Intl.DateTimeFormat(window.C5LANG === "en" ? "en-GB" : "fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(recov.startedAt || recov.savedAt));
    var who = recov.pilots.map(function (p) { var rl = C5Data.recLaps(recov.mode, p); return esc(p.name) + " : " + p.laps.length + " " + L(p.laps.length > 1 ? "tours" : "tour", p.laps.length === 1 ? "lap" : "laps") +
      (rl.length ? " · " + L("meilleur ", "best ") + fmt(Math.min.apply(null, rl)) : ""); }).join("<br>");
    o.innerHTML = '<div class="c5x-recov-in" role="dialog" aria-modal="true" aria-labelledby="c5xRecovT">' +
      '<h2 id="c5xRecovT">' + L("Session interrompue", "Interrupted session") + "</h2>" +
      '<p class="muted" style="margin:0 0 10px">' + L("L'appli a été fermée pendant une session (", "The app was closed during a session (") + esc(dt) + ", " + esc(modeLabel(recov)) +
        (recov.trackName ? " · " + esc(recov.trackName) : "") + L("). Les tours validés jusque-là ont été sauvegardés.", "). Laps counted up to then were saved.") + "</p>" +
      '<div class="c5x-recov-p">' + who + "</div>" +
      (can ? '<button class="primary" id="c5xRecRes" style="width:100%;margin-top:12px">' + L("Reprendre la session", "Resume the session") + "</button>" +
        '<p class="muted" style="margin:6px 0 0;font-size:13px">' + L("Les tours déjà faits sont gardés. Le tour qui était en cours est perdu : le chrono de chaque pilote repart à son prochain passage." + (recov.mode !== "practice" && recov.mode !== "race" ? " Le temps restant continue." : ""),
          "Laps already flown are kept. The lap in progress is lost: each pilot's timing restarts at their next pass." + (recov.mode !== "practice" && recov.mode !== "race" ? " The remaining time carries on." : "")) + "</p>"
        : canIfCon ? '<p class="muted" style="margin:12px 0 0;font-size:13px">' + L("Pour reprendre, branche le récepteur C5 : le bouton apparaîtra.", "To resume, plug in the C5 receiver: the button will appear.") + "</p>"
        : '<p class="muted" style="margin:12px 0 0;font-size:13px">' + L("Cette session ne peut pas être reprise (temps écoulé ou course terminée) : tu peux garder ses résultats.", "This session can't be resumed (time over or race finished): you can keep its results.") + "</p>") +
      (n ? '<button id="c5xRecKeep" style="width:100%;margin-top:10px">' + L("Enregistrer comme interrompue", "Save as interrupted") + "</button>" +
        '<button id="c5xRecView" style="width:100%;margin-top:8px">' + L("Voir les résultats partiels", "View partial results") + "</button>" : "") +
      '<button class="ghost" id="c5xRecDrop" style="width:100%;margin-top:8px;color:var(--bad)">' + (recovArmed ? L("Confirmer : abandonner ces tours", "Confirm: discard these laps") : L("Abandonner la session", "Discard the session")) + "</button></div>";
    if ($("c5xRecRes")) $("c5xRecRes").onclick = function () {
      var snap = recov;
      if (!C5Data.canResume(snap, !!(hooks.c5Connected && hooks.c5Connected()))) { renderRecovery(); return; }
      closeRecovery(); recov = null; closePanels();
      if (!(hooks.resume && hooks.resume(snap))) { recov = snap; renderRecovery(); }
    };
    if ($("c5xRecKeep")) $("c5xRecKeep").onclick = keepInterrupted;
    if ($("c5xRecView")) $("c5xRecView").onclick = function () {
      keepInterrupted();
      openPanel("c5xHistory"); histTab = "sessions"; renderHistory();
    };
    $("c5xRecDrop").onclick = function () {
      if (!recovArmed) { recovArmed = true; renderRecovery(); setTimeout(function () { recovArmed = false; if (recov) renderRecovery(); }, 4000); return; }
      backup("abandoned-" + recov.id + ".json", JSON.stringify(recov));   // trace de sécurité, hors historique
      liveClear(); recov = null; closeRecovery();
    };
    clearInterval(recovTimer);
    recovTimer = setInterval(function () {   // le bouton Reprendre suit l'état de la connexion
      var c = !!(hooks.c5Connected && hooks.c5Connected());
      if (recov && c !== con) renderRecovery();
    }, 1000);
  }

  // ---- carte Record (accueil) ----------------------------------------------------------------
  function renderRecord() {
    var box = $("c5xRecord"); if (!box) return;
    var cfg = loadJson("c5mk.timer", {}), name = (cfg.pilots && cfg.pilots[0] && cfg.pilots[0].name) || (window.C5LANG === "en" ? "Pilot 1" : "Pilote 1");
    var did = cfg.pilots && cfg.pilots[0] && cfg.pilots[0].drone, dname = did ? droneName(did) : null;
    if (dname) name += " · " + dname;
    var pname = (cfg.pilots && cfg.pilots[0] && cfg.pilots[0].name) || (window.C5LANG === "en" ? "Pilot 1" : "Pilote 1");
    var pid = cfg.pilots && cfg.pilots[0] && cfg.pilots[0].id;
    var tr = prefs.track && trackName(prefs.track) ? prefs.track : null;   // pas de mélange de pistes
    if (tr) name += " · " + trackName(tr);
    var mine = history().map(function (s) {
      if (tr && s.track !== tr) return null;
      var p = s.pilots.filter(function (q) { return (pid && q.pid ? q.pid === pid : q.name === pname) && q.laps.length && (!did || q.drone === did); })[0];
      var rl = p && window.C5Data ? C5Data.recLaps(s.mode, p) : p ? p.laps : [];
      return rl.length ? { t: s.date, best: Math.min.apply(null, rl), n: rl.length } : null;
    }).filter(Boolean);
    if (!mine.length) {
      box.innerHTML = '<div class="c5x-rec"><div class="lbl">Record perso · ' + esc(name) + '</div><div class="big">–</div>' +
        '<div class="sub">Pas encore de tour enregistré. Lance une session : ton record s\'affichera ici.</div></div>';
      return;
    }
    var best = Math.min.apply(null, mine.map(function (m) { return m.best; }));
    var weekAgo = Date.now() - 7 * 864e5;
    var recent = mine.filter(function (m) { return m.t >= weekAgo; }), older = mine.filter(function (m) { return m.t < weekAgo; });
    var sub;
    if (recent.length && older.length) {
      var bR = Math.min.apply(null, recent.map(function (m) { return m.best; })), bO = Math.min.apply(null, older.map(function (m) { return m.best; }));
      sub = bR < bO ? "Record battu cette semaine : " + (bO - bR).toFixed(2).replace(".", ",") + " s de mieux"
        : "Meilleur tour cette semaine : " + fmt(bR).replace(".", ",") + " s";
    } else sub = mine.length + " session" + (mine.length > 1 ? "s enregistrées" : " enregistrée");
    var pts = mine.slice(-12), spark = "";
    if (pts.length >= 2) {
      var ys = pts.map(function (p) { return p.best; }), lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
      if (hi - lo < 0.05) { lo -= 0.5; hi += 0.5; }
      var xy = pts.map(function (p, i) { return [6 + 338 * i / (pts.length - 1), 6 + 48 * (p.best - lo) / (hi - lo)]; });
      var last = xy[xy.length - 1];
      spark = '<svg viewBox="0 0 350 60" preserveAspectRatio="none" role="img" aria-label="Meilleur tour des dernières sessions"><polyline fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke" points="' +
        xy.map(function (q) { return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" ") + '"/><circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="4" fill="var(--accent)"/></svg>';
    }
    var laps = mine.reduce(function (a, m) { return a + m.n; }, 0);
    box.innerHTML = '<div class="c5x-rec"><div class="lbl">Record perso · ' + esc(name) + '</div><div class="big">' + fmt(best) + "<small>s</small></div>" +
      '<div class="sub">' + sub + "</div>" + spark + "</div>" +
      '<div class="c5x-tiles"><div><b>' + fmt(mine.reduce(function (a, m) { return a + m.best; }, 0) / mine.length) + '</b><span>meilleur moyen</span></div><div><b>' + laps +
      '</b><span>tours</span></div><div><b>' + mine.length + "</b><span>sessions</span></div></div>";
  }

  // ---- OSD des lunettes HDZero (boîtier 2 cartes : C5 -> XIAO ESP32-S3 -> backpack ELRS) -----
  var OSD_HZ_MS = 200;   // 5 mises à jour par seconde
  var osd = { lastN: 0, hold: null, last: "", lastSent: 0, wasRunning: false, summary: "", summaryUntil: 0, shown: false, testUntil: 0, row: null };
  function osdWords() {
    return window.C5LANG === "en"
      ? { lap: "LAP", ready: "READY", fin: "FINISHED", laps: "LAPS", best: "BEST", end: "END" }
      : { lap: "TOUR", ready: "PRET", fin: "TERMINE", laps: "TOURS", best: "MEILLEUR", end: "FIN" };
  }
  function oT(s, dec) {
    if (s == null || !isFinite(s)) return "-";
    if (s >= 60) { var m = Math.floor(s / 60), r = s - 60 * m; return m + ":" + r.toFixed(dec).padStart(dec + 3, "0"); }
    return s.toFixed(dec);
  }
  // ---- Boîtier 2 cartes : la C5 relaie l'OSD vers une XIAO ESP32-S3 (pont ESP-NOW) -----------
  // Le téléphone envoie à la C5 (USB) des lignes « bp <hex> » ; la C5 (C5MK 1.3.1 et plus) écrit
  // ces octets sur son UART de lien ; la XIAO (pont elrs-espnow-bridge) les émet en ESP-NOW
  // vers le backpack ELRS des lunettes HDZero, en se faisant passer pour l'UID de la bind phrase.
  function L(fr, en) { return window.C5LANG === "en" ? en : fr; }
  // Message court en bas de l'écran (validation d'une action, alerte). Un seul à la fois.
  var toastTimer = null;
  function toast(msg, ms, kind) {
    var t = $("c5xToast");
    if (!t) { t = document.createElement("div"); t.id = "c5xToast"; t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite"); document.body.appendChild(t); }
    t.className = "c5x-toast" + (kind ? " " + kind : "");
    t.textContent = msg;
    void t.offsetWidth; t.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("on"); }, ms || 2600);
  }
  var bx = { uid: null, relay: "unknown", relayed: 0, probeAt: 0, frames: 0, hooked: false };
  function md5(bytes) {
    var K = [], S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21], i;
    for (i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
    var n = bytes.length, len = ((n + 8) >> 6) + 1 << 4, w = new Uint32Array(len);
    for (i = 0; i < n; i++) w[i >> 2] |= bytes[i] << ((i % 4) * 8);
    w[n >> 2] |= 0x80 << ((n % 4) * 8);
    w[len - 2] = (n * 8) >>> 0; w[len - 1] = Math.floor(n / 536870912);
    var a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    for (var o = 0; o < len; o += 16) {
      var A = a0, B = b0, C = c0, D = d0;
      for (i = 0; i < 64; i++) {
        var F, g, r = Math.floor(i / 16);
        if (r === 0) { F = (B & C) | (~B & D); g = i; }
        else if (r === 1) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
        else if (r === 2) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
        else { F = C ^ (B | ~D); g = (7 * i) % 16; }
        F = (F + A + K[i] + w[o + g]) >>> 0;
        A = D; D = C; C = B;
        var s = S[r * 4 + (i % 4)];
        B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
      }
      a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
    }
    var out = new Uint8Array(16);
    [a0, b0, c0, d0].forEach(function (v, k) { for (var j = 0; j < 4; j++) out[k * 4 + j] = (v >>> (8 * j)) & 255; });
    return out;
  }
  // UID ExpressLRS : MD5 de -DMY_BINDING_PHRASE="<phrase>", 6 premiers octets, bit multicast à 0.
  function phraseUid(ph) {
    var u = md5(new TextEncoder().encode('-DMY_BINDING_PHRASE="' + ph + '"')).slice(0, 6);
    if (u[0] & 1) u[0] -= 1;
    return u;
  }
  function crc8(crc, a) { crc ^= a; for (var i = 0; i < 8; i++) crc = crc & 0x80 ? ((crc << 1) ^ 0xD5) & 255 : (crc << 1) & 255; return crc; }
  // Trame MSP v2 commande : '$' 'X' '<' flags fonction(u16 LE) taille(u16 LE) charge crc8_dvb_s2.
  function mspFrame(fn, pl) {
    var f = [0x24, 0x58, 0x3C, 0, fn & 255, fn >> 8, pl.length & 255, pl.length >> 8].concat(Array.from(pl)), c = 0;
    for (var i = 3; i < f.length; i++) c = crc8(c, f[i]);
    f.push(c);
    return f;
  }
  function hexOf(a) { return a.map(function (b) { return (b < 16 ? "0" : "") + b.toString(16); }).join(""); }
  var OSD_COLS = 50;   // HDZero : la ligne entière est réécrite, texte centré sur 50 colonnes
  function boxRow(row, text) {
    if (!bx.uid || !hooks.c5Send || !(hooks.c5Connected && hooks.c5Connected())) return;
    var t = String(text || "").normalize("NFD").replace(/[^\x20-\x7E]/g, "").toUpperCase().slice(0, OSD_COLS);
    var left = Math.floor((OSD_COLS - t.length) / 2);
    var line = (" ".repeat(left) + t).padEnd(OSD_COLS, " ");
    var txt = []; for (var i = 0; i < OSD_COLS; i++) txt.push(line.charCodeAt(i));
    hooks.c5Send([mspFrame(0x00B5, [1].concat(Array.from(bx.uid))),   // SET_SEND_UID : envoyer comme l'UID des lunettes
     mspFrame(0x00B6, [3, row, 0, 0].concat(txt)),        // SET_OSD : écrire la ligne
     mspFrame(0x00B6, [4]),                               // SET_OSD : afficher
     mspFrame(0x00B5, [0])                                // fin de rafale : le pont émet
    ].map(function (f) { bx.frames++; return "bp " + hexOf(f); }).join("\n"));   // une seule écriture USB
  }
  function boxHook() {
    if (bx.hooked || !hooks.c5OnText) return;
    bx.hooked = true;
    hooks.c5OnText(function (s) {
      var m = /bp relay (ready|busy) (\d+)/.exec(s);
      if (m) { bx.relay = m[1]; bx.relayed = Number(m[2]); return; }
      if (/unknown command 'bp'/.test(s)) bx.relay = "old";
      else if (/bp err busy/.test(s)) bx.relay = "busy";
    });
  }
  function boxProbe() {
    boxHook();
    var now = Date.now();
    if (!hooks.c5Send || !(hooks.c5Connected && hooks.c5Connected())) { bx.relay = "unknown"; return; }
    if (now - bx.probeAt > 3000) { bx.probeAt = now; hooks.c5Send("bp"); }
  }
  function osdShowRow(row, text) { boxRow(row, text); }
  function osdClearRow(row) { boxRow(row, ""); }

  function osdConfigure() {
    bx.uid = prefs.osdPhrase ? phraseUid(prefs.osdPhrase) : null;
    boxHook();
  }
  function osdRow() { var r = Number(prefs.osdRow); return isFinite(r) ? Math.max(0, Math.min(17, r)) : 13; }
  function osdTick() {
    var row = osdRow();
    if (osd.row !== null && osd.row !== row && osd.shown) { osdClearRow(osd.row); osd.shown = false; osd.last = ""; }
    osd.row = row;
    if (!prefs.osdOn) { if (osd.shown) { osdClearRow(row); osd.shown = false; osd.last = ""; } return; }
    var now = Date.now(), W = osdWords(), text = null;
    var st = hooks.osdState ? hooks.osdState() : null;
    if (now < osd.testUntil) text = "FPVGATE OSD OK";
    else if (st) {
      var p = st.pilots[Math.min(prefs.osdPilot || 0, st.pilots.length - 1)] || st.pilots[0];
      if (st.running && p) {
        var n = p.laps.length;
        if (!osd.wasRunning) { osd.wasRunning = true; osd.lastN = n; osd.hold = null; osd.summaryUntil = 0; }
        if (n > osd.lastN) {
          var lap = p.laps[n - 1], before = p.laps.slice(p.goLap ? 1 : 0, -1), prev = before.length ? Math.min.apply(null, before) : null;
          var d = prev === null ? "" : "  " + (lap - prev > 0 ? "+" : "-") + Math.abs(lap - prev).toFixed(2);
          osd.hold = { until: now + 3000, text: W.lap + " " + n + "  " + oT(lap, 2) + d };
          osd.lastN = n;
        }
        if (st.countdown) text = st.countdown;
        else if (p.finished) text = W.fin + "  " + oT(p.total, 2);
        else if (osd.hold && now < osd.hold.until) text = osd.hold.text;
        else if (p.lastT === null || st.now === null) text = st.mode !== "practice" && st.goT !== null ? "GO" : W.ready;
        else text = W.lap + " " + (n + 1) + "  " + oT(Math.max(0, st.now - p.lastT), 1);
      } else if (osd.wasRunning) {
        osd.wasRunning = false;
        if (p && p.laps.length) {
          var rl = p.goLap ? p.laps.slice(1) : p.laps;
          osd.summary = W.end + "  " + p.laps.length + " " + W.laps + (rl.length ? "  " + W.best + " " + oT(Math.min.apply(null, rl), 2) : "");
          osd.summaryUntil = now + 6000;
        }
      }
    }
    if (!text && now < osd.summaryUntil) text = osd.summary;
    if (text) {
      if (text !== osd.last || now - osd.lastSent > 1000) {   // renvoyé chaque seconde : ESP-NOW peut perdre un message
        osdShowRow(row, text); osd.last = text; osd.lastSent = now; osd.shown = true;
      }
    } else if (osd.shown) { osdClearRow(row); osd.shown = false; osd.last = ""; }
  }
  setInterval(function () { try { osdTick(); } catch (e) {} }, OSD_HZ_MS);

  function osdStatusText() {
    boxProbe();
    var con = hooks.c5Connected && hooks.c5Connected();
    var head = L("Boîtier 2 cartes · ", "2-board box · ");
    if (!con) return head + L("récepteur C5 non connecté", "C5 receiver not connected");
    if (!prefs.osdPhrase) return head + L("saisis la bind phrase des lunettes", "enter the goggles' bind phrase");
    var uid = bx.uid ? Array.from(bx.uid).map(function (b) { return (b < 16 ? "0" : "") + b.toString(16); }).join(":") : "-";
    return head + ({
      unknown: L("vérification du relais de la C5…", "checking the C5 relay…"),
      old: L("firmware de la C5 trop ancien (commande bp inconnue) : 1.3.1 ou plus récent, voir la notice", "the C5's firmware is too old (unknown command bp): 1.3.1 or newer, see the guide"),
      busy: L("C5 pilotée par un S3 FPVGate : relais indisponible", "C5 driven by an FPVGate S3: relay unavailable"),
      ready: L("relais C5 prêt · " + bx.relayed + " octets envoyés à la XIAO", "C5 relay ready · " + bx.relayed + " bytes sent to the XIAO"),
    }[bx.relay] || bx.relay) + L(" · UID lunettes ", " · goggles UID ") + uid;
  }
  var osdStatTimer = null;
  function osdStatusLoop() {
    clearInterval(osdStatTimer);
    var upd = function () {
      var el = $("c5xOsdStat");
      if (!el || $("c5xPrefs").hidden) { clearInterval(osdStatTimer); return; }
      el.textContent = osdStatusText();
    };
    upd(); osdStatTimer = setInterval(upd, 1000);
  }

  // ---- Notice de montage du boîtier 2 cartes (sous-onglet de la section OSD) -------------------
  function wiringSvg() {
    var wires = [
      { c: "#ff4d5e", a: "5V", b: "5V", y: 46, t: L("alimentation", "power") },
      { c: "#9aa0a6", a: "GND", b: "GND", y: 82, t: L("masse", "ground") },
      { c: "#ffd21f", a: "5 · TX", b: "D7 · RX", y: 118, t: L("OSD → XIAO", "OSD → XIAO") },
      { c: "#3dff8f", a: "4 · RX", b: "D6 · TX", y: 154, t: "Bluetooth" },
    ];
    var s = '<svg viewBox="0 0 340 200" role="img" aria-label="' + L("Schéma de câblage C5 vers XIAO", "C5 to XIAO wiring diagram") + '" style="width:100%;max-width:440px;display:block;margin:10px auto;color:var(--text,#eee);font:600 11px var(--mono,monospace)">' +
      '<rect x="8" y="22" width="104" height="156" rx="10" fill="#1b4fa8" stroke="currentColor" stroke-opacity=".35"/>' +
      '<text x="60" y="16" text-anchor="middle" fill="currentColor">Waveshare C5-Zero</text>' +
      '<rect x="228" y="22" width="104" height="156" rx="10" fill="#151517" stroke="currentColor" stroke-opacity=".35"/>' +
      '<text x="280" y="16" text-anchor="middle" fill="currentColor">XIAO ESP32-S3</text>';
    wires.forEach(function (w) {
      s += '<circle cx="104" cy="' + w.y + '" r="5" fill="#d9a441"/><text x="96" y="' + (w.y + 4) + '" text-anchor="end" fill="#fff">' + w.a + '</text>' +
        '<circle cx="236" cy="' + w.y + '" r="5" fill="#d9a441"/><text x="244" y="' + (w.y + 4) + '" fill="#fff">' + w.b + '</text>' +
        '<line x1="109" y1="' + w.y + '" x2="231" y2="' + w.y + '" stroke="' + w.c + '" stroke-width="4" stroke-linecap="round"' + (w.dash ? ' stroke-dasharray="6 6"' : "") + '/>' +
        '<text x="170" y="' + (w.y - 7) + '" text-anchor="middle" fill="currentColor" font-size="10">' + w.t + '</text>';
    });
    return s + '<text x="170" y="196" text-anchor="middle" fill="currentColor" font-size="10" opacity=".7">' + L("C5 = GPIO4/GPIO5 · XIAO D6 = GPIO43, D7 = GPIO44", "C5 = GPIO4/GPIO5 · XIAO D6 = GPIO43, D7 = GPIO44") + '</text></svg>';
  }
  // ---- Boîtiers à imprimer (STL) et support -------------------------------------------------------
  var SUPPORT_MAIL = "LesmaFPV88@gmail.com";
  function supportHref() {
    var v = ""; try { v = N && N.appVersion ? N.appVersion() : ""; } catch (e) {}
    return "mailto:" + SUPPORT_MAIL + "?subject=" + encodeURIComponent("Chrono FPV" + (v ? " " + v : "") + " - support");
  }
  function boxCard(name) {
    var two = name === "boitier-2-cartes";
    var btn = 'style="flex:1;min-height:48px"';
    return '<div class="c5x-box" style="margin-top:10px;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--panel2)">' +
      '<div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap"><b style="flex:1;min-width:60%">' +
      (two ? L("Boîtier 2 cartes (C5-Zero + XIAO S3)", "2-board box (C5-Zero + XIAO S3)") : L("Boîtier Waveshare C5-Zero seule", "Waveshare C5-Zero case (board alone)")) + '</b>' +
      '<span style="font-size:13px;font-weight:700;padding:2px 8px;border-radius:999px;border:1px solid ' + (two ? 'var(--warn);color:var(--warn)">' + L("Non testé", "Not tested") : 'var(--ok);color:var(--ok)">' + L("Testé et validé", "Tested and approved")) + '</span></div>' +
      '<img src="boitiers/apercu-' + (two ? "2-cartes" : "waveshare-seule") + '.png" alt="" style="display:block;width:100%;max-height:170px;object-fit:contain;margin:8px 0">' +
      '<p class="muted" style="margin:0 0 8px;line-height:1.4">' + (two
        ? L("3 pièces STL : base, couvercle, clip USB de la XIAO. Pas encore imprimé ni monté : vérifie les cotes avec tes cartes avant d'imprimer.", "3 STL parts: base, lid, XIAO USB clip. Not printed or assembled yet: check the dimensions against your boards before printing.")
        : L("2 pièces STL : base et couvercle (31,8 × 21,8 mm), pour la C5-Zero branchée seule sur le téléphone.", "2 STL parts: base and lid (31.8 × 21.8 mm), for the C5-Zero plugged into the phone on its own.")) + '</p>' +
      '<div style="display:flex;gap:8px"><button data-box-save="' + name + '" ' + btn + '>' + L("Enregistrer (ZIP)", "Save (ZIP)") + '</button>' +
      '<button data-box-share="' + name + '" ' + btn + '>' + L("Envoyer vers le PC…", "Send to PC…") + '</button></div></div>';
  }
  function boxHelp() {
    return '<p class="muted" style="margin-top:8px;line-height:1.4">' + L("« Enregistrer » met le ZIP dans Téléchargements : branche le téléphone au PC en USB (transfert de fichiers) et copie-le. « Envoyer vers le PC… » le partage par Drive, mail, Quick Share, etc.",
      "“Save” puts the ZIP in Downloads: connect the phone to the PC over USB (file transfer) and copy it. “Send to PC…” shares it via Drive, email, Quick Share, etc.") + '</p>';
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-box-save],[data-box-share]");
    if (!b) return;
    var save = b.hasAttribute("data-box-save"), name = b.getAttribute(save ? "data-box-save" : "data-box-share");
    if (N && (save ? N.saveBox : N.shareBox)) { if (save) N.saveBox(name); else N.shareBox(name); }
  });

  function noticeHtml() {
    var st = function (n, title, body) { return '<div style="margin-top:14px"><h3 style="margin:0 0 6px;font-size:16px">' + n + ". " + title + "</h3>" + body + "</div>"; };
    var p = function (t) { return '<p style="margin:6px 0;line-height:1.45">' + t + "</p>"; };
    var li = function (arr) { return '<ul style="margin:6px 0;padding-left:20px;line-height:1.45">' + arr.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul>"; };
    var warn = function (t) { return '<p style="margin:8px 0;padding:8px 10px;border-left:3px solid #ffb000;background:rgba(255,176,0,.08);border-radius:6px;line-height:1.45">⚠ ' + t + "</p>"; };
    return '<div class="c5x-notice" style="margin-top:12px">' +
      p(L("Le boîtier 2 cartes affiche le chrono dans l'OSD des lunettes HDZero sans hub USB : le téléphone parle à la C5, la C5 transmet l'OSD par un fil à une XIAO ESP32-S3, et la XIAO l'envoie en ESP-NOW au backpack ELRS des lunettes.",
          "The 2-board box shows the timer in the HDZero goggles' OSD without a USB hub: the phone talks to the C5, the C5 passes the OSD over a wire to a XIAO ESP32-S3, and the XIAO sends it over ESP-NOW to the goggles' ELRS backpack.")) +
      st(1, L("Matériel", "Parts"), li([
        L("Waveshare ESP32-C5-Zero : le récepteur (mesure du VTX, antenne céramique intégrée).", "Waveshare ESP32-C5-Zero: the receiver (measures the VTX, built-in ceramic antenna)."),
        L("Seeed XIAO ESP32-S3 : le pont ESP-NOW vers les lunettes.", "Seeed XIAO ESP32-S3: the ESP-NOW bridge to the goggles."),
        L("Antenne 2,4 GHz RP-SMA + câble <b>U.FL (IPEX-1)</b> vers RP-SMA pour la XIAO (pas IPEX4).", "2.4 GHz RP-SMA antenna + <b>U.FL (IPEX-1)</b> to RP-SMA pigtail for the XIAO (not IPEX4)."),
        L("4 fils fins (AWG 28-30), boîtier imprimé, clip USB de la XIAO, vis M3 × 10.", "4 thin wires (AWG 28-30), printed case, XIAO USB clip, M3 × 10 screw."),
      ])) +
      st(2, L("Firmwares (avant le câblage)", "Firmware (before wiring)"),
        li([
          L("<b>C5</b> : pour l'OSD seul, FPVGate C5MK <b>1.3.1</b> officiel ou plus récent (commande « bp » qui relaie l'OSD vers la XIAO). Pour le Bluetooth, le modifié <b>1.3.1-bp4</b> (dans l'appli : « FPVGate C5MK modifié (Bluetooth) · Waveshare C5-Zero »).", "<b>C5</b>: for the OSD alone, the official FPVGate C5MK <b>1.3.1</b> or newer (“bp” command that passes the OSD on to the XIAO). For Bluetooth, the modified <b>1.3.1-bp4</b> (in the app: “Modified FPVGate C5MK (Bluetooth) · Waveshare C5-Zero”)."),
          L("<b>XIAO S3</b> : pont OSD + Bluetooth (fichier <code>xiao-s3-pont-ble-complet.bin</code>).", "<b>XIAO S3</b>: OSD + Bluetooth bridge (file <code>xiao-s3-pont-ble-complet.bin</code>)."),
          L("Flasher chaque carte seule, depuis l'appli (Réglages › Matériel et firmware › <b>Mettre à jour un firmware</b>) ou depuis un ordinateur avec un flasheur web ESP, à l'adresse <b>0x0</b>. Pour la XIAO : débrancher la C5 du téléphone, puis brancher la XIAO seule. Si la carte n'est pas détectée : maintenir BOOT en branchant l'USB.", "Flash each board on its own, from the app (Settings › Hardware and firmware › <b>Update a firmware</b>) or from a computer with an ESP web flasher, at address <b>0x0</b>. For the XIAO: unplug the C5 from the phone, then plug in the XIAO alone. If the board isn't found, hold BOOT while plugging in USB."),
        ])) +
      st(3, L("Câblage", "Wiring"), wiringSvg() +
        '<table style="width:100%;border-collapse:collapse;font-size:14px;margin-top:6px"><tr style="text-align:left;opacity:.75"><th>' + L("Fil", "Wire") + '</th><th>C5-Zero</th><th>XIAO S3</th></tr>' +
        [["5V", "5V", "5V"], ["GND", "GND", "GND"], [L("OSD", "OSD"), "5 (TX)", "D7 (RX)"], ["Bluetooth", "4 (RX)", "D6 (TX)"]].map(function (r) {
          return '<tr style="border-top:1px solid var(--line2,#333)"><td style="padding:5px 0">' + r[0] + "</td><td>" + r[1] + "</td><td>" + r[2] + "</td></tr>";
        }).join("") + "</table>" +
        li([
          L("En USB, la C5 est alimentée par le téléphone ; sa broche 5V alimente la XIAO.", "Over USB, the phone powers the C5; its 5V pin powers the XIAO."),
          L("En Bluetooth, le boîtier a besoin de sa propre alimentation : une batterie USB branchée sur la prise USB-C de la <b>C5</b> (jamais sur la XIAO).", "Over Bluetooth, the box needs its own power: a USB power bank plugged into the <b>C5</b>'s USB-C socket (never the XIAO's)."),
          L("Le 4e fil (XIAO D6 → C5 4) porte les commandes du téléphone en mode Bluetooth : indispensable pour le Bluetooth, inutile en USB.", "The 4th wire (XIAO D6 → C5 4) carries the phone's commands in Bluetooth mode: needed for Bluetooth, unused over USB."),
        ]) +
        warn(L("Ne branche jamais l'USB de la XIAO pendant que la C5 est branchée au téléphone : les deux 5V seraient reliés. Pour mettre à jour la XIAO, débranche d'abord la C5 (c'est le rôle du clip qui condamne son USB).", "Never plug in the XIAO's USB while the C5 is connected to the phone: both 5V would be tied together. To update the XIAO, unplug the C5 first (that's why its USB is blocked by the clip)."))) +
      st(4, L("Boîtier à imprimer", "Case to print"),
        warn(L("Ce boîtier double n'est pas encore testé : il n'a été ni imprimé ni monté. Vérifie les cotes avant d'imprimer.", "This dual case isn't tested yet: it hasn't been printed or assembled. Check the dimensions before printing.")) +
        boxCard("boitier-2-cartes") + boxHelp()) +
      st(5, L("Montage dans le boîtier", "Fitting the case"), li([
        L("XIAO en bas, prise USB vers le côté gauche, puis clip orange dans l'ouverture.", "XIAO at the bottom, USB towards the left side, then the orange clip in the opening."),
        L("Câble d'antenne : U.FL de la XIAO → tunnel de la cloison → 2 tours autour du plot → prise RP-SMA au dos (écrou à l'extérieur).", "Antenna lead: XIAO U.FL → divider tunnel → 2 turns round the post → RP-SMA at the back (nut outside)."),
        L("C5 au-dessus, prise USB-C sur la face avant (c'est elle qui va au téléphone). Couvercle + vis M3.", "C5 on top, USB-C on the front (this one goes to the phone). Lid + M3 screw."),
      ])) +
      st(6, L("Lunettes HDZero", "HDZero goggles"), li([
        L("Backpack ELRS des lunettes activé et à jour.", "Goggles' ELRS backpack enabled and up to date."),
        L("Note la bind phrase des lunettes (la même que ta radio ELRS).", "Note the goggles' bind phrase (the same as your ELRS radio)."),
      ])) +
      st(7, L("Réglage dans l'appli", "Setting up the app"), li([
        L("Onglet « Réglages » ci-dessus : cocher l'affichage OSD et saisir la bind phrase.", "“Settings” tab above: tick the OSD and enter the bind phrase."),
        L("« Tester l'OSD » : la LED orange de la XIAO clignote et « FPVGATE OSD OK » s'affiche dans les lunettes.", "“Test the OSD”: the XIAO's orange LED blinks and “FPVGATE OSD OK” shows in the goggles."),
      ]) + '<button id="c5xNtCheck" style="width:100%;margin-top:6px">' + L("Vérifier la C5 maintenant", "Check the C5 now") + '</button><p class="muted" id="c5xNtOut" style="margin-top:6px"></p>') +
      st(8, L("Dépannage", "Troubleshooting"), li([
        L("« commande bp inconnue » : le firmware de la C5 est antérieur à la 1.3.1.", "“unknown command bp”: the C5's firmware is older than 1.3.1."),
        L("La LED de la XIAO ne clignote pas : fil C5 5 → XIAO D7 absent ou inversé, masse non reliée, ou XIAO non flashée.", "The XIAO's LED doesn't blink: C5 5 → XIAO D7 wire missing or swapped, no ground, or XIAO not flashed."),
        L("La LED clignote mais rien dans les lunettes : bind phrase différente, backpack désactivé, ou ligne OSD hors écran (essaie 13).", "The LED blinks but nothing in the goggles: different bind phrase, backpack off, or OSD row off screen (try 13)."),
      ]) + p(L("Toujours bloqué ? ", "Still stuck? ") + '<a href="' + supportHref() + '">' + L("Contacte le support", "Contact support") + "</a> (" + SUPPORT_MAIL + ").")) +
      "</div>";
  }
  function bindNotice() {
    var b = $("c5xNtCheck");
    if (!b) return;
    b.onclick = function () {
      bx.probeAt = 0; bx.relay = "unknown"; boxProbe();
      var out = $("c5xNtOut");
      setTimeout(function () {
        if (!out) return;
        var con = hooks.c5Connected && hooks.c5Connected();
        out.textContent = !con ? L("Récepteur C5 non connecté.", "C5 receiver not connected.")
          : bx.relay === "ready" ? L("C5 OK : relais prêt (firmware modifié).", "C5 OK: relay ready (modified firmware).")
          : bx.relay === "old" ? L("Le firmware de cette C5 est trop ancien : installe la 1.3.1 ou plus récente (étape 2).", "This C5's firmware is too old: install 1.3.1 or newer (step 2).")
          : bx.relay === "busy" ? L("C5 occupée par un S3 FPVGate.", "C5 busy with an FPVGate S3.")
          : L("Pas de réponse de la C5.", "No answer from the C5.");
      }, 900);
    };
  }

  // ---- écrans ajoutés (réglages, historique) -------------------------------------------------
  var PAGE_SCREENS = ["scrConnect", "scrSetup", "scrRun", "scrResults"];
  var returnTo = null;   // ce qui était affiché avant d'ouvrir un de nos écrans
  function openPanel(id) {
    var wasOpen = closePanels(true);   // d'un onglet à l'autre : garder l'écran de départ
    if (!wasOpen || !returnTo) returnTo = { screens: PAGE_SCREENS.filter(function (s) { return !$(s).hidden; }), signal: !$("signalCard").hidden };
    PAGE_SCREENS.forEach(function (s) { $(s).hidden = true; });
    $("signalCard").hidden = true;
    $(id).hidden = false;
    if (id === "c5xHistory") renderHistory(); else if (id === "c5xCoach") renderCoach(); else renderPrefs();
    window.scrollTo(0, 0);
    syncTabs();
  }
  function syncTabs() {
    var cur = !$("c5xHistory").hidden ? "hist" : $("c5xCoach") && !$("c5xCoach").hidden ? "coach" : !$("c5xPrefs").hidden ? "prefs" : "chrono";
    document.querySelectorAll("#c5xTabs button").forEach(function (b) {
      b.classList.toggle("on", b.dataset.tab === cur);
      if (b.dataset.tab === cur) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
  }
  function closePanels(silent) {
    var open = ["c5xPrefs", "c5xHistory", "c5xCoach"].filter(function (s) { return $(s) && !$(s).hidden; });
    var wasPrefs = open.indexOf("c5xPrefs") >= 0;
    if (wasPrefs) park();   // réglages déplacés et graphique RSSI : retour à leur place
    open.forEach(function (s) { $(s).hidden = true; });
    if (open.length && returnTo && !silent) {
      // Récepteur branché pendant qu'un de nos écrans était ouvert : aller à la préparation.
      if (returnTo.screens.indexOf("scrConnect") >= 0 && hooks.c5Connected && hooks.c5Connected() && hooks.showSetup) {
        try { hooks.showSetup(); } catch (e) {}
      } else {
        returnTo.screens.forEach(function (s) { $(s).hidden = false; });
        $("signalCard").hidden = !returnTo.signal;
      }
      window.scrollTo(0, 0);
    }
    if (!silent) {
      returnTo = null; confirmClear = false; syncTabs(); renderRecord();
      if (open.length) try { hooks.rebuild && hooks.rebuild(); } catch (e) {}   // couleurs du pilote 1
      if (wasPrefs) { prefsCat = null; try { hooks.refresh && hooks.refresh(); } catch (e) {} renderSetupSum(); }
    }
    return open.length > 0;
  }

  // ---- Antenne de la C5-Zero (FPVGate C5MK 1.3.1 et plus : commande « ant int|ext », GPIO26) ---------
  var ant = { state: "unknown", hooked: false, wasCon: false, asked: 0 };
  function antHook() {
    if (ant.hooked || !hooks.c5OnText) return;
    ant.hooked = true;
    hooks.c5OnText(function (s) {
      var m = /\bant (internal|external)\b/.exec(s);
      if (m) {
        ant.state = m[1] === "external" ? "ext" : "int";
        // Le choix fait dans l'appli hors connexion est appliqué ici.
        if (prefs.antSet && prefs.ant && prefs.ant !== ant.state && hooks.c5Send) hooks.c5Send("ant " + prefs.ant);
        else {   // la C5 fait foi
          prefs.ant = ant.state; prefs.antSet = false; savePrefs();
          var sg = $("c5xAnt");
          if (sg) [].forEach.call(sg.children, function (x) { x.classList.toggle("on", x.dataset.v === ant.state); });
        }
      } else if (/unknown command 'ant'/.test(s)) ant.state = "old";
      antRender();
    });
  }
  function antAsk() {
    antHook();
    if (hooks.c5Send && hooks.c5Connected && hooks.c5Connected()) { ant.asked = Date.now(); hooks.c5Send("ant"); }
  }
  function antRender() {
    var el = $("c5xAntStat");
    if (!el) return;
    var con = hooks.c5Connected && hooks.c5Connected();
    el.textContent = !con ? L("Récepteur non connecté : le choix sera envoyé à la prochaine connexion.", "Receiver not connected: the choice will be sent on the next connection.")
      : ant.state === "old" ? L("Ce firmware ne gère pas le choix d'antenne (antenne intégrée). Installe FPVGate C5MK 1.3.1 ou plus récent dans « Mettre à jour un firmware ».", "This firmware can't switch antennas (built-in antenna). Install FPVGate C5MK 1.3.1 or newer in “Update a firmware”.")
      : ant.state === "ext" ? L("La C5 utilise l'antenne externe (prise IPEX).", "The C5 is using the external antenna (IPEX socket).")
      : ant.state === "int" ? L("La C5 utilise l'antenne intégrée.", "The C5 is using the built-in antenna.")
      : L("Lecture du réglage de la C5…", "Reading the C5's setting…");
    var w = $("c5xAntWarn");
    if (w) w.hidden = prefs.ant !== "ext" || ant.state === "old";
  }
  setInterval(function () {   // à chaque connexion de la C5 : lire (et appliquer) le choix d'antenne
    var con = !!(hooks.c5Connected && hooks.c5Connected());
    rxHook();
    if (!con) rx.fw = null;
    if (con !== ant.wasCon) setTimeout(fwRefresh, 0);
    if (con !== ant.wasCon && prefsCat === "hw") setTimeout(rxRender, 1800);
    if (con && !ant.wasCon) { ant.state = "unknown"; setTimeout(antAsk, 1500); rx.resp = false; rx.nofw = false; rx.asked2 = false; rx.conAt = Date.now(); rx.fwTries = 0; rx.fwAskAt = 0; ant.tries = 0; }
    // Choix d'antenne encore inconnu : la réponse à « ant » a pu se perdre : on redemande toutes les 3 s, 6 fois au plus.
    if (con && ant.state === "unknown" && Date.now() - (rx.conAt || 0) > 2500 && Date.now() - (ant.asked || 0) > 3000 && (ant.tries || 0) < 6) {
      ant.tries = (ant.tries || 0) + 1; antAsk();
    }
    // Version du firmware encore inconnue : la réponse à « status » a pu se perdre (Bluetooth chargé, file de la C5 pleine
    // au moment de la connexion) : on redemande toutes les 3 s, 6 fois au plus.
    if (con && !rx.fw && Date.now() - (rx.conAt || 0) > 2500 && Date.now() - (rx.fwAskAt || 0) > 3000 && (rx.fwTries || 0) < 6) {
      rx.fwAskAt = Date.now(); rx.fwTries = (rx.fwTries || 0) + 1;
      var busy = false; try { busy = !!(hooks.isRunning && hooks.isRunning()); } catch (e) {}
      if (rx.fwTries >= 3 && linkKind() === "ble" && !busy) {
        // Réponse longue (≈ 1 Ko) : avec le flux de mesures la C5 n'a plus de place pour l'envoyer par le fil et la jette.
        // Hors séance, on suspend le balayage une seconde le temps de la recevoir, puis on le relance (mêmes commandes que la page).
        try {
          hooks.c5Send("scan off");
          setTimeout(function () { try { hooks.c5Send("status"); } catch (e) {} }, 350);
          setTimeout(function () { try { hooks.c5Send("scan on"); } catch (e) {} }, 1500);
        } catch (e) {}
      } else {
        try { hooks.c5Send && hooks.c5Send("status"); } catch (e) {}
      }
    }
    fwWatch(con);
    if (!con) ant.state = "unknown";
    ant.wasCon = con;
  }, 1000);

  // ---- Firmware absent (1.1.1) ----------------------------------------------------------------
  // La carte est vue sur l'USB (une ESP32-C5 neuve se présente même sans firmware) mais rien ne répond :
  // ni réponse texte à « status », ni mesure. Après 3,5 s on redemande « status » (carte qui redémarre),
  // après 7 s on le dit, et un guide (même style que le tutoriel) mène à l'installateur intégré.
  function fwWatch(con) {
    if (!con) { if (rx.nofw) { rx.nofw = false; homeRender(); } rx.guided = false; return; }
    var recs = 0; try { recs = hooks.c5Records ? hooks.c5Records() : 0; } catch (e) {}
    if (rx.resp || recs > 0) { if (rx.nofw) { rx.nofw = false; homeRender(); } return; }
    var dt = Date.now() - rx.conAt;
    if (dt > 3500 && !rx.asked2) { rx.asked2 = true; try { hooks.c5Send && hooks.c5Send("status"); } catch (e) {} }
    if (rx.rebooting) return;
    // Carte peut-être restée en mode téléchargement (BOOT maintenu, ou après une installation) : on la
    // redémarre d'abord sur son firmware, sans la débrancher (rien n'est écrit). Au plus une tentative
    // automatique toutes les 2 minutes : une carte vraiment vide ne tourne pas en boucle.
    if (dt > 7000 && !rx.nofw && N && N.flashReboot && Date.now() - rx.autoAt > 120000) {
      rx.autoAt = Date.now(); fwReboot(false); return;
    }
    if (dt > 7000 && !rx.nofw) {
      rx.nofw = true; rx.fwFlow = true;
      if (window.C5Diag) try { C5Diag.log("Récepteur : la carte est vue mais le firmware ne répond pas"); } catch (e) {}
      homeRender();
      if (!rx.guided && window.C5Tuto && C5Tuto.fwGuide) { rx.guided = true; C5Tuto.fwGuide(true); }
    }
  }
  function fwInstall() { if (window.C5Flash) C5Flash.open({ board: rx.board || "c5zero" }); }
  // Carte prête après un « firmware absent » : installateur fermé, accueil, et tutoriel de l'appli
  // (sauf « Ne plus proposer » ; pendant une session : rien).
  function fwReady() {
    if (hooks.isRunning && hooks.isRunning()) return;
    try { if (window.C5Flash && C5Flash.isOpen()) C5Flash.close(); } catch (e) {}
    if (window.C5Flash && C5Flash.isOpen()) { rx.fwFlow = true; return; }   // écriture encore en cours : on attendra
    closeSheet(); closePanels(true); syncTabs();
    try { var setup = $("scrSetup"); if (setup && setup.hidden && hooks.showSetup) hooks.showSetup(); } catch (e) {}
    window.scrollTo(0, 0);
    homeRender();
    toast(L("Firmware OK : la carte répond", "Firmware OK: the board is answering") + (rx.fw ? " (" + rx.fw + ")" : "") + ".", 3000);
    if (window.C5Diag) try { C5Diag.log("Récepteur : firmware qui répond après installation / redémarrage ; tutoriel lancé"); } catch (e) {}
    setTimeout(function () {
      if (!window.C5Tuto || C5Tuto.isOpen() || (hooks.isRunning && hooks.isRunning())) return;
      var t = C5Tuto.state();
      if (t.state === "skipped") return;
      C5Tuto.start(t.state === "paused" && t.step > 1 ? t.step : 0);
    }, 1800);
  }
  function fwReboot(manual) {
    if (rx.rebooting || !N || !N.flashReboot) return;
    rx.rebooting = true; rx.manual = !!manual; homeRender();
    if (window.C5Diag) try { C5Diag.log("Récepteur : redémarrage de la carte (mode téléchargement ?)"); } catch (e) {}
    try { N.flashReboot(); } catch (e) { rebootDone(JSON.stringify({ ok: false, why: "error" })); }
  }
  function rebootDone(j) {
    var r = {}; try { r = JSON.parse(j) || {}; } catch (e) {}
    rx.rebooting = false;
    if (r.ok) {
      toast(L("Carte redémarrée sur son firmware…", "Board restarted on its firmware…"), 2500);
      rx.conAt = Date.now(); rx.asked2 = false; rx.nofw = false;   // nouvelle chance au firmware
    } else if (rx.manual) {
      toast(r.why === "no-rom" ? L("La carte n'est pas en mode installation. Si elle ne répond toujours pas : débranchez-la puis rebranchez-la.", "The board isn't in install mode. If it still doesn't answer: unplug it and plug it back in.")
        : L("Redémarrage impossible : débranchez la carte puis rebranchez-la.", "Couldn't restart it: unplug the board and plug it back in."), 4500);
    }
    rx.manual = false;
    homeRender();
  }

  // ---- Connexion au récepteur : câble USB ou boîtier 2 cartes en Bluetooth (1.1) ----------------
  // Le natif route les mêmes appels (requestDevice, open, read, write) vers l'USB ou le Bluetooth :
  // la page du chrono ne voit pas la différence. Le pont XIAO répond lui-même aux lignes « ! ».
  var lk = { info: null, asked: 0, hooked: false, wasCon: false, probing: false, msg: null, ble: null, bleAt: 0 };
  function linkKind() {
    try { if (N && N.getTransport) return N.getTransport() === "ble" ? "ble" : "usb"; } catch (e) {}
    return prefs.link === "ble" ? "ble" : "usb";
  }
  function linkBox() { try { return N && N.bleBox ? JSON.parse(N.bleBox()) : null; } catch (e) { return null; } }
  // État du lien Bluetooth envoyé par le natif à chaque changement (1.0 RC), relu sinon à la demande.
  function bleSt() {
    if (lk.ble && Date.now() - lk.bleAt < 1500) return lk.ble;
    try { if (N && N.bleState) { lk.ble = JSON.parse(N.bleState()); lk.bleAt = Date.now(); } } catch (e) {}
    return lk.ble;
  }
  window.__c5bleState = function (j) {
    try { lk.ble = JSON.parse(j); lk.bleAt = Date.now(); } catch (e) { return; }
    try { if (typeof homeRxRender === "function") homeRxRender(); if (linkPage()) linkRender(); } catch (e) {}
  };
  // 1.1.1 : le mode Bluetooth n'est accepté que si la carte XIAO ESP32-S3 du boîtier répond (courte
  // recherche Bluetooth, ~5 s). Sinon la connexion reste en USB et la raison est affichée.
  // Autorisation refusée (AN-31) : dire où la redonner. Après deux refus, Android n'affiche plus sa demande.
  function permMsg(kind) {
    return kind === "location"
      ? L("Autorisation refusée : sur cette version d'Android, chercher le boîtier en Bluetooth demande l'autorisation « Position » (ta position n'est ni lue ni envoyée). Ouvre les réglages de l'appli › Autorisations › Position › Autoriser, puis reviens et appuie sur « Connecter ».",
          "Permission refused: on this Android version, looking for the box over Bluetooth needs the “Location” permission (your location is neither read nor sent). Open the app's settings › Permissions › Location › Allow, then come back and tap “Connect”.")
      : L("Autorisation Bluetooth refusée. Ouvre les réglages de l'appli › Autorisations › Appareils à proximité › Autoriser, puis reviens et appuie sur « Connecter ».",
          "Bluetooth permission refused. Open the app's settings › Permissions › Nearby devices › Allow, then come back and tap “Connect”.");
  }
  window.__c5blePerm = function (kind) { lk.perm = kind || "nearby"; lk.msg = permMsg(lk.perm); linkRefresh(); };
  function permBack() {   // retour des réglages Android : le message disparaît si l'autorisation est donnée
    if (!lk.perm) return;
    try { if (N && N.bleBox && JSON.parse(N.bleBox()).perms) { lk.perm = null; lk.msg = null; linkRefresh(); } } catch (e) {}
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) permBack(); });
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-appset]") && N && N.openAppSettings) N.openAppSettings(); });
  function linkProbeMsg(r) {
    if (r && r.perm) { lk.perm = r.perm; return permMsg(r.perm); }
    if (r && r.why === "error") return L("Mode Bluetooth impossible : " + (r.msg || "Bluetooth indisponible") + ". La carte XIAO ESP32-S3 ne peut pas être recherchée. Le mode Bluetooth reste sélectionné, sans boîtier connecté.",
      "Bluetooth mode unavailable: " + (r.msg || "Bluetooth unavailable") + ". The XIAO ESP32-S3 board can't be searched for. Bluetooth mode stays selected, with no box connected.");
    return L("Mode Bluetooth impossible : la carte XIAO ESP32-S3 n'est pas disponible. Allume le boîtier 2 cartes (batterie), garde-le près du téléphone et vérifie que la XIAO a le firmware « Pont XIAO S3 (OSD + Bluetooth) ». Le mode Bluetooth reste sélectionné, sans boîtier connecté.",
      "Bluetooth mode unavailable: the XIAO ESP32-S3 board isn't available. Switch on the 2-board box (battery), keep it near the phone and check that the XIAO has the “XIAO S3 bridge (OSD + Bluetooth)” firmware. Bluetooth mode stays selected, with no box connected.");
  }
  function linkRefresh() {
    linkConnectUi();
    var sg = $("c5xLink");
    if (sg) [].forEach.call(sg.children, function (x) { x.classList.toggle("on", x.dataset.v === linkKind()); });
    linkRender();
  }
  // Le choix du mode (USB / Bluetooth) et l'état réel de la connexion sont deux choses distinctes : le mode est
  // sélectionné et gardé tout de suite, même sans boîtier. La recherche qui suit (autorisation Bluetooth comprise)
  // ne fait que vérifier si un boîtier répond ; si non, le message « Mode Bluetooth impossible » s'affiche,
  // le mode reste sélectionné et rien n'est connecté (les contrôles de connexion restent là).
  function setLink(v) {
    v = v === "ble" ? "ble" : "usb";
    if (lk.probing && v === "usb" && lk.cancel) lk.cancel();   // retour en USB pendant la recherche : on l'abandonne
    if (v === linkKind() || lk.probing) return;
    lk.msg = null; lk.perm = null;
    applyLink(v);
    if (v === "ble" && N && N.bleProbe) {
      lk.probing = true;
      var done = false, guard = null;
      var stop = function () { done = true; lk.probing = false; lk.cancel = null; clearTimeout(guard); window.__c5bleProbe = null; };
      var finish = function (r) {
        if (done) return;
        stop();
        if (!(r && r.ok)) lk.msg = linkProbeMsg(r);
        linkRefresh();
      };
      lk.cancel = function () { stop(); lk.msg = null; };
      window.__c5bleProbe = function (j) { var r = null; try { r = JSON.parse(j); } catch (e) {} finish(r); };
      guard = setTimeout(function () { finish({ ok: false, why: "none" }); }, 60000);   // (autorisation Bluetooth laissée sans réponse)
      linkRefresh();
      try { N.bleProbe(); } catch (e) { finish({ ok: false, why: "error", msg: String(e && e.message || e) }); }
    }
    linkRefresh();
  }
  function applyLink(v) {
    var con = !!(hooks.c5Connected && hooks.c5Connected());
    if (con && hooks.c5Disconnect) hooks.c5Disconnect();
    if (N && N.setTransport) N.setTransport(v);
    prefs.link = v; savePrefs();
    lk.info = null;
    linkConnectUi();
    toast(v === "ble" ? L("Mode Bluetooth sélectionné (boîtier 2 cartes)", "Bluetooth mode selected (2-board box)") : L("Mode câble USB sélectionné", "USB cable mode selected"), 2200);
  }
  function linkStateHtml() {   // recherche en cours ou refus du mode Bluetooth
    if (lk.probing) return '<p class="c5x-linkprobe" style="margin:8px 0 0;color:var(--soft)">' + L("Recherche de la carte XIAO ESP32-S3 du boîtier…", "Looking for the box's XIAO ESP32-S3 board…") + "</p>";
    if (lk.msg) return '<div class="notice err c5x-linkmsg" style="margin-top:8px">' + esc(lk.msg) +
      (lk.perm && N && N.openAppSettings ? '<button data-appset style="width:100%;margin-top:10px">' + L("Ouvrir les réglages de l'appli", "Open the app's settings") + "</button>" : "") + "</div>";
    return "";
  }
  function linkHook() {
    if (lk.hooked || !hooks.c5OnText) return;
    lk.hooked = true;
    hooks.c5OnText(function (s) {
      var m = /bridge ble (\d+) rate (\S+) mtu (\d+) in (\d+) out (\d+) drops (\d+)/.exec(s);
      if (!m) return;
      lk.info = { v: +m[1], rate: m[2], mtu: +m[3], recIn: +m[4], recOut: +m[5], drops: +m[6], at: Date.now() };
      var t = /txp (-?\d+)( auto)?(?: rssi (-?\d+))?/.exec(s), n = /nerr (\d+)/.exec(s);
      if (t) { lk.info.txp = +t[1]; lk.info.txpAuto = !!t[2]; lk.info.rssi = t[3] !== undefined ? +t[3] : null; }
      if (n) lk.info.nerr = +n[1];
      var w = /wifi (\d)/.exec(s); if (w) lk.info.wifi = +w[1];
      var bg = /budget (\d+)/.exec(s); if (bg) lk.info.budget = +bg[1];
      lk.info.level = hooks.c5Level ? hooks.c5Level() : null;
      try { qualityUpdate(lk.info); } catch (e) {}
      if (linkPage()) linkRender();
    });
  }
  // ── Qualité de la liaison Bluetooth (voyant de l'en-tête) ─────────────────────────────────────────
  // Signal du téléphone vu par le boîtier (dBm) ; on retire des niveaux si, depuis la dernière mesure (≈ 6 s), des envois
  // ont été perdus ou refaits, des notifications ont échoué, des mesures abandonnées ou si le débit est saturé.
  var QNAME = [["mauvaise", "poor"], ["faible", "weak"], ["moyenne", "fair"], ["bonne", "good"], ["excellente", "excellent"]];
  function qualityUpdate(i) {
    var b = bleSt() || {}, p = lk.qPrev, why = [], lvl = null;
    var r = i.rssi;
    if (r !== null && r !== undefined && r < 0) lvl = r >= -60 ? 4 : r >= -70 ? 3 : r >= -80 ? 2 : r >= -90 ? 1 : 0;
    var pen = 0;
    if (p) {
      var dt = (b.txFailed || 0) - p.txFailed, dr = (b.txRetried || 0) - p.txRetried, dn = (i.nerr || 0) - p.nerr, dd = (i.drops || 0) - p.drops;
      if (dt > 0) { pen += 2; why.push(L("envois perdus", "lost sends")); }
      else if (dr > 0 || dn > 0) { pen += 1; why.push(L("retransmissions", "retransmissions")); }
      if (dd > 0) { pen += 1; why.push(L("mesures abandonnées", "readings dropped")); }
    }
    if (i.budget !== undefined && i.budget < 8000) { pen += 1; why.push(L("débit saturé", "link saturated")); }
    lk.qPrev = { txFailed: b.txFailed || 0, txRetried: b.txRetried || 0, nerr: i.nerr || 0, drops: i.drops || 0 };
    if (lvl !== null) lvl = Math.max(0, lvl - pen);
    else if (pen) lvl = Math.max(0, 3 - pen);
    var name = lvl === null ? L("mesure en cours…", "measuring…") : QNAME[lvl][window.C5LANG === "en" ? 1 : 0];
    lk.q = { lvl: lvl, at: Date.now(), rssi: r, text: L("Liaison Bluetooth : ", "Bluetooth link: ") + name + (r !== null && r !== undefined && r < 0 ? " · " + r + " dBm" : "") + (why.length ? " · " + why.join(", ") : "") };
  }
  function linkQuality() {   // null hors Bluetooth ; lvl 0 (mauvaise) à 4 (excellente), null = pas encore mesuré
    if (linkKind() !== "ble") return null;
    var b = bleSt() || {};
    if (/^(reconnecting|btoff|lost|error|connecting|scan)$/.test(b.state || "")) return { lvl: 0, text: L("Liaison Bluetooth : ", "Bluetooth link: ") + bleStateWord(b) };
    if (!lk.q || Date.now() - lk.q.at > 25000) return { lvl: null, text: L("Liaison Bluetooth : mesure en cours…", "Bluetooth link: measuring…") };
    return lk.q;
  }
  function linkAsk() {
    linkHook();
    if (linkKind() === "ble" && hooks.c5Send && hooks.c5Connected && hooks.c5Connected()) { lk.asked = Date.now(); hooks.c5Send("!info"); }
  }
  function linkSectionHtml() {
    return seg("c5xLink", { usb: L("Câble USB", "USB cable"), ble: "Bluetooth" }, linkKind()) + '<div id="c5xLinkInfo"></div>';
  }
  function bleStateWord(b) {
    var k = b && b.state || "idle";
    return k === "scan" ? L("recherche…", "searching…") : k === "connecting" ? L("connexion…", "connecting…")
      : k === "reconnecting" ? L("reconnexion (essai ", "reconnecting (attempt ") + (b.attempt || 1) + ")"
      : k === "btoff" ? L("Bluetooth du téléphone désactivé", "phone Bluetooth off") : k === "lost" ? L("boîtier introuvable", "box not found")
      : k === "error" ? L("erreur", "error") + (b.msg ? " : " + esc(b.msg) : "") : L("non connecté", "not connected");
  }
  function bleDiagRow(b) {
    if (!b) return "";
    var bits = [];
    if (b.mtu) bits.push("MTU " + b.mtu);
    if (b.reconnects) bits.push(b.reconnects + L(" reconnexion", " reconnection") + (b.reconnects > 1 ? "s" : ""));
    if (b.txRetried) bits.push(b.txRetried + L(" envoi(s) répété(s)", " send(s) retried"));
    if (b.txFailed) bits.push(b.txFailed + L(" envoi(s) perdu(s)", " send(s) lost"));
    return '<div class="c5x-kv"><span>' + L("Diagnostic", "Diagnostic") + "</span><b" + (b.txFailed ? ' class="warn"' : "") + ">" + bits.join(" · ") + "</b></div>";
  }
  // Test de puissance Bluetooth (pont v8) : forcer la puissance d'émission de la XIAO pour
  // mesurer sa gêne sur la C5 et la marge de la liaison. Ne touche ni la mesure ni la détection.
  function txpTestHtml(i) {
    var cur = i.txpAuto ? "auto" : (i.txp > 0 ? "+" : "") + i.txp;
    var opts = { auto: "Auto", "+9": "+9", "-3": "−3", "-12": "−12", "-21": "−21" };   // (« +9 » : garde l'ordre d'affichage)
    var sel = lk.txpWant && opts[lk.txpWant] ? lk.txpWant : (opts[cur] ? cur : "auto");
    var dbm = function (v) { return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v) + " dBm"; };
    return '<div style="margin-top:12px"><div class="c5x-kv" style="margin-bottom:6px"><span>' + L("Puissance Bluetooth (test)", "Bluetooth power (test)") + "</span><b>" +
      dbm(i.txp) + (i.txpAuto ? L(" · auto", " · auto") : L(" · fixée", " · fixed")) + "</b></div>" +
      seg("c5xTxp", opts, sel) +
      '<div class="c5x-kvs" style="margin-top:8px">' +
      '<div class="c5x-kv"><span>' + L("Signal du téléphone reçu", "Phone signal received") + "</span><b>" + (i.rssi !== null && i.rssi !== undefined ? dbm(i.rssi) : "–") + "</b></div>" +
      '<div class="c5x-kv"><span>' + L("Niveau C5 (pilote 1, moyenne)", "C5 level (pilot 1, average)") + "</span><b>" + (Number.isFinite(i.level) ? i.level.toFixed(1) + " dB" : "–") + "</b></div>" +
      '<div class="c5x-kv"><span>' + L("Wi-Fi OSD de la XIAO", "XIAO OSD Wi-Fi") + "</span><b>" + (i.wifi === undefined ? "–" : i.wifi ? L("allumé", "on") : L("coupé", "off")) + "</b></div>" +
      '<div class="c5x-kv"><span>' + L("Erreurs d'envoi / perdues", "Send errors / lost") + "</span><b" + (i.nerr || i.drops ? ' class="warn"' : "") + ">" + (i.nerr || 0) + " / " + (i.drops || 0) + "</b></div>" +
      "</div>" +
      '<button class="ghost" id="c5xWifiTest" style="width:100%;margin-top:8px">' + (lk.wifiTest ? L("Arrêter le test Wi-Fi OSD", "Stop the OSD Wi-Fi test") : L("Allumer le Wi-Fi OSD (test, sans session)", "Turn on the OSD Wi-Fi (test, no session)")) + "</button>" +
      (lk.wifiTest && !bx.uid ? '<div class="notice err" style="margin-top:8px">' + L("Saisis une bind phrase dans Réglages › OSD (n'importe quel mot pour ce test).", "Enter a bind phrase in Settings › OSD (any word for this test).") + "</div>" : "") +
      muted(L("Wi-Fi OSD : le bouton fait envoyer « FPVGATE OSD OK » aux lunettes chaque seconde, ce qui garde le Wi-Fi de la XIAO allumé. Compare le niveau de la C5 allumé puis arrêté (attends 30 s après l'arrêt).",
        "OSD Wi-Fi: the button sends “FPVGATE OSD OK” to the goggles every second, which keeps the XIAO's Wi-Fi on. Compare the C5 level on, then stopped (wait 30 s after stopping)."), 6) +
      muted(L("Pour le test : drone éteint, compare le niveau de la C5 à +9 puis à −21 (attends 20 s à chaque fois). Ensuite, téléphone à sa place habituelle, descends palier par palier et garde le plus bas où les erreurs restent à 0. Repasse sur Auto à la fin : un redémarrage du boîtier y revient aussi.",
        "For the test: drone off, compare the C5 level at +9 then at −21 (wait 20 s each time). Then, phone in its usual spot, step down and keep the lowest level where errors stay at 0. Go back to Auto at the end: restarting the box also does."), 6) + "</div>";
  }
  // Test Wi-Fi OSD : maintient le texte de test de l'OSD (comme « Tester l'OSD », renouvelé),
  // donc le Wi-Fi de la XIAO, sans session. Rien d'envoyé si l'OSD n'a pas de bind phrase.
  function wifiTestTick() {
    if (!lk.wifiTest) return;
    if (!(hooks.c5Connected && hooks.c5Connected())) { lk.wifiTest = false; return; }
    if (!prefs.osdOn) { prefs.osdOn = true; savePrefs(); osdConfigure(); }
    osd.testUntil = Date.now() + 2500;
  }
  setInterval(wifiTestTick, 1000);
  function linkRender() {
    var el = $("c5xLinkInfo"), dg = $("c5xLinkDiag"); if (!el && !dg) return;
    var ble = linkKind() === "ble", con = !!(hooks.c5Connected && hooks.c5Connected()), h = "", d = "";
    if (!ble) {
      h = linkStateHtml() + '<div class="c5x-kvs" style="margin-top:8px"><div class="c5x-kv"><span>' + L("État", "Status") + "</span><b" + (con ? ' class="ok"' : "") + ">" +
        (con ? L("C5 connectée en USB", "C5 connected over USB") : L("non connecté", "not connected")) + "</b></div></div>" +
        muted(L("La C5 est branchée au téléphone avec un câble ou un adaptateur USB-C OTG.", "The C5 is plugged into the phone with a USB-C OTG cable or adapter."), 8);
      d = (con && hooks.c5LevelBle ? '<div class="c5x-kvs" style="margin-top:8px"><div class="c5x-kv"><span>' + L("Niveau C5 (pilote 1, comme en Bluetooth)", "C5 level (pilot 1, as over Bluetooth)") + "</span><b>" +
          (Number.isFinite(lk.usbLevel) ? lk.usbLevel.toFixed(1) + " dB" : "–") + "</b></div></div>" +
          muted(L("Calculé comme le fait le boîtier Bluetooth (plus forte mesure par groupe), pour comparer avec le niveau affiché en Bluetooth au même endroit, drone éteint.",
            "Computed the way the Bluetooth box does (strongest reading per group), to compare with the level shown over Bluetooth in the same spot, drone off."), 6) : "");
    } else {
      var box = linkBox(), i = lk.info;
      h = linkStateHtml() + '<div class="c5x-kvs" style="margin-top:8px">' +
        '<div class="c5x-kv"><span>' + L("Boîtier", "Box") + "</span><b>" + (box && box.addr ? esc(box.name || box.addr) : L("aucun (choisis-le avec « Connecter »)", "none (pick it with “Connect”)")) + "</b></div>" +
        '<div class="c5x-kv"><span>' + L("État", "Status") + "</span><b" + (con ? ' class="ok"' : "") + ">" + (con ? L("connecté", "connected") : bleStateWord(bleSt())) + "</b></div>" +
        (con && i ? '<div class="c5x-kv"><span>' + L("Firmware XIAO", "XIAO firmware") + "</span><b>" + L("pont Bluetooth v", "Bluetooth bridge v") + i.v + "</b></div>" : "") +
        "</div>" +
        muted(L("Boîtier 2 cartes alimenté par une batterie : la XIAO ESP32-S3 relie la C5 au téléphone en Bluetooth et envoie l'OSD aux lunettes. Il faut les firmwares « FPVGate C5MK modifié (Bluetooth) » 1.3.1-bp4 sur la C5 et « Pont XIAO S3 (OSD + Bluetooth) » sur la XIAO, et le 4e fil (XIAO D6 → C5 4).",
          "2-board box on a power bank: the XIAO ESP32-S3 links the C5 to the phone over Bluetooth and sends the OSD to the goggles. It needs the “Modified FPVGate C5MK (Bluetooth)” 1.3.1-bp4 firmware on the C5, “XIAO S3 bridge (OSD + Bluetooth)” on the XIAO, and the 4th wire (XIAO D6 → C5 4)."), 8) +
        muted(L("Les mesures sont horodatées par la C5 : le délai du Bluetooth ne décale pas les temps. Pour ménager la liaison, le boîtier regroupe les mesures (jusqu'à 500 par seconde, selon ce que le Bluetooth fait passer) en gardant chaque pic de passage avec son heure exacte. La mise à jour du firmware de la C5 et du pont se fait en USB ou en Bluetooth (Réglages › Mettre à jour un firmware).",
          "Readings are timestamped by the C5: the Bluetooth delay doesn't shift the times. To spare the link, the box groups the readings (up to 500 per second, depending on what Bluetooth can carry), keeping every pass peak with its exact time. The C5 and bridge firmware can be updated over USB or Bluetooth (Settings › Update a firmware)."), 6) +
        (box && box.addr ? '<button class="ghost" id="c5xBleForget" style="width:100%;margin-top:10px">' + L("Oublier ce boîtier", "Forget this box") + "</button>" : "");
      d = '<div class="c5x-kvs" style="margin-top:8px">' + bleDiagRow(bleSt()) +
        (con && i ? '<div class="c5x-kv"><span>' + L("Mesures transmises", "Readings sent") + "</span><b>" +
          (i.recIn && i.recOut ? (i.recOut >= i.recIn ? L("toutes", "all") : L("1 sur ", "1 in ") + Math.round(i.recIn / i.recOut)) : "–") + " · " + (i.rate === "auto" ? L("débit auto", "auto rate") : i.rate === "all" ? L("toutes", "all") : i.rate + " Hz") +
          (i.drops ? " · " + i.drops + L(" perdues", " lost") : "") + "</b></div>" : "") +
        "</div>" + (con && i && i.txp !== undefined ? txpTestHtml(i) : "");
    }
    if (el) el.innerHTML = h;
    if (dg) dg.innerHTML = '<div class="c5x-kvs"><div class="c5x-kv"><span>' + L("Liaison", "Link") + "</span><b>" + (ble ? "Bluetooth" : L("Câble USB", "USB cable")) + "</b></div></div>" +
      (d || muted(ble ? L("Connecte le boîtier Bluetooth pour voir ses mesures.", "Connect the Bluetooth box to see its readings.") : L("Connecte le récepteur en USB pour voir le niveau de la C5.", "Connect the receiver over USB to see the C5 level."), 8));
    var tp = $("c5xTxp");
    if (tp) tp.onclick = function (e) {
      var b = e.target.closest("button"); if (!b || !hooks.c5Send) return;
      lk.txpWant = b.dataset.v;
      hooks.c5Send(b.dataset.v === "auto" ? "!txp auto" : "!txp " + b.dataset.v);
      setTimeout(linkAsk, 400);
      Array.prototype.forEach.call(tp.children, function (x) { x.className = x === b ? "on" : ""; });
    };
    var wt = $("c5xWifiTest");
    if (wt) wt.onclick = function () { lk.wifiTest = !lk.wifiTest; wifiTestTick(); setTimeout(linkAsk, 1500); linkRender(); };
    var f = $("c5xBleForget");
    if (f) f.onclick = function () {
      if (hooks.c5Connected && hooks.c5Connected() && hooks.c5Disconnect) hooks.c5Disconnect();
      if (N && N.bleForget) N.bleForget();
      lk.info = null; linkRender();
    };
  }
  // Écran « Connecter » : choix USB / Bluetooth sous le bouton.
  function linkSteps() {
    var u = $("c5xStepsUsb"), b = $("c5xStepsBle"), ble = linkKind() === "ble";
    if (u) u.hidden = ble;
    if (b) b.hidden = !ble;
  }
  function linkConnectUi() {
    var btn = $("btnConnect"); if (!btn) return;
    var ble = linkKind() === "ble";
    linkSteps();
    var host = $("c5xLinkPick");
    if (!host) {
      host = document.createElement("div"); host.id = "c5xLinkPick"; host.style.marginTop = "14px";
      btn.parentNode.insertBefore(host, btn.nextSibling);
    }
    host.innerHTML = seg("c5xLinkC", { usb: L("Câble USB", "USB cable"), ble: "Bluetooth" }, ble ? "ble" : "usb") + linkStateHtml() +
      '<p class="muted" style="margin:8px 0 0">' + (ble ? L("Boîtier 2 cartes allumé, à portée du téléphone. La première fois, choisis-le dans la liste.", "2-board box switched on, in range of the phone. The first time, pick it from the list.")
        : L("Récepteur branché au téléphone (USB-C OTG).", "Receiver plugged into the phone (USB-C OTG).")) + "</p>";
    btn.textContent = ble ? L("Connecter le boîtier Bluetooth", "Connect the Bluetooth box") : L("Connecter le récepteur", "Connect receiver");
    $("c5xLinkC").onclick = function (e) { var b = e.target.closest("button"); if (b) setLink(b.dataset.v); };
  }
  setInterval(function () {   // à chaque connexion en Bluetooth : état du pont
    permBack();
    var con = !!(hooks.c5Connected && hooks.c5Connected());
    if (con && !lk.wasCon) { lk.txpWant = null; setTimeout(linkAsk, 2500); }   // (le pont redémarre en puissance auto)
    if (con && linkKind() === "ble" && Date.now() - lk.asked > (linkPage() ? 5000 : 6000)) linkAsk();   // aussi hors de la page Matériel : voyant de qualité
    if (con !== lk.wasCon && linkPage()) linkRender();
    if (con && linkKind() !== "ble" && linkPage() && hooks.c5LevelBle && Date.now() - (lk.lvlAt || 0) > 5000) {
      lk.lvlAt = Date.now(); lk.usbLevel = hooks.c5LevelBle(); linkRender();
    }
    lk.wasCon = con;
  }, 1000);

  function seg(id, options, current) {
    return '<div class="seg" id="' + id + '">' + Object.keys(options).map(function (k) {
      return '<button data-v="' + k + '" class="' + (k === current ? "on" : "") + '">' + options[k] + "</button>";
    }).join("") + "</div>";
  }
  // ---- Réglages : page d'accueil par catégories + sous-pages (v3.8) ---------------------------
  // Les réglages de la page du chrono (pilotes, sensibilité, temps minimum, annonce vocale,
  // calibration, graphique RSSI) sont DÉPLACÉS ici tels quels (mêmes id, mêmes événements) :
  // ils ne sont jamais recréés. Avant chaque rendu, ils sont « garés » dans #c5xPark.
  var prefsCat = null;   // null = page d'accueil des Réglages
  var diagFrom = null;   // « Outils de diagnostic » ouvert depuis « Matériel et firmware » : le retour y ramène
  function linkPage() { return prefsCat === "hw" || prefsCat === "diag"; }   // pages qui affichent l'état de la liaison
  var ICONS = {
    timing: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6M19 5l1.5-1.5"/>',
    pilots: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.7-3.6 3.3-5.5 6.5-5.5s5.8 1.9 6.5 5.5"/><path d="M15.5 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .8 3.2 2.5 3.6 5.2"/>',
    display: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/><path d="M7 12l3-3 2 2 4-4"/>',
    osd: '<path d="M2 9.5C2 7.6 3.6 6 5.5 6h13C20.4 6 22 7.6 22 9.5V13c0 2.2-1.8 4-4 4h-2.2c-1 0-1.9-.6-2.3-1.5l-.6-1.2a1 1 0 0 0-1.8 0l-.6 1.2c-.4.9-1.3 1.5-2.3 1.5H6c-2.2 0-4-1.8-4-4z"/><path d="M6.5 11h3M14.5 11h3"/>',
    hw: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    data: '<ellipse cx="12" cy="5.5" rx="7.5" ry="2.8"/><path d="M4.5 5.5v6.5c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V5.5"/><path d="M4.5 12v6.2c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V12"/>',
    about: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r=".6" fill="currentColor"/>',
    diag: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
  };
  function catList() {
    return [
      { id: "timing", t: L("Chronométrage", "Timing"), d: L("Sensibilité, calibration de la gate, seuils d'entrée et de sortie, analyse de la réception.", "Sensitivity, gate calibration, entry and exit thresholds, reception analysis.") },
      { id: "pilots", t: L("Pilotes / Drones / Pistes", "Pilots / Drones / Tracks"), d: L("Noms, couleurs, canaux vidéo, drone de chaque pilote, fiches pilotes et pistes.", "Names, colours, video channels, each pilot's drone, pilot records and tracks.") },
      { id: "display", t: L("Affichage et voix", "Display and voice"), d: L("Thème, couleurs, langue, annonces vocales et options pendant la course.", "Theme, colours, language, voice announcements and race options.") },
      { id: "osd", t: L("OSD HDZero", "HDZero OSD"), d: L("Le chrono dans les lunettes : bind phrase, position, test et notice de montage.", "The timer in your goggles: bind phrase, position, test and assembly guide.") },
      { id: "hw", t: L("Matériel et firmware", "Hardware and firmware"), d: L("Récepteur, antenne, mise à jour des firmwares et boîtiers à imprimer.", "Receiver, antenna, firmware updates and cases to print.") },
      { id: "diag", t: L("Outils de diagnostic", "Diagnostic tools"), d: L("Diagnostic USB, liaison Bluetooth, tests de puissance et de Wi-Fi OSD, niveau de la C5.", "USB diagnostic, Bluetooth link, power and OSD Wi-Fi tests, C5 level.") },
      { id: "data", t: L("Sauvegarde et restauration", "Backup and restore"), d: L("Toutes tes données dans un fichier : pour les garder à l'abri ou les retrouver sur un autre téléphone.", "All your data in one file: to keep it safe or move it to another phone.") },
      { id: "about", t: L("À propos et support", "About and support"), d: L("Version, licences, liens, documentation et contact.", "Version, licences, links, documentation and contact.") },
    ];
  }
  function icon(id, cls) {
    return '<svg class="' + (cls || "") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[id] + "</svg>";
  }
  var SENS_FR = { vlow: "Très basse", low: "Basse", medium: "Moyenne", high: "Haute", auto: "Auto" };
  var SENS_EN = { vlow: "Very low", low: "Low", medium: "Medium", high: "High", auto: "Auto" };
  function summary() { try { return hooks.summary ? hooks.summary() : null; } catch (e) { return null; } }
  function catStatus(id) {
    var s = summary(), con = !!(hooks.c5Connected && hooks.c5Connected());
    switch (id) {
      case "timing":
        if (!s) return "";
        return L("Sensibilité ", "Sensitivity ") + (window.C5LANG === "en" ? SENS_EN : SENS_FR)[s.sens] +
          (s.custom && s.sens !== "auto" ? L(" · seuils perso", " · custom thresholds") : "") + " · " + L("tour min ", "min lap ") + nb1(s.minLapS) + " s";
      case "pilots":
        if (!s) return "";
        var nd = drones().length;
        return s.pilots.map(function (p) { return p.name + " (" + p.ch + ")"; }).join(", ") + " · " + nd + " " + L(nd > 1 ? "drones" : "drone", nd === 1 ? "drone" : "drones");
      case "display":
        return THEMES_L()[prefs.theme] + " · " + L("voix ", "voice ") + (prefs.voiceLang === "en" ? "EN" : "FR") + (s && !s.voice ? L(" (coupée)", " (off)") : "") + (prefs.bigClock ? L(" · grand chrono", " · big clock") : "");
      case "osd":
        return prefs.osdOn ? L("Activé · ligne ", "On · row ") + osdRow() : L("Désactivé", "Off");
      case "hw":
        return (linkKind() === "ble" ? "Bluetooth · " : "") + (!con ? L("Récepteur non connecté", "Receiver not connected")
          : L("C5 connectée", "C5 connected")) + (rx.fw ? " · " + fwText(fwStatus()).replace(/^Firmware /, "firmware ") : "") + (ant.state === "ext" ? " · IPEX" : ant.state === "int" ? L(" · antenne intégrée", " · built-in antenna") : "");
      case "data":
        var h0 = history();
        return h0.length + " session" + (h0.length > 1 ? "s" : "") + " · " + registry().length + L(" pilote", " pilot") + (registry().length > 1 ? "s" : "") + " · " + drones().length + " drone" + (drones().length > 1 ? "s" : "");
      case "about":
        return "Chrono FPV " + versionLabel() + (updHasNews() && upd.info ? L(" · mise à jour ", " · update ") + updVer(upd.info.version) + L(" disponible", " available") : "");
    }
    return "";
  }
  function THEMES_L() { return window.C5LANG === "en" ? { competition: "Custom", neon: "Neon", oled: "OLED", osd: "OSD", soleil: "Sunlight", classique: "Classic" } : THEMES; }
  function appVersion() { try { return (N && N.appVersion && N.appVersion()) || ""; } catch (e) { return ""; } }
  // « 1.0-beta2 » s'affiche « 1.0 bêta 2 » (ou « 1.0 beta 2 » en anglais).
  function versionLabel() {
    var v = appVersion();
    if (window.C5Update && C5Update.parse(v)) return C5Update.label(v, window.C5LANG === "en");
    return v.replace(/-beta(\d*)$/i, function (m, n) { return L(" bêta", " beta") + (n && n !== "1" ? " " + n : ""); });
  }
  // Versions de test : bêta et Release Candidate (1.0 RC) ; elles reçoivent les versions de test suivantes.
  // Animation d'ouverture (1.0 RC) : réglage gardé côté natif, lu avant le chargement de la page.
  function introOn() { try { return N && N.introGet ? !!N.introGet() : false; } catch (e) { return false; } }
  function isBeta() { return /-(beta|rc)\d*$/i.test(appVersion()); }
  function isRc() { return /-rc\d*$/i.test(appVersion()); }

  // ---- mises à jour de l'appli (1.0 bêta 2) ----------------------------------------------------
  // L'appli native lit les releases GitHub du projet ; c5-update.js choisit la version à proposer.
  // Jamais de téléchargement sans un appui, jamais d'installation pendant une course ; Android
  // demande toujours une confirmation finale (appli hors magasin).
  var upd = { state: "idle", info: null, done: 0, total: 0, msg: "", manual: false };
  function updSupported() { return !!(N && N.updateCheck && window.C5Update); }
  function updAuto() { return prefs.updAuto !== false; }
  function updBetas() { return typeof prefs.updBeta === "boolean" ? prefs.updBeta : isBeta(); }
  function updRunning() { return document.body.classList.contains("c5x-running"); }
  function updCheck(manual) {
    if (!updSupported() || upd.state === "checking" || upd.state === "downloading") return;
    upd.state = "checking"; upd.manual = !!manual; upd.msg = "";
    updRender();
    try { N.updateCheck(); } catch (e) { upd.state = "error"; upd.msg = String(e && e.message || e); updRender(); }
  }
  function updStartup() {
    if (!updSupported()) return;
    try { var rv = N.updateReady && N.updateReady(); if (rv) { upd.state = "ready"; upd.info = { version: rv, title: "", notes: "", size: 0 }; } } catch (e) {}
    if (upd.state === "idle" && C5Update.due(prefs.updLast || 0, Date.now(), updAuto())) updCheck(false);
    updRender();
  }
  function updateEvent(o) {
    if (!o) return;
    if (o.t === "fwnotes") { fwNotesEvent(o); return; }
    if (o.t === "check") {
      prefs.updLast = Date.now(); savePrefs();
      if (!o.ok) { upd.state = "error"; upd.msg = o.msg || ""; if (upd.manual) toast(L("Vérification impossible (pas de connexion ?)", "Couldn't check (no connection?)"), 3000, "warn"); }
      else {
        var info = C5Update.pick(o.releases, appVersion(), updBetas());
        if (upd.state !== "ready" || info) { upd.info = info; upd.state = info ? "avail" : "none"; }
        if (upd.manual && !info) toast(L("Chrono FPV est à jour ✓", "Chrono FPV is up to date ✓"), 2400);
      }
    } else if (o.t === "progress") { upd.state = "downloading"; upd.done = o.done || 0; upd.total = o.total || (upd.info && upd.info.size) || 0; }
    else if (o.t === "ready") { upd.state = "ready"; if (upd.info && o.version) upd.info.version = o.version; toast(L("Mise à jour téléchargée et vérifiée", "Update downloaded and verified"), 2600); }
    else if (o.t === "permission") { upd.state = "perm"; }
    else if (o.t === "denied") { upd.state = "ready"; toast(L("Autorisation refusée : l'installation n'a pas été lancée", "Permission refused: the install wasn't started"), 4000, "warn"); }
    else if (o.t === "installing") { upd.state = "ready"; }
    else if (o.t === "error") {
      var why = {
        cancel: L("Téléchargement annulé.", "Download cancelled."),
        network: L("Téléchargement interrompu. Vérifie ta connexion et réessaie.", "Download interrupted. Check your connection and try again."),
        signature: L("Fichier refusé : il n'est pas signé par l'auteur de Chrono FPV.", "File refused: it isn't signed by the author of Chrono FPV."),
        "package": L("Fichier refusé : ce n'est pas Chrono FPV.", "File refused: it isn't Chrono FPV."),
        older: L("Fichier refusé : il n'est pas plus récent que ta version.", "File refused: it isn't newer than your version."),
        invalid: L("Fichier refusé : APK illisible.", "File refused: unreadable APK."),
        url: L("Lien de téléchargement refusé.", "Download link refused."),
        missing: L("Le fichier téléchargé n'est plus là : télécharge-le à nouveau.", "The downloaded file is gone: download it again."),
      }[o.code] || L("Échec : ", "Failed: ") + (o.msg || o.code || "");
      upd.state = o.code === "cancel" || o.code === "missing" ? (upd.info ? "avail" : "idle") : "fail";
      upd.msg = why;
      if (o.code !== "cancel") toast(why, 4500, "bad");
    }
    updRender();
  }
  function updMB(b) { return b > 0 ? nb1(b / 1048576) + L(" Mo", " MB") : ""; }
  function updVer(v) { return C5Update.label(v, window.C5LANG === "en"); }
  function updSectionHtml() {
    if (!updSupported()) return muted(L("Les mises à jour automatiques fonctionnent dans l'appli Android.", "Automatic updates work in the Android app."), 0);
    var i = upd.info, h = "", st = upd.state, busy = st === "checking" || st === "downloading";
    if (st === "avail" || st === "downloading" || st === "ready" || st === "perm" || (st === "fail" && i)) {
      h += '<div class="c5x-updnew"><b>' + L("Nouvelle version : ", "New version: ") + esc(i ? updVer(i.version) : "") + "</b>" +
        (i && i.prerelease ? ' <span class="c5x-badge">' + L("bêta", "beta") + "</span>" : "") +
        (i && i.notes ? '<p class="c5x-updnotes">' + esc(C5Update.plainNotes(i.notes, 700, window.C5LANG === "en" ? "en" : "fr")) + "</p>" : "") + "</div>";
      if (st === "downloading") {
        var pc = upd.total ? Math.round(100 * upd.done / upd.total) : 0;
        h += '<div class="c5x-prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pc + '"><i style="width:' + pc + '%"></i></div>' +
          '<p class="muted" style="margin:6px 0 0">' + L("Téléchargement… ", "Downloading… ") + pc + " % · " + updMB(upd.done) + (upd.total ? " / " + updMB(upd.total) : "") + "</p>" +
          '<button class="ghost" id="c5xUpdCancel" style="width:100%;margin-top:8px">' + L("Annuler", "Cancel") + "</button>";
      } else if (st === "ready" || st === "perm") {
        h += (st === "perm" ? '<p class="c5x-betanote">' + L("Android demande d'autoriser Chrono FPV à installer des applis : active l'option puis reviens ici, l'installation se lance.", "Android asks you to allow Chrono FPV to install apps: turn it on then come back here, the install starts.") + "</p>" : "") +
          '<button class="primary" id="c5xUpdInstall" style="width:100%;margin-top:10px"' + (updRunning() ? " disabled" : "") + ">" + L("Installer la mise à jour", "Install the update") + "</button>" +
          muted(updRunning() ? L("Termine la course avant d'installer.", "Finish the race before installing.")
            : L("Android affiche ensuite « Mettre à jour » : un appui suffit. Ton historique, tes pilotes et tes réglages sont conservés.", "Android then shows \"Update\": one tap is enough. Your history, pilots and settings are kept."), 6);
      } else {
        h += '<button class="primary" id="c5xUpdGet" style="width:100%;margin-top:10px">' + L("Mettre à jour", "Update") + "</button>" +
          (st === "fail" && upd.msg ? '<p style="margin:6px 0 0;color:var(--bad)">' + esc(upd.msg) + "</p>" : "") +
          muted((i && i.size ? updMB(i.size) + " · " : "") + L("Le fichier vient des releases GitHub de Chrono FPV. Il est vérifié (même signature que ton appli) avant l'installation.", "The file comes from Chrono FPV's GitHub releases. It's checked (same signature as your app) before installing."), 6);
      }
    } else {
      var last = prefs.updLast ? new Date(prefs.updLast) : null;
      h += '<div class="c5x-kvs"><div class="c5x-kv"><span>' + L("État", "Status") + "</span><b" + (st === "none" ? ' class="ok"' : st === "error" ? ' class="warn"' : "") + ">" +
        (st === "checking" ? L("Vérification…", "Checking…") : st === "none" ? L("À jour ✓", "Up to date ✓") : st === "error" ? L("Vérification impossible", "Couldn't check") : st === "fail" ? L("Échec", "Failed") : "–") + "</b></div>" +
        '<div class="c5x-kv"><span>' + L("Dernière vérification", "Last check") + "</span><b>" + (last ? esc(last.toLocaleDateString() + " " + last.toLocaleTimeString().slice(0, 5)) : "–") + "</b></div></div>" +
        (st === "fail" && upd.msg ? '<p style="margin:6px 0 0;color:var(--bad)">' + esc(upd.msg) + "</p>" : "");
    }
    h += '<button class="ghost" id="c5xUpdCheck" style="width:100%;margin-top:10px"' + (busy ? " disabled" : "") + ">" + L("Vérifier maintenant", "Check now") + "</button>" +
      '<label class="check" style="margin-top:10px"><input type="checkbox" id="c5xUpdAuto"' + (updAuto() ? " checked" : "") + ">" + L("Vérifier automatiquement (une fois par jour, au démarrage)", "Check automatically (once a day, at start-up)") + "</label>" +
      '<label class="check"><input type="checkbox" id="c5xUpdBeta"' + (updBetas() ? " checked" : "") + ">" + L("Recevoir aussi les versions bêta", "Also get beta versions") + "</label>" +
      muted(L("Seule la liste des versions est lue sur GitHub ; aucune donnée personnelle n'est envoyée.", "Only the list of versions is read from GitHub; no personal data is sent."), 6);
    return h;
  }
  // ---- Fenêtre de patch note (1.1.1) : affichée avant toute mise à jour --------------------------
  // Ouverte une fois par nouvelle version au démarrage (si rien d'autre n'est à l'écran), par « Voir »
  // sur la carte de l'accueil et par « Mettre à jour » dans les Réglages. Le téléchargement ne démarre
  // qu'avec « Mettre à jour » dans cette fenêtre ; elle suit ensuite le téléchargement et l'installation.
  function updDownload() {
    if (!upd.info || updRunning()) return;
    upd.state = "downloading"; upd.done = 0; upd.total = upd.info.size || 0; upd.msg = ""; updRender();
    N.updateDownload(upd.info.url);
  }
  function updPatchOpen() {
    if (!upd.info || updRunning()) return;
    var w = $("c5xPatch");
    if (!w) {
      w = document.createElement("div"); w.id = "c5xPatch"; w.className = "c5x-thelpbox c5x-patch";
      document.body.appendChild(w);
    }
    updPatchRender();
  }
  function updPatchClose() { var w = $("c5xPatch"); if (w) w.remove(); }
  function updPatchRender() {
    var w = $("c5xPatch"); if (!w) return;
    var i = upd.info, st = upd.state;
    if (!i) { updPatchClose(); return; }
    var notes = i.notes ? C5Update.notesHtml(i.notes, window.C5LANG === "en" ? "en" : "fr") : "";
    notes = notes.replace(/^<h3>[^<]*Chrono FPV[^<]*<\/h3>/i, "");   // titre de la note = titre de la fenêtre
    var foot;
    if (st === "downloading") {
      var pc = upd.total ? Math.round(100 * upd.done / upd.total) : 0;
      foot = '<div class="c5x-prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pc + '"><i style="width:' + pc + '%"></i></div>' +
        '<p class="muted" style="margin:0">' + L("Téléchargement… ", "Downloading… ") + pc + " %" + (upd.total ? " · " + updMB(upd.done) + " / " + updMB(upd.total) : "") + "</p>" +
        '<div class="c5x-tnav"><button class="ghost" id="c5xPatchLater">' + L("Fermer", "Close") + '</button><button id="c5xPatchCancel">' + L("Annuler", "Cancel") + "</button></div>";
    } else if (st === "ready" || st === "perm") {
      foot = (st === "perm" ? '<p class="c5x-betanote" style="margin:0">' + L("Android demande d'autoriser Chrono FPV à installer des applis : active l'option puis reviens ici, l'installation se lance.", "Android asks you to allow Chrono FPV to install apps: turn the option on and come back, the installation starts.") + "</p>" : "") +
        '<p class="muted" style="margin:0">' + L("Téléchargée et vérifiée. Ton historique, tes pilotes et tes réglages sont conservés.", "Downloaded and checked. Your history, pilots and settings are kept.") + "</p>" +
        '<div class="c5x-tnav"><button class="ghost" id="c5xPatchLater">' + L("Plus tard", "Later") + '</button><button class="primary" id="c5xPatchInstall">' + L("Installer", "Install") + "</button></div>";
    } else {
      foot = (st === "fail" && upd.msg ? '<p style="margin:0;color:var(--bad)">' + esc(upd.msg) + "</p>" : "") +
        '<p class="muted" style="margin:0">' + (i.size ? updMB(i.size) + " · " : "") + L("Vérifiée (même signature que ton appli) avant l'installation.", "Checked (same signature as your app) before installing.") + "</p>" +
        '<div class="c5x-tnav"><button class="ghost" id="c5xPatchLater">' + L("Plus tard", "Later") + '</button><button class="primary" id="c5xPatchGo">' + L("Mettre à jour", "Update") + "</button></div>";
    }
    w.innerHTML = '<div class="c5x-tshade"></div><div class="c5x-tbub mid" role="dialog" aria-modal="true" aria-labelledby="c5xPatchT">' +
      '<div class="c5x-tbtop"><span class="c5x-tstep">' + L("Nouvelle version", "New version") + (i.prerelease ? " · " + L("bêta", "beta") : "") + "</span>" +
      '<button class="c5x-tx" id="c5xPatchX" aria-label="' + L("Fermer", "Close") + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<h2 id="c5xPatchT">Chrono FPV ' + esc(updVer(i.version)) + "</h2>" +
      '<div class="c5x-ttext c5x-patchnotes">' + (notes || '<p class="muted">' + L("Pas de notes pour cette version.", "No notes for this version.") + "</p>") + "</div>" +
      foot + "</div>";
    var later = function () { if (upd.state === "avail") { prefs.updSnooze = i.version; savePrefs(); } updPatchClose(); updRender(); };
    w.querySelector(".c5x-tshade").onclick = function (e) { e.stopPropagation(); };
    $("c5xPatchX").onclick = later;
    if ($("c5xPatchLater")) $("c5xPatchLater").onclick = later;
    if ($("c5xPatchGo")) $("c5xPatchGo").onclick = updDownload;
    if ($("c5xPatchCancel")) $("c5xPatchCancel").onclick = function () { N.updateCancel(); };
    if ($("c5xPatchInstall")) $("c5xPatchInstall").onclick = function () { if (!updRunning()) N.updateInstall(); };
  }
  // Au démarrage : une fois par version, si l'écran est libre (pas de session, de tutoriel, de guide…).
  function updPatchAuto() {
    if (upd.state !== "avail" || !upd.info || prefs.updShown === upd.info.version) return;
    var busy = updRunning() || (window.C5Tuto && C5Tuto.isOpen()) || $("c5xTPropose") || $("c5xTHelp") || $("c5xPatch") ||
      ($("calib") && !$("calib").hidden) || (window.C5Flash && C5Flash.isOpen && C5Flash.isOpen()) || ($("c5xRecov") && $("c5xRecov").offsetParent !== null);
    if (busy) { setTimeout(updPatchAuto, 3000); return; }
    prefs.updShown = upd.info.version; savePrefs();
    updPatchOpen();
  }

  function updBind() {
    var el = $("c5xUpd"); if (!el) return;
    var b = $("c5xUpdCheck"); if (b) b.onclick = function () { updCheck(true); };
    b = $("c5xUpdGet"); if (b) b.onclick = updPatchOpen;   // la fenêtre de patch note d'abord
    b = $("c5xUpdCancel"); if (b) b.onclick = function () { N.updateCancel(); };
    b = $("c5xUpdInstall"); if (b) b.onclick = function () { if (!updRunning()) N.updateInstall(); };
    b = $("c5xUpdAuto"); if (b) b.onchange = function () { prefs.updAuto = this.checked; savePrefs(); };
    b = $("c5xUpdBeta"); if (b) b.onchange = function () { prefs.updBeta = this.checked; savePrefs(); upd.state = "idle"; upd.info = null; updCheck(true); };
  }
  function updHasNews() { return upd.state === "avail" || upd.state === "ready" || upd.state === "perm" || upd.state === "downloading"; }
  function updRender() {
    var el = $("c5xUpd");
    if (el) { el.innerHTML = updSectionHtml(); updBind(); }
    var tab = document.querySelector('#c5xTabs button[data-tab="prefs"]');
    if (tab) tab.classList.toggle("c5x-dot", updHasNews());
    // carte discrète sur l'écran Chrono (jamais pendant une course), une fois par version
    var bar = $("c5xUpdBar"), show = upd.state === "avail" && upd.info && prefs.updSnooze !== upd.info.version;
    var host = $("scrSetup");
    if (show && !bar && host) {
      bar = document.createElement("div"); bar.id = "c5xUpdBar"; bar.className = "c5x-updbar"; bar.setAttribute("role", "status");
      host.insertBefore(bar, host.firstChild);
    }
    if (bar) {
      bar.hidden = !show;
      if (show) {
        bar.innerHTML = '<span>' + L("Nouvelle version ", "New version ") + "<b>" + esc(updVer(upd.info.version)) + "</b></span>" +
          '<button class="primary" id="c5xUpdSee">' + L("Voir", "View") + '</button><button class="ghost" id="c5xUpdLater" aria-label="' + L("Plus tard", "Later") + '">' + L("Plus tard", "Later") + "</button>";
        $("c5xUpdSee").onclick = updPatchOpen;
        $("c5xUpdLater").onclick = function () { prefs.updSnooze = upd.info.version; savePrefs(); updRender(); };
      }
    }
    var st = document.querySelector('.c5x-cat[data-cat="about"] .st');
    if (st) st.textContent = catStatus("about");
    updPatchRender();
    if (upd.state === "avail") setTimeout(updPatchAuto, 800);
  }

  // Récepteur : version du firmware lue dans les réponses texte de la C5 (« … firmware 1.3.0 … »).
  var rx = { hooked: false, fw: null, line: null, resp: false, conAt: 0, asked2: false, nofw: false, guided: false, rebooting: false, autoAt: 0, manual: false, fwFlow: false };
  function rxHook() {
    if (rx.hooked || !hooks.c5OnText) return;
    rx.hooked = true;
    hooks.c5OnText(function (s) {
      // Une réponse du firmware de la C5 (pas une ligne du pont Bluetooth « bridge … ») : il est là.
      if (!/^\s*bridge\b/.test(s)) {
        rx.resp = true;
        if (rx.nofw) { rx.nofw = false; homeRender(); }
        // Le firmware répond enfin (installé, ou carte sortie du mode téléchargement) après un « firmware
        // absent » : retour à l'accueil, puis tutoriel de l'appli (1.1.1).
        if (rx.fwFlow) { rx.fwFlow = false; setTimeout(fwReady, 1200); }
      }
      var m = /firmware (\S+)/.exec(s);
      if (m) {
        rx.fw = m[1].split("+")[0]; rx.board = (m[1].split("+")[1] || "").replace(/[^a-z0-9_-]/gi, "") || null;
        rx.line = String(s).trim().slice(0, 120);
        if (prefsCat === "hw") rxRender();
        fwRefresh();
      }
    });
  }
  // Firmware de la C5 comparé à la dernière version officielle (API FPVGate) :
  // « à jour », « nouvelle version disponible », ou firmware modifié (bp2).
  var latest = { v: null, offline: false };
  function fwStatus() {
    var con = !!(hooks.c5Connected && hooks.c5Connected());
    if (!con || !rx.fw) return null;
    var cur = rx.fw.replace(/^v/, ""), mod = /-bp\d*/i.test(cur), base = cur.replace(/-.*$/, "");
    if (!latest.v || !window.C5Flash) return { state: mod ? "mod" : "cur", cur: cur };
    var lv = latest.v.replace(/^v/, ""), d = C5Flash.vcmp(lv, base);
    return { state: d > 0 ? (mod ? "mod-new" : "new") : (mod ? "mod" : "ok"), cur: cur, latest: lv };
  }
  function fwText(f) {
    if (!f) return "";
    switch (f.state) {
      case "ok": return L("Firmware ", "Firmware ") + f.cur + L(" · à jour ✓", " · up to date ✓");
      case "new": return L("Firmware ", "Firmware ") + f.cur + L(" · nouvelle version ", " · new version ") + f.latest + L(" disponible", " available");
      case "mod": return L("Firmware modifié ", "Modified firmware ") + f.cur + L(" (Bluetooth)", " (Bluetooth)");
      case "mod-new": return L("Firmware modifié ", "Modified firmware ") + f.cur + L(" · officiel ", " · official ") + f.latest + L(" disponible (sans le Bluetooth du boîtier)", " available (without the box's Bluetooth)");
      default: return L("Firmware ", "Firmware ") + f.cur;
    }
  }
  function fwRefresh() {
    renderSetupSum(); if (prefsCat === "hw") rxRender();
    var lt = $("c5xFwLatest"), bc = $("btnConnect");
    if (!lt && bc) { lt = document.createElement("p"); lt.id = "c5xFwLatest"; lt.className = "muted"; lt.style.cssText = "margin:8px 0 0;text-align:center;font-size:14px"; bc.insertAdjacentElement("afterend", lt); }
    if (lt) {
      lt.hidden = !latest.v;
      lt.textContent = latest.v ? L("Dernière version officielle FPVGate C5MK : ", "Latest official FPVGate C5MK version: ") + latest.v.replace(/^v/, "") + (latest.offline ? L(" (liste hors ligne)", " (offline list)") : "") : "";
    }
    if ($("c5xFwNew")) fwNewRender();
    var f = fwStatus(), pill = $("c5xPill"), b = $("c5xFwBadge");
    if (pill && !b) {
      b = document.createElement("button"); b.id = "c5xFwBadge"; b.className = "c5x-fwbadge";
      b.onclick = function () { if (window.C5Flash) C5Flash.open({ board: rx.board || "c5zero" }); };
      pill.appendChild(b);
    }
    if (b) {
      var show = !!f && f.state === "new";
      b.hidden = !show;
      b.textContent = show ? L("MàJ ", "Update ") + f.latest : "";
      b.setAttribute("aria-label", show ? fwText(f) : "");
    }
  }
  function fwInit() {
    if (!window.C5Flash || !C5Flash.onIndex) return;
    C5Flash.onIndex(function (idx, off) { latest.v = idx && idx.latest || null; latest.offline = !!off; fwRefresh(); fwNewCheck(); });
    C5Flash.refreshIndex();
  }

  // ---- Nouveau firmware FPVGate C5MK publié par Louis Hitchcock (1.0 bêta 4) -------------------------
  // Au démarrage, la liste officielle (fpvgate.xyz) donne la dernière version. Si elle est plus récente que
  // la dernière déjà signalée, une fenêtre l'annonce une fois, avec les notes de Louis (GitHub, en anglais)
  // et ce que ça change pour la C5 branchée. Base pour une appli déjà utilisée : 1.3.0 (connue à la 1.0
  // bêta 3) ; première installation : rien à signaler, la version du jour devient la référence.
  var fwn = { v: null, notes: null, asked: false, timer: 0 };
  function fwVer(v) { return String(v || "").replace(/^v/, ""); }
  function fwNewCheck() {
    if (!latest.v || !window.C5Flash) return;
    var v = fwVer(latest.v);
    if (!prefs.fwSeen) { prefs.fwSeen = savedPrefs ? "1.3.0" : v; savePrefs(); }
    if (C5Flash.vcmp(v, prefs.fwSeen) <= 0 || fwn.v === v) return;
    fwn.v = v; fwn.notes = null; fwn.since = Date.now();
    if (latest.offline || !N || !N.fwNotes) { fwn.notes = { ok: false }; fwNewAuto(); return; }
    try { N.fwNotes("v" + v); } catch (e) { fwn.notes = { ok: false }; }
    clearTimeout(fwn.timer);
    fwn.timer = setTimeout(function () { if (!fwn.notes) { fwn.notes = { ok: false }; fwNewAuto(); } }, 6000);   // sans notes s'il le faut
  }
  function fwNotesEvent(o) {
    if (!fwn.v || fwVer(o.tag) !== fwn.v || fwn.notes) return;
    clearTimeout(fwn.timer);
    fwn.notes = o; fwNewAuto();
  }
  function fwNewAuto() {
    if (!fwn.v || C5Flash.vcmp(fwn.v, prefs.fwSeen || "0") <= 0) return;
    var busy = (hooks.isRunning && hooks.isRunning()) || (window.C5Tuto && C5Tuto.isOpen()) || $("c5xTPropose") || $("c5xTHelp") ||
      $("c5xPatch") || $("c5xFwNew") || (!rx.fw && Date.now() - (fwn.since || 0) < 8000) || (upd.state === "avail" && upd.info && prefs.updShown !== upd.info.version) ||
      ($("calib") && !$("calib").hidden) || (window.C5Flash && C5Flash.isOpen && C5Flash.isOpen()) || ($("c5xRecov") && $("c5xRecov").offsetParent !== null);
    if (busy) { setTimeout(fwNewAuto, 3000); return; }
    fwNewOpen();
  }
  function fwBundledMod() {
    try { return (JSON.parse(N && N.flashBundled ? N.flashBundled() : "[]") || []).filter(function (b) { return /-bp\d*/i.test(b.version || ""); })[0] || null; } catch (e) { return null; }
  }
  // Ce que la nouvelle version change pour la C5 branchée (ou pour l'utilisateur, sans C5).
  function fwNewAdvice(v) {
    var f = fwStatus(), mod = fwBundledMod(), modBase = mod ? fwVer(mod.version).replace(/-.*$/, "") : null;
    var modLine = mod ? (C5Flash.vcmp(modBase, v) >= 0
      ? L("Le firmware modifié (Bluetooth) inclus dans Chrono FPV, " + mod.version + ", est déjà basé sur cette version.", "The modified (Bluetooth) firmware in Chrono FPV, " + mod.version + ", is already based on this version.")
      : L("Pour le boîtier Bluetooth, une version modifiée basée sur la " + v + " arrivera avec une mise à jour de Chrono FPV : la version officielle n'a pas le Bluetooth du boîtier.", "For the Bluetooth box, a modified version based on " + v + " will come with a Chrono FPV update: the official version doesn't have the box's Bluetooth.")) : "";
    if (!f) return L("Branche ta C5 pour voir si elle est à jour. ", "Plug in your C5 to see whether it's up to date. ") + modLine;
    if (f.state === "ok") return L("Ta C5 a déjà cette version (", "Your C5 already has this version (") + f.cur + ").";
    if (f.state === "new") return L("Ta C5 a la " + f.cur + " : tu peux la mettre à jour depuis l'appli, avec le câble USB.", "Your C5 has " + f.cur + ": you can update it from the app, over the USB cable.");
    return L("Ta C5 a le firmware modifié " + f.cur + ". ", "Your C5 has the modified firmware " + f.cur + ". ") + modLine;
  }
  function fwNewOpen() {
    var v = fwn.v; if (!v) return;
    prefs.fwSeen = v; savePrefs();
    var w = $("c5xFwNew");
    if (!w) { w = document.createElement("div"); w.id = "c5xFwNew"; w.className = "c5x-thelpbox c5x-patch"; document.body.appendChild(w); }
    fwNewRender();
  }
  // (Re)dessine la fenêtre : appelé aussi quand la C5 se connecte ou donne sa version.
  function fwNewRender() {
    var w = $("c5xFwNew"), v = fwn.v; if (!w || !v) return;
    var scroll = w.querySelector(".c5x-ttext") ? w.querySelector(".c5x-ttext").scrollTop : 0;
    var n = fwn.notes || {}, notes = n.ok && n.body ? C5Update.notesHtml(n.body, "fr").replace(/^<h3>[^<]*<\/h3>/, "") : "";   // titre = titre de la fenêtre
    var date = "";
    if (n.published) { try { date = new Date(n.published).toLocaleDateString(window.C5LANG === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" }); } catch (e) {} }
    var f = fwStatus(), canUpdate = !!(f && f.state === "new");
    w.innerHTML = '<div class="c5x-tshade"></div><div class="c5x-tbub mid" role="dialog" aria-modal="true" aria-labelledby="c5xFwNewT">' +
      '<div class="c5x-tbtop"><span class="c5x-tstep">' + L("Nouveau firmware du récepteur", "New receiver firmware") + "</span>" +
      '<button class="c5x-tx" id="c5xFwNewX" aria-label="' + L("Fermer", "Close") + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<h2 id="c5xFwNewT" style="color:var(--text)">FPVGate C5MK ' + esc(v) + "</h2>" +
      '<p class="muted" style="margin:0">' + L("Publié par Louis Hitchcock", "Released by Louis Hitchcock") + (date ? L(" le ", " on ") + esc(date) : "") + "</p>" +
      '<p style="margin:0;color:var(--soft)" id="c5xFwNewAdv">' + esc(fwNewAdvice(v)) + "</p>" +
      (notes ? '<p class="muted" style="margin:0;font-size:13px">' + L("Notes de Louis (en anglais) :", "Louis's notes:") + "</p>" + '<div class="c5x-ttext c5x-patchnotes">' + notes + "</div>"
        : '<p class="muted" style="margin:0">' + L("Notes indisponibles hors connexion : la liste des nouveautés est sur la page GitHub de Louis.", "Notes unavailable offline: what's new is on Louis's GitHub page.") + "</p>") +
      '<div class="c5x-tnav"><button class="ghost" id="c5xFwNewLater">' + (canUpdate ? L("Plus tard", "Later") : L("Fermer", "Close")) + "</button>" +
      (canUpdate ? '<button class="primary" id="c5xFwNewGo">' + L("Mettre à jour la C5", "Update the C5") + "</button>" : "") + "</div></div>";
    var close = function () { var x = $("c5xFwNew"); if (x) x.remove(); };
    w.querySelector(".c5x-tshade").onclick = function (e) { e.stopPropagation(); };
    $("c5xFwNewX").onclick = close; $("c5xFwNewLater").onclick = close;
    if ($("c5xFwNewGo")) $("c5xFwNewGo").onclick = function () { close(); if (window.C5Flash) C5Flash.open({ board: rx.board || "c5zero" }); };
    if (scroll && w.querySelector(".c5x-ttext")) w.querySelector(".c5x-ttext").scrollTop = scroll;
  }

  function rxRender() {
    var el = $("c5xRxInfo");
    if (!el) return;
    var con = !!(hooks.c5Connected && hooks.c5Connected());
    var row = function (k, v, cls) { return '<div class="c5x-kv"><span>' + k + "</span><b" + (cls ? ' class="' + cls + '"' : "") + ">" + v + "</b></div>"; };
    el.innerHTML = row(L("Connexion", "Connection"), con ? L("Connecté", "Connected") : L("Non connecté", "Not connected"), con ? "ok" : "") +
      row("Firmware", con && rx.fw ? esc(rx.fw) : "–") +
      (fwStatus() && fwStatus().latest ? row(L("Dernière officielle", "Latest official"), esc(fwStatus().latest) + (fwStatus().state === "ok" ? L(" · à jour ✓", " · up to date ✓") : ""), fwStatus().state === "ok" ? "ok" : "") : "") +
      row(L("Antenne", "Antenna"), !con ? "–" : ant.state === "ext" ? L("Externe (IPEX)", "External (IPEX)") : ant.state === "int" ? L("Intégrée", "Built-in")
        : ant.state === "old" ? L("Intégrée (non pilotable)", "Built-in (fixed)") : "…") +
      row(L("Pilotes suivis", "Pilots tracked"), String((summary() || { pilots: [] }).pilots.length)) + rxLastRow();
    var go = $("c5xRxLast"); if (go) go.onclick = function () { var ss = lastRxSession(); if (ss) openRxReport(ss); };
  }
  function lastRxSession() { var h = history(); for (var k = h.length - 1; k >= 0; k--) if (h[k].rx && h[k].rx.pilots) return h[k]; return null; }
  function rxLastRow() {
    var ss = lastRxSession();
    if (!ss) return '<div class="c5x-kv"><span>' + L("Mesures (dernière session)", "Readings (last session)") + "</span><b>–</b></div>";
    var warn = (ss.rx.checks || []).filter(function (c) { return c.level === "warn"; }).length;
    return '<div class="c5x-kv"><span>' + L("Mesures (dernière session)", "Readings (last session)") + "</span><b class=\"" + (warn ? "warn" : "ok") + "\">" +
      (warn ? L("à vérifier", "to check") + " (" + warn + ")" : L("cohérentes ✓", "consistent ✓")) + "</b></div>" +
      '<button class="ghost" id="c5xRxLast" style="width:100%;margin-top:8px">' + L("Voir le bilan de réception", "View the reception report") + "</button>";
  }

  // -- éléments de la page du chrono, déplacés dans les sous-pages --
  var hosts = null, sigHome = null;
  function initHosts() {
    if (hosts) return hosts;
    var park = document.createElement("div");
    park.id = "c5xPark"; park.hidden = true;
    document.body.appendChild(park);
    var parentOf = function (id) { var e = $(id); return e ? e.closest("#setupOptions > div, #setupOptions > label") || e.parentNode : null; };
    hosts = {
      pilots: $("setupPilots"),
      calib: $("btnCalib"),
      sens: parentOf("segSens"),
      minlap: parentOf("minLapIn"),
      voice: $("chkVoice") ? $("chkVoice").closest("label") : null,
    };
    Object.keys(hosts).forEach(function (k) { if (hosts[k]) park.appendChild(hosts[k]); });
    return hosts;
  }
  function park() {
    initHosts();
    var pk = $("c5xPark");
    Object.keys(hosts).forEach(function (k) { if (hosts[k] && hosts[k].parentNode !== pk) pk.appendChild(hosts[k]); });
    // 1.1.1 : sur l'accueil compact, sensibilité, tour minimum et voix reviennent à l'accueil
    // (le même élément est prêté aux Réglages quand on les ouvre, puis rendu ici).
    if ($("c5xHomeSens")) { place("c5xHomeSens", "sens"); place("c5xHomeMinLap", "minlap"); place("c5xHomeVoice", "voice"); }
    signalBack();
  }
  function place(slot, key) {
    var s = $(slot); if (s && hosts[key]) s.appendChild(hosts[key]);
  }
  // Graphique RSSI : prêté à la page Chronométrage, rendu à sa place en la quittant.
  function signalHere(slot) {
    var c = $("signalCard"), s = $(slot);
    if (!c || !s) return;
    if (!sigHome) sigHome = { parent: c.parentNode, next: c.nextSibling, hidden: c.hidden };
    s.appendChild(c); c.hidden = false;
  }
  function signalBack() {
    if (!sigHome) return;
    var c = $("signalCard"), h = sigHome; sigHome = null;
    try { h.parent.insertBefore(c, h.next && h.next.parentNode === h.parent ? h.next : null); } catch (e) { document.body.appendChild(c); }
    c.hidden = !(returnTo ? returnTo.signal : !h.hidden);
    if (c.parentNode && c.parentNode.closest && c.parentNode.closest("#c5xPrefs,#c5xHistory,#c5xCoach")) c.hidden = true;
  }
  function setupView() { return !$("c5xPrefs").hidden && (prefsCat === "timing" || prefsCat === "pilots"); }

  // -- page d'accueil --
  var HUB_GROUPS = [
    { t: ["Réglages courants", "Everyday settings"], ids: ["timing", "pilots", "display"] },
    { t: ["Matériel", "Hardware"], ids: ["osd", "hw", "diag"] },
    { t: ["Données", "Data"], ids: ["data"] },
    { t: ["Aide et maintenance", "Help and maintenance"], ids: ["about"] },
  ];
  function hubHtml() {
    var cats = catList(), by = {};
    cats.forEach(function (c) { by[c.id] = c; });
    return HUB_GROUPS.map(function (g) {
      return '<h2 class="c5x-group">' + L(g.t[0], g.t[1]) + "</h2>" + hubCards(g.ids.map(function (id) { return by[id]; }).filter(Boolean));
    }).join("");
  }
  function hubCards(list) {
    return '<div class="c5x-hub">' + list.map(function (c) {
      return '<button class="c5x-cat" data-cat="' + c.id + '"><span class="ic">' + icon(c.id) + '</span><span class="tx"><b>' + c.t + "</b><span>" + c.d + "</span>" +
        '<i class="st">' + esc(catStatus(c.id)) + '</i></span><svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>';
    }).join("") + "</div>";
  }
  // 1.1.2 : une option ouverte depuis l'écran Chrono (récepteur, pilotes, pistes, drones…) ramène au Chrono avec
  // la flèche retour ou le bouton du bas ; ouverte depuis l'onglet Réglages, elle ramène à la liste des catégories.
  var fromHome = false;
  function openCat(id, focus) {
    if ($("c5xPrefs").hidden) fromHome = !!id;   // ouverte de l'extérieur (écran Chrono) : le retour y revient
    prefsCat = id;
    if ($("c5xPrefs").hidden) openPanel("c5xPrefs"); else renderPrefs();
    window.scrollTo(0, 0);
    if (focus) setTimeout(function () { var el = $(focus); if (el) { el.scrollIntoView({ block: "start" }); } }, 30);
  }
  function backToHub() {
    if (!prefsCat) return false;
    if (prefsCat === "diag" && diagFrom === "hw") { diagFrom = null; openCat("hw"); return true; }
    diagFrom = null;
    if (fromHome) { fromHome = false; closePanels(); return true; }   // retour à l'écran Chrono
    prefsCat = null; renderPrefs(); window.scrollTo(0, 0);
    return true;
  }
  var sec = function (title, body, id) { return "<div" + (id ? ' id="' + id + '"' : "") + "><h2>" + title + "</h2>" + body + "</div>"; };
  var muted = function (t, mt) { return '<p class="muted" style="margin-top:' + (mt == null ? 8 : mt) + 'px">' + t + "</p>"; };
  var linkBtn = function (href, label) {
    return '<a class="c5x-link" href="' + href + '">' + label + "</a>";
  };

  function catHtml(id) {
    switch (id) {
      case "timing": return sec(L("Sensibilité de détection", "Detection sensitivity"), '<div id="c5xSlotSens"></div>') +
        muted(L("Le temps de tour minimum se règle dans « Mode de session », sur l'écran Chrono.", "The minimum lap time is set in “Session mode” on the Chrono screen."), 0) +
        sec(L("Calibration de la gate", "Gate calibration"),
          muted(L("L'assistant mesure le signal de ton drone à 2 m de la gate, dans les 4 coins, au centre et à côté, puis règle l'entrée et la sortie. Branche le récepteur et allume le drone avant.",
            "The assistant measures your quad's signal 2 m from the gate, in the 4 corners, in the centre and beside it, then sets entry and exit. Plug in the receiver and power the quad first."), 0) +
          '<div id="c5xSlotCalib" style="margin-top:10px"></div>' +
          '<p style="margin:16px 0 6px;color:var(--soft);font-weight:700">' + L("Modèles de gate enregistrés", "Saved gate models") + "</p>" + gatesHtml()) +
        sec(L("Seuils d'entrée et de sortie", "Entry and exit thresholds") + ' <span class="c5x-badge">' + L("avancé", "advanced") + "</span>",
          '<div id="c5xThrSum"></div>' +
          muted(L("Pour des valeurs à la main : ouvre le graphique, déplie « Avancé », coche « Valeurs personnalisées », puis fais glisser les poignées Entrée / Sortie ou tape les valeurs. Sans effet en sensibilité Auto.",
            "For hand-set values: open the graph, expand “Advanced”, tick “Custom values”, then drag the Entry / Exit handles or type the values. No effect in Auto sensitivity.")) +
          '<div id="c5xSlotSignal" style="margin-top:10px"></div>') +
        sec(L("Analyse de la réception", "Reception analysis"), rxSettingsHtml(), "c5xRxSet");
      case "pilots": return '<div id="c5xSlotPilots"></div>' +
        muted(L("La couleur du pilote 1 suit la couleur d'accent (Affichage et voix) ; les suivants ont une couleur fixe, visible devant leur nom.",
          "Pilot 1's colour follows the accent colour (Display and voice); the next ones have a fixed colour, shown next to their name."), 10) +
        '<div class="card c5x-opts" style="margin-top:16px">' + dronesHtml() + "</div>" +
        '<div class="card c5x-opts" style="margin-top:16px" id="c5xTracks"><h2>' + L("Pistes", "Tracks") + "</h2>" + tracksHtml() + "</div>" +
        '<div class="card c5x-opts" style="margin-top:16px" id="c5xRegBox">' + regHtml() + "</div>";
      case "display": return sec("Thème", seg("c5xTheme", THEMES, prefs.theme) + muted(THEME_HINT[prefs.theme]) + (prefs.theme === "competition" ?
          '<div class="c5x-bgrow"><div><b>' + L("Couleur du fond", "Background colour") + "</b><small>" + L("Touche la pastille : le dégradé du fond s'adapte à ta couleur.", "Tap the swatch: the background gradient adapts to your colour.") + "</small></div>" +
          '<label class="c5x-perso' + (prefs.bgColor ? " on" : "") + '" title="' + L("Couleur du fond", "Background colour") + '"' + (prefs.bgColor ? ' style="background:' + prefs.bgColor + '"' : "") + '><input type="color" id="c5xBgPick" value="' + (prefs.bgColor || "#1a3470") +
          '" aria-label="' + L("Couleur du fond", "Background colour") + '"><span>' + L("Fond", "Back") + "</span></label>" +
          '<button class="ghost" id="c5xBgReset"' + (prefs.bgColor ? "" : " hidden") + ">" + L("Par défaut", "Default") + "</button></div>" : "")) +
        sec("Couleur d'accent", '<div class="c5x-sw" id="c5xAccent">' +
          '<button data-v="auto" class="' + (prefs.accent === "auto" ? "on" : "") + '" style="background:' + (THEME_ACCENT[prefs.theme] || "#3987e5") + ';color:#0b0b0b;font-weight:700;font-size:12px" aria-label="Couleur du thème">Auto</button>' +
          Object.keys(ACCENTS).map(function (k) {
            return '<button data-v="' + k + '" class="' + (k === prefs.accent ? "on" : "") + '" style="background:' + ACCENTS[k].c + '" aria-label="' + ACCENTS[k].label + '"></button>';
          }).join("") +
          '<label class="c5x-perso' + (prefs.accent === "perso" ? " on" : "") + '" title="Couleur perso"><input type="color" id="c5xPick" value="' + (prefs.customAccent || "#a66bff") +
          '" aria-label="Couleur perso"><span>Perso</span></label></div>' +
          muted("« Auto » = la couleur du thème. Elle s'applique aux boutons, à la progression du tour et au pilote 1.")) +
        sec("Langue", seg("c5xUi", { fr: "Français", en: "English" }, prefs.uiLang === "en" ? "en" : "fr") +
          muted("Changer de langue recharge l'écran et met la voix dans la même langue.")) +
        sec(L("Annonces vocales", "Voice announcements"), '<div id="c5xSlotVoice" class="opts"></div>' +
          '<p style="margin:12px 0 6px;color:var(--soft)">' + L("Langue de la voix", "Voice language") + "</p>" + seg("c5xLang", { fr: "Français", en: "English" }, prefs.voiceLang) +
          '<label style="display:block;margin-top:12px;color:var(--soft)">Vitesse : <b id="c5xRateOut">' + nb1(prefs.voiceRate) +
          '</b><input type="range" id="c5xRate" min="0.7" max="1.8" step="0.1" value="' + prefs.voiceRate + '"></label>' +
          '<label style="display:block;margin-top:12px;color:var(--soft)">' + L("Volume de la voix : ", "Voice volume: ") + '<b id="c5xVolOut">' + voiceVol() + ' %</b>' +
          '<input type="range" id="c5xVol" min="50" max="300" step="10" value="' + voiceVol() + '"></label>' +
          muted(L("100 % = volume normal du téléphone. Au-delà, la voix est amplifiée pour passer au-dessus de la musique (au maximum, le son peut saturer un peu).",
            "100 % = the phone's normal volume. Above that, the voice is boosted to stand out over music (at the top it may distort a little)."), 4) +
          '<p style="margin:12px 0 6px;color:var(--soft)">' + L("Pendant une annonce, la musique des autres applis", "During an announcement, other apps' music") + "</p>" +
          seg("c5xDuck", { duck: L("Baisse", "Lowers"), pause: L("Se met en pause", "Pauses") }, prefs.voiceDuck === "pause" ? "pause" : "duck") +
          '<button id="c5xTest" style="width:100%;margin-top:8px">Tester la voix</button>') +
        (N && N.introGet ? sec(L("Au démarrage", "At startup"), '<label class="check"><input type="checkbox" id="c5xIntroChk"' + (introOn() ? " checked" : "") + ">" +
          L("Animation d'ouverture (3 secondes)", "Opening animation (3 seconds)") + "</label>" +
          muted(L("Décoche pour ouvrir l'appli directement à partir du prochain démarrage.", "Untick to open the app straight away from the next launch."), 4)) : "") +
        (window.C5Voice ? sec(L("Commandes vocales", "Voice commands"), C5Voice.settingsHtml()) : "") +
        sec("Pendant la session", '<label class="check"><input type="checkbox" id="c5xBigChk"' + (prefs.bigClock ? " checked" : "") +
          '>Grand chrono (temps du tour en cours et dernier tour en très gros)</label>' +
          '<p class="muted">Tu peux aussi basculer pendant la session avec le bouton « Grand chrono ».</p>' +
          '<label class="check"><input type="checkbox" id="c5xF1Chk"' + (prefs.f1Start !== false ? " checked" : "") + '>Départ de course façon F1 (5 feux rouges)</label>' +
          '<label class="check"><input type="checkbox" id="c5xImmChk"' + (prefs.immersive !== false ? " checked" : "") + '>Plein écran pendant la session (barres Android masquées)</label>' +
          '<label class="check"><input type="checkbox" id="c5xHapChk"' + (prefs.haptics !== false ? " checked" : "") + '>Vibrations à chaque passage</label>' +
          '<p class="muted">Tourne le téléphone à l\'horizontale pendant la session : l\'écran passe en « pit board », le chrono et les temps en très gros.</p>');
      case "osd": return '<div id="c5xOsdSec">' +
        seg("c5xOsdView", { set: L("Réglages", "Settings"), notice: L("Notice de montage", "Assembly guide") }, osdView) +
        (osdView === "notice" ? noticeHtml() : (
        '<div style="margin-top:12px"></div>' +
        '<label class="check"><input type="checkbox" id="c5xOsdOn"' + (prefs.osdOn ? " checked" : "") + '>Afficher le chrono dans l\'OSD des lunettes</label>' +
        '<label style="display:block;margin-top:8px;color:var(--soft)">Bind phrase des lunettes<input type="text" id="c5xOsdPhrase" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ta bind phrase" value="' + esc(prefs.osdPhrase || "") + '" style="margin-top:6px"></label>' +
        '<div style="display:flex;align-items:center;gap:12px;margin-top:10px;color:var(--soft)"><span style="flex:1">Ligne de l\'OSD (0 = haut, 17 = bas)</span>' +
        '<div class="stepper"><button id="c5xRowMinus" aria-label="Ligne plus haute">−</button><output id="c5xRowOut">' + osdRow() + '</output><button id="c5xRowPlus" aria-label="Ligne plus basse">+</button></div></div>' +
        osdPilotSeg() +
        '<button id="c5xOsdTest" style="width:100%;margin-top:10px">Tester l\'OSD</button>' +
        '<p class="muted" id="c5xOsdStat" style="margin-top:8px"></p>' +
        '<p class="muted" style="margin-top:6px">' + L("Boîtier 2 cartes : la C5 (firmware 1.3.1 ou plus récent) relaie l'OSD par un fil vers la XIAO ESP32-S3, qui l'envoie au backpack des lunettes. Le chrono est mis à jour 5 fois par seconde ; à chaque passage, le temps exact s'affiche 3 secondes. Montage et firmwares : onglet « Notice de montage ».", "2-board box: the C5 (firmware 1.3.1 or newer) passes the OSD over a wire to the XIAO ESP32-S3, which sends it to the goggles' backpack. The timer updates 5 times per second; at each pass the exact time shows for 3 seconds. Assembly and firmware: “Assembly guide” tab.") + '</p>')) + '</div>';
      case "hw": return sec(L("Connexion au récepteur", "Receiver connection"), linkSectionHtml()) +
        sec(L("Récepteur connecté", "Connected receiver"), '<div id="c5xRxInfo" class="c5x-kvs"></div>') +
        sec(L("Antenne de la C5-Zero", "C5-Zero antenna"),
          seg("c5xAnt", { "int": L("Intégrée", "Built-in"), ext: L("Externe (IPEX)", "External (IPEX)") }, prefs.ant === "ext" ? "ext" : "int") +
          '<p class="muted" id="c5xAntStat" style="margin-top:8px"></p>' +
          '<p id="c5xAntWarn" class="c5x-betanote"' + (prefs.ant === "ext" ? "" : " hidden") + '><b>' + L("💡 Petit circuit et petites gates (type RaceGOW)", "💡 Small track and small gates (RaceGOW type)") + "</b><br>" +
            L("Laisse la prise IPEX sans antenne et règle la sensibilité sur Moyenne : ça devrait bien fonctionner. Sans antenne, la C5 capte moins loin et ne détecte le drone qu'au passage de la gate. Aucun risque pour la carte : elle ne fait que recevoir, elle ne chauffe donc pas plus sans antenne. Pour un grand circuit, branche une antenne 5,8 GHz sur la prise IPEX-1.",
              "Leave the IPEX socket without an antenna and set the sensitivity to Medium: it should work well. Without an antenna, the C5 picks up a shorter range and only detects the quad as it goes through the gate. No risk for the board: it only receives, so it doesn't run any hotter without an antenna. For a large track, plug a 5.8 GHz antenna into the IPEX-1 socket.") + '</p>' +
          '<p class="muted" style="margin-top:6px">' + L("Waveshare C5-Zero uniquement, avec FPVGate C5MK 1.3.1 ou plus récent. Le choix est gardé dans la C5.", "Waveshare C5-Zero only, with FPVGate C5MK 1.3.1 or newer. The choice is kept in the C5.") + '</p>', "c5xAntSec") +
        sec("Firmware", '<button class="primary" id="c5xFlashOpen" style="width:100%">' + L("Mettre à jour un firmware", "Update a firmware") + '</button>' +
          '<p class="muted" style="margin-top:8px">' + L("Firmware officiel FPVGate C5MK (toujours la dernière version, téléchargée depuis fpvgate.xyz puis gardée dans le téléphone), firmwares du boîtier 2 cartes ou fichier .bin au choix, écrit dans une carte branchée en USB, sans ordinateur.", "Official FPVGate C5MK firmware (always the latest version, downloaded from fpvgate.xyz then kept on the phone), 2-board box firmware or any .bin file, written to a board plugged in over USB, no computer needed.") + '</p>' +
          '<p class="muted" style="margin-top:6px">' + L("Le modèle de carte se choisit dans la liste du flasheur ; l'appli vérifie la puce avant d'écrire.", "The board model is picked in the flasher's list; the app checks the chip before writing.") + "</p>" +
          linkBtn("https://github.com/LouisHitchcock/FPVGateC5MK", L("FPVGate C5MK sur GitHub (Louis Hitchcock) ↗", "FPVGate C5MK on GitHub (Louis Hitchcock) ↗"))) +
        sec(L("Matériel compatible", "Compatible hardware"), '<ul class="c5x-hwl">' +
          "<li><b>Waveshare ESP32-C5-Zero</b> — " + L("récepteur, antenne intégrée ou IPEX (firmware 1.3.1 ou plus récent)", "receiver, built-in or IPEX antenna (firmware 1.3.1 or newer)") + "</li>" +
          "<li><b>Seeed XIAO ESP32-C5</b> — " + L("récepteur", "receiver") + "</li>" +
          "<li><b>C5MK AIO</b> — " + L("récepteur", "receiver") + "</li>" +
          "<li><b>Seeed XIAO ESP32-S3</b> — " + L("pont OSD du boîtier 2 cartes (ESP-NOW vers le backpack ELRS des lunettes)", "OSD bridge of the 2-board box (ESP-NOW to the goggles' ELRS backpack)") + "</li></ul>" +
          muted(L("Une antenne 5,8 GHz est nécessaire sur le récepteur. Alimentation : USB du téléphone, ou batterie externe 5 V (jamais les deux en même temps).",
            "The receiver needs a 5.8 GHz antenna. Power: the phone's USB, or a 5 V external battery (never both at once)."))) +
        sec(L("Boîtiers à imprimer", "Cases to print"), '<p class="muted" style="margin:0">' + L("Fichiers STL pour imprimante 3D, à transférer sur ton PC.", "STL files for a 3D printer, to transfer to your PC.") + '</p>' +
          '<details class="c5x-more"><summary>' + L("Voir les boîtiers (2)", "Show the cases (2)") + "</summary>" +
          boxCard("boitier-waveshare-seule") + boxCard("boitier-2-cartes") + boxHelp() + "</details>");
      case "diag": return sec("Diagnostic USB", '<button id="c5xDiag" style="width:100%">Diagnostic USB</button>' +
          '<p class="muted" style="margin-top:8px">Détection, permission, interfaces et octets reçus. Utile si le récepteur ne se connecte pas.</p>') +
        sec(L("Liaison et niveau de la C5", "Link and C5 level"), '<div id="c5xLinkDiag"></div>' +
          muted(L("La liaison (USB ou Bluetooth) se choisit dans « Matériel et firmware ».", "The link (USB or Bluetooth) is chosen in “Hardware and firmware”."), 8));
      case "data": return '<div id="c5xBk"></div>';
      case "about": return (window.C5Tuto ? sec(L("Tutoriel guidé", "Guided tour"), '<div id="c5xTutSec">' + C5Tuto.settingsHtml() + "</div>") : "") +
        sec(L("Mises à jour", "Updates"), '<div id="c5xUpd">' + updSectionHtml() + "</div>") +
        sec(L("L'application", "The app"), '<div class="c5x-kvs">' +
          '<div class="c5x-kv"><span>' + L("Application", "App") + "</span><b>Chrono FPV</b></div>" +
          '<div class="c5x-kv"><span>Version</span><b>' + esc(versionLabel() || "–") + "</b></div>" +
          '<div class="c5x-kv"><span>' + L("Récepteur", "Receiver") + "</span><b>FPVGate C5MK" + (rx.fw ? " " + esc(rx.fw) : "") + "</b></div></div>" +
          (isBeta() ? '<p class="c5x-betanote">' + (isRc() ? L("Release Candidate : version candidate à la 1.0, en dernière vérification. Si quelque chose ne marche pas comme prévu, signale-le sur GitHub.", "Release Candidate: candidate for 1.0, in final checks. If something doesn't work as expected, please report it on GitHub.")
            : L("Version bêta : l'appli est encore en test. Si quelque chose ne marche pas comme prévu, signale-le sur GitHub.", "Beta version: the app is still being tested. If something doesn't work as expected, please report it on GitHub.")) + "</p>" +
            linkBtn("https://github.com/Lesmafpv", L("Chrono FPV sur GitHub ↗", "Chrono FPV on GitHub ↗")) : "") +
          muted(L("Appli Android non officielle autour du chronomètre FPVGate C5MK de Louis Hitchcock : USB natif, voix française, historique, calibration de la gate, OSD HDZero et flash des firmwares sans ordinateur.",
            "Unofficial Android app built around Louis Hitchcock's FPVGate C5MK lap timer: native USB, French voice, history, gate calibration, HDZero OSD and firmware flashing without a computer."), 10)) +
        sec(L("Licences", "Licences"), '<ul class="c5x-hwl">' +
          "<li>" + L("Page du chronomètre et firmware FPVGate C5MK © Louis Hitchcock — ", "FPVGate C5MK timer page and firmware © Louis Hitchcock — ") + '<a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>. ' + L("Usage personnel, non commercial.", "Personal, non-commercial use.") + "</li>" +
          "<li>" + L("Cette adaptation Android est partagée sous la même licence.", "This Android adaptation is shared under the same licence.") + "</li>" +
          "<li>" + L("Pont XIAO ESP32-S3 (dérivé d'ELRS) : GPL-3.0, code source sur GitHub (Lesmafpv/chrono-fpv, dossier « sources »).", "XIAO ESP32-S3 bridge (derived from ELRS): GPL-3.0, source code on GitHub (Lesmafpv/chrono-fpv, “sources” folder).") + "</li>" +
          "<li>" + L("Commandes vocales : Vosk © Alpha Cephei, et ses modèles vosk-model-small-fr-0.22 et vosk-model-small-en-us-0.15 (un seul, téléchargé à l'activation) : Apache 2.0.", "Voice commands: Vosk © Alpha Cephei, and its models vosk-model-small-fr-0.22 and vosk-model-small-en-us-0.15 (only one, downloaded when turned on): Apache 2.0.") + "</li>" +
          "<li>" + L("Polices : SIL Open Font License 1.1.", "Fonts: SIL Open Font License 1.1.") + "</li></ul>") +
        sec(L("Liens et documentation", "Links and documentation"),
          linkBtn("https://github.com/LouisHitchcock/FPVGateC5MK", L("FPVGate C5MK sur GitHub ↗", "FPVGate C5MK on GitHub ↗")) +
          linkBtn("https://fpvgate.xyz", L("Site FPVGate (fpvgate.xyz) ↗", "FPVGate website (fpvgate.xyz) ↗")) +
          linkBtn("https://c5mk.fpvgate.xyz/", L("Documentation et outils C5MK ↗", "C5MK documentation and tools ↗")) +
          '<button id="c5xGoNotice" style="width:100%;margin-top:10px">' + L("Notice de montage du boîtier 2 cartes", "2-board box assembly guide") + "</button>") +
        sec("Support",
          '<p class="muted" style="margin:0 0 10px">' + L("Une question, un bug, une idée ? Écris-moi, en joignant si possible le diagnostic USB (Matériel et firmware › Diagnostic USB › Copier).", "A question, a bug, an idea? Email me, ideally with the USB diagnostic attached (Hardware and firmware › USB diagnostic › Copy).") + '</p>' +
          linkBtn(supportHref(), L("Contacter le support ✉", "Contact support ✉")) +
          '<p class="muted" style="margin-top:6px;text-align:center">' + SUPPORT_MAIL + "</p>");
    }
    return "";
  }
  function dronesHtml() {
    var ds = drones();
    var h = '<div id="c5xDrones"><h2>Mes drones</h2>';
    h += ds.length ? '<div class="c5x-list">' + ds.map(function (d) {
      return '<div class="c5x-item"><span>' + esc(d.name) + '</span><button class="ghost" data-deldrone="' + esc(d.id) + '">Supprimer</button></div>';
    }).join("") + "</div>" : '<p class="muted">Aucun drone enregistré.</p>';
    return h + '<div style="display:flex;gap:8px;margin-top:10px"><input type="text" id="c5xDroneName" maxlength="24" autocomplete="off" placeholder="Nom du drone" aria-label="Nom du drone">' +
      '<button id="c5xDroneAdd" style="flex:none">Ajouter</button></div>' +
      '<p class="muted" style="margin-top:8px">' + L("Choisis le drone de chaque pilote dans sa fiche ci-dessus : l'historique et les records sont ensuite séparés par drone.",
        "Pick each pilot's drone in their card above: history and best laps are then kept per drone.") + "</p></div>";
  }
  function tracksHtml() {
    var ts = tracks();
    return '<p class="muted" style="margin:0 0 8px">' + L("Gère ici les pistes disponibles pour tes sessions (salon, garage, terrain…) et choisis celle qui est utilisée : records et progression se comparent alors à piste égale. La piste utilisée se change aussi dans « Paramètres de session », sur l'écran Chrono.",
        "Manage the tracks available for your sessions (living room, garage, field…) and pick the one in use: best laps and progress are then compared on the same track. The track in use can also be changed in “Session settings” on the Chrono screen.") + "</p>" +
      (ts.length ? '<div class="c5x-list">' + ts.map(function (t) {
        return '<div class="c5x-item"><span>' + esc(t.name) + (t.id === prefs.track ? ' <b class="c5x-on">' + L("actuelle", "current") + "</b>" : "") + '</span><span class="c5x-ib">' + (t.id === prefs.track ? "" : '<button class="ghost" data-usetrack="' + esc(t.id) + '">' + L("Utiliser", "Use") + "</button>") + '<button class="ghost" data-deltrack="' + esc(t.id) + '">' + L("Supprimer", "Delete") + "</button></span></div>";
      }).join("") + "</div>" : '<p class="muted">' + L("Aucune piste enregistrée.", "No saved track.") + "</p>") +
      '<div style="display:flex;gap:8px;margin-top:10px"><input type="text" id="c5xTrackName" maxlength="24" autocomplete="off" placeholder="' + L("Nom de la piste", "Track name") + '">' +
      '<button id="c5xTrackAdd" style="flex:none">' + L("Ajouter", "Add") + "</button></div>";
  }
  function bindTracks() {
    var add = function () {
      var i = $("c5xTrackName"), n = (i.value || "").trim();
      if (!n) return;
      var ts = tracks(), ex = ts.filter(function (t) { return t.name.toLowerCase() === n.toLowerCase(); })[0];
      if (!ex) { ex = { id: newId("t"), name: n }; ts.push(ex); saveJson(TRACKS_KEY, ts); }
      prefs.track = ex.id; savePrefs();
      renderPrefs(); syncQuick();
      setTimeout(function () { var el = $("c5xTracks"); if (el) el.scrollIntoView({ block: "start" }); }, 30);
    };
    if (!$("c5xTrackAdd")) return;
    $("c5xTrackAdd").onclick = add;
    $("c5xTrackName").onkeydown = function (e) { if (e.key === "Enter") add(); };
    document.querySelectorAll("[data-usetrack]").forEach(function (b) {
      b.onclick = function () { prefs.track = b.dataset.usetrack; savePrefs(); renderPrefs(); syncQuick(); };
    });
    document.querySelectorAll("[data-deltrack]").forEach(function (b) {
      b.onclick = function () {
        if (b.dataset.armed) {
          saveJson(TRACKS_KEY, tracks().filter(function (t) { return t.id !== b.dataset.deltrack; }));
          if (prefs.track === b.dataset.deltrack) { prefs.track = ""; savePrefs(); }
          renderPrefs(); syncQuick(); return;
        }
        b.dataset.armed = "1"; var t0 = b.textContent; b.textContent = window.C5LANG === "en" ? "Delete?" : "Supprimer ?";
        setTimeout(function () { if (b.isConnected) { delete b.dataset.armed; b.textContent = t0; } }, 3000);
      };
    });
  }
  function gatesHtml() {
    var gs = gates(), cur = hooks.quick ? hooks.quick().gate : "";
    return gs.length ? '<div class="c5x-list">' + gs.map(function (g) {
      return '<div class="c5x-item"><span>' + esc(g.name) + ' <span class="muted">' + nb1(g.enter) + " / " + nb1(g.exit) + " dB</span>" + (g.id === cur ? ' <b class="c5x-on">' + L("actif", "active") + "</b>" : "") + "</span>" +
        (g.id === cur ? "" : '<button data-applygate="' + esc(g.id) + '">' + L("Appliquer", "Apply") + "</button>") +
        '<button class="ghost" data-delgate="' + esc(g.id) + '">Supprimer</button></div>';
    }).join("") + "</div>" : '<p class="muted">Aucun modèle de gate. À la fin d\'une calibration, donne-lui un nom pour l\'enregistrer.</p>';
  }
  function thrRender() {
    var el = $("c5xThrSum"), s = summary();
    if (!el || !s) return;
    el.innerHTML = '<div class="c5x-kvs">' + s.pilots.map(function (p, i) {
      var t = s.thresholds[i] || {};
      return '<div class="c5x-kv"><span>' + esc(p.name) + "</span><b>" + L("entrée ", "entry ") + nb1(t.enterDb) + " · " + L("sortie ", "exit ") + nb1(t.exitDb) + " dB</b></div>";
    }).join("") + '<div class="c5x-kv"><span>' + L("Origine", "Source") + "</span><b>" +
      (s.sens === "auto" ? L("Auto (ajustés en vol)", "Auto (adjusted in flight)") : s.custom ? L("Valeurs personnalisées", "Custom values") : L("Préréglage de sensibilité", "Sensitivity preset")) + "</b></div></div>";
  }

  function renderPrefs() {
    park();
    var head = document.querySelector("#c5xPrefs .c5x-top h1");
    var cat = prefsCat && catList().filter(function (c) { return c.id === prefsCat; })[0];
    if (!cat) prefsCat = null;
    $("c5xPrefs").classList.toggle("c5x-insub", !!cat);
    if (head) head.innerHTML = cat ? '<span class="c5x-hic">' + icon(cat.id) + "</span>" + cat.t : "Réglages";
    var backB = $("c5xPrefsBack");
    var toHw = !!cat && cat.id === "diag" && diagFrom === "hw";
    var toHome = !!cat && !toHw && fromHome;
    if (backB) backB.setAttribute("aria-label", toHw ? L("Matériel et firmware", "Hardware and firmware") : toHome ? L("Retour au Chrono", "Back to Chrono") : cat ? L("Toutes les catégories", "All categories") : "Retour");
    if (!cat) {
      diagFrom = null; fromHome = false;
      $("c5xPrefsBody").innerHTML = hubHtml();
      $("c5xPrefsBody").querySelectorAll("[data-cat]").forEach(function (b) { b.onclick = function () { openCat(b.dataset.cat); }; });
      document.body.classList.remove("c5x-tune");
      return;
    }
    var bodyHtml = '<p class="c5x-catdesc">' + cat.d + "</p>";
    if (cat.id === "pilots" || cat.id === "data") bodyHtml += catHtml(cat.id);   // ces pages ont leurs propres cartes
    else bodyHtml += '<div class="card c5x-opts">' + catHtml(cat.id) + "</div>";
    bodyHtml += '<button class="c5x-hubback" id="c5xPrefsDone"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px;margin-right:6px"><path d="M15 5l-7 7 7 7"/></svg>' + (toHw ? L("Matériel et firmware", "Hardware and firmware") : toHome ? L("Retour au Chrono", "Back to Chrono") : L("Toutes les catégories", "All categories")) + "</button>";
    $("c5xPrefsBody").innerHTML = bodyHtml;
    $("c5xPrefsDone").onclick = backToHub;
    bindCat(cat.id);
  }
  function bindCat(id) {
    if (id === "timing") {
      place("c5xSlotSens", "sens"); place("c5xSlotCalib", "calib");
      signalHere("c5xSlotSignal");
      if (hooks.refresh) try { hooks.refresh(); } catch (e) {}
      thrRender();
      bindGates();
      bindRxSettings();
    } else if (id === "pilots") {
      place("c5xSlotPilots", "pilots");
      if (hooks.refresh) try { hooks.refresh(); } catch (e) {}
      bindDrones();
      bindTracks();
      bindReg();
    } else if (id === "display") {
      place("c5xSlotVoice", "voice");
      $("c5xTheme").onclick = function (e) { var b = e.target.closest("button"); if (!b) return; prefs.theme = b.dataset.v; changed(); };
      $("c5xAccent").onclick = function (e) { var b = e.target.closest("button"); if (!b) return; prefs.accent = b.dataset.v; changed(); };
      if ($("c5xBgPick")) {
        $("c5xBgPick").oninput = function () {   // appliqué tout de suite, enregistré avec les préférences
          prefs.bgColor = this.value; applyTheme(); savePrefs();
          var lb = this.closest("label"); lb.classList.add("on"); lb.style.background = this.value; $("c5xBgReset").hidden = false;
        };
        $("c5xBgReset").onclick = function () { delete prefs.bgColor; savePrefs(); applyTheme(); renderPrefs(); };
      }
      $("c5xPick").onchange = function () { prefs.customAccent = this.value; prefs.accent = "perso"; changed(); };
      $("c5xLang").onclick = function (e) { var b = e.target.closest("button"); if (!b) return; prefs.voiceLang = b.dataset.v; savePrefs(); renderPrefs(); };
      $("c5xRate").oninput = function () { prefs.voiceRate = Number(this.value); $("c5xRateOut").textContent = nb1(prefs.voiceRate); savePrefs(); };
      $("c5xTest").onclick = testVoice;
      if (window.C5Voice) C5Voice.bind();
      $("c5xVol").oninput = function () { prefs.voiceVol = Number(this.value); $("c5xVolOut").textContent = voiceVol() + " %"; savePrefs(); voiceAudio(); };
      $("c5xVol").onchange = function () { testVoice(); };
      $("c5xDuck").onclick = function (e) {
        var b = e.target.closest("button"); if (!b) return;
        prefs.voiceDuck = b.dataset.v; savePrefs(); voiceAudio();
        [].forEach.call(this.children, function (x) { x.classList.toggle("on", x === b); });
      };
      $("c5xUi").onclick = function (e) {
        var b = e.target.closest("button"); if (!b || b.dataset.v === (prefs.uiLang === "en" ? "en" : "fr")) return;
        prefs.uiLang = b.dataset.v; prefs.voiceLang = b.dataset.v; prefs.reopenCat = "display"; savePrefs();
        location.reload();
      };
      if ($("c5xIntroChk")) $("c5xIntroChk").onchange = function () {
        try { N.introSet(this.checked); } catch (e) {}
        toast(this.checked ? L("Animation au prochain démarrage", "Animation on next launch") : L("Plus d'animation au démarrage", "No more startup animation"), 1800);
      };
      $("c5xBigChk").onchange = function () { prefs.bigClock = this.checked; savePrefs(); applyBig(); };
      $("c5xF1Chk").onchange = function () { prefs.f1Start = this.checked; savePrefs(); };
      $("c5xImmChk").onchange = function () { prefs.immersive = this.checked; savePrefs(); if (window.C5X.hud) C5X.hud.syncImmersive(); };
      $("c5xHapChk").onchange = function () { prefs.haptics = this.checked; savePrefs(); };
    } else if (id === "osd") {
      $("c5xOsdView").onclick = function (e) { var b = e.target.closest("button"); if (!b || b.dataset.v === osdView) return; osdView = b.dataset.v; renderPrefs(); window.scrollTo(0, 0); };
      if (osdView === "notice") { bindNotice(); }
      else {
        $("c5xOsdOn").onchange = function () { prefs.osdOn = this.checked; savePrefs(); osdConfigure(); };
        $("c5xOsdPhrase").onchange = function () { prefs.osdPhrase = this.value; savePrefs(); osdConfigure(); };
        var setRow = function (d) { prefs.osdRow = Math.max(0, Math.min(17, osdRow() + d)); savePrefs(); $("c5xRowOut").textContent = prefs.osdRow; osd.testUntil = Date.now() + 3000; };
        $("c5xRowMinus").onclick = function () { setRow(-1); };
        $("c5xRowPlus").onclick = function () { setRow(1); };
        if ($("c5xOsdPilot")) $("c5xOsdPilot").onclick = function (e) { var b = e.target.closest("button"); if (!b) return; prefs.osdPilot = Number(b.dataset.v); savePrefs(); renderPrefs(); };
        $("c5xOsdTest").onclick = function () {
          if (!prefs.osdOn) { prefs.osdOn = true; savePrefs(); osdConfigure(); $("c5xOsdOn").checked = true; }
          osd.testUntil = Date.now() + 4000;
        };
        osdStatusLoop();
      }
    } else if (id === "hw") {
      linkRender(); linkAsk();
      $("c5xLink").onclick = function (e) {
        var b = e.target.closest("button"); if (!b) return;
        setLink(b.dataset.v);
        [].forEach.call(this.children, function (x) { x.classList.toggle("on", x.dataset.v === linkKind()); });
        linkRender();
      };
      rxHook(); rxRender();
      $("c5xAnt").onclick = function (e) {
        var b = e.target.closest("button"); if (!b) return;
        prefs.ant = b.dataset.v; prefs.antSet = true; savePrefs();
        [].forEach.call(this.children, function (x) { x.classList.toggle("on", x === b); });
        antHook();
        if (hooks.c5Send && hooks.c5Connected && hooks.c5Connected() && ant.state !== "old") { hooks.c5Send("ant " + prefs.ant); ant.state = "unknown"; }
        antRender(); rxRender();
      };
      antAsk(); antRender();
      $("c5xFlashOpen").onclick = function () { if (window.C5Flash) C5Flash.open(); };
      keyRender();   // la clé de l'appli reste utilisée telle quelle ; seule la saisie a quitté l'interface
    } else if (id === "diag") {
      linkRender(); linkAsk();
      $("c5xDiag").onclick = function () { if (N && N.showDiag) N.showDiag(); };
    } else if (id === "data") {
      bkRender();
    } else if (id === "about") {
      if (window.C5Tuto) C5Tuto.bindSettings();
      $("c5xGoNotice").onclick = function () { osdView = "notice"; openCat("osd"); };
      updBind();
    }
  }
  function keyRender() {
    var el = $("c5xKeyStat"); if (!el || !window.C5Flash) return;
    var own = C5Flash.apiKey(), built = !!(N && N.flashBuiltinKey && N.flashBuiltinKey());
    el.innerHTML = own ? L("Clé enregistrée : ", "Saved key: ") + esc(own.slice(0, 4)) + "…" + esc(own.slice(-4)) +
        ' <button class="ghost" id="c5xKeyDel" style="min-height:32px;padding:2px 10px;margin-left:6px">' + L("Effacer", "Clear") + "</button>"
      : built ? L("Clé de l'appli incluse : rien à faire.", "The app's key is built in: nothing to do.")
      : L("Aucune clé : nécessaire pour télécharger un firmware officiel (pas pour ceux déjà dans le téléphone).", "No key: needed to download an official firmware (not for those already on the phone).");
    var d = $("c5xKeyDel"); if (d) d.onclick = function () { C5Flash.setApiKey(""); keyRender(); };
  }
  function bindGates() {
    var twoTap = function (b, fn) {
      if (b.dataset.armed) return fn();
      b.dataset.armed = "1"; var t = b.textContent; b.textContent = window.C5LANG === "en" ? "Delete?" : "Supprimer ?";
      setTimeout(function () { if (b.isConnected) { delete b.dataset.armed; b.textContent = t; } }, 3000);
    };
    document.querySelectorAll("[data-delgate]").forEach(function (b) {
      b.onclick = function () { twoTap(b, function () { saveJson(GATES_KEY, gates().filter(function (g) { return g.id !== b.dataset.delgate; })); renderPrefs(); }); };
    });
    document.querySelectorAll("[data-applygate]").forEach(function (b) {
      b.onclick = function () { if (hooks.applyGate) hooks.applyGate(b.dataset.applygate); renderPrefs(); };
    });
  }
  function bindDrones() {
    var add = function () {
      var i = $("c5xDroneName"), n = (i.value || "").trim();
      if (!n) return;
      var ds = drones();
      if (!ds.some(function (d) { return d.name.toLowerCase() === n.toLowerCase(); })) { ds.push({ id: newId("d"), name: n }); saveJson(DRONES_KEY, ds); }
      renderPrefs(); scrollToDrones();
    };
    $("c5xDroneAdd").onclick = add;
    $("c5xDroneName").onkeydown = function (e) { if (e.key === "Enter") add(); };
    document.querySelectorAll("[data-deldrone]").forEach(function (b) {
      b.onclick = function () {
        if (b.dataset.armed) { saveJson(DRONES_KEY, drones().filter(function (d) { return d.id !== b.dataset.deldrone; })); renderPrefs(); scrollToDrones(); return; }
        b.dataset.armed = "1"; var t = b.textContent; b.textContent = window.C5LANG === "en" ? "Delete?" : "Supprimer ?";
        setTimeout(function () { if (b.isConnected) { delete b.dataset.armed; b.textContent = t; } }, 3000);
      };
    });
  }
  var osdView = "set";   // sous-onglet de la section OSD : réglages ou notice
  function osdPilotSeg() {
    var cfg = loadJson("c5mk.timer", {}), ps = cfg.pilots || [];
    if (ps.length < 2) return "";
    var o = {}; ps.forEach(function (p, i) { o[i] = esc(p.name); });
    return '<p class="muted" style="margin-top:10px">Pilote affiché</p>' + seg("c5xOsdPilot", o, String(prefs.osdPilot || 0));
  }
  function changed() {
    savePrefs(); applyTheme();
    if (colors) { colors[0] = pilotOneColor(); try { hooks.rebuild && hooks.rebuild(); } catch (e) {} }
    renderPrefs();
  }

  // Écran de préparation : résumé des pilotes et de la détection, avec accès direct aux réglages.
  function renderSetupSum() {
    var el = $("c5xSetupSum"), s = summary();
    if (!el || !s) return;
    var sens = (window.C5LANG === "en" ? SENS_EN : SENS_FR)[s.sens] || s.sens;
    el.innerHTML = '<div class="c5x-sum">' +
      '<button class="c5x-sumrow" data-go="pilots"><span class="ic">' + icon("pilots") + '</span><span class="tx"><b>' + L("Pilotes", "Pilots") + "</b><span>" +
        s.pilots.map(function (p) { return esc(p.name) + " · " + esc(p.ch) + (p.drone && droneName(p.drone) ? " · " + esc(droneName(p.drone)) : ""); }).join("<br>") +
        '</span></span><svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>' +
      '<button class="c5x-sumrow" data-go="timing"><span class="ic">' + icon("timing") + '</span><span class="tx"><b>' + L("Détection", "Detection") + "</b><span>" +
        L("Sensibilité ", "Sensitivity ") + esc(sens) + (s.custom && s.sens !== "auto" ? L(" (seuils perso)", " (custom thresholds)") : "") + " · " + L("tour min ", "min lap ") + nb1(s.minLapS) + " s · " +
        (s.voice ? L("voix activée", "voice on") : L("voix coupée", "voice off")) +
        '</span></span><svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>' +
      fwRowHtml() + "</div>";
    el.querySelectorAll("[data-go]").forEach(function (b) {
      b.onclick = function () {
        if (b.dataset.go !== "fw") return openCat(b.dataset.go);
        var f = fwStatus();
        if (f && (f.state === "new" || f.state === "mod-new") && window.C5Flash) C5Flash.open({ board: rx.board || "c5zero" });
        else openCat("hw");
      };
    });
  }
  function fwRowHtml() {
    var f = fwStatus();
    if (!f) return "";
    var up = f.state === "new" || f.state === "mod-new";
    var t = f.state === "ok" ? L("À jour ✓", "Up to date ✓") : f.state === "new" ? L("Nouvelle version disponible", "New version available")
      : f.state === "mod-new" ? L("Firmware modifié · officiel plus récent", "Modified firmware · newer official") : f.state === "mod" ? L("Firmware modifié", "Modified firmware") : "Firmware";
    return '<button class="c5x-sumrow' + (up ? " c5x-fwup" : "") + '" data-go="fw"><span class="ic">' + icon("hw") + '</span><span class="tx"><b>' + t + "</b><span>" +
      esc(fwText(f)) + (up ? L(" · toucher pour mettre à jour", " · tap to update") : "") +
      '</span></span><svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>';
  }

  // ---- grand chrono --------------------------------------------------------------------------
  function applyBig() {
    document.body.classList.toggle("c5x-big", !!prefs.bigClock);
    var b = $("c5xBig");
    if (b) b.textContent = prefs.bigClock ? "Vue normale" : "Grand chrono";
  }

  // ---- montage dans la page ------------------------------------------------------------------
  document.addEventListener("DOMContentLoaded", function () {
    var ICON = {
      chrono: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>',
      hist: '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
      coach: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><path d="M12 3v2M21 12h-2"/>',
      prefs: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
    };
    var tabs = document.createElement("nav");
    tabs.id = "c5xTabs"; tabs.setAttribute("aria-label", "Navigation");
    tabs.innerHTML = [["chrono", "Chrono"], ["hist", L("Historique", "History")], ["coach", "Coach"], ["prefs", L("Réglages", "Settings")]].map(function (t) {
      return '<button data-tab="' + t[0] + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[t[0]] + "</svg>" + t[1] + "</button>";
    }).join("");
    document.body.appendChild(tabs);
    tabs.onclick = function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.dataset.tab === "chrono") closePanels();
      else { if (b.dataset.tab === "prefs") { prefsCat = null; fromHome = false; } openPanel(b.dataset.tab === "hist" ? "c5xHistory" : b.dataset.tab === "coach" ? "c5xCoach" : "c5xPrefs"); }
    };

    // Pied de page : seulement la mention de l'auteur et de la licence (pas de liens externes).
    var foot = document.querySelector("footer");
    if (foot) Array.prototype.slice.call(foot.childNodes).forEach(function (n) {
      if (!(n.nodeType === 1 && n.classList.contains("c5x-license"))) foot.removeChild(n);
    });
    var main = document.querySelector("main");
    var sp = document.createElement("section");
    sp.className = "screen"; sp.id = "c5xPrefs"; sp.hidden = true;
    sp.innerHTML = '<div class="c5x-top"><button class="ghost" id="c5xPrefsBack" aria-label="Retour">←</button><h1>Réglages</h1></div><div id="c5xPrefsBody" style="display:grid;gap:16px"></div>';
    var sh = document.createElement("section");
    sh.className = "screen"; sh.id = "c5xHistory"; sh.hidden = true;
    sh.innerHTML = '<div class="c5x-top"><button class="ghost" id="c5xHistBack" aria-label="Retour">←</button><h1>Historique</h1></div><div id="c5xHistBody" style="display:grid;gap:16px"></div>';
    var sc = document.createElement("section");
    sc.className = "screen"; sc.id = "c5xCoach"; sc.hidden = true;
    sc.innerHTML = '<div class="c5x-top"><button class="ghost" id="c5xCoachBack" aria-label="Retour">←</button><h1>Coach FPV</h1></div><div id="c5xCoachBody" style="display:grid;gap:16px"></div>';
    main.appendChild(sp); main.appendChild(sh); main.appendChild(sc);
    $("c5xCoachBack").onclick = function () { closePanels(); };
    setTimeout(coachInit, 500);
    // Badge « BÊTA » à côté du titre, tant que la version porte « -beta ».
    if (isBeta()) {
      var ttl = document.querySelector("header .title");
      if (ttl && !$("c5xBeta")) { var bb = document.createElement("span"); bb.id = "c5xBeta"; bb.className = "c5x-beta"; bb.textContent = isRc() ? "RC" : L("BÊTA", "BETA"); bb.title = isRc() ? "Release Candidate" : L("Version bêta", "Beta version"); ttl.insertAdjacentElement("afterend", bb); }
    }
    $("c5xPrefsBack").onclick = function () { if (!backToHub()) closePanels(); };
    initHosts();   // pilotes, sensibilité, temps minimum, voix, calibration : vers les Réglages
    setTimeout(fwInit, 600);   // dernière version officielle (API FPVGate) pour le bandeau firmware
    setTimeout(updStartup, 2500);
    linkConnectUi(); linkHook();   // nouvelle version de l'appli sur GitHub ? (au plus 1 fois par jour)
    // Copie de secours relue AVANT la migration (AN-01) : si le stockage de la page a été vidé, la migration
    // écrivait une liste vide par-dessus la copie, et l'historique était perdu.
    try { historyMirrorSync(); } catch (e) { console.error(e); }   // 1.1.1
    try { migrateOnce(); } catch (e) { console.error(e); }         // une seule fois, copie de l'historique avant
    syncRegistry();
    setTimeout(checkRecovery, 300);   // session interrompue ?
    setTimeout(restoredNotice, 400);
    if (prefs.reopenCat) {   // après un changement de langue : revenir sur « Affichage et voix »
      var rc0 = prefs.reopenCat; delete prefs.reopenCat; savePrefs();
      setTimeout(function () { openCat(rc0); fromHome = false; }, 0);   // changement de langue : on revient dans Réglages
    }
    $("c5xHistBack").onclick = function () { closePanels(); };

    var startBtn = $("btnStart");   // le bouton « Démarrer » reste en bas du contenu de la page Chrono (dans le flux, sans position fixe)
    // Raccourcis : historique sous « Start » et sur l'écran des résultats.
    if (startBtn) {
      var b1 = document.createElement("button");
      b1.textContent = "Historique des sessions"; b1.style.width = "100%";
      b1.onclick = function () { openPanel("c5xHistory"); };
      startBtn.insertAdjacentElement("afterend", b1);
    }
    var csv = $("btnCsv");
    if (csv) {
      var b2 = document.createElement("button");
      b2.textContent = "Voir l'historique";
      b2.onclick = function () { openPanel("c5xHistory"); };
      csv.insertAdjacentElement("afterend", b2);
    }
    // Bouton grand chrono sur l'écran de course.
    var runbar = document.querySelector("#scrRun .runbar");
    if (runbar) {
      var bb = document.createElement("button");
      bb.id = "c5xBig"; bb.className = "ghost";
      bb.onclick = function () { prefs.bigClock = !prefs.bigClock; savePrefs(); applyBig(); };
      runbar.insertBefore(bb, runbar.firstChild.nextSibling);
    }
    // Carte « Record » en tête de l'écran de réglage de session.
    var setup = $("scrSetup");
    if (setup) {
      var rc = document.createElement("div");
      rc.className = "card"; rc.id = "c5xRecord";
      setup.insertBefore(rc, setup.firstChild);
      new MutationObserver(function () { if (!setup.hidden) { renderRecord(); syncQuick(); renderSetupSum(); } }).observe(setup, { attributes: true, attributeFilter: ["hidden"] });
      renderRecord();
      var qc = document.createElement("div");
      qc.className = "card"; qc.id = "c5xQuick";
      qc.innerHTML = '<h2>Session</h2><div class="c5x-q"><label><span id="c5xQDroneLbl">Drone</span><select id="c5xQDrone"></select></label>' +
        "<label><span>Gate</span><select id=\"c5xQGate\"></select></label>" +
        '<label style="grid-column:1/-1"><span>' + L("Piste", "Track") + '</span><select id="c5xQTrack"></select></label></div>';
      setup.insertBefore(qc, rc.nextSibling);
      var sm = document.createElement("div");
      sm.className = "card"; sm.id = "c5xSetupSum";
      setup.insertBefore(sm, qc.nextSibling);
      $("c5xQDrone").onchange = function () {
        var v = this.value;
        if (v === "__manage") { syncQuick(); openDrones(); return; }
        if (hooks.setDrone) hooks.setDrone(v, selPilot);
        renderRecord();
      };
      $("c5xQTrack").onchange = function () {
        var v = this.value;
        this.blur();
        if (v === "__manage") { syncQuick(); openCat("pilots", "c5xTracks"); setTimeout(function () { var i = $("c5xTrackName"); if (i) i.focus(); }, 120); return; }
        prefs.track = v || ""; savePrefs(); renderRecord();
        try { minTip(); } catch (e) {}   // la case « 70 % du meilleur tour » suit le record de la nouvelle piste
      };
      $("c5xQGate").onchange = function () {
        var v = this.value;
        this.blur();
        if (v === "__calib") { syncQuick(); calibrateGo(); return; }
        if (v && hooks.applyGate) hooks.applyGate(v);
        syncQuick();
      };
      syncQuick();
    }
    // « Maintenir pour arrêter » : évite d'arrêter une session par erreur.
    var stopB = $("btnStop");
    if (stopB && stopB.onclick) {
      var doStop = stopB.onclick, holdT = null;
      stopB.onclick = function (e) { if (e && e.detail === 0) doStop(); };   // clavier / accessibilité
      stopB.innerHTML = '<span class="hold"></span><span class="t">Maintenir pour arrêter</span>';
      var cancel = function () { clearTimeout(holdT); holdT = null; stopB.classList.remove("holding"); };
      stopB.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        stopB.classList.add("holding");
        holdT = setTimeout(function () { cancel(); if (N && N.vibrate) N.vibrate(40); doStop(); }, 700);
      });
      ["pointerup", "pointerleave", "pointercancel"].forEach(function (ev) { stopB.addEventListener(ev, cancel); });
      stopB.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    }
    buildHome();   // 1.1.1 : accueil compact
    syncTabs();
    osdConfigure();
    // Repère « session en cours » (pour masquer le pied de page en grand chrono).
    var run = $("scrRun");
    if (run) new MutationObserver(function () { document.body.classList.toggle("c5x-running", !run.hidden); })
      .observe(run, { attributes: true, attributeFilter: ["hidden"] });
    applyBig();
  });

  // ==== Accueil compact (1.1.1, inspiré du concept « C — Compact ») ==============================
  // Mise en page seulement : chaque commande de l'accueil actionne le bouton ou le champ d'origine
  // du chronomètre (segMode, btnAddPilot, btnCalib, btnConnect…), déplacé ou piloté, jamais dupliqué.
  // Le calcul, la détection et l'enregistrement ne changent pas. Couleurs : variables du thème
  // (--accent, --accent-2, --panel, --line…) uniquement.
  var HICON = {
    rx: '<path d="M12 13v8"/><circle cx="12" cy="11" r="2"/><path d="M8.5 7.5a5 5 0 0 0 0 7M15.5 7.5a5 5 0 0 1 0 7M5.6 4.6a9 9 0 0 0 0 12.8M18.4 4.6a9 9 0 0 1 0 12.8"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    calib: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    practice: '<path d="M7 5.5v13l11-6.5z"/>',
    race: '<path d="M5 21V4"/><path d="M5 4h12l-2 4 2 4H5"/>',
    fmt_race: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3"/>',
    fmt_timed: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',
    fmt_bestlap: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>',
    fmt_consec3: '<path d="M4 18h4V9H4zM10 18h4V5h-4zM16 18h4v-6h-4z"/>',
    laps: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',
    time: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    sens: '<path d="M5 19v-3M9.5 19v-6M14 19v-9M18.5 19V6"/>',
    minlap: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4M9 2h6M19 5l1.5-1.5"/>',
    voice: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
    chev: '<path d="M9 5l7 7-7 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
  };
  function hicon(k, cls) {
    return '<svg class="' + (cls || "c5x-hi") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + HICON[k] + "</svg>";
  }
  var RACE_FMTS = ["race", "timed", "bestlap", "consec3"];
  var home = { built: false, sig: null, sigAt: 0, pend: false };
  function homeCon() { return !!(hooks.c5Connected && hooks.c5Connected()); }

  function buildHome() {
    var setup = $("scrSetup"), opts = $("setupOptions"), sets = $("setupSettings");
    if (home.built || !setup || !opts || !sets || !$("segMode")) return;
    home.built = true;
    document.body.classList.add("c5x-home");
    var first = setup.firstChild;
    var mk = function (id, cls, html) { var d = document.createElement("div"); d.id = id; d.className = cls; d.innerHTML = html || ""; return d; };

    // A/B. Récepteur : état réel + connexion (bouton, choix USB / Bluetooth et aide de l'écran Connecter).
    var rxc = mk("c5xRxCard", "card c5x-hcard c5x-rxcard",
      '<button class="c5x-hhead" id="c5xRxHead"><span class="c5x-hring">' + hicon("rx") + '</span><span class="c5x-htx"><b id="c5xRxState"></b><span id="c5xRxSub"></span></span>' + hicon("chev", "c5x-hchev") + "</button>" +
      '<div id="c5xRxBody"></div><div id="c5xRxConnect"></div>');
    setup.insertBefore(rxc, first);
    var bc = $("btnConnect"), host = $("c5xRxConnect");
    if (bc) {
      host.appendChild(bc);
      bc.classList.add("c5x-hconnect");
      linkConnectUi();
      if ($("c5xLinkPick")) host.appendChild($("c5xLinkPick"));   // choix USB / Bluetooth juste sous le bouton
      if ($("noUsb")) host.appendChild($("noUsb"));
      var steps = document.querySelector("#scrConnect ol.steps");
      if (steps) {
        var det = document.createElement("details"); det.className = "c5x-hhelp";
        det.innerHTML = "<summary>" + L("Comment brancher le récepteur ?", "How do I plug in the receiver?") + "</summary>";
        // L'explication suit le mode de connexion : étapes USB (d'origine) ou Bluetooth, jamais les deux.
        steps.id = "c5xStepsUsb";
        var bsteps = document.createElement("ol"); bsteps.className = "steps"; bsteps.id = "c5xStepsBle"; bsteps.hidden = true;
        var bs = [[L("Prépare le boîtier 2 cartes", "Get the 2-board box ready"), L("La C5 (firmware 1.3.1 ou plus récent) et la XIAO ESP32-S3, avec une antenne 5,8 GHz. Matériel et boîtiers : Réglages › Matériel et firmware.", "The C5 (firmware 1.3.1 or newer) and the XIAO ESP32-S3, with a 5.8 GHz antenna. Hardware and cases: Settings › Hardware and firmware.")],
          [L("Allume-le", "Switch it on"), L("Alimente-le avec sa batterie, près de ta gate et à portée du téléphone. Active le Bluetooth du téléphone.", "Power it from its battery, near your gate and within range of the phone. Turn on the phone's Bluetooth.")],
          [L("Choisis Bluetooth puis connecte", "Pick Bluetooth, then connect"), L("Choisis « Bluetooth » ci-dessus et appuie sur « Connecter le boîtier Bluetooth ». La première fois, choisis-le dans la liste.", "Pick “Bluetooth” above and press “Connect the Bluetooth box”. The first time, pick it from the list.")]];
        bsteps.innerHTML = bs.map(function (x, k) { return '<li><span class="n">' + (k + 1) + "</span><div><b>" + x[0] + '</b><div class="muted">' + x[1] + "</div></div></li>"; }).join("");
        det.appendChild(steps); det.appendChild(bsteps); host.appendChild(det);
        linkSteps();
      }
    }
    $("c5xRxHead").onclick = function () { openCat("hw"); };

    // C. Pilotes
    var pc = mk("c5xHomePilots", "card c5x-hcard",
      '<button class="c5x-hhead" id="c5xHpHead"><span class="c5x-hring">' + icon("pilots") + '</span><span class="c5x-htx"><b>' + L("Pilotes", "Pilots") + '</b><span id="c5xHpSub"></span></span>' + hicon("chev", "c5x-hchev") + "</button>" +
      '<div class="c5x-hplist" id="c5xHpChips"></div><button class="ghost c5x-hadd" id="c5xHpAdd">' + hicon("plus") + "<span>" + L("Ajouter un pilote", "Add a pilot") + "</span></button><div id=\"c5xHpPick\"></div>");
    setup.insertBefore(pc, first);
    $("c5xHpHead").onclick = function () { openCat("pilots"); };
    // Fiches pilotes pas encore sur la séance : on peut en choisir une à l'ajout (même identifiant, même historique).
    function freeFiches() {
      var on = ((summary() || { pilots: [] }).pilots).map(function (p) { return p.id; });
      return registry().filter(function (r) { return r.id && on.indexOf(r.id) < 0; });
    }
    function addDone(f) {
      var n0 = (summary() || { pilots: [] }).pilots.length;
      var ok = hooks.addPilot ? hooks.addPilot(f || null) : false;
      var s1 = summary(); if (ok && s1 && s1.pilots.length > n0) selPilot = s1.pilots.length - 1;   // le nouveau pilote est sélectionné
      addOpen = false; delPilot = -1; editPilot = -1; forceChips = true; homeRender(); syncQuick();
      return ok;
    }
    $("c5xHpAdd").onclick = function () {
      editPilot = -1; delPilot = -1;
      if (!freeFiches().length) { addDone(null); return; }   // aucune fiche à proposer : ajout direct, comme avant
      addOpen = !addOpen; forceChips = true; homeRender();
    };
    $("c5xHpPick").onclick = function (e) {
      var t = e.target.closest("button"); if (!t) return;
      if (t.dataset.pfiche !== undefined) {
        var f = freeFiches().filter(function (r) { return r.id === t.dataset.pfiche; })[0];
        if (f && addDone({ id: f.id, name: f.name })) toast(L("« " + f.name + " » ajouté depuis sa fiche.", "“" + f.name + "” added from their record."), 2600);
      } else if (t.dataset.pnew !== undefined) addDone(null);
      else { addOpen = false; homeRender(); }
    };
    // Sélection, suppression (avec confirmation) : un seul écouteur pour toute la liste.
    $("c5xHpChips").onclick = function (e) {
      var t = e.target.closest("button"); if (!t) return;
      var d = t.dataset, n = (summary() || { pilots: [] }).pilots.length;
      forceChips = true;
      if (d.pedit !== undefined || (d.psel !== undefined && +d.psel === selPilot)) { editPilot = +(d.pedit !== undefined ? d.pedit : d.psel); selPilot = editPilot; delPilot = -1; addOpen = false; }
      else if (d.pok !== undefined || d.pedcancel !== undefined) {
        var ei = editPilot, inp = $("c5xHpEdit");
        if (d.pok !== undefined && inp) {
          var cur = ((summary() || { pilots: [] }).pilots[ei] || {}).name, nv = (inp.value || "").trim();
          if (!nv) { toast(L("Le nom ne peut pas être vide.", "The name can't be empty."), 2400); return; }
          if (nv !== cur) {
            var r = hooks.renamePilot ? hooks.renamePilot(ei, nv) : null;
            if (!r || !r.ok) { toast(r && r.why === "dup" ? L("Un autre pilote de la séance porte déjà ce nom.", "Another pilot in the session already has that name.") : L("Renommage impossible.", "Can't rename."), 2800); return; }
          }
        }
        editPilot = -1;
      }
      else if (d.psel !== undefined) { selPilot = +d.psel; delPilot = -1; editPilot = -1; addOpen = false; }
      else if (d.pdel !== undefined) { editPilot = -1; addOpen = false; delPilot = +d.pdel; clearTimeout(delTimer); delTimer = setTimeout(function () { delPilot = -1; homeRender(); }, 8000); }
      else if (d.pcancel !== undefined) { delPilot = -1; }
      else if (d.pconfirm !== undefined) {
        var i = +d.pconfirm, nm = ((summary() || { pilots: [] }).pilots[i] || {}).name || "";
        delPilot = -1; clearTimeout(delTimer);
        if (n > 1 && hooks.removePilot && hooks.removePilot(i)) {
          if (selPilot > i || selPilot >= n - 1) selPilot = Math.max(0, selPilot - 1);
          toast(L("Pilote « " + nm + " » supprimé. Son historique est conservé.", "Pilot “" + nm + "” deleted. Their history is kept."), 3000);
        }
      }
      homeRender(); syncQuick();
    };
    $("c5xHpChips").onkeydown = function (e) {
      if (!e.target || e.target.id !== "c5xHpEdit") return;
      if (e.key === "Enter") { e.preventDefault(); var b = this.querySelector("[data-pok]"); if (b) b.click(); }
      else if (e.key === "Escape") { editPilot = -1; forceChips = true; homeRender(); }
    };

    // D. Calibration de la gate
    var cc = mk("c5xHomeCalib", "card c5x-hcard",
      '<button class="c5x-hhead" id="c5xHcHead"><span class="c5x-hring">' + hicon("calib") + '</span><span class="c5x-htx"><b>' + L("Calibrer la gate", "Calibrate the gate") + '</b><span id="c5xHcSub"></span></span>' + hicon("chev", "c5x-hchev") + "</button>");
    setup.insertBefore(cc, first);
    $("c5xHcHead").onclick = calibrateGo;

    // E/F. Mode de session et format de course : pilotent les boutons d'origine (#segMode).
    var origMode = $("segMode").closest("#setupOptions > div");
    if (origMode) origMode.classList.add("c5x-horig");
    var mc = mk("c5xHomeMode", "c5x-hsec",
      '<div class="c5x-hlbl c5x-httl">' + hicon("practice") + L("Mode de session", "Session mode") + "</div>" +
      '<div class="c5x-hseg2" id="c5xHmSess"><button data-v="practice">' + hicon("practice") + "<span>" + L("Entraînement", "Practice") + '</span></button>' +
      '<button data-v="race">' + hicon("race") + "<span>" + L("Course", "Race") + "</span></button></div>" +
      '<div id="c5xHmFmtBox"><div class="c5x-hlbl">' + hicon("fmt_race") + L("Format de course", "Race format") + "</div>" +
      '<div class="c5x-hfmts" id="c5xHmFmt">' + RACE_FMTS.map(function (k) {
        var t = { race: L("Premier à N tours", "First to N laps"), timed: L("Max de tours", "Most laps"), bestlap: L("Meilleur tour", "Best lap"), consec3: L("3 consécutifs", "3 in a row") }[k];
        return '<button data-v="' + k + '">' + hicon("fmt_" + k) + "<span>" + t + "</span></button>";
      }).join("") + "</div></div>");
    opts.insertBefore(mc, opts.firstChild);
    if ($("modeHint")) mc.appendChild($("modeHint"));
    var pick = function (v) { var b = document.querySelector('#segMode [data-v="' + v + '"]'); if (b) b.click(); };
    $("c5xHmSess").onclick = function (e) {
      var b = e.target.closest("button"); if (!b) return;
      var s = summary(), cur = s ? s.mode : "practice";
      if (b.dataset.v === "practice") { if (cur !== "practice") pick("practice"); }
      else if (cur === "practice") pick(RACE_FMTS.indexOf(prefs.lastRaceMode) >= 0 ? prefs.lastRaceMode : "race");
    };
    $("c5xHmFmt").onclick = function (e) {
      var b = e.target.closest("button"); if (!b) return;
      prefs.lastRaceMode = b.dataset.v; savePrefs(); pick(b.dataset.v);
    };

    // G. Réglages de course : tours / durée côte à côte, sensibilité, tour minimum, voix.
    var lt = mk("c5xHomeLT", "c5x-hlt", "");
    mc.insertAdjacentElement("afterend", lt);
    ["lapsBox", "timeBox"].forEach(function (id) { if ($(id)) { lt.appendChild($(id)); $(id).classList.add("c5x-hbox"); } });
    $("lapsBox") && $("lapsBox").querySelector("h2") && ($("lapsBox").querySelector("h2").innerHTML = hicon("laps") + "<span>" + L("Tours pour gagner", "Laps to win") + "</span>");
    $("timeBox") && $("timeBox").querySelector("h2") && ($("timeBox").querySelector("h2").innerHTML = hicon("time") + "<span>" + L("Durée de course", "Race time") + "</span>");
    var hs = mk("c5xHomeSensBox", "c5x-hsec",
      '<div id="c5xHsPreset" class="c5x-hsec"><div class="c5x-hlbl">' + hicon("sens") + L("Sensibilité", "Sensitivity") + '</div><div id="c5xHomeSens"></div></div>' +
      // Gate calibrée appliquée : ses seuils remplacent la sensibilité (le préréglage ne sert plus).
      '<div id="c5xHsGate" class="c5x-hsec" hidden><div class="c5x-hlbl">' + hicon("calib") + L("Détection : seuils de la gate", "Detection: gate thresholds") + "</div>" +
        '<div class="c5x-hgate"><b id="c5xHsGateName"></b><span id="c5xHsGateVal"></span></div>' +
        '<p class="muted" style="margin:0;font-size:13px">' + L("La sensibilité ne s'applique pas : ce sont les seuils mesurés pour cette gate qui détectent les passages.",
          "Sensitivity doesn't apply: the thresholds measured for this gate detect the passes.") + "</p>" +
        '<button class="ghost" id="c5xHsUsePreset">' + L("Utiliser une sensibilité à la place", "Use a sensitivity instead") + "</button></div>" +
      '<div id="c5xHomeVoice"></div>');
    lt.insertAdjacentElement("afterend", hs);
    $("c5xHsUsePreset").onclick = function () {   // même effet que décocher « valeurs personnalisées »
      var c = $("chkThresholds"); if (!c || !c.checked) return;
      c.checked = false; c.dispatchEvent(new Event("change"));
      toast(L("Sensibilité utilisée. Pour revenir aux seuils de la gate : choisis-la dans « Paramètres de session ».", "Sensitivity in use. To go back to the gate thresholds: pick it in “Session settings”."), 3500);
    };

    // Réorganisation de la page Chrono (1.1.2). Les éléments existants sont déplacés tels quels (mêmes identifiants,
    // mêmes états) : 1) « Paramètres de session » (drone, gate, piste, pilotes), 2) « Mode de session »,
    // 3) « Calibrer la gate ou utiliser un preset » (calibration, sensibilité, tour minimum), puis Démarrer.
    var stb = $("btnStart"), qk = $("c5xQuick"), rcd = $("c5xRecord");
    if (qk && stb) {
      qk.classList.add("c5x-hcompact");
      var qh = qk.querySelector("h2"); if (qh) qh.innerHTML = hicon("practice") + L("Paramètres de session", "Session settings");   // même présentation que « Mode de session » (flèche + accent)
      // Tour minimum : même élément d'origine (mêmes boutons, même valeur enregistrée), rangé dans « Mode de session ».
      var mr = mk("c5xHomeMinRow", "c5x-hsub c5x-hrow",
        '<div class="c5x-hlbl">' + hicon("minlap") + L("Temps de tour minimum (s)", "Minimum lap time (s)") + '</div><div id="c5xHomeMinLap"></div>');
      mc.insertBefore(mr, $("modeHint") && $("modeHint").parentNode === mc ? $("modeHint") : null);
      pc.classList.remove("card", "c5x-hcard"); pc.classList.add("c5x-hsub");
      qk.appendChild(pc);
      sets.insertBefore(qk, opts);
    }
    // La carte « Record perso » n'est plus affichée sur cette page : elle reste dans le document (masquée) pour que
    // l'enregistrement, le calcul et les données des records personnels continuent de fonctionner comme avant.
    if (rcd) { initHosts(); $("c5xPark").appendChild(rcd); }
    if ($("c5xHomeVoice")) opts.appendChild($("c5xHomeVoice"));   // la voix suit le mode de session
    var dc = mk("c5xHomeDetect", "card c5x-hcompact", "<h2>" + hicon("practice") + L("Calibrer la gate ou utiliser un preset", "Calibrate the gate or use a preset") + "</h2>");
    cc.classList.remove("card", "c5x-hcard"); cc.classList.add("c5x-hsub");
    dc.appendChild(cc); dc.appendChild(hs);
    opts.insertAdjacentElement("afterend", dc);
    var sgc = $("signalCard"); if (sgc) dc.insertAdjacentElement("afterend", sgc);   // graphique RSSI : à la suite de la détection
    if ($("c5xSetupSum")) $("c5xSetupSum").classList.add("c5x-horig");   // remplacé par les cartes ci-dessus (gardé pour le calcul de l'état)

    // Démarrer sans récepteur : on montre où se connecter au lieu d'un message en haut de page.
    sets.addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest("#btnStart") && (!homeCon() || rx.nofw)) { e.stopPropagation(); e.preventDefault(); homeNeedRx(); }
    }, true);

    // Sans récepteur, l'accueil s'affiche quand même (l'écran Connecter d'origine reste en place,
    // masqué : la page bascule toute seule sur la préparation à la connexion).
    var conScr = $("scrConnect");
    if (conScr && !conScr.hidden && setup.hidden) { setup.hidden = false; try { hooks.refresh && hooks.refresh(); } catch (e) {} }
    var ct = $("connText");
    if (ct) new MutationObserver(function () { homeRender(); }).observe(ct, { childList: true, characterData: true, subtree: true });
    calibBeta();
    try { calibHelp(); minTip(); } catch (e) {}
    park();   // sensibilité, tour minimum et voix : à leur place sur l'accueil
    homeRender();
    setInterval(homeLive, 1000);
  }
  // Case « Régler à N % de votre meilleur tour » (conseil FPVGate, documentation C5MK : 70 % par défaut, réglable) :
  // le temps de tour minimum suit N % du record de la piste choisie (tous les pilotes) ; sans piste choisie,
  // du record de toutes les séances. Passe par le réglage existant (#minLapIn) : aucun changement de détection.
  var recRaw = null, recKey = null, recBest = null, applying = false;
  function trackRecord() {
    var raw = histRaw();
    var key = raw + "|" + (prefs.track || "");
    if (key === recKey) return recBest;
    recKey = key; recBest = null;
    try {
      var list = JSON.parse(raw || "[]");
      if (Array.isArray(list)) list.forEach(function (x) {
        if (!x || (prefs.track && x.track !== prefs.track)) return;
        (x.pilots || []).forEach(function (p) {
          (window.C5Data ? C5Data.recLaps(x.mode, p) : p.laps || []).forEach(function (l) { if (typeof l === "number" && isFinite(l) && l > 0 && (recBest === null || l < recBest)) recBest = l; });
        });
      });
    } catch (e) {}
    return recBest;
  }
  function pctMin() { var n = +prefs.minLapPct; return n >= 50 && n <= 95 && n % 5 === 0 ? n : 70; }
  function minFrom(best) { return best ? Math.min(60, Math.max(1, Math.round(pctMin() / 100 * best * 10) / 10)) : null; }
  function minTip() {
    var inp = $("minLapIn"), st = inp && inp.closest(".stepper"); if (!st || !st.parentNode) return;
    var lab = $("c5xMin70");
    if (!lab) {
      lab = document.createElement("label"); lab.className = "check"; lab.id = "c5xMin70";
      var opts = [50, 55, 60, 65, 70, 75, 80, 85, 90, 95].map(function (n) { return '<option value="' + n + '">' + n + (L(" %", "%")) + "</option>"; }).join("");
      lab.innerHTML = '<input type="checkbox" id="chkMin70"><span><span id="c5xMinPre"></span><select id="c5xMinPct" aria-label="' + L("Pourcentage du meilleur tour", "Percentage of best lap") + '">' + opts + '</select><span id="c5xMinPost"></span></span>';
      var pc = lab.querySelector("#c5xMinPct");
      pc.addEventListener("click", function (e) { e.stopPropagation(); });
      pc.addEventListener("change", function () { prefs.minLapPct = +this.value; savePrefs(); minTip(); });
      st.insertAdjacentElement("afterend", lab);
      $("chkMin70").addEventListener("change", function () { prefs.minLap70 = !!this.checked; savePrefs(); minTip(); });
      // un réglage fait à la main (− / + / saisie) décoche la case : la valeur choisie par l'utilisateur est respectée
      var off = function () { if (applying) return; if (prefs.minLap70) { prefs.minLap70 = false; savePrefs(); $("chkMin70").checked = false; refreshMin70Label(); } };
      ["minLapMinus", "minLapPlus"].forEach(function (id) { $(id).addEventListener("click", off, true); });
      inp.addEventListener("change", off, true);
    }
    $("chkMin70").checked = !!prefs.minLap70;
    var best = trackRecord(), v = minFrom(best);
    if (prefs.minLap70 && v !== null) {
      var cur = parseFloat(String(inp.value).replace(",", "."));
      if (!(Math.abs(cur - v) < 0.05)) {
        applying = true;
        try { inp.value = window.C5LANG === "en" ? v.toFixed(1) : v.toFixed(1).replace(".", ","); inp.dispatchEvent(new Event("change")); } finally { applying = false; }
      }
    }
    refreshMin70Label(best, v);
  }
  function refreshMin70Label(best, v) {
    var sp = document.querySelector("#c5xMin70 span"); if (!sp) return;
    if (best === undefined) { best = trackRecord(); v = minFrom(best); }
    var f = function (x) { return window.C5LANG === "en" ? x.toFixed(1) : x.toFixed(1).replace(".", ","); };
    $("c5xMinPre").textContent = L("Régler à ", "Set to ");
    var sel = $("c5xMinPct"); if (sel && document.activeElement !== sel) sel.value = String(pctMin());
    $("c5xMinPost").textContent = L(" de votre meilleur tour", " of your best lap") +
      (best ? " (" + f(v) + " s · " + L("record ", "best ") + f(best) + " s)" : " (" + L("aucun record pour l'instant", "no record yet") + ")");
  }
  // Assistant « Calibrer la gate » : conseils FPVGate pour la C5 (gate libre, passages de contrôle, canaux voisins). Texte seul.
  function calibHelp() {
    var top = document.querySelector("#calib .calib-top"); if (!top || $("c5xCalHelp")) return;
    var d = document.createElement("div"); d.id = "c5xCalHelp";
    d.innerHTML =
      '<p class="muted c5x-calnote">' + L("Conseils FPVGate pour la C5 : garde la gate libre (aucun autre quad allumé à proximité) pendant les mesures. Après la calibration, fais au moins 3 passages de contrôle par pilote, à puissance de course, puis une manche d'essai : chaque passage doit compter une seule fois.",
        "FPVGate tips for the C5: keep the gate clear (no other quad powered on nearby) during the measurements. After calibrating, fly at least 3 check passes per pilot at race power, then a short test heat: each pass must count exactly once.") + "</p>" +
      '<details class="c5x-caldet"><summary>' + L("Plusieurs pilotes : vérifier les canaux voisins", "Several pilots: check neighbouring channels") + "</summary><p class=\"muted c5x-calnote\">" +
      L("Allume un seul quad à la fois et vérifie sur le graphique RSSI que seule la ligne de ce pilote monte. Si le canal voisin monte presque aussi haut que le passage d'un pilote plus faible, choisis des canaux plus espacés (par exemple IMD6, un jeu de canaux conçu pour limiter les interférences) ou baisse la puissance du VTX en pit.",
        "Power one quad at a time and check on the RSSI graph that only that pilot's line rises. If a neighbouring channel rises almost as high as a weaker pilot's pass, pick channels that are further apart (for example IMD6, a channel set designed to limit interference) or lower the VTX pit power.") + "</p></details>";
    // après la note « bêta » si elle est déjà là
    var after = top.nextElementSibling && top.nextElementSibling.classList.contains("c5x-calnote") ? top.nextElementSibling : top;
    after.insertAdjacentElement("afterend", d);
  }
  // Calibrage de la gate : fonction bêta (badge sur la carte de l'accueil et sur l'assistant, courte mention dans l'assistant). Le fonctionnement ne change pas.
  function calibBeta() {
    var badge = '<span class="c5x-beta">' + L("BÊTA", "BETA") + "</span>";
    var b = document.querySelector("#c5xHcHead .c5x-htx b");
    if (b && !b.querySelector(".c5x-beta")) b.insertAdjacentHTML("beforeend", badge);
    var top = document.querySelector("#calib .calib-top"), t = top && top.querySelector("b");
    if (t && !t.querySelector(".c5x-beta")) {
      t.insertAdjacentHTML("beforeend", badge);
      var n = document.createElement("p"); n.className = "muted c5x-calnote";
      n.textContent = L("Fonction bêta : encore en cours de développement, elle peut évoluer.", "Beta feature: still in development, it may change.");
      top.insertAdjacentElement("afterend", n);
    }
  }
  // Calibration de la gate : même chemin depuis la liste « Gate » et depuis « Calibrer la gate ». Jamais silencieux :
  // si elle ne peut pas démarrer, un message dit pourquoi (récepteur absent ou sans firmware, séance en cours, recherche du drone).
  function calibrateGo() {
    if (!homeCon() || rx.nofw) { homeNeedRx(); return; }
    var why = hooks.calibBlock ? hooks.calibBlock() : null;
    if (why === "run") { toast(L("Arrête la séance en cours avant de calibrer la gate.", "Stop the running session before calibrating the gate."), 3200); return; }
    if (why === "scan") { toast(L("Recherche du drone en cours : attends la fin, puis recommence.", "Finding your quad: wait for it to finish, then try again."), 3200); return; }
    if (hooks.calibrate) hooks.calibrate();
  }
  function homeNeedRx() {
    var c = $("c5xRxCard"); if (!c) return;
    c.scrollIntoView({ block: "start", behavior: "smooth" });
    c.classList.remove("c5x-hflash"); void c.offsetWidth; c.classList.add("c5x-hflash");
    toast(rx.nofw ? L("Installe d'abord le firmware du récepteur", "Install the receiver firmware first") : L("Connecte d'abord le récepteur", "Connect the receiver first"), 2400);
  }
  // Réception en cours : le niveau mesuré bouge (lectures qui arrivent). Rien d'inventé.
  function homeLive() {
    if (!home.built) return;
    var con = homeCon(), s = null;
    try { s = con && hooks.sig ? hooks.sig() : null; } catch (e) {}
    var v = s && s[0] && isFinite(s[0].above) ? s[0].above : null;
    if (v !== null && v !== home.sig) { home.sig = v; home.sigAt = Date.now(); }
    homeRxRender();
  }
  function homeRender() {
    if (!home.built || home.pend) return;
    home.pend = true;
    Promise.resolve().then(function () { home.pend = false; homeRenderNow(); });
  }
  function homeRxRender() {
    var con = homeCon(), ble = linkKind() === "ble";
    document.body.classList.toggle("c5x-con", con);
    var st = $("c5xRxState"), sub = $("c5xRxSub"), body = $("c5xRxBody");
    if (!st) return;
    var recv = con && Date.now() - home.sigAt < 2500, nofw = con && rx.nofw && !rx.rebooting;
    document.body.classList.toggle("c5x-nofw", nofw);
    // 1.0 RC : état du lien lisible d'un coup d'œil (USB, Bluetooth, recherche, reconnexion, coupé, erreur).
    var bs = ble && !con ? bleSt() : null, bk = bs && bs.state || "";
    var mute = con && !nofw && home.sigAt > 0 && Date.now() - home.sigAt > 10000;   // liaison ouverte mais muette
    var ttl = nofw ? L("Firmware absent", "No firmware") : con ? (mute ? L("Liaison muette", "No readings") : L("Connecté", "Connected"))
      : bk === "scan" ? L("Recherche Bluetooth…", "Searching (Bluetooth)…") : bk === "connecting" ? L("Connexion…", "Connecting…")
      : bk === "reconnecting" ? L("Reconnexion…", "Reconnecting…") : bk === "btoff" ? L("Bluetooth désactivé", "Bluetooth off")
      : bk === "error" ? L("Erreur Bluetooth", "Bluetooth error") : bk === "lost" ? L("Boîtier introuvable", "Box not found") : L("Non connecté", "Not connected");
    var busy = bk === "scan" || bk === "connecting" || bk === "reconnecting";
    var hs = '<i class="c5x-hdot' + (nofw || mute || busy ? " idle" : con ? (recv ? " ok" : " idle") : " off") + '"></i>' + ttl;
    if (st.innerHTML !== hs) st.innerHTML = hs;
    var box = ble ? linkBox() : null;
    var parts = [L("Récepteur C5", "C5 receiver"), ble ? "Bluetooth" + (box && box.name ? " · " + box.name : "") : L("câble USB", "USB cable")];
    if (rx.rebooting) parts.push(L("redémarrage de la carte…", "restarting the board…"));
    else if (nofw) parts.push(L("carte détectée, le firmware ne répond pas", "board found, the firmware isn't answering"));
    else if (mute) parts.push(L("plus de mesures depuis ", "no readings for ") + Math.round((Date.now() - home.sigAt) / 1000) + L(" s : la C5 est-elle allumée ?", " s: is the C5 on?"));
    else if (con) parts.push(recv ? L("réception en cours", "receiving") : L("en attente de mesures", "waiting for readings"));
    else if (bk === "reconnecting") parts.push(L("essai ", "attempt ") + (bs.attempt || 1) + (bs.nextInMs > 900 ? L(", suivant dans ", ", next in ") + Math.ceil(bs.nextInMs / 1000) + " s" : ""));
    else if (bk === "btoff") parts.push(L("active le Bluetooth du téléphone", "turn on the phone's Bluetooth"));
    else if ((bk === "error" || bk === "lost") && bs.msg) parts.push(bs.msg);
    var t = parts.join(" · ");
    if (sub.textContent !== t) sub.textContent = t;
    var h = "";
    if (nofw) {
      h = '<div class="c5x-hnofw"><p>' + L("Le téléphone voit la carte, mais aucun firmware FPVGate ne lui répond. C'est normal avec une carte neuve : installez le firmware depuis l'appli, avec le même câble.",
          "The phone sees the board, but no FPVGate firmware answers. That's normal with a new board: install the firmware from the app, with the same cable.") + "</p>" +
        '<button class="primary" id="c5xNoFwInstall">' + L("Installer le firmware", "Install the firmware") + "</button>" +
        '<button id="c5xNoFwReboot">' + L("Redémarrer la carte", "Restart the board") + "</button>" +
        '<p class="muted" style="font-size:13px">' + L("Vous venez d'installer le firmware ou de maintenir BOOT ? La carte est peut-être restée en mode installation : redémarrez-la.",
          "Just installed the firmware or held BOOT? The board may still be in install mode: restart it.") + "</p>" +
        '<button class="ghost" id="c5xNoFwHow">' + L("Comment faire ?", "How?") + "</button></div>";
    } else if (bk === "reconnecting" || bk === "lost" || bk === "error") {
      h = '<div class="c5x-hchips"><button class="ghost" id="c5xBleRetry" style="width:100%">' + L("Rechercher le boîtier maintenant", "Search for the box now") + "</button></div>";
    } else if (con) {
      var f = fwStatus(), a = ant.state;
      var chips = [];
      if (f) chips.push('<span class="c5x-hchip' + (f.state === "new" || f.state === "mod-new" ? " warn" : "") + '">' + esc(fwText(f)) + "</span>");
      if (a === "int" || a === "ext") chips.push('<span class="c5x-hchip">' + (a === "ext" ? L("Antenne externe", "External antenna") : L("Antenne intégrée", "Built-in antenna")) + "</span>");
      h = chips.length ? '<div class="c5x-hchips">' + chips.join("") + "</div>" : "";
    }
    if (body.innerHTML !== h) {
      body.innerHTML = h;
      if ($("c5xNoFwInstall")) {
        $("c5xNoFwInstall").onclick = fwInstall;
        $("c5xNoFwReboot").onclick = function () { fwReboot(true); };
        $("c5xNoFwHow").onclick = function () { if (window.C5Tuto && C5Tuto.fwGuide) C5Tuto.fwGuide(false); };
      }
      if ($("c5xBleRetry")) $("c5xBleRetry").onclick = function () { try { N.bleRetryNow(); } catch (e) {} toast(L("Recherche du boîtier…", "Searching for the box…"), 1800); };
    }
  }
  function homeRenderNow() {
    homeRxRender();
    try { minTip(); } catch (e) {}
    var s = summary(); if (!s) return;
    // Pilotes
    var cols = colors || ["#3987e5", "#d95926", "#199e70", "#c98500"];
    var multi = s.pilots.length > 1;
    if (selPilot > s.pilots.length - 1) selPilot = Math.max(0, s.pilots.length - 1);
    if (delPilot > s.pilots.length - 1) delPilot = -1;
    var trash = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>';
    var pencil = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/></svg>';
    if (editPilot > s.pilots.length - 1) editPilot = -1;
    var chips = s.pilots.map(function (p, i) {
      var dot = '<i style="background:' + esc(i === 0 ? pilotOneColor() : cols[i] || cols[0]) + '"></i>';
      if (delPilot === i) {
        return '<div class="c5x-hpr conf" role="alertdialog" aria-label="' + L("Confirmer la suppression", "Confirm deletion") + '">' +
          '<span class="c5x-hpt">' + dot + "<span>" + L("Supprimer ", "Delete ") + "<b>" + esc(p.name) + "</b> ?<small>" +
          L("Son historique et ses records sont conservés.", "Their history and records are kept.") + "</small></span></span>" +
          '<span class="c5x-hpb"><button class="ghost" data-pcancel="' + i + '">' + L("Annuler", "Cancel") + '</button>' +
          '<button class="c5x-danger" data-pconfirm="' + i + '">' + L("Supprimer", "Delete") + "</button></span></div>";
      }
      if (editPilot === i) {
        return '<div class="c5x-hpr edit">' + dot + '<input type="text" id="c5xHpEdit" class="c5x-hpin" maxlength="16" autocomplete="off" value="' + esc(p.name) + '" aria-label="' + L("Nom du pilote", "Pilot name") + '">' +
          '<span class="c5x-hpb"><button class="ghost" data-pedcancel="' + i + '">' + L("Annuler", "Cancel") + '</button><button class="c5x-ok" data-pok="' + i + '">OK</button></span></div>';
      }
      return '<div class="c5x-hpr' + (multi && i === selPilot ? " on" : "") + '">' +
        '<button class="c5x-hpsel" data-psel="' + i + '"' + (multi ? ' aria-pressed="' + (i === selPilot) + '"' : "") + ' title="' + L("Toucher le pilote sélectionné pour renommer", "Tap the selected pilot to rename") + '">' + dot +
        '<span class="c5x-hpn">' + esc(p.name) + '</span><span class="c5x-hpc">' + esc(p.ch) + "</span></button>" +
        '<button class="ghost c5x-hped" data-pedit="' + i + '" aria-label="' + L("Renommer le pilote ", "Rename pilot ") + esc(p.name) + '" title="' + L("Renommer", "Rename") + '">' + pencil + "</button>" +
        (multi ? '<button class="ghost c5x-hpdel" data-pdel="' + i + '" aria-label="' + L("Supprimer le pilote ", "Delete pilot ") + esc(p.name) + '" title="' + L("Supprimer", "Delete") + '">' + trash + "</button>" : "") + "</div>";
    }).join("");
    // Pendant la saisie d'un nom, la liste n'est pas redessinée par la mise à jour périodique (le texte tapé serait perdu).
    if ((editPilot < 0 || forceChips) && $("c5xHpChips").innerHTML !== chips) {
      var wasEdit = !!$("c5xHpEdit");
      $("c5xHpChips").innerHTML = chips;
      if (editPilot >= 0 && !wasEdit && $("c5xHpEdit")) { var ei2 = $("c5xHpEdit"); ei2.focus(); ei2.select(); }
    }
    forceChips = false;
    var fl = ((registry() || []).filter(function (r) { return r.id && s.pilots.map(function (p) { return p.id; }).indexOf(r.id) < 0; }));
    var pk = "";
    if (addOpen && fl.length && !($("btnAddPilot") && $("btnAddPilot").hidden)) {
      var cnt = regCounts(), gen = L("Pilote ", "Pilot ") + (s.pilots.length + 1);
      pk = '<div class="c5x-hpick"><b>' + L("Ajouter un pilote", "Add a pilot") + "</b><small>" + L("Choisis une fiche déjà enregistrée, ou crée un pilote avec un nom générique (à renommer ensuite).", "Pick a saved record, or create a pilot with a generic name (rename it afterwards).") + "</small>" +
        fl.map(function (r) { var n = (cnt[r.id] || { n: 0 }).n; return '<button class="c5x-hpf" data-pfiche="' + esc(r.id) + '"><span>' + esc(r.name) + '</span><span class="c5x-hpc">' + n + " session" + (n > 1 ? "s" : "") + "</span></button>"; }).join("") +
        '<button class="c5x-hpf new" data-pnew="1">' + hicon("plus") + "<span>" + L("Nouveau pilote : ", "New pilot: ") + esc(gen) + '</span></button><button class="ghost" data-pclose="1">' + L("Annuler", "Cancel") + "</button></div>";
    } else if (addOpen) addOpen = false;
    if ($("c5xHpPick").innerHTML !== pk) $("c5xHpPick").innerHTML = pk;
    $("c5xHpSub").textContent = s.pilots.length + " / 4 · " + L("volent ensemble, chacun sur son canal", "flying together, each on their channel");
    var add = $("btnAddPilot");
    $("c5xHpAdd").hidden = !add || add.hidden;
    // Calibration : seulement ce que l'appli sait (seuils appliqués, modèle de gate).
    var q = null; try { q = hooks.quick ? hooks.quick() : null; } catch (e) {}
    var th = s.thresholds && s.thresholds[0], sens = (window.C5LANG === "en" ? SENS_EN : SENS_FR)[s.sens] || s.sens, ct;
    if (s.sens === "auto") ct = L("Sensibilité Auto : seuils ajustés en vol", "Auto sensitivity: thresholds adjusted in flight");
    else if (s.custom && th) ct = L("Seuils perso · entrée ", "Custom thresholds · entry ") + nb1(th.enterDb) + " / " + L("sortie ", "exit ") + nb1(th.exitDb) + " dB" +
      (q && q.gate ? " · " + gateName(q.gate) : "");
    else ct = L("Non calibrée · préréglage ", "Not calibrated · preset ") + sens + (th ? " (" + nb1(th.enterDb) + " / " + nb1(th.exitDb) + " dB)" : "");
    if (!homeCon()) ct += L(" · récepteur requis", " · receiver needed");
    // Sensibilité ou seuils de la gate (même règle que le chrono : seuils perso sauf en Auto).
    var gateTh = !!(s.custom && s.sens !== "auto" && th);
    $("c5xHsPreset").hidden = gateTh;
    $("c5xHsGate").hidden = !gateTh;
    if (gateTh) {
      var same = s.thresholds.every(function (x) { return x.enterDb === th.enterDb && x.exitDb === th.exitDb; });
      $("c5xHsGateName").textContent = q && q.gate ? L("Gate « ", "Gate “") + gateName(q.gate) + L(" »", "”") : L("Seuils perso (calibration)", "Custom thresholds (calibration)");
      $("c5xHsGateVal").textContent = same
        ? L("entrée ", "entry ") + nb1(th.enterDb) + " dB · " + L("sortie ", "exit ") + nb1(th.exitDb) + " dB"
        : s.pilots.map(function (p, i) { var x = s.thresholds[i]; return p.name + " : " + nb1(x.enterDb) + " / " + nb1(x.exitDb) + " dB"; }).join(" · ");
    }
    $("c5xHcSub").textContent = ct;
    // Mode et format
    var race = s.mode !== "practice";
    [].forEach.call($("c5xHmSess").children, function (b) { b.classList.toggle("on", (b.dataset.v === "race") === race); });
    [].forEach.call($("c5xHmFmt").children, function (b) { b.classList.toggle("on", b.dataset.v === s.mode); });
    $("c5xHmFmtBox").hidden = !race;
    if (race && RACE_FMTS.indexOf(s.mode) >= 0 && prefs.lastRaceMode !== s.mode) { prefs.lastRaceMode = s.mode; savePrefs(); }
    var lt = $("c5xHomeLT");
    if (lt) lt.hidden = !lt.querySelector(".c5x-hbox:not([hidden])");
  }

  // ---- crochets appelés par le script du chronomètre ----------------------------------------
  var colors = null, hooks = {};
  // ---- Calibration : « le bon côté du drone » (1.1.1) ------------------------------------------------
  // Un drone émet souvent plus d'un côté (antenne du VTX). Avant la calibration : animation vue de dessus
  // (le drone pivote sur le yaw, le lobe d'émission tourne avec lui, la courbe du signal monte quand le côté
  // fort regarde le centre de la gate) + lecture en direct du vrai signal avec le maximum atteint.
  // Purement explicatif : ne touche ni aux mesures ni aux seuils.
  var yaw = { raf: 0, hist: [], t0: 0, peak: null, low: null };
  function yawHtml() {
    var q = '<g stroke="var(--soft)" stroke-width="4" stroke-linecap="round"><line x1="-15" y1="-15" x2="15" y2="15"/><line x1="15" y1="-15" x2="-15" y2="15"/></g>' +
      [[-15, -15], [15, -15], [15, 15], [-15, 15]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="9" fill="none" stroke="var(--muted)" stroke-width="1.5" opacity=".8"/>'; }).join("") +
      '<rect x="-7" y="-10" width="14" height="20" rx="3" fill="var(--panel2)" stroke="var(--text)" stroke-width="1.5"/>' +
      '<path d="M0 -10 V-22" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/><circle cx="0" cy="-24" r="3.5" fill="var(--accent)"/>';
    return '<div class="card c5x-yaw" id="c5xYaw">' +
      '<h2 style="margin:0 0 6px;color:var(--text)">' + L("Le bon côté du drone", "The right side of the quad") + "</h2>" +
      '<p style="margin:0">' + L("Un drone émet rarement autant de tous les côtés : un côté, souvent celui de l'antenne du VTX, donne plus de signal. Fais pivoter ton drone sur lui-même (yaw) devant la gate et repère quand le signal est le plus fort. Pour les 4 coins, tourne ce côté vers le centre de la gate.",
        "A quad rarely transmits equally on every side: one side, often the VTX antenna side, gives more signal. Spin your quad on itself (yaw) in front of the gate and spot where the signal is strongest. For the 4 corners, turn that side towards the centre of the gate.") + "</p>" +
      '<div class="c5x-yawrow">' +
      '<svg class="c5x-yawsc" viewBox="0 0 150 160" aria-hidden="true">' +
      '<line x1="20" y1="18" x2="130" y2="18" stroke="var(--line2)" stroke-width="8" stroke-linecap="round"/>' +
      '<circle cx="75" cy="18" r="6" fill="var(--accent-fill)" stroke="var(--text)" stroke-width="1.5"/>' +
      '<text x="75" y="40" text-anchor="middle" font-size="10" fill="var(--muted)">' + L("centre de la gate", "gate centre") + "</text>" +
      '<line x1="75" y1="46" x2="75" y2="66" stroke="var(--line2)" stroke-width="1.5" stroke-dasharray="3 4"/>' +
      '<g transform="translate(75 101)"><g id="c5xYawQ">' +
      '<path d="M0 -12 C-24 -26 -20 -52 0 -56 C20 -52 24 -26 0 -12Z" fill="var(--accent)" opacity=".3"/>' + q + "</g></g></svg>" +
      '<svg class="c5x-yawgr" viewBox="0 0 200 120" aria-hidden="true">' +
      '<line x1="0" y1="22" x2="200" y2="22" stroke="var(--ok)" stroke-width="1" stroke-dasharray="4 4" opacity=".7"/>' +
      '<text x="4" y="16" font-size="10" fill="var(--ok)">' + L("côté fort vers le centre", "strong side to centre") + "</text>" +
      '<text x="4" y="114" font-size="10" fill="var(--muted)">' + L("côté faible", "weak side") + "</text>" +
      '<polyline id="c5xYawLine" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" points=""/>' +
      '<circle id="c5xYawDot" r="4.5" fill="var(--accent)" cx="196" cy="60"/></svg></div>' +
      '<p class="c5x-yawst" id="c5xYawSt">&nbsp;</p>' +
      '<div class="c5x-yawlive"><span id="c5xYawLive">' + L("Ton drone : en attente du signal…", "Your quad: waiting for signal…") + '</span>' +
      '<button class="ghost" id="c5xYawReset">' + L("Remettre à zéro", "Reset") + "</button></div></div>";
  }
  function yawSignal(deg) { var r = deg * Math.PI / 180; return 0.5 + 0.5 * Math.cos(r); }   // 1 = côté fort vers le centre
  function yawStart() {
    cancelAnimationFrame(yaw.raf); yaw.hist = []; yaw.t0 = 0; yaw.peak = null; yaw.low = null;
    var rb = $("c5xYawReset"); if (rb) rb.onclick = function () { yaw.peak = null; yaw.low = null; yawLive(yaw.last); };
    var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    var PERIOD = reduce ? 14000 : 7000, lastS = -1;
    function frame(t) {
      var q = $("c5xYawQ"); if (!q) return;                 // écran quitté : arrêt
      if (!yaw.t0) yaw.t0 = t;
      var ph = ((t - yaw.t0) % PERIOD) / PERIOD;
      // pivote, ralentit quand le côté fort passe face au centre (pour qu'on le voie)
      var deg = 360 * (ph - Math.sin(2 * Math.PI * ph) / (2 * Math.PI) * 0.55);
      q.setAttribute("transform", "rotate(" + deg.toFixed(1) + ")");
      var v = yawSignal(deg) + (Math.sin(t / 97) + Math.sin(t / 41)) * 0.018;
      yaw.hist.push(v); if (yaw.hist.length > 100) yaw.hist.shift();
      var pts = yaw.hist.map(function (x, i) { return (196 - (yaw.hist.length - 1 - i) * 1.96).toFixed(1) + "," + (100 - x * 78).toFixed(1); }).join(" ");
      $("c5xYawLine").setAttribute("points", pts);
      $("c5xYawDot").setAttribute("cy", (100 - v * 78).toFixed(1));
      var st = yawSignal(deg) > 0.85 ? 2 : yawSignal(deg) < 0.3 ? 0 : 1;
      if (st !== lastS) {
        lastS = st;
        var e = $("c5xYawSt");
        e.className = "c5x-yawst" + (st === 2 ? " ok" : "");
        e.textContent = st === 2 ? L("✓ Côté fort vers le centre : signal au plus haut", "✓ Strong side to the centre: highest signal")
          : st === 0 ? L("Côté faible vers le centre : le signal baisse", "Weak side to the centre: the signal drops")
          : L("Le drone pivote…", "The quad turns…");
      }
      yaw.raf = requestAnimationFrame(frame);
    }
    yaw.raf = requestAnimationFrame(frame);
  }
  // Vrai signal du pilote (médiane récente, dBm) : valeur et meilleur niveau atteint.
  function yawLive(db) {
    yaw.last = db;
    var e = $("c5xYawLive"); if (!e) return;
    if (!Number.isFinite(db)) { e.textContent = L("Ton drone : aucune lecture, vérifie le canal du pilote", "Your quad: no reading, check the pilot's channel"); return; }
    if (yaw.peak === null || db > yaw.peak) yaw.peak = db;
    if (yaw.low === null || db < yaw.low) yaw.low = db;
    // « côté fort » seulement après un tour où le signal a vraiment varié (≥ 3 dB), sinon le premier
    // relevé serait pris pour le maximum.
    var turned = yaw.peak - yaw.low >= 3;
    var f = function (x) { var t = x.toFixed(1); return window.C5LANG === "en" ? t : t.replace(".", ","); };
    var gap = yaw.peak - db;
    e.innerHTML = L("Ton drone : ", "Your quad: ") + "<b>" + f(db) + " dB</b> · " + L("meilleur ", "best ") + f(yaw.peak) + " dB" +
      (!turned ? ' <span class="c5x-yawhint">' + L("Tourne le drone sur lui-même", "Spin the quad on itself") + "</span>"
        : gap <= 1.5 ? ' <span class="c5x-yawok">' + L("← côté fort", "← strong side") + "</span>" : "");
  }

  window.C5X = {
    yawDemo: { html: yawHtml, start: yawStart, live: yawLive },
    useColors: function (arr) { colors = arr; arr[0] = pilotOneColor(); },
    hooks: function (h) { hooks = h || {}; },
    say: function (t, ms) { toast(t, ms || 3000); },
    linkQuality: linkQuality,
    linkToast: function () { var q = linkQuality(); if (q) toast(q.text, 3500); },
    goAntenna: function () {   // niveau de réception de l'en-tête : mène au choix de l'antenne (Réglages › Matériel et firmware)
      if (hooks.isRunning && hooks.isRunning()) { toast(L("Arrête la séance pour changer d'antenne.", "Stop the session to change the antenna."), 2800); return; }
      openCat("hw", "c5xAntSec");
    },   // message visible (utilisé quand la calibration ne peut pas démarrer)
    nextGateName: function () {   // nom proposé à la fin d'une calibration : « Gate 1 », « Gate 2 »… (jamais un nom déjà pris)
      var used = {}; gates().forEach(function (g) { used[g.name.trim().toLowerCase()] = 1; });
      var n = gates().length + 1; while (used["gate " + n]) n++;
      return "Gate " + n;
    },
    algoState: function () { return hooks.algoState ? hooks.algoState() : null; },   // lecture seule (tests)
    sessionEnded: sessionEnded,
    droneOptions: droneOptions, droneName: droneName, openDrones: openDrones,
    gates: gates, saveGate: saveGate, gateName: gateName,
    refreshRecord: function () { renderRecord(); },
    syncQuick: function () { syncQuick(); renderSetupSum(); thrRender(); syncRegistry(); homeRender(); },
    // Bouton Retour d'Android : ferme d'abord nos écrans. Renvoie true si traité.
    back: function () {
      if ($("c5xPatch")) { var px = $("c5xPatchX"); if (px) px.click(); else updPatchClose(); return true; }   // fenêtre de patch note
      if ($("c5xFwNew")) { $("c5xFwNew").remove(); return true; }   // fenêtre « nouveau firmware »
      if (window.C5Tuto && C5Tuto.back()) return true;   // tutoriel / aide / proposition
      if (closeSheet()) return true;
      if (window.C5Flash && C5Flash.isOpen()) { C5Flash.close(); return true; }
      var c = document.getElementById("calib");
      if (c && !c.hidden) { var b = document.getElementById("calCancel"); if (b) b.click(); return true; }
      if (!$("c5xPrefs").hidden && backToHub()) return true;
      if (closePanels()) return true;
      if (hooks.isRunning && hooks.isRunning()) {   // séance en cours : deux Retour fermaient l'appli (AN-26)
        toast(L("Session en cours : garde le doigt sur « Maintenir pour arrêter » pour la terminer.", "Session running: keep your finger on “Hold to stop” to end it."), 3500);
        return true;
      }
      return false;
    },
    lang: function () { return prefs.voiceLang; },
    pref: function (k) { return prefs[k]; },
    live: { save: liveSave, clear: liveClear },
    backupEvent: backupEvent,
    updateEvent: updateEvent,
    rxBegin: rxBegin, rxEnd: rxEnd, rxTick: rxTick,
    get rxLive() { return rxA; },
    toast: toast,
    sessionContext: sessionContext,
    setupView: function () { return setupView(); },
    openSettings: function (cat) { openCat(cat || null); },
    keyChanged: function () { keyRender(); },
    hooksRef: function () { return hooks; },
    antState: function () { return ant.state; },
    fwMissing: function () { return !!(homeCon() && rx.nofw); },
    fwInstall: function () { fwInstall(); },
    rebootDone: function (j) { rebootDone(j); },
    // Tutoriel guidé (c5-tuto.js) : états réels de l'appli, en lecture seule.
    tutoCtx: function () {
      var s = summary() || { pilots: [], thresholds: [] }, q = null;
      try { q = hooks.quick ? hooks.quick() : null; } catch (e) {}
      var th = s.thresholds && s.thresholds[0], gateTh = !!(s.custom && s.sens !== "auto" && th);
      var dflt = function (p) { return /^(pilote|pilot)\s*\d*$/i.test(String(p.name || "").trim()); };
      return {
        con: homeCon(), ble: linkKind() === "ble", fwMissing: !!(homeCon() && rx.nofw),
        pilots: s.pilots.map(function (p) { return { name: p.name, ch: p.ch }; }),
        defaultPilots: s.pilots.length === 1 && dflt(s.pilots[0]), allDefault: s.pilots.length > 0 && s.pilots.every(dflt),
        gateTh: gateTh, gateName: gateTh && q && q.gate ? gateName(q.gate) : "", enter: th ? th.enterDb : null, exit: th ? th.exitDb : null,
        sens: s.sens, sensLabel: (window.C5LANG === "en" ? SENS_EN : SENS_FR)[s.sens] || s.sens || "",
        mode: s.mode || "practice", fmtVisible: !!($("c5xHmFmtBox") && !$("c5xHmFmtBox").hidden),
        sessions: history().length, running: !!(hooks.isRunning && hooks.isRunning()),
      };
    },
  };
})();
