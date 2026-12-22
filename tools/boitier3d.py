#!/usr/bin/env python3
"""Prépare les vues 3D des trois boîtiers pour le site (docs/assets/3d/boitier-1.json, -2.json, -3.json).
   1 et 2 : assemblés à partir des vrais STL (les mêmes que ceux à télécharger). Les cartes sont des volumes simplifiés, aux cotes du projet.
   3 : modèle d'affichage seulement, arrondi à 0,2 mm ; son STL n'est pas publié et n'est pas copié ici.
   Usage : python3 tools/boitier3d.py <ZIP 1 carte> <ZIP 2 cartes> <index.html du boîtier autonome> docs/assets/3d"""
import base64, io, json, os, re, sys, zipfile
import numpy as np, trimesh
from trimesh.transformations import rotation_matrix as rot, translation_matrix as dep
ANGLE = 32
ROUGE, SOMBRE, CYAN, CLAIR = "#c81f36", "#8f1426", "#3fd4ff", "#c9d1dd"
COUL3 = {"boîtier": ROUGE, "couvercle": ROUGE, "trappe pile": SOMBRE, "plateau": CLAIR, "cache C5": CYAN, "cache XIAO": CYAN, "bouchon antenne C5": CYAN, "pile 18650": "#2f7bff",
         "antenne RP-SMA": "#4a5364", "antenne C5 (bout)": "#4a5364", "XIAO S3": "#20242c", "circuit shield": "#20242c"}
b64 = lambda a: base64.b64encode(a.tobytes()).decode()
def objet(nom, coul, imp, groupe, P, T, pas):
    u, inv = np.unique(np.round(P, 4), axis=0, return_inverse=True); T = inv.reshape(-1)[T]; P = u
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); aire = np.linalg.norm(n, axis=1); ok = aire > 1e-9; T, n, aire = T[ok], n[ok], aire[ok]; N = n / aire[:, None]
    autour = [[] for _ in P]; [autour[v].append(f) for f, t in enumerate(T) for v in t]
    cos = np.cos(np.radians(ANGLE)); S, I, vus = [], [], {}
    for f, t in enumerate(T):                # normale lissée par coin, arêtes vives gardées
        for v in t:
            g = [k for k in autour[v] if N[k] @ N[f] > cos]; m = (N[g] * aire[g, None]).sum(0); m /= np.linalg.norm(m)
            k = tuple(np.round(P[v] / pas).astype(int)) + tuple(np.round(m * 127).astype(int))
            if k not in vus: vus[k] = len(S); S.append(k)
            I.append(vus[k])
    ar = {}
    for f, t in enumerate(T):
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): ar.setdefault((min(a, b), max(a, b)), []).append(f)
    vives = [k for k, fs in ar.items() if len(fs) != 2 or N[fs[0]] @ N[fs[1]] < cos]
    S = np.array(S); L = np.round(P[np.array(vives)] / pas).astype("<i2") if vives else np.zeros((0, 2, 3), "<i2"); assert len(S) < 65536
    return {"n": nom, "c": coul, "p": int(imp), "g": groupe, "v": b64(S[:, :3].astype("<i2")), "m": b64(S[:, 3:].astype("i1")), "i": b64(np.array(I, "<u2")), "l": b64(L)}
def ecrire(f, pas, dims, objs):
    json.dump({"pas": pas, "dims": dict(zip("LWH", [round(float(x), 2) for x in dims])), "objs": objs}, open(f, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f, len(objs), "pièces,", os.path.getsize(f) // 1024, "Ko, fermé :", " × ".join("%.1f" % x for x in dims), "mm")
def stl(z, fin):
    a = zipfile.ZipFile(z); m = trimesh.load(io.BytesIO(a.read([n for n in a.namelist() if n.endswith(fin)][0])), file_type="stl"); m.merge_vertices(); return m
def mm(m, *Ms):
    m = m.copy(); [m.apply_transform(M) for M in Ms]; return m
z1, z2, html, out = sys.argv[1:5]; X, Y, Z = [1, 0, 0], [0, 1, 0], [0, 0, 1]; q = np.pi / 2
# ---- boîtier 3 (autonome), et cartes simplifiées reprises pour les deux autres
d = json.loads(re.search(r"window\.BOX_MODELS=(\{.*?\});?</script>", open(html, encoding="utf-8").read(), re.S)[1]); V = {}
for o in d["objs"]: V[o["name"]] = trimesh.Trimesh(np.frombuffer(base64.b64decode(o["pos"]), "<f4").reshape(-1, 3).astype(float), np.frombuffer(base64.b64decode(o["idx"]), "<u4").reshape(-1, 3), process=False)
ecrire(out + "/boitier-3.json", .2, (d["dims"]["L"], d["dims"]["W"], d["dims"]["H"]), [objet(o["name"], COUL3.get(o["name"], o["color"]), bool(o["print"]), o["group"], V[o["name"]].vertices, V[o["name"]].faces, .2) for o in d["objs"]])
C5 = [("C5-Zero", "#1d3d8f"), ("C5 module", "#8f99a8"), ("USB-C C5", "#98a2b1"), ("LED C5", "#ffcc33")]; XI = [("XIAO S3", "#20242c"), ("XIAO blindage", "#98a2b1"), ("USB-C XIAO", "#98a2b1"), ("LED XIAO charge", "#ff3b30"), ("LED XIAO user", "#ffa500")]
def carte(L, M0, groupe):   # M0 : place la carte dont le coin bas est ramené à l'origine
    b = V[L[0][0]].bounds; return [(n, c, 0, groupe, mm(V[n], dep(-b[0]), *M0)) for n, c in L]
def fermer(l, dims, f, pas=.05): ecrire(f, pas, dims, [objet(n, c, p, g, m.vertices, m.faces, pas) for n, c, p, g, m in l])
# ---- boîtier 1 (1 carte) : couvercle retourné autour de X, fenêtre au-dessus de la prise USB-C
base, couv = stl(z1, "base.stl"), stl(z1, "couvercle.stl"); L, W, h = base.bounds[1]; ep = 1.2
couv = mm(couv, rot(np.pi, X), dep([0, W, h + ep]))
fermer([("boîtier", ROUGE, 1, "base", base), ("couvercle", ROUGE, 1, "lid", couv)] + carte(C5, [dep([(L - 28) / 2, (W - 18) / 2, 2.0])], "deck"), (L, W, h + ep), out + "/boitier-1.json")
# ---- boîtier 2 (2 cartes) : trou de vis du couvercle au-dessus du plot, clip dans l'ouverture USB de la XIAO
base, couv, clip = stl(z2, "base.stl"), stl(z2, "couvercle.stl"), stl(z2, "clip_USB_XIAO.stl"); L, W, h = base.bounds[1]
couv = mm(couv, rot(np.pi, X), dep([0, W, h + ep])); b = clip.bounds
clip = mm(clip, dep([-b[0][0], 0, 0]), rot(q, Y)); clip.apply_translation([-clip.bounds[0][0], 0, 1.2 - clip.bounds[0][2]])
c5 = carte(C5, [rot(q, Z), dep([12.3 + 9, 1.9, 7.4])], "deck"); xi = carte(XI, [rot(np.pi, Z), dep([1.9 + 21, 10.8 + 8.9, 1.9])], "deck2")
b = V["antenne RP-SMA"].bounds; ant = mm(V["antenne RP-SMA"], dep([-(b[0][0] + b[1][0]) / 2, -(b[0][1] + b[1][1]) / 2, -b[0][2]]), rot(-q, X), dep([15, W + .4, 7.4]))
l = [("boîtier", ROUGE, 1, "base", base), ("couvercle", ROUGE, 1, "lid", couv), ("clip XIAO", CYAN, 1, "clip", clip)] + c5 + xi + [("antenne RP-SMA", "#4a5364", 0, "ant", ant)]
G = [rot(q, Z), dep([W, 0, 0])]           # grand côté devant, clip visible
for n in (0, 1): pass
fermer([(n, c, p, g, mm(m, *G)) for n, c, p, g, m in l], (W, L, h + ep), out + "/boitier-2.json")
for nom, x in (("clip", clip), ("C5", c5[0][4]), ("USB C5", c5[2][4]), ("XIAO", xi[0][4]), ("USB XIAO", xi[2][4])): print("  ", nom, np.round(x.bounds, 1).tolist())
