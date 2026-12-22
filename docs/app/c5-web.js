// Chrono FPV — version web : enregistre le service worker (usage hors ligne), affiche un bandeau
// d'information (fermable) sur ce que la version web ne fait pas, et remplace ce qu'Android fait dans l'appli
// quand le navigateur sait le faire : sauvegardes, fichiers (C5WebN, branché par tools/version_web.py).
(function () {
  "use strict";
  if (window.C5Native) return;            // dans l'APK : ne rien faire
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }
  // Langue de l'appli : ?lang=en|fr dans le lien (page anglaise du site), sinon le choix déjà fait
  // dans l'appli, sinon la langue choisie sur le site de présentation. Ce script est chargé avant c5-i18n.js.
  var wantLang = null;
  try {
    var q = (new URLSearchParams(location.search).get("lang") || "").toLowerCase();
    var pr = {}; try { pr = JSON.parse(localStorage.getItem("c5x.prefs")) || {}; } catch (e) {}
    if (q === "en" || q === "fr") { wantLang = q; pr.uiLang = q; pr.voiceLang = q; localStorage.setItem("c5x.prefs", JSON.stringify(pr)); }
    else if (pr.uiLang === "en" || pr.uiLang === "fr") wantLang = pr.uiLang;
    else {
      var site = localStorage.getItem("chrono-fpv-lang");
      if (site === "en") { wantLang = "en"; pr.uiLang = "en"; pr.voiceLang = "en"; localStorage.setItem("c5x.prefs", JSON.stringify(pr)); }
    }
  } catch (e) {}
  var fr = wantLang ? wantLang === "fr" : /^fr/i.test(navigator.language || "fr");
  // Ce que seule l'appli Android sait faire reste visible mais grisé, et un appui explique pourquoi
  // (Bluetooth, écriture des firmwares, diagnostic USB natif, commandes vocales, musique des autres applis).
  var st = document.createElement("style");
  st.textContent = 'button[data-v="ble"],#c5xFlashOpen,#c5xDiag,#c5xDuck,label:has(#c5vOn){opacity:.5}';
  var SEUL = { c5xFlashOpen: ["La mise à jour des firmwares", "Updating firmwares"], c5xDiag: ["Le diagnostic USB", "USB diagnostics"],
    c5xDuck: ["Baisser la musique des autres applis", "Lowering other apps' music"] };
  function seul(id) {
    say(id === "c5vOn" ? (fr ? "Les commandes vocales ne sont pas disponibles dans la version web. Installe l'appli Android pour les utiliser." : "Voice commands are not available in the web version. Install the Android app to use them.")
      : fr ? SEUL[id][0] + " n'est possible que dans l'appli Android." : SEUL[id][1] + " is only possible in the Android app.");
  }
  document.head.appendChild(st);
  function say(msg) {
    var t = document.getElementById("c5WebBt"); if (t) t.remove();
    t = document.createElement("div"); t.id = "c5WebBt"; t.setAttribute("role", "status"); t.textContent = msg;
    t.style.cssText = "position:fixed;left:12px;right:12px;top:12px;z-index:100000;background:#1b1f27;color:#e8eaee;border:1px solid #3a4150;border-radius:10px;padding:10px 12px;font:13px/1.4 system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.5)";
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 6000);
  }
  window.addEventListener("load", function () { if (window.C5Flash) C5Flash.open = function () { seul("c5xFlashOpen"); }; });
  document.addEventListener("click", function (e) {
    if (!e.target.closest) return;
    var s = e.target.closest("#c5xFlashOpen,#c5xDiag,#c5xDuck"), lb = !s && e.target.closest("label");
    if (!s && lb && lb.querySelector("#c5vOn")) s = lb.querySelector("#c5vOn");
    if (s) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); seul(s.id); return; }
    var b = e.target.closest('button[data-v="ble"]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    say(fr ? "Le Bluetooth n'est pas pris en charge dans la version web. Utilise le câble USB, ou installe l'appli Android pour le Bluetooth."
           : "Bluetooth is not supported in the web version. Use the USB cable, or install the Android app for Bluetooth.");
  }, true);

  // ---- fichiers et sauvegardes ----------------------------------------------------------------------
  var BAK = "c5web.bak.", MAX_BAK = 3, mem = {}, picked = "";
  function event(o) { if (window.C5X && C5X.backupEvent) C5X.backupEvent(o); }
  function download(href, name) {
    var a = document.createElement("a"); a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }
  function downloadText(name, text) {
    var u = URL.createObjectURL(new Blob([text], { type: /\.csv$/.test(name) ? "text/csv" : "application/json" }));
    download(u, name); setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  }
  function baks() {   // copies de sécurité, la plus récente d'abord
    var l = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i); if (k.indexOf(BAK) !== 0) continue;
      var v = localStorage.getItem(k), n = v.indexOf("\n"); l.push({ name: k.slice(BAK.length), date: +v.slice(0, n) || 0, size: v.length - n - 1 });
    }
    return l.sort(function (a, b) { return b.date - a.date; });
  }
  window.C5WebN = {
    appVersion: function () { return (window.C5WEB_VERSION || "") + " (web)"; },
    saveFile: downloadText,
    // « Enregistrer sous » du navigateur quand il existe : le fichier est relu et comparé, comme dans l'appli. Sinon, téléchargement.
    backupExport: function (name, text) {
      if (!window.showSaveFilePicker) { downloadText(name, text); say(fr ? "Sauvegarde téléchargée : " + name : "Backup downloaded: " + name); return; }
      window.showSaveFilePicker({ suggestedName: name, types: [{ description: "Chrono FPV", accept: { "application/json": [".json"] } }] }).then(function (h) {
        return h.createWritable().then(function (w) { return w.write(text).then(function () { return w.close(); }); }).then(function () { return h.getFile(); })
          .then(function (f) { return f.text(); }).then(function (t) { event({ t: "saved", ok: t === text, msg: fr ? "le fichier relu ne correspond pas" : "the file read back doesn't match" }); });
      }).catch(function (e) { event(e && e.name === "AbortError" ? { t: "saved", ok: false, cancel: true } : { t: "saved", ok: false, msg: String(e && e.message || e) }); });
    },
    backupShare: function (name, text) {
      var f = null; try { f = new File([text], name, { type: "application/json" }); } catch (e) {}
      if (f && navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: name }).catch(function (e) { if (!e || e.name !== "AbortError") downloadText(name, text); });
      else { downloadText(name, text); say(fr ? "Fichier téléchargé : " + name : "File downloaded: " + name); }
    },
    backupPick: function () {
      var i = document.createElement("input"); i.type = "file"; i.accept = ".json,application/json";
      i.addEventListener("cancel", function () { event({ t: "picked", ok: false, cancel: true }); });
      i.onchange = function () {
        var f = i.files && i.files[0]; if (!f) return;
        f.text().then(function (t) { picked = t; event({ t: "picked", ok: true, size: f.size }); }, function (e) { event({ t: "picked", ok: false, msg: String(e && e.message || e) }); });
      };
      i.click();
    },
    backupTake: function () { var t = picked; picked = ""; return t; },
    // Copie de sécurité dans le navigateur (les 3 dernières). Stockage plein : elle est téléchargée, pour ne jamais s'en passer.
    backupWrite: function (name, text) {
      mem[name] = text;
      for (;;) {
        try { localStorage.setItem(BAK + name, Date.now() + "\n" + text); break; }
        catch (e) {
          var old = baks().filter(function (b) { return b.name !== name; }).pop();
          if (old) { localStorage.removeItem(BAK + old.name); continue; }
          downloadText(name, text); return true;
        }
      }
      baks().slice(MAX_BAK).forEach(function (b) { localStorage.removeItem(BAK + b.name); });
      return localStorage.getItem(BAK + name) !== null;
    },
    backupRead: function (name) {
      var v = null; try { v = localStorage.getItem(BAK + name); } catch (e) {}
      return v === null ? mem[name] || "" : v.slice(v.indexOf("\n") + 1);
    },
    backupList: function () { try { return JSON.stringify(baks()); } catch (e) { return "[]"; } },
    saveBox: function (n) { download("boitiers/" + n + ".zip", n + ".zip"); },
    shareBox: function (n) { download("boitiers/" + n + ".zip", n + ".zip"); },
  };
  var KEY = "c5x.webnote.v1";
  try { if (localStorage.getItem(KEY)) return; } catch (e) {}
  window.addEventListener("load", function () {
    var d = document.createElement("div");
    d.id = "c5WebNote";
    d.setAttribute("role", "note");
    d.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;background:#1b1f27;color:#e8eaee;border:1px solid #3a4150;border-radius:10px;padding:10px 12px;font:13px/1.4 system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.5)";
    var ok = !!(navigator.usb || navigator.serial || navigator.bluetooth);
    d.innerHTML = '<b>' + (fr ? "Version web de Chrono FPV" : "Chrono FPV web version") + '</b><br>' +
      (ok ? (fr ? "Pour relier le récepteur, utilise Chrome (ou Edge) avec un câble USB. Le Bluetooth n'est pas pris en charge ici. Garde l'écran allumé pendant une session. Le Bluetooth, la mise à jour des firmwares et les commandes vocales hors ligne ne sont disponibles que dans l'appli Android."
                   : "To connect the receiver, use Chrome (or Edge) with a USB cable. Bluetooth is not supported here. Keep the screen on during a session. Bluetooth, firmware flashing and offline voice commands are only in the Android app.")
          : (fr ? "Ce navigateur ne permet pas de relier le récepteur (pas d'USB ; le Bluetooth n'est pas pris en charge). Ouvre cette page dans Chrome ou Edge. Le reste du chrono (réglages, pilotes, historique) fonctionne."
                : "This browser cannot connect the receiver (no USB; Bluetooth is not supported). Open this page in Chrome or Edge. The rest of the timer works.")) +
      '<br><button id="c5WebNoteOk" style="margin-top:8px;padding:6px 14px;border-radius:8px;border:0;background:#3b82f6;color:#fff;font:inherit">' + (fr ? "Compris" : "Got it") + '</button>';
    document.body.appendChild(d);
    document.getElementById("c5WebNoteOk").onclick = function () { try { localStorage.setItem(KEY, "1"); } catch (e) {} d.remove(); };
  });
})();
