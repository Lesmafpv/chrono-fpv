// Données de l'appli (c5-data.js) : statistiques, sauvegarde, récupération, migration,
// identifiants permanents, comparateur. Lancer : node --test app/src/test/js/
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const D = require("../../main/assets/c5-data.js");

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

// ---- statistiques ----
test("stats : moyenne, médiane, écart-type, quartiles", () => {
  const s = D.stats([4, 5, 6, 5, 5]);
  assert.equal(s.n, 5); assert.equal(s.best, 4); assert.equal(s.worst, 6);
  near(s.mean, 5); near(s.median, 5); near(s.sd, Math.sqrt(0.5));
  near(s.q1, 5); near(s.q3, 5); near(s.consec3, 15);   // 4+5+6, 5+6+5, 6+5+5
});
test("stats : médiane paire, tour unique, liste vide, valeurs invalides ignorées", () => {
  near(D.stats([1, 2, 3, 4]).median, 2.5);
  const one = D.stats([4.2]); assert.equal(one.sd, null); assert.equal(one.consec3, null);
  assert.equal(D.stats([]).n, 0); assert.equal(D.stats([]).best, null);
  assert.equal(D.stats([4, null, NaN, -1, "x", 5]).n, 2);
});
test("% proches du record (5 %)", () => {
  const s = D.stats([4.0, 4.1, 4.2, 4.3, 5.0]);   // 4.0 * 1.05 = 4.2
  assert.equal(s.nearPbN, 3); near(s.nearPb, 0.6);
  assert.equal(D.stats([4.1, 4.2], 4.0).nearPbN, 2);
});
test("régularité : même meilleur tour, dispersion différente", () => {
  const steady = D.stats([4.0, 4.1, 4.1, 4.2, 4.1]), wild = D.stats([4.0, 5.5, 4.2, 6.0, 4.4]);
  assert.equal(steady.best, wild.best);
  assert.ok(steady.sd < wild.sd / 3 && steady.cv < wild.cv && steady.iqr < wild.iqr);
});
test("fiabilité selon tours et sessions", () => {
  assert.equal(D.reliability(5, 1), "low");
  assert.equal(D.reliability(20, 1), "ok");
  assert.equal(D.reliability(40, 3), "good");
});

// ---- historique ----
const sess = (id, laps, o = {}) => Object.assign({ id, date: id, mode: "practice", pilots: [{ pid: "pA", name: "A", laps }] }, o);
test("historique corrompu : signalé, jamais pris pour vide", () => {
  assert.equal(D.parseHistory("{oups").ok, false);
  assert.equal(D.parseHistory('{"a":1}').ok, false);
  assert.deepEqual(D.parseHistory(null), { ok: true, list: [] });
  const r = D.parseHistory(JSON.stringify([sess(1, [4]), { bad: 1 }, null]));
  assert.equal(r.ok, true); assert.equal(r.list.length, 1); assert.equal(r.dropped, 2);
});
test("upsert : pas de doublon, ordre par date, limite", () => {
  let h = [sess(1, [4]), sess(2, [5])];
  h = D.upsert(h, sess(2, [5, 6]));
  assert.equal(h.length, 2); assert.deepEqual(h[1].pilots[0].laps, [5, 6]);
  h = D.upsert(h, sess(0, [3]), 2);
  assert.deepEqual(h.map(s => s.id), [1, 2]);   // la plus ancienne sort
});

// ---- session en cours / récupération ----
const snap = o => D.liveSnapshot(Object.assign({ id: 100, startedAt: 100, savedAt: 200, mode: "practice", lapsToWin: 3, timeMin: 3, elapsedS: null,
  pilots: [{ pid: "pA", name: "A", ch: "R1", mhz: 5658, laps: [4.1, 3.9] }] }, o));
test("instantané : relu, tours invalides retirés, refus des données étrangères", () => {
  const s = snap({ pilots: [{ pid: "pA", name: "A", laps: [4.1, null, -2, 3.9] }] });
  const r = D.parseLive(JSON.stringify(s));
  assert.deepEqual(r.pilots[0].laps, [4.1, 3.9]);
  assert.equal(D.parseLive("pas du json"), null);
  assert.equal(D.parseLive('{"kind":"autre"}'), null);
  assert.equal(D.parseLive(null), null);
});
test("deux copies : la plus complète l'emporte", () => {
  const a = snap({ savedAt: 300 }), b = snap({ savedAt: 250, pilots: [{ pid: "pA", name: "A", laps: [4.1, 3.9, 4.0] }] });
  assert.equal(D.newerLive(a, b), b);
  assert.equal(D.newerLive(null, a), a);
  const other = snap({ id: 999, savedAt: 400 });
  assert.equal(D.newerLive(a, other), other);
});
test("reprise : seulement connecté, et si la session peut encore continuer", () => {
  assert.equal(D.canResume(snap(), false), false);
  assert.equal(D.canResume(snap(), true), true);
  assert.equal(D.canResume(snap({ mode: "timed", timeMin: 2, elapsedS: 60 }), true), true);
  assert.equal(D.canResume(snap({ mode: "timed", timeMin: 2, elapsedS: 118 }), true), false);
  assert.equal(D.canResume(snap({ mode: "timed", elapsedS: null }), true), false);
  assert.equal(D.canResume(snap({ mode: "race", lapsToWin: 2 }), true), false);   // déjà 2 tours
  assert.equal(D.canResume(snap({ mode: "race", lapsToWin: 5 }), true), true);
});
test("interrompue -> historique : statut, mêmes tours, pas de doublon à la fin", () => {
  const live = snap();
  const e = D.liveToHistory(live, "interrupted");
  assert.equal(e.status, "interrupted"); assert.equal(e.id, 100); assert.deepEqual(e.pilots[0].laps, [4.1, 3.9]);
  let h = D.upsert([sess(1, [5])], e);
  h = D.upsert(h, Object.assign({}, e, { status: "completed", pilots: [{ pid: "pA", name: "A", laps: [4.1, 3.9, 4.0] }] }));
  assert.equal(h.length, 2); assert.equal(h[1].status, "completed");
  assert.equal(D.liveLapCount(live), 2);
});
test("historique existant intact après sauvegarde", () => {
  const old = [sess(1, [5, 5.1]), sess(2, [4.8])], copy = JSON.stringify(old);
  D.upsert(old, sess(3, [4]));
  assert.equal(JSON.stringify(old), copy);
});

// ---- identifiants permanents ----
const legacy = () => [
  { id: 1, date: 1, mode: "practice", pilots: [{ name: "Max", laps: [5], droneName: "Hawk" }, { name: "Max", laps: [6] }] },
  { id: 2, date: 2, mode: "practice", pilots: [{ name: "Léa", laps: [4] }] },
];
test("migration : rattache par nom, jamais deux pilotes d'une session au même id, rien d'effacé", () => {
  const src = legacy(), copy = JSON.stringify(src);
  const m = D.migrate(src, [], [{ id: "pMax", name: "Max" }], [{ id: "d1", name: "Hawk" }]);
  assert.equal(JSON.stringify(src), copy, "l'original n'est pas modifié");
  const s1 = m.history[0];
  assert.equal(s1.pilots[0].pid, "pMax"); assert.equal(s1.pilots[0].pidBy, "name");
  assert.notEqual(s1.pilots[1].pid, "pMax");
  assert.equal(s1.pilots[0].drone, "d1");
  assert.equal(m.history.length, 2); assert.equal(s1.schema, 2); assert.equal(s1.status, "completed");
  assert.deepEqual(m.history.map(s => s.pilots.map(p => p.laps)), src.map(s => s.pilots.map(p => p.laps)));
  assert.equal(m.registry.length, 3);
});
test("migration : un drone en double par nom n'est pas deviné", () => {
  const m = D.migrate(legacy(), [], [], [{ id: "d1", name: "Hawk" }, { id: "d2", name: "Hawk" }]);
  assert.equal(m.history[0].pilots[0].drone, undefined);
});
test("migration : idempotente", () => {
  const m1 = D.migrate(legacy(), [], [{ id: "pMax", name: "Max" }], []);
  const m2 = D.migrate(m1.history, m1.registry, [{ id: "pMax", name: "Max" }], []);
  assert.equal(JSON.stringify(m2.history), JSON.stringify(m1.history));
  assert.equal(m2.registry.length, m1.registry.length);
});
test("renommage : l'historique suit l'identifiant", () => {
  const h = [sess(1, [4]), sess(2, [3.8])];
  const reg = [{ id: "pA", name: "Nouveau nom" }];
  const a = D.aggregate(D.rows(h, { pid: "pA" }));
  assert.equal(a.nLaps, 2); assert.equal(a.stats.best, 3.8); assert.equal(reg[0].name, "Nouveau nom");
});
test("séparer puis fusionner : sessions déplacées, aucune supprimée", () => {
  const m = D.migrate(legacy(), [], [{ id: "pMax", name: "Max" }], []);
  const d = D.detachByName(m.history, m.registry, "pMax");
  assert.equal(d.moved, 1); assert.equal(d.history[0].pilots[0].pid, d.pilot.id);
  const back = D.mergePilots(d.history, d.registry, d.pilot.id, "pMax");
  assert.equal(back.moved, 1); assert.equal(back.history[0].pilots[0].pid, "pMax");
  assert.equal(back.history.length, 2);
  // fusion impossible dans une même session : on garde les deux
  const other = m.history[0].pilots[1].pid;
  const no = D.mergePilots(m.history, m.registry, other, "pMax");
  assert.equal(no.moved, 0);
});
test("drones : le bon drone pour le bon tour", () => {
  const h = [{ id: 1, date: 1, mode: "practice", pilots: [{ pid: "pA", name: "A", drone: "d1", laps: [4, 4.1] }, { pid: "pB", name: "B", drone: "d2", laps: [5] }] }];
  assert.deepEqual(D.rows(h, { drone: "d1" }).map(r => r.pid), ["pA"]);
  assert.deepEqual(D.rows(h, { drone: "d2" })[0].laps, [5]);
});

// ---- tableau de bord / comparateur ----
function mk(pid, track, days, lapsFn, mode = "practice") {
  return days.map(d => ({ id: d * 10 + pid.length, date: d * 864e5, mode, track, trackName: track,
    pilots: [{ pid, name: pid, laps: lapsFn(d) }] }));
}
test("filtres : piste, période, type", () => {
  const h = mk("pA", "t1", [1, 2, 3], () => [4, 4]).concat(mk("pA", "t2", [4], () => [6], "race"));
  assert.equal(D.rows(h, { track: "t1" }).length, 3);
  assert.equal(D.rows(h, { track: "*" }).length, 4);
  assert.equal(D.rows(h, { from: 2.5 * 864e5 }).length, 2);
  assert.equal(D.rows(h, { mode: "racing" }).length, 1);
  assert.equal(D.rows(h, { mode: "practice" }).length, 3);
});
test("tendance : absente avec peu de données, présente sinon", () => {
  const few = D.aggregate(D.rows(mk("pA", "t1", [1, 2, 3], () => [4, 4]), {}));
  assert.equal(D.trend(few.series, "best"), null);
  const thin = D.aggregate(D.rows(mk("pA", "t1", [1, 2, 3, 4, 5, 6], () => [4, 4]), {}));
  assert.equal(D.trend(thin.series, "best"), null, "moins de 15 tours de chaque côté");
  const rich = D.aggregate(D.rows(mk("pA", "t1", [1, 2, 3, 4, 5, 6], d => Array(8).fill(5 - d * 0.1)), {}));
  const t = D.trend(rich.series, "best");
  assert.ok(t && t.delta < 0);
});
test("comparateur : deux pilotes, écarts et vainqueur par ligne", () => {
  const h = mk("pA", "t1", [1, 2, 3], () => [4, 4.1, 4.2, 4.1]).concat(mk("pB", "t1", [1, 2, 3], () => [4, 5, 6, 4.5]));
  const r = D.compare(h, { pid: "pA", track: "t1" }, { pid: "pB", track: "t1" });
  near(r.diff.best.delta, 0); assert.equal(r.diff.best.winner, null);
  assert.equal(r.diff.sd.winner, "a"); assert.ok(r.diff.mean.delta > 0);
  assert.deepEqual(r.warn, ["few"]);
});
test("comparateur : avertit pour pistes et types différents", () => {
  const h = mk("pA", "t1", [1], () => [4, 4]).concat(mk("pB", "t2", [1], () => [5, 5], "race"));
  const r = D.compare(h, { pid: "pA", track: "*" }, { pid: "pB", track: "*" });
  assert.ok(r.warn.includes("tracks") && r.warn.includes("modes"));
});
test("comparateur : données insuffisantes, rien d'inventé", () => {
  const h = mk("pA", "t1", [1], () => [4]);
  const r = D.compare(h, { pid: "pA" }, { pid: "pZ" });
  assert.equal(r.b.nLaps, 0); assert.equal(r.diff.best, null); assert.equal(r.b.stats.best, null);
});
test("comparateur : deux drones du même pilote", () => {
  const h = [{ id: 1, date: 1, mode: "practice", pilots: [{ pid: "pA", name: "A", drone: "d1", laps: [4, 4] }] },
             { id: 2, date: 2, mode: "practice", pilots: [{ pid: "pA", name: "A", drone: "d2", laps: [3.5, 3.6] }] }];
  const r = D.compare(h, { drone: "d1" }, { drone: "d2" });
  assert.equal(r.diff.best.winner, "b"); assert.equal(r.a.nSessions, 1);
});

// ---- 1.0 RC, audit lot 2 ----
const sess2 = (id, mode, laps, extra = {}) => ({ id, date: id, mode, schema: 2, pilots: [{ pid: "p", name: "A", laps, ...extra }] });
test("3 consécutifs : jamais à cheval sur deux sessions", () => {
  const h = [sess2(1e12, "practice", [5, 5, 3]), sess2(1e12 + 1e6, "practice", [3, 3, 5])];
  assert.equal(D.aggregate(D.rows(h, {})).stats.consec3, 11);
  assert.equal(D.aggregate(D.rows([sess2(1e12, "practice", [5, 5]), sess2(1e12 + 1, "practice", [3])], {})).stats.consec3, null);
});
test("tour du départ (course N tours) : hors records et statistiques", () => {
  const laps = [1.17, 6, 6.2];
  assert.deepEqual(D.recLaps("race", { laps, goLap: true }), [6, 6.2]);
  assert.deepEqual(D.recLaps("race", { laps, goLap: false }), laps);
  assert.deepEqual(D.recLaps("race", { laps, total: 13.37 }), [6, 6.2]);      // session d'avant : total = somme des tours
  assert.deepEqual(D.recLaps("race", { laps, total: 14.9 }), laps);           // ancienne règle : départ à la gate
  assert.deepEqual(D.recLaps("practice", { laps, goLap: true }), laps);
  assert.equal(D.aggregate(D.rows([sess2(1e12, "race", laps, { goLap: true })], {})).stats.best, 6);
});
test("session en cours : le tour du départ est retenu jusqu'à l'historique", () => {
  const snap = D.parseLive(JSON.stringify(D.liveSnapshot({ id: 1, startedAt: 1e12, savedAt: 1e12, mode: "race", lapsToWin: 5, elapsedS: 9, pilots: [{ pid: "p", name: "A", mhz: 5658, laps: [1.2, 6], goLap: true }] })));
  assert.equal(snap.pilots[0].goLap, true);
  assert.equal(D.liveToHistory(snap).pilots[0].goLap, true);
});
