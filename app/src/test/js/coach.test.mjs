// Coach FPV (c5-coach.js) : profils, bilans, objectifs, programmes, observations, réception,
// persistance, reproductibilité, absence de conclusions contradictoires.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../../main/assets/c5-coach.js");

// Générateur déterministe de tours : base, dispersion, nombre ; tendance par session.
function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
function laps(n, base, spread, seed, opts = {}) {
  const r = rng(seed), out = [];
  for (let i = 0; i < n; i++) {
    let t = base + (r() - 0.5) * 2 * spread;
    if (opts.warm && i < 3) t *= 1 + opts.warm;
    if (opts.fade && i >= n - Math.floor(n / 3)) t *= 1 + opts.fade;
    if (opts.fast && i === Math.floor(n / 2)) t = base * (1 - opts.fast);
    out.push(Math.round(t * 1000) / 1000);
  }
  return out;
}
const DAY = 864e5;
function sess(k, pilots, extra = {}) {
  return { id: 1000 + k, date: Date.UTC(2026, 9, 1) + k * DAY, mode: "practice", status: "completed", schema: 2, track: "t1", trackName: "Salon", ...extra,
    pilots: pilots.map(p => ({ pid: "pA", name: "A", drone: "d1", droneName: "Tinyhawk", ch: "R1", mhz: 5658, total: null, ...p })) };
}
// n sessions d'un pilote : base(k) et spread(k) en fonction du rang
function history(n, base, spread, extra = () => ({}), lapN = 15) {
  return Array.from({ length: n }, (_, k) => sess(k, [{ laps: laps(lapN, base(k), spread(k), 7 + k * 13, extra(k).opts || {}) }], extra(k).s || {}));
}
const kinds = an => an.findings.map(f => f.k);

test("profil avec une seule session : point de départ, confiance faible, pas de tendance", () => {
  const h = history(1, () => 32.5, () => 0.6);
  const pr = C.profile(h, "pA");
  assert.equal(pr.sessions, 1); assert.equal(pr.conf, "low");
  const an = C.analyseSession(C.pilotSessions(h, "pA"), 1000);
  assert.ok(kinds(an).includes("firstSession"));
  assert.ok(!kinds(an).some(k => /Trend|stagnation|Improved|Worse/.test(k)));
  assert.match(C.conclusion(an), /Première session/);
});

test("historique insuffisant : session trop courte, aucune conclusion", () => {
  const h = [sess(0, [{ laps: [32.1, 33.0] }])];
  const an = C.analyseSession(C.pilotSessions(h, "pA"), 1000);
  assert.deepEqual(kinds(an), ["fewData"]);
  assert.match(C.conclusion(an), /trop courte/);
  const st = C.onSession(C.emptyState(), h, 1000, 1).state;
  assert.equal(st.pilots.pA.recos[0].why, "few");
});

test("profil avec plusieurs sessions : régularité, record, contexte, confiance", () => {
  const h = history(8, () => 32.5, () => 0.4);
  const pr = C.profile(h, "pA");
  assert.equal(pr.sessions, 8); assert.equal(pr.regularity, "very");
  assert.ok(pr.pb > 31.9 && pr.pb < 32.2);
  assert.equal(pr.conf, "high");
  assert.equal(pr.contexts.length, 1);
});

test("progression régulière détectée (tendance), sans contradiction", () => {
  const h = history(7, k => 34 - 0.4 * k, () => 0.4);
  const ps = C.pilotSessions(h, "pA"), an = C.analyseSession(ps, 1006);
  assert.ok(kinds(an).includes("progressTrend"), kinds(an).join());
  assert.ok(kinds(an).includes("meanImproved"));
  assert.deepEqual(C.contradictions(an.findings), []);
  assert.ok(C.strengths(C.profile(h, "pA")).strengths.some(s => s.k === "progressing"));
});

test("stagnation : niveau stable, pas de record depuis plusieurs sessions", () => {
  const h = history(9, k => (k < 2 ? 33.5 - k * 0.5 : 32.5), () => 0.25);
  // la session 1 fixe un record difficile à battre : tours identiques ensuite
  h[1].pilots[0].laps[5] = 31.0;
  const an = C.analyseSession(C.pilotSessions(h, "pA"), 1008);
  assert.ok(kinds(an).includes("stagnation"), kinds(an).join());
  assert.ok(!kinds(an).includes("progressTrend"));
  assert.match(C.conclusion(an), /aucun nouveau record/);
  assert.equal(C.recommendType(C.profile(h, "pA"), C.strengths(C.profile(h, "pA"))).type, "progression");
});

test("dégradation des performances : ralentissement sur plusieurs sessions", () => {
  const h = history(6, k => 32 + 0.5 * k, () => 0.3);
  const an = C.analyseSession(C.pilotSessions(h, "pA"), 1005);
  assert.ok(kinds(an).includes("declineTrend"));
  assert.ok(kinds(an).includes("meanWorse"));
  assert.deepEqual(C.contradictions(an.findings), []);
});

test("amélioration du meilleur temps : nouveau record annoncé avec l'écart exact", () => {
  const h = history(4, () => 32.5, () => 0.3);
  h[3].pilots[0].laps[4] = 31.2;
  const an = C.analyseSession(C.pilotSessions(h, "pA"), 1003);
  const f = an.findings.find(x => x.k === "newPb");
  assert.ok(f); assert.equal(f.data.best, 31.2);
  assert.match(C.findingText(f), /Nouveau record .*31,20/);
});

test("amélioration de la régularité : session moins dispersée et tendance", () => {
  const h = history(7, () => 32.5, k => 2.0 - 0.27 * k);
  const an = C.analyseSession(C.pilotSessions(h, "pA"), 1006);
  assert.ok(kinds(an).includes("regBetter"));
  assert.ok(kinds(an).includes("regTrend"));
  assert.match(C.conclusion(an), /régularité s'améliore/);
});

test("meilleur tour qui progresse mais temps irréguliers : conclusion de référence", () => {
  const h = history(5, () => 33, k => (k < 4 ? 0.4 : 2.6), k => ({ opts: k === 4 ? { fast: 0.07 } : {} }));
  const an = C.analyseSession(C.pilotSessions(h, "pA"), 1004);
  assert.ok(kinds(an).includes("newPb") && kinds(an).includes("regWorse"), kinds(an).join());
  assert.match(C.conclusion(an), /meilleur tour progresse, mais tes temps restent irréguliers/);
});

test("comparaison entre pistes : régularité par piste, temps jamais mélangés", () => {
  const h = history(4, () => 32, () => 0.3).concat(history(4, () => 45, () => 3, () => ({ s: { track: "t2", trackName: "Garage" } })).map((s, i) => ({ ...s, id: 2000 + i, date: s.date + 3600e3 })));
  const pr = C.profile(h, "pA", "t1|d1");
  assert.equal(pr.contexts.length, 2);
  assert.ok(pr.pb < 33, "le record du contexte Salon ne prend pas les temps du Garage");
  const t1 = pr.tracks.find(t => t.track === "t1"), t2 = pr.tracks.find(t => t.track === "t2");
  assert.ok(t1.cv < t2.cv);
  const obs = C.observe(C.pilotSessions(h, "pA"));
  assert.ok(obs.some(o => o.id === "trackStable:t1"), JSON.stringify(obs.map(o => o.id)));
});

test("comparaison entre drones : même piste seulement, différence étayée", () => {
  const a = history(4, () => 32, () => 0.3), b = history(4, () => 33.5, () => 0.3, () => ({})).map((s, i) => ({ ...s, id: 3000 + i, date: s.date + 7200e3, pilots: s.pilots.map(p => ({ ...p, drone: "d2", droneName: "Meteor" })) }));
  const h = a.concat(b);
  const pr = C.profile(h, "pA", "t1|d1");
  assert.equal(pr.drones.length, 2);
  assert.ok(pr.drones.find(d => d.dk === "d1").median < pr.drones.find(d => d.dk === "d2").median);
  const o = C.observe(C.pilotSessions(h, "pA")).find(x => x.id.startsWith("drone:"));
  assert.ok(o && /Tinyhawk/.test(o.text));
  // l'analyse d'une session Meteor ne la compare qu'aux sessions Meteor
  const an = C.analyseSession(C.pilotSessions(h, "pA"), 3003);
  assert.ok(an.ref.every(x => x.dk === "d2"));
});

test("objectifs : cibles calculées sur les vrais tours, trois niveaux ordonnés, réalistes", () => {
  const h = history(5, () => 32.5, () => 0.6);
  const ref = C.reference(C.pilotSessions(h, "pA"), "t1|d1");
  const L = t => ["easy", "medium", "hard"].map(l => C.makeGoal(t, l, ref, "t1|d1"));
  const reg = L("regularity"); assert.ok(reg[0].tol >= reg[1].tol && reg[1].tol >= reg[2].tol && reg[0].n <= reg[2].n);
  const pro = L("progression"); assert.ok(pro[0].target >= pro[1].target && pro[1].target >= pro[2].target);
  assert.ok(pro[2].target >= ref.q25 - 0.01, "jamais plus rapide que le quart le plus rapide des tours");
  const con = L("constance"); assert.ok(con[0].range >= con[2].range);
  const rec = L("record"); assert.ok(rec[2].target < ref.pb && rec[0].target >= rec[2].target);
  const end = L("endurance"); assert.ok(end[0].laps < end[2].laps);
  // taux de réussite sur 40 sessions du même niveau : facile souvent, ambitieux rarement
  const future = C.pilotSessions(history(45, () => 32.5, () => 0.6), "pA").slice(5);
  const rate = g => future.filter(x => C.evaluate(g, x).done).length / future.length;
  for (const t of [reg, con]) { assert.ok(rate(t[0]) >= 0.6, "facile : " + rate(t[0])); assert.ok(rate(t[0]) >= rate(t[1]) && rate(t[1]) >= rate(t[2])); assert.ok(rate(t[2]) <= 0.5); }
  assert.ok(rate(pro[0]) >= 0.2 && rate(pro[0]) >= rate(pro[2]), "progression facile : niveau de tes bonnes sessions " + rate(pro[0]));
  assert.equal(C.makeGoal("regularity", "easy", null, "x"), null, "sans données : pas d'objectif");
});

test("objectif atteint puis non atteint ; adaptation de la difficulté sans pénalité", () => {
  let h = history(5, () => 32.5, () => 0.6), st = C.emptyState(), now = h[4].date + 1;
  const g = C.setGoal(st, h, "pA", "t1|d1", "regularity", "easy", now);
  assert.ok(g && g.status === "active");
  // deux sessions très régulières : objectif atteint avec marge, le niveau monte
  for (let k = 5; k < 7; k++) {
    h = h.concat(history(k + 1, () => 32.5, () => 0.1).slice(k));
    const r = C.onSession(st, h, 1000 + k, h[k].date).state; st = r;
    if (k === 5) { assert.equal(st.pilots.pA.done.length, 1); C.setGoal(st, h, "pA", "t1|d1", "regularity", null, h[k].date + 1); }
  }
  assert.equal(st.pilots.pA.levels.regularity, 1, "deux réussites larges : niveau intermédiaire");
  // deux échecs : retour au niveau facile ; l'objectif reste actif (aucune pénalité)
  C.setGoal(st, h, "pA", "t1|d1", "regularity", null, h[6].date + 1);
  for (let k = 7; k < 9; k++) { h = h.concat(history(k + 1, () => 32.5, () => 4).slice(k)); st = C.onSession(st, h, 1000 + k, h[k].date).state; }
  assert.equal(st.pilots.pA.levels.regularity, 0);
  assert.ok(st.pilots.pA.goals.some(x => x.type === "regularity" && x.status === "active"));
});

test("programme adaptatif : séances enchaînées, allègement après deux échecs, bilan final", () => {
  let h = history(5, () => 32.5, () => 0.8), st = C.emptyState();
  const pr = C.startProgram(st, h, "pA", "t1|d1", "regularity", h[4].date + 1);
  assert.equal(pr.step, 0); assert.ok(pr.baseline && pr.goal);
  // séance 1 réussie
  h = h.concat(history(6, () => 32.5, () => 0.15).slice(5)); st = C.onSession(st, h, 1005, h[5].date).state;
  assert.equal(st.pilots.pA.program.step, 1);
  // séance 2 : deux échecs -> objectif revu (niveau inchangé ou plus bas), séance conservée
  h = h.concat(history(8, () => 32.5, () => 3.5).slice(6));
  st = C.onSession(st, h, 1006, h[6].date).state; st = C.onSession(st, h, 1007, h[7].date).state;
  const hist = st.pilots.pA.program.history;
  assert.equal(hist[hist.length - 1].result, "eased"); assert.equal(st.pilots.pA.program.step, 1);
  // séances 2 et 3 réussies puis évaluation
  for (let k = 8; k < 11; k++) { h = h.concat(history(k + 1, () => 32.3, () => 0.12, () => ({}), 16).slice(k)); st = C.onSession(st, h, 1000 + k, h[k].date).state; }
  const p = st.pilots.pA.program;
  assert.equal(p.status, "completed"); assert.ok(p.evaluation.before && p.evaluation.after);
  assert.ok(p.evaluation.after.cv < p.evaluation.before.cv, "régularité améliorée par rapport au départ");
});

test("données RSSI : session perturbée moins représentative, jamais un échec, tours radio écartés", () => {
  let h = history(5, () => 32.5, () => 0.3), st = C.emptyState();
  C.setGoal(st, h, "pA", "t1|d1", "progression", "medium", h[4].date + 1);
  const bad = sess(5, [{ laps: laps(15, 34.5, 0.3, 99) }]);
  bad.rx = { checks: [{ k: "linkLoss", level: "warn" }], pilots: [{ anomalies: [{ k: "loss", lap: 3 }, { k: "loss", lap: 7 }] }] };
  h = h.concat([bad]);
  const ps = C.pilotSessions(h, "pA"), x = ps[5];
  assert.equal(x.radio, true); assert.equal(x.valid.length, 13);
  const an = C.analyseSession(ps, 1005);
  assert.ok(kinds(an).includes("radioCaveat"));
  assert.ok(!kinds(an).includes("meanWorse"), "baisse non attribuée au pilote");
  assert.ok(kinds(an).includes("meanWorseRadio"));
  st = C.onSession(st, h, 1005, bad.date).state;
  const g = st.pilots.pA.goals.find(x => x.type === "progression");
  assert.equal(g.attempts, 0, "pas compté comme tentative ratée");
  assert.equal(C.profile(h, "pA").radioSessions, 1);
});

test("données RSSI manquantes : l'analyse fonctionne sans bilan de réception", () => {
  const h = history(4, () => 32.5, () => 0.3);
  h.forEach(s => delete s.rx);
  const ps = C.pilotSessions(h, "pA");
  assert.ok(ps.every(x => !x.radio && !x.hasRx));
  assert.ok(C.analyseSession(ps, 1003));
});

test("données incohérentes : tours non numériques, aberrants, pilotes sans identifiant, sessions vides", () => {
  const h = history(4, () => 32.5, () => 0.3);
  h[3].pilots[0].laps.push("x", NaN, null, 95, 9);   // texte, NaN, crash (95 s), coupure (9 s)
  h.push({ id: 5, date: h[0].date - DAY, pilots: [{ name: "Sans id", laps: [30, 31, 32] }] }, { foo: 1 }, null);
  const ps = C.pilotSessions(h, "pA");
  const x = ps.find(s => s.sid === 1003);
  assert.equal(x.laps.length, 17); assert.equal(x.valid.length, 15);
  assert.deepEqual(x.flags.filter(Boolean), ["atypical", "atypical"]);
  assert.equal(C.pilotSessions(h, "pZ").length, 0);
  assert.doesNotThrow(() => C.rebuild(h, 1));
});

test("pilotes jamais mélangés", () => {
  const h = history(5, () => 32.5, () => 0.3).map((s, k) => ({ ...s, pilots: s.pilots.concat([{ pid: "pB", name: "B", drone: "d1", laps: laps(15, 40, 3, 50 + k) }]) }));
  const a = C.profile(h, "pA"), b = C.profile(h, "pB");
  assert.ok(a.pb < 33 && b.pb > 36);
  assert.equal(a.regularity, "very"); assert.notEqual(b.regularity, "very");
});

test("observations : échauffement et fin de session, corrigées puis retirées quand les données changent", () => {
  let h = history(6, () => 32.5, () => 0.2, () => ({ opts: { warm: 0.06 } }));
  let st = C.rebuild(h, 1);
  const pst = st.pilots.pA;
  assert.ok(pst.obs.some(o => o.id === "warmup"));
  assert.ok(pst.obsLog.some(l => l.id === "warmup" && l.what === "added"));
  // 8 nouvelles sessions sans effet d'échauffement : l'observation n'est plus étayée
  h = h.concat(history(14, () => 32.5, () => 0.2).slice(6).map((s, i) => ({ ...s, id: 5000 + i, date: s.date + 3600e3 })));
  st = C.rebuild(h, 2);
  assert.ok(!st.pilots.pA.obs.some(o => o.id === "warmup"));
  assert.ok(st.pilots.pA.obsLog.some(l => l.id === "warmup" && l.what === "removed"));
  // une seule session ne crée aucune observation
  assert.equal(C.observe(C.pilotSessions(history(1, () => 32, () => 0.2, () => ({ opts: { warm: 0.1, fade: 0.1 } }), 20), "pA")).length, 0);
});

test("une mauvaise session isolée ne change pas les axes de travail", () => {
  const h = history(6, () => 32.5, () => 0.3);
  h.push(sess(6, [{ laps: laps(15, 32.5, 10, 77) }]));
  const sw = C.strengths(C.profile(h, "pA"));
  assert.ok(!sw.weaknesses.some(w => w.k === "dispersed"));
  assert.ok(sw.weaknesses.some(w => w.k === "dispersedOnce" && w.conf === "low"));
  assert.equal(C.recommendType(C.profile(h, "pA"), sw).type !== "regularity" || sw.weaknesses.some(w => w.k === "dispersed"), true);
});

test("recommandation complète : observé, pourquoi, quoi faire, comment mesurer", () => {
  const h = history(6, () => 33, () => 10);
  const pr = C.profile(h, "pA"), r = C.recommendation(pr, C.strengths(pr), null, null);
  assert.equal(r.type, "regularity");
  for (const k of ["observed", "important", "action", "measure"]) assert.ok(r[k] && r[k].length > 20, k);
  assert.ok(!/vole mieux|améliore ta vitesse/i.test(JSON.stringify(r)));
});

test("aucune conclusion contradictoire sur 200 historiques aléatoires", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const r = rng(seed), n = 2 + Math.floor(r() * 10);
    const h = history(n, k => 30 + r() * 4 + (r() - 0.5) * k * 0.3, () => 0.1 + r() * 3, () => ({}), 5 + Math.floor(r() * 20));
    const ps = C.pilotSessions(h, "pA");
    ps.forEach(x => { const an = C.analyseSession(ps, x.sid); assert.deepEqual(C.contradictions(an.findings), [], "graine " + seed); });
  }
});

test("reproductible : mêmes données, même état", () => {
  const h = history(9, k => 33 - 0.1 * k, k => 0.5 + (k % 3) * 0.4);
  assert.equal(JSON.stringify(C.rebuild(h, 1)), JSON.stringify(C.rebuild(h, 1)));
  assert.equal(JSON.stringify(C.profile(h, "pA")), JSON.stringify(C.profile(JSON.parse(JSON.stringify(h)), "pA")));
});

test("traitement idempotent : une session n'est jamais comptée deux fois", () => {
  const h = history(5, () => 32.5, () => 0.3);
  let st = C.emptyState();
  C.setGoal(st, h, "pA", "t1|d1", "regularity", "hard", h[3].date + 1);
  st = C.onSession(st, h, 1004, h[4].date).state;
  const snap = JSON.stringify(st);
  st = C.onSession(st, h, 1004, h[4].date).state;
  assert.equal(JSON.stringify(st), snap);
});

test("conservation du profil après redémarrage (JSON) et après mise à jour (état ancien ou abîmé)", () => {
  const h = history(6, () => 32.5, () => 0.3);
  let st = C.rebuild(h, 1);
  C.setGoal(st, h, "pA", "t1|d1", "record", "medium", 99);
  const restored = C.migrateState(JSON.parse(JSON.stringify(st)));
  assert.deepEqual(restored, st);
  // état d'une version future/antérieure incomplet : complété sans perte
  const old = { pilots: { pA: { goals: st.pilots.pA.goals, recos: st.pilots.pA.recos } } };
  const m = C.migrateState(old);
  assert.equal(m.v, 1); assert.deepEqual(m.pilots.pA.goals, st.pilots.pA.goals); assert.deepEqual(m.pilots.pA.obs, []);
  assert.deepEqual(C.migrateState(null), C.emptyState());
  assert.deepEqual(C.migrateState("abîmé"), C.emptyState());
});

test("séries par semaine et par mois pour les graphiques de progression", () => {
  const h = history(40, k => 34 - k * 0.03, () => 0.4);
  const pr = C.profile(h, "pA");
  assert.ok(pr.weekly.length >= 5 && pr.weekly.length <= 7);
  assert.ok(pr.monthly.length >= 2);
  assert.ok(pr.weekly[0].median > pr.weekly[pr.weekly.length - 1].median);
  assert.ok(pr.phases.length >= 1);
});
