#!/usr/bin/env python3
"""Prépare la vue 3D du boîtier autonome pour le site, à partir de l'aperçu 3D du boîtier (index.html du ZIP).
   Modèle d'affichage seulement : positions arrondies à 0,2 mm, aucun STL n'est copié dans le site.
   Usage : python3 tools/boitier3d.py <index.html du boîtier> docs/assets/3d/boitier.json"""
import base64, json, re, sys
import numpy as np
PAS, ANGLE = 0.2, 32                     # arrondi (mm), angle au-delà duquel une arête reste vive
COUL = {"boîtier": "#c81f36", "couvercle": "#c81f36", "trappe pile": "#8f1426", "plateau": "#c9d1dd", "cache C5": "#3fd4ff", "cache XIAO": "#3fd4ff", "bouchon antenne C5": "#3fd4ff", "pile 18650": "#2f7bff",
        "antenne RP-SMA": "#4a5364", "antenne C5 (bout)": "#4a5364", "XIAO S3": "#20242c", "circuit shield": "#20242c"}
src = open(sys.argv[1], encoding="utf-8").read()
d = json.loads(re.search(r"window\.BOX_MODELS=(\{.*?\});?</script>", src, re.S)[1])
b64 = lambda a: base64.b64encode(a.tobytes()).decode()
objs, total = [], 0
for o in d["objs"]:
    P = np.frombuffer(base64.b64decode(o["pos"]), "<f4").reshape(-1, 3).astype(float); T = np.frombuffer(base64.b64decode(o["idx"]), "<u4").reshape(-1, 3)
    u, inv = np.unique(np.round(P, 4), axis=0, return_inverse=True); T = inv.reshape(-1)[T]; P = u
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); aire = np.linalg.norm(n, axis=1); ok = aire > 1e-9; T, n, aire = T[ok], n[ok], aire[ok]; N = n / aire[:, None]
    autour = [[] for _ in P]; [autour[v].append(f) for f, t in enumerate(T) for v in t]
    cos = np.cos(np.radians(ANGLE)); sommets, index, vus = [], [], {}
    for f, t in enumerate(T):                # normale lissée par coin, arêtes vives gardées
        for v in t:
            g = [k for k in autour[v] if N[k] @ N[f] > cos]; m = (N[g] * aire[g, None]).sum(0); m /= np.linalg.norm(m)
            k = tuple(np.round(P[v] / PAS).astype(int)) + tuple(np.round(m * 127).astype(int))
            if k not in vus: vus[k] = len(sommets); sommets.append(k)
            index.append(vus[k])
    ar = {}
    for f, t in enumerate(T):
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): ar.setdefault((min(a, b), max(a, b)), []).append(f)
    vives = [k for k, fs in ar.items() if len(fs) != 2 or N[fs[0]] @ N[fs[1]] < cos]
    S = np.array(sommets); L = np.round(P[np.array(vives)] / PAS).astype("<i2") if vives else np.zeros((0, 2, 3), "<i2")
    assert len(S) < 65536
    objs.append({"n": o["name"], "c": COUL.get(o["name"], o["color"]), "p": int(bool(o["print"])), "g": o["group"], "v": b64(S[:, :3].astype("<i2")), "m": b64(S[:, 3:].astype("i1")), "i": b64(np.array(index, "<u2")), "l": b64(L)}); total += len(T)
json.dump({"pas": PAS, "dims": d["dims"], "objs": objs}, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
import os; print(len(objs), "pièces,", total, "triangles,", os.path.getsize(sys.argv[2]) // 1024, "Ko")
