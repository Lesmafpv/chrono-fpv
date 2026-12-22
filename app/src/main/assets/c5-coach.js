/* Chrono FPV (appli Android non officielle pour FPVGate C5MK) — Coach FPV.
 *
 * Moteur d'analyse d'entraînement, 100 % local : statistiques simples + règles adaptatives,
 * explicables et testables (src/test/js/coach.test.mjs). Aucune dépendance au navigateur.
 *
 * Principes :
 *  - un pilote = son identifiant permanent ; ses temps ne sont comparés qu'à piste ET drone
 *    identiques (un « contexte ») ; entre pistes on compare la régularité, pas les temps ;
 *  - chaque constat porte une confiance (faible / moyenne / élevée) et sa formulation la suit ;
 *  - la réception (bilan rx) sert de contexte : une session avec anomalies radio est « moins
 *    représentative », ses tours touchés sont écartés, elle ne compte ni comme dégradation ni
 *    comme échec d'objectif ; un RSSI bas ne prouve jamais une erreur de pilotage ;
 *  - tout ce qui est calculé l'est à partir de l'historique : mêmes données = mêmes résultats.
 *    L'état conservé (objectifs, programme, observations, recommandations) est versionné.
 *
 * Point d'extension : les « détecteurs » (DETECTORS) et « observateurs » (OBSERVERS) sont des
 * fonctions pures sur des séries numériques ; un modèle appris pourra s'ajouter à côté plus tard
 * avec la même interface (entrée : séries du contexte, sortie : constats + confiance).
 * Licence du projet : CC BY-NC-SA 4.0 (FPVGate C5MK © Louis Hitchcock), usage non commercial.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.C5Coach = factory();
})(this, function () {
  "use strict";
  // 1.0 RC : textes du coach en français ou en anglais selon la langue de l'appli (window.C5LANG).
  // Par défaut (et dans les tests Node) : français.
  function isEn() { try { return typeof window !== "undefined" && window.C5LANG === "en"; } catch (e) { return false; } }
  function tr(fr, en) { return isEn() ? en : fr; }
  function data() {   // c5-data.js : fichier voisin (page ou Node)
    if (typeof module === "object" && module.exports && typeof require === "function") return require("./c5-data.js");
    return typeof C5Data !== "undefined" ? C5Data : null;
  }

  var STATE_VERSION = 1;
  var K = {
    outlierHi: 1.8, outlierLo: 0.6,     // tours aberrants (× médiane de la session)
    minLapsSession: 3,                  // en dessous : session non analysable
    refSessions: 5,                     // sessions de référence (les plus récentes comparables)
    zSig: 2,                            // écart significatif : 2 erreurs-types
    minRelChange: 0.005,                // et au moins 0,5 %
    cvBetter: 0.8,                      // régularité nettement meilleure : cv × 0,8
    reg: [0.03, 0.07, 0.15],            // classes de régularité (cv) — mêmes seuils que l'Historique
    fastBand: 0.02,                     // « tour rapide » : à 2 % du record du contexte
    goodBand: 0.03,                     // « bon tour » : à 3 % du meilleur de la session
    stagnSessions: 4,
  };

  // ---- outils statistiques -----------------------------------------------------------------
  function isNum(x) { return typeof x === "number" && isFinite(x); }
  function sorted(a) { return a.slice().sort(function (x, y) { return x - y; }); }
  function quantile(a, q) { if (!a.length) return null; var s = sorted(a), p = (s.length - 1) * q, l = Math.floor(p), h = Math.ceil(p); return s[l] + (s[h] - s[l]) * (p - l); }
  function mean(a) { if (!a.length) return null; var s = 0; a.forEach(function (x) { s += x; }); return s / a.length; }
  function sd(a) { if (a.length < 2) return null; var m = mean(a), s = 0; a.forEach(function (x) { s += (x - m) * (x - m); }); return Math.sqrt(s / (a.length - 1)); }
  function r2(x) { return x == null || !isFinite(x) ? null : Math.round(x * 100) / 100; }
  function r3(x) { return x == null || !isFinite(x) ? null : Math.round(x * 1000) / 1000; }
  // Pente des moindres carrés et sa statistique t (x = rang de la session).
  function slope(ys) {
    var n = ys.length; if (n < 3) return null;
    var mx = (n - 1) / 2, my = mean(ys), sxx = 0, sxy = 0;
    ys.forEach(function (y, i) { sxx += (i - mx) * (i - mx); sxy += (i - mx) * (y - my); });
    var b = sxy / sxx, a = my - b * mx, rss = 0;
    ys.forEach(function (y, i) { var e = y - (a + b * i); rss += e * e; });
    var se = Math.sqrt(rss / Math.max(1, n - 2) / sxx);
    return { b: b, t: se > 0 ? b / se : (b === 0 ? 0 : Infinity * Math.sign(b)), n: n };
  }
  function consecMin(laps, n) { var best = null; for (var k = 0; k + n <= laps.length; k++) { var s = 0; for (var j = k; j < k + n; j++) s += laps[j]; if (best === null || s < best) best = s; } return best; }

  // ---- contexte et préparation des sessions --------------------------------------------------
  function droneKey(p) { return p.drone || ("n:" + (p.droneName || "")); }
  function ctxKey(track, dk) { return (track || "") + "|" + dk; }
  // Tours d'un pilote dans une session, avec ceux à écarter et pourquoi.
  //  - « radio » : tour où le bilan de réception note une perte / instabilité (horloge C5) ;
  //  - « atypique » : tour ≥ 1,8 × ou ≤ 0,6 × la médiane de la session (crash, passage manqué).
  function prepare(s, pi) {
    var p = s.pilots[pi], laps = (p.laps || []).filter(isNum);
    var flags = laps.map(function () { return null; });
    var rxp = s.rx && s.rx.pilots ? s.rx.pilots[pi] : null;
    var radio = false, radioWhy = [];
    if (rxp) {
      (rxp.anomalies || []).forEach(function (a) {
        if ((a.k === "loss" || a.k === "unstable") && a.lap && a.lap <= laps.length) { flags[a.lap - 1] = "radio"; radio = true; if (radioWhy.indexOf(a.k) < 0) radioWhy.push(a.k); }
      });
      if ((s.rx.checks || []).some(function (c) { return c.level === "warn" && (c.i == null || c.i === pi) && (c.k === "linkLoss" || c.k === "fails" || c.k === "noData"); })) { radio = true; radioWhy.push("link"); }
    }
    // « départ » : tour 1 d'une course « Premier à N tours », parti du GO et non de la gate (même règle que c5-data.js)
    var D = data(), st1 = D && D.startLap ? D.startLap(s.mode, p) : false;
    if (st1 && laps.length) flags[0] = "start";
    var med = quantile(st1 ? laps.slice(1) : laps, 0.5);
    if (laps.length >= (st1 ? 5 : 4) && med) laps.forEach(function (t, i) { if (!flags[i] && (t >= K.outlierHi * med || t <= K.outlierLo * med)) flags[i] = "atypical"; });
    var valid = laps.filter(function (t, i) { return !flags[i]; });
    return { sid: s.id, date: s.date, mode: s.mode, status: s.status || "completed", track: s.track || "", trackName: s.trackName || "",
             pid: p.pid, name: p.name, dk: droneKey(p), droneName: p.droneName || "", ctx: ctxKey(s.track, droneKey(p)),
             laps: laps, flags: flags, valid: valid, radio: radio, radioWhy: radioWhy, hasRx: !!rxp };
  }
  function metrics(valid, pb) {
    var n = valid.length;
    var m = { n: n, best: n ? Math.min.apply(null, valid) : null, mean: mean(valid), median: quantile(valid, 0.5), sd: sd(valid),
              q1: quantile(valid, 0.25), q3: quantile(valid, 0.75), consec3: consecMin(valid, 3) };
    m.cv = m.sd != null && m.mean ? m.sd / m.mean : null;
    m.iqr = m.q3 != null ? m.q3 - m.q1 : null;
    // capacité à reproduire : part des tours à 3 % du meilleur de la session
    m.goodShare = n ? valid.filter(function (t) { return t <= m.best * (1 + K.goodBand); }).length / n : null;
    // fréquence des tours rapides : à 2 % du record du contexte (avant ou pendant la session)
    var ref = isNum(pb) ? Math.min(pb, m.best) : m.best;
    m.fastShare = n ? valid.filter(function (t) { return t <= ref * (1 + K.fastBand); }).length / n : null;
    m.gapBest = m.median && m.best ? (m.median - m.best) / m.median : null;   // écart médiane - meilleur
    // échauffement : 3 premiers tours valides contre la médiane des suivants
    if (n >= 8) { var a = mean(valid.slice(0, 3)), b = quantile(valid.slice(3), 0.5); m.warmup = (a - b) / b; } else m.warmup = null;
    // fin de session : dernier tiers contre tiers du milieu
    if (n >= 15) { var t3 = Math.floor(n / 3); m.fade = (mean(valid.slice(n - t3)) - mean(valid.slice(t3, 2 * t3))) / mean(valid.slice(t3, 2 * t3)); } else m.fade = null;
    return m;
  }
  function regClass(cv) { if (cv == null) return null; return cv < K.reg[0] ? "very" : cv < K.reg[1] ? "good" : cv < K.reg[2] ? "irregular" : "very_irregular"; }

  // Toutes les sessions préparées d'un pilote, triées par date (sessions avec ≥ 3 tours valides).
  function pilotSessions(history, pid) {
    var out = [];
    (history || []).forEach(function (s) {
      if (!s || !Array.isArray(s.pilots) || !isNum(s.date)) return;
      s.pilots.forEach(function (p, pi) { if (p && pid && p.pid === pid && Array.isArray(p.laps)) out.push(prepare(s, pi)); });
    });
    out.sort(function (a, b) { return a.date - b.date || (a.sid > b.sid ? 1 : -1); });
    // record du contexte avant chaque session (pour « tour rapide » et « nouveau record »)
    var pb = {};
    out.forEach(function (x) {
      x.pbBefore = pb[x.ctx] != null ? pb[x.ctx] : null;
      x.m = metrics(x.valid, x.pbBefore);
      x.usable = x.valid.length >= K.minLapsSession;
      if (x.usable && (pb[x.ctx] == null || x.m.best < pb[x.ctx])) pb[x.ctx] = x.m.best;
      x.newPb = x.usable && x.pbBefore != null && x.m.best < x.pbBefore;
    });
    return out;
  }
  function contexts(ps) {
    var by = {};
    ps.forEach(function (x) {
      var c = by[x.ctx] || (by[x.ctx] = { key: x.ctx, track: x.track, trackName: x.trackName, dk: x.dk, droneName: x.droneName, sessions: 0, laps: 0, last: 0 });
      if (!x.usable) return;
      c.sessions++; c.laps += x.valid.length; c.last = Math.max(c.last, x.date);
      if (x.trackName) c.trackName = x.trackName; if (x.droneName) c.droneName = x.droneName;
    });
    return Object.keys(by).map(function (k) { return by[k]; }).filter(function (c) { return c.sessions; }).sort(function (a, b) { return b.last - a.last; });
  }

  // ---- confiance -------------------------------------------------------------------------------
  // faible : peu de données ; moyenne : tendance sur plusieurs sessions ; élevée : historique
  // suffisant et tendance cohérente.
  function confidence(nSessions, nLaps, consistent) {
    if (nSessions >= 6 && nLaps >= 60 && consistent !== false) return "high";
    if (nSessions >= 3 && nLaps >= 20) return "medium";
    return "low";
  }

  // ---- comparaison d'une session à ses sessions comparables précédentes ----------------------
  function welch(a, b) {   // différence de moyennes en erreurs-types (b - a)
    if (a.length < 3 || b.length < 3) return null;
    var se = Math.sqrt((sd(a) || 0) ** 2 / a.length + (sd(b) || 0) ** 2 / b.length);
    var d = mean(b) - mean(a);
    return { d: d, z: se > 0 ? d / se : (d === 0 ? 0 : Infinity * Math.sign(d)), rel: d / mean(a) };
  }

  // Constats sur une session (pour un pilote). Retourne { cur, ref, findings[], radio }.
  // findings : { k, conf, data } — k ∈ bestImproved, newPb, meanImproved, meanWorse, regBetter,
  // regWorse, hardToRepeat, unusual, progressTrend, declineTrend, stagnation, regTrend, radioCaveat,
  // firstSession, fewData.
  function analyseSession(ps, sid) {
    var idx = -1;
    for (var k = 0; k < ps.length; k++) if (ps[k].sid === sid) idx = k;
    if (idx < 0) return null;
    var cur = ps[idx];
    var prev = ps.slice(0, idx).filter(function (x) { return x.ctx === cur.ctx && x.usable; });
    var cleanPrev = prev.filter(function (x) { return !x.radio; });
    var ref = (cleanPrev.length >= 2 ? cleanPrev : prev).slice(-K.refSessions);
    var refLaps = []; ref.forEach(function (x) { refLaps = refLaps.concat(x.valid); });
    var out = { cur: cur, ref: ref, refMetrics: refLaps.length ? metrics(refLaps, null) : null, findings: [] };
    var F = function (k, conf, data) { out.findings.push({ k: k, conf: conf, data: data || {} }); };
    if (cur.radio) F("radioCaveat", "high", { why: cur.radioWhy, excluded: cur.flags.filter(function (f) { return f === "radio"; }).length });
    if (!cur.usable) { F("fewData", "low", { n: cur.valid.length }); return out; }
    var m = cur.m;
    // difficulté à reproduire : meilleur tour très en avance sur la médiane et peu de bons tours
    if (m.n >= 8 && m.gapBest > 0.06 && m.goodShare < 0.2) F("hardToRepeat", m.n >= 15 ? "medium" : "low", { gap: m.gapBest, good: m.goodShare });
    if (!ref.length) { F("firstSession", "low", {}); return out; }
    var nRefLaps = refLaps.length, conf = confidence(ref.length + 1, nRefLaps + m.n);
    // record
    if (cur.newPb) F("newPb", "high", { best: m.best, before: cur.pbBefore, d: cur.pbBefore - m.best });
    // temps moyen (Welch)
    var w = welch(refLaps, cur.valid);
    if (w && Math.abs(w.z) >= K.zSig && Math.abs(w.rel) >= K.minRelChange) {
      if (w.d < 0) F("meanImproved", conf, { d: -w.d, rel: -w.rel, z: w.z });
      else if (!cur.radio) F("meanWorse", conf, { d: w.d, rel: w.rel, z: w.z });
      else F("meanWorseRadio", "low", { d: w.d, rel: w.rel });
    }
    // régularité (cv) : comparaison avec le cv médian des sessions de référence
    var refCvs = ref.map(function (x) { return x.m.cv; }).filter(isNum);
    var refCv = quantile(refCvs, 0.5);
    if (refCv && m.cv != null && m.n >= 6) {
      if (m.cv <= refCv * K.cvBetter) F("regBetter", conf, { cv: m.cv, ref: refCv });
      else if (m.cv >= refCv / K.cvBetter && !cur.radio) F("regWorse", conf, { cv: m.cv, ref: refCv });
    }
    // variation inhabituelle : cv hors de la plage habituelle (≥ 4 sessions de référence)
    if (refCvs.length >= 4 && m.cv != null) {
      var mu = mean(refCvs), s = sd(refCvs) || 0;
      if (s > 0 && Math.abs(m.cv - mu) > 2 * s && Math.abs(m.cv - mu) / mu > 0.25) F("unusual", "medium", { cv: m.cv, usual: mu, radio: cur.radio, dir: m.cv < mu ? "tight" : "wide" });
    }
    // tendances sur les dernières sessions comparables (sans les sessions « radio »)
    var series = cleanPrev.concat(cur.radio ? [] : [cur]).slice(-8);
    if (series.length >= 4) {
      var meds = series.map(function (x) { return x.m.median; }), cvs = series.map(function (x) { return x.m.cv; }).filter(isNum);
      var sl = slope(meds), nL = series.reduce(function (a, x) { return a + x.m.n; }, 0);
      var tc = confidence(series.length, nL, sl && Math.abs(sl.t) >= 3);
      if (sl && sl.t <= -K.zSig && Math.abs(sl.b) / mean(meds) >= 0.002) F("progressTrend", tc, { perSession: -sl.b, n: series.length });
      else if (sl && sl.t >= K.zSig && Math.abs(sl.b) / mean(meds) >= 0.002) F("declineTrend", tc, { perSession: sl.b, n: series.length });
      else {
        var lastPb = -1; series.forEach(function (x, i) { if (x.newPb) lastPb = i; });
        var sinceRec = series.length - 1 - lastPb;
        if (sinceRec >= K.stagnSessions && !cur.newPb) F("stagnation", confidence(sinceRec, nL), { sessions: sinceRec });
      }
      var sc = slope(cvs);
      if (sc && cvs.length >= 4 && sc.t <= -K.zSig) F("regTrend", confidence(cvs.length, nL), { n: cvs.length, from: cvs[0], to: cvs[cvs.length - 1] });
    }
    return out;
  }

  // ---- textes des constats (ton : coach, honnête ; formulation selon la confiance) ----------
  function hedge(conf, sure, maybe) { return conf === "low" ? maybe : sure; }
  function s2(x) { var t = (Math.round(x * 100) / 100).toFixed(2); return isEn() ? t : t.replace(".", ","); }
  function pc(x) { return Math.round(x * 100) + (isEn() ? "%" : " %"); }
  function pr0(x) { return Math.round(x) + (isEn() ? "%" : " %"); }
  var REG_LABEL_FR = { very: "très régulier", good: "régulier", irregular: "irrégulier", very_irregular: "très irrégulier" };
  var REG_LABEL_EN = { very: "very consistent", good: "consistent", irregular: "inconsistent", very_irregular: "very inconsistent" };
  function findingText(f) {
    var d = f.data, c = f.conf;
    if (isEn()) switch (f.k) {
      case "radioCaveat": return "Reception problems were detected during this session" + (d.excluded ? " (" + d.excluded + " lap" + (d.excluded > 1 ? "s" : "") + " left out of the analysis)" : "") + ": it is less representative, and any slowdown is not blamed on your flying.";
      case "fewData": return "Not enough valid laps (" + d.n + ") to analyse this session.";
      case "firstSession": return "First session on this track with this drone: it becomes your reference point.";
      case "newPb": return "New record on this track with this drone: " + s2(d.best) + " s (−" + s2(d.d) + " s).";
      case "meanImproved": return hedge(c, "Your average lap is improving", "Your average lap seems to be improving") + ": −" + s2(d.d) + " s compared with your previous comparable sessions.";
      case "meanWorse": return hedge(c, "Your average lap is slower", "Your average lap seems slower") + " than usual (+" + s2(d.d) + " s).";
      case "meanWorseRadio": return "Slower average lap (+" + s2(d.d) + " s), but with reception problems: to be confirmed.";
      case "regBetter": return hedge(c, "You are more consistent", "You seem more consistent") + " than usual (variation " + pc(d.cv) + " vs " + pc(d.ref) + ").";
      case "regWorse": return hedge(c, "Your lap times are more spread out", "Your lap times seem more spread out") + " than usual (variation " + pc(d.cv) + " vs " + pc(d.ref) + ").";
      case "hardToRepeat": return "Your best lap is clearly faster than your median lap (" + pc(d.gap) + ") and only " + pc(d.good) + " of your laps come close: you can fly a very good lap, but you still struggle to repeat it.";
      case "unusual": return (d.dir === "tight" ? "Unusually consistent session" : "Unusually spread-out session") + " compared with your usual sessions (variation " + pc(d.cv) + " vs " + pc(d.usual) + " on average)" + (d.radio ? ", with reception problems" : "") + ".";
      case "progressTrend": return hedge(c, "Steady progress", "Likely progress") + " over your last " + d.n + " comparable sessions: about −" + s2(d.perSession) + " s per session on your median lap.";
      case "declineTrend": return hedge(c, "Your lap times are slowing down", "Your lap times seem to be slowing down") + " over your last " + d.n + " comparable sessions (+" + s2(d.perSession) + " s per session).";
      case "stagnation": return "Your performance is stable, but no new record for " + d.sessions + " comparable sessions.";
      case "regTrend": return hedge(c, "Your consistency is improving", "Your consistency seems to be improving") + " over " + d.n + " sessions.";
    }
    switch (f.k) {
      case "radioCaveat": return "Des problèmes de réception ont été détectés pendant cette session" + (d.excluded ? " (" + d.excluded + " tour" + (d.excluded > 1 ? "s" : "") + " écarté" + (d.excluded > 1 ? "s" : "") + " de l'analyse)" : "") + " : elle est moins représentative, une baisse éventuelle n'est pas attribuée au pilotage.";
      case "fewData": return "Pas assez de tours valides (" + d.n + ") pour analyser cette session.";
      case "firstSession": return "Première session sur cette piste avec ce drone : elle sert de point de référence.";
      case "newPb": return "Nouveau record sur cette piste avec ce drone : " + s2(d.best) + " s (−" + s2(d.d) + " s).";
      case "meanImproved": return hedge(c, "Ton temps moyen s'améliore", "Ton temps moyen semble s'améliorer") + " : −" + s2(d.d) + " s par rapport à tes sessions précédentes comparables.";
      case "meanWorse": return hedge(c, "Ton temps moyen est plus lent", "Ton temps moyen semble plus lent") + " que d'habitude (+" + s2(d.d) + " s).";
      case "meanWorseRadio": return "Temps moyen plus lent (+" + s2(d.d) + " s), mais avec des problèmes de réception : à confirmer.";
      case "regBetter": return hedge(c, "Tu es plus régulier", "Tu sembles plus régulier") + " que d'habitude (variation " + pc(d.cv) + " contre " + pc(d.ref) + ").";
      case "regWorse": return hedge(c, "Tes temps sont plus dispersés", "Tes temps semblent plus dispersés") + " que d'habitude (variation " + pc(d.cv) + " contre " + pc(d.ref) + ").";
      case "hardToRepeat": return "Ton meilleur tour est nettement plus rapide que ton tour médian (" + pc(d.gap) + ") et seuls " + pc(d.good) + " de tes tours en sont proches : tu sais faire un très bon tour, mais tu as encore du mal à le reproduire.";
      case "unusual": return (d.dir === "tight" ? "Session inhabituellement régulière" : "Session inhabituellement dispersée") + " par rapport à tes sessions habituelles (variation " + pc(d.cv) + " contre " + pc(d.usual) + " en moyenne)" + (d.radio ? ", avec des problèmes de réception" : "") + ".";
      case "progressTrend": return hedge(c, "Progression régulière", "Progression probable") + " sur tes " + d.n + " dernières sessions comparables : environ −" + s2(d.perSession) + " s par session sur ton tour médian.";
      case "declineTrend": return hedge(c, "Tes temps ralentissent", "Tes temps semblent ralentir") + " sur tes " + d.n + " dernières sessions comparables (+" + s2(d.perSession) + " s par session).";
      case "stagnation": return "Tes performances sont stables, mais aucun nouveau record depuis " + d.sessions + " sessions comparables.";
      case "regTrend": return hedge(c, "Ta régularité s'améliore", "Ta régularité semble s'améliorer") + " depuis " + d.n + " sessions.";
    }
    return f.k;
  }
  // Paires incompatibles : le moteur ne peut pas sortir les deux.
  var CONTRA = [["meanImproved", "meanWorse"], ["regBetter", "regWorse"], ["progressTrend", "declineTrend"], ["progressTrend", "stagnation"], ["meanWorse", "meanWorseRadio"]];
  function contradictions(findings) {
    var ks = findings.map(function (f) { return f.k; }), bad = [];
    CONTRA.forEach(function (p) { if (ks.indexOf(p[0]) >= 0 && ks.indexOf(p[1]) >= 0) bad.push(p); });
    return bad;
  }
  // Synthèse en une ou deux phrases (exemples de ton du cahier des charges).
  function conclusion(an) {
    if (!an) return "";
    var has = function (k) { return an.findings.some(function (f) { return f.k === k; }); };
    if (isEn()) {
      if (!an.cur.usable) return "Session too short to draw a conclusion.";
      if (has("firstSession")) return "First session in this context: these times become your starting point." + (has("hardToRepeat") ? " Your best lap is already much faster than your usual lap: consistency will be your first lever." : "");
      if ((has("newPb") || has("progressTrend")) && (has("regWorse") || has("hardToRepeat")))
        return "Your best lap is improving, but your lap times are still inconsistent. You seem able to fly very good laps, but you still struggle to repeat them.";
      if (has("regTrend") || (has("regBetter") && !has("regWorse")))
        return "Your consistency is improving. Keep favouring repeatable lines rather than chasing the record every lap.";
      if (has("stagnation"))
        return "Your performance is stable, but no new record has been set recently. A precise progress goal can help you break through a plateau.";
      if (has("declineTrend")) return "Your lap times have been slowing down for a few comparable sessions. First check whether something changed (drone, batteries, track, settings) before pushing the pace.";
      if (has("meanWorse") && has("radioCaveat")) return "Slower session, but disturbed by reception: it does not change your profile.";
      if (has("newPb")) return "New record! Check next session whether you can get close to it consistently.";
      if (has("meanImproved")) return "Your average lap is improving compared with your previous comparable sessions.";
      if (has("radioCaveat")) return "Session disturbed by reception: take its numbers with caution.";
      return "Session in line with your previous comparable sessions.";
    }
    if (!an.cur.usable) return "Session trop courte pour en tirer une conclusion.";
    if (has("firstSession")) return "Première session dans ce contexte : on garde ces temps comme point de départ." + (has("hardToRepeat") ? " Ton meilleur tour est déjà bien plus rapide que ton tour habituel : la régularité sera ton premier levier." : "");
    if ((has("newPb") || has("progressTrend")) && (has("regWorse") || has("hardToRepeat")))
      return "Ton meilleur tour progresse, mais tes temps restent irréguliers. Tu sembles capable de réaliser de très bons tours, mais tu as encore du mal à les reproduire.";
    if (has("regTrend") || (has("regBetter") && !has("regWorse")))
      return "Ta régularité s'améliore. Continue à privilégier des trajectoires reproductibles plutôt que de chercher systématiquement le record.";
    if (has("stagnation"))
      return "Tes performances sont stables, mais aucun nouveau record n'a été enregistré récemment. Un objectif de progression précis peut t'aider à franchir un palier.";
    if (has("declineTrend")) return "Tes temps ralentissent depuis quelques sessions comparables. Regarde d'abord si quelque chose a changé (drone, batteries, piste, réglages) avant de forcer le rythme.";
    if (has("meanWorse") && has("radioCaveat")) return "Session plus lente, mais perturbée par la réception : elle ne change pas ton profil.";
    if (has("newPb")) return "Nouveau record ! Vérifie à la prochaine session si tu peux t'en approcher régulièrement.";
    if (has("meanImproved")) return "Ton temps moyen progresse par rapport à tes sessions précédentes comparables.";
    if (has("radioCaveat")) return "Session perturbée par la réception : ses chiffres sont à prendre avec prudence.";
    return "Session dans la continuité de tes sessions précédentes comparables.";
  }

  // ---- profil d'apprentissage --------------------------------------------------------------
  function profile(history, pid, ctxSel) {
    var ps = pilotSessions(history, pid), ctxs = contexts(ps);
    var ctx = ctxSel && ctxs.some(function (c) { return c.key === ctxSel; }) ? ctxSel : (ctxs[0] && ctxs[0].key);
    var inCtx = ps.filter(function (x) { return x.ctx === ctx && x.usable; });
    var clean = inCtx.filter(function (x) { return !x.radio; });
    var recent = clean.slice(-5), allLaps = [];
    inCtx.forEach(function (x) { allLaps = allLaps.concat(x.valid); });
    var recLaps = []; recent.forEach(function (x) { recLaps = recLaps.concat(x.valid); });
    var rm = recLaps.length ? metrics(recLaps, null) : null;
    var pb = inCtx.length ? Math.min.apply(null, inCtx.map(function (x) { return x.m.best; })) : null;
    var cvs = clean.map(function (x) { return x.m.cv; }).filter(isNum);
    // stabilité entre sessions : variation des médianes de session
    var meds = clean.map(function (x) { return x.m.median; });
    var between = meds.length >= 3 ? sd(meds) / mean(meds) : null;
    // périodes de progression / stagnation (fenêtres glissantes de 4 sessions)
    var phases = [];
    for (var i = 0; i + 4 <= clean.length; i++) {
      var w = clean.slice(i, i + 4), sl = slope(w.map(function (x) { return x.m.median; }));
      var kind = sl && sl.t <= -K.zSig ? "progress" : sl && sl.t >= K.zSig ? "decline" : "flat";
      var last = phases[phases.length - 1];
      if (last && last.kind === kind) { last.to = w[3].date; last.sessions = i + 4 - last.i0; }
      else phases.push({ kind: kind, from: w[0].date, to: w[3].date, i0: i, sessions: 4 });
    }
    // pistes : régularité seulement (les temps ne se comparent pas d'une piste à l'autre)
    var byTrack = {}, byDrone = {};
    ps.forEach(function (x) {
      if (!x.usable || x.radio) return;
      var t = byTrack[x.track] || (byTrack[x.track] = { track: x.track, name: x.trackName || tr("Sans piste", "No track"), cvs: [], laps: 0, sessions: 0 });
      t.cvs.push(x.m.cv); t.laps += x.m.n; t.sessions++;
      if (x.track === (ctx || "").split("|")[0]) {
        var d = byDrone[x.dk] || (byDrone[x.dk] = { dk: x.dk, name: x.droneName, laps: [], sessions: 0, cvs: [] });
        d.laps = d.laps.concat(x.valid); d.sessions++; d.cvs.push(x.m.cv);
      }
    });
    var tracks = Object.keys(byTrack).map(function (k) { var t = byTrack[k]; return { track: t.track, name: t.name, sessions: t.sessions, laps: t.laps, cv: quantile(t.cvs.filter(isNum), 0.5), conf: confidence(t.sessions, t.laps) }; });
    var drones = Object.keys(byDrone).map(function (k) { var d = byDrone[k]; return { dk: d.dk, name: d.name, sessions: d.sessions, laps: d.laps.length, median: quantile(d.laps, 0.5), best: d.laps.length ? Math.min.apply(null, d.laps) : null, cv: quantile(d.cvs.filter(isNum), 0.5), conf: confidence(d.sessions, d.laps.length) }; });
    var regAll = quantile(cvs.slice(-5), 0.5);
    var weekly = series(inCtx, "week"), monthly = series(inCtx, "month");
    return {
      pid: pid, ctx: ctx, contexts: ctxs, sessions: inCtx.length, cleanSessions: clean.length, radioSessions: inCtx.length - clean.length,
      laps: allLaps.length, pb: pb, recent: rm, regularity: regClass(regAll), regCv: regAll,
      betweenSessions: between, fastShare: rm ? rm.fastShare : null, goodShare: rm ? rm.goodShare : null,
      phases: phases, tracks: tracks, drones: drones, weekly: weekly, monthly: monthly,
      conf: confidence(clean.length, allLaps.length),
      list: inCtx,
    };
  }
  // Séries par semaine / mois : meilleur, médiane, cv (sessions sans problème radio).
  function series(list, unit) {
    var by = {};
    list.forEach(function (x) {
      if (x.radio) return;
      var d = new Date(x.date), key;
      if (unit === "month") key = d.getUTCFullYear() * 100 + d.getUTCMonth();
      else { var t = Math.floor((x.date / 864e5 + 3) / 7); key = t; }   // semaines ISO approchées (lundi)
      var b = by[key] || (by[key] = { key: key, date: x.date, laps: [], sessions: 0 });
      b.laps = b.laps.concat(x.valid); b.sessions++; b.date = Math.min(b.date, x.date);
    });
    return Object.keys(by).map(function (k) { var b = by[k], m = metrics(b.laps, null); return { date: b.date, sessions: b.sessions, n: m.n, best: m.best, median: m.median, cv: m.cv }; })
      .sort(function (a, b) { return a.date - b.date; });
  }

  // ---- points forts / axes d'amélioration ---------------------------------------------------
  // Ponctuel (une session) ≠ récurrent (≥ 3 sessions) : seules les tendances récurrentes
  // deviennent des axes de travail ; une mauvaise session isolée ne change rien.
  function strengths(pr) {
    var S = [], W = [];
    var L = pr.list.filter(function (x) { return !x.radio; }), n = L.length;
    if (!n) return { strengths: S, weaknesses: W };
    var recent = L.slice(-6);
    var share = function (pred) { return recent.filter(pred).length / recent.length; };
    var conf = function (k) { return confidence(recent.length, recent.reduce(function (a, x) { return a + x.m.n; }, 0), k); };
    var regGood = share(function (x) { return x.m.cv != null && x.m.cv < K.reg[1]; });
    var regBad = share(function (x) { return x.m.cv != null && x.m.cv >= K.reg[2]; });
    var hard = share(function (x) { return x.m.n >= 8 && x.m.gapBest > 0.06 && x.m.goodShare < 0.2; });
    if (recent.length >= 3 && regGood >= 2 / 3) S.push({ k: "regular", conf: conf(regGood >= 0.8), data: { share: regGood, n: recent.length } });
    if (recent.length >= 3 && regBad >= 2 / 3) W.push({ k: "dispersed", conf: conf(regBad >= 0.8), data: { share: regBad, n: recent.length } });
    else if (recent.length && regBad > 0 && regBad < 2 / 3) W.push({ k: "dispersedOnce", conf: "low", data: { count: Math.round(regBad * recent.length), n: recent.length } });
    if (recent.length >= 3 && hard >= 0.5) W.push({ k: "hardToRepeat", conf: conf(hard >= 0.75), data: { share: hard, n: recent.length } });
    var repeat = share(function (x) { return x.m.goodShare != null && x.m.goodShare >= 0.4; });
    if (recent.length >= 3 && repeat >= 2 / 3) S.push({ k: "repeatable", conf: conf(), data: { share: repeat } });
    var sl = L.length >= 4 ? slope(L.slice(-8).map(function (x) { return x.m.median; })) : null;
    if (sl && sl.t <= -K.zSig) S.push({ k: "progressing", conf: confidence(Math.min(8, L.length), 0 + L.slice(-8).reduce(function (a, x) { return a + x.m.n; }, 0), Math.abs(sl.t) >= 3), data: { perSession: -sl.b } });
    var lastPbIdx = -1; L.forEach(function (x, i) { if (x.newPb) lastPbIdx = i; });
    if (L.length >= 5 && (!sl || Math.abs(sl.t) < K.zSig) && n - 1 - lastPbIdx >= K.stagnSessions) W.push({ k: "stagnating", conf: conf(), data: { sessions: n - 1 - lastPbIdx } });
    if (pr.betweenSessions != null && L.length >= 4) {
      if (pr.betweenSessions > 0.05) W.push({ k: "variableSessions", conf: conf(), data: { v: pr.betweenSessions } });
      else if (pr.betweenSessions < 0.02) S.push({ k: "stableSessions", conf: conf(), data: { v: pr.betweenSessions } });
    }
    if (pr.recent && pr.pb && pr.recent.fastShare >= 0.2 && recent.length >= 3) S.push({ k: "fastLaps", conf: conf(), data: { share: pr.recent.fastShare } });
    return { strengths: S, weaknesses: W };
  }
  var SW_TEXT_EN = {
    regular: function (d) { return "Good consistency: " + Math.round(d.share * d.n) + " of your last " + d.n + " sessions have a variation under 7%."; },
    repeatable: function () { return "Good at repeating your best times (at least 40% of your laps within 3% of your best, in most sessions)."; },
    progressing: function (d) { return "Steady progress: about −" + s2(d.perSession) + " s per session on your median lap."; },
    stableSessions: function (d) { return "Stable performance from one session to the next (" + pc(d.v) + " variation between sessions)."; },
    fastLaps: function (d) { return "Frequent fast laps: " + pc(d.share) + " of your recent laps are within 2% of your record."; },
    dispersed: function (d) { return "Very spread-out lap times in " + Math.round(d.share * d.n) + " of your last " + d.n + " sessions (variation ≥ 15%)."; },
    dispersedOnce: function (d) { return "Isolated very spread-out session(s) (" + d.count + " of " + d.n + "): a one-off for now, not a trend."; },
    hardToRepeat: function () { return "Hard to repeat your best laps: your best lap is often far from your usual lap."; },
    stagnating: function (d) { return "Progress has stalled: no new record for " + d.sessions + " comparable sessions."; },
    variableSessions: function (d) { return "Performance varies from one session to the next (" + pc(d.v) + " variation between sessions)."; },
  };
  var SW_TEXT_FR = {
    regular: function (d) { return "Bonne régularité : " + Math.round(d.share * d.n) + " de tes " + d.n + " dernières sessions ont une variation sous 7 %."; },
    repeatable: function () { return "Bonne capacité à reproduire tes meilleurs temps (au moins 40 % de tes tours à 3 % de ton meilleur, sur la plupart des sessions)."; },
    progressing: function (d) { return "Progression constante : environ −" + s2(d.perSession) + " s par session sur ton tour médian."; },
    stableSessions: function (d) { return "Performances stables d'une session à l'autre (" + pc(d.v) + " de variation entre sessions)."; },
    fastLaps: function (d) { return "Tours rapides fréquents : " + pc(d.share) + " de tes tours récents sont à 2 % de ton record."; },
    dispersed: function (d) { return "Temps au tour très dispersés sur " + Math.round(d.share * d.n) + " de tes " + d.n + " dernières sessions (variation ≥ 15 %)."; },
    dispersedOnce: function (d) { return "Session(s) isolée(s) très dispersée(s) (" + d.count + " sur " + d.n + ") : ponctuel pour l'instant, pas une tendance."; },
    hardToRepeat: function () { return "Difficulté à reproduire tes meilleurs tours : ton meilleur tour est souvent loin de ton tour habituel."; },
    stagnating: function (d) { return "Progression stagnante : pas de nouveau record depuis " + d.sessions + " sessions comparables."; },
    variableSessions: function (d) { return "Performances variables d'une session à l'autre (" + pc(d.v) + " de variation entre sessions)."; },
  };

  // ---- objectifs ---------------------------------------------------------------------------
  var GOAL_TYPES = ["regularity", "progression", "constance", "record", "endurance"];
  var LEVELS = ["easy", "medium", "hard"];
  // Données de référence d'un contexte : sessions propres récentes.
  function reference(ps, ctx, beforeDate) {
    var L = ps.filter(function (x) { return x.ctx === ctx && x.usable && !x.radio && (beforeDate == null || x.date < beforeDate); }).slice(-K.refSessions);
    var laps = []; L.forEach(function (x) { laps = laps.concat(x.valid); });
    if (laps.length < 6) return null;
    var m = metrics(laps, null);
    var pbAll = ps.filter(function (x) { return x.ctx === ctx && x.usable && (beforeDate == null || x.date < beforeDate); }).map(function (x) { return x.m.best; });
    var dev = laps.map(function (t) { return Math.abs(t - m.median); });
    var ranges = function (w) { var r = []; L.forEach(function (x) { for (var k = 0; k + w <= x.valid.length; k++) { var s = x.valid.slice(k, k + w); r.push(Math.max.apply(null, s) - Math.min.apply(null, s)); } }); return r; };
    var nLaps = L.map(function (x) { return x.valid.length; });
    return { sessions: L.length, laps: laps.length, list: L.map(function (x) { return x.valid; }), median: m.median, mean: m.mean, sd: m.sd, q25: m.q1, pb: Math.min.apply(null, pbAll),
             recentBest: Math.min.apply(null, L.slice(-3).map(function (x) { return x.m.best; })), dev: dev, ranges10: ranges(10), ranges6: ranges(6),
             typicalLaps: quantile(nLaps, 0.5), maxLaps: Math.max.apply(null, nLaps) };
  }
  function round05(x) { return Math.max(0.05, Math.round(x * 20) / 20); }
  function ceil05(x) { return Math.max(0.05, Math.ceil(x * 20 - 1e-9) / 20); }
  // Ce qu'il aurait fallu, session par session, pour réussir : la plus petite tolérance (ou plage)
  // permettant n tours de suite. Les niveaux en découlent : facile = réussi dans ~80 % de tes
  // sessions de référence, intermédiaire ~50 %, ambitieux ~25 %. Des cibles tirées de tes tours.
  function neededPerSession(list, n, fn) {
    var out = [];
    list.forEach(function (v) {
      var best = null;
      for (var k = 0; k + n <= v.length; k++) { var w = v.slice(k, k + n), need = fn(w); if (best === null || need < best) best = need; }
      if (best !== null) out.push(best);
    });
    return out;
  }
  var LEVEL_Q = [0.8, 0.5, 0.25];
  // Construit un objectif (type, niveau) à partir de la référence ; null si données insuffisantes.
  function makeGoal(type, level, ref, ctx) {
    if (!ref) return null;
    var li = LEVELS.indexOf(level); if (li < 0) li = 1;
    var g = { type: type, level: LEVELS[li], ctx: ctx, ref: { median: r2(ref.median), mean: r2(ref.mean), pb: r2(ref.pb), sessions: ref.sessions, laps: ref.laps } };
    if (type === "regularity") {
      g.n = [4, 5, 6][li]; g.center = r2(ref.median);
      var need = neededPerSession(ref.list, g.n, function (w) { return Math.max.apply(null, w.map(function (t) { return Math.abs(t - ref.median); })); });
      g.tol = Math.max(0.1, need.length >= 3 ? ceil05(quantile(need, LEVEL_Q[li])) : round05(quantile(ref.dev, [0.8, 0.6, 0.45][li])));
      g.basis = need.length >= 3 ? "sessions" : "laps";
    } else if (type === "progression") {
      // facile : le niveau de tes bonnes sessions ; intermédiaire : ta meilleure session ;
      // ambitieux : un peu mieux que ta meilleure session. Toujours un peu mieux que ta moyenne,
      // jamais plus rapide que le quart le plus rapide de tes tours (cible réaliste).
      var sm = ref.list.map(function (v) { return mean(v); });
      var tgt = sm.length >= 3 ? [quantile(sm, 0.35), Math.min.apply(null, sm), Math.min.apply(null, sm) - ref.mean * 0.005][li]
                               : ref.mean * (1 - [0.005, 0.01, 0.02][li]);
      tgt = Math.min(tgt, ref.mean - 0.03);
      tgt = Math.max(tgt, ref.q25);
      g.target = r2(tgt);
      g.delta = Math.max(0.01, r2(ref.mean - g.target)); g.minLaps = 8;
    } else if (type === "constance") {
      var w = ref.ranges10.length >= 3 ? 10 : 6, rs = w === 10 ? ref.ranges10 : ref.ranges6;
      if (rs.length < 2) return null;
      g.n = w;
      var needR = neededPerSession(ref.list, w, function (x) { return Math.max.apply(null, x) - Math.min.apply(null, x); });
      g.range = Math.max(0.1, needR.length >= 3 ? ceil05(quantile(needR, LEVEL_Q[li])) : round05(quantile(rs, 0.5) * [1.1, 0.95, 0.8][li]));
      g.basis = needR.length >= 3 ? "sessions" : "laps";
    } else if (type === "record") {
      g.target = r2([ref.recentBest, ref.pb * 1.002, ref.pb - 0.01][li]);
      if (li === 0 && ref.recentBest <= ref.pb * 1.002) g.target = r2(ref.pb * 1.01);
      g.pb = r2(ref.pb);
    } else if (type === "endurance") {
      var base = Math.max(10, Math.round(ref.typicalLaps || 10));
      g.laps = Math.round(base * [1, 1.3, 1.6][li]); g.fade = [0.03, 0.02, 0.01][li];
    } else return null;
    return g;
  }
  // Évalue un objectif sur une session préparée. { done, measured, margin (0 = juste, >0 = large), text }
  function evaluate(g, x) {
    var v = x.valid, res = { done: false, measured: null, margin: 0 };
    if (g.type === "regularity") {
      var best = 0, run = 0;
      v.forEach(function (t) { if (Math.abs(t - g.center) <= g.tol) { run++; best = Math.max(best, run); } else run = 0; });
      res.measured = best; res.done = best >= g.n; res.margin = best / g.n - 1;
    } else if (g.type === "progression") {
      if (v.length >= g.minLaps) { var m = mean(v); res.measured = r2(m); res.done = m <= g.target; res.margin = (g.target - m) / g.delta; }
    } else if (g.type === "constance") {
      var bestR = null;
      for (var k = 0; k + g.n <= v.length; k++) { var s = v.slice(k, k + g.n), r = Math.max.apply(null, s) - Math.min.apply(null, s); if (bestR === null || r < bestR) bestR = r; }
      res.measured = r2(bestR); res.done = bestR !== null && bestR <= g.range; res.margin = bestR === null ? -1 : (g.range - bestR) / g.range;
    } else if (g.type === "record") {
      var b = v.length ? Math.min.apply(null, v) : null;
      res.measured = r2(b); res.done = b !== null && b <= g.target; res.margin = b === null ? -1 : (g.target - b) / Math.max(0.05, g.target * 0.01);
    } else if (g.type === "endurance") {
      if (v.length >= g.laps) {
        var t3 = Math.floor(v.length / 3), a = mean(v.slice(0, t3)), z = mean(v.slice(v.length - t3));
        res.measured = { laps: v.length, fade: r3((z - a) / a) };
        res.done = (z - a) / a <= g.fade; res.margin = (g.fade - (z - a) / a) / g.fade;
      } else res.measured = { laps: v.length, fade: null };
    }
    return res;
  }
  var GOAL_NAME_FR = { regularity: "Régularité", progression: "Progression", constance: "Constance", record: "Record", endurance: "Endurance" };
  var GOAL_NAME_EN = { regularity: "Consistency", progression: "Progress", constance: "Tight laps", record: "Record", endurance: "Endurance" };
  var LEVEL_NAME_FR = { easy: "facile", medium: "intermédiaire", hard: "ambitieux" };
  var LEVEL_NAME_EN = { easy: "easy", medium: "intermediate", hard: "ambitious" };
  function goalText(g) {
    if (isEn()) switch (g.type) {
      case "regularity": return g.n + " laps in a row within ± " + s2(g.tol) + " s of your reference lap (" + s2(g.center) + " s).";
      case "progression": return "An average lap of " + s2(g.target) + " s or better over at least " + g.minLaps + " laps (your reference: " + s2(g.ref.mean) + " s).";
      case "constance": return g.n + " laps in a row with no more than " + s2(g.range) + " s between the fastest and the slowest.";
      case "record": return "A lap in " + s2(g.target) + " s or better (your record: " + s2(g.pb) + " s).";
      case "endurance": return "At least " + g.laps + " laps, with a last third no more than " + Math.round(g.fade * 100) + "% slower than the first.";
    }
    switch (g.type) {
      case "regularity": return g.n + " tours de suite à ± " + s2(g.tol) + " s de ton tour de référence (" + s2(g.center) + " s).";
      case "progression": return "Un temps moyen de " + s2(g.target) + " s ou mieux sur au moins " + g.minLaps + " tours (ta référence : " + s2(g.ref.mean) + " s).";
      case "constance": return g.n + " tours de suite sans dépasser " + s2(g.range) + " s d'écart entre le plus rapide et le plus lent.";
      case "record": return "Un tour en " + s2(g.target) + " s ou mieux (ton record : " + s2(g.pb) + " s).";
      case "endurance": return "Au moins " + g.laps + " tours, avec un dernier tiers pas plus de " + Math.round(g.fade * 100) + " % plus lent que le premier.";
    }
    return "";
  }
  function measuredText(g, e) {
    if (isEn()) {
      if (e.measured == null) return "not measurable in this session";
      switch (g.type) {
        case "regularity": return "best streak: " + e.measured + " lap" + (e.measured > 1 ? "s" : "");
        case "progression": return "average lap: " + s2(e.measured) + " s";
        case "constance": return "smallest spread over " + g.n + " laps: " + s2(e.measured) + " s";
        case "record": return "best lap: " + s2(e.measured) + " s";
        case "endurance": return e.measured.fade == null ? e.measured.laps + " laps (not enough)" : e.measured.laps + " laps, last third " + (e.measured.fade > 0 ? "+" : "") + Math.round(e.measured.fade * 100) + "%";
      }
      return "";
    }
    if (e.measured == null) return "pas mesurable sur cette session";
    switch (g.type) {
      case "regularity": return "meilleure série : " + e.measured + " tour" + (e.measured > 1 ? "s" : "");
      case "progression": return "temps moyen : " + s2(e.measured) + " s";
      case "constance": return "plus petit écart sur " + g.n + " tours : " + s2(e.measured) + " s";
      case "record": return "meilleur tour : " + s2(e.measured) + " s";
      case "endurance": return e.measured.fade == null ? e.measured.laps + " tours (pas assez)" : e.measured.laps + " tours, dernier tiers " + (e.measured.fade > 0 ? "+" : "") + Math.round(e.measured.fade * 100) + " %";
    }
    return "";
  }
  // Type d'objectif le plus utile, d'après les points faibles récurrents (puis les forts).
  function recommendType(pr, sw) {
    var w = sw.weaknesses.map(function (x) { return x.k; }), s = sw.strengths.map(function (x) { return x.k; });
    if (pr.sessions < 2) return { type: "regularity", why: "few" };
    if (w.indexOf("dispersed") >= 0) return { type: "regularity", why: "dispersed" };
    if (w.indexOf("hardToRepeat") >= 0) return { type: "constance", why: "hardToRepeat" };
    if (w.indexOf("variableSessions") >= 0) return { type: "constance", why: "variableSessions" };
    if (w.indexOf("stagnating") >= 0) return { type: "progression", why: "stagnating" };
    var fade = pr.list.slice(-6).map(function (x) { return x.m.fade; }).filter(isNum);
    if (fade.length >= 3 && fade.filter(function (f) { return f > 0.03; }).length / fade.length >= 2 / 3) return { type: "endurance", why: "fade" };
    if (s.indexOf("regular") >= 0 && s.indexOf("repeatable") >= 0) return { type: "record", why: "readyForSpeed" };
    if (pr.regularity === "irregular" || pr.regularity === "very_irregular") return { type: "regularity", why: "irregular" };
    return { type: "progression", why: "default" };
  }

  // ---- programmes ----------------------------------------------------------------------------
  // 4 séances ; chaque séance a des consignes et un objectif mesurable (calculé au moment où la
  // séance commence, sur les données à jour). Séance 4 : bilan contre le point de départ.
  var PROGRAMS_FR = {
    regularity: { name: "Améliorer la régularité", steps: [
      { type: "regularity", level: "easy", laps: 10, tips: ["Réalise au moins 10 tours.", "Ne cherche pas à battre ton record.", "Garde la même trajectoire à chaque tour, même un peu plus lente."] },
      { type: "constance", level: "easy", laps: 10, tips: ["Réalise au moins 10 tours.", "Essaie de réduire l'écart entre ton tour le plus rapide et le plus lent.", "Repère les portions où tu varies le plus et simplifie-les."] },
      { type: "regularity", level: "medium", laps: 12, tips: ["Introduis un peu de vitesse sur les portions que tu maîtrises.", "Conserve une bonne régularité : si un tour dérape, reviens à ta trajectoire de base."] },
      { type: "eval", laps: 10, tips: ["Vole normalement, au moins 10 tours.", "Le coach compare avec ta situation au début du programme."] } ] },
    progression: { name: "Gagner en vitesse", steps: [
      { type: "constance", level: "easy", laps: 10, tips: ["Stabilise d'abord ta trajectoire : 10 tours réguliers.", "Note mentalement les endroits où tu ralentis le plus."] },
      { type: "progression", level: "easy", laps: 10, tips: ["Accélère sur une seule portion de la piste à la fois.", "Garde le reste du tour identique."] },
      { type: "progression", level: "medium", laps: 12, tips: ["Étends l'accélération à une deuxième portion.", "Si tu crashes, reviens au rythme de la séance précédente."] },
      { type: "eval", laps: 10, tips: ["Vole normalement, au moins 10 tours.", "Le coach compare avec ta situation au début du programme."] } ] },
    constance: { name: "Reproduire ses bons tours", steps: [
      { type: "constance", level: "easy", laps: 10, tips: ["Vise des tours tous proches les uns des autres, pas le plus rapide.", "Après un très bon tour, refais exactement le même."] },
      { type: "regularity", level: "medium", laps: 10, tips: ["Prends ton tour habituel comme repère et reste autour.", "Respire entre les tours, garde le même rythme de manche."] },
      { type: "constance", level: "medium", laps: 12, tips: ["Même exercice sur plus de tours.", "Ajoute un peu de vitesse seulement si les tours restent groupés."] },
      { type: "eval", laps: 10, tips: ["Vole normalement, au moins 10 tours.", "Le coach compare avec ta situation au début du programme."] } ] },
    endurance: { name: "Tenir le rythme sur la durée", steps: [
      { type: "endurance", level: "easy", laps: 0, tips: ["Fais une session aussi longue que d'habitude, à un rythme que tu peux tenir.", "Garde de l'énergie pour la fin."] },
      { type: "regularity", level: "easy", laps: 12, tips: ["Travaille la régularité sur la deuxième moitié de la session.", "Change de batterie avant que la puissance ne baisse."] },
      { type: "endurance", level: "medium", laps: 0, tips: ["Session un peu plus longue.", "Dernier tiers au même rythme que le premier."] },
      { type: "eval", laps: 10, tips: ["Vole normalement, au moins 10 tours.", "Le coach compare avec ta situation au début du programme."] } ] },
  };  var PROGRAMS_EN = {
    regularity: { name: "Improve your consistency", steps: [
      { type: "regularity", level: "easy", laps: 10, tips: ["Fly at least 10 laps.", "Don't try to beat your record.", "Keep the same line every lap, even if it's a bit slower."] },
      { type: "constance", level: "easy", laps: 10, tips: ["Fly at least 10 laps.", "Try to reduce the gap between your fastest and slowest lap.", "Spot the sections where you vary most and simplify them."] },
      { type: "regularity", level: "medium", laps: 12, tips: ["Add a little speed on the sections you have mastered.", "Stay consistent: if a lap goes wrong, go back to your base line."] },
      { type: "eval", laps: 10, tips: ["Fly normally, at least 10 laps.", "The coach compares with where you were at the start of the programme."] } ] },
    progression: { name: "Get faster", steps: [
      { type: "constance", level: "easy", laps: 10, tips: ["First settle your line: 10 consistent laps.", "Make a mental note of where you slow down most."] },
      { type: "progression", level: "easy", laps: 10, tips: ["Speed up on one section of the track at a time.", "Keep the rest of the lap the same."] },
      { type: "progression", level: "medium", laps: 12, tips: ["Extend the speed-up to a second section.", "If you crash, go back to the pace of the previous session."] },
      { type: "eval", laps: 10, tips: ["Fly normally, at least 10 laps.", "The coach compares with where you were at the start of the programme."] } ] },
    constance: { name: "Repeat your good laps", steps: [
      { type: "constance", level: "easy", laps: 10, tips: ["Aim for laps all close to each other, not the fastest one.", "After a very good lap, fly exactly the same one again."] },
      { type: "regularity", level: "medium", laps: 10, tips: ["Use your usual lap as a reference and stay around it.", "Breathe between laps, keep the same heat rhythm."] },
      { type: "constance", level: "medium", laps: 12, tips: ["Same exercise over more laps.", "Add a little speed only if your laps stay grouped."] },
      { type: "eval", laps: 10, tips: ["Fly normally, at least 10 laps.", "The coach compares with where you were at the start of the programme."] } ] },
    endurance: { name: "Hold the pace over time", steps: [
      { type: "endurance", level: "easy", laps: 0, tips: ["Fly a session as long as usual, at a pace you can hold.", "Keep some energy for the end."] },
      { type: "regularity", level: "easy", laps: 12, tips: ["Work on consistency in the second half of the session.", "Change battery before the power drops."] },
      { type: "endurance", level: "medium", laps: 0, tips: ["A slightly longer session.", "Last third at the same pace as the first."] },
      { type: "eval", laps: 10, tips: ["Fly normally, at least 10 laps.", "The coach compares with where you were at the start of the programme."] } ] },
  };
  function PROGRAMS_() { return isEn() ? PROGRAMS_EN : PROGRAMS_FR; }

  PROGRAMS_FR.record = PROGRAMS_FR.progression; PROGRAMS_EN.record = PROGRAMS_EN.progression;
  function snapshot(ref) { return ref ? { median: r2(ref.median), mean: r2(ref.mean), cv: ref.sd && ref.mean ? r3(ref.sd / ref.mean) : null, pb: r2(ref.pb), laps: ref.laps } : null; }

  // ---- état du coach (persistant, versionné) -------------------------------------------------
  function emptyState() { return { v: STATE_VERSION, pilots: {} }; }
  function migrateState(st) {
    if (!st || typeof st !== "object" || !st.pilots || typeof st.pilots !== "object") return emptyState();
    if (!st.v) st.v = 1;   // les formats futurs se migrent ici, étape par étape
    Object.keys(st.pilots).forEach(function (pid) {
      var p = st.pilots[pid];
      if (!p || typeof p !== "object") { delete st.pilots[pid]; return; }
      p.goals = Array.isArray(p.goals) ? p.goals : [];
      p.done = Array.isArray(p.done) ? p.done : [];
      p.recos = Array.isArray(p.recos) ? p.recos : [];
      p.obs = Array.isArray(p.obs) ? p.obs : [];
      p.obsLog = Array.isArray(p.obsLog) ? p.obsLog : [];
      p.levels = p.levels && typeof p.levels === "object" ? p.levels : {};
      p.seen = Array.isArray(p.seen) ? p.seen : [];
      if (p.program && typeof p.program !== "object") p.program = null;
    });
    return st;
  }
  function pilotState(st, pid) {
    return st.pilots[pid] || (st.pilots[pid] = { goals: [], done: [], recos: [], obs: [], obsLog: [], levels: {}, seen: [], program: null });
  }
  function uid(prefix, date, n) { return prefix + Math.round(date).toString(36) + (n || 0).toString(36); }

  // Niveau proposé pour un type (adaptation : +1 après 2 réussites larges, −1 après 2 échecs).
  function levelFor(ps, type) { var l = ps.levels[type]; return l == null ? 0 : Math.max(0, Math.min(2, l)); }
  function adapt(ps, type, e, counted) {
    var a = ps.levels["_" + type] || (ps.levels["_" + type] = { win: 0, fail: 0 });
    var l = levelFor(ps, type), change = 0;
    if (!counted) return 0;
    if (e.done) { a.fail = 0; if (e.margin >= 0.25) a.win++; else a.win = 0; if (a.win >= 2 && l < 2) { l++; a.win = 0; change = 1; } }
    else { a.win = 0; a.fail++; if (a.fail >= 2 && l > 0) { l--; a.fail = 0; change = -1; } }
    ps.levels[type] = l;
    return change;
  }

  // Crée un objectif pour un pilote (type et niveau choisis, ou recommandés).
  function setGoal(state, history, pid, ctx, type, level, now) {
    var ps = pilotSessions(history, pid), pst = pilotState(state, pid);
    var ref = reference(ps, ctx, null);
    var g = makeGoal(type, level || LEVELS[levelFor(pst, type)], ref, ctx);
    if (!g) return null;
    g.id = uid("g", now, pst.goals.length + pst.done.length);
    g.created = now; g.attempts = 0; g.status = "active"; g.text = goalText(g);
    pst.goals = pst.goals.filter(function (x) { return !(x.ctx === ctx && x.type === type && x.status === "active" && !x.program); });
    pst.goals.push(g);
    return g;
  }

  // Démarre un programme dans un contexte.
  function startProgram(state, history, pid, ctx, kind, now) {
    var P = PROGRAMS_()[kind]; if (!P) return null;
    var ps = pilotSessions(history, pid), pst = pilotState(state, pid);
    var ref = reference(ps, ctx, null);
    pst.program = { kind: kind, name: P.name, ctx: ctx, started: now, step: 0, baseline: snapshot(ref), history: [], status: "active" };
    armStep(pst, ps, now);
    return pst.program;
  }
  function armStep(pst, ps, now) {
    var pr = pst.program; if (!pr || pr.status !== "active") return;
    var st = PROGRAMS_()[pr.kind].steps[pr.step];
    pr.stepAttempts = 0;
    pst.goals = pst.goals.filter(function (g) { return !(g.program && g.status === "active"); });
    if (st.type === "eval") { pr.goal = null; return; }
    var ref = reference(ps, pr.ctx, null);
    var g = makeGoal(st.type, LEVELS[Math.min(2, Math.max(levelFor(pst, st.type), LEVELS.indexOf(st.level)))], ref, pr.ctx);
    if (!g) { pr.goal = null; return; }
    if (st.type === "endurance" && st.laps) g.laps = Math.max(g.laps, st.laps);
    g.id = uid("p", now, pr.step); g.created = now; g.status = "active"; g.program = true; g.attempts = 0; g.text = goalText(g);
    pr.goal = g.id; pst.goals.push(g);
  }

  // ---- apprentissage : observations structurées --------------------------------------------
  // Chaque observateur renvoie null (pas assez étayé) ou { id, text, support, n, conf, value }.
  var OBSERVERS = {
    warmup: function (L) {
      var w = L.map(function (x) { return x.m.warmup; }).filter(isNum);
      if (w.length < 5) return null;
      var slower = w.filter(function (d) { return d > 0.02; }).length / w.length;
      if (slower < 0.7) return null;
      return { id: "warmup", text: tr("Tu es généralement plus rapide et plus régulier après quelques tours d'échauffement (3 premiers tours ≈ " + Math.round(quantile(w, 0.5) * 100) + " % plus lents, sur " + Math.round(slower * w.length) + " de " + w.length + " sessions).",
        "You are usually faster and more consistent after a few warm-up laps (first 3 laps ≈ " + Math.round(quantile(w, 0.5) * 100) + "% slower, in " + Math.round(slower * w.length) + " of " + w.length + " sessions)."), support: slower, n: w.length, value: r3(quantile(w, 0.5)) };
    },
    fade: function (L) {
      var f = L.map(function (x) { return x.m.fade; }).filter(isNum);
      if (f.length < 4) return null;
      var share = f.filter(function (d) { return d > 0.03; }).length / f.length;
      if (share < 0.7) return null;
      return { id: "fade", text: tr("Tes temps baissent souvent en fin de session longue (dernier tiers ≈ " + Math.round(quantile(f, 0.5) * 100) + " % plus lent sur " + Math.round(share * f.length) + " de " + f.length + " sessions).",
        "Your times often drop at the end of a long session (last third ≈ " + Math.round(quantile(f, 0.5) * 100) + "% slower in " + Math.round(share * f.length) + " of " + f.length + " sessions)."), support: share, n: f.length, value: r3(quantile(f, 0.5)) };
    },
    trackStable: function (L) {
      var by = {};
      L.forEach(function (x) { (by[x.track] = by[x.track] || { name: x.trackName || tr("Sans piste", "No track"), cvs: [] }).cvs.push(x.m.cv); });
      var t = Object.keys(by).map(function (k) { return { k: k, name: by[k].name, cvs: by[k].cvs.filter(isNum) }; }).filter(function (x) { return x.cvs.length >= 3; });
      if (t.length < 2) return null;
      t.forEach(function (x) { x.med = quantile(x.cvs, 0.5); });
      t.sort(function (a, b) { return a.med - b.med; });
      if (t[0].med > t[t.length - 1].med * 0.7) return null;
      return { id: "trackStable:" + t[0].k, text: tr("Tes performances sont plus stables sur la piste « " + t[0].name + " » (variation " + Math.round(t[0].med * 100) + " % contre " + Math.round(t[t.length - 1].med * 100) + " % sur « " + t[t.length - 1].name + " »).",
        "Your performance is more stable on the “" + t[0].name + "” track (variation " + Math.round(t[0].med * 100) + "% vs " + Math.round(t[t.length - 1].med * 100) + "% on “" + t[t.length - 1].name + "”)."), support: 1 - t[0].med / t[t.length - 1].med, n: t[0].cvs.length + t[t.length - 1].cvs.length, value: r3(t[0].med) };
    },
    droneBetter: function (L) {
      var by = {};
      L.forEach(function (x) { var k = x.track + "|" + x.dk; (by[k] = by[k] || { track: x.track, trackName: x.trackName, dk: x.dk, name: x.droneName || tr("Sans drone", "No drone"), laps: [], s: 0 }); by[k].laps = by[k].laps.concat(x.valid); by[k].s++; });
      var best = null;
      var groups = Object.keys(by).map(function (k) { return by[k]; }).filter(function (g) { return g.s >= 3; });
      groups.forEach(function (a) { groups.forEach(function (b) {
        if (a === b || a.track !== b.track) return;
        var w = welch(b.laps, a.laps);   // a - b
        if (w && w.z <= -K.zSig * 1.5 && -w.rel >= 0.02 && (!best || w.rel < best.w.rel)) best = { a: a, b: b, w: w };
      }); });
      if (!best) return null;
      return { id: "drone:" + best.a.track + ":" + best.a.dk, text: tr("Sur « " + (best.a.trackName || "cette piste") + " », tu es plus rapide avec « " + best.a.name + " » qu'avec « " + best.b.name + " » (tour moyen −" + s2(-best.w.d) + " s, " + best.a.s + " et " + best.b.s + " sessions).",
        "On “" + (best.a.trackName || "this track") + "”, you are faster with “" + best.a.name + "” than with “" + best.b.name + "” (average lap −" + s2(-best.w.d) + " s, " + best.a.s + " and " + best.b.s + " sessions)."), support: Math.min(1, -best.w.z / 6), n: best.a.s + best.b.s, value: r2(-best.w.d) };
    },
    regThenRecord: function (L) {
      // Records battus après une session plus régulière que d'habitude, comparé au taux de base.
      var cvMed = quantile(L.map(function (x) { return x.m.cv; }).filter(isNum), 0.5);
      if (cvMed == null) return null;
      var pbAfterReg = 0, regSessions = 0, pbAfterOther = 0, other = 0;
      for (var i = 1; i < L.length; i++) {
        if (L[i].ctx !== L[i - 1].ctx || L[i - 1].m.cv == null) continue;
        if (L[i - 1].m.cv < cvMed) { regSessions++; if (L[i].newPb) pbAfterReg++; } else { other++; if (L[i].newPb) pbAfterOther++; }
      }
      if (pbAfterReg + pbAfterOther < 4 || regSessions < 4 || other < 4) return null;
      var a = pbAfterReg / regSessions, b = pbAfterOther / other;
      if (a < 2 * b || a - b < 0.2) return null;
      return { id: "regThenRecord", text: tr("Tu bats plus souvent ton record juste après une session régulière (" + Math.round(a * 100) + " % des cas, contre " + Math.round(b * 100) + " % sinon).",
        "You beat your record more often right after a consistent session (" + Math.round(a * 100) + "% of cases, vs " + Math.round(b * 100) + "% otherwise)."), support: a - b, n: regSessions + other, value: r2(a - b) };
    },
  };
  function observe(ps) {
    var L = ps.filter(function (x) { return x.usable && !x.radio; });
    var out = [];
    Object.keys(OBSERVERS).forEach(function (k) {
      var o = OBSERVERS[k](L);
      if (o) { o.conf = confidence(o.n, L.reduce(function (a, x) { return a + x.m.n; }, 0)); out.push(o); }
    });
    return out;
  }
  // Met à jour les observations : ajout, correction, retrait (avec journal).
  function updateObservations(pst, ps, now) {
    var fresh = observe(ps), byId = {};
    fresh.forEach(function (o) { byId[o.id] = o; });
    var changes = [];
    pst.obs.forEach(function (o) {
      var f = byId[o.id];
      if (!f) { changes.push({ at: now, id: o.id, what: "removed", text: o.text }); }
      else if (Math.abs((f.value || 0) - (o.value || 0)) > 0.01 || f.conf !== o.conf) { changes.push({ at: now, id: o.id, what: "updated", text: f.text, before: o.text }); }
    });
    fresh.forEach(function (f) { if (!pst.obs.some(function (o) { return o.id === f.id; })) changes.push({ at: now, id: f.id, what: "added", text: f.text }); });
    pst.obs = fresh.map(function (f) { var old = pst.obs.filter(function (o) { return o.id === f.id; })[0]; f.since = old ? old.since : now; f.updated = now; return f; });
    pst.obsLog = pst.obsLog.concat(changes).slice(-60);
    return changes;
  }

  // ---- recommandation principale (observé → pourquoi → quoi faire → comment mesurer) --------
  function recommendation(pr, sw, an, goal) {
    var rt = recommendType(pr, sw), med = pr.recent ? pr.recent.median : null;
    var T = {
      few: { obs: "Tu as encore peu de sessions dans ce contexte (" + pr.sessions + ").", why: "Le coach a besoin de quelques sessions comparables pour connaître ton niveau habituel et proposer des objectifs justes.", act: "Fais 2 ou 3 sessions d'au moins 10 tours sur la même piste avec le même drone, à ton rythme.", meas: "Quand ton profil affiche une confiance « moyenne », les objectifs se calent sur tes vrais temps." },
      dispersed: { obs: "Tes temps au tour sont très dispersés sur la plupart de tes dernières sessions" + (pr.regCv ? " (variation ≈ " + pc(pr.regCv) + ")" : "") + ".", why: "Tant que les tours varient beaucoup, tes records dépendent de la chance : une trajectoire reproductible fait baisser ton temps moyen plus sûrement qu'un tour isolé.", act: "Session de régularité : vise ton tour habituel" + (med ? " (" + s2(med) + " s)" : "") + ", pas ton record, et garde la même trajectoire.", meas: "Ta variation par session doit baisser ; l'objectif « régularité » compte tes séries de tours proches de ta référence." },
      irregular: { obs: "Ta régularité récente est moyenne" + (pr.regCv ? " (variation ≈ " + pc(pr.regCv) + ")" : "") + ".", why: "Des tours plus groupés rendent ta progression mesurable et tes records reproductibles.", act: "Enchaîne des tours au même rythme en gardant la même trajectoire.", meas: "Variation par session sous 7 % ; séries de tours dans l'objectif « régularité »." },
      hardToRepeat: { obs: "Ton meilleur tour est souvent bien plus rapide que ton tour habituel, et peu de tours s'en approchent.", why: "Tu as déjà le niveau pour ces bons tours : savoir les refaire est ce qui fera progresser ton temps moyen.", act: "Après chaque très bon tour, essaie de refaire exactement le même au tour suivant ; travaille des séries de tours groupés.", meas: "Part de tes tours à 3 % de ton meilleur (affichée dans le bilan) et objectif « constance »." },
      variableSessions: { obs: "Ton niveau change beaucoup d'une session à l'autre.", why: "Des sessions irrégulières rendent difficile de savoir ce qui marche.", act: "Garde les mêmes conditions quelques sessions (même drone, mêmes réglages, échauffement de 3 tours) et vise des tours groupés.", meas: "Variation entre sessions (profil) en baisse ; objectif « constance »." },
      stagnating: { obs: "Tes temps sont stables mais sans nouveau record depuis plusieurs sessions comparables.", why: "Un palier se franchit mieux avec une cible précise qu'en cherchant le record à chaque tour.", act: "Objectif « progression » : baisser ton temps moyen d'une petite valeur calculée sur tes tours, en accélérant une portion de piste à la fois.", meas: "Ton temps moyen par session, comparé à ta référence." },
      fade: { obs: "Tes temps baissent souvent en fin de session.", why: "La fatigue ou la batterie peuvent coûter du temps sur les derniers tours.", act: "Objectif « endurance » : garde un rythme que tu peux tenir, change de batterie avant la baisse de puissance.", meas: "Écart entre le dernier et le premier tiers de la session." },
      readyForSpeed: { obs: "Tu es régulier et tu reproduis bien tes bons tours.", why: "C'est le bon moment pour chercher de la vitesse sans perdre ta régularité.", act: "Objectif « record » : vise un tour légèrement plus rapide que ton meilleur, en gardant tes séries groupées.", meas: "Meilleur tour du contexte et part de tours rapides." },
      default: { obs: "Ton niveau est stable dans ce contexte.", why: "Une petite cible de progression permet de mesurer tes progrès.", act: "Objectif « progression » : baisser légèrement ton temps moyen.", meas: "Ton temps moyen par session, comparé à ta référence." },
    };
    if (isEn()) T = {
      few: { obs: "You still have few sessions in this context (" + pr.sessions + ").", why: "The coach needs a few comparable sessions to learn your usual level and suggest fair goals.", act: "Fly 2 or 3 sessions of at least 10 laps on the same track with the same drone, at your own pace.", meas: "Once your profile shows “medium” confidence, goals are based on your real times." },
      dispersed: { obs: "Your lap times are very spread out in most of your recent sessions" + (pr.regCv ? " (variation ≈ " + pc(pr.regCv) + ")" : "") + ".", why: "As long as laps vary a lot, your records depend on luck: a repeatable line lowers your average lap more surely than a one-off lap.", act: "Consistency session: aim for your usual lap" + (med ? " (" + s2(med) + " s)" : "") + ", not your record, and keep the same line.", meas: "Your variation per session should drop; the “consistency” goal counts your streaks of laps close to your reference." },
      irregular: { obs: "Your recent consistency is average" + (pr.regCv ? " (variation ≈ " + pc(pr.regCv) + ")" : "") + ".", why: "Tighter laps make your progress measurable and your records repeatable.", act: "Chain laps at the same pace, keeping the same line.", meas: "Variation per session under 7%; lap streaks in the “consistency” goal." },
      hardToRepeat: { obs: "Your best lap is often much faster than your usual lap, and few laps come close.", why: "You already have the level for those good laps: being able to repeat them is what will improve your average lap.", act: "After every very good lap, try to fly exactly the same one on the next lap; work on streaks of grouped laps.", meas: "Share of your laps within 3% of your best (shown in the report) and the “tight laps” goal." },
      variableSessions: { obs: "Your level changes a lot from one session to the next.", why: "Uneven sessions make it hard to know what works.", act: "Keep the same conditions for a few sessions (same drone, same settings, 3 warm-up laps) and aim for grouped laps.", meas: "Variation between sessions (profile) going down; “tight laps” goal." },
      stagnating: { obs: "Your times are stable but without a new record for several comparable sessions.", why: "A plateau is easier to break with a precise target than by chasing the record every lap.", act: "“Progress” goal: lower your average lap by a small amount calculated from your laps, speeding up one section of the track at a time.", meas: "Your average lap per session, compared with your reference." },
      fade: { obs: "Your times often drop at the end of the session.", why: "Fatigue or the battery can cost time on the last laps.", act: "“Endurance” goal: keep a pace you can hold, change battery before the power drops.", meas: "Gap between the last and the first third of the session." },
      readyForSpeed: { obs: "You are consistent and you repeat your good laps well.", why: "It's the right time to look for speed without losing your consistency.", act: "“Record” goal: aim for a lap slightly faster than your best, keeping your streaks grouped.", meas: "Best lap in this context and share of fast laps." },
      default: { obs: "Your level is stable in this context.", why: "A small progress target lets you measure your progress.", act: "“Progress” goal: lower your average lap slightly.", meas: "Your average lap per session, compared with your reference." },
    };
    var t = T[rt.why] || T["default"];
    var conf = rt.why === "few" ? "low" : ((sw.weaknesses.concat(sw.strengths).filter(function (x) { return x.k === rt.why; })[0] || {}).conf || pr.conf);
    return { type: rt.type, why: rt.why, observed: t.obs, important: t.why, action: t.act, measure: t.meas, conf: conf, goal: goal ? goal.text : null };
  }

  // ---- traitement d'une session terminée (appelé après chaque session) --------------------
  // Idempotent : une session déjà traitée pour ce pilote ne l'est pas deux fois.
  function clean(h) { return (h || []).filter(function (s) { return s && typeof s === "object" && isNum(s.date) && Array.isArray(s.pilots); }); }
  function onSession(state, history, sid, now) {
    state = migrateState(state);
    history = clean(history);
    var s = (history || []).filter(function (x) { return x.id === sid; })[0];
    if (!s) return { state: state, results: [] };
    var results = [];
    s.pilots.forEach(function (p) {
      if (!p.pid) return;
      var pst = pilotState(state, p.pid);
      if (pst.seen.indexOf(sid) >= 0) return;
      pst.seen = pst.seen.concat([sid]).slice(-400);
      var ps = pilotSessions(history, p.pid);
      var x = ps.filter(function (y) { return y.sid === sid; })[0];
      if (!x) return;
      var an = analyseSession(ps, sid);
      var res = { pid: p.pid, sid: sid, goals: [], levelChanges: [], program: null }, adapted = {};
      // objectifs actifs du même contexte
      pst.goals.forEach(function (g) {
        if (g.status !== "active" || g.ctx !== x.ctx || g.created > s.date) return;
        var e = evaluate(g, x);
        var counted = !x.radio || e.done;   // une session perturbée par la réception ne compte pas comme échec
        if (!counted || (e.measured == null && !e.done)) { res.goals.push({ id: g.id, type: g.type, text: g.text, done: false, counted: false, measured: measuredText(g, e) }); return; }
        g.attempts++;
        // une session ne fait bouger le niveau d'un type d'objectif qu'une fois
        var ch = adapted[g.type] ? 0 : adapt(pst, g.type, e, true);
        adapted[g.type] = true;
        if (ch) res.levelChanges.push({ type: g.type, change: ch });
        res.goals.push({ id: g.id, type: g.type, text: g.text, done: e.done, counted: true, measured: measuredText(g, e), margin: r2(e.margin) });
        if (e.done) { g.status = "done"; g.doneAt = s.date; g.doneSid = sid; pst.done = pst.done.concat([g]).slice(-80); }
      });
      pst.goals = pst.goals.filter(function (g) { return g.status === "active"; });
      // programme
      var pr = pst.program;
      if (pr && pr.status === "active" && pr.ctx === x.ctx && x.usable) {
        var stp = PROGRAMS_()[pr.kind].steps[pr.step];
        var entry = { at: s.date, sid: sid, step: pr.step };
        if (stp.type === "eval") {
          var ref = reference(ps, pr.ctx, null);
          // bilan : la séance d'évaluation elle-même, comparée au point de départ du programme
          entry.eval = { before: pr.baseline, after: { median: r2(x.m.median), mean: r2(x.m.mean), cv: r3(x.m.cv), pb: r2(Math.min(x.m.best, (ref && ref.pb) || Infinity)), laps: x.m.n } };
          entry.result = "evaluated"; pr.status = "completed"; pr.ended = s.date; pr.evaluation = entry.eval;
        } else {
          var gr = res.goals.filter(function (r) { return r.id === pr.goal; })[0];
          if (gr && gr.done) { entry.result = "done"; pr.step++; armStep(pst, ps, s.date); }
          else if (gr && gr.counted) {
            entry.result = "notYet"; pr.stepAttempts = (pr.stepAttempts || 0) + 1;
            if (pr.stepAttempts >= 2) { entry.result = "eased"; armStep(pst, ps, s.date); entry.easedTo = (pst.goals.filter(function (g) { return g.id === pr.goal; })[0] || {}).level; }
          } else entry.result = "notCounted";
        }
        pr.history = pr.history.concat([entry]).slice(-40);
        res.program = entry;
      }
      // observations et recommandation
      res.obsChanges = updateObservations(pst, ps, s.date);
      var prof = profile(history, p.pid, x.ctx), sw = strengths(prof);
      var curGoal = pst.goals.filter(function (g) { return g.ctx === x.ctx; })[0];
      var reco = recommendation(prof, sw, an, curGoal);
      reco.at = s.date; reco.sid = sid; reco.ctx = x.ctx; reco.conclusion = conclusion(an);
      pst.recos = pst.recos.concat([reco]).slice(-100);
      res.reco = reco; res.analysis = an; results.push(res);
    });
    return { state: state, results: results };
  }

  // Rejoue tout l'historique (après une restauration, ou pour vérifier la reproductibilité).
  function rebuild(history, now) {
    var state = emptyState();
    var H = clean(history).slice().sort(function (a, b) { return a.date - b.date; });
    H.forEach(function (s) { state = onSession(state, H.filter(function (x) { return x.date <= s.date; }), s.id, s.date).state; });
    return state;
  }

  return {
    VERSION: STATE_VERSION, K: K, GOAL_TYPES: GOAL_TYPES, LEVELS: LEVELS, get PROGRAMS() { return PROGRAMS_(); }, get GOAL_NAME() { return isEn() ? GOAL_NAME_EN : GOAL_NAME_FR; }, get LEVEL_NAME() { return isEn() ? LEVEL_NAME_EN : LEVEL_NAME_FR; }, get REG_LABEL() { return isEn() ? REG_LABEL_EN : REG_LABEL_FR; }, OBSERVERS: OBSERVERS,
    stats: { mean: mean, sd: sd, quantile: quantile, slope: slope, welch: welch },
    prepare: prepare, metrics: metrics, pilotSessions: pilotSessions, contexts: contexts, confidence: confidence, regClass: regClass,
    analyseSession: analyseSession, findingText: findingText, conclusion: conclusion, contradictions: contradictions,
    profile: profile, strengths: strengths, get SW_TEXT() { return isEn() ? SW_TEXT_EN : SW_TEXT_FR; }, reference: reference, makeGoal: makeGoal, evaluate: evaluate, goalText: goalText, measuredText: measuredText,
    recommendType: recommendType, recommendation: recommendation, observe: observe,
    emptyState: emptyState, migrateState: migrateState, pilotState: pilotState, setGoal: setGoal, startProgram: startProgram, onSession: onSession, rebuild: rebuild,
  };
});
