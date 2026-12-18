// Chrono FPV — version web : enregistre le service worker (usage hors ligne) et affiche
// un bandeau d'information (fermable) sur ce que la version web ne fait pas.
(function () {
  "use strict";
  if (window.C5Native) return;            // dans l'APK : ne rien faire
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }
  var fr = /^fr/i.test(navigator.language || "fr");
  var KEY = "c5x.webnote.v1";
  try { if (localStorage.getItem(KEY)) return; } catch (e) {}
  window.addEventListener("load", function () {
    var d = document.createElement("div");
    d.id = "c5WebNote";
    d.setAttribute("role", "note");
    d.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;background:#1b1f27;color:#e8eaee;border:1px solid #3a4150;border-radius:10px;padding:10px 12px;font:13px/1.4 system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.5)";
    var ok = !!(navigator.usb || navigator.serial || navigator.bluetooth);
    d.innerHTML = '<b>' + (fr ? "Version web de Chrono FPV" : "Chrono FPV web version") + '</b><br>' +
      (ok ? (fr ? "Pour relier le récepteur, utilise Chrome (ou Edge) : câble USB ou Bluetooth. Garde l'écran allumé pendant une session. La mise à jour des firmwares, les commandes vocales hors ligne et la reconnexion Bluetooth automatique ne sont disponibles que dans l'appli Android."
                   : "To connect the receiver, use Chrome (or Edge): USB cable or Bluetooth. Keep the screen on during a session. Firmware flashing, offline voice commands and automatic Bluetooth reconnection are only in the Android app.")
          : (fr ? "Ce navigateur ne permet pas de relier le récepteur (ni USB ni Bluetooth). Ouvre cette page dans Chrome ou Edge. Le reste du chrono (réglages, pilotes, historique) fonctionne."
                : "This browser cannot connect the receiver (no USB or Bluetooth). Open this page in Chrome or Edge. The rest of the timer works.")) +
      '<br><button id="c5WebNoteOk" style="margin-top:8px;padding:6px 14px;border-radius:8px;border:0;background:#3b82f6;color:#fff;font:inherit">' + (fr ? "Compris" : "Got it") + '</button>';
    document.body.appendChild(d);
    document.getElementById("c5WebNoteOk").onclick = function () { try { localStorage.setItem(KEY, "1"); } catch (e) {} d.remove(); };
  });
})();
