// Analyse de la réception (c5-rx.js) sur des mesures synthétiques au format de la C5 :
// signal stable, chute brutale, signal faible prolongé, valeurs manquantes, données
// incohérentes, pas d'alertes répétées, statistiques justes, rattachement aux tours.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const X = require("../../main/assets/c5-rx.js");

const RATE = 200;   // mesures par seconde et par pilote
// Simule une session : fond -60 dB, passages (bosse de `peak` dB au-dessus du fond) aux temps donnés.
// opts.gap : [début, fin] sans aucune mesure ; opts.fail : [début, fin, part ratée] ; opts.noise : [début, fin, +dB]
function run({ dur = 60, passes = [], peak = 20, peaks = null, enter = 10, exit = 5, gap = null, fail = null, noise = null,
               clipAbove = null, lost = 0, laps = true, alertsOn = false, spikes = [] } = {}) {
  const a = X.create([{ pid: "pA", name: "A", enterDb: enter, exitDb: exit }]);
  const alerts = [];
  let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  const t0 = 100;
  let nextPoll = 0, pi = 0;
  for (let i = 0; i <= dur * RATE; i++) {
    const t = t0 + i / RATE, rel = i / RATE;
    if (i % 1 === 0) a.record(5000, lost && rel > dur / 2 ? lost : 0);
    if (rel >= nextPoll) { a.poll(t, alertsOn).alerts.forEach(x => alerts.push({ ...x, at: rel })); nextPoll += 0.25; }
    if (gap && rel >= gap[0] && rel < gap[1]) continue;
    let above = Math.max(0, 0.6 * rnd());
    passes.forEach((p, k) => { const d = rel - p; if (Math.abs(d) < 0.25) above += (peaks ? peaks[k] : peak) * Math.cos(d / 0.25 * Math.PI / 2); });
    spikes.forEach(s => { const d = rel - s; if (Math.abs(d) < 0.05) above += 0.8 * enter * Math.cos(d / 0.05 * Math.PI / 2); });
    let floor = -60;
    if (noise && rel >= noise[0] && rel < noise[1]) floor += noise[2];
    const failed = fail && rel >= fail[0] && rel < fail[1] && (i % 100) < fail[2] * 100;
    const flags = (failed ? 1 : 0) | (clipAbove !== null && above > clipAbove ? 4 : 0);
    a.reading(0, { t, raw: failed ? NaN : floor + above, filt: floor + above, flags, clips: flags & 4 ? 3 : 0, gain: 30 }, floor, above);
    // fin de passage : le détecteur rapporte le passage ~0,3 s après son milieu
    while (pi < passes.length && rel >= passes[pi] + 0.3) {
      a.pass(0, { t: t0 + passes[pi], peakDb: (peaks ? peaks[pi] : peak), durationS: 0.4 }, enter, exit);
      if (laps) a.lap(0, t0 + passes[pi], pi === 0 ? "start" : "lap");
      pi++;
    }
  }
  return { s: a.summary({ receiver: { board: "c5zero", ant: "int" } }), alerts };
}
const every = (from, step, n) => Array.from({ length: n }, (_, k) => from + step * k);

test("signal stable : qualité excellente, aucune anomalie, mesures cohérentes", () => {
  const { s } = run({ passes: every(2, 5, 11) });
  const p = s.pilots[0];
  assert.ok(Math.abs(s.rateHz - RATE) < 2, `rythme ${s.rateHz}`);
  assert.ok(p.time.excellent > 0.97, JSON.stringify(p.time));
  assert.equal(p.anomalies.length, 0, JSON.stringify(p.anomalies));
  assert.deepEqual(s.checks, []);
  assert.equal(p.passes.length, 11);
  assert.ok(p.passes.every(x => x.level === "good"));   // marge 10 dB = 2h (h = 5) : bonne
});

test("statistiques exactes : niveau moyen, min, max, marge médiane, fond", () => {
  const { s } = run({ dur: 30, passes: [5, 10, 15], peak: 16 });
  const p = s.pilots[0];
  assert.equal(p.marginMed, 6);
  assert.equal(p.peakMed, 16);
  assert.ok(p.levelMax <= -60 + 16 + 0.31 && p.levelMax >= -60 + 15.9);
  assert.ok(p.levelMin >= -60 && p.levelMin < -59.9);
  assert.ok(p.levelMean > -60 && p.levelMean < -59);
  assert.equal(p.floorMed, -60);
  assert.equal(p.passes[0].level, "medium");   // 6 dB : entre h et 2h (h = 5)
});

test("chute brutale : un passage nettement plus faible que d'habitude, rattaché au bon tour", () => {
  const peaks = [20, 20, 20, 20, 20, 11, 20];
  const { s } = run({ passes: every(2, 5, 7), peaks });
  const drop = s.pilots[0].anomalies.filter(a => a.k === "dropPass");
  assert.equal(drop.length, 1);
  assert.equal(drop[0].v, 9);
  assert.equal(drop[0].lap, 5, "6e passage = fin du tour 5");
  assert.ok(s.pilots[0].anomalies.some(a => a.k === "weakPass" && a.lap === 5));
});

test("perte prolongée : détectée avec sa durée et son tour ; micro-coupure ignorée", () => {
  const { s } = run({ dur: 40, passes: every(2, 5, 8), gap: [13, 15.5] });
  const loss = s.pilots[0].anomalies.filter(a => a.k === "loss");
  assert.equal(loss.length, 1);
  assert.ok(Math.abs(loss[0].dur - 2.5) < 0.05, loss[0].dur);
  assert.equal(loss[0].lap, 3);   // passages à 2,7,12,17 : 13 s est dans le tour 3
  assert.ok(s.pilots[0].time.critical > 0);
  assert.ok(s.pilots[0].badS >= 2);
  const short = run({ dur: 30, passes: every(2, 5, 6), gap: [10, 10.4] }).s;
  assert.equal(short.pilots[0].anomalies.filter(a => a.k === "loss").length, 0, "0,4 s : pas une anomalie");
});

test("valeurs manquantes (mesures ratées) : période instable et constat « mesures ratées »", () => {
  const { s } = run({ dur: 30, passes: every(2, 5, 6), fail: [10, 16, 0.5] });
  const p = s.pilots[0];
  const un = p.anomalies.filter(a => a.k === "unstable");
  assert.equal(un.length, 1);
  assert.ok(un[0].t >= 9 && un[0].t <= 10 && un[0].dur >= 6 && un[0].dur <= 8, JSON.stringify(un[0]));
  assert.ok(p.time.weak > 0.1);
  assert.ok(s.checks.some(c => c.k === "fails"));
});

test("signal faible prolongé : passages faibles en série, constat avec renvoi à la calibration", () => {
  const { s } = run({ passes: every(2, 5, 10), peak: 12 });
  const p = s.pilots[0];
  assert.ok(p.passes.every(x => x.level === "weak"));
  const c = s.checks.find(x => x.k === "lowMargin");
  assert.ok(c && c.calib);
});

test("fond de bruit qui monte (interférence) : détecté seulement s'il dure", () => {
  const long = run({ dur: 40, passes: every(2, 5, 8), noise: [20, 26, 9] }).s;
  const n = long.pilots[0].anomalies.filter(a => a.k === "noise");
  assert.equal(n.length, 1); assert.ok(n[0].dur >= 5);
  const brief = run({ dur: 40, passes: every(2, 5, 8), noise: [20, 21.5, 9] }).s;
  assert.equal(brief.pilots[0].anomalies.filter(a => a.k === "noise").length, 0);
});

test("saturation au passage et pics proches du seuil", () => {
  const { s } = run({ passes: every(2, 5, 8), clipAbove: 15, spikes: [4, 9.5, 14.5, 19.5] });
  assert.ok(s.checks.some(c => c.k === "saturation"));
  assert.equal(s.pilots[0].spikes, 4);
  assert.ok(s.checks.some(c => c.k === "spikes"));
});

test("tour anormalement long (passage peut-être manqué)", () => {
  const ts = [2, 7, 12, 17, 27, 32, 37];   // 17 -> 27 : 10 s pour une médiane de 5
  const { s } = run({ passes: ts });
  const l = s.pilots[0].anomalies.filter(a => a.k === "longLap");
  assert.equal(l.length, 1); assert.equal(l[0].lap, 4); assert.equal(l[0].v, 2);
});

test("données incohérentes : trames perdues entre la C5 et le téléphone", () => {
  const { s } = run({ dur: 20, passes: every(2, 5, 4), lost: 400 });
  assert.equal(s.lostRecords, 400);
  assert.ok(s.checks.some(c => c.k === "linkLoss"));
});

test("aucune mesure : pas de bilan inventé", () => {
  const a = X.create([{ pid: "pA", enterDb: 10, exitDb: 5 }]);
  const s = a.summary({});
  assert.equal(s.rateHz, null);
  assert.deepEqual(s.checks.map(c => c.k), ["noData"]);
  assert.equal(s.pilots[0].levelMean, null);
});

test("sans tours comptés : aucune correspondance de tour inventée", () => {
  const { s } = run({ dur: 30, passes: every(2, 5, 6), gap: [13, 15], laps: false });
  const loss = s.pilots[0].anomalies.find(a => a.k === "loss");
  assert.equal(loss.lap, null);
  assert.ok(s.pilots[0].passes.every(p => p.lap === null));
});

test("alertes : une seule par perte prolongée, réarmée seulement après un retour durable", () => {
  const { alerts } = run({ dur: 60, passes: every(2, 5, 12), gap: [20, 30], alertsOn: true });
  assert.equal(alerts.filter(a => a.kind === "loss").length, 1, JSON.stringify(alerts));
  const two = run({ dur: 90, passes: every(2, 5, 18), gap: [20, 23], alertsOn: true }).alerts;
  // deux pertes séparées de plus de 30 s
  const r = run({ dur: 120, passes: every(2, 5, 24), alertsOn: true, gap: [20, 23] });
  assert.ok(two.filter(a => a.kind === "loss").length === 1);
  assert.equal(r.alerts.filter(a => a.kind === "loss").length, 1);
});

test("alertes désactivées : jamais d'alerte", () => {
  const { alerts } = run({ dur: 40, passes: every(2, 5, 8), gap: [20, 30], peak: 11, alertsOn: false });
  assert.equal(alerts.length, 0);
});

test("alertes : deux passages faibles de suite -> une alerte, pas une par passage", () => {
  const { alerts } = run({ dur: 60, passes: every(2, 5, 12), peak: 12, alertsOn: true });
  assert.equal(alerts.filter(a => a.kind === "weak").length, 1);
});

test("comparaison : avertit quand récepteurs ou gains diffèrent, ne mélange pas", () => {
  const a = run({ passes: every(2, 5, 11) }).s, b = run({ passes: every(2, 5, 11), peak: 12 }).s;
  b.receiver = { board: "xiaoc5", ant: "ext" };
  const c = X.compare([{ key: "a", label: "A", items: [{ rx: a, pi: 0, track: "t1" }] }, { key: "b", label: "B", items: [{ rx: b, pi: 0, track: "t1" }] }]);
  assert.ok(c.warn.includes("receivers")); assert.equal(c.levelComparable, false);
  assert.ok(c.groups[0].marginMed > c.groups[1].marginMed);
  assert.equal(c.groups[1].weakPct, 1);
  const same = X.compare([{ key: "a", label: "A", items: [{ rx: a, pi: 0, track: "t1" }] }, { key: "a2", label: "A2", items: [{ rx: run({ passes: every(2, 5, 11) }).s, pi: 0, track: "t1" }] }]);
  assert.equal(same.levelComparable, true);
});

test("niveaux de passage dérivés des seuils du pilote, réglables", () => {
  assert.equal(X.passLevel(4, 10, 5), "weak");
  assert.equal(X.passLevel(7, 10, 5), "medium");
  assert.equal(X.passLevel(12, 10, 5), "good");
  assert.equal(X.passLevel(25, 10, 5), "excellent");
  assert.equal(X.passLevel(3, 10, 8), "medium", "h = 2 : 3 dB entre h et 2h");
  assert.equal(X.passLevel(7, 10, 5, { ...X.DEFAULTS, passWeakH: 2 }), "weak");
  assert.equal(X.measLevel(0, 200), "critical");
  assert.equal(X.measLevel(199, 200), "excellent");
  assert.equal(X.measLevel(199, 200, true), "good", "saturation : pas excellente");
  assert.equal(X.measLevel(160, 200), "medium");
  assert.equal(X.measLevel(100, 200), "weak");
});

test("bilan allégé pour les vieilles sessions : chiffres gardés, détail retiré", () => {
  const { s } = run({ dur: 20, passes: every(2, 5, 4) });
  const t = X.thin(s);
  assert.equal(t.pilots[0].series, undefined); assert.equal(t.pilots[0].marginMed, s.pilots[0].marginMed); assert.ok(t.thinned);
  assert.ok(s.pilots[0].series.q.length >= 20);
});
