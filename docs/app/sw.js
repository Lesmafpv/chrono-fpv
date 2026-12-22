/* Chrono FPV version web : cache hors ligne. Fichier écrit par tools/version_web.py (VERSION change avec le contenu). */
var VERSION = "web-1.0-0ba60cdf";
var FILES = ["./","./LICENSE-NOTICE.txt","./boitiers/apercu-2-cartes.png","./boitiers/apercu-waveshare-seule.png","./boitiers/boitier-2-cartes.zip","./boitiers/boitier-waveshare-seule.zip","./c5-android-shim.js","./c5-backup.js","./c5-clock.js","./c5-coach.js","./c5-data.js","./c5-extras.js","./c5-flash.js","./c5-flycal.js","./c5-flyui.js","./c5-hud.js","./c5-i18n.js","./c5-oldwebview.js","./c5-rx.js","./c5-say.js","./c5-themes.css","./c5-tuto-content.js","./c5-tuto.js","./c5-update.js","./c5-voice.js","./c5-web.js","./fonts/LICENSE-archivo.txt","./fonts/LICENSE-barlow-condensed.txt","./fonts/LICENSE-chakra-petch.txt","./fonts/LICENSE-inter.txt","./fonts/LICENSE-orbitron.txt","./fonts/LICENSE-rajdhani.txt","./fonts/LICENSE-share-tech-mono.txt","./fonts/LICENSE-space-grotesk.txt","./fonts/archivo-latin-800-normal.woff2","./fonts/archivo-latin-900-normal.woff2","./fonts/barlow-condensed-latin-600-normal.woff2","./fonts/barlow-condensed-latin-700-normal.woff2","./fonts/chakra-petch-latin-500-normal.woff2","./fonts/chakra-petch-latin-700-normal.woff2","./fonts/inter-latin-400-normal.woff2","./fonts/inter-latin-600-normal.woff2","./fonts/orbitron-latin-700-normal.woff2","./fonts/orbitron-latin-900-normal.woff2","./fonts/rajdhani-latin-600-normal.woff2","./fonts/rajdhani-latin-700-normal.woff2","./fonts/share-tech-mono-latin-400-normal.woff2","./fonts/space-grotesk-latin-500-normal.woff2","./fonts/space-grotesk-latin-700-normal.woff2","./icons/icon-192.png","./icons/icon-512.png","./manifest.webmanifest","./timer.html"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: "reload" }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== VERSION && k.indexOf("web-") === 0; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(function (c) { return c.match(e.request, { ignoreSearch: true }); }).then(function (hit) { return hit || fetch(e.request); }));
});
