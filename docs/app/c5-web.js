// Chrono FPV — version web : enregistre le service worker (usage hors ligne) et affiche
// un bandeau d'information (fermable) sur ce que la version web ne fait pas.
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
  // Le Bluetooth n'est pas pris en charge dans la version web : le choix reste visible mais grisé,
  // et un appui explique pourquoi (le mode USB n'est pas modifié).
  var st = document.createElement("style");
  st.textContent = 'button[data-v="ble"]{opacity:.5}';
  document.head.appendChild(st);
  function say(msg) {
    var t = document.getElementById("c5WebBt"); if (t) t.remove();
    t = document.createElement("div"); t.id = "c5WebBt"; t.setAttribute("role", "status"); t.textContent = msg;
    t.style.cssText = "position:fixed;left:12px;right:12px;top:12px;z-index:100000;background:#1b1f27;color:#e8eaee;border:1px solid #3a4150;border-radius:10px;padding:10px 12px;font:13px/1.4 system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.5)";
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 6000);
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest('button[data-v="ble"]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    say(fr ? "Le Bluetooth n'est pas pris en charge dans la version web. Utilise le câble USB, ou installe l'appli Android pour le Bluetooth."
           : "Bluetooth is not supported in the web version. Use the USB cable, or install the Android app for Bluetooth.");
  }, true);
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
