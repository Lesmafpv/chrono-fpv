/* Chrono FPV (appli Android non officielle pour FPVGate C5MK) — sauvegarde complète.
 * Fichier JSON versionné, empreinte SHA-256, contrôle de chaque donnée, restauration
 * tout-ou-rien. Aucun accès au navigateur ici : la page fournit le stockage (get/set/remove),
 * les tests Node l'utilisent tel quel (src/test/js/backup.test.mjs).
 * Licence du projet : CC BY-NC-SA 4.0 (FPVGate C5MK © Louis Hitchcock), usage non commercial.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.C5Backup = factory();
})(this, function () {
  "use strict";
  // Langue de l'interface (AN-32) ; sans page (tests Node), le français.
  function L(fr, en) { return typeof window !== "undefined" && window.C5LANG === "en" ? en : fr; }

  var FORMAT = "chrono-fpv-backup";
  var FORMAT_VERSION = 1;        // version du format de ce fichier
  var MIN_READER = 1;            // plus ancienne version du format capable de lire ce fichier
  var SUPPORTED = 1;             // ce que cette version de l'appli sait lire

  // Données de l'utilisateur. Rien d'autre n'est exporté : pas la session en cours
  // (temporaire), pas les copies de sécurité, pas le cache des firmwares (retéléchargeable),
  // jamais la clé API (c5x.fwApiKey : un secret technique).
  var KEYS = {
    "c5mk.timer":  { what: "pilotes, canaux, drone de chaque pilote, sensibilité, seuils, temps minimum, voix, mode de course", type: "object", check: checkCfg },
    "c5x.prefs":   { what: "thème, couleurs, affichage, voix, OSD, piste choisie, analyse de réception", type: "object" },
    "c5x.history": { what: "historique des sessions (tours, statistiques, réception)", type: "array", check: checkHistory },
    "c5x.history.quarantine": { what: "sessions abîmées mises de côté, avec leurs données d'origine", type: "array" },
    "c5x.calLog":  { what: "journal des 10 dernières calibrations de la gate, sans le signal (diagnostic)", type: "array" },
    "c5x.pilots":  { what: "fiches pilotes et leurs identifiants permanents", type: "array", check: checkIdList },
    "c5x.schema":  { what: "version du format de l'historique", type: "number" },
    "c5x.drones":  { what: "drones et leurs identifiants permanents", type: "array", check: checkIdList },
    "c5x.gates":   { what: "modèles de gate", type: "array" },
    "c5x.tracks":  { what: "pistes", type: "array", check: checkIdList },
    "c5x.coach":   { what: "Coach FPV : objectifs, programme, observations et recommandations de chaque pilote", type: "object", check: checkCoach },
  };
  var EXCLUDED = ["c5x.live", "c5x.history.bak-v1", "c5x.history.unreadable", "c5x.fwApiKey"];

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function checkCfg(v) {
    if (v.pilots !== undefined) {
      if (!Array.isArray(v.pilots)) return L("la liste des pilotes n'est pas une liste",
        "the pilot list isn't a list");
      for (var i = 0; i < v.pilots.length; i++) {
        var p = v.pilots[i];
        if (!isObj(p) || typeof p.name !== "string" || typeof p.mhz !== "number") return L("pilote n° " + (i + 1) + " incomplet",
        "pilot no. " + (i + 1) + " incomplete");
      }
    }
    return null;
  }
  // 1.1.1 : même contrôle que l'appli à l'ouverture de l'historique (c5-data.js validateSession).
  // Une session abîmée ne bloque plus la restauration : elle est mise de côté (quarantaine) et
  // signalée, jamais effacée. Seule une liste qui n'est pas une liste est refusée (typeOk).
  function data() {
    if (typeof module === "object" && module.exports && typeof require === "function") return require("./c5-data.js");
    return typeof C5Data !== "undefined" ? C5Data : null;
  }
  function checkHistory() { return null; }
  function historyIssues(hist) {
    var D = data();
    if (!D || !D.checkSessions) return null;
    return D.checkSessions(hist);
  }
  function checkCoach(v) {
    if (!isObj(v.pilots)) return L("état du coach sans pilotes",
        "coach data without pilots");
    return null;
  }
  // Identifiants (AN-08) : un vrai identifiant ne contient jamais de caractère HTML. Un fichier qui en porte
  // un a été fabriqué ou modifié : il est refusé en entier.
  var ID_FIELDS = { id: 1, pid: 1, track: 1, drone: 1, gate: 1 };
  function badId(v) {
    if (Array.isArray(v)) return v.some(badId);
    if (!isObj(v)) return false;
    return Object.keys(v).some(function (k) {
      return ID_FIELDS[k] && typeof v[k] === "string" ? /[<>"'&`\u0000-\u001f]/.test(v[k]) : badId(v[k]);
    });
  }
  function checkIdList(v) {
    var seen = {};
    for (var i = 0; i < v.length; i++) {
      var x = v[i];
      if (!isObj(x) || typeof x.id !== "string" || !x.id || typeof x.name !== "string") return "élément n° " + (i + 1) + " sans identifiant ou sans nom";
      if (seen[x.id]) return "identifiant en double : " + x.id;
      seen[x.id] = 1;
    }
    return null;
  }
  function typeOk(spec, v) {
    if (spec.type === "array") return Array.isArray(v);
    if (spec.type === "object") return isObj(v);
    if (spec.type === "number") return typeof v === "number" && isFinite(v);
    return true;
  }

  // ---- empreinte -----------------------------------------------------------------------------
  // JSON à clés triées : la même donnée donne toujours le même texte, donc la même empreinte.
  function stable(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return "[" + v.map(function (x) { return x === undefined ? "null" : stable(x); }).join(",") + "]";
    return "{" + Object.keys(v).filter(function (k) { return v[k] !== undefined; }).sort().map(function (k) { return JSON.stringify(k) + ":" + stable(v[k]); }).join(",") + "}";
  }
  function utf8(s) {
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) { var d = s.charCodeAt(i + 1); if (d >= 0xDC00 && d <= 0xDFFF) { c = 0x10000 + ((c - 0xD800) << 10) + (d - 0xDC00); i++; } }
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xC0 | c >> 6, 0x80 | c & 63);
      else if (c < 0x10000) out.push(0xE0 | c >> 12, 0x80 | c >> 6 & 63, 0x80 | c & 63);
      else out.push(0xF0 | c >> 18, 0x80 | c >> 12 & 63, 0x80 | c >> 6 & 63, 0x80 | c & 63);
    }
    return out;
  }
  var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  function sha256(str) {
    var b = utf8(str), n = b.length;
    b.push(0x80);
    while (b.length % 64 !== 56) b.push(0);
    var hi = Math.floor(n / 0x20000000), lo = (n * 8) >>> 0;
    b.push(hi >>> 24 & 255, hi >>> 16 & 255, hi >>> 8 & 255, hi & 255, lo >>> 24 & 255, lo >>> 16 & 255, lo >>> 8 & 255, lo & 255);
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], w = new Array(64);
    for (var o = 0; o < b.length; o += 64) {
      for (var t = 0; t < 16; t++) w[t] = (b[o + 4 * t] << 24 | b[o + 4 * t + 1] << 16 | b[o + 4 * t + 2] << 8 | b[o + 4 * t + 3]) | 0;
      for (t = 16; t < 64; t++) {
        var x = w[t - 15], y = w[t - 2];
        var s0 = (x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ (x >>> 3), s1 = (y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ (y >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      var a = H[0], bb = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (t = 0; t < 64; t++) {
        var S1 = (e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7), ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[t] + w[t]) | 0;
        var S0 = (a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10), mj = (a & bb) ^ (a & c) ^ (bb & c);
        var t2 = (S0 + mj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + bb) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(function (v) { return ("00000000" + (v >>> 0).toString(16)).slice(-8); }).join("");
  }

  // ---- création ------------------------------------------------------------------------------
  function counts(data) {
    var cfg = data["c5mk.timer"] || {}, hist = data["c5x.history"] || [];
    var reg = data["c5x.pilots"] || [];
    var laps = 0; hist.forEach(function (s) { (s.pilots || []).forEach(function (p) { laps += (p.laps || []).length; }); });
    return {
      pilots: reg.length || (cfg.pilots || []).length,
      pilotsOnTimer: (cfg.pilots || []).length,
      drones: (data["c5x.drones"] || []).length,
      tracks: (data["c5x.tracks"] || []).length,
      gates: (data["c5x.gates"] || []).length,
      sessions: hist.length,
      laps: laps,
    };
  }
  // store.get(key) -> texte ou null. Retourne { text, file, problems } ; une donnée
  // illisible sur ce téléphone n'est pas exportée en silence : elle est signalée.
  function build(store, app, now) {
    var data = {}, problems = [];
    Object.keys(KEYS).forEach(function (k) {
      var raw = store.get(k);
      if (raw === null || raw === undefined || raw === "") return;
      try {
        var v = JSON.parse(raw);
        if (!typeOk(KEYS[k], v)) { problems.push(k); return; }
        data[k] = v;
      } catch (e) { problems.push(k); }
    });
    var file = {
      format: FORMAT, formatVersion: FORMAT_VERSION, minReaderVersion: MIN_READER,
      app: { name: "Chrono FPV", version: app && app.version || "", versionCode: app && app.versionCode || 0 },
      createdAt: new Date(now || Date.now()).toISOString(),
      counts: counts(data),
      contains: Object.keys(data),
      data: data,
    };
    file.integrity = { algorithm: "SHA-256", value: sha256(stable(withoutIntegrity(file))) };
    return { file: file, text: JSON.stringify(file, null, 1), problems: problems };
  }
  function withoutIntegrity(f) {
    var o = {};
    Object.keys(f).forEach(function (k) { if (k !== "integrity") o[k] = f[k]; });
    return o;
  }

  // ---- évolutions du format ------------------------------------------------------------------
  // Un fichier d'un format plus ancien est mis à jour étape par étape avant la restauration.
  // MIGRATIONS[n] transforme un fichier du format n en format n+1. (Le format 1 est le premier.)
  var MIGRATIONS = {};

  // ---- lecture et contrôle -------------------------------------------------------------------
  // Retourne { ok, error, file, summary, warnings }. ok=false : rien ne doit être restauré.
  function inspect(text) {
    var f;
    try { f = typeof text === "string" ? JSON.parse(text) : text; } catch (e) { return fail(L("Ce fichier n'est pas une sauvegarde lisible (texte JSON abîmé ou incomplet).",
        "This file isn't a readable backup (damaged or incomplete JSON text).")); }
    if (!isObj(f) || f.format !== FORMAT) return fail(L("Ce fichier n'est pas une sauvegarde Chrono FPV.",
        "This file isn't a Chrono FPV backup."));
    var v = Number(f.formatVersion);
    if (!isFinite(v) || v < 1) return fail(L("Version de format inconnue.",
        "Unknown format version."));
    var warnings = [];
    if (v > SUPPORTED) {
      if (!(Number(f.minReaderVersion) <= SUPPORTED))
        return fail(L("Cette sauvegarde vient d'une version plus récente de l'appli (format " + v + ") : mets l'appli à jour pour la restaurer.",
        "This backup comes from a newer version of the app (format " + v + "): update the app to restore it."));
      warnings.push(L("Sauvegarde d'une version plus récente : les données inconnues de cette version seront ignorées.",
        "Backup from a newer version: data unknown to this version will be ignored."));
    }
    if (!isObj(f.integrity) || f.integrity.algorithm !== "SHA-256" || typeof f.integrity.value !== "string")
      return fail(L("Empreinte de contrôle absente : impossible de vérifier que le fichier est complet.",
        "Checksum missing: can't verify that the file is complete."));
    if (sha256(stable(withoutIntegrity(f))) !== f.integrity.value.toLowerCase())
      return fail(L("Le fichier a été modifié ou est abîmé (empreinte de contrôle différente). Rien n'a été restauré.",
        "The file was changed or is damaged (checksum mismatch). Nothing was restored."));
    if (!isObj(f.data)) return fail(L("Le fichier ne contient pas de données.",
        "The file contains no data."));
    // migrations du format, sur une copie
    f = JSON.parse(JSON.stringify(f));
    for (var step = v; step < FORMAT_VERSION; step++) {
      if (!MIGRATIONS[step]) return fail(L("Format " + step + " non pris en charge.",
        "Format " + step + " not supported."));
      f = MIGRATIONS[step](f);
    }
    // chaque donnée attendue : bon type et contenu cohérent ; une seule erreur bloque tout
    var bad = [];
    Object.keys(KEYS).forEach(function (k) {
      if (!(k in f.data)) return;
      var val = f.data[k];
      if (!typeOk(KEYS[k], val)) { bad.push(k + L(" : type inattendu",
        ": unexpected type")); return; }
      var why = KEYS[k].check ? KEYS[k].check(val) : null;
      if (!why && k !== "c5x.history.quarantine" && badId(val)) why = L("identifiant non valide",
        "invalid identifier");
      if (why) bad.push(k + " : " + why);
    });
    if (bad.length) return fail(L("Données abîmées dans la sauvegarde : " + bad.join(" ; ") + ". Rien n'a été restauré.",
        "Damaged data in the backup: " + bad.join("; ") + ". Nothing was restored."));
    // historique : sessions abîmées mises de côté, réparations sûres appliquées, tout est signalé
    var setAside = [];
    if (Array.isArray(f.data["c5x.history"])) {
      var hc = historyIssues(f.data["c5x.history"]);
      if (hc && (hc.invalid.length || hc.repaired.length || hc.duplicates.length)) {
        var now = Date.now();
        hc.invalid.forEach(function (x) { setAside.push({ at: now, why: "invalid", label: x.label, problems: x.problems, raw: x.raw }); });
        hc.duplicates.filter(function (d) { return d.identical; }).forEach(function (d) { setAside.push({ at: now, why: "duplicate", label: d.label, problems: [L("copie identique d'une autre session",
        "identical copy of another session")], raw: d.raw }); });
        f.data["c5x.history"] = hc.list;
        if (setAside.length) {
          f.data["c5x.history.quarantine"] = (Array.isArray(f.data["c5x.history.quarantine"]) ? f.data["c5x.history.quarantine"] : []).concat(setAside);
          warnings.push(setAside.length + L(" session(s) abîmée(s) ou en double seront mises de côté (pas effacées) : ",
        " damaged or duplicate session(s) will be set aside (not deleted): ") +
            setAside.slice(0, 5).map(function (x) { return x.label + " — " + x.problems.slice(0, 2).join(", "); }).join(" ; ") +
            (setAside.length > 5 ? " ; …" : "") + ".");
        }
        if (hc.repaired.length) warnings.push(hc.repaired.length + L(" session(s) réparée(s) : ",
        " session(s) repaired: ") +
          hc.repaired.slice(0, 5).map(function (x) { return x.label + " — " + x.what.join(", "); }).join(" ; ") + ".");
      }
    }
    // cohérence entre données : un pilote d'une session doit exister dans les fiches
    var reg = f.data["c5x.pilots"] || [], ids = {};
    reg.forEach(function (p) { ids[p.id] = 1; });
    var orphan = 0;
    if (reg.length) (f.data["c5x.history"] || []).forEach(function (s) { s.pilots.forEach(function (p) { if (p.pid && !ids[p.pid]) orphan++; }); });
    if (orphan) warnings.push(orphan + L(" résultat(s) de session renvoient à une fiche pilote absente : ils restent dans l'historique sous leur nom.",
        " session result(s) point to a missing pilot card: they stay in the history under their name."));
    var missing = Object.keys(KEYS).filter(function (k) { return !(k in f.data); });
    var unknown = Object.keys(f.data).filter(function (k) { return !KEYS[k]; });
    if (unknown.length) warnings.push(L("Données ignorées (inconnues de cette version) : ",
        "Ignored data (unknown to this version): ") + unknown.join(", "));
    var c = counts(f.data);
    return {
      ok: true, file: f, warnings: warnings, missing: missing, setAside: setAside.length,
      summary: { pilots: c.pilots, drones: c.drones, tracks: c.tracks, gates: c.gates, sessions: c.sessions, laps: c.laps,
                 createdAt: f.createdAt, appVersion: f.app && f.app.version || "?", formatVersion: v,
                 historySchema: f.data["c5x.schema"] || (f.data["c5x.history"] ? 1 : null) },
    };
  }
  function fail(msg) { return { ok: false, error: msg }; }

  // ---- restauration tout-ou-rien -------------------------------------------------------------
  // Remplace les données de l'appli par celles du fichier (déjà contrôlé par inspect).
  // Une donnée absente du fichier est effacée ici aussi : le résultat est exactement
  // l'état sauvegardé. En cas d'erreur d'écriture, l'état d'avant est remis en place.
  function restore(store, checked) {
    if (!checked || !checked.ok) return { ok: false, error: L("fichier non contrôlé",
        "file not checked") };
    var data = checked.file.data, before = {};
    Object.keys(KEYS).forEach(function (k) { before[k] = store.get(k); });
    try {
      Object.keys(KEYS).forEach(function (k) {
        if (k in data) store.set(k, JSON.stringify(data[k]));
        else store.remove(k);
      });
      // historique ancien (sans identifiants) : l'appli le migrera au prochain démarrage
      if (!("c5x.schema" in data)) store.set("c5x.schema", "1");
    } catch (e) {
      Object.keys(before).forEach(function (k) {
        try { if (before[k] === null || before[k] === undefined) store.remove(k); else store.set(k, before[k]); } catch (x) {}
      });
      return { ok: false, error: L("écriture impossible (" + (e && e.message || e) + ") : tes données d'avant ont été remises en place.",
        "couldn't write (" + (e && e.message || e) + "): your previous data was put back.") };
    }
    return { ok: true };
  }

  function fileName(now) {
    var d = new Date(now || Date.now());
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return "chrono-fpv-sauvegarde-" + d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "-" + p(d.getHours()) + "h" + p(d.getMinutes()) + ".json";
  }

  return {
    FORMAT: FORMAT, FORMAT_VERSION: FORMAT_VERSION, SUPPORTED: SUPPORTED, KEYS: KEYS, EXCLUDED: EXCLUDED, MIGRATIONS: MIGRATIONS,
    sha256: sha256, stable: stable, counts: counts, build: build, inspect: inspect, restore: restore, fileName: fileName,
  };
});
