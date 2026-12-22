// Vols simulés pour les tests d'interface : node flygen.mjs '{"seed":8001,"T":4,"shield":8,"nearX":0.5}' tours graine sol(0/1) [posé avant, s] -> JSON {fs, v, pass}
import { scenario, flight, rng } from "../app/src/test/js/flysim.mjs";
const o = JSON.parse(process.argv[2]), f = flight(scenario(rng(o.seed), o), +process.argv[4], +process.argv[3], { ground: process.argv[5] === "1", fs: 200 });
const pad = +(process.argv[6] || 0), v = f.out.map(p => Math.round(p[1] * 10) / 10);   // drone allumé, posé, avant le vol
console.log(JSON.stringify({ fs: 200, v: Array.from({ length: pad * 200 }, (x, i) => v[0] + (i % 3 - 1)).concat(v), pass: f.pass.map(t => t + pad) }));
