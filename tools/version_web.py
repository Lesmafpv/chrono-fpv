#!/usr/bin/env python3
"""Refait la version web (docs/app/) à partir de la page de l'appli (app/src/main/assets/).

    python3 tools/version_web.py            refait docs/app/
    python3 tools/version_web.py --verifier  échoue si docs/app/ n'est pas à jour

Propre à la version web et gardé tel quel : c5-web.js, index.html, manifest.webmanifest, icons/.
Tout le reste est copié depuis l'appli, avec les seules différences écrites ci-dessous (WEB).
Les firmwares ne sont pas copiés : la version web ne les écrit pas.
"""
import hashlib, os, re, shutil, sys, tempfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SRC, DST = os.path.join(ROOT, "app", "src", "main", "assets"), os.path.join(ROOT, "docs", "app")
GARDES = ["c5-web.js", "index.html", "manifest.webmanifest", "icons"]
VERSION = re.search(r'versionName = "([^"]+)"', open(os.path.join(ROOT, "app", "build.gradle.kts"), encoding="utf-8").read()).group(1)

NATIF = "window.C5Native || null;"
WEB = {
    "timer.html": [
        ('<!-- Android app: native USB bridge, see c5-android-shim.js -->\n',
         '<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icons/icon-192.png">\n<link rel="apple-touch-icon" href="icons/icon-192.png">\n'
         '<!-- Android app: native USB bridge, see c5-android-shim.js -->\n<script>window.C5WEB_VERSION = "%s";</script>\n<script src="c5-web.js"></script>\n' % VERSION),
        ('<link rel="canonical" href="https://c5mk.fpvgate.xyz/timer/">\n', '<link rel="canonical" href="https://c5mk.fpvgate.xyz/timer/">\n<meta name="robots" content="noindex">\n'),
    ],
    # sauvegardes et fichiers : C5WebN (c5-web.js) remplace le pont Android
    "c5-extras.js": [
        ("  var N = " + NATIF, "  var N = window.C5Native || window.C5WebN || null;"),
        ("« Enregistrer » ouvre le sélecteur Android : mémoire du téléphone, Google Drive, carte SD… « Envoyer » le partage vers un autre téléphone (Quick Share), un PC, un mail.",
         "« Enregistrer » crée le fichier sur cet appareil. « Envoyer » le partage si le navigateur le permet, sinon le télécharge. Ce fichier se restaure aussi dans l'appli Android."),
        ("“Save” opens the Android picker: phone storage, Google Drive, SD card… “Send” shares it to another phone (Quick Share), a PC, an email.",
         "“Save” creates the file on this device. “Send” shares it if the browser allows it, otherwise downloads it. This file can also be restored in the Android app."),
    ],
    "c5-flyui.js": [("var N = root.C5Native, tr", "var N = root.C5Native || root.C5WebN, tr")],
}
SW = """/* Chrono FPV version web : cache hors ligne. Fichier écrit par tools/version_web.py (VERSION change avec le contenu). */
var VERSION = "%s";
var FILES = [%s];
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
"""


def fichiers(d):
    return sorted(os.path.relpath(os.path.join(r, f), d) for r, _, fs in os.walk(d) for f in fs)


def construire(dst):
    for f in fichiers(SRC):
        if f.split(os.sep)[0] == "firmwares":
            continue
        p = os.path.join(dst, f)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        if f in WEB:
            t = open(os.path.join(SRC, f), encoding="utf-8").read()
            for a, b in WEB[f]:
                if t.count(a) != 1:
                    raise SystemExit("%s : repère trouvé %d fois au lieu d'une : %s" % (f, t.count(a), a[:80]))
                t = t.replace(a, b)
            open(p, "w", encoding="utf-8").write(t)
        else:
            shutil.copyfile(os.path.join(SRC, f), p)
    for g in GARDES:
        s, p = os.path.join(DST, g), os.path.join(dst, g)
        shutil.copytree(s, p) if os.path.isdir(s) else shutil.copyfile(s, p)
    fs = [f for f in fichiers(dst) if f not in ("index.html", "sw.js")]
    h = hashlib.sha256()
    for f in fs:
        h.update(f.encode() + open(os.path.join(dst, f), "rb").read())
    liste = '"./",' + ",".join('"./%s"' % f.replace(os.sep, "/") for f in fs)
    open(os.path.join(dst, "sw.js"), "w", encoding="utf-8").write(SW % ("web-%s-%s" % (VERSION, h.hexdigest()[:8]), liste))


def main():
    with tempfile.TemporaryDirectory() as t:
        n = os.path.join(t, "app")
        construire(n)
        lire = lambda d: {f: open(os.path.join(d, f), "rb").read() for f in fichiers(d)}
        a, b = lire(DST), lire(n)
        ecarts = sorted(f for f in set(a) | set(b) if a.get(f) != b.get(f))
        if "--verifier" in sys.argv:
            print("docs/app à jour (%s)" % VERSION if not ecarts else "docs/app à refaire : " + ", ".join(ecarts))
            sys.exit(1 if ecarts else 0)
        shutil.rmtree(DST)
        shutil.copytree(n, DST)
        print("Version web %s : %d fichiers, %d changés" % (VERSION, len(b), len(ecarts)))


if __name__ == "__main__":
    main()
