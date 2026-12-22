#!/usr/bin/env python3
"""Fabrique docs/en/index.html à partir de docs/index.html (français) et de docs/assets/js/en.js (textes anglais).
   L'en-tête <head> de la page anglaise est conservé ; la FAQ des données structurées est refaite dans les deux langues.
   Usage : python3 tools/site_en.py [dossier docs]"""
import html, json, re, subprocess, sys
from html.parser import HTMLParser
D = (sys.argv[1] if len(sys.argv) > 1 else "docs").rstrip("/") + "/"
rd = lambda f: open(D + f, encoding="utf-8").read()
VIDES = {"img", "br", "input", "meta", "link", "source", "hr", "path", "circle", "rect", "use", "line"}
class P(HTMLParser):
    """Relève, pour chaque data-i, le début et la fin de son contenu dans le texte d'origine."""
    def __init__(s, src):
        super().__init__(convert_charrefs=False); s.src = src; s.l = [0]
        for m in re.finditer("\n", src): s.l.append(m.end())
        s.pile, s.blocs = [], []; s.feed(src)
    def pos(s): a, b = s.getpos(); return s.l[a - 1] + b
    def handle_starttag(s, t, at):
        if t not in VIDES: s.pile.append((t, dict(at).get("data-i"), s.pos() + len(s.get_starttag_text())))
    def handle_startendtag(s, t, at): pass
    def handle_endtag(s, t):
        while s.pile:
            u, k, d = s.pile.pop()
            if k: s.blocs.append((d, s.pos(), k))
            if u == t: break
def traduire(corps, en):
    manque = set()
    blocs = sorted(P(corps).blocs, reverse=True); fin = len(corps) + 1
    for d, f, k in blocs:
        if f > fin: continue
        if k in en: corps = corps[:d] + en[k] + corps[f:]
        else: manque.add(k)
    for a in ("alt", "aria-label"):
        def r(m):
            k = re.search('data-i-' + a + '="([^"]+)"', m[0])[1]
            if k not in en: manque.add(k); return m[0]
            return re.sub(r'(\s)' + a + '="[^"]*"', lambda x: x[1] + a + '="' + html.escape(en[k], quote=True).replace("&#x27;", "'") + '"', m[0], count=1)
        corps = re.sub(r'<[a-z][^<>]*data-i-' + a + '="[^"]+"[^<>]*>', r, corps)
    if manque: sys.exit("Sans texte anglais : " + " ".join(sorted(manque)))
    return corps
def faq(page, langue):
    bloc = page[page.index('<div class="qa">'):]; bloc = bloc[:bloc.index("</section>")]; q = []
    net = lambda t: html.unescape(re.sub(r"<[^>]+>", "", t)).strip()
    for d in re.findall(r"<details.*?</details>", bloc, re.S):
        q.append({"@type": "Question", "name": net(re.search(r"<summary[^>]*>(.*?)</summary>", d, re.S)[1]), "acceptedAnswer": {"@type": "Answer", "text": " ".join(net(p) for p in re.findall(r"<p[^>]*>(.*?)</p>", d, re.S))}})
    js = json.dumps({"@context": "https://schema.org", "@type": "FAQPage", "inLanguage": langue, "mainEntity": q}, ensure_ascii=False)
    return re.sub(r'<script type="application/ld\+json">\{"@context": "https://schema\.org", "@type": "FAQPage".*?</script>', lambda m: '<script type="application/ld+json">' + js + "</script>", page, flags=re.S)
def chemins(c):
    c = re.sub(r'(?<=[" ,])(assets|captures|app)/', r"../\1/", c)
    c = c.replace("../captures/1.0/", "../captures/1.0/en/")
    return c.replace('"../app/timer.html"', '"../app/timer.html?lang=en"')
def main():
    en = json.loads(subprocess.run(["node", "-e", "global.window={};require(process.argv[1]);process.stdout.write(JSON.stringify(window.CF_EN))", __import__("os").path.abspath(D + "assets/js/en.js")], capture_output=True, text=True, check=True).stdout)
    fr = faq(rd("index.html"), "fr"); vieux = rd("en/index.html")
    corps = chemins(traduire(fr[fr.index("<body>"):], en)).replace('data-set="fr" aria-pressed="true"', 'data-set="fr" aria-pressed="false"').replace('data-set="en" aria-pressed="false"', 'data-set="en" aria-pressed="true"')
    def legende(m):   # texte alternatif de chaque capture de la galerie = sa légende
        t = re.sub(r"<[^>]+>", "", re.search(r"<span[^>]*>(.*?)</span></button>", m[0], re.S)[1])
        return re.sub(r' alt="Chrono FPV – [^"]*"', lambda x: ' alt="Chrono FPV – ' + t.replace('"', "&quot;") + '"', m[0])
    corps = re.sub(r'<button type="button" class="shot".*?</button>', legende, corps, flags=re.S)
    page = faq(vieux[:vieux.index("<body>")] + corps, "en")
    return fr, page
if __name__ == "__main__":
    fr, page = main()
    if "--essai" in sys.argv: open("/tmp/en_essai.html", "w", encoding="utf-8").write(page); sys.exit()
    open(D + "index.html", "w", encoding="utf-8").write(fr); open(D + "en/index.html", "w", encoding="utf-8").write(page); print("docs/en/index.html refait")
