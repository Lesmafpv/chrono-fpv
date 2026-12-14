// Calibration de la gate (c5-calib.js) : mêmes seuils que la 1.0 quand la calibration est valide,
// refus motivé quand les seuils ne collent pas aux mesures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const K = require("../../main/assets/c5-calib.js");

// Point stable autour de m (dB), dispersion sd, part saturée sat.
function pt(m, sd = 0.5, sat = 0, n = 300) {
  const a = []; let x = 7;
  for (let i = 0; i < n; i++) { x = (x * 9301 + 49297) % 233280; a.push(m + (x / 233280 - 0.5) * 2 * sd); }
  return K.stats(a, Math.round(sat * n));
}
function set(o) {
  const d = { far: -80, tl: -60, tr: -61, br: -62, bl: -60, c: -55, out: -74 };
  const v = Object.assign({}, d, o.lv || {});
  const pts = {};
  for (const k of Object.keys(d)) pts[k] = pt(v[k], (o.sd && o.sd[k]) ?? (k === "far" ? (o.farSd ?? 1.5) : 0.6), (o.sat && o.sat[k]) || 0);
  return pts;
}
// Calcul de la 1.0 (copie de l'ancien calResults) : référence pour la non-régression.
function legacy(p) {
  const base = p.far.med, spread = Math.max(0, p.far.p90 - p.far.med);
  const rel = ["tl", "tr", "br", "bl", "c"].map(k => p[k].med - base), D = Math.min(...rel);
  const O = Math.max(spread, p.out.p90 - base) + 1;
  const ins = [...rel].sort((a, b) => a - b), mid = Math.max(p.c.med - base, ins[2]);
  const corners = D - O >= 6, ref = corners ? D : mid;
  let enter = O + Math.max(4, 0.6 * (ref - O)); enter = Math.min(40, Math.max(4, spread + 3, enter));
  let exit = enter - Math.max(2, 0.4 * (enter - O)); exit = Math.max(1, spread + 1, Math.min(exit, enter - 1));
  enter = Math.round(enter * 2) / 2; exit = Math.round(exit * 2) / 2; if (exit > enter - 0.5) exit = enter - 0.5;
  return { ok: D >= 2 && mid - O >= 3, enter, exit };
}
const codes = r => r.reasons.map(x => x.code);

test("calibration normale : réussie, mêmes seuils que la 1.0, centre bien au-dessus de l'entrée", () => {
  const p = set({}), r = K.compute(p), l = legacy(p);
  assert.equal(r.ok, true, JSON.stringify(r.reasons));
  assert.equal(r.enter, l.enter); assert.equal(r.exit, l.exit);
  assert.ok(p.c.med - p.far.med > r.enter + 1);
  assert.equal(r.mode, "corners");
});

test("non-régression : 200 calibrations valides variées donnent exactement les seuils de la 1.0", () => {
  let n = 0;
  for (let k = 0; k < 400 && n < 200; k++) {
    const far = -85 + (k % 10), c = far + 12 + (k % 23), corner = c - 2 - (k % 7), out = far + (k % 9);
    const p = set({ lv: { far, tl: corner, tr: corner + 1, br: corner - 1, bl: corner, c, out } });
    const r = K.compute(p), l = legacy(p);
    if (!r.ok) continue;
    assert.equal(r.enter, l.enter); assert.equal(r.exit, l.exit); assert.equal(l.ok, true);
    n++;
  }
  assert.ok(n >= 150, "assez de cas valides : " + n);
});

test("seuil d'entrée supérieur au signal disponible (cas reproduit à l'audit) : refusée", () => {
  const p = set({ lv: { far: -80, tl: -75, tr: -75, br: -74, bl: -74, c: -72.5, out: -77.5 }, farSd: 1.2 });
  assert.equal(legacy(p).ok, true, "la 1.0 l'acceptait");
  const r = K.compute(p);
  assert.equal(r.ok, false);
  assert.ok(codes(r).includes("enter-above-signal"), codes(r).join());
});

test("bruit de fond variable : avertissement modéré, refus si trop instable", () => {
  const a = K.compute(set({ farSd: 7 }));
  assert.ok(a.warnings.some(w => w.code === "far-noisy") || codes(a).length, JSON.stringify(a.warnings));
  const b = K.compute(set({ farSd: 14 }));
  assert.equal(b.ok, false);
  assert.ok(codes(b).includes("far-unstable"), codes(b).join());
});

test("signal intérieur trop faible : refusée (motif explicite)", () => {
  const r = K.compute(set({ lv: { tl: -79, tr: -79, br: -79, bl: -79, c: -78.5, out: -79.5 } }));
  assert.equal(r.ok, false);
  assert.ok(codes(r).includes("weak-inside"), codes(r).join());
});

test("signal extérieur trop élevé : refusée", () => {
  const r = K.compute(set({ lv: { out: -57 } }));
  assert.equal(r.ok, false);
  assert.ok(codes(r).includes("outside-strong"), codes(r).join());
});

test("un seul coin anormal : signalé, la calibration vise le milieu sans mentir", () => {
  const r = K.compute(set({ lv: { bl: -78 } }));
  assert.ok(r.warnings.some(w => w.code === "odd-corner" && w.key === "bl"), JSON.stringify(r.warnings));
  if (r.ok) assert.ok(r.enter + 1 <= r.mid);
});

test("saturation : au fond = refus, dans la gate = avertissement", () => {
  const a = K.compute(set({ sat: { far: 0.5 } }));
  assert.equal(a.ok, false);
  assert.ok(codes(a).includes("saturated-floor"));
  const b = K.compute(set({ sat: { c: 0.6, tl: 0.4 } }));
  assert.equal(b.ok, true);
  assert.ok(b.warnings.some(w => w.code === "saturated"));
});

test("mesures instables dans la gate : refusée en nommant le point", () => {
  const r = K.compute(set({ sd: { tr: 10 } }));
  assert.equal(r.ok, false);
  assert.ok(r.reasons.some(x => x.code === "unstable" && x.key === "tr"), JSON.stringify(r.reasons));
});

test("hystérésis : écart entrée / sortie suffisant, sortie au-dessus du bruit", () => {
  for (const farSd of [0.5, 2, 4, 6]) {
    const r = K.compute(set({ farSd }));
    if (!r.ok) { assert.ok(codes(r).length > 0); continue; }
    assert.ok(r.enter - r.exit >= 1, `farSd ${farSd}: ${r.enter}/${r.exit}`);
    assert.ok(r.exit >= r.spread + 0.5);
  }
  // bruit fort et écart limite : la 1.0 réduisait l'hystérésis à 0,5 dB
  const p = set({ lv: { far: -80, tl: -68, tr: -68, br: -68, bl: -68, c: -66, out: -80 }, farSd: 9 });
  const r = K.compute(p);
  if (r.ok) assert.ok(r.enter - r.exit >= 1); else assert.ok(codes(r).length);
});

test("cohérence des seuils après toute calibration réussie (balayage)", () => {
  let ok = 0;
  for (let far = -90; far <= -60; far += 5)
    for (let gap = 1; gap <= 40; gap += 3)
      for (let o = 0; o <= 20; o += 4)
        for (const sd of [0.5, 3, 6]) {
          const p = set({ lv: { far, tl: far + gap, tr: far + gap + 1, br: far + gap, bl: far + gap - 1, c: far + gap + 3, out: far + o }, farSd: sd });
          const r = K.compute(p);
          if (!r.ok) { assert.ok(r.reasons.length > 0); continue; }
          ok++;
          const target = r.mode === "corners" ? r.D : r.mid;
          assert.ok(r.enter + 1 <= target, "entrée sous le niveau à détecter");
          assert.ok(r.enter + 1 <= p.c.med - p.far.med, "centre au-dessus de l'entrée");
          assert.ok(r.enter > r.O, "entrée au-dessus du niveau à côté de la gate");
          assert.ok(r.enter - r.exit >= 1 && r.exit >= r.spread + 0.5);
        }
  assert.ok(ok > 100, "cas valides : " + ok);
});

test("point manquant : refusée, pas d'exception", () => {
  const p = set({}); delete p.tr;
  const r = K.compute(p);
  assert.equal(r.ok, false);
  assert.equal(codes(r)[0], "missing");
});

test("journal de diagnostic : compact et complet", () => {
  const p = set({}), r = K.compute(p), d = K.diag(p, r, { pilot: "A" });
  assert.equal(d.ok, true); assert.equal(d.pilot, "A");
  assert.deepEqual(Object.keys(d.pts).sort(), ["bl", "br", "c", "far", "out", "tl", "tr"]);
  assert.ok(JSON.stringify(d).length < 1500);
});
