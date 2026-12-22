// Calibration en vol (c5-flycal.js) et détecteur qui l'utilise (FlyDetector, timer.html), sur des vols simulés (flysim.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { scenario, flight, score, rng } from "./flysim.mjs";

const here = dirname(fileURLToPath(import.meta.url)), A = join(here, "../../main/assets/");
const F = createRequire(import.meta.url)(A + "c5-flycal.js");
const html = readFileSync(A + "timer.html", "utf8");
const cut = (a, b) => html.slice(html.indexOf(a), html.indexOf(b));
const { PassDetector, FlyDetector } = new Function("window", cut("// ---- laps.js ----", "// ---- vtxscan.js ----") + cut("class FlyDetector", "function openCalib()") + "\nreturn { PassDetector, FlyDetector };")({ C5FlyCal: F });

const trace = f => { const R = new F.Recorder(); for (const [t, v] of f.out) R.push(t, v, false); return R.trace(); };
const learn = (s, seed, laps = 5, said = laps + 1) => { const f = flight(s, seed, laps, { ground: true }); return { f, a: F.analyze(PassDetector, trace(f), said) }; };
const fly = (model, f, o = {}) => { const d = new FlyDetector(model, { enterDb: model.low, exitDb: model.lowExit, minLapS: 3, ...o }), ok = [], no = []; d.newSession(); for (const [t, v] of f.out) { const p = d.push(t, v); if (p) (p.rejected ? no : ok).push(p); } return { ok, no, d }; };

test("calibration : retrouve les passages dans la gate malgré une branche à 45-70 cm", () => {
  let bad = 0;
  for (let i = 0; i < 25; i++) {
    const { f, a } = learn(scenario(rng(7000 + i)), 7100 + i);
    assert.ok(a.ok); assert.ok(F.valid(a.model)); assert.equal(a.laps.length, a.passes.length - 1);
    const s = score(a.passes.map(p => p.t), f.pass); if (s.miss || s.fals) bad++;
  }
  assert.ok(bad <= 3, bad + " vols mal lus sur 25");
});

test("séances après calibration : bien moins d'erreurs que le préréglage Moyenne", () => {
  const n = { fly: 0, preset: 0, perfect: 0, passes: 0 };
  for (let i = 0; i < 25; i++) {
    const s = scenario(rng(7000 + i)), { a } = learn(s, 7100 + i), te = flight(s, 7200 + i, 20);
    const r = score(fly(a.model, te).ok.map(p => p.t), te.pass);
    const d = new PassDetector({ enterDb: 10, exitDb: 5, minLapS: 3 }), q = []; for (const [t, v] of te.out) { const p = d.push(t, v); if (p && !p.rejected) q.push(p.t); }
    const m = score(q, te.pass); n.fly += r.miss + r.fals; n.preset += m.miss + m.fals; n.passes += te.pass.length; if (!r.miss && !r.fals) n.perfect++;
  }
  assert.ok(n.fly < 0.06 * n.passes, JSON.stringify(n)); assert.ok(n.fly * 4 < n.preset, JSON.stringify(n)); assert.ok(n.perfect >= 17, JSON.stringify(n));
});

test("avec un blindage de 8 dB : quasiment aucune erreur", () => {
  let err = 0, tot = 0;
  for (let i = 0; i < 20; i++) { const s = scenario(rng(8000 + i), { shield: 8 }), { a } = learn(s, 8100 + i), te = flight(s, 8200 + i, 20), r = score(fly(a.model, te).ok.map(p => p.t), te.pass); err += r.miss + r.fals; tot += te.pass.length; }
  assert.ok(err <= 0.01 * tot, err + " erreurs sur " + tot);
});

test("circuit sans autre endroit proche : verdict bon, pas d'autre endroit signalé, séance parfaite", () => {
  const s = scenario(rng(42), { alone: true, T: 6 }), { a } = learn(s, 43), te = flight(s, 44, 15);
  assert.equal(a.level, "good"); const r = score(fly(a.model, te).ok.map(p => p.t), te.pass); assert.deepEqual(r, { miss: 0, fals: 0 });
});

test("nombre de passages annoncé de travers : le bon nombre est proposé", () => {
  let good = 0; for (let i = 0; i < 12; i++) { const { a } = learn(scenario(rng(8500 + i)), 8600 + i, 5, 7); if (a.alt === 6) good++; }
  assert.ok(good >= 10, good + " / 12");
});

test("enregistrement vide, trop court ou sans passage : refus expliqué, jamais d'exception", () => {
  const t0 = new F.Recorder().trace(); assert.equal(F.analyze(PassDetector, t0, 6).ok, false);
  const R = new F.Recorder(); for (let t = 0; t < 1; t += 0.01) R.push(t, -80, false); assert.equal(F.analyze(PassDetector, R.trace(), 6).code, "short");
  const Q = new F.Recorder(), r = rng(3); for (let t = 0; t < 40; t += 0.01) Q.push(t, -88 + r(), false); const q = F.analyze(PassDetector, Q.trace(), 6); assert.equal(q.ok, false); assert.match(q.code, /nosignal|few|nomatch/);
});

test("enregistrement borné à la durée maximale, mesures illisibles ignorées", () => {
  const R = new F.Recorder(); for (let t = 0; t < F.MAX_S + 60; t += 0.05) R.push(t, -80, false); R.push(NaN, -80, false); R.push(1, NaN, false);
  assert.ok(R.duration() <= F.MAX_S + 1); assert.ok(R.trace().t.every(Number.isFinite) && R.trace().v.every(Number.isFinite));
});

test("FlyDetector : autres endroits signalés « elsewhere », référence du tour gardée, temps minimum plafonné", () => {
  const s = scenario(rng(8001), { shield: 8, T: 5 }), { a } = learn(s, 8101), te = flight(s, 8201, 10), r = fly(a.model, te, { minLapS: 30 });
  assert.ok(Math.abs(r.d.guardS - 0.6 * a.model.T) < 1e-9);          // 30 s demandées : jamais plus de 60 % du tour appris
  assert.equal(r.ok.length, 11); assert.ok(r.no.every(p => p.rejected === "elsewhere"));
  r.d.configure({ enterDb: a.model.low, exitDb: a.model.lowExit, minLapS: 1 }); assert.equal(r.d.guardS, 1); assert.equal(r.d.minLapS, 0); assert.equal(r.d.maxPassS, 4);
  r.d.newSession(); assert.equal(r.d.lastLapT, null); r.d.reset(); assert.equal(r.d.v, null);
});

test("modèle abîmé ou incomplet : refusé", () => {
  const { a } = learn(scenario(rng(8001)), 8101), m = JSON.parse(JSON.stringify(a.model)); assert.ok(F.valid(m));
  for (const bad of [null, {}, { ...m, v: 2 }, { ...m, T: null }, { ...m, low: NaN }, { ...m, others: null }, { ...m, others: [{ u: 1 }] }, { ...m, lowExit: m.low + 1 }]) assert.equal(F.valid(bad), false);
});
