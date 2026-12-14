/* Chrono FPV (appli Android non officielle pour FPVGate C5MK) — calcul et validation de la
 * calibration de la gate (assistant « Calibrer la gate » de timer.html).
 *
 * Le calcul des seuils est celui de la version 1.0 (inchangé pour les calibrations valides) :
 *   O   = niveau juste à côté de la gate (90e centile) au-dessus du niveau à 2 m de la gate, + 1 dB,
 *         jamais sous le bruit ;
 *   ref = le coin le plus faible s'il dépasse O d'au moins 6 dB, sinon le milieu de la gate ;
 *   entrée = O + max(4, 60 % de (ref - O)) ; sortie = entrée - max(2, 40 % de (entrée - O)).
 * La validation (1.1.1) refuse une calibration dont les seuils ne collent pas aux mesures :
 * entrée au-dessus des niveaux à détecter, hystérésis trop faible, sortie dans le bruit, mesures
 * instables, saturation du récepteur, point manquant. Chaque refus a un motif précis.
 * Tests : src/test/js/calib.test.mjs. Licence du projet : CC BY-NC-SA 4.0.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.C5Calib = factory();
})(this, function () {
  "use strict";

  var INSIDE = ["tl", "tr", "br", "bl", "c"];
  var LIMITS = {
    headroomDb: 1.0,      // le niveau à détecter doit dépasser l'entrée d'au moins 1 dB
    hysteresisDb: 1.0,    // écart minimal entrée / sortie
    exitOverNoiseDb: 0.5, // la sortie doit rester au-dessus du bruit de fond
    unstableInDb: 15,     // dispersion (90e - 10e centile) d'un point dans la gate : refus au-delà
    warnInDb: 8,          // … avertissement au-delà
    unstableFarDb: 10,    // bruit à 2 m de la gate (90e centile - médiane) : refus au-delà
    warnFarDb: 5,
    satFrac: 0.2,         // part des lectures saturées qui rend un point douteux
    cornerOddDb: 12,      // coin plus faible que la médiane des autres de plus de 12 dB : incohérent
  };

  function sorted(a) { return a.slice().sort(function (x, y) { return x - y; }); }
  function median(a) { var s = sorted(a); return s.length ? s[Math.floor(s.length / 2)] : NaN; }
  function pct(a, q) { var s = sorted(a); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : NaN; }

  // Statistiques d'un point : lectures en dB (filtrées) et nombre de lectures saturées.
  function stats(samples, saturated) {
    var n = samples.length;
    return { n: n, med: median(samples), p90: pct(samples, 0.9), p10: pct(samples, 0.1),
             sat: n ? (saturated || 0) / n : 0 };
  }

  // pts : { far, tl, tr, br, bl, c, out } -> stats(). Rend { ok, enter, exit, mode, ref, O, D, mid,
  // spread, rel, weakest, reasons: [{code, text, key?}], warnings: [{code, text, key?}] }.
  function compute(pts, labels) {
    labels = labels || {};
    var name = function (k) { return labels[k] || k; };
    var reasons = [], warnings = [];
    var R = function (code, text, key) { reasons.push({ code: code, text: text, key: key }); };
    var W = function (code, text, key) { warnings.push({ code: code, text: text, key: key }); };
    var f1 = function (v) { return (Math.round(v * 10) / 10).toFixed(1).replace(".", ","); };

    var miss = ["far"].concat(INSIDE).filter(function (k) { return !pts[k] || !isFinite(pts[k].med); });
    if (miss.length) {
      R("missing", "Mesure manquante : " + miss.map(name).join(", ") + ". Recommence ces positions.");
      return { ok: false, reasons: reasons, warnings: warnings };
    }
    var base = pts.far.med, spread = Math.max(0, pts.far.p90 - pts.far.med);
    var rel = INSIDE.map(function (k) { return { key: k, d: pts[k].med - base }; });
    var weakest = rel.reduce(function (a, b) { return b.d < a.d ? b : a; });
    var D = weakest.d;
    var outP = pts.out && isFinite(pts.out.p90) ? pts.out.p90 : pts.out ? pts.out.med : NaN;
    var O = Math.max(spread, isFinite(outP) ? outP - base : spread) + 1;
    var inside = sorted(rel.map(function (x) { return x.d; }));
    var mid = Math.max(pts.c.med - base, inside[Math.floor(inside.length / 2)]);
    var corners = D - O >= 6;
    var ref = corners ? D : mid;
    var margin = ref - O;
    var enter = O + Math.max(4, 0.6 * margin);
    enter = Math.min(40, Math.max(4, spread + 3, enter));
    var exit = enter - Math.max(2, 0.4 * (enter - O));
    exit = Math.max(1, spread + 1, Math.min(exit, enter - 1));
    enter = Math.round(enter * 2) / 2; exit = Math.round(exit * 2) / 2;
    if (exit > enter - 0.5) exit = enter - 0.5;

    // ---- règles de la 1.0 (conservées) ----
    if (D < 2) R("weak-inside", "Le signal dans la gate est à peine plus fort qu'à 2 m de la gate (" + f1(D) + " dB au point le plus faible) : la détection ne peut pas marcher comme ça. Vérifie le canal, la puissance du VTX, l'antenne du récepteur, et rapproche le récepteur de la gate.");
    else if (mid - O < 3) R("outside-strong", "À côté de la gate, le signal est presque aussi fort que dans la gate (écart " + f1(mid - (pts.out && isFinite(pts.out.med) ? pts.out.med - base : 0)) + " dB) : la gate ne se distingue pas. Place le récepteur au plus près du passage (au sol sous la gate) et blinde-le sur les côtés.");

    // ---- nouvelles vérifications (1.1.1) ----
    var target = corners ? D : mid;
    if (!reasons.length && enter + LIMITS.headroomDb > target)
      R("enter-above-signal", "Marge de détection insuffisante : l'entrée calculée (" + f1(enter) + " dB) n'est pas au-dessous du niveau à détecter (" + f1(target) + " dB, " + (corners ? "coin le plus faible" : "milieu de la gate") + "). Des passages seraient manqués.");
    if (enter + LIMITS.headroomDb > pts.c.med - base && !reasons.some(function (r) { return r.code === "enter-above-signal" || r.code === "weak-inside"; }))
      R("centre-below-enter", "Au centre de la gate, le signal (" + f1(pts.c.med - base) + " dB) n'atteint pas l'entrée calculée (" + f1(enter) + " dB).", "c");
    if (enter - exit < LIMITS.hysteresisDb)
      R("hysteresis", "Écart entre entrée et sortie trop faible (" + f1(enter - exit) + " dB) : le bruit ferait compter plusieurs passages. Le signal à 2 m de la gate est trop bruité (±" + f1(spread) + " dB).");
    if (exit < spread + LIMITS.exitOverNoiseDb)
      R("exit-in-noise", "La sortie (" + f1(exit) + " dB) tombe dans le bruit de fond (±" + f1(spread) + " dB) : un passage ne se terminerait pas.");
    if (O > 40 || enter <= O)
      R("outside-too-high", "Le signal à côté de la gate est trop fort (" + f1(O) + " dB) : aucun seuil ne le sépare de la gate.");
    if (spread > LIMITS.unstableFarDb) R("far-unstable", "Signal à 2 m de la gate trop instable (±" + f1(spread) + " dB) : vérifie qu'aucun autre émetteur n'est sur le canal, puis recommence.", "far");
    else if (spread > LIMITS.warnFarDb) W("far-noisy", "Signal à 2 m de la gate assez bruité (±" + f1(spread) + " dB).", "far");
    INSIDE.concat(["out"]).forEach(function (k) {
      var p = pts[k]; if (!p || !isFinite(p.p90)) return;
      var sp = p.p90 - p.p10;
      if (k !== "out" && sp > LIMITS.unstableInDb) R("unstable", "Mesure instable : " + name(k) + " (variation de " + f1(sp) + " dB). Tiens le drone immobile et recommence.", k);
      else if (sp > LIMITS.warnInDb) W("unsteady", "Mesure un peu instable : " + name(k) + " (" + f1(sp) + " dB).", k);
    });
    ["far", "out"].forEach(function (k) {
      if (pts[k] && pts[k].sat > LIMITS.satFrac) R("saturated-floor", "Récepteur saturé pendant la mesure « " + name(k) + " » : le niveau de fond est faux. Éloigne le récepteur des autres émetteurs ou baisse la puissance du VTX, puis recommence.", k);
    });
    var satIn = INSIDE.filter(function (k) { return pts[k].sat > LIMITS.satFrac; });
    if (satIn.length) W("saturated", "Récepteur saturé dans la gate (" + satIn.map(name).join(", ") + ") : les niveaux sont sous-estimés. La détection marche, mais baisse la puissance du VTX si tu peux.");
    var cornersRel = rel.filter(function (x) { return x.key !== "c"; });
    cornersRel.forEach(function (x) {
      var others = cornersRel.filter(function (y) { return y !== x; }).map(function (y) { return y.d; });
      if (median(others) - x.d > LIMITS.cornerOddDb) W("odd-corner", "Mesure incohérente au coin « " + name(x.key) + " » (" + f1(median(others) - x.d) + " dB sous les autres coins) : recommence-le si le drone n'était pas bien placé.", x.key);
    });
    if (!reasons.length) {
      if (!corners) W("targets-middle", "Les coins sont presque aussi faibles qu'à côté de la gate : le réglage vise le milieu de la gate. Un passage collé à un bord pourra être manqué.");
      else if (D < 6) W("small-gap", "Écart faible (" + f1(D) + " dB) : la détection risque d'être fragile. Rapproche le récepteur de la gate ou augmente la puissance du VTX si tu peux.");
    }
    return { ok: reasons.length === 0, enter: enter, exit: exit, mode: corners ? "corners" : "middle", ref: ref, O: O, D: D, mid: mid,
             spread: spread, base: base, rel: rel, weakest: weakest.key, reasons: reasons, warnings: warnings };
  }

  // Résumé compact pour le journal de diagnostic des calibrations.
  function diag(pts, r, extra) {
    var o = { at: Date.now(), ok: r.ok, enter: r.enter, exit: r.exit, mode: r.mode,
              codes: (r.reasons || []).map(function (x) { return x.code; }), warn: (r.warnings || []).map(function (x) { return x.code; }), pts: {} };
    Object.keys(pts).forEach(function (k) {
      var p = pts[k]; if (!p) return;
      o.pts[k] = { n: p.n, med: Math.round(p.med * 10) / 10, p10: Math.round(p.p10 * 10) / 10, p90: Math.round(p.p90 * 10) / 10, sat: Math.round(p.sat * 100) / 100 };
    });
    if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
    return o;
  }

  return { compute: compute, stats: stats, diag: diag, median: median, pct: pct, LIMITS: LIMITS, INSIDE: INSIDE };
});
