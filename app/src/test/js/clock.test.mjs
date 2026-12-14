// Horloge du C5 (c5-clock.js) et chronométrage de bout en bout (classes de timer.html :
// C5Link, PassDetector, Session) : débordement, redémarrage, coupure, reconnexion, plusieurs pilotes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import vm from "node:vm";
const require = createRequire(import.meta.url);
const C = require("../../main/assets/c5-clock.js");
const WRAP = 2 ** 32;

// ---- unitaire ------------------------------------------------------------------------------
test("1. fonctionnement normal : même temps qu'avant (µs / 1e6), sans événement", () => {
  const c = new C.Clock();
  for (let k = 0; k <= 1000; k++) {
    const r = c.toSeconds(5e6 + k * 1000, 1000 + k);
    assert.equal(r.t, (5e6 + k * 1000) / 1e6);
    assert.equal(r.event, null);
  }
});

test("2. débordement naturel du compteur 32 bits : continuité exacte", () => {
  const c = new C.Clock();
  const a = c.toSeconds(WRAP - 400000, 0);
  const b = c.toSeconds(600000, 1000);
  assert.equal(b.event, "wrap");
  assert.ok(Math.abs(b.t - a.t - 1.0) < 1e-9);
  const d = c.toSeconds(1600000, 2000);
  assert.ok(Math.abs(d.t - a.t - 2.0) < 1e-9);
  // deuxième débordement
  c.toSeconds(WRAP - 1000, 2000 + (WRAP - 1000 - 1600000) / 1000);
  const e = c.toSeconds(1000, 2000 + (WRAP - 1600000) / 1000 + 1);
  assert.equal(e.event, "wrap");
  assert.ok(Math.abs(e.t - (2 * WRAP + 1000) / 1e6) < 1e-6);
});

test("3. redémarrage du C5 (horloge qui recule) : nouvelle référence, temps logique sans recul", () => {
  const c = new C.Clock();
  c.toSeconds(600e6, 0);
  const r = c.toSeconds(2e6, 4000);   // 4 s plus tard, le C5 n'a que 2 s
  assert.equal(r.event, "restart");
  assert.equal(r.epoch, 1);
  assert.ok(Math.abs(r.t - 604) < 1e-9, "reprend à dernier temps + temps écoulé");
  const n = c.toSeconds(3e6, 5000);
  assert.equal(n.event, null);
  assert.ok(Math.abs(n.t - 605) < 1e-9);
});

test("3b. redémarrage après 40 min : plus pris pour un débordement", () => {
  const c = new C.Clock();
  c.toSeconds(2400e6, 0);
  const r = c.toSeconds(2e6, 3000);
  assert.equal(r.event, "restart");
  assert.ok(Math.abs(r.t - 2403) < 1e-9);
});

test("3c. autre C5 plus ancien (l'horloge saute en avant) : nouvelle référence", () => {
  const c = new C.Clock();
  c.toSeconds(10e6, 0);
  const r = c.toSeconds(900e6, 1000);
  assert.equal(r.event, "restart");
  assert.ok(Math.abs(r.t - 11) < 1e-9);
});

test("4-5. coupure de liaison puis reconnexion au même C5 : même référence", () => {
  const c = new C.Clock();
  c.toSeconds(100e6, 0);
  c.reopen();
  const r = c.toSeconds(120e6 + 3000, 20000);   // 20 s de coupure, le C5 a avancé d'autant
  assert.equal(r.event, null);
  assert.equal(r.epoch, 0);
  assert.ok(Math.abs(r.t - 120.003) < 1e-9);
});

test("4b. Android met l'appli en pause : mesures en retard, pas de faux redémarrage", () => {
  const c = new C.Clock();
  c.toSeconds(100e6, 0);
  const r = c.toSeconds(100.001e6, 30000);   // traitée 30 s plus tard (tampon)
  assert.equal(r.event, null);
});

test("reconnexion à un C5 redémarré entre-temps (horloge plus petite que le temps écoulé) : détecté", () => {
  const c = new C.Clock();
  c.toSeconds(3e6, 0);
  c.reopen();
  const r = c.toSeconds(8e6, 20000);   // 20 s écoulées, le C5 n'a avancé que de 5 s : il a redémarré
  assert.equal(r.event, "restart");
});

test("petits reculs (mesures allégées en Bluetooth, plusieurs pilotes) : pas de changement de référence", () => {
  const c = new C.Clock();
  c.toSeconds(50e6, 0);
  const r = c.toSeconds(50e6 - 12000, 5);
  assert.equal(r.event, null);
  assert.equal(r.epoch, 0);
  assert.ok(Math.abs(r.t - (50e6 - 12000) / 1e6) < 1e-9);
  assert.equal(c.toSeconds(50.01e6, 10).event, null);
  // juste autour du débordement
  const w = new C.Clock();
  w.toSeconds(WRAP - 5000, 0);
  assert.equal(w.toSeconds(3000, 8).event, "wrap");
  const late = w.toSeconds(WRAP - 2000, 9);
  assert.equal(late.event, null);
  assert.ok(Math.abs(late.t - (WRAP - 2000) / 1e6) < 1e-9);
});

test("9-10. jamais de temps négatif ni de recul du dernier temps rendu, quelle que soit la suite", () => {
  const c = new C.Clock();
  let perf = 0, last = -Infinity, rnd = 12345;
  const rand = () => (rnd = (rnd * 1103515245 + 12345) % 2147483648) / 2147483648;
  let us = 1e6;
  for (let k = 0; k < 20000; k++) {
    perf += 1;
    us = rand() < 0.001 ? Math.floor(rand() * 5e6) : (us + 1000) % WRAP;   // redémarrages au hasard
    const r = c.toSeconds(us, perf);
    assert.ok(r.t >= 0);
    assert.ok(c.lastT >= last);
    last = c.lastT;
  }
  assert.ok(c.resets > 5);
});

// ---- chronométrage de bout en bout (classes de timer.html) ------------------------------------
function loadTimer() {
  const html = fs.readFileSync(new URL("../../main/assets/timer.html", import.meta.url), "utf8");
  const src = html.slice(html.indexOf("class C5Link"), html.indexOf("const link = new C5Link()"));
  const clock = { perf: 0 };
  const ctx = { transportKind: () => "usb", FLAG: { FAIL: 1 }, console, EventTarget, CustomEvent, TextDecoder, Math, Number, Infinity, NaN,
                performance: { now: () => clock.perf }, window: { C5Clock: C } };
  ctx.C5Clock = C;
  vm.createContext(ctx);
  vm.runInContext(src + "\n;this.C5Link=C5Link;this.PassDetector=PassDetector;this.Session=Session;", ctx);
  return { ...ctx, clock };
}
// Course simulée : records à 1 kHz, un passage = 0,3 s de signal fort ; restart(t) -> nouveau compteur.
function race({ mode = "practice", pilots = 1, passes, restartAt = null, restartUs = 2e6, gapAt = null, gapS = 0, reopen = false, end = null }) {
  const T = loadTimer();
  const link = new T.C5Link(); link._settleUntil = -1;
  const det = Array.from({ length: pilots }, () => new T.PassDetector({ enterDb: 10, exitDb: 5, minLapS: 2 }));
  const ses = new T.Session({ mode, laps: 50, pilots });
  if (ses.raced) ses.go(100);
  const res = Array.from({ length: pilots }, () => []);
  let seq = 0, us0 = 100e6, shiftUs = 0;
  link.addEventListener("record", e => {
    if (e.detail.clockReset) { det.forEach(d => d.reset()); ses.clockReset(); }
    e.detail.entries.forEach((x, i) => {
      const p = det[i].push(x.t, x.filt);
      if (p && !p.rejected) { const r = ses.pass(i, p.t); res[i].push(r); }
    });
  });
  const stop = end ?? Math.max(...passes.flat()) + 3;
  for (let ms = 0; ms <= stop * 1000; ms++) {
    const tS = 100 + ms / 1000;   // temps réel (s)
    if (gapAt !== null && tS >= gapAt && tS < gapAt + gapS) { if (reopen && tS < gapAt + 0.0015) {} continue; }
    if (reopen && gapAt !== null && Math.abs(tS - (gapAt + gapS)) < 0.0005) link.clock.reopen();
    if (restartAt !== null && tS >= restartAt && shiftUs === 0) shiftUs = restartUs - (us0 + (tS - 100) * 1e6);
    T.clock.perf = 1e5 + ms;
    const us = Math.round(us0 + (tS - 100) * 1e6 + shiftUs);
    const p = new Uint8Array(12 + 14 * pilots), dv = new DataView(p.buffer);
    dv.setUint16(0, seq++ & 0xFFFF, true); dv.setUint8(2, pilots); dv.setUint32(8, 1000, true);
    for (let i = 0; i < pilots; i++) {
      const o = 12 + 14 * i, hit = passes[i].some(c => Math.abs(tS - c) < 0.15);
      dv.setUint32(o, (us + i * 50) >>> 0, true);
      dv.setInt16(o + 4, (hit ? -40 : -70) * 100, true); dv.setInt16(o + 6, (hit ? -40 : -70) * 100, true);
      dv.setUint16(o + 8, 5658 + 37 * i, true);
    }
    link._frame("R", p);
  }
  return { res, ses };
}
const laps = r => r.filter(x => x.kind === "lap").map(x => +x.lapS.toFixed(3));

test("E2E 1. course normale : tours exacts", () => {
  const { res } = race({ passes: [[101, 111.5, 122]] });
  assert.deepEqual(res[0].map(x => x.kind), ["start", "lap", "lap"]);
  assert.deepEqual(laps(res[0]), [10.5, 10.5]);
});

test("E2E 2. débordement du compteur pendant un tour : temps exact", () => {
  const wrapAt = 100 + (WRAP - 100e6) / 1e6;   // le compteur repart à 0 à cet instant
  const { res } = race({ passes: [[wrapAt - 5, wrapAt + 5.25]], end: wrapAt + 8 });
  assert.deepEqual(laps(res[0]), [10.25]);
});

test("E2E 3-6. redémarrage du C5 pendant un tour : ce tour n'est pas compté, les suivants le sont", () => {
  const { res, ses } = race({ passes: [[101, 111, 121, 131]], restartAt: 116 });
  assert.deepEqual(res[0].map(x => x.kind), ["start", "lap", "resume", "lap", ]);
  assert.deepEqual(laps(res[0]), [10, 10]);
  assert.equal(ses.clockResets, 1);
  assert.ok(laps(res[0]).every(l => l > 0));
});

test("E2E 7. redémarrage entre deux tours (juste après un passage) : même règle, aucun temps inventé", () => {
  const { res } = race({ passes: [[101, 111, 121]], restartAt: 111.5 });
  assert.deepEqual(res[0].map(x => x.kind), ["start", "lap", "resume"]);
  assert.deepEqual(laps(res[0]), [10]);
});

test("E2E 8. redémarrage pendant une course à plusieurs pilotes : chaque pilote repart proprement", () => {
  const { res } = race({ mode: "timed", pilots: 3, passes: [[101, 111, 121, 131], [102, 113, 124, 135], [103, 109, 115, 127]], restartAt: 118, end: 40 });
  for (const r of res) {
    assert.ok(r.some(x => x.kind === "resume"), "reprise");
    for (const l of laps(r)) assert.ok(l > 0 && l < 15, "tour plausible " + l);
  }
  assert.deepEqual(laps(res[0]), [10, 10]);   // 101-111, (111-121 perdu), 121-131
  assert.deepEqual(laps(res[1]), [11, 11]);
  assert.deepEqual(laps(res[2]), [6, 6]);     // 103-109-115, (115-127 perdu), reprise à 127
});

test("E2E 4-5. coupure de 5 s puis reconnexion au même C5 : aucun tour perdu ni doublé", () => {
  const { res, ses } = race({ passes: [[101, 111, 121]], gapAt: 104, gapS: 5, reopen: true });
  assert.deepEqual(res[0].map(x => x.kind), ["start", "lap", "lap"]);
  assert.deepEqual(laps(res[0]), [10, 10]);
  assert.equal(ses.clockResets, 0);
});

test("E2E redémarrage à 10 min d'allumage (cas reproduit à l'audit) : les passages suivants ne sont plus rejetés", () => {
  const { res } = race({ passes: [[101, 111, 121, 131, 141]], restartAt: 116, restartUs: 1e6 });
  assert.deepEqual(laps(res[0]), [10, 10, 10]);   // 101-111, (111-121 perdu), 121-131, 131-141
});
