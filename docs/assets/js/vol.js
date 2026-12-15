/* Accueil : un drone fait deux tours d'un circuit FPV, puis l'animation s'arrête d'elle-même.
 * Le récepteur est à la gate rouge : la courbe du bas est calculée à partir de la distance réelle entre
 * le drone et cette gate, elle culmine donc à chaque passage, comme dans l'appli.
 * Canvas 2D sans bibliothèque ; arrêt hors écran ; image finale fixe si « réduire les animations » est actif. */
(function () {
  "use strict";
  var $ = function (i) { return document.getElementById(i); };
  var cv = $("vol"), tr = $("trace"), ph = $("ph-hero"), bt = $("pause");
  if (!cv || !cv.getContext) return;
  var g = cv.getContext("2d"), h = tr.getContext("2d"), calme = matchMedia("(prefers-reduced-motion: reduce)");

  /* tracé : points de passage vus de dessus (x vers la droite, z vers le fond), reliés par une courbe fermée */
  var P = [[.62, -.6], [1.16, -.42], [1.22, .12], [.74, .34], [.5, .74], [-.06, .8], [-.34, .42], [-.82, .62], [-1.24, .26], [-1.06, -.3], [-.5, -.36], [-.1, -.66]];
  var NB = 480, C = [], GATES = [0, 62, 118, 190, 246, 312, 366, 424];
  for (var i = 0; i < NB; i++) {
    var u = i / NB * P.length, k = Math.floor(u), t = u - k, a = P[(k + P.length - 1) % P.length], b = P[k], c = P[(k + 1) % P.length], d = P[(k + 2) % P.length];
    C.push([0, 1].map(function (j) { return .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); }));
  }
  function pos(s) { s = (s % NB + NB) % NB; var i = Math.floor(s), f = s - i, a = C[i], b = C[(i + 1) % NB]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }
  function cap(s) { var a = pos(s - 2), b = pos(s + 2), x = b[0] - a[0], z = b[1] - a[1], n = Math.hypot(x, z); return [x / n, z / n]; }
  function alt(s) { return .13 + .05 * Math.sin(s / NB * Math.PI * 6); }

  var AVANT = -46, FIN = NB * 2 + 14, DUREE = 12500;          // départ lancé, deux tours, petit dégagement
  var W, H, TEL, TW, TH, cx, cy, F, dpr, mob, t0 = 0, av = 0, vu = true, arret = false, boucle = 0, fini = false;

  function taille() {
    mob = innerWidth <= 860; dpr = Math.min(devicePixelRatio || 1, mob ? 1.5 : 2);
    var r = cv.parentNode.getBoundingClientRect(), t = tr.getBoundingClientRect();
    W = r.width; H = r.height; TW = t.width; TH = t.height;
    tr.width = Math.round(TW * dpr); tr.height = Math.round(TH * dpr);
    var f = ph.querySelector(".c").getBoundingClientRect();
    TEL = [f.left - r.left, f.top - r.top, f.width, f.height];
    cx = TEL[0] + TEL[2] / 2;
    cy = mob ? Math.min(H - TH - 54, TEL[1] + TEL[3] * .8) : TEL[1] + TEL[3] * .8;
    F = mob ? Math.min(W * .4, 300) : Math.min(TEL[2] * 1.16, W - cx - 10 > 0 ? (W - cx + 60) / 1.2 : 300);
    // le canvas ne couvre que la bande où vole le drone : bien moins de pixels à redessiner
    var haut = 1e9, bas = 0;
    for (var n = 0; n < NB; n += 8) { haut = Math.min(haut, pt(C[n][0], mob ? .46 : .4, C[n][1])[1]); bas = Math.max(bas, pt(C[n][0], -.03, C[n][1])[1]); }
    haut = Math.max(0, Math.floor(haut - 8)); H = Math.ceil(Math.min(bas + 14, H)) - haut; TEL[1] -= haut; cy -= haut;
    cv.style.top = haut + "px"; cv.style.height = H + "px";
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    preparer();
  }
  // caméra en hauteur, légèrement plongeante
  var PL = .42, CO = Math.cos(PL), SI = Math.sin(PL), D = 2.9;
  function pt(x, y, z) { var v = y * CO - z * -SI, p = z * CO - y * SI + D, k = F * D / p; return [cx + x * k, cy - v * k, k]; }

  function gate(s, chrono) {
    var p = pos(s), c = cap(s), L = mob ? .15 : .13, B = mob ? .24 : .2, n, q;
    g.beginPath();
    q = pt(p[0] - c[1] * L, 0, p[1] + c[0] * L); g.moveTo(q[0], q[1]);
    for (n = 0; n <= 12; n++) { var an = Math.PI * n / 12, l = Math.cos(an) * L; q = pt(p[0] - c[1] * l, B + Math.sin(an) * L, p[1] + c[0] * l); g.lineTo(q[0], q[1]); }
    q = pt(p[0] + c[1] * L, 0, p[1] - c[0] * L); g.lineTo(q[0], q[1]);
    g.lineJoin = "round"; g.lineCap = "round";
    g.lineWidth = q[2] * (chrono ? .032 : .014); g.strokeStyle = chrono ? "#ff2f49" : "rgba(150,168,192,.62)"; g.stroke();
    if (chrono) { q = pt(p[0] - c[1] * L * 1.25, .02, p[1] + c[0] * L * 1.25); g.fillStyle = "#3fd4ff"; g.beginPath(); g.arc(q[0], q[1], q[2] * .022, 0, 7); g.fill(); }
  }
  /* Le drone tourne autour du téléphone : la moitié lointaine du circuit (loin) est dessinée en laissant
   * la place du téléphone, la moitié proche passe devant lui. */
  var PLAN = .16;
  function moitie(loin, f) {
    g.save();
    if (loin) { var e = TEL[2] * .115; g.beginPath(); g.rect(0, 0, W, H); if (g.roundRect) g.roundRect(TEL[0], TEL[1], TEL[2], TEL[3], e); else g.rect(TEL[0], TEL[1], TEL[2], TEL[3]); g.clip("evenodd"); }
    f(function (z) { return loin ? z > PLAN : z <= PLAN; });
    g.restore();
  }
  // Tout ce qui ne bouge pas est projeté une seule fois (à chaque changement de taille).
  var BORDS, VOL, NIV, G0 = pos(0);
  function preparer() {
    BORDS = [true, false].map(function (loin) {
      var t = new Path2D();
      [.085, -.085].forEach(function (dep) {
        var leve = true;
        for (var s = 0; s <= NB; s += 4) {
          var p = pos(s), c = cap(s), q = pt(p[0] - c[1] * dep, 0, p[1] + c[0] * dep), ici = loin ? p[1] > PLAN : p[1] <= PLAN;
          if (leve) t.moveTo(q[0], q[1]); else t.lineTo(q[0], q[1]);
          leve = !ici;
        }
      });
      return t;
    });
    VOL = []; for (var s = 0; s < NB; s += 2) { var p = pos(s), q = pt(p[0], alt(s), p[1]); VOL.push([q[0], q[1], p[1] > PLAN]); }
    NIV = []; for (s = AVANT; s <= FIN; s += 3) NIV.push(niveau(s));
  }
  // portion de trajectoire [de, a] dans une moitié du circuit
  function portion(de, a, loin) {
    var leve = true, n = VOL.length; g.beginPath();
    for (var s = Math.floor(de / 2); s <= a / 2; s++) {
      var v = VOL[(s % n + n) % n];
      if (leve) g.moveTo(v[0], v[1]); else g.lineTo(v[0], v[1]);
      leve = v[2] !== loin;
    }
    if (!leve) { var p = pos(a), q = pt(p[0], alt(a), p[1]); g.lineTo(q[0], q[1]); }
    g.stroke();
  }
  function drone(s) {
    var p = pos(s), y = alt(s), c = cap(s), o = pt(p[0], 0, p[1]), q = pt(p[0], y, p[1]), R = mob ? .085 : .062, m, n;
    g.fillStyle = "rgba(0,0,0,.45)"; g.beginPath(); g.ellipse(o[0], o[1], q[2] * R, q[2] * R * .4, 0, 0, 7); g.fill();
    g.strokeStyle = "#fff"; g.lineCap = "round";
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (b) {
      var x = p[0] + (c[0] * b[0] - c[1] * b[1]) * R * .7, z = p[1] + (c[1] * b[0] + c[0] * b[1]) * R * .7;
      m = pt(x, y, z); g.lineWidth = q[2] * R * .2; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(m[0], m[1]); g.stroke();
      g.lineWidth = Math.max(1, q[2] * R * .09); g.beginPath();
      for (n = 0; n <= 14; n++) { var an = n / 14 * 6.2832, k = pt(x + Math.cos(an) * R * .48, y + .006, z + Math.sin(an) * R * .48); if (n) g.lineTo(k[0], k[1]); else g.moveTo(k[0], k[1]); }
      g.stroke();
    });
    g.fillStyle = "#ff2f49"; g.beginPath(); g.arc(q[0], q[1], q[2] * R * .24, 0, 7); g.fill();
  }
  function piste(s) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.lineJoin = "round"; g.lineCap = "butt";
    var ordre = GATES.slice().sort(function (a, b) { return C[b][1] - C[a][1]; });
    [true, false].forEach(function (loin) {
      moitie(loin, function (dans) {
        g.lineWidth = 1.2; g.strokeStyle = "rgba(150,175,210,.4)"; g.stroke(BORDS[loin ? 0 : 1]);
        g.lineWidth = 2; g.strokeStyle = "rgba(63,212,255,.6)"; portion(Math.max(AVANT, s - NB), s, loin);
        if (!fini) for (var j = 0; j < 5; j++) { var x = s - 10 * (5 - j); if (x < AVANT) continue; g.lineWidth = 2 + j * .7; g.strokeStyle = "rgba(205,244,255," + (j + 1) / 6 + ")"; portion(x, x + 10, loin); }
        var fait = !dans(pos(s)[1]), dz = pos(s)[1];
        ordre.forEach(function (n) {
          if (!dans(C[n][1])) return;
          if (!fait && dz > C[n][1]) { drone(s); fait = true; }
          gate(n, n === 0);
        });
        if (!fait) drone(s);
      });
    });
  }
  function niveau(s) { var p = pos(s), d = Math.hypot(p[0] - G0[0], p[1] - G0[1]); return .06 + .86 * Math.exp(-d * d / .028) + .05 * Math.exp(-d * d / .5) + .012 * Math.sin(s * .9) + .01 * Math.sin(s * 2.3); }
  function courbe(s) {
    var en = window.CF && CF.langue() === "en", bas = mob ? TH - 8 : TH - 52, amp = bas - 24, seuil = bas - amp * .5, X = function (v) { return (v - AVANT) / (FIN - AVANT) * TW; }, x, v;
    h.setTransform(dpr, 0, 0, dpr, 0, 0); h.clearRect(0, 0, TW, TH);
    h.setLineDash([8, 7]); h.strokeStyle = "rgba(255,47,73,.7)"; h.lineWidth = 1; h.beginPath(); h.moveTo(0, seuil); h.lineTo(TW, seuil); h.stroke(); h.setLineDash([]);
    h.beginPath();
    for (var i = 0; (v = AVANT + i * 3) <= s; i++) { x = X(v); if (i) h.lineTo(x, bas - amp * NIV[i]); else h.moveTo(x, bas - amp * NIV[i]); }
    h.strokeStyle = "#3fd4ff"; h.lineWidth = 2; h.lineJoin = "round"; h.stroke();
    h.font = "600 14px Inter, system-ui, sans-serif"; h.textBaseline = "middle";
    (en ? ["Start", "Lap 1", "Lap 2"] : ["Départ", "Tour 1", "Tour 2"]).forEach(function (m, n) {
      if (s < n * NB) return;
      x = X(n * NB); var y = bas - amp * niveau(0), l = h.measureText(m).width, gau = x + l + 20 > TW;
      h.fillStyle = "#ff2f49"; h.beginPath(); h.arc(x, y, 4.5, 0, 7); h.fill();
      h.fillStyle = "#f4f7fb"; h.fillText(m, gau ? x - l - 14 : x + 14, y + 1);
    });
  }
  function dessiner() {
    var u = av / DUREE, s = fini ? FIN : AVANT + (FIN - AVANT) * (u < .9 ? u / .95 : 1 - (1 - u) * (1 - u) / .19);
    s = Math.min(FIN, s); piste(s); courbe(s);
  }
  function image(t) {
    if (!boucle) return;
    boucle = requestAnimationFrame(image);
    if (t - t0 < (mob ? 30 : 15)) return;
    av += Math.min(80, t - t0); t0 = t;
    if (av >= DUREE) { fini = true; cancelAnimationFrame(boucle); boucle = 0; texte(); }
    dessiner();
  }
  function regler() {
    if (!VOL) return;
    var va = vu && !arret && !fini && !calme.matches && !document.hidden;
    if (va && !boucle) { t0 = performance.now(); boucle = requestAnimationFrame(image); }
    if (!va && boucle) { cancelAnimationFrame(boucle); boucle = 0; }
  }
  function texte() { var en = window.CF && CF.langue() === "en"; bt.textContent = fini ? (en ? "Replay the flight" : "Revoir le vol") : arret ? (en ? "Resume" : "Reprendre") : "Pause"; }
  bt.addEventListener("click", function () { if (fini) { fini = false; arret = false; av = 0; } else arret = !arret; texte(); regler(); });
  document.addEventListener("cf-langue", function () { if (VOL) { texte(); dessiner(); } });
  new IntersectionObserver(function (e) { vu = e[0].isIntersecting; regler(); }).observe(cv);
  document.addEventListener("visibilitychange", regler);
  calme.addEventListener("change", function () { if (calme.matches) fini = true; if (VOL) { regler(); texte(); dessiner(); } });
  if (calme.matches) fini = true;
  function lancer() {
    taille(); texte(); dessiner(); regler();
    new ResizeObserver(function () { taille(); dessiner(); }).observe(cv.parentNode);
  }
  // rien ne presse : l'animation attend que la page soit affichée
  if (document.readyState === "complete") lancer(); else addEventListener("load", function () { setTimeout(lancer, 60); });
})();
