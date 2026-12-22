/* Chrono FPV — calibration en vol de la gate, et filtre qui reconnaît la gate (1.0 RC).
 *
 * Le récepteur mesure une force de signal, pas un endroit. Sur un petit circuit (RaceGOW), une branche qui passe à 50 cm
 * de la gate donne presque le même niveau. L'ancienne calibration, drone tenu à la main, ne pouvait pas le voir.
 * Ici, le pilote fait quelques tours normaux et dit combien de fois il est passé dans la gate :
 *   1. analyze() découpe ce vol en bosses avec le vrai détecteur, puis cherche la suite de ce nombre de bosses qui est à la
 *      fois la plus forte et la plus régulière : c'est la gate ;
 *   2. elle apprend la force de la gate, et la force et le moment dans le tour des autres endroits qui font une bosse ;
 *   3. Filter, pendant les sessions, compare chaque bosse à ce modèle : gate, autre endroit, ou bruit.
 * Aucune dépendance à la page : testé sous Node (flycal.test.mjs). Le détecteur (PassDetector) est donné par l'appelant.
 */
(function (root) {
  "use strict";
  function sorted(a) { return a.slice().sort(function (x, y) { return x - y; }); }
  function med(a) { var s = sorted(a); return s.length ? s[s.length >> 1] : NaN; }
  function sd(a, m) { var s = 0; a.forEach(function (x) { s += (x - m) * (x - m); }); return Math.sqrt(s / Math.max(1, a.length - 1)); }
  function gau(x, m, s) { var d = (x - m) / s; return Math.exp(-0.5 * d * d) / (s * 2.5066); }

  // ---- enregistrement du vol : une moyenne toutes les 4 ms (assez fin pour le détecteur, léger pour le téléphone) ----
  var BIN_S = 0.004, MAX_S = 240;
  function Recorder() { this.t = []; this.v = []; this.clip = 0; this.n = 0; this.b = null; }
  Recorder.prototype.push = function (t, db, clipped) {
    if (!isFinite(db) || !isFinite(t) || this.t.length && t - this.t[0] > MAX_S) return;
    this.n++; if (clipped) this.clip++;
    var k = Math.floor(t / BIN_S), b = this.b;
    if (b && b.k === k) { b.s += db; b.c++; b.t += t; return; }
    if (b && k < b.k) return;                                // horloge revenue en arrière : ignoré
    if (b) { this.t.push(b.t / b.c); this.v.push(b.s / b.c); }
    this.b = { k: k, s: db, c: 1, t: t };
  };
  Recorder.prototype.trace = function () { return { t: this.t, v: this.v, clip: this.n ? this.clip / this.n : 0, n: this.n }; };
  Recorder.prototype.duration = function () { return this.t.length ? this.t[this.t.length - 1] - this.t[0] : 0; };

  function passesOf(D, tr, enter, exit) {
    var d = new D({ enterDb: enter, exitDb: exit, minLapS: 0, maxPassS: 4 }), out = [];
    for (var i = 0; i < tr.t.length; i++) { var p = d.push(tr.t[i], tr.v[i]); if (p && p.rejected !== "too-long") out.push({ t: p.t, peakDb: p.peakDb, durationS: p.durationS }); }
    return out;
  }

  // ---- analyse du vol ----
  // Quelles bosses du vol sont la gate ? La suite de N bosses, N étant le nombre annoncé, qui est à la fois la plus forte
  // et la plus régulière (programmation dynamique, pour chaque temps au tour possible).
  var SAME_S = 0.35, MAX_B = 90;
  function pickGate(bumps, want) {
    var B = bumps;
    if (B.length > MAX_B) { var cut = sorted(B.map(function (p) { return p.peakDb; }))[B.length - MAX_B]; B = B.filter(function (p) { return p.peakDb >= cut; }); }
    var n = B.length; if (n < want) return null;
    var span = B[n - 1].t - B[0].t, best = null, top = Math.max.apply(null, B.map(function (p) { return p.peakDb; }));
    var w = B.map(function (p) { return Math.max(-14, p.peakDb - top) / 2; });
    var Tmax = Math.min(60, span / (want - 1) * 1.15), Tmin = Math.max(1.2, span / (want - 1) * 0.35);
    for (var T = Tmin; T <= Tmax; T *= 1.03) {
      var f = w.slice(), from = [], s2 = 0.08 * T;
      for (var k = 1; k < want; k++) {
        var g = new Array(n), fr = new Array(n);
        for (var j = 0; j < n; j++) {
          var bs = -1e9, bi = -1;
          for (var i = j - 1; i >= 0; i--) {
            var dt = B[j].t - B[i].t; if (dt < 0.6 * T) continue; if (dt > 1.6 * T) break;
            var z = (dt - T) / s2, v = f[i] - 0.5 * z * z; if (v > bs) { bs = v; bi = i; }
          }
          g[j] = bs + w[j]; fr[j] = bi;
        }
        f = g; from.push(fr);
      }
      for (var e = 0; e < n; e++) {
        if (f[e] < -1e8 || best && f[e] <= best.raw - 6) continue;
        var idx = [e]; for (var q = from.length - 1; q >= 0; q--) idx.push(from[q][idx[idx.length - 1]]);
        idx.reverse();
        var sc = f[e], a = B[idx[0]].t, z1 = B[e].t, lim = med(idx.map(function (x) { return B[x].peakDb; })) - 3;
        // une bosse aussi forte que la gate, bien avant la première ou bien après la dernière : la suite est mal placée
        for (var o = 0; o < n; o++) if (B[o].peakDb > lim && (B[o].t < a - 0.6 * T || B[o].t > z1 + 0.6 * T)) sc -= 2;
        if (!best || sc > best.score) best = { score: sc, raw: f[e], T: T, idx: idx, set: idx.map(function (x) { return B[x]; }) };
      }
    }
    return best;
  }

  // Modèle de la gate et des autres endroits du circuit, à partir des passages reconnus.
  function learn(all, acc, low, lowExit) {
    var pk = acc.map(function (p) { return p.peakDb; }), gm = med(pk), dt = acc.slice(1).map(function (p, i) { return p.t - acc[i].t; }), oth = [];
    all.forEach(function (p) {
      var k = -1; acc.forEach(function (a, i) { if (a.t <= p.t) k = i; });
      if (k < 0 || k >= acc.length - 1 || acc.some(function (a) { return Math.abs(a.t - p.t) < SAME_S; })) return;
      oth.push({ u: (p.t - acc[k].t) / (acc[k + 1].t - acc[k].t), pk: p.peakDb });
    });
    oth.sort(function (a, b) { return a.u - b.u; });
    var C = [];
    oth.forEach(function (o) { var c = C[C.length - 1]; if (c && o.u - c[c.length - 1].u < 0.05) c.push(o); else C.push([o]); });
    var others = C.map(function (c) {
      var m = med(c.map(function (o) { return o.pk; }));
      return { u: med(c.map(function (o) { return o.u; })), m: m, s: Math.max(3, sd(c.map(function (o) { return o.pk; }), m)), w: Math.min(1, c.length / (acc.length - 1)) };
    }).filter(function (c) { return c.w >= 0.3 || c.m > gm - 10; });
    return { v: 1, T: med(dt), gm: gm, gs: Math.max(2.5, Math.min(5, sd(pk, gm))), low: low, lowExit: lowExit, others: others };
  }

  // ---- filtre en session ----
  // Plusieurs lectures du vol restent en concurrence (« la dernière gate, c'était celle-ci » ou « celle d'avant ») :
  // si le filtre s'est trompé une fois, la suite du signal le remet sur la bonne.
  var KEEP = 12, CUT = 0.5, CUTX = 0.7;
  function Filter(model) { this.M = model; this.reset(); }
  Filter.prototype.reset = function () {
    this.h = [{ last: null, T: this.M.T, lp: 0 }]; this.off = 0; this.lastOut = null;
  };
  Filter.prototype.level = function (x) {     // vraisemblance d'une bosse de x dB : gate, autres endroits, bruit
    var M = this.M, m = M.gm + this.off, s = Math.sqrt(M.gs * M.gs + 2);
    var g = x >= m ? 0.4 / s : 0.93 * gau(x, m, s) + 0.07 * gau(x, m - 4, 6);
    return { g: g, n: 0.5 * gau(x, m - 15, 5) + (x < m - 15 ? 0.04 : 0.0004) };
  };
  Filter.prototype.push = function (p) {      // p : { t, peakDb } ; rend "gate" ou "other"
    var M = this.M, off = this.off, L = this.level(p.peakDb), next = [];
    this.h.forEach(function (h) {
      var u = h.last === null ? null : (p.t - h.last) / h.T;
      if (u !== null && u < 0.02) { h.lab = "other"; next.push(h); return; }
      var tg = u === null ? 0.5 : 0.85 * gau(u, 1, 0.12) + (u > 0.5 ? 0.06 : 0.002) + 0.05 * gau(u, 2, 0.2);
      var Tn = u !== null && u > 0.65 && u < 1.45 ? h.T + 0.35 * (p.t - h.last - h.T) : h.T;
      next.push({ last: p.t, T: Tn, lp: h.lp + Math.log(L.g * tg + 1e-9), lab: "gate" });
      var so = L.n * (u === null ? 0.5 : 0.7);
      M.others.forEach(function (c) { so += c.w * gau(p.peakDb, c.m + off, c.s) * (u === null ? 0.35 : 0.85 * gau(u, c.u, 0.07) + 0.08); });
      next.push({ last: h.last, T: h.T, lp: h.lp + Math.log(so + 1e-9), lab: "other" });
    });
    next.sort(function (a, b) { return b.lp - a.lp; });
    var seen = {}, keep = [], best = next[0].lp;
    next.forEach(function (h) { var k = String(h.last); if (seen[k] || keep.length >= KEEP || h.lp < best - 14) return; seen[k] = 1; h.lp -= best; keep.push(h); });
    this.h = keep;
    var lab = keep[0].lab;
    if (lab === "gate" && this.lastOut !== null && p.t - this.lastOut < 0.35 * M.T) lab = "other";   // déjà compté juste avant
    if (lab === "gate") { this.lastOut = p.t; this.off += 0.1 * Math.max(-4, Math.min(4, p.peakDb - M.gm - this.off)); this.off = Math.max(-6, Math.min(6, this.off)); }
    return lab;
  };

  // Drone allumé pendant l'enregistrement : le début, sans drone, est retiré. Sinon l'allumage passe pour une bosse et
  // les premiers passages sont perdus. Reconnu à un signal qui reste au plus bas, puis bien plus haut pendant tout le vol.
  function trimOff(tr) {
    var W = 0.5, w = [], k = 0, n = tr.t.length;
    while (k < n) { var a = k, t0 = tr.t[k]; while (k < n && tr.t[k] - t0 < W) k++; w.push({ i: a, m: med(tr.v.slice(a, k)) }); }
    var mn = Math.min.apply(null, w.map(function (x) { return x.m; })), a0 = 0, z = w.length;
    while (a0 < z && w[a0].m < mn + 4) a0++;
    while (z > a0 && w[z - 1].m < mn + 4) z--;
    if (!a0 || a0 >= z || w.slice(a0 + 1, z).some(function (x) { return x.m < mn + 7; })) return tr;
    var i = w[Math.min(a0 + 1, z - 1)].i;
    return { t: tr.t.slice(i), v: tr.v.slice(i), clip: tr.clip, n: tr.n };
  }

  // passes : nombre de passages dans la gate annoncé par le pilote.
  // Le détecteur sert seulement à découper le signal en bosses : plusieurs découpages sont essayés, le plus clair est gardé.
  function analyze(D, tr, passes) {
    tr = trimOff(tr);
    var dur = tr.t.length ? tr.t[tr.t.length - 1] - tr.t[0] : 0;
    if (tr.t.length < 200 || dur < 3) return { ok: false, code: "short" };
    if (passes < 4) return { ok: false, code: "few" };
    var probe = passesOf(D, tr, 5, 2.5), top = 0; probe.forEach(function (p) { top = Math.max(top, p.peakDb); });
    if (top < 8) return { ok: false, code: "nosignal", top: top };
    var cuts = [];
    [0.25, 0.35, 0.45, 0.55].forEach(function (a) { [0.5, 0.65, 0.8].forEach(function (q) {
      var e = Math.max(5, Math.round(top * a * 2) / 2), x = Math.max(2, Math.min(e - 1, e * q));
      cuts.push({ e: e, x: x, all: passesOf(D, tr, e, x) });
    }); });
    function bestFor(want) {
      var b = null;
      cuts.forEach(function (c) { var g = pickGate(c.all, want); if (g && (!b || g.score > b.g.score)) b = { g: g, c: c }; });
      return b;
    }
    var B = bestFor(passes);
    if (!B) return { ok: false, code: "nomatch", top: top };
    var acc = B.g.set, dt = acc.slice(1).map(function (p, i) { return p.t - acc[i].t; }), T = med(dt);
    var irr = Math.max.apply(null, dt.map(function (v) { return Math.abs(v - T); })) / T;
    // Découpage des sessions : assez haut pour que la gate et sa voisine ne se fondent pas en une seule bosse, assez bas
    // pour ne perdre aucun passage du vol.
    var pks = acc.map(function (p) { return p.peakDb; }), low = Math.max(5, Math.round(Math.min(med(pks) * CUT, Math.min.apply(null, pks) - 3) * 2) / 2);
    var lowExit = Math.max(2, Math.min(low - 1, Math.round(low * CUTX * 2) / 2)), all = passesOf(D, tr, low, lowExit);
    var model = learn(all, acc, low, lowExit);
    // contrôle : le filtre, sur ce même vol, doit retrouver exactement ces passages
    var flt = new Filter(model), got = all.filter(function (p) { return flt.push(p) === "gate"; });
    var found = acc.filter(function (a) { return got.some(function (p) { return Math.abs(p.t - a.t) < SAME_S; }); }).length;
    var extra = got.filter(function (p) { return p.t > acc[0].t && p.t < acc[acc.length - 1].t && !acc.some(function (a) { return Math.abs(p.t - a.t) < SAME_S; }); }).length;
    var side = model.others.filter(function (o) { return o.w >= 0.3; }).sort(function (x, y) { return y.m - x.m; })[0] || null, gap = side ? model.gm - side.m : null;
    // compte annoncé douteux ? une suite plus nette existe peut-être avec un passage de plus ou de moins
    var alt = null; [passes - 1, passes + 1].forEach(function (n) { if (n < 4) return; var o = bestFor(n); if (o && o.g.score / n > B.g.score / passes + 0.8 && (!alt || o.g.score / n > alt.s)) alt = { n: n, s: o.g.score / n }; });
    var level = gap === null || gap >= 10 ? 2 : gap >= 5 ? 1 : 0;
    if (irr > 0.25 || found < passes || extra) level = Math.min(level, 1);
    if (irr > 0.4 || passes - found > 1 || extra > 1) level = 0;
    var bumps = all.map(function (p) { return { t: p.t, peakDb: p.peakDb, gate: acc.some(function (a) { return Math.abs(a.t - p.t) < SAME_S; }) }; });
    return { ok: true, bumps: bumps, passes: acc, laps: dt, T: T, irr: irr, gate: model.gm, side: side ? { db: side.m, u: side.u } : null, gapDb: gap, found: found, extra: extra,
             level: ["poor", "fair", "good"][level], model: model, clip: tr.clip, alt: alt && alt.n };
  }

  // Un modèle relu (réglages, sauvegarde) n'est utilisé que s'il est complet : sinon la sensibilité reste en service.
  function valid(m) {
    return !!m && m.v === 1 && [m.T, m.gm, m.gs, m.low, m.lowExit].every(function (x) { return typeof x === "number" && isFinite(x) && x > 0; }) && m.lowExit < m.low &&
      Array.isArray(m.others) && m.others.every(function (o) { return o && [o.u, o.m, o.s, o.w].every(function (x) { return typeof x === "number" && isFinite(x); }); });
  }

  var api = { Recorder: Recorder, Filter: Filter, analyze: analyze, valid: valid, passesOf: passesOf, BIN_S: BIN_S, MAX_S: MAX_S };
  if (typeof module === "object" && module.exports) module.exports = api; else root.C5FlyCal = api;
})(this);
