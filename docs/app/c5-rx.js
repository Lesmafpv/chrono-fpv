/* Chrono FPV (appli Android non officielle pour FPVGate C5MK) — analyse de la réception.
 *
 * Écoute passive des mesures déjà reçues de la C5 : rien ici ne change la détection des
 * passages ni le chronométrage. Données réellement transmises par la C5 (firmware
 * multipilot/src/frame.h), par pilote et par cycle de mesure :
 *   t (horloge de la C5), niveau brut et filtré en dB, gain, nombre d'échantillons saturés,
 *   drapeaux : mesure ratée (1), gain déplacé (2), saturation (4), mode de secours (8) ;
 *   par trame : numéro de séquence (trames perdues côté liaison) et durée du cycle.
 * Le dB de la C5 est une puissance RELATIVE (10·log10 de la puissance de bande, en unités du
 * convertisseur) : ce ne sont pas des dBm, la valeur dépend du gain et du récepteur. Seules les
 * grandeurs relatives au fond de bruit (marge au seuil, hauteur des pics) se comparent d'un
 * récepteur à l'autre. Le niveau baisse aussi normalement quand le drone s'éloigne de la gate.
 *
 * Deux lectures, toutes deux fondées sur ces seules données :
 *  - qualité de MESURE dans le temps : part des mesures attendues (rythme mesuré) réellement
 *    reçues et valides, seconde par seconde ;
 *  - qualité des PASSAGES : marge entre le pic du passage et le seuil d'entrée du pilote.
 * Licence du projet : CC BY-NC-SA 4.0 (FPVGate C5MK © Louis Hitchcock), usage non commercial.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.C5Rx = factory();
})(this, function () {
  "use strict";

  var LEVELS = ["excellent", "good", "medium", "weak", "critical"];
  var FLAG = { FAIL: 1, GAIN: 2, CLIP: 4, FALLBACK: 8 };

  // Réglages par défaut. Les seuils de passage dépendent des seuils de détection du pilote :
  // h = entrée − sortie (l'hystérésis du détecteur). Un pic à moins de h au-dessus de l'entrée
  // est « faible » : une trajectoire un peu plus large et le passage n'est plus vu.
  var DEFAULTS = {
    measGood: 0.90,      // part des mesures attendues reçues et valides dans la seconde
    measMedium: 0.75,
    measExcellent: 0.98,
    passWeakH: 1,        // marge < 1·h : faible
    passMediumH: 2,      // < 2·h : moyenne
    passGoodH: 4,        // < 4·h : bonne ; au-delà : excellente
    lossS: 1.0,          // aucune mesure valide pendant au moins lossS : perte prolongée
    instabWinS: 2,       // fenêtre d'instabilité
    instabFail: 0.2,     // plus de 20 % de mesures ratées dans la fenêtre
    dropDb: 6,           // pic plus faible que d'habitude d'au moins 6 dB (puissance ÷ 4)
    dropMinPasses: 4,    // « habitude » : au moins 4 passages avant
    floorRiseDb: 6,      // fond de bruit au-dessus de sa médiane de session
    floorRiseS: 3,
    spikeFrac: 0.7,      // pic hors passage atteignant 70 % du seuil d'entrée : presque un faux tour
    longLapX: 1.8,       // tour ≥ 1,8 × la médiane : passage peut-être manqué
    // alertes en course
    alertCooldownS: 30,  // jamais deux alertes du même genre pour un même pilote en moins de 30 s
    alertRearmS: 10,     // et seulement après 10 s de retour à la normale
  };
  function opt(o) { var r = {}; for (var k in DEFAULTS) r[k] = o && isFinite(o[k]) ? Number(o[k]) : DEFAULTS[k]; return r; }

  function median(a) {
    if (!a.length) return null;
    var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1;
    return s.length & 1 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  function pct(a, q) {
    if (!a.length) return null;
    var s = a.slice().sort(function (x, y) { return x - y; });
    return s[Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * q)))];
  }
  function r1(x) { return x == null || !isFinite(x) ? null : Math.round(x * 10) / 10; }

  // Niveau d'un passage d'après sa marge au seuil d'entrée.
  function passLevel(margin, enterDb, exitDb, o) {
    o = o || DEFAULTS;
    var h = Math.max(1, (enterDb || 10) - (exitDb || 5));
    if (margin == null || !isFinite(margin)) return null;
    if (margin < o.passWeakH * h) return "weak";
    if (margin < o.passMediumH * h) return "medium";
    if (margin < o.passGoodH * h) return "good";
    return "excellent";
  }
  // Niveau d'une seconde d'après la part des mesures reçues et valides.
  function measLevel(ok, expected, clipped, o) {
    o = o || DEFAULTS;
    if (!(expected > 0)) return null;
    if (ok <= 0) return "critical";
    var r = ok / expected;
    if (r >= o.measExcellent && !clipped) return "excellent";
    if (r >= o.measGood) return "good";
    if (r >= o.measMedium) return "medium";
    return "weak";
  }

  // ---- analyseur d'une session ---------------------------------------------------------------
  // pilots : [{ pid, name, enterDb, exitDb }]. Toutes les heures sont celles de la C5 (s).
  function Analyzer(pilots, options) {
    this.o = opt(options);
    this.t0 = null; this.tLast = null;
    this.records = 0; this.lostAt0 = null; this.lost = 0; this.cycles = [];
    this.p = pilots.map(function (pp) {
      return { pid: pp.pid || null, name: pp.name || "", enter: pp.enterDb, exit: pp.exitDb,
        sec: [],             // par seconde : [n, ok, fail, clip, maxAbove, sumFilt, minFilt, maxFilt, floorSum, floorN]
        dts: [], lastT: null, lastOkT: null, gaps: [],
        n: 0, ok: 0, fail: 0, clip: 0, gainMoved: 0, fallback: 0, gain: null,
        sumFilt: 0, minFilt: Infinity, maxFilt: -Infinity,
        inPass: false, spikeMax: 0, spikes: 0, lastAboveT: null,
        passes: [], rejected: { "too-soon": 0, "too-long": 0 }, laps: [], lapT: [],
        alert: {} };
    });
  }
  Analyzer.prototype._bucket = function (P, t) {
    var k = Math.floor(t - this.t0);
    if (k < 0) k = 0;
    var b = P.sec[k];
    if (!b) { b = P.sec[k] = [0, 0, 0, 0, null, 0, Infinity, -Infinity, 0, 0]; }
    return b;
  };
  // Une trame : durée du cycle et total des trames perdues (compteur de la liaison).
  Analyzer.prototype.record = function (cycleUs, lostTotal) {
    this.records++;
    if (cycleUs > 0 && this.cycles.length < 4000) this.cycles.push(cycleUs);
    if (isFinite(lostTotal)) { if (this.lostAt0 === null) this.lostAt0 = lostTotal; this.lost = lostTotal - this.lostAt0; }
  };
  // Une mesure du pilote i : x = { t, raw, filt, flags, clips, gain } ; floor et above : le
  // fond et le niveau au-dessus du fond tels que le détecteur les voit (sans les modifier).
  Analyzer.prototype.reading = function (i, x, floor, above) {
    var P = this.p[i]; if (!P || !isFinite(x.t)) return;
    if (this.t0 === null) this.t0 = x.t;
    if (this.tLast === null || x.t > this.tLast) this.tLast = x.t;
    var b = this._bucket(P, x.t);
    var fail = (x.flags & FLAG.FAIL) || !isFinite(x.raw), clip = !!(x.flags & FLAG.CLIP);
    P.n++; b[0]++;
    if (P.lastT !== null) { var dt = x.t - P.lastT; if (dt > 0 && dt < 2) { if (P.dts.length < 512) P.dts.push(dt); else P.dts[(P.n) % 512] = dt; } }
    P.lastT = x.t;
    if (x.flags & FLAG.GAIN) P.gainMoved++;
    if (x.flags & FLAG.FALLBACK) P.fallback++;
    if (isFinite(x.gain)) P.gain = x.gain;
    if (fail) { P.fail++; b[2]++; return; }
    if (P.lastOkT !== null && x.t - P.lastOkT >= this.o.lossS) P.gaps.push([P.lastOkT - this.t0, x.t - P.lastOkT]);
    P.lastOkT = x.t;
    P.ok++; b[1]++;
    if (clip) { P.clip++; b[3]++; }
    if (isFinite(x.filt)) {
      P.sumFilt += x.filt; b[5] += x.filt;
      if (x.filt < P.minFilt) P.minFilt = x.filt; if (x.filt > P.maxFilt) P.maxFilt = x.filt;
      if (x.filt < b[6]) b[6] = x.filt; if (x.filt > b[7]) b[7] = x.filt;
    }
    if (isFinite(floor)) { b[8] += floor; b[9]++; }
    if (isFinite(above)) {
      if (b[4] === null || above > b[4]) b[4] = above;
      // pic hors passage proche du seuil d'entrée (presque un faux tour)
      // compté seulement s'il retombe sans atteindre le seuil (sinon c'est le flanc d'un vrai passage)
      if (isFinite(P.enter)) {
        if (above >= P.enter) { P.inPass = true; P.spikeMax = 0; }
        else if (!P.inPass && above >= this.o.spikeFrac * P.enter) P.spikeMax = Math.max(P.spikeMax, above);
        else if (above < this.o.spikeFrac * P.enter * 0.8) {
          if (P.spikeMax > 0 && !P.inPass) P.spikes++;
          P.spikeMax = 0;
          if (above <= (P.exit || 0)) P.inPass = false;
        }
      }
    }
  };
  // Un passage vu par le détecteur (compté ou rejeté).
  Analyzer.prototype.pass = function (i, pass, enterDb, exitDb) {
    var P = this.p[i]; if (!P || !pass) return;
    if (isFinite(enterDb)) P.enter = enterDb;   // seuils en vigueur à ce passage (sensibilité auto : ils bougent)
    if (isFinite(exitDb)) P.exit = exitDb;
    if (pass.rejected) { P.rejected[pass.rejected] = (P.rejected[pass.rejected] || 0) + 1; return; }
    var b = this.t0 !== null ? P.sec[Math.floor(pass.t - this.t0)] : null;
    P.passes.push({ t: this.t0 === null ? 0 : pass.t - this.t0, peak: pass.peakDb, margin: isFinite(P.enter) ? pass.peakDb - P.enter : null,
                    clip: !!(b && b[3] > 0) });
    P.spikeMax = 0;
  };
  // Un passage compté par la séance : start / holeshot (départ) ou lap (fin d'un tour).
  Analyzer.prototype.lap = function (i, t, kind) {
    var P = this.p[i]; if (!P || this.t0 === null) return;
    P.lapT.push({ t: t - this.t0, kind: kind });
  };
  // Le tour auquel appartient l'instant t (s depuis le début) : la séance compte un tour entre
  // deux passages comptés. Avant le premier : null (avant le départ). Uniquement par les heures
  // de la C5, communes aux mesures et aux passages : la correspondance est exacte.
  function lapAt(lapT, t) {
    var n = 0, started = false;
    for (var k = 0; k < lapT.length; k++) {
      if (lapT[k].t > t) break;
      if (lapT[k].kind === "lap") n++; else started = true;
      started = true;
    }
    return started ? n + 1 : null;
  }

  // ---- état en direct et alertes ---------------------------------------------------------------
  // Retourne { pilots: [{ meas, lastPass }], alerts: [{ i, kind }] } pour l'instant tNow (horloge C5).
  Analyzer.prototype.poll = function (tNow, alertsOn) {
    var self = this, out = { pilots: [], alerts: [] };
    var rate = this.rate();
    this.p.forEach(function (P, i) {
      // qualité sur les 2 dernières secondes complètes
      var meas = null;
      if (rate && self.t0 !== null && tNow !== null) {
        var k = Math.floor(tNow - self.t0) - 1, ok = 0, exp = 0, cl = false;
        for (var j = k - 1; j <= k; j++) { var b = P.sec[j]; if (j >= 0) { exp += rate; if (b) { ok += b[1]; cl = cl || b[3] > 0; } } }
        meas = exp > 0 ? measLevel(ok, exp, cl, self.o) : null;
      }
      var lp = P.passes[P.passes.length - 1];
      var lastPass = lp ? passLevel(lp.margin, P.enter, P.exit, self.o) : null;
      out.pilots.push({ meas: meas, lastPass: lastPass });
      if (!alertsOn || tNow === null || self.t0 === null) return;
      var since = P.lastOkT === null ? tNow - self.t0 : tNow - P.lastOkT;
      var cond = {
        loss: since >= Math.max(self.o.lossS, 2),
        weak: P.passes.length >= 2 && P.passes.slice(-2).every(function (q) { return passLevel(q.margin, P.enter, P.exit, self.o) === "weak"; }),
      };
      Object.keys(cond).forEach(function (kind) {
        var a = P.alert[kind] || (P.alert[kind] = { active: false, last: -1e9, clearSince: null });
        if (cond[kind]) {
          a.clearSince = null;
          if (!a.active && tNow - a.last >= self.o.alertCooldownS) { a.active = true; a.last = tNow; out.alerts.push({ i: i, kind: kind }); }
        } else if (a.active) {
          if (a.clearSince === null) a.clearSince = tNow;
          if (tNow - a.clearSince >= self.o.alertRearmS) a.active = false;   // hystérésis : réarmée après un vrai retour
        }
      });
    });
    return out;
  };
  // Mesures par seconde réellement reçues (médiane des écarts entre mesures d'un pilote).
  Analyzer.prototype.rate = function () {
    var all = [];
    this.p.forEach(function (P) { if (P.dts.length >= 10) all.push(median(P.dts)); });
    var m = median(all);
    return m ? 1 / m : null;
  };

  // ---- bilan de fin de session -----------------------------------------------------------------
  Analyzer.prototype.summary = function (meta) {
    var self = this, o = this.o, rate = this.rate();
    var dur = this.t0 === null ? 0 : Math.max(0, this.tLast - this.t0);
    var res = { v: 1, rateHz: rate ? r1(rate) : null, durationS: r1(dur), records: this.records, lostRecords: this.lost,
                cycleMs: this.cycles.length ? r1(median(this.cycles) / 1000) : null,
                receiver: meta && meta.receiver || null, partial: !!(meta && meta.partial), thresholds: o, pilots: [] };
    this.p.forEach(function (P) {
      var secs = Math.max(P.sec.length, Math.ceil(dur));
      var time = { excellent: 0, good: 0, medium: 0, weak: 0, critical: 0 }, counted = 0;
      var q = [], mx = [], fl = [], floors = [];
      for (var k = 0; k < secs; k++) {
        var b = P.sec[k];
        // dernière seconde incomplète : pas classée
        var exp = rate && k < Math.floor(dur) ? rate : null;
        var lv = exp ? measLevel(b ? b[1] : 0, exp, b ? b[3] > 0 : false, o) : null;
        if (lv) { time[lv]++; counted++; }
        q.push(lv ? LEVELS.indexOf(lv) : -1);
        mx.push(b && b[4] !== null ? r1(b[4]) : null);
        var f = b && b[9] ? b[8] / b[9] : null;
        fl.push(r1(f));
        if (f !== null) floors.push(f);
      }
      Object.keys(time).forEach(function (kk) { time[kk] = counted ? time[kk] / counted : 0; });
      var floorMed = median(floors);
      var anomalies = [];
      var push = function (a) { if (anomalies.length < 80) anomalies.push(a); };
      // pertes prolongées
      P.gaps.forEach(function (g) { push({ k: "loss", t: r1(g[0]), dur: r1(g[1]) }); });
      // fin de session sans mesure
      if (P.lastOkT !== null && self.tLast - P.lastOkT >= o.lossS) push({ k: "loss", t: r1(P.lastOkT - self.t0), dur: r1(self.tLast - P.lastOkT) });
      // instabilité : fenêtres avec trop de mesures ratées, regroupées en périodes
      var w = Math.max(1, Math.round(o.instabWinS)), run = null;
      for (var s0 = 0; s0 + w <= secs; s0++) {
        var n = 0, fail = 0;
        for (var j = s0; j < s0 + w; j++) { var bb = P.sec[j]; if (bb) { n += bb[0]; fail += bb[2]; } }
        var bad = n > 0 && fail / n > o.instabFail;
        if (bad && !run) run = { k: "unstable", t: s0, dur: w };
        else if (bad && run) run.dur = s0 + w - run.t;
        else if (!bad && run) { push(run); run = null; }
      }
      if (run) push(run);
      // fond de bruit qui monte (interférence)
      if (floorMed !== null) {
        var fr = null;
        fl.forEach(function (f, k) {
          var hi = f !== null && f > floorMed + o.floorRiseDb;
          if (hi && !fr) fr = { k: "noise", t: k, dur: 1, v: r1(f - floorMed) };
          else if (hi && fr) { fr.dur = k + 1 - fr.t; fr.v = Math.max(fr.v, r1(f - floorMed)); }
          else if (!hi && fr) { if (fr.dur >= o.floorRiseS) push(fr); fr = null; }
        });
        if (fr && fr.dur >= o.floorRiseS) push(fr);
      }
      // passages : faibles, saturés, nettement plus faibles que d'habitude
      var peaks = [];
      P.passes.forEach(function (ps) {
        var lv = passLevel(ps.margin, P.enter, P.exit, o);
        ps.level = lv;
        if (lv === "weak") push({ k: "weakPass", t: r1(ps.t), v: r1(ps.margin), pt: ps.t });
        if (ps.clip) push({ k: "clipPass", t: r1(ps.t), pt: ps.t });
        if (peaks.length >= o.dropMinPasses) {
          var usual = median(peaks);
          if (ps.peak < usual - o.dropDb) push({ k: "dropPass", t: r1(ps.t), v: r1(usual - ps.peak), pt: ps.t });
        }
        peaks.push(ps.peak);
      });
      // tours anormalement longs (passage peut-être manqué) : seulement avec assez de tours
      var lapTimes = [], ends = P.lapT.filter(function (x) { return x.kind === "lap"; });
      var startT = P.lapT.length ? P.lapT[0].t : null;
      var prev = startT;
      ends.forEach(function (e) { if (prev !== null) lapTimes.push({ t: e.t, s: e.t - prev }); prev = e.t; });
      var medLap = median(lapTimes.map(function (x) { return x.s; }));
      if (lapTimes.length >= 4 && medLap) lapTimes.forEach(function (x) { if (x.s >= o.longLapX * medLap) push({ k: "longLap", t: r1(x.t - x.s), dur: r1(x.s), v: r1(x.s / medLap) }); });
      if (P.spikes > 0) push({ k: "spikes", t: null, v: P.spikes });
      // rattachement au tour (horloge commune C5)
      // un passage appartient au tour qu'il termine (d'où l'instant juste avant le passage compté)
      anomalies.forEach(function (a) { if (a.t !== null && a.t !== undefined) a.lap = lapAt(P.lapT, a.pt != null ? a.pt - 1e-6 : a.t); delete a.pt; });
      anomalies.sort(function (a, b) { return (a.t == null ? 1e9 : a.t) - (b.t == null ? 1e9 : b.t); });
      var margins = P.passes.map(function (x) { return x.margin; }).filter(function (x) { return x !== null; });
      var lossS = 0; anomalies.forEach(function (a) { if (a.k === "loss") lossS += a.dur || 0; });
      var badS = Math.round((time.weak + time.critical) * counted);
      res.pilots.push({
        pid: P.pid, name: P.name, enterDb: P.enter, exitDb: P.exit, gain: P.gain,
        readings: P.n, valid: P.ok, failed: P.fail, clipped: P.clip, gainMoved: P.gainMoved, fallback: P.fallback,
        levelMean: P.ok ? r1(P.sumFilt / P.ok) : null, levelMin: isFinite(P.minFilt) ? r1(P.minFilt) : null, levelMax: isFinite(P.maxFilt) ? r1(P.maxFilt) : null,
        floorMed: r1(floorMed), floorP5: r1(pct(floors, 0.05)), floorP95: r1(pct(floors, 0.95)),
        time: time, secondsRated: counted, badS: badS, lossS: r1(lossS),
        drops: anomalies.filter(function (a) { return a.k === "loss" || a.k === "dropPass"; }).length,
        passes: P.passes.map(function (x) { return { t: r1(x.t), peak: r1(x.peak), margin: r1(x.margin), level: x.level, clip: x.clip || undefined, lap: lapAt(P.lapT, x.t - 1e-6) }; }),
        peakMed: r1(median(P.passes.map(function (x) { return x.peak; }))), marginMed: r1(median(margins)),
        rejected: P.rejected, spikes: P.spikes,
        anomalies: anomalies,
        series: { q: q, mx: mx, fl: fl },
      });
    });
    res.checks = checks(res);
    return res;
  };

  // ---- cohérence des mesures ---------------------------------------------------------------------
  // Liste de constats { k, level: "warn"|"info", calib: bool, n? } ; vide = mesures cohérentes.
  function checks(rx) {
    var out = [];
    if (!rx || !rx.pilots) return out;
    if (!rx.rateHz) { out.push({ k: "noData", level: "warn" }); return out; }
    var tot = rx.records + rx.lostRecords;
    if (tot > 0 && rx.lostRecords / tot > 0.02) out.push({ k: "linkLoss", level: "warn", v: Math.round(rx.lostRecords / tot * 100) });
    rx.pilots.forEach(function (p, i) {
      if (p.readings > 0 && p.failed / p.readings > 0.01) out.push({ k: "fails", i: i, level: "warn", v: Math.round(p.failed / p.readings * 100) });
      var np = p.passes.length;
      if (np >= 3 && p.passes.filter(function (x) { return x.clip; }).length / np > 0.3) out.push({ k: "saturation", i: i, level: "warn", calib: true });
      if (np >= 3 && p.passes.filter(function (x) { return x.level === "weak"; }).length / np > 0.3) out.push({ k: "lowMargin", i: i, level: "warn", calib: true });
      if (p.floorP95 !== null && p.floorP5 !== null && p.floorP95 - p.floorP5 > 10) out.push({ k: "floorUnstable", i: i, level: "warn", v: r1(p.floorP95 - p.floorP5) });
      var mins = (rx.durationS || 0) / 60;
      if (mins > 0.5 && p.spikes / mins > 2) out.push({ k: "spikes", i: i, level: "warn", calib: true, v: p.spikes });
      if (np === 0 && p.valid > 0 && (rx.durationS || 0) > 30) out.push({ k: "noPass", i: i, level: "info", calib: true });
      if (p.readings > 0 && p.fallback / p.readings > 0.05) out.push({ k: "fallback", i: i, level: "info" });
    });
    return out;
  }

  // ---- comparaison entre sessions ----------------------------------------------------------------
  // rows : [{ rx (bilan), pi (indice du pilote dans le bilan), key, label }] -> mesures par groupe
  // + avertissements sur la comparabilité (récepteurs, antennes, gains, pistes différents).
  function compare(groups) {
    var res = groups.map(function (g) {
      var passes = [], time = { excellent: 0, good: 0, medium: 0, weak: 0, critical: 0 }, secs = 0, loss = 0, mins = 0, sessions = 0, floors = [];
      var receivers = {}, gains = {}, tracks = {};
      g.items.forEach(function (it) {
        var p = it.rx.pilots[it.pi]; if (!p) return;
        sessions++;
        p.passes.forEach(function (x) { passes.push(x); });
        Object.keys(time).forEach(function (k) { time[k] += (p.time[k] || 0) * p.secondsRated; });
        secs += p.secondsRated; loss += (p.anomalies || []).filter(function (a) { return a.k === "loss"; }).length; mins += (it.rx.durationS || 0) / 60;
        if (p.floorMed !== null) floors.push(p.floorMed);
        receivers[recKey(it.rx.receiver)] = 1; gains[String(p.gain)] = 1; tracks[it.track || ""] = 1;
      });
      Object.keys(time).forEach(function (k) { time[k] = secs ? time[k] / secs : 0; });
      var margins = passes.map(function (x) { return x.margin; }).filter(function (x) { return x !== null && x !== undefined; });
      return { key: g.key, label: g.label, sessions: sessions, passes: passes.length, marginMed: r1(median(margins)),
               weakPct: passes.length ? passes.filter(function (x) { return x.level === "weak"; }).length / passes.length : null,
               goodTime: secs ? time.excellent + time.good : null, time: time, lossPerMin: mins ? r1(loss / mins) : null,
               floorMed: r1(median(floors)), receivers: Object.keys(receivers), gains: Object.keys(gains), tracks: Object.keys(tracks) };
    });
    var warn = [];
    var all = function (f) { var s = {}; res.forEach(function (r) { r[f].forEach(function (x) { s[x] = 1; }); }); return Object.keys(s); };
    if (all("receivers").length > 1) warn.push("receivers");
    if (all("gains").length > 1) warn.push("gains");
    if (all("tracks").length > 1) warn.push("tracks");
    if (res.some(function (r) { return r.passes < 10; })) warn.push("few");
    return { groups: res, warn: warn, levelComparable: warn.indexOf("receivers") < 0 && warn.indexOf("gains") < 0 };
  }
  function recKey(r) { return r ? [r.board || "?", r.ant || "?"].join("/") : "?"; }

  // Allège un bilan pour les vieilles sessions (le détail seconde par seconde part, les chiffres restent).
  function thin(rx) {
    if (!rx || !rx.pilots) return rx;
    var c = JSON.parse(JSON.stringify(rx));
    c.pilots.forEach(function (p) { delete p.series; });
    c.thinned = true;
    return c;
  }

  return { LEVELS: LEVELS, DEFAULTS: DEFAULTS, FLAG: FLAG, Analyzer: Analyzer, create: function (p, o) { return new Analyzer(p, o); },
           passLevel: passLevel, measLevel: measLevel, lapAt: lapAt, checks: checks, compare: compare, thin: thin, recKey: recKey, median: median };
});
