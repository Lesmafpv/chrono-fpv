// Commandes vocales (1.1.1) : reconnaissance du texte et décision selon l'état (c5-voice.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const V = require("../../main/assets/c5-voice.js");

test("seul « chrono » + commande, dans cet ordre, est une commande", () => {
  assert.equal(V.parse("chrono pause"), "pause");
  assert.equal(V.parse("[unk] chrono go"), "go");
  assert.equal(V.parse("chrono reprise"), "go");
  assert.equal(V.parse("chrono stop"), "stop");
  // modèle anglais : il entend « chronos » (« chrono » n'est pas dans son vocabulaire)
  assert.equal(V.parse("chronos pause"), "pause");
  assert.equal(V.parse("chronos resume"), "go");
  assert.equal(V.parse("[unk] chronos stop"), "stop");
  // 1.0 bêta 4 : relancer une session
  assert.equal(V.parse("chrono reprendre"), "again");
  assert.equal(V.parse("[unk] chronos restart"), "again");
  for (const t of ["stop", "pause", "go go", "stop chrono", "go chrono", "chrono", "[unk]", "", "chronostop", "chrono stopper", "le chrono s'est arrêté", "chronoss pause", "resume", "stop chronos", "reprendre", "restart", "reprendre chrono"])
    assert.equal(V.parse(t), null, t);
});

const fly = { running: true, paused: false, raced: false, stopArmedAt: 0 };
test("en vol (entraînement) : pause agit, go est ignoré", () => {
  assert.deepEqual(V.decide("pause", fly, 1000), { act: "pause", say: "paused" });
  assert.deepEqual(V.decide("go", fly, 1000), { act: "none", say: null });
});
test("en pause : go reprend, pause est ignoré (confusion de la reconnaissance sans effet)", () => {
  const p = { ...fly, paused: true };
  assert.deepEqual(V.decide("go", p, 1000), { act: "go", say: "resumed" });
  assert.deepEqual(V.decide("pause", p, 1000), { act: "none", say: null });
});
test("course : pas de pause (le dit), stop reste possible", () => {
  const r = { ...fly, raced: true };
  assert.deepEqual(V.decide("pause", r, 1000), { act: "none", say: "noPauseRace" });
  assert.equal(V.decide("stop", r, 1000).act, "arm");
});
test("stop : à dire deux fois dans les 6 s", () => {
  assert.deepEqual(V.decide("stop", fly, 10000), { act: "arm", say: "confirmStop" });
  assert.deepEqual(V.decide("stop", { ...fly, stopArmedAt: 10000 }, 15900), { act: "stop", say: "stopped" });
  assert.equal(V.decide("stop", { ...fly, stopArmedAt: 10000 }, 16100).act, "arm");   // trop tard : redemande
  assert.equal(V.decide("stop", { ...fly, paused: true, stopArmedAt: 10000 }, 12000).act, "stop");   // aussi depuis la pause
});
test("hors session : rien", () => {
  for (const c of ["pause", "go", "stop", "again"]) assert.deepEqual(V.decide(c, { running: false }, 0), { act: "none", say: null });
});
test("« Chrono reprendre » : nouvelle session après l'arrêt, reprise en pause, rien en plein vol", () => {
  const after = { running: false, waiting: true };
  assert.deepEqual(V.decide("again", after, 0), { act: "again", say: "again" });
  for (const c of ["pause", "go", "stop"]) assert.deepEqual(V.decide(c, after, 0), { act: "none", say: null }, c);
  assert.deepEqual(V.decide("again", { ...fly, paused: true }, 0), { act: "go", say: "resumed" });
  assert.deepEqual(V.decide("again", fly, 0), { act: "none", say: null });
  assert.equal(V.WAIT_MS, 5 * 60 * 1000);
});
test("chaque réponse existe en français et en anglais", () => {
  for (const k of Object.keys(V.SAY)) { assert.ok(V.SAY[k].fr); assert.ok(V.SAY[k].en); }
});

// ---- pause dans le vrai moteur de chronométrage (classe Session de timer.html) -------------------
import fs from "node:fs";
import vm from "node:vm";
function SessionClass() {
  const html = fs.readFileSync(new URL("../../main/assets/timer.html", import.meta.url), "utf8");
  const src = html.slice(html.indexOf("class Session"), html.indexOf("\n}\n", html.indexOf("class Session")) + 3);
  const ctx = { Math, Number, Infinity, NaN, console };
  vm.createContext(ctx);
  vm.runInContext(src + "\n;this.Session=Session;", ctx);
  return ctx.Session;
}
test("pause (entraînement) : passages ignorés, tour en cours non compté, reprise au passage suivant", () => {
  const S = SessionClass();
  const s = new S({ mode: "practice", laps: 5, pilots: 1 });
  assert.equal(s.pass(0, 10).kind, "start");
  assert.equal(s.pass(0, 22).kind, "lap");           // tour 1 : 12 s
  assert.equal(s.pass(0, 34).kind, "lap");           // tour 2 : 12 s
  assert.equal(s.pause(), true);                      // « chrono pause » en plein tour 3
  assert.equal(s.pause(), false);                     // déjà en pause
  assert.equal(s.pass(0, 40).kind, "ignored");        // posé / redécollage : rien ne compte
  assert.equal(s.pass(0, 95).kind, "ignored");
  assert.equal(s.unpause(), true);                    // « chrono go »
  assert.equal(s.unpause(), false);
  const r = s.pass(0, 160);
  assert.equal(r.kind, "resume");                     // relance, sans compter les 126 s
  assert.equal(s.pass(0, 172).lapS, 12);              // tour 3 : 12 s
  assert.deepEqual([...s.pilots[0].laps], [12, 12, 12]);
  assert.equal(s.pauses, 1);
});
test("pause : impossible en course ; pilote pas encore parti : démarre normalement après la pause", () => {
  const S = SessionClass();
  const r = new S({ mode: "race", laps: 5, pilots: 1 });
  assert.equal(r.pause(), false);
  const s = new S({ mode: "practice", laps: 5, pilots: 2 });
  s.pass(0, 10); s.pause();
  assert.equal(s.pass(1, 20).kind, "ignored");
  s.unpause();
  assert.equal(s.pass(1, 30).kind, "start");          // pas de tour en cours avant : départ normal
  assert.equal(s.pass(0, 31).kind, "resume");
});
