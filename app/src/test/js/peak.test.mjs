// Détecteur « Pic lissé » (option) : signaux simulés qui ressemblent aux relevés réels
// (boucle d'environ 4 s, pics de 12 à 38 dB, bruit rapide de ±5 dB, bruit de fond entre les passages).
// Le détecteur classique (PassDetector) n'est pas modifié : ses tests sont dans engine.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "../../main/assets/timer.html"), "utf8");
const a = html.indexOf("// ---- laps.js ----"), b = html.indexOf("// ---- vtxscan.js ----");
const { PassDetector, PeakDetector } = new Function(html.slice(a, b) + "\nreturn { PassDetector, PeakDetector };")();

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const gauss = r => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) * 1.41; };

// Signal brut à 100 Hz. peaks: [[temps, hauteur dB]], largeur ~1,2 s (écart type 0,45 s).
function makeSignal({ dur, peaks, noise = 4, base = 2, seed = 1, wander = 0, extra }) {
  const r = rng(seed), out = [];
  for (let t = 0; t < dur; t += 0.01) {
    let v = base + wander * Math.sin(t * 0.7);
    for (const [pt, h] of peaks) v += h * Math.exp(-0.5 * ((t - pt) / 0.45) ** 2);
    if (extra) v += extra(t);
    v += noise * gauss(r);
    out.push([t, Math.max(0, v)]);
  }
  return out;
}
function run(det, sig) {
  const found = [];
  for (const [t, v] of sig) { const p = det.push(t, v); if (p && !p.rejected) found.push(p); }
  return found;
}
// Passages de chaque détecteur retrouvés (écart max `tol` s) ; retourne { hits, extra }.
function match(found, truth, tol) {
  const used = new Set(); let hits = 0, err = 0, worst = 0;
  for (const [tt] of truth) {
    const j = found.findIndex((p, k) => !used.has(k) && Math.abs(p.t - tt) <= tol);
    if (j >= 0) { used.add(j); hits++; const e = Math.abs(found[j].t - tt); err += e; worst = Math.max(worst, e); }
  }
  return { hits, extra: found.length - used.size, mean: hits ? err / hits : 0, worst };
}

// Boucle de 4 s, hauteurs irrégulières comme sur les graphiques (12 à 38 dB).
const HEIGHTS = [22, 18, 38, 20, 25, 12, 21, 30, 17, 24, 22, 19, 28, 15, 23, 26, 20, 16, 33, 21];
const truth = HEIGHTS.map((h, i) => [6 + i * 4, h]);

test("signal propre : tous les passages, heure du sommet à moins de 0,15 s", () => {
  const sig = makeSignal({ dur: 90, peaks: truth, noise: 0.3, seed: 3 });
  const m = match(run(new PeakDetector({ enterDb: 10, exitDb: 5, minLapS: 3 }), sig), truth, 0.5);
  assert.equal(m.hits, truth.length); assert.equal(m.extra, 0); assert.ok(m.worst < 0.15, "écart max " + m.worst);
});

test("signal bruité comme les relevés : au moins 90 % des passages, au plus 1 en trop", () => {
  for (const seed of [11, 12, 13, 14]) {
    const sig = makeSignal({ dur: 90, peaks: truth, noise: 5, base: 3, seed });
    const m = match(run(new PeakDetector({ enterDb: 10, exitDb: 5, minLapS: 3 }), sig), truth, 0.6);
    assert.ok(m.hits >= Math.ceil(truth.length * 0.9), `graine ${seed} : ${m.hits}/${truth.length}`);
    assert.ok(m.extra <= 1, `graine ${seed} : ${m.extra} en trop`);
    assert.ok(m.mean < 0.25, `graine ${seed} : écart moyen ${m.mean.toFixed(2)} s`);
  }
});

test("avec l'entrée à 22 dB le classique manque des passages que le pic lissé garde", () => {
  const sig = makeSignal({ dur: 90, peaks: truth, noise: 5, base: 3, seed: 21 });
  const classic = match(run(new PassDetector({ enterDb: 22, exitDb: 12, minLapS: 3 }), sig), truth, 0.8);
  const peak = match(run(new PeakDetector({ enterDb: 22, exitDb: 12, minLapS: 3 }), sig), truth, 0.8);
  console.log(`  classique (22/12) : ${classic.hits}/${truth.length} · pic lissé : ${peak.hits}/${truth.length}`);
  assert.ok(peak.hits > classic.hits, "le pic lissé devrait retrouver plus de passages");
});

test("bruit seul pendant 120 s (écart type 5 dB, dérive lente de 6 dB) : aucun passage en sensibilité Basse", () => {
  for (const seed of [31, 32, 33]) {
    const sig = makeSignal({ dur: 120, peaks: [], noise: 5, base: 3, seed, wander: 3 });
    assert.equal(run(new PeakDetector({ enterDb: 16, exitDb: 8, minLapS: 3 }), sig).length, 0, "graine " + seed);
  }
});

test("bruit seul en sensibilité Moyenne : au plus 1 faux passage par minute (limite connue : Haute est trop sensible pour un signal aussi bruité)", () => {
  let n = 0;
  for (const seed of [41, 42, 43]) n += run(new PeakDetector({ enterDb: 10, exitDb: 5, minLapS: 3 }), makeSignal({ dur: 120, peaks: [], noise: 5, base: 3, seed })).length;
  assert.ok(n <= 6, "faux passages " + n + " sur 6 min");
});

test("tour minimum : deux pics à 2 s d'écart ne donnent qu'un tour", () => {
  const sig = makeSignal({ dur: 40, peaks: [[10, 25], [12, 25], [20, 25]], noise: 0.5, seed: 5 });
  const found = run(new PeakDetector({ enterDb: 10, exitDb: 5, minLapS: 3 }), sig);
  assert.ok(found.length >= 2 && found.length <= 3, "passages " + found.length);
  assert.ok(found.every((p, i) => i === 0 || p.t - found[i - 1].t >= 3), "écart minimal non respecté");
});

test("drone garé à la gate 15 s : pas de rafale, et il détecte encore le passage suivant", () => {
  const sig = makeSignal({ dur: 60, peaks: [[40, 25]], noise: 2, seed: 6, extra: t => (t > 10 && t < 25 ? 22 : 0) });
  const found = run(new PeakDetector({ enterDb: 10, exitDb: 5, minLapS: 3 }), sig);
  assert.ok(found.length <= 3, "passages " + found.length);
  assert.ok(found.some(p => Math.abs(p.t - 40) < 0.5), "passage à 40 s non détecté");
});

test("même interface que PassDetector (le reste de l'appli ne voit pas la différence)", () => {
  const d = new PeakDetector({ enterDb: 10, exitDb: 5, minLapS: 3 });
  for (const k of ["push", "configure", "reset", "newSession", "above"]) assert.equal(typeof d[k], "function", k);
  d.push(0, 5); d.push(0.01, 6);
  assert.ok(Number.isFinite(d.floor) && Number.isFinite(d.above()) && Number.isFinite(d.enterDb) && Number.isFinite(d.exitDb));
  assert.equal(typeof d.inPass, "boolean");
  assert.equal(d.push(0.02, NaN), null);
  d.reset(); assert.equal(d.above(), 0);
});

test("sensibilité : une entrée haute relève la hauteur minimale d'un passage", () => {
  const low = new PeakDetector({ enterDb: 6, exitDb: 3 }), high = new PeakDetector({ enterDb: 24, exitDb: 12 });
  assert.ok(high.baseProm > low.baseProm);
  const weak = [[10, 6], [18, 6], [26, 6]];
  const sig = makeSignal({ dur: 40, peaks: weak, noise: 0.5, seed: 8 });
  assert.equal(run(new PeakDetector({ enterDb: 24, exitDb: 12, minLapS: 3 }), sig).length, 0);
  assert.equal(run(new PeakDetector({ enterDb: 6, exitDb: 3, minLapS: 3 }), sig).length, 3);
});

// ---- audit AN-06 (22/12/2026) : passages perdus ----
test("cadence USB d'un pilote seul (8240 mesures/s), tours lents : tous les passages, aucune erreur", () => {
  const d = new PeakDetector({ enterDb: 10, exitDb: 5, minLapS: 3 }), r = rng(7), pk = [6, 15, 25, 36], got = [];
  for (let i = 0; i < 40 * 8240; i++) {
    const t = i / 8240; let v = 20;
    for (const p of pk) v += 26 * Math.exp(-0.5 * ((t - p) / 0.9) ** 2);
    const x = d.push(t, v + gauss(r)); if (x && !x.rejected) got.push(x.t);
  }
  assert.equal(got.length, 4); got.forEach((t, i) => assert.ok(Math.abs(t - pk[i]) < 0.15, `${t} / ${pk[i]}`));
  assert.ok(d.samples.length <= 20000);
});

test("la sécurité « garé » ne coupe plus un passage qui commence 8 s après le creux", () => {   // creux juste après le passage, puis remontée lente
  for (let gap = 8; gap <= 12; gap += 0.1) {   // le sommet tombe à tous les instants autour des 8 s
    const d = new PeakDetector({ enterDb: 10, exitDb: 5, minLapS: 3 }), pk = [3, 3 + gap, 3 + 2 * gap], got = [];
    for (let i = 0; i < (5 + 2 * gap) * 200; i++) { const t = i / 200, last = pk.filter(p => p + 2 <= t).pop(); let v = 20 + (last ? 0.15 * (t - last - 2) : 0); for (const p of pk) v += 25 * Math.exp(-0.5 * ((t - p) / 0.8) ** 2); const x = d.push(t, v); if (x && !x.rejected) got.push(x.t); }
    assert.equal(got.length, 3, `écart ${gap.toFixed(1)} s : ${got.map(t => t.toFixed(1))}`);
  }
});

test("bosses très fortes avant Démarrer : les passages plus faibles sont quand même comptés", () => {
  const d = new PeakDetector({ enterDb: 10, exitDb: 5, minLapS: 3 }), pk = [[4, 38], [9, 34], ...Array.from({ length: 10 }, (_, k) => [20 + 7 * k, 13])]; let n = 0, go = false;
  for (let i = 0; i < 92 * 200; i++) { const t = i / 200; if (!go && t > 14) { go = true; d.newSession(); } let v = 20; for (const [p, h] of pk) v += h * Math.exp(-0.5 * ((t - p) / 0.4) ** 2); const x = d.push(t, v); if (go && x && !x.rejected) n++; }
  assert.equal(n, 10);
});
