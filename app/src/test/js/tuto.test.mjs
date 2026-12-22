// Tutoriel guidé (1.1.1) : contenu des 9 étapes et des aides (c5-tuto-content.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../../main/assets/c5-tuto-content.js");

const base = { con: false, ble: false, pilots: [{ name: "Pilote 1", ch: "R1" }], defaultPilots: true, allDefault: true, gateTh: false, gateName: "",
  enter: 10, exit: 5, sens: "medium", sensLabel: "Moyenne", mode: "practice", fmtVisible: false, sessions: 0 };
const variants = [
  base,
  { ...base, con: true, ble: true },
  { ...base, pilots: [{ name: "Pilote 1", ch: "R1" }, { name: "Pilote 2", ch: "R3" }], defaultPilots: false, allDefault: true },
  { ...base, pilots: [{ name: "Lesma", ch: "R1" }, { name: "Léo", ch: "R3" }], defaultPilots: false, allDefault: false },
  { ...base, gateTh: true, gateName: "Gate RG", enter: 14.5, exit: 7, sens: "low", sensLabel: "Basse" },
  { ...base, gateTh: true, fly: true, flyAll: true, gateName: "Gate RG", sens: "low", sensLabel: "Basse" },
  { ...base, gateTh: true, fly: true, flyAll: false, gateName: "", sens: "low", sensLabel: "Basse" },
  { ...base, sens: "auto", sensLabel: "Auto", mode: "consec3", fmtVisible: true, sessions: 12 },
];

test("9 étapes, dans l'ordre demandé", () => {
  assert.deepEqual(C.STEPS.map(s => s.id), ["welcome", "rx", "pilots", "calib", "mode", "format", "settings", "history", "end"]);
});

test("chaque étape et chaque aide a un titre et un texte en français et en anglais, pour tous les états", () => {
  for (const c of variants) for (const l of ["fr", "en"]) {
    for (const s of C.STEPS) {
      assert.ok(s.title[l]);
      const t = s.text(c, l);
      assert.ok(t.length > 40, s.id + " " + l);
      assert.ok(!/undefined|NaN|null/.test(t), s.id + " " + l + " : " + t);
    }
    for (const k of Object.keys(C.HELP)) { assert.ok(C.HELP[k].title[l]); assert.ok(C.HELP[k].text(c, l).length > 20); }
  }
});

test("on ne dit jamais « Pilote 1 » (seulement « pilote » ou les vrais noms)", () => {
  for (const c of variants) for (const l of ["fr", "en"]) for (const s of C.STEPS)
    assert.ok(!/Pilote \d|Pilot \d/.test(s.text(c, l)), s.id + " " + l + " : " + s.text(c, l));
});

test("textes imposés : bienvenue et fin", () => {
  assert.match(C.STEPS[0].text(base, "fr"), /^Bienvenue dans Chrono FPV ! Je vais vous accompagner pour découvrir votre application/);
  assert.match(C.STEPS[8].text(base, "fr"), /^Félicitations ! Vous connaissez maintenant les principales fonctionnalités de Chrono FPV\..*Bon vol ! Et pensez à faire un tour dans le menu Réglages pour ajuster l'application à vos préférences/);
  assert.match(C.STEPS[8].text(base, "en"), /Have a good flight! And take a look at the Settings menu/);
});

test("adaptation aux états réels", () => {
  assert.match(C.STEPS[1].text(base, "fr"), /n'est pas connecté/);
  assert.match(C.STEPS[1].text(variants[1], "fr"), /connecté, en Bluetooth/);
  assert.match(C.STEPS[2].text(base, "fr"), /pilote par défaut/);
  assert.match(C.STEPS[2].text(variants[3], "fr"), /Lesma et Léo/);
  assert.match(C.STEPS[3].text(variants[4], "fr"), /ancienne calibration : refaites-la en vol/);
  assert.match(C.STEPS[3].text(variants[5], "fr"), /déjà calibrée, « Gate RG »\. Pas besoin de recommencer/);
  assert.match(C.STEPS[3].text(variants[6], "fr"), /Calibrez les autres à leur tour, un seul drone allumé à la fois/);
  assert.match(C.STEPS[3].text(base, "fr"), /La calibration se fait en volant.*cinq tours normaux.*comptant vos passages/);
  assert.match(C.STEPS[3].text(base, "en"), /Calibration is done in flight.*five normal laps/);
  for (const v of variants) for (const l of ["fr", "en"]) assert.doesNotMatch(C.STEPS[3].text(v, l), /coins|corners|2 m|deux mètres/);   // plus rien de l'ancienne méthode
  assert.match(C.STEPS[3].text(base, "fr"), /préréglage de sensibilité Moyenne/);
  assert.match(C.STEPS[5].text(base, "fr"), /apparaissent ici dès que vous choisissez Course/);
  assert.doesNotMatch(C.STEPS[5].text(variants[7], "fr"), /apparaissent ici/);
  assert.match(C.STEPS[7].text(base, "fr"), /encore vide/);
  assert.match(C.STEPS[7].text(variants[7], "fr"), /12 sessions enregistrées/);
});

test("découpage en phrases (pause / reprise à la phrase près)", () => {
  assert.deepEqual(C.sentences("Bonjour ! Ça va ? Oui. 3 tours."), ["Bonjour !", "Ça va ?", "Oui.", "3 tours."]);
  assert.deepEqual(C.sentences("Entrée 14,5 dB. Sortie 7,0 dB."), ["Entrée 14,5 dB.", "Sortie 7,0 dB."]);
  const parts = C.sentences(C.STEPS[0].text(base, "fr"));
  assert.ok(parts.length >= 5 && parts.every(p => p.length < 260));
});

test("guide « Installer le firmware » : 3 étapes, FR / EN, n'invente rien", () => {
  assert.equal(C.FW_STEPS.length, 3);
  for (const l of ["fr", "en"]) for (const s of C.FW_STEPS) { assert.ok(s.title[l]); assert.ok(s.text(base, l).length > 80); }
  assert.match(C.FW_STEPS[0].text(base, "fr"), /carte neuve/);
  assert.match(C.FW_STEPS[1].text(base, "fr"), /BOOT/);
  assert.match(C.FW_STEPS[1].text(base, "fr"), /firmware modifié, dit « custom ».*ajouts absents de la version officielle/);
  assert.match(C.FW_STEPS[1].text(base, "en"), /“custom” firmware/);
  assert.match(C.STEPS[1].text({ ...base, con: true, fwMissing: true }, "fr"), /aucun firmware FPVGate ne lui répond/);
  assert.doesNotMatch(C.STEPS[1].text({ ...base, con: true, fwMissing: true }, "fr"), /Bonne nouvelle/);
});

// 1.0 bêta 4 : tutoriel des commandes vocales
test("tutoriel vocal : 6 étapes FR/EN, mots selon la langue de reconnaissance, règles d'arrêt et de relance", () => {
  assert.equal(C.VOICE_STEPS.length, 6);
  for (const lang of ["fr", "en"]) {
    globalThis.C5Voice = { state: () => ({ lang }) };
    for (const s of C.VOICE_STEPS) for (const l of ["fr", "en"]) {
      const t = s.text({}, l);
      assert.ok(s.title[l] && t.length > 80 && !/undefined|NaN|null/.test(t), s.id + " " + l);
    }
    const all = C.VOICE_STEPS.map(s => s.text({}, "fr")).join(" ");
    assert.ok(all.includes(lang === "en" ? "Chrono restart" : "Chrono reprendre"), lang);
    assert.ok(/deux fois/.test(all) && /cinq minutes/.test(all) && /au doigt/.test(all) && /Recommencer/.test(all));
  }
  delete globalThis.C5Voice;
});
