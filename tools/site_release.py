#!/usr/bin/env python3
"""Met le site (docs/) à jour avec la dernière release GitHub qui contient un APK.

Lancé par .github/workflows/site-release.yml à chaque release publiée, modifiée ou supprimée.
Peut aussi tourner à la main :  python3 tools/site_release.py [--from releases.json]

Ce qu'il écrit :
  - docs/assets/data/releases.json : copie des releases, que versions.js lit si GitHub ne répond pas ;
  - docs/index.html : numéro de version, lien et taille de l'APK écrits dans la page, softwareVersion
    (données lues par Google, qui ne voit pas ce que versions.js va chercher sur GitHub) ;
  - docs/assets/js/en.js : les mêmes textes en anglais (clés t240 et t347).
Il ne touche à rien d'autre. Sans release avec APK, il ne change rien.
"""
import json, os, re, sys, urllib.request

REPO = os.environ.get("GITHUB_REPOSITORY", "Lesmafpv/chrono-fpv")
DL = f"https://github.com/{REPO}/releases/download/"
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs")
NB = " "


def lire(tag):
    """Même ordre que l'appli et versions.js : 1.0-beta < 1.0-beta2 < 1.0-rc1 < 1.0 < 1.1-beta."""
    m = re.match(r"^v?(\d+(?:\.\d+){0,3})(?:[\s._-]*(alpha|beta|rc)[\s._-]*(\d*))?$", str(tag or "").strip().replace("bêta", "beta"), re.I)
    if not m:
        return None
    nums = [int(x) for x in m.group(1).split(".")] + [0] * 4
    e = {"alpha": 1, "beta": 2, "rc": 3}[m.group(2).lower()] if m.group(2) else 4
    n = int(m.group(3) or 1) if m.group(2) else 0
    return (nums[:4], e, n)


def nom(tag, en=False):
    p = lire(tag)
    if not p:
        return str(tag)
    _, e, n = p
    v = re.match(r"^v?(\d+(?:\.\d+){0,3})", str(tag).strip()).group(1)   # écrit comme dans le tag : 1.0, 1.1.2
    if e == 4:
        return v
    return v + NB + {1: "alpha", 2: "beta" if en else "bêta", 3: "RC"}[e] + (NB + str(n) if n > 1 else "")


def apk(r):
    for a in r.get("assets") or []:
        url = a.get("browser_download_url") or a.get("url") or ""
        if a.get("name", "").lower().endswith(".apk") and url.startswith(DL):
            return {"name": a["name"], "size": int(a.get("size") or 0), "url": url}
    return None


def releases():
    if len(sys.argv) > 2 and sys.argv[1] == "--from":
        return json.load(open(sys.argv[2], encoding="utf-8"))
    req = urllib.request.Request(f"https://api.github.com/repos/{REPO}/releases?per_page=30",
                                 headers={"Accept": "application/vnd.github+json", "User-Agent": "chrono-fpv-site"})
    tok = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if tok:
        req.add_header("Authorization", "Bearer " + tok)
    with urllib.request.urlopen(req, timeout=30) as f:
        return json.load(f)


def remplacer(texte, motif, nouveau, nom_champ):
    nouveau_texte, n = re.subn(motif, nouveau, texte)
    if n == 0:
        raise SystemExit(f"Repère introuvable dans la page : {nom_champ}")
    return nouveau_texte


def main():
    rels = [r for r in releases() if not r.get("draft") and lire(r.get("tag_name"))]
    rels.sort(key=lambda r: lire(r["tag_name"]), reverse=True)
    snap = [{"tag_name": r["tag_name"], "name": r.get("name") or "", "prerelease": bool(r.get("prerelease")),
             "draft": False, "published_at": r.get("published_at") or "", "body": (r.get("body") or "")[:6000],
             "assets": [{"name": a.get("name"), "size": a.get("size"), "browser_download_url": a.get("browser_download_url")}
                        for a in (r.get("assets") or [])]} for r in rels]
    der = next((r for r in rels if apk(r)), None)
    if not der:
        print("Aucune release avec APK : rien à changer.")
        return
    a, tag = apk(der), der["tag_name"]
    mo = f"{a['size'] / 1e6:.1f}"

    os.makedirs(os.path.join(ROOT, "assets", "data"), exist_ok=True)
    with open(os.path.join(ROOT, "assets", "data", "releases.json"), "w", encoding="utf-8") as f:
        json.dump(snap, f, ensure_ascii=False, indent=1)
        f.write("\n")

    p = os.path.join(ROOT, "index.html")
    h = open(p, encoding="utf-8").read()
    h = remplacer(h, r'(<(?:span|b) data-ver data-i="t240">)[^<]*(</(?:span|b)>)', lambda m: m.group(1) + nom(tag) + m.group(2), "data-ver")
    h = remplacer(h, r'(data-apk[^>]*?href=")[^"]*(")|(href=")[^"]*("[^>]*?data-apk)',
                  lambda m: (m.group(1) + a["url"] + m.group(2)) if m.group(1) else (m.group(3) + a["url"] + m.group(4)), "data-apk")
    h = remplacer(h, r'(<span data-size data-i="t347">)[^<]*(</span>)', lambda m: m.group(1) + mo.replace(".", ",") + NB + "Mo" + m.group(2), "data-size")
    h = remplacer(h, r'("softwareVersion":")[^"]*(")', lambda m: m.group(1) + tag.lstrip("v") + m.group(2), "softwareVersion")
    open(p, "w", encoding="utf-8").write(h)

    # Page anglaise statique (docs/en/) : mêmes informations, en anglais.
    p = os.path.join(ROOT, "en", "index.html")
    if os.path.exists(p):
        h = open(p, encoding="utf-8").read()
        h = remplacer(h, r'(<(?:span|b) data-ver data-i="t240">)[^<]*(</(?:span|b)>)', lambda m: m.group(1) + nom(tag, en=True) + m.group(2), "data-ver (en)")
        h = remplacer(h, r'(data-apk[^>]*?href=")[^"]*(")|(href=")[^"]*("[^>]*?data-apk)',
                      lambda m: (m.group(1) + a["url"] + m.group(2)) if m.group(1) else (m.group(3) + a["url"] + m.group(4)), "data-apk (en)")
        h = remplacer(h, r'(<span data-size data-i="t347">)[^<]*(</span>)', lambda m: m.group(1) + mo + NB + "MB" + m.group(2), "data-size (en)")
        h = remplacer(h, r'("softwareVersion":")[^"]*(")', lambda m: m.group(1) + tag.lstrip("v") + m.group(2), "softwareVersion (en)")
        open(p, "w", encoding="utf-8").write(h)

    e = os.path.join(ROOT, "assets", "js", "en.js")
    t = open(e, encoding="utf-8").read()
    t = remplacer(t, r'("t240": )"[^"]*"', lambda m: m.group(1) + json.dumps(nom(tag, en=True), ensure_ascii=False), "t240")
    t = remplacer(t, r'("t347": )"[^"]*"', lambda m: m.group(1) + json.dumps(mo + NB + "MB", ensure_ascii=False), "t347")
    open(e, "w", encoding="utf-8").write(t)
    print(f"Site à jour : {tag} · {a['name']} · {mo} Mo · {len(snap)} releases copiées")


if __name__ == "__main__":
    main()
