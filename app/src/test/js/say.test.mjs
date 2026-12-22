// File des annonces vocales (AN-27) : durées de phrases simulées, sans moteur vocal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { make, MAX_WAIT_MS } = createRequire(import.meta.url)("../../main/assets/c5-say.js");

function bench(msPerChar = 70) {
  let t = 0, end = 0, timers = []; const log = [];
  const io = { now: () => t, busy: () => t < end, later: (f, ms) => timers.push([t + ms, f]),
    cancel: () => { if (t < end) { log.at(-1).cut = true; end = t; } },
    speak: s => { assert.ok(t >= end, "jamais deux phrases en même temps"); log.push({ t, s }); end = t + 300 + s.length * msPerChar; } };
  const q = make(io);
  const run = to => { for (;;) { timers.sort((a, b) => a[0] - b[0]); if (!timers.length || timers[0][0] > to) break; const [a, f] = timers.shift(); t = Math.max(t, a); f(); } t = to; };
  return { q, run, log, at: () => t };
}
const lap = (q, i, n, s) => q.say(`Pilote${i}, lap ${n}, ${s}`, { key: "p" + i, short: `Pilote${i}, ${s}` });

test("un pilote : chaque tour est dit, tout de suite, en entier", () => {
  const b = bench(); for (let n = 1; n <= 5; n++) { b.run(n * 6000); lap(b.q, 0, n, "6.0"); }
  b.run(40000); assert.equal(b.log.length, 5); assert.deepEqual(b.log.map(x => x.t), [6000, 12000, 18000, 24000, 30000]);
  assert.ok(b.log.every(x => !x.cut && x.s.includes("lap")));
});
test("4 pilotes à 0,8 s d'écart : tous les tours dits, aucune phrase coupée, texte court quand ça se bouscule", () => {
  const b = bench(); for (let n = 1; n <= 6; n++) for (let i = 0; i < 4; i++) { b.run(n * 9000 + i * 800); lap(b.q, i, n, "9.0"); }
  b.run(90000); assert.equal(b.log.length, 24); assert.ok(b.log.every(x => !x.cut)); assert.ok(b.log.some(x => !x.s.includes("lap")));
});
test("tours très courts : la voix ne prend jamais plus de 6 s de retard, l'annonce la plus récente gagne", () => {
  const b = bench(110); let last = {};
  for (let n = 1; n <= 20; n++) for (let i = 0; i < 4; i++) { b.run(n * 3000 + i * 300); lap(b.q, i, n, "3." + n); last[`Pilote${i}, 3.${n}`] = b.at(); }
  b.run(120000); assert.ok(b.log.every(x => !x.cut));
  for (const x of b.log) { const k = x.s.replace(/lap \d+, /, ""); assert.ok(x.t - last[k] <= MAX_WAIT_MS + 60, `${x.s} dite ${x.t - last[k]} ms après`); }
});
test("arrivées groupées : jamais perdues, dans l'ordre, même après la fin de session", () => {
  const b = bench(); b.run(1000);
  for (let i = 0; i < 4; i++) { lap(b.q, i, 5, "8.0"); b.run(b.at() + 200); }
  for (let i = 0; i < 4; i++) { b.q.say(`Pilote${i}, finished, position ${i + 1}. 40.0 seconds`, { key: "p" + i, keep: true }); b.run(b.at() + 200); }
  b.q.flush(); b.run(60000);
  const f = b.log.filter(x => x.s.includes("finished")); assert.deepEqual(f.map(x => x.s.slice(0, 7)), ["Pilote0", "Pilote1", "Pilote2", "Pilote3"]); assert.ok(f.every(x => !x.cut));
});
test("une arrivée remplace le tour en attente du même pilote, jamais l'inverse", () => {
  const b = bench(); lap(b.q, 1, 1, "9.0"); lap(b.q, 0, 2, "9.0"); b.q.say("Pilote0, finished. 3 laps", { key: "p0", keep: true }); lap(b.q, 0, 4, "9.9"); b.run(30000);
  assert.equal(b.log.filter(x => x.s.startsWith("Pilote0, finished")).length, 1); assert.ok(!b.log.some(x => x.s.includes("lap 2")));
});
test("GO : immédiat, coupe « Prêt » ; une nouvelle session vide la file ; le temps restant passe devant", () => {
  const b = bench(300); b.q.say("Ready"); b.run(100); b.q.say("Go", { now: true }); assert.deepEqual(b.log.map(x => [x.t, x.s, !!x.cut]), [[0, "Ready", true], [100, "Go", false]]);
  lap(b.q, 0, 1, "9.0"); b.q.say("One minute left", { key: "time", first: true }); b.run(20000); assert.equal(b.log[2].s, "One minute left");
  lap(b.q, 0, 2, "9.0"); lap(b.q, 1, 2, "9.0"); b.q.clear(); const n = b.log.length; b.run(60000); assert.equal(b.log.length, n); assert.equal(b.q.size(), 0);
});
