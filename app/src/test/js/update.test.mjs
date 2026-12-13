// Mises à jour de l'appli (c5-update.js) : lecture et comparaison des versions, choix de la
// release à proposer, rythme des vérifications.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const U = require("../../main/assets/c5-update.js");

const DL = "https://github.com/Lesmafpv/chrono-fpv/releases/download/";
function rel(tag, opts = {}) {
  return {
    tag, name: "Chrono FPV " + tag, prerelease: !!opts.pre, draft: !!opts.draft, body: opts.body || "",
    assets: opts.assets || [{ name: "Chrono-FPV-" + tag.slice(1) + ".apk", size: 3600000, url: DL + tag + "/Chrono-FPV-" + tag.slice(1) + ".apk" }],
  };
}

test("lecture des numéros de version", () => {
  assert.deepEqual(U.parse("v1.0-beta"), { nums: [1, 0], stage: 2, n: 1 });
  assert.deepEqual(U.parse("1.0-beta2"), { nums: [1, 0], stage: 2, n: 2 });
  assert.deepEqual(U.parse("1.0 bêta 3"), { nums: [1, 0], stage: 2, n: 3 });
  assert.deepEqual(U.parse("V2.1.3"), { nums: [2, 1, 3], stage: 4, n: 0 });
  assert.deepEqual(U.parse("1.1-rc1"), { nums: [1, 1], stage: 3, n: 1 });
  assert.equal(U.parse("nightly"), null);
  assert.equal(U.parse(""), null);
  assert.equal(U.parse(undefined), null);
});

test("ordre des versions", () => {
  const order = ["0.9", "1.0-alpha", "1.0-beta", "1.0-beta2", "1.0-beta10", "1.0-rc1", "1.0", "1.0.1", "1.1-beta", "1.1", "2.0"];
  for (let i = 0; i < order.length; i++)
    for (let j = 0; j < order.length; j++)
      assert.equal(Math.sign(U.compare(order[i], order[j])), Math.sign(i - j), order[i] + " vs " + order[j]);
  assert.equal(U.compare("1.0", "1.0.0"), 0);
  assert.equal(U.compare("v1.0-beta", "1.0-beta1"), 0);
  assert.ok(U.compare("illisible", "1.0") < 0);
});

test("libellés lisibles", () => {
  assert.equal(U.label("1.0-beta"), "1.0 bêta");
  assert.equal(U.label("1.0-beta2"), "1.0 bêta 2");
  assert.equal(U.label("1.0-beta2", true), "1.0 beta 2");
  assert.equal(U.label("1.2"), "1.2");
  assert.equal(U.label("1.1-rc2"), "1.1 RC 2");
  assert.ok(U.isPre("1.0-beta2") && !U.isPre("1.0"));
});

test("aucune mise à jour quand on a déjà la dernière ou plus récent", () => {
  const list = [rel("v1.0-beta", { pre: true }), rel("v1.0-beta2", { pre: true })];
  assert.equal(U.pick(list, "1.0-beta2", true), null);
  assert.equal(U.pick(list, "1.0-beta3", true), null);
  assert.equal(U.pick([], "1.0", true), null);
  assert.equal(U.pick(null, "1.0", true), null);
});

test("propose la plus récente, sans dépendre de l'ordre de la liste", () => {
  const list = [rel("v1.0-beta2", { pre: true }), rel("v1.0-beta4", { pre: true }), rel("v1.0-beta3", { pre: true })];
  const p = U.pick(list, "1.0-beta2", true);
  assert.equal(p.version, "1.0-beta4");
  assert.equal(p.tag, "v1.0-beta4");
  assert.ok(p.url.startsWith(DL));
  assert.equal(p.prerelease, true);
  assert.equal(p.size, 3600000);
});

test("bêtas seulement si l'option est active ; une version finale est toujours proposée", () => {
  const list = [rel("v1.0-beta3", { pre: true }), rel("v1.0"), rel("v1.1-beta", { pre: true })];
  assert.equal(U.pick(list, "1.0-beta2", false).version, "1.0");
  assert.equal(U.pick(list, "1.0-beta2", true).version, "1.1-beta");
  assert.equal(U.pick(list, "1.0", false), null);
  // tag de bêta publié sans la case pre-release : toujours traité comme une bêta
  assert.equal(U.pick([rel("v1.2-beta")], "1.1", false), null);
});

test("ignore brouillons, tags illisibles, releases sans APK et liens hors du dépôt", () => {
  const list = [
    rel("v2.0", { draft: true }),
    rel("nightly"),
    rel("v1.5", { assets: [{ name: "source.zip", size: 10, url: DL + "v1.5/source.zip" }] }),
    rel("v1.6", { assets: [{ name: "app.apk", size: 10, url: "https://evil.example/app.apk" }] }),
    rel("v1.7", { assets: [{ name: "app.apk", size: 10, url: "https://github.com/autre/depot/releases/download/v1.7/app.apk" }] }),
  ];
  assert.equal(U.pick(list, "1.0", true), null);
  const ok = U.pick(list.concat([rel("v1.1")]), "1.0", true);
  assert.equal(ok.version, "1.1");
});

test("rythme des vérifications automatiques", () => {
  const now = Date.UTC(2026, 11, 13, 12);
  assert.equal(U.due(0, now, true), true);
  assert.equal(U.due(now - 3600e3, now, true), false);
  assert.equal(U.due(now - U.CHECK_EVERY, now, true), true);
  assert.equal(U.due(now + 86400e3, now, true), true, "horloge reculée : on revérifie");
  assert.equal(U.due(0, now, false), false, "désactivé : jamais");
});

test("notes de version en texte simple", () => {
  const md = "Première version, **en test**. Voir les [issues](https://x).\n\n**Nouveautés**\n- Mise à jour auto\n- Autre\n\n---\n\n```\ncode\n```\n![img](a.png)";
  const t = U.plainNotes(md);
  assert.ok(!/[*[\]`]/.test(t), t);
  assert.ok(t.includes("• Mise à jour auto"));
  assert.ok(t.includes("Voir les issues."));
  assert.ok(!t.includes("code"));
  assert.ok(U.plainNotes("mot ".repeat(500), 100).length <= 102);
});
