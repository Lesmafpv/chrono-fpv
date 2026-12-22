// Sauvegarde complète (c5-backup.js) : export, import, nouvelle installation, fichiers abîmés,
// formats incompatibles, ancienne version, identifiants permanents, aucune perte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const B = require("../../main/assets/c5-backup.js");
const D = require("../../main/assets/c5-data.js");

function memStore(init = {}) {
  const m = new Map(Object.entries(init));
  return { m, get: k => (m.has(k) ? m.get(k) : null), set: (k, v) => m.set(k, String(v)), remove: k => m.delete(k) };
}
const phone = () => memStore({
  "c5mk.timer": JSON.stringify({ pilots: [{ id: "pM", name: "Mathieu", mhz: 5658, drone: "d1", enterDb: 11 }, { id: "pL", name: "Léo", mhz: 5732, drone: "d2" }], sens: "custom", minLapS: 3.5, voice: true, mode: "race", laps: 5 }),
  "c5x.prefs": JSON.stringify({ theme: "osd", accent: "perso", customAccent: "#ff00aa", voiceLang: "fr", f1Start: false, track: "t1" }),
  "c5x.history": JSON.stringify([
    { id: 1, date: 1, schema: 2, status: "completed", mode: "practice", track: "t1", pilots: [{ pid: "pM", name: "Mathieu", drone: "d1", laps: [4.1, 3.9] }] },
    { id: 2, date: 2, schema: 2, status: "interrupted", mode: "race", pilots: [{ pid: "pL", name: "Léo", laps: [5.2] }] },
  ]),
  "c5x.pilots": JSON.stringify([{ id: "pM", name: "Mathieu" }, { id: "pL", name: "Léo" }, { id: "pX", name: "Ancien", legacy: true }]),
  "c5x.schema": "2",
  "c5x.drones": JSON.stringify([{ id: "d1", name: "Tinyhawk" }, { id: "d2", name: "Météor 65" }]),
  "c5x.gates": JSON.stringify([{ id: "g1", name: "Gate 40 cm", enterDb: 9 }]),
  "c5x.tracks": JSON.stringify([{ id: "t1", name: "Salon" }]),
  "c5x.coach": JSON.stringify({ v: 1, pilots: { pM: { goals: [{ id: "g1", type: "regularity", ctx: "t1|d1", status: "active" }], done: [], recos: [], obs: [], obsLog: [], levels: { regularity: 1 }, seen: [1], program: null } } }),
  "c5x.history.quarantine": JSON.stringify([{ at: 5, why: "invalid", label: "session n° 9", problems: ["date absente ou illisible"], raw: { id: 9, pilots: [] } }]),
  "c5x.calLog": JSON.stringify([{ at: 4, ok: true, enter: 12, exit: 8, mode: "corners", codes: [], warn: [], pts: {} }]),
  "c5x.fwApiKey": "fgk_SECRET",
  "c5x.live": "{\"kind\":\"c5x-live\"}",
  "c5x.history.bak-v1": "[]",
});

test("SHA-256 identique à celui de Node (ASCII, accents, emoji, long)", () => {
  for (const s of ["", "abc", "Léo · Météor 65 ★", "🚁 FPV", "x".repeat(100000)])
    assert.equal(B.sha256(s), createHash("sha256").update(s, "utf8").digest("hex"));
});

test("export complet : tout est dedans, rien de secret ni de temporaire", () => {
  const r = B.build(phone(), { version: "3.12" }, Date.UTC(2026, 11, 13));
  assert.deepEqual(r.problems, []);
  const f = JSON.parse(r.text);
  assert.equal(f.format, "chrono-fpv-backup"); assert.equal(f.formatVersion, 1); assert.equal(f.app.version, "3.12");
  assert.equal(f.createdAt, "2026-12-13T00:00:00.000Z");
  assert.deepEqual(Object.keys(f.data).sort(), Object.keys(B.KEYS).sort());
  assert.ok(!r.text.includes("fgk_SECRET"), "la clé API n'est jamais exportée");
  assert.ok(!("c5x.live" in f.data) && !("c5x.history.bak-v1" in f.data));
  assert.deepEqual(f.counts, { pilots: 3, pilotsOnTimer: 2, drones: 2, tracks: 1, gates: 1, sessions: 2, laps: 3 });
  assert.equal(f.integrity.algorithm, "SHA-256");
});

test("transfert vers une installation propre : données identiques, identifiants conservés", () => {
  const src = phone(), text = B.build(src, { version: "3.12" }).text;
  const fresh = memStore();
  const chk = B.inspect(text);
  assert.equal(chk.ok, true, chk.error);
  assert.deepEqual(chk.summary.pilots, 3); assert.equal(chk.summary.sessions, 2); assert.equal(chk.summary.drones, 2); assert.equal(chk.summary.tracks, 1);
  assert.equal(B.restore(fresh, chk).ok, true);
  for (const k of Object.keys(B.KEYS)) assert.deepEqual(JSON.parse(fresh.get(k)), JSON.parse(src.get(k)), k);
  assert.equal(fresh.get("c5x.fwApiKey"), null);
  const reg = JSON.parse(fresh.get("c5x.pilots")), cfg = JSON.parse(fresh.get("c5mk.timer"));
  assert.deepEqual(reg.map(p => p.id), ["pM", "pL", "pX"]);
  assert.equal(cfg.pilots[0].drone, "d1");
  // les stats et le comparateur fonctionnent sur les données restaurées
  const h = JSON.parse(fresh.get("c5x.history"));
  assert.equal(D.aggregate(D.rows(h, { pid: "pM" })).stats.best, 3.9);
});

test("export → import → export : aucune perte (même contenu, même empreinte des données)", () => {
  const t1 = B.build(phone(), { version: "3.12" }, 1000).text;
  const s2 = memStore(); B.restore(s2, B.inspect(t1));
  const t2 = B.build(s2, { version: "3.12" }, 1000).text;
  assert.equal(t2, t1);
});

test("restauration : remplace tout, y compris une donnée absente du fichier", () => {
  const src = memStore({ "c5x.history": "[]", "c5x.prefs": "{\"theme\":\"neon\"}" });
  const chk = B.inspect(B.build(src, {}).text);
  const target = phone();
  assert.equal(B.restore(target, chk).ok, true);
  assert.equal(target.get("c5x.tracks"), null);
  assert.equal(target.get("c5x.fwApiKey"), "fgk_SECRET", "la clé du téléphone cible n'est pas touchée");
});

test("fichier abîmé : JSON tronqué, octet modifié, empreinte absente → refus, rien n'est écrit", () => {
  const text = B.build(phone(), {}).text;
  const target = phone(), before = new Map(target.m);
  for (const bad of [text.slice(0, text.length / 2), text.replace("Tinyhawk", "Tinyhawx"), JSON.stringify({ ...JSON.parse(text), integrity: undefined })]) {
    const r = B.inspect(bad);
    assert.equal(r.ok, false); assert.ok(r.error.length > 10);
    assert.equal(B.restore(target, r).ok, false);
  }
  assert.deepEqual(target.m, before);
});

test("données incohérentes avec une empreinte valide (fichier refait à la main) → refus complet", () => {
  const f = JSON.parse(B.build(phone(), {}).text);
  f.data["c5x.drones"].push({ id: "d1", name: "doublon" });
  delete f.integrity; f.integrity = { algorithm: "SHA-256", value: B.sha256(B.stable(f)) };
  const r = B.inspect(JSON.stringify(f));
  assert.equal(r.ok, false); assert.match(r.error, /double/);
  const g = JSON.parse(B.build(phone(), {}).text);
});

test("1.1.1 : sauvegarde avec une session abîmée → restaurée, session mise de côté et signalée, rien d'effacé", () => {
  const g = JSON.parse(B.build(phone(), {}).text);
  g.data["c5x.history"][0].pilots[0].laps.push("vite");
  delete g.integrity; g.integrity = { algorithm: "SHA-256", value: B.sha256(B.stable(g)) };
  const r = B.inspect(JSON.stringify(g));
  assert.equal(r.ok, true, r.error);
  assert.equal(r.setAside, 1);
  assert.ok(r.warnings.some(w => /mises de côté/.test(w) && /temps impossible/.test(w)), r.warnings.join(" | "));
  const st = memStore();
  assert.equal(B.restore(st, r).ok, true);
  const h = JSON.parse(st.get("c5x.history")), q = JSON.parse(st.get("c5x.history.quarantine"));
  assert.deepEqual(h.map(s => s.id), [2]);
  assert.equal(q.length, 2);   // celle déjà en quarantaine + la nouvelle
  assert.deepEqual(q[1].raw.pilots[0].laps, [4.1, 3.9, "vite"], "données d'origine gardées");
});

test("1.1.1 : export puis restauration cohérents (même contrôle), réparations sûres signalées", () => {
  const st = phone();
  const hist = JSON.parse(st.get("c5x.history"));
  hist.push({ id: 3, date: "2026-12-01T10:00:00Z", pilots: [{ name: "A", laps: [5] }] });
  hist.push(JSON.parse(JSON.stringify(hist[0])));   // doublon exact
  st.set("c5x.history", JSON.stringify(hist));
  const text = B.build(st, {}).text, r = B.inspect(text);
  assert.equal(r.ok, true, r.error);
  assert.ok(r.warnings.some(w => /réparée/.test(w)));
  const fresh = memStore();
  assert.equal(B.restore(fresh, r).ok, true);
  const h = JSON.parse(fresh.get("c5x.history"));
  assert.deepEqual(h.map(s => s.id).sort(), [1, 2, 3]);
  assert.equal(typeof h.find(s => s.id === 3).date, "number");
  // la sauvegarde refaite depuis l'état restauré est propre
  const again = B.inspect(B.build(fresh, {}).text);
  assert.equal(again.ok, true); assert.equal(again.setAside, 0);
  assert.ok(!again.warnings.some(w => /réparée|mises de côté/.test(w)));
});

test("format incompatible : autre appli, version future non lisible, version future lisible", () => {
  assert.match(B.inspect(JSON.stringify({ format: "autre", data: {} })).error, /pas une sauvegarde Chrono FPV/);
  assert.match(B.inspect("[1,2]").error, /pas une sauvegarde/);
  const f = JSON.parse(B.build(phone(), {}).text);
  const future = (minReader) => { const g = { ...f, formatVersion: 7, minReaderVersion: minReader, data: { ...f.data, "c5x.nouveau": { x: 1 } } }; delete g.integrity; g.integrity = { algorithm: "SHA-256", value: B.sha256(B.stable(g)) }; return JSON.stringify(g); };
  assert.match(B.inspect(future(5)).error, /plus récente/);
  const ok = B.inspect(future(1));
  assert.equal(ok.ok, true);
  assert.ok(ok.warnings.some(w => /plus récente/.test(w)) && ok.warnings.some(w => /c5x.nouveau/.test(w)));
  const s = memStore(); B.restore(s, ok);
  assert.equal(s.get("c5x.nouveau"), null, "donnée inconnue ignorée");
});

test("restauration après évolution de version : historique ancien sans identifiants", () => {
  // sauvegarde d'un historique au format 1 (avant les identifiants permanents)
  const old = memStore({
    "c5mk.timer": JSON.stringify({ pilots: [{ name: "Mathieu", mhz: 5658 }] }),
    "c5x.history": JSON.stringify([{ id: 5, date: 5, mode: "practice", pilots: [{ name: "Mathieu", laps: [4.4, 4.2] }, { name: "Mathieu", laps: [5] }] }]),
  });
  const chk = B.inspect(B.build(old, { version: "3.10" }).text);
  assert.equal(chk.ok, true); assert.equal(chk.summary.historySchema, 1);
  const s = memStore(); B.restore(s, chk);
  assert.equal(s.get("c5x.schema"), "1", "l'appli migrera au démarrage");
  // ce que fait l'appli au démarrage (c5-extras.js migrateOnce)
  const m = D.migrate(JSON.parse(s.get("c5x.history")), [], [{ id: "pM", name: "Mathieu", mhz: 5658 }], []);
  assert.equal(m.history[0].pilots[0].pid, "pM");
  assert.notEqual(m.history[0].pilots[1].pid, "pM");
  assert.deepEqual(m.history[0].pilots.map(p => p.laps), [[4.4, 4.2], [5]]);
});

test("écriture impossible pendant la restauration : l'état d'avant est remis", () => {
  const chk = B.inspect(B.build(phone(), {}).text);
  const target = memStore({ "c5x.history": "[{\"id\":9,\"date\":9,\"pilots\":[]}]", "c5x.prefs": "{\"theme\":\"soleil\"}" });
  const before = new Map(target.m);
  let n = 0;
  const flaky = { get: target.get, remove: target.remove, set: (k, v) => { if (++n === 4) throw new Error("QuotaExceededError"); target.set(k, v); } };
  const r = B.restore(flaky, chk);
  assert.equal(r.ok, false); assert.match(r.error, /remises en place/);
  assert.deepEqual(target.m, before);
});

test("donnée illisible sur le téléphone : signalée à l'export, pas exportée en silence", () => {
  const s = phone(); s.set("c5x.drones", "{abîmé");
  const r = B.build(s, {});
  assert.deepEqual(r.problems, ["c5x.drones"]);
  assert.ok(!("c5x.drones" in JSON.parse(r.text).data));
});

test("nom de fichier sûr et daté", () => {
  assert.match(B.fileName(new Date(2026, 11, 13, 9, 5).getTime()), /^chrono-fpv-sauvegarde-2026-12-13-09h05\.json$/);
});

// 1.0 RC (audit AN-08) : un identifiant ne contient jamais de caractère HTML ; un fichier fabriqué est refusé.
test("identifiant piégé : sauvegarde refusée, noms avec apostrophe acceptés", () => {
  const mk = d => B.inspect(B.build({ get: k => k in d ? JSON.stringify(d[k]) : null }, { version: "x" }).text);
  const evil = '"><img src=x onerror=alert(1)>';
  const S = { id: 1766000000000, date: 1766000000000, pilots: [{ pid: "p1", name: "L'Éclair <3 & Co", laps: [4.2] }] };
  assert.equal(mk({ "c5x.history": [S], "c5x.drones": [{ id: "dabc", name: "Mon \"5 pouces\"" }] }).ok, true);
  for (const d of [{ "c5x.drones": [{ id: evil, name: "x" }] }, { "c5x.gates": [{ id: evil, name: "x" }] }, { "c5x.tracks": [{ id: evil, name: "x" }] },
                   { "c5x.history": [{ ...S, id: evil }] }, { "c5x.history": [{ ...S, pilots: [{ ...S.pilots[0], pid: evil }] }] }]) {
    const r = mk(d); assert.equal(r.ok, false); assert.match(r.error, /identifiant non valide/);
  }
});
