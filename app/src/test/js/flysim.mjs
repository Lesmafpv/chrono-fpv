// Vols simulés pour la calibration en vol (petit circuit type RaceGOW) : récepteur au sol sous la gate (0,0,0), circuit
// fermé dont une branche repasse à côté de la gate, à la même hauteur. Distance, évanouissements, bruit, blindage éventuel.
export function rng(s) { s >>>= 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const gauss = r => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) * 1.414; };
export function scenario(r, o = {}) {
  const T = o.T ?? (4 + 4 * r()), f = 0.15 + 0.7 * r(), x = (o.nearX ?? (0.45 + 0.25 * r())) * (r() < 0.5 ? -1 : 1), z = 0.25 + 0.1 * (r() - 0.5);
  return { T, near: o.alone ? [] : [{ f, x, z }], speed: 2 + 1.5 * r(), zGate: 0.25, far: 1.6 + 1.2 * r(), shield: o.shield ?? 0, noise: 1.2, power: -28 - 10 * r(), floorDb: -88 };
}
function level(s, x, y, z, att) {
  let g = -20 * Math.log10(Math.max(0.08, Math.hypot(x, y, z)) / 0.3);
  if (s.shield) { const th = Math.atan2(Math.hypot(x, y), z) * 180 / Math.PI; g -= s.shield * Math.min(1, Math.max(0, (th - 35) / 25)); }   // cornet ouvert vers le haut
  return s.power + g + att;
}
// Un vol de `laps` tours : out = [[t, dBm filtré]], pass = les vrais passages dans la gate.
export function flight(s, seed, laps, o = {}) {
  const r = rng(seed), fs = o.fs ?? 200, out = [], pass = [], ev = []; let t = 2.5 + r();
  for (let k = 0; k <= laps; k++) {
    pass.push(t); ev.push({ t, x: (r() - 0.5) * 0.24, z: s.zGate + (r() - 0.5) * 0.2, v: s.speed * (0.85 + 0.3 * r()), a: gauss(r) * 2 });
    const lapT = s.T * (1 + 0.05 * gauss(r));
    if (k < laps) for (const q of s.near) ev.push({ t: t + q.f * lapT + 0.06 * gauss(r), x: q.x + 0.08 * gauss(r), z: q.z + 0.05 * gauss(r), v: s.speed * (0.85 + 0.3 * r()), a: gauss(r) * 2 });
    t += lapT;
  }
  if (o.ground) ev.push({ t: -1.2, x: 0.1, z: 0.05, v: 0.0001, a: 0, park: 1.1 }, { t: pass.at(-1) + 3.2, x: 0.35, z: 0.05, v: 0.0001, a: 0, park: 1.0 });
  ev.sort((p, q) => p.t - q.t);
  const end = pass.at(-1) + (o.ground ? 5.5 : 2.5), N = Math.round(end * fs), dt = 1 / fs; let I = 0, Q = 0, filt = null, att = 0, j = 0;
  for (let i = 0; i < N; i++) {
    const tt = i * dt; while (j + 1 < ev.length && Math.abs(ev[j + 1].t - tt) < Math.abs(ev[j].t - tt)) j++;
    const e = ev[j]; let y = e.park ? e.park : e.v * (tt - e.t), x = e.x, z = e.z; const ay = Math.abs(y);
    if (ay > 0.7) { const w = Math.min(1, (ay - 0.7) / 1.2); x = e.x + (s.far - Math.abs(e.x)) * w * Math.sign(e.x || 1); y = Math.sign(y) * Math.min(ay, s.far); z = e.z + 0.15 * w; }
    att += (e.a - att) * Math.min(1, dt / 0.08);
    const d = Math.hypot(x, y, z), rho = Math.exp(-e.v * dt / 0.04), K = 10 ** ((d < 0.8 ? 11 : d < 1.6 ? 7 : 4) / 10);
    I = rho * I + Math.sqrt(1 - rho * rho) * gauss(r); Q = rho * Q + Math.sqrt(1 - rho * rho) * gauss(r);
    const k = Math.sqrt(1 / (2 * K)), L = level(s, x, y, z, att) + 20 * Math.log10(Math.max(0.03, Math.hypot(1 + k * I, k * Q)));
    const db = 10 * Math.log10(10 ** (L / 10) + 10 ** (s.floorDb / 10)) + s.noise * gauss(r);
    filt = filt === null ? db : filt + 0.5 * (db - filt); out.push([tt, filt]);
  }
  return { out, pass };
}
// Passages manqués et faux passages.
export function score(times, pass) {
  const used = new Set(); let miss = 0;
  for (const g of pass) { let b = -1; times.forEach((t, i) => { if (!used.has(i) && Math.abs(t - g) < 0.35 && (b < 0 || Math.abs(t - g) < Math.abs(times[b] - g))) b = i; }); if (b < 0) miss++; else used.add(b); }
  return { miss, fals: times.length - used.size };
}
