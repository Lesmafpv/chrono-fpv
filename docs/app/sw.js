/* Chrono FPV version web : cache hors ligne. Changer VERSION à chaque mise à jour des fichiers. */
var VERSION = "web-1.0-rc1-1";
var FILES = ["./","./timer.html","./manifest.webmanifest","./c5-web.js","./c5-themes.css","./c5-android-shim.js","./c5-data.js","./c5-backup.js","./c5-rx.js","./c5-coach.js","./c5-update.js","./c5-clock.js","./c5-calib.js","./c5-extras.js","./c5-flash.js","./c5-hud.js","./c5-tuto-content.js","./c5-tuto.js","./c5-voice.js","./c5-i18n.js","./icons/icon-192.png","./icons/icon-512.png","./boitiers/apercu-2-cartes.png","./boitiers/apercu-waveshare-seule.png","./fonts/LICENSE-archivo.txt","./fonts/LICENSE-barlow-condensed.txt","./fonts/LICENSE-chakra-petch.txt","./fonts/LICENSE-inter.txt","./fonts/LICENSE-orbitron.txt","./fonts/LICENSE-rajdhani.txt","./fonts/LICENSE-share-tech-mono.txt","./fonts/LICENSE-space-grotesk.txt","./fonts/archivo-latin-800-normal.woff2","./fonts/archivo-latin-900-normal.woff2","./fonts/barlow-condensed-latin-600-normal.woff2","./fonts/barlow-condensed-latin-700-normal.woff2","./fonts/chakra-petch-latin-500-normal.woff2","./fonts/chakra-petch-latin-700-normal.woff2","./fonts/inter-latin-400-normal.woff2","./fonts/inter-latin-600-normal.woff2","./fonts/orbitron-latin-700-normal.woff2","./fonts/orbitron-latin-900-normal.woff2","./fonts/rajdhani-latin-600-normal.woff2","./fonts/rajdhani-latin-700-normal.woff2","./fonts/share-tech-mono-latin-400-normal.woff2","./fonts/space-grotesk-latin-500-normal.woff2","./fonts/space-grotesk-latin-700-normal.woff2"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
    var net = fetch(e.request).then(function (r) {
      if (r && r.ok) { var cp = r.clone(); caches.open(VERSION).then(function (c) { c.put(e.request, cp); }); }
      return r;
    }).catch(function () { return hit; });
    return hit || net;
  }));
});
