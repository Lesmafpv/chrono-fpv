// Chrono FPV (AN-18) : composant « Android System WebView » trop ancien pour la page.
// Écrit en JavaScript ancien exprès : ce fichier doit fonctionner là où le reste de la page ne se charge pas.
// Moins de 80 : la page ne démarre pas (écran d'explication). De 80 à 91 : elle marche avec des défauts d'affichage
// (avertissement, une seule fois par version). À partir de 92, ce fichier ne fait rien.
(function () {
  "use strict";
  if (!window.C5Native || Array.prototype.at) return;   // appli Android seulement ; .at() existe depuis la version 92
  var m = /Chrome\/(\d+)/.exec(navigator.userAgent), v = m ? parseInt(m[1], 10) : 0, dead = v > 0 && v < 80, KEY = "c5x.oldWebView";
  if (v >= 92) return;
  try { if (!dead && localStorage.getItem(KEY) === String(v)) return; } catch (e) {}
  var en = false;
  try { var p0 = localStorage.getItem("c5x.prefs"); en = p0 ? JSON.parse(p0).uiLang === "en" : !/^fr\b/i.test(navigator.language || "fr"); } catch (e) {}
  function L(fr, eng) { return en ? eng : fr; }
  function show() {
    if (document.getElementById("c5oldwv")) return;
    var d = document.createElement("div"), btn = "display:block;width:100%;box-sizing:border-box;margin-top:12px;padding:14px;border-radius:10px;border:1px solid #3a4450;font:700 16px sans-serif;text-align:center;text-decoration:none;";
    d.id = "c5oldwv";
    d.style.cssText = "position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483647;overflow:auto;padding:32px 20px;background:#0a0c0f;color:#e8edf2;font:16px/1.5 sans-serif;";
    d.innerHTML = '<div style="max-width:460px;margin:0 auto"><h1 style="font:800 22px sans-serif;margin:0 0 12px;color:#fff">' +
      (dead ? L("Chrono FPV ne peut pas démarrer", "Chrono FPV can't start") : L("Affichage incomplet sur ce téléphone", "Incomplete display on this phone")) + "</h1><p>" +
      L("L'appli s'affiche grâce à un composant d'Android, « Android System WebView ». Sur ce téléphone, il est trop ancien (version " + (v || "?") + "). ",
        "The app is displayed by an Android component, “Android System WebView”. On this phone it is too old (version " + (v || "?") + "). ") +
      (dead ? L("Il faut au moins la version 80, et la 92 ou plus récente pour un affichage correct.", "It needs at least version 80, and 92 or newer for a correct display.")
        : L("Le chrono fonctionne, mais certaines fenêtres et le graphique peuvent être abîmés. Il faut la version 92 ou plus récente.", "The timer works, but some windows and the graph may look broken. It needs version 92 or newer.")) +
      '</p><p style="margin-top:12px">' + L("Mets-le à jour dans le Play Store, puis ferme et rouvre l'appli. Sur Android 8 et 9, c'est souvent Google Chrome qu'il faut mettre à jour. Tes données restent dans le téléphone.",
        "Update it in the Play Store, then close and reopen the app. On Android 8 and 9, Google Chrome is often the one to update. Your data stays on the phone.") + "</p>" +
      '<a style="' + btn + 'background:#e8edf2;color:#0a0c0f" href="https://play.google.com/store/apps/details?id=com.google.android.webview">' + L("Mettre à jour Android System WebView", "Update Android System WebView") + "</a>" +
      '<a style="' + btn + 'color:#e8edf2" href="https://play.google.com/store/apps/details?id=com.android.chrome">' + L("Mettre à jour Google Chrome", "Update Google Chrome") + "</a>" +
      (dead ? "" : '<button id="c5oldwvGo" style="' + btn + 'background:transparent;color:#e8edf2">' + L("Continuer quand même", "Continue anyway") + "</button>") + "</div>";
    document.body.appendChild(d);
    var go = document.getElementById("c5oldwvGo");
    if (go) go.onclick = function () { try { localStorage.setItem(KEY, String(v)); } catch (e) {} d.parentNode.removeChild(d); };
  }
  if (document.body) show(); else document.addEventListener("DOMContentLoaded", show);
})();
