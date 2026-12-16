// 1.0 RC : textes du Coach en anglais quand l'appli est en anglais, français sinon.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../../main/assets/c5-coach.js");
const FR_CHARS = /[éèàùçêâîôû]|\b(tours?|ton|tes|sur|avec)\b/i;

function withLang(l, f) { globalThis.window = { C5LANG: l }; try { return f(); } finally { delete globalThis.window; } }

test("noms, niveaux et programmes en anglais", () => withLang("en", () => {
  for (const k of Object.keys(C.GOAL_NAME)) assert.doesNotMatch(C.GOAL_NAME[k], /é/);
  assert.equal(C.LEVEL_NAME.medium, "intermediate");
  for (const k of Object.keys(C.PROGRAMS)) {
    assert.doesNotMatch(C.PROGRAMS[k].name, FR_CHARS, k);
    C.PROGRAMS[k].steps.forEach(st => st.tips.forEach(t => assert.doesNotMatch(t, FR_CHARS, t)));
  }
}));

test("même structure de programmes dans les deux langues (calculs inchangés)", () => {
  const fr = withLang("fr", () => C.PROGRAMS), en = withLang("en", () => C.PROGRAMS);
  assert.deepEqual(Object.keys(fr), Object.keys(en));
  for (const k of Object.keys(fr)) assert.deepEqual(fr[k].steps.map(s => [s.type, s.level, s.laps]), en[k].steps.map(s => [s.type, s.level, s.laps]));
});

test("objectifs, mesures, constats et forces en anglais, nombres avec un point", () => withLang("en", () => {
  const goals = [{ type: "regularity", n: 5, tol: 0.35, center: 4.2 }, { type: "progression", target: 4.31, minLaps: 8, ref: { mean: 4.37 } },
    { type: "constance", n: 6, range: 0.65 }, { type: "record", target: 3.6, pb: 3.7 }, { type: "endurance", laps: 15, fade: 0.05 }];
  for (const g of goals) { const t = C.goalText(g); assert.doesNotMatch(t, FR_CHARS, t); assert.doesNotMatch(t, /\d,\d/, t); }
  assert.match(C.goalText(goals[1]), /4\.31 s/);
  assert.doesNotMatch(C.measuredText(goals[0], { measured: 4 }), FR_CHARS);
  const d = { excluded: 2, n: 5, best: 3.7, d: 0.1, cv: 0.06, ref: 0.08, gap: 0.1, good: 0.2, usual: 0.07, dir: "tight", radio: true, perSession: 0.05, sessions: 6 };
  for (const k of ["radioCaveat", "fewData", "firstSession", "newPb", "meanImproved", "meanWorse", "meanWorseRadio", "regBetter", "regWorse", "hardToRepeat", "unusual", "progressTrend", "declineTrend", "stagnation", "regTrend"])
    assert.doesNotMatch(C.findingText({ k, conf: "high", data: d }), FR_CHARS, k);
  for (const k of Object.keys(C.SW_TEXT)) assert.doesNotMatch(C.SW_TEXT[k]({ share: 0.8, n: 5, perSession: 0.05, v: 0.03, count: 1, sessions: 4 }), FR_CHARS, k);
}));

test("français par défaut (sans langue)", () => {
  assert.equal(C.GOAL_NAME.regularity, "Régularité");
  assert.match(C.goalText({ type: "record", target: 3.6, pb: 3.7 }), /3,60 s/);
});
