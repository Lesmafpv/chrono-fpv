// FPVGate C5MK - logique de données de l'appli Android (v3.11), sans interface :
//   statistiques des tours, identifiants permanents des pilotes (et migration des
//   anciennes sessions), session en cours (sauvegarde continue et récupération),
//   tableau de bord et comparateur.
// ES5, sans DOM : chargée par la page (window.C5Data) et par les tests (Node).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.C5Data = factory();
})(this, function () {
  "use strict";
  // Langue de l'interface (AN-32) ; sans page (tests Node), le français.
  function L(fr, en) { return typeof window !== "undefined" && window.C5LANG === "en" ? en : fr; }

  var SCHEMA = 2;               // version du format de l'historique
  var NEAR_PB = 0.05;           // « proche du record » : au plus 5 % plus lent
  var MIN_LAPS = 15;            // en dessous : statistique peu fiable
  var MIN_SESSIONS = 2;

  function isNum(x) { return typeof x === "number" && isFinite(x); }
  function validLaps(a) { return (a || []).filter(function (t) { return isNum(t) && t > 0; }); }

  // ---- statistiques ---------------------------------------------------------------------
  function quantile(sorted, q) {
    if (!sorted.length) return null;
    var pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }
  function consec(laps, n) {
    n = n || 3;
    var best = null;
    for (var k = 0; k + n <= laps.length; k++) {
      var s = 0;
      for (var j = k; j < k + n; j++) s += laps[j];
      if (best === null || s < best) best = s;
    }
    return best;
  }
  // Toutes les mesures d'une liste de tours. sd : écart-type d'échantillon (n-1).
  function stats(lapsIn, pb) {
    var laps = validLaps(lapsIn), n = laps.length;
    var out = { n: n, best: null, worst: null, mean: null, median: null, sd: null, q1: null, q3: null, iqr: null, cv: null, consec3: null, nearPb: null, nearPbN: 0 };
    if (!n) return out;
    var sorted = laps.slice().sort(function (a, b) { return a - b; });
    var sum = 0; laps.forEach(function (t) { sum += t; });
    out.best = sorted[0]; out.worst = sorted[n - 1]; out.mean = sum / n;
    out.median = quantile(sorted, 0.5); out.q1 = quantile(sorted, 0.25); out.q3 = quantile(sorted, 0.75); out.iqr = out.q3 - out.q1;
    if (n > 1) {
      var ss = 0; laps.forEach(function (t) { ss += (t - out.mean) * (t - out.mean); });
      out.sd = Math.sqrt(ss / (n - 1)); out.cv = out.sd / out.mean;
    }
    out.consec3 = consec(laps, 3);
    var ref = isNum(pb) ? pb : out.best;
    out.nearPbN = laps.filter(function (t) { return t <= ref * (1 + NEAR_PB); }).length;
    out.nearPb = out.nearPbN / n;
    return out;
  }
  // Niveau de confiance d'un indicateur, d'après le nombre de tours et de sessions.
  function reliability(nLaps, nSessions) {
    if (nLaps >= MIN_LAPS * 2 && nSessions >= 3) return "good";
    if (nLaps >= MIN_LAPS && nSessions >= 1) return "ok";
    return "low";
  }

  // « Premier à N tours » (1.0 RC) : le tour 1 va du GO au premier passage. Parti de la grille, c'est un tour
  // partiel : il compte pour la course, jamais pour les records ni les statistiques. Les sessions récentes le
  // disent (goLap) ; pour celles d'avant, on le reconnaît quand le temps total est la somme des tours.
  function startLap(mode, p) {
    if (mode !== "race" || !p || !Array.isArray(p.laps) || !p.laps.length) return false;
    if (typeof p.goLap === "boolean") return p.goLap;
    if (!isNum(p.total)) return false;
    var sum = 0; p.laps.forEach(function (t) { sum += t; });
    return Math.abs(p.total - sum) < 0.02;
  }
  function recLaps(mode, p) { var l = p && Array.isArray(p.laps) ? p.laps : []; return startLap(mode, p) ? l.slice(1) : l; }

  // ---- historique : lecture prudente --------------------------------------------------------
  // 1.1.1 : rien n'est jamais supprimé en silence. Une session est soit valide, soit réparée (cas
  // sûrs : date écrite en texte, identifiant ou nom de pilote manquant, identifiant en double),
  // soit invalide : elle est alors rendue à part (invalid, avec ses données brutes) pour que la
  // page la mette en quarantaine, jamais effacée. Même contrôle pour l'export et la restauration
  // (c5-backup.js utilise validateSession).
  var MAX_LAP_S = 86400;
  function sessionLabel(s, index) {
    var d = s && isNum(s.date) ? new Date(s.date) : null;
    return L("session n° " + (index + 1),
        "session no. " + (index + 1)) + (s && s.id !== undefined ? " (id " + s.id + ")" : "") +
      (d && !isNaN(d.getTime()) ? L(" du " + d.toISOString().slice(0, 10),
        " of " + d.toISOString().slice(0, 10)) : "");
  }
  // Rend { ok, repairs: [texte], problems: [texte], session } : session = copie réparée (si ok).
  function validateSession(s0, index) {
    var problems = [], repairs = [];
    if (!s0 || typeof s0 !== "object" || Array.isArray(s0)) return { ok: false, problems: [L("n'est pas une session",
        "isn't a session")], repairs: repairs };
    var s = JSON.parse(JSON.stringify(s0));
    if (!isNum(s.date)) {
      var parsed = typeof s.date === "string" ? Date.parse(s.date) : NaN;
      if (isFinite(parsed) && parsed > 0) { s.date = parsed; repairs.push(L("date écrite en texte, convertie",
        "date written as text, converted")); }
      else problems.push(L("date absente ou illisible",
        "date missing or unreadable"));
    } else if (s.date <= 0) problems.push(L("date impossible",
        "impossible date"));
    if (s.id === undefined || s.id === null || s.id === "") {
      if (isNum(s.date)) { s.id = s.date; repairs.push(L("identifiant manquant, recréé d'après la date",
        "missing identifier, rebuilt from the date")); }
      else problems.push(L("identifiant manquant",
        "missing identifier"));
    }
    if (!Array.isArray(s.pilots)) problems.push(L("liste des pilotes absente",
        "pilot list missing"));
    else s.pilots.forEach(function (p, j) {
      if (!p || typeof p !== "object" || Array.isArray(p)) { problems.push(L("pilote n° " + (j + 1) + " illisible",
        "pilot no. " + (j + 1) + " unreadable")); return; }
      if (typeof p.name !== "string" || !p.name) { p.name = "Pilote " + (j + 1); repairs.push(L("nom du pilote n° " + (j + 1) + " manquant",
        "name of pilot no. " + (j + 1) + " missing")); }
      if (!Array.isArray(p.laps)) { problems.push(L("pilote « " + p.name + " » sans liste de tours",
        "pilot “" + p.name + "” without a lap list")); return; }
      p.laps.forEach(function (l, k) {
        if (typeof l !== "number" || !isFinite(l) || l <= 0 || l > MAX_LAP_S)
          problems.push(L("pilote « " + p.name + " », tour n° " + (k + 1) + " : temps impossible (" + String(l) + ")",
        "pilot “" + p.name + "”, lap no. " + (k + 1) + ": impossible time (" + String(l) + ")"));
      });
      if (p.total !== undefined && p.total !== null && !(isNum(p.total) && p.total >= 0)) problems.push(L("pilote « " + p.name + " » : temps total impossible",
        "pilot “" + p.name + "”: impossible total time"));
    });
    return { ok: problems.length === 0, problems: problems, repairs: repairs, session: problems.length ? null : s };
  }
  // Contrôle d'une liste entière : valides (réparées comprises), invalides, doublons.
  function checkSessions(v) {
    var list = [], invalid = [], repaired = [], duplicates = [], seen = {};
    v.forEach(function (s0, i) {
      var r = validateSession(s0, i);
      if (!r.ok) { invalid.push({ index: i, label: sessionLabel(s0, i), problems: r.problems, raw: s0 }); return; }
      var s = r.session, key = typeof s.id + ":" + s.id;
      if (seen[key] !== undefined) {
        var first = list[seen[key]];
        if (JSON.stringify(first) === JSON.stringify(s)) { duplicates.push({ index: i, label: sessionLabel(s, i), identical: true, raw: s0 }); return; }
        var n = 2;
        while (seen[typeof s.id + ":" + s.id + "-" + n] !== undefined) n++;
        s.id = String(s.id) + "-" + n;
        r.repairs.push(L("identifiant déjà utilisé par une autre session, renommé « " + s.id + " »",
        "identifier already used by another session, renamed “" + s.id + "”"));
        duplicates.push({ index: i, label: sessionLabel(s, i), identical: false });
        key = typeof s.id + ":" + s.id;
      }
      seen[key] = list.length;
      list.push(s);
      if (r.repairs.length) repaired.push({ index: i, label: sessionLabel(s, i), what: r.repairs });
    });
    return { list: list, invalid: invalid, repaired: repaired, duplicates: duplicates };
  }
  // Retourne { ok, list, dropped, invalid, repaired, duplicates, clean, error }. Une liste
  // illisible n'est jamais remplacée par [] : l'appelant garde le texte d'origine.
  function parseHistory(raw) {
    if (raw === null || raw === undefined || raw === "") return { ok: true, list: [] };
    try {
      var v = JSON.parse(raw);
      if (!Array.isArray(v)) return { ok: false, list: [], error: "not-an-array" };
      var c = checkSessions(v);
      var removed = c.invalid.length + c.duplicates.filter(function (d) { return d.identical; }).length;
      return { ok: true, list: c.list, dropped: removed, invalid: c.invalid, repaired: c.repaired, duplicates: c.duplicates,
               clean: !c.invalid.length && !c.repaired.length && !c.duplicates.length };
    } catch (e) {
      return { ok: false, list: [], error: "json" };
    }
  }
  // Ajoute ou remplace une session (même id) : jamais de doublon.
  function upsert(history, s, max) {
    var out = history.filter(function (x) { return x.id !== s.id; });
    out.push(s);
    out.sort(function (a, b) { return a.date - b.date; });
    while (max && out.length > max) out.shift();
    return out;
  }

  // ---- identifiants permanents des pilotes ------------------------------------------------
  function newId(prefix) { return prefix + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }

  // Migration unique de l'historique (schéma 1 -> 2).
  //  - chaque pilote configuré (cfgPilots, avec id) entre dans le registre ;
  //  - un ancien enregistrement sans pid est rattaché au pilote configuré du même nom
  //    (marqué pidBy:"name", corrigeable) ; sinon un pilote « ancien » est créé par nom ;
  //    jamais deux pilotes d'une même session sur le même identifiant ;
  //  - le drone est rattaché par son id, ou par son nom s'il existe un seul drone de ce nom.
  // Ne supprime rien et ne modifie aucun temps.
  function migrate(history, registry, cfgPilots, drones) {
    var reg = (registry || []).slice(), report = { pilotsCreated: 0, byName: 0, dronesByName: 0, sessions: history.length };
    var byId = {}; reg.forEach(function (p) { byId[p.id] = p; });
    (cfgPilots || []).forEach(function (p) {
      if (p.id && !byId[p.id]) { byId[p.id] = { id: p.id, name: p.name }; reg.push(byId[p.id]); }
    });
    var nameIndex = function (name, exclude) {
      var cands = reg.filter(function (p) { return p.name === name && exclude.indexOf(p.id) < 0; });
      return cands.length ? cands[0] : null;
    };
    var droneByName = {};
    (drones || []).forEach(function (d) { (droneByName[d.name] = droneByName[d.name] || []).push(d); });
    var out = history.map(function (s0) {
      var s = JSON.parse(JSON.stringify(s0));
      var used = [];
      s.pilots.forEach(function (p) {
        if (p.pid && byId[p.pid]) { used.push(p.pid); return; }
        if (p.pid && !byId[p.pid]) {   // identifiant inconnu : on le garde et on l'enregistre
          byId[p.pid] = { id: p.pid, name: p.name }; reg.push(byId[p.pid]); used.push(p.pid); return;
        }
        var m = nameIndex(p.name, used);
        if (!m) { m = { id: newId("p"), name: p.name, legacy: true }; byId[m.id] = m; reg.push(m); report.pilotsCreated++; }
        p.pid = m.id; p.pidBy = "name"; report.byName++; used.push(m.id);
        if (!p.drone && p.droneName && droneByName[p.droneName] && droneByName[p.droneName].length === 1) {
          p.drone = droneByName[p.droneName][0].id; p.droneBy = "name"; report.dronesByName++;
        }
      });
      s.schema = SCHEMA;
      if (!s.status) s.status = "completed";
      return s;
    });
    return { history: out, registry: reg, report: report };
  }

  // Corrections manuelles : détacher les sessions rattachées par le nom, ou fusionner.
  function detachByName(history, registry, pid) {
    var src = registry.filter(function (p) { return p.id === pid; })[0];
    var np = { id: newId("p"), name: (src ? src.name : "?"), legacy: true };
    var n = 0;
    var h = history.map(function (s) {
      var s2 = s;
      s.pilots.forEach(function (p, i) {
        if (p.pid === pid && p.pidBy === "name") { if (s2 === s) s2 = JSON.parse(JSON.stringify(s)); s2.pilots[i].pid = np.id; n++; }
      });
      return s2;
    });
    return { history: h, registry: n ? registry.concat([np]) : registry, moved: n, pilot: np };
  }
  function mergePilots(history, registry, fromPid, intoPid) {
    if (fromPid === intoPid) return { history: history, registry: registry, moved: 0 };
    var n = 0;
    var h = history.map(function (s) {
      if (s.pilots.some(function (p) { return p.pid === intoPid; }) && s.pilots.some(function (p) { return p.pid === fromPid; })) return s;   // même session : impossible
      var s2 = s;
      s.pilots.forEach(function (p, i) {
        if (p.pid === fromPid) { if (s2 === s) s2 = JSON.parse(JSON.stringify(s)); s2.pilots[i].pid = intoPid; s2.pilots[i].pidBy = "merge"; n++; }
      });
      return s2;
    });
    var left = h.some(function (s) { return s.pilots.some(function (p) { return p.pid === fromPid; }); });
    return { history: h, registry: left ? registry : registry.filter(function (p) { return p.id !== fromPid; }), moved: n };
  }

  // ---- session en cours : sauvegarde continue et récupération --------------------------
  // Instantané minimal et vérifiable d'une session en cours.
  function liveSnapshot(o) {
    return {
      kind: "c5x-live", v: 1, id: o.id, status: "running", startedAt: o.startedAt, savedAt: o.savedAt,
      mode: o.mode, lapsToWin: o.lapsToWin, timeMin: o.timeMin, elapsedS: isNum(o.elapsedS) ? o.elapsedS : null,
      track: o.track || null, trackName: o.trackName || null, gate: o.gate || null, gateName: o.gateName || null,
      pilots: o.pilots.map(function (p) {
        return { pid: p.pid || null, name: p.name, ch: p.ch, mhz: p.mhz, drone: p.drone || null, droneName: p.droneName || null, laps: validLaps(p.laps), goLap: !!p.goLap };
      }),
    };
  }
  function parseLive(raw) {
    if (!raw) return null;
    try {
      var s = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (!s || s.kind !== "c5x-live" || !isNum(s.id) || !Array.isArray(s.pilots)) return null;
      s.pilots.forEach(function (p) { p.laps = validLaps(p.laps); });
      return s;
    } catch (e) { return null; }
  }
  // Le plus récent des deux exemplaires (fichier natif, stockage de la page).
  function newerLive(a, b) {
    if (!a) return b || null; if (!b) return a;
    if (a.id !== b.id) return (a.savedAt || 0) >= (b.savedAt || 0) ? a : b;
    var la = a.pilots.reduce(function (x, p) { return x + p.laps.length; }, 0), lb = b.pilots.reduce(function (x, p) { return x + p.laps.length; }, 0);
    if (la !== lb) return la > lb ? a : b;
    return (a.savedAt || 0) >= (b.savedAt || 0) ? a : b;
  }
  // Une session interrompue -> entrée d'historique (statut « interrupted »).
  function liveToHistory(live, status) {
    return {
      id: live.id, date: live.startedAt || live.savedAt, schema: SCHEMA, status: status || "interrupted",
      mode: live.mode, lapsToWin: live.lapsToWin, timeMin: live.timeMin, interruptedAt: live.savedAt,
      track: live.track || undefined, trackName: live.trackName || undefined, gate: live.gate || undefined, gateName: live.gateName || undefined,
      pilots: live.pilots.map(function (p) {
        return { pid: p.pid, name: p.name, ch: p.ch, mhz: p.mhz, drone: p.drone, droneName: p.droneName, laps: p.laps.slice(), goLap: live.mode === "race" ? !!p.goLap : undefined, total: null };
      }),
    };
  }
  function liveLapCount(live) { return live ? live.pilots.reduce(function (x, p) { return x + p.laps.length; }, 0) : 0; }
  // Peut-on reprendre ? Seulement en mode chronométré pas encore terminé, ou sans limite.
  function canResume(live, connected) {
    if (!live || !connected) return false;
    if (live.mode === "timed" || live.mode === "bestlap" || live.mode === "consec3")
      return isNum(live.elapsedS) && live.elapsedS < (live.timeMin || 3) * 60 - 5;
    if (live.mode === "race") return live.pilots.some(function (p) { return p.laps.length < live.lapsToWin; });
    return true;
  }

  // ---- tableau de bord et comparateur ---------------------------------------------------------
  // Filtre : { pid, drone, track ("*" ou id, "" = sans piste), from, to, mode ("*", "practice", "race", "timed"…) }
  function rows(history, f) {
    f = f || {};
    var out = [];
    history.forEach(function (s) {
      if (f.from && s.date < f.from) return;
      if (f.to && s.date > f.to) return;
      if (f.mode && f.mode !== "*" && (f.mode === "racing" ? s.mode === "practice" : s.mode !== f.mode)) return;
      var tr = s.track || "";
      if (f.track !== undefined && f.track !== "*" && tr !== f.track) return;
      s.pilots.forEach(function (p) {
        var laps = validLaps(recLaps(s.mode, p));
        if (!laps.length) return;
        if (f.pid && p.pid !== f.pid) return;
        if (f.drone && (p.drone || ("n:" + (p.droneName || ""))) !== f.drone) return;
        out.push({ sid: s.id, date: s.date, mode: s.mode, track: tr, trackName: s.trackName || "", pid: p.pid, name: p.name,
                   drone: p.drone || ("n:" + (p.droneName || "")), droneName: p.droneName || "", laps: laps, status: s.status || "completed" });
      });
    });
    return out;
  }
  // Agrégat d'un ensemble de lignes : stats globales + séries par session.
  function aggregate(rs) {
    var all = [], sessions = {}, tracks = {};
    rs.forEach(function (r) { all = all.concat(r.laps); sessions[r.sid] = true; tracks[r.track] = true; });
    var st = stats(all);
    // jamais à cheval sur deux sessions (AN-14) : le meilleur de chaque session, puis le meilleur de tous
    st.consec3 = rs.reduce(function (b, r) { var c = consec(r.laps, 3); return c !== null && (b === null || c < b) ? c : b; }, null);
    var series = rs.slice().sort(function (a, b) { return a.date - b.date; }).map(function (r) {
      var x = stats(r.laps, st.best);
      return { date: r.date, sid: r.sid, n: x.n, best: x.best, mean: x.mean, median: x.median, sd: x.sd, nearPb: x.nearPb, consec3: x.consec3 };
    });
    var nS = Object.keys(sessions).length;
    return { stats: st, nLaps: all.length, nSessions: nS, nTracks: Object.keys(tracks).length, series: series, reliability: reliability(all.length, nS) };
  }
  // Tendance : moyenne des k dernières sessions moins celle des k premières, pour une mesure.
  // null si trop peu de données (au moins 4 sessions et MIN_LAPS tours de chaque côté).
  function trend(series, key) {
    var pts = series.filter(function (p) { return isNum(p[key]); });
    if (pts.length < 4) return null;
    var k = Math.min(3, Math.floor(pts.length / 2));
    var a = pts.slice(0, k), b = pts.slice(-k);
    var lapsA = a.reduce(function (x, p) { return x + p.n; }, 0), lapsB = b.reduce(function (x, p) { return x + p.n; }, 0);
    if (lapsA < MIN_LAPS || lapsB < MIN_LAPS) return null;
    var m = function (l) { return l.reduce(function (x, p) { return x + p[key]; }, 0) / l.length; };
    return { delta: m(b) - m(a), k: k, lapsA: lapsA, lapsB: lapsB };
  }
  // Comparaison de deux ensembles (pilotes ou drones) sur les mêmes filtres.
  // Les deux doivent être sur une seule et même piste, sinon warn « tracks ».
  function compare(history, fa, fb) {
    var ra = rows(history, fa), rb = rows(history, fb);
    var A = aggregate(ra), B = aggregate(rb);
    var warn = [];
    var ta = {}, tb = {};
    ra.forEach(function (r) { ta[r.track] = 1; }); rb.forEach(function (r) { tb[r.track] = 1; });
    var tracks = Object.keys(ta).concat(Object.keys(tb)).filter(function (t, i, a) { return a.indexOf(t) === i; });
    if (tracks.length > 1) warn.push("tracks");
    var ma = {}, mb = {};
    ra.forEach(function (r) { ma[r.mode] = 1; }); rb.forEach(function (r) { mb[r.mode] = 1; });
    if (Object.keys(ma).join() !== Object.keys(mb).join() && A.nLaps && B.nLaps) warn.push("modes");
    if (A.reliability === "low" || B.reliability === "low") warn.push("few");
    var keys = ["best", "mean", "median", "sd", "consec3"];
    var diff = {};
    keys.forEach(function (k) {
      var a = A.stats[k], b = B.stats[k];
      diff[k] = isNum(a) && isNum(b) ? { delta: b - a, winner: a === b ? null : (a < b ? "a" : "b") } : null;   // plus petit = mieux
    });
    return { a: A, b: B, diff: diff, warn: warn };
  }

  return {
    SCHEMA: SCHEMA, NEAR_PB: NEAR_PB, MIN_LAPS: MIN_LAPS,
    startLap: startLap, recLaps: recLaps,
    stats: stats, consec: consec, quantile: quantile, reliability: reliability,
    parseHistory: parseHistory, validateSession: validateSession, checkSessions: checkSessions, upsert: upsert, newId: newId,
    migrate: migrate, detachByName: detachByName, mergePilots: mergePilots,
    liveSnapshot: liveSnapshot, parseLive: parseLive, newerLive: newerLive, liveToHistory: liveToHistory, liveLapCount: liveLapCount, canResume: canResume,
    rows: rows, aggregate: aggregate, trend: trend, compare: compare,
  };
});
