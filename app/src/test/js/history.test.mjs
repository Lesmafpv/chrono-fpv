// Historique (c5-data.js) : aucune session supprimée en silence, réparations sûres, doublons,
// cohérence avec la sauvegarde complète (c5-backup.js), restauration interrompue.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const D = require("../../main/assets/c5-data.js");
const B = require("../../main/assets/c5-backup.js");
const S = (id, laps, extra = {}) => ({ id, date: 1700000000000 + id, mode: "practice", pilots: [{ name: "P" + id, laps }], ...extra });
const P = v => D.parseHistory(JSON.stringify(v));

test("1. historique entièrement valide : rien ne change, rien n'est signalé", () => {
  const v = [S(1, [5.1, 4.9]), S(2, []), S(3, [6], { pilots: [{ name: "A", laps: [6], total: 6 }, { name: "B", laps: [7.2], total: null }] })];
  const r = P(v);
  assert.equal(r.ok, true); assert.equal(r.clean, true); assert.equal(r.dropped, 0);
  assert.deepEqual(r.list, v);
});

test("2. une session abîmée parmi d'autres : signalée avec ses données brutes, les autres intactes", () => {
  const bad = { id: 7, date: "pas une date", pilots: [{ name: "X", laps: [3] }] };
  const r = P([S(1, [5]), bad, S(2, [6])]);
  assert.equal(r.ok, true); assert.equal(r.clean, false);
  assert.deepEqual(r.list.map(s => s.id), [1, 2]);
  assert.equal(r.invalid.length, 1);
  assert.deepEqual(r.invalid[0].raw, bad);
  assert.equal(r.invalid[0].index, 1);
  assert.match(r.invalid[0].label, /session n° 2 \(id 7\)/);
  assert.match(r.invalid[0].problems[0], /date/);
});

test("3. plusieurs sessions abîmées : toutes listées, chacune avec son motif", () => {
  const r = P([S(1, [5]), null, { id: 2, date: 5, pilots: "x" }, S(3, [-2]), S(4, [NaN]), S(5, [4])]);
  assert.deepEqual(r.list.map(s => s.id), [1, 5]);
  assert.equal(r.invalid.length, 4);
  assert.deepEqual(r.invalid.map(x => x.index), [1, 2, 3, 4]);
  assert.ok(r.invalid[2].problems[0].includes("temps impossible (-2)"));
  assert.ok(r.invalid[3].problems[0].includes("temps impossible"));   // NaN devient null en JSON
});

test("4. identifiant manquant : réparé d'après la date, signalé", () => {
  const s = S(1, [5]); delete s.id;
  const r = P([s]);
  assert.equal(r.list.length, 1); assert.equal(r.list[0].id, s.date);
  assert.equal(r.repaired.length, 1); assert.match(r.repaired[0].what[0], /identifiant/);
  assert.equal(r.clean, false);
});

test("5. temps invalides : négatif, nul, texte, absurde → session mise à part, jamais corrigée en douce", () => {
  for (const lap of [-1, 0, "5", 1e9, null]) {
    const r = P([S(1, [4, lap])]);
    assert.equal(r.list.length, 0, String(lap));
    assert.equal(r.invalid.length, 1);
  }
  const t = P([{ ...S(2, [5]), pilots: [{ name: "A", laps: [5], total: -3 }] }]);
  assert.equal(t.invalid.length, 1);
});

test("6. doublons : copie exacte mise de côté, deux sessions différentes avec le même id gardées toutes les deux", () => {
  const a = S(1, [5]);
  const r = P([a, JSON.parse(JSON.stringify(a)), S(1, [9]), S(2, [3])]);
  assert.equal(r.duplicates.length, 2);
  assert.equal(r.duplicates[0].identical, true);
  assert.equal(r.duplicates[1].identical, false);
  assert.deepEqual(r.list.map(s => String(s.id)).sort(), ["1", "1-2", "2"]);
  assert.equal(r.dropped, 1);   // seule la copie exacte sort de la liste (vers la quarantaine)
});

test("réparations sûres : date en texte, nom de pilote manquant", () => {
  const r = P([{ id: 1, date: "2026-12-01T10:00:00Z", pilots: [{ laps: [5] }] }]);
  assert.equal(r.list.length, 1);
  assert.equal(r.list[0].date, Date.parse("2026-12-01T10:00:00Z"));
  assert.equal(r.list[0].pilots[0].name, "Pilote 1");
  assert.equal(r.repaired[0].what.length, 2);
});

test("liste illisible : refusée (ok false), le texte d'origine n'est pas remplacé par une liste vide", () => {
  assert.equal(D.parseHistory("[{oups").ok, false);
  assert.equal(D.parseHistory('{"a":1}').ok, false);
});

test("7. sauvegarde partiellement abîmée : même verdict que l'ouverture de l'historique", () => {
  const hist = [S(1, [5]), S(2, ["x"]), S(3, [4])];
  const store = new Map([["c5x.history", JSON.stringify(hist)]]);
  const st = { get: k => store.get(k) ?? null, set: (k, v) => store.set(k, String(v)), remove: k => store.delete(k) };
  const chk = B.inspect(B.build(st, {}).text);
  const parsed = P(hist);
  assert.equal(chk.ok, true);
  assert.equal(chk.setAside, parsed.invalid.length);
  assert.deepEqual(chk.file.data["c5x.history"].map(s => s.id), parsed.list.map(s => s.id));
});

test("8. restauration interrompue (écriture refusée en cours) : l'état d'avant est remis à l'identique", () => {
  const before = new Map([["c5x.history", JSON.stringify([S(1, [5])])], ["c5x.prefs", "{\"theme\":\"osd\"}"]]);
  let writes = 0;
  const st = { get: k => before.get(k) ?? null, set: (k, v) => { if (++writes === 3) throw new Error("plein"); before.set(k, String(v)); }, remove: k => before.delete(k) };
  const src = new Map([["c5x.history", JSON.stringify([S(9, [4]), S(10, [3])])], ["c5x.prefs", "{\"theme\":\"neon\"}"], ["c5x.pilots", "[]"], ["c5x.drones", "[]"]]);
  const text = B.build({ get: k => src.get(k) ?? null }, {}).text;
  const r = B.restore(st, B.inspect(text));
  assert.equal(r.ok, false);
  assert.deepEqual(JSON.parse(before.get("c5x.history")).map(s => s.id), [1]);
  assert.equal(before.get("c5x.prefs"), "{\"theme\":\"osd\"}");
});

test("10. intégrité après réparation : relire la liste réparée ne signale plus rien", () => {
  const raw = [S(1, [5]), { id: 2, date: "2026-01-01", pilots: [{ laps: [3] }] }, S(3, ["x"]), S(1, [5])];
  const r1 = P(raw);
  const r2 = P(r1.list);
  assert.equal(r2.clean, true);
  assert.deepEqual(r2.list, r1.list);
  // aucune session perdue : réparées + gardées + mises de côté = toutes celles d'origine
  assert.equal(r1.list.length + r1.invalid.length + r1.duplicates.filter(d => d.identical).length, raw.length);
});
