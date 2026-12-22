// Récepteur simulé paramétrable (passages à heures choisies, horloge C5 décalée), posé PAR-DESSUS tests-ui/hudmock.js (le reste du pont natif simulé ne change pas).
// window.__s : { up: horloge C5 (s) à performance.now()=0, passes: {mhz:[t en s de performance.now()]}, rate, mute, lat (ms), peak }
(() => {
  const N = window.C5Native; let open = false, live = false, q = [], seq = 0, last = null, list = [5658];
  const S = window.__s = Object.assign({ up: 0, passes: {}, rate: 250, mute: false, lat: 0, noise: 0.8, half: 0.25, peak: 26, entries: 8 }, window.__s0 || {}, JSON.parse(sessionStorage.getItem("__s0") || "{}"));
  // Vol enregistré (dBm à fs Hz) joué depuis t0, et temps accéléré (S.speed) : calibration en vol (t95).
  let sp0 = null; window.__now = () => { const p = performance.now() / 1000; if (!S.speed) return p; if (!sp0 || sp0.k !== S.speed) sp0 = { k: S.speed, p, t: sp0 ? sp0.t + (p - sp0.p) * sp0.k : p }; return sp0.t + (p - sp0.p) * sp0.k; };
  function crc(b, s, e) { let c = 0xFFFF; for (let i = s; i < e; i++) { c ^= b[i]; for (let k = 0; k < 8; k++) c = (c & 1) ? (c >>> 1) ^ 0x8408 : c >>> 1; } return (~c) & 0xFFFF; }
  function frame(type, p) { const b = new Uint8Array(7 + p.length); b[0] = 0xA5; b[1] = 0x5A; b[2] = type.charCodeAt(0); b[3] = p.length & 255; b[4] = p.length >> 8; b.set(p, 5); const c = crc(b, 2, 5 + p.length); b[5 + p.length] = c & 255; b[6 + p.length] = c >> 8; return b; }
  function push(b) { for (let i = 0; i < b.length; i++) q.push(b[i]); }
  function rec(t) { const n = Math.min(8, S.entries), p = new Uint8Array(12 + 14 * n), d = new DataView(p.buffer); d.setUint16(0, seq++ & 0xFFFF, true); d.setUint8(2, n); d.setUint32(8, 1000, true);
    for (let k = 0; k < n; k++) { const o = 12 + 14 * k, mhz = list[k % list.length], tk = t + k * 120e-6; let l = S.base && S.base[mhz] !== undefined ? S.base[mhz] : -60; if (S.loop) { const a = S.loop.t0, L = S.loop.lap, ph = 2 * Math.PI * (tk - a) / L, G = 8 * L / (2 * Math.PI), x = G * Math.sin(ph), y = G * (1 - Math.cos(ph)) * (1 + .35 * Math.sin(3 * ph)), d = tk < a - L / 2 ? 1e3 : Math.hypot(.6, x, y); l = 10 * Math.log10(10 ** ((60 - 20 * Math.log10(d / .6)) / 10) + 10 ** 2.8); } const fl = S.flight && S.flight[mhz]; if (fl) { const v = fl.v[Math.floor((tk - fl.t0) * fl.fs)]; if (v !== undefined) l = v; } for (const c of S.passes[mhz] || []) { const x = Math.abs(tk - c); if (x < S.half) l = Math.max(l, -60 + S.peak * Math.cos(x / S.half * Math.PI / 2)); } l += (Math.random() + Math.random() + Math.random() - 1.5) * S.noise;
      d.setUint32(o, Math.floor((tk + S.up) * 1e6) % 4294967296, true); d.setInt16(o + 4, Math.round(l * 100), true); d.setInt16(o + 6, Math.round(l * 100), true); d.setUint16(o + 8, mhz, true); d.setUint8(o + 10, 30); }
    push(frame("R", p)); }
  const b64 = u => { let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.slice(i, i + 8192)); return btoa(s); };
  const o0 = N.open.bind(N), w0 = N.write.bind(N);
  N.open = id => { open = true; o0(id); }; N.close = () => { open = false; live = false; };
  window.__unplug = () => { open = false; live = false; }; window.__plug = () => { __c5native.event("connect", JSON.stringify({ vendorId: 0x303A, productId: 0x1001 })); };
  N.getDevices = () => window.__known ? JSON.stringify([{ vendorId: 0x303A, productId: 0x1001 }]) : "[]";
  N.read = () => { if (!open) return "!"; const now = S.speed ? window.__now() : performance.now() / 1000 - S.lat / 1000; if (S.mute || !live) { last = now; } else { if (last === null) last = now; const dt = 1 / S.rate; let k = 0; while (last < now && k++ < 20000) { rec(last); last += dt; } }
    if (!q.length) return ""; const u = Uint8Array.from(q); q = []; return b64(u); };
  N.write = s => { const t = atob(s); w0(s); const m = /pilots ([\d,]+)/.exec(t); if (m) list = m[1].split(",").map(Number); if (/status/.test(t)) { live = true; push(frame("T", new TextEncoder().encode("C5MK firmware 1.3.1 sim"))); } if (S.ant && /^ant\b/m.test(t)) push(frame("T", new TextEncoder().encode("ant " + S.ant + "\n"))); if (S.info && /^!info/m.test(t)) push(frame("T", new TextEncoder().encode(S.info + "\n"))); return t.length; };
})();
