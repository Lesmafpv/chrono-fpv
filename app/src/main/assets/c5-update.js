/* Chrono FPV (appli Android non officielle pour FPVGate C5MK) — mises à jour de l'appli.
 * Logique pure : lire un numéro de version, comparer, choisir la release à proposer parmi
 * celles de GitHub. Aucun accès au réseau ici : l'appli native fournit la liste des releases.
 * Tests : src/test/js/update.test.mjs.
 * Licence du projet : CC BY-NC-SA 4.0 (FPVGate C5MK © Louis Hitchcock), usage non commercial.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.C5Update = factory();
})(this, function () {
  "use strict";

  var REPO = "Lesmafpv/chrono-fpv";
  var DL_PREFIX = "https://github.com/" + REPO + "/releases/download/";
  var STAGES = { alpha: 1, a: 1, beta: 2, b: 2, rc: 3 };
  var FINAL = 4;
  var CHECK_EVERY = 20 * 3600 * 1000;   // au plus une vérification automatique par ~jour

  // « v1.0-beta2 », « 1.0 bêta 2 », « 1.2.3 », « 1.0-rc1 » -> { nums, stage, n } ; null si illisible.
  function parse(s) {
    if (typeof s !== "string") return null;
    var t = s.trim().toLowerCase().replace(/^v/, "").replace(/bêta/g, "beta");
    var m = /^(\d+(?:\.\d+){0,3})(?:[\s._-]*(alpha|beta|rc|a|b)[\s._-]*(\d*))?$/.exec(t);
    if (!m) return null;
    return {
      nums: m[1].split(".").map(Number),
      stage: m[2] ? STAGES[m[2]] : FINAL,
      n: m[2] ? (m[3] ? Number(m[3]) : 1) : 0,
    };
  }

  // < 0 si a est plus ancienne que b, 0 si égales, > 0 si plus récente. Illisible = la plus ancienne.
  function compare(a, b) {
    var x = typeof a === "string" ? parse(a) : a, y = typeof b === "string" ? parse(b) : b;
    if (!x || !y) return (x ? 1 : 0) - (y ? 1 : 0);
    for (var i = 0; i < Math.max(x.nums.length, y.nums.length); i++) {
      var d = (x.nums[i] || 0) - (y.nums[i] || 0);
      if (d) return d;
    }
    return (x.stage - y.stage) || (x.n - y.n);
  }

  function isPre(v) { var p = parse(v); return !!p && p.stage !== FINAL; }

  // Texte lisible : « 1.0-beta2 » -> « 1.0 bêta 2 » (fr) / « 1.0 beta 2 » (en).
  function label(v, en) {
    var p = parse(v);
    if (!p) return v || "";
    var names = { 1: "alpha", 2: en ? "beta" : "bêta", 3: "RC" };
    return p.nums.join(".") + (p.stage === FINAL ? "" : " " + names[p.stage] + (p.n > 1 ? " " + p.n : ""));
  }

  function apkAsset(r) {
    var a = (r.assets || []).filter(function (x) {
      return x && /\.apk$/i.test(x.name || "") && typeof x.url === "string" && x.url.indexOf(DL_PREFIX) === 0;
    });
    return a[0] || null;
  }

  // Release à proposer, ou null. Les pre-releases ne sont proposées qu'avec betas = true.
  function pick(releases, current, betas) {
    var best = null;
    (releases || []).forEach(function (r) {
      if (!r || r.draft) return;
      var v = parse(r.tag || "");
      if (!v) return;
      if ((r.prerelease || v.stage !== FINAL) && !betas) return;
      var a = apkAsset(r);
      if (!a) return;
      if (compare(v, current) <= 0) return;
      if (best && compare(v, best.v) <= 0) return;
      best = { v: v, r: r, a: a };
    });
    if (!best) return null;
    return {
      version: best.r.tag.replace(/^v/i, ""),
      tag: best.r.tag, title: best.r.name || best.r.tag,
      notes: best.r.body || "", published: best.r.published || "",
      prerelease: !!best.r.prerelease || best.v.stage !== FINAL,
      url: best.a.url, size: best.a.size || 0, file: best.a.name,
    };
  }

  function due(last, now, enabled) {
    if (!enabled) return false;
    return !(last > 0) || now - last >= CHECK_EVERY || now < last;
  }

  // Notes de version en texte simple (sans Markdown), raccourcies.
  function plainNotes(md, max) {
    var t = String(md || "")
      .replace(/\r/g, "")
      .replace(/```[\s\S]*?```/g, "")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/[*_`]+/g, "")
      .replace(/^#+\s*/gm, "")
      .replace(/^\s*[-+]\s+/gm, "• ")
      .replace(/^-{3,}\s*$/gm, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    max = max || 900;
    return t.length > max ? t.slice(0, max).replace(/\s+\S*$/, "") + " …" : t;
  }

  return { REPO: REPO, DL_PREFIX: DL_PREFIX, CHECK_EVERY: CHECK_EVERY, parse: parse, compare: compare, isPre: isPre, label: label, pick: pick, due: due, plainNotes: plainNotes };
});
