// Moteur de chronométrage (PassDetector, Session) extrait tel quel de timer.html :
// la zone « laps.js » jusqu'à « vtxscan.js ». Aucun matériel nécessaire.
// Lancer : node --test app/src/test/js/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "../../main/assets/timer.html"), "utf8");
const a = html.indexOf("// ---- laps.js ----"), b = html.indexOf("// ---- vtxscan.js ----");
assert.ok(a > 0 && b > a, "zone du moteur introuvable dans timer.html");
const { PassDetector, Session } = new Function(html.slice(a, b) + "\nreturn { PassDetector, Session };")();

// Signal simulé : plancher -60 dB, bosse de +peak dB à chaque passage (en secondes).
function feed(det, passes, { peak = 15, until = null, rate = 1000, noise = 0 } = {}) {
  const out = [], end = until ?? (passes.length ? passes[passes.length - 1] + 2 : 5);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  for (let i = 0; i <= end * rate; i++) {
    const t = i / rate;
    let db = -60 + noise * rnd();
    for (const p of passes) { const d = t - p; if (Math.abs(d) < 0.25) db += peak * Math.cos(d / 0.25 * Math.PI / 2); }
    const r = det.push(t, db);
    if (r) out.push(r);
  }
  return out;
}

test("détection : un passage par bosse, au bon moment", () => {
  const det = new PassDetector({ enterDb: 10, exitDb: 5, minLapS: 3 });
  const r = feed(det, [2, 6.2, 10.1]);
  const ok = r.filter(x => !x.rejected);
  assert.equal(ok.length, 3);
  [2, 6.2, 10.1].forEach((t, i) => assert.ok(Math.abs(ok[i].t - t) < 0.03, `passage ${i} à ${ok[i].t}`));
});

test("détection : signal trop faible = aucun passage", () => {
  const det = new PassDetector({ enterDb: 10, exitDb: 5 });
  assert.equal(feed(det, [2, 6], { peak: 6 }).length, 0);
});

test("détection : passage trop tôt rejeté (minLapS)", () => {
  const det = new PassDetector({ enterDb: 10, exitDb: 5, minLapS: 3 });
  const r = feed(det, [2, 3.5, 6.5]);
  assert.deepEqual(r.map(x => x.rejected || "ok"), ["ok", "too-soon", "ok"]);
});

test("détection : bruit léger sans faux passage", () => {
  const det = new PassDetector({ enterDb: 10, exitDb: 5 });
  assert.equal(feed(det, [], { until: 20, noise: 3 }).length, 0);
});

test("entraînement : le 1er passage lance le chrono, temps au tour et meilleur tour", () => {
  const s = new Session({ mode: "practice" });
  assert.equal(s.pass(0, 10).kind, "start");
  const l1 = s.pass(0, 14.2), l2 = s.pass(0, 18.0), l3 = s.pass(0, 22.4);
  assert.equal(l1.kind, "lap");
  assert.ok(Math.abs(l1.lapS - 4.2) < 1e-9 && Math.abs(l2.lapS - 3.8) < 1e-9);
  assert.equal(l2.best, true); assert.equal(l3.best, false);
  assert.ok(Math.abs(s.pilots[0].best - 3.8) < 1e-9);
});

test("3 tours consécutifs", () => {
  assert.equal(Session.consec([5, 4, 4, 4, 6]), 12);
  assert.equal(Session.consec([5, 4]), null);
  const s = new Session({ mode: "practice" });
  s.pass(0, 0); s.pass(0, 5); s.pass(0, 9);
  const r = s.pass(0, 13);
  assert.equal(r.bestConsec, true);
  assert.equal(s.pilots[0].consec, 13);
});

test("course : ignorée avant le départ, chrono au GO, arrivée au nombre de tours", () => {
  const s = new Session({ mode: "race", laps: 2, pilots: 2 });
  assert.equal(s.pass(0, 1).kind, "ignored");
  s.go(5);
  assert.equal(s.pilots[0].lastT, 5);   // le chrono du pilote démarre exactement au GO
  const r1 = s.pass(0, 6);              // 1er passage après le GO = passage normal (tour 1)
  assert.equal(r1.kind, "lap"); assert.equal(r1.lap, 1); assert.ok(Math.abs(r1.lapS - 1) < 1e-9);
  s.pass(1, 6.5);
  const f = s.pass(0, 14);
  assert.equal(f.finished, true); assert.ok(Math.abs(f.totalS - 9) < 1e-9);
  assert.equal(s.pass(0, 18).kind, "ignored");
  s.pass(1, 15.5);
  assert.ok(s.finished());
  assert.deepEqual(s.standings(), [0, 1]);
});

test("multi-pilotes : chaque pilote a ses propres tours", () => {
  const s = new Session({ mode: "practice", pilots: 3 });
  s.pass(0, 0); s.pass(1, 1); s.pass(2, 2);
  s.pass(0, 4); s.pass(1, 6); s.pass(2, 5);
  assert.deepEqual(s.pilots.map(p => p.laps), [[4], [5], [3]]);
});

test("course au temps : expire, dernier tour compté, pilotes jamais partis terminés", () => {
  const s = new Session({ mode: "timed", pilots: 2, timeS: 60 });
  s.go(0); s.pass(0, 1); s.pass(0, 30);
  s.expire(60);
  assert.equal(s.pilots[1].finished, true);
  const r = s.pass(0, 62);
  assert.equal(r.finished, true); assert.equal(s.pilots[0].laps.length, 2);
  assert.ok(s.finished());
});

test("classements : meilleur tour et 3 consécutifs", () => {
  const b = new Session({ mode: "bestlap", pilots: 2 }); b.go(0);
  b.pass(0, 1); b.pass(0, 6); b.pass(1, 1); b.pass(1, 5.5);
  assert.deepEqual(b.standings(), [1, 0]);
  const c = new Session({ mode: "consec3", pilots: 2 }); c.go(0);
  [1, 5, 9, 13].forEach(t => c.pass(0, t));          // 3 tours de 4 s = 12
  [1, 4, 8, 12, 15].forEach(t => c.pass(1, t));      // 3, 4, 4, 3 : meilleurs 3 = 11
  assert.deepEqual(c.standings(), [1, 0]);
});

// ---- 1.0 RC, audit lot 2 (chronométrage) ----
test("course N tours : le tour 1 (du GO à la gate) compte pour la course, jamais pour les records", () => {
  const s = new Session({ mode: "race", laps: 5, pilots: 1 });
  s.go(100);
  const r1 = s.pass(0, 101.2);
  assert.equal(r1.lap, 1); assert.equal(r1.best, false); assert.equal(s.pilots[0].best, null);
  s.pass(0, 107.2); s.pass(0, 113.4);
  assert.equal(s.pilots[0].consec, null);                 // 1,2 + 6 + 6,2 n'est pas un trio de vrais tours
  assert.ok(Math.abs(s.pilots[0].best - 6) < 1e-9);
  s.pass(0, 119.4); const f = s.pass(0, 125.4);
  assert.equal(f.finished, true); assert.ok(Math.abs(f.totalS - 25.4) < 1e-9);   // 5 tours, temps depuis le GO : règle inchangée
  assert.ok(Math.abs(s.pilots[0].consec - 18) < 1e-9 || Math.abs(s.pilots[0].consec - 18.2) < 1e-9);
});

test("course : C5 redémarrée avant le 1er passage, le tour 1 part de la gate et redevient un tour normal", () => {
  const s = new Session({ mode: "race", laps: 3, pilots: 1 });
  s.go(100); s.clockReset(); s.goT = 0;
  assert.equal(s.pass(0, 5).kind, "resume");
  const r = s.pass(0, 11); assert.equal(r.best, true); assert.equal(s.pilots[0].best, 6);
});

test("fin du temps : c'est l'heure du passage qui compte, pas celle de son annonce", () => {
  const s = new Session({ mode: "timed", pilots: 1, timeS: 60 });
  s.go(0); s.pass(0, 1); s.pass(0, 30);
  s.expire(60.1);                                          // l'appli apprend la fin du temps...
  assert.equal(s.pass(0, 59.85).finished, false);          // ...avant l'annonce d'une gate franchie juste avant
  assert.equal(s.pass(0, 88).finished, true);              // le tour en cours à la fin compte
  assert.equal(s.pilots[0].laps.length, 3);
});

test("reprise : GO recalé, pilotes en course à leur prochain passage, pilote arrivé avec son temps", () => {
  const s = new Session({ mode: "race", laps: 2, pilots: 2 });
  s.pilots[0].laps = [2.8, 2.5]; s.pilots[0].finished = true; s.pilots[1].laps = [4.3]; s.pilots[1].goLap = true;
  s.resumeAt(894);
  assert.ok(Math.abs(s.pilots[0].finishT - 899.3) < 1e-9);
  assert.equal(s.pass(1, 902).kind, "holeshot");
  const f = s.pass(1, 905); assert.equal(f.finished, true); assert.ok(Math.abs(f.totalS - 11) < 1e-9);
  assert.deepEqual(s.standings(), [0, 1]);
});
