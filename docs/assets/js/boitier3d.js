/* Vue 3D des trois boîtiers (WebGL, sans dépendance). Chargée seulement quand on approche de la section ; chaque modèle
 * est téléchargé au premier affichage. window.B3D.choisir(n) change de boîtier.
 * Le doigt fait tourner le boîtier de côté ; un glissement vertical continue de faire défiler la page. */
(function () {
  "use strict";
  var boite = document.getElementById("b3d"); if (!boite) return;
  var base = document.documentElement.dataset.base || "", vue = boite.querySelector(".b3d-vue"), cv = document.createElement("canvas"), etiq = boite.querySelector(".b3d-etiq");
  var gl = cv.getContext("webgl", { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) return;   // pas de WebGL : l'image fixe reste affichée
  var calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Par boîtier : vues proposées (dec : écart en mm par groupe, op : pièces imprimées translucides, cache : groupes retirés, a : angle, d : recul) et étiquettes.
  var CFG = {
    1: { ferme: { a: [-.6, .5], e: [] }, ouvert: { cache: ["lid"], a: [-.5, .8], e: ["C5-Zero", "USB-C C5"] },
      eclate: { dec: { lid: [0, 0, 15], deck: [0, 0, 6] }, a: [-.6, .34], d: 1.2, e: ["couvercle", "C5-Zero", "boîtier"] } },
    2: { ferme: { a: [.55, .5], e: ["clip XIAO"] }, ouvert: { cache: ["lid"], a: [.45, .85], e: ["C5-Zero", "antenne RP-SMA"] },
      eclate: { dec: { lid: [0, 0, 34], deck: [0, 0, 20], deck2: [0, 0, 7], clip: [0, -12, 0] }, a: [.5, .32], d: 1.25, e: ["couvercle", "C5-Zero", "XIAO S3", "clip XIAO"] },
      dedans: { op: .16, a: [.4, .38], e: ["C5-Zero", "XIAO S3"] } },
    3: { ferme: { a: [-.72, .42], e: ["antenne RP-SMA", "antenne C5 (bout)"] }, ouvert: { cache: ["lid"], a: [-.55, .85], d: .92, e: ["C5-Zero", "XIAO S3"] },
      eclate: { dec: { lid: [0, 0, 48], deck: [0, 0, 24], capL: [-16, 0, 0], capR: [16, 0, 0], door: [0, 0, -22] }, a: [-.62, .3], d: 1.22, e: ["C5-Zero", "XIAO S3", "couvercle"] },
      dedans: { op: .16, a: [-.25, .3], e: ["C5-Zero", "XIAO S3", "pile 18650"] }, pile: { dec: { door: [0, 0, -26], cell: [0, 0, -52] }, a: [-.7, -.42], d: 1.25, e: ["pile 18650", "trappe pile"] } }
  };

  function prog(vs, fs) { var p = gl.createProgram(); [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (x) { var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s); gl.attachShader(p, s); }); gl.bindAttribLocation(p, 0, "P"); gl.bindAttribLocation(p, 1, "N"); gl.linkProgram(p); return p; }
  var VS = "attribute vec3 P;attribute vec3 N;uniform mat4 M;uniform vec3 D;uniform float S;varying vec3 n,w;void main(){vec3 q=P*S+D;w=vec3(q.x,q.z,-q.y);n=vec3(N.x,N.z,-N.y);gl_Position=M*vec4(w,1.);}";
  var FS = "precision mediump float;varying vec3 n,w;uniform vec3 C,E;uniform float A,B;void main(){vec3 k=normalize(n),v=normalize(E-w);if(dot(k,v)<0.)k=-k;" +
    "vec3 a=normalize(vec3(-.45,.8,.55)),b=normalize(vec3(.8,.25,-.5));float d=max(dot(k,a),0.),e=max(dot(k,b),0.);" +
    "vec3 c=C*(.3+.17*k.y+.92*d)+C*vec3(.55,.8,1.)*.28*e;c+=B*vec3(1.)*pow(max(dot(reflect(-a,k),v),0.),28.)*.35;float f=pow(1.-max(dot(k,v),0.),3.);c+=vec3(.25,.83,1.)*f*.16;gl_FragColor=vec4(c*A,A);}";
  var LS = "attribute vec3 P;uniform mat4 M;uniform vec3 D;uniform float S;void main(){vec3 q=P*S+D;gl_Position=M*vec4(q.x,q.z,-q.y,1.);gl_Position.z-=.0004*gl_Position.w;}", LF = "precision mediump float;uniform vec4 C;void main(){gl_FragColor=vec4(C.rgb*C.a,C.a);}";
  var p1 = prog(VS, FS), p2 = prog(LS, LF), U = {}, V = {};
  ["M", "D", "S", "C", "E", "A", "B"].forEach(function (u) { U[u] = gl.getUniformLocation(p1, u); V[u] = gl.getUniformLocation(p2, u); });

  function octets(s, T) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); }
  function tampon(c, d) { var b = gl.createBuffer(); gl.bindBuffer(c, b); gl.bufferData(c, d, gl.STATIC_DRAW); return b; }
  var objs = [], pas = 1, dims = null, rayon = 100, cfg = 1, modeles = {}, veut = 1, mode = "ferme", az = -.72, el = .42, dist = 1, azC = az, elC = el, dC = 1, vit = 0, tourne = !calme, visible = false, demande = 0, zoom = 1, avant = 0;

  function preparer(d) {
    var pas = d.pas, objs = [];
    d.objs.forEach(function (o) {
      var v = octets(o.v, Int16Array), m = octets(o.m, Int8Array), i = octets(o.i, Uint16Array), l = octets(o.l, Int16Array), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], k;
      for (k = 0; k < v.length; k++) { lo[k % 3] = Math.min(lo[k % 3], v[k]); hi[k % 3] = Math.max(hi[k % 3], v[k]); }
      var c = parseInt(o.c.slice(1), 16), lin = function (x) { return Math.pow(x / 255, 1.25); };
      var m4 = new Int8Array(m.length / 3 * 4); for (k = 0; k < m.length / 3; k++) { m4[k * 4] = m[k * 3]; m4[k * 4 + 1] = m[k * 3 + 1]; m4[k * 4 + 2] = m[k * 3 + 2]; }
      var v4 = new Int16Array(v.length / 3 * 4); for (k = 0; k < v.length / 3; k++) { v4[k * 4] = v[k * 3]; v4[k * 4 + 1] = v[k * 3 + 1]; v4[k * 4 + 2] = v[k * 3 + 2]; }
      var l4 = new Int16Array(l.length / 3 * 4); for (k = 0; k < l.length / 3; k++) { l4[k * 4] = l[k * 3]; l4[k * 4 + 1] = l[k * 3 + 1]; l4[k * 4 + 2] = l[k * 3 + 2]; }
      objs.push({ n: o.n, g: o.g, imp: !!o.p, c: [lin(c >> 16), lin(c >> 8 & 255), lin(c & 255)], brille: /USB|blindage|module|SMA|écrou/.test(o.n) ? 1 : .35, bv: tampon(gl.ARRAY_BUFFER, v4), bm: tampon(gl.ARRAY_BUFFER, m4), bi: tampon(gl.ELEMENT_ARRAY_BUFFER, i), nb: i.length, bl: tampon(gl.ARRAY_BUFFER, l4), nl: l.length / 3,
        mi: [0, 1, 2].map(function (x) { return (lo[x] + hi[x]) / 2 * pas; }), haut: hi[2] * pas, d: [0, 0, 0], op: 1 });
    });
    return { objs: objs, pas: pas, dims: d.dims, rayon: 1.9 * Math.hypot(d.dims.L, d.dims.W, d.dims.H) };
  }
  // matrice de vue-projection (caméra en orbite autour du centre du boîtier)
  function camera() {
    var W = cv.width, H = cv.height, asp = W / H, f = 1 / Math.tan(.28), r = rayon * dC * zoom * Math.max(1, 1.2 / asp), c = [dims.L / 2, dims.H / 2, -dims.W / 2];
    var ce = Math.cos(elC), e = [c[0] + r * ce * Math.sin(azC), c[1] + r * Math.sin(elC), c[2] + r * ce * Math.cos(azC)];
    var z = [e[0] - c[0], e[1] - c[1], e[2] - c[2]], n = Math.hypot(z[0], z[1], z[2]); z = z.map(function (x) { return x / n; });
    var x = [z[2], 0, -z[0]]; n = Math.hypot(x[0], x[2]); x = [x[0] / n, 0, x[2] / n];
    var y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], dot = function (a) { return -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]); };
    var a = rayon * .06, b = rayon * 4, q = (b + a) / (a - b), s = 2 * b * a / (a - b), X = f / asp;
    return { e: e, m: [x[0] * X, y[0] * f, z[0] * q, -z[0], x[1] * X, y[1] * f, z[1] * q, -z[1], x[2] * X, y[2] * f, z[2] * q, -z[2], dot(x) * X, dot(y) * f, dot(z) * q + s, -dot(z)] };
  }
  function dessiner(t) {
    demande = 0; if (!objs.length || !visible) return;
    var dt = Math.min(.05, (t - avant) / 1000 || .016); avant = t;
    var M = CFG[cfg][mode], k = calme ? 1 : 1 - Math.exp(-dt * 7), bouge = false;
    if (tourne) { az += dt * .22; bouge = true; } else if (Math.abs(vit) > .0004) { az += vit; vit *= Math.exp(-dt * 4); bouge = true; }
    azC += (az - azC) * k; elC += (el - elC) * k; dC += (dist - dC) * k;
    if (Math.abs(az - azC) + Math.abs(el - elC) + Math.abs(dist - dC) > .001) bouge = true;
    objs.forEach(function (o) {
      var c = M.dec && M.dec[o.g] || [0, 0, 0], q = M.cache && M.cache.indexOf(o.g) >= 0 ? 0 : M.op && o.imp ? M.op : 1;
      for (var i = 0; i < 3; i++) { o.d[i] += (c[i] - o.d[i]) * k; if (Math.abs(c[i] - o.d[i]) > .02) bouge = true; }
      o.op += (q - o.op) * k; if (Math.abs(q - o.op) > .004) bouge = true; else o.op = q;
    });
    var cam = camera(); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    [false, true].forEach(function (translucide) {   // les pièces transparentes après les autres
      objs.forEach(function (o) {
        if (o.op < .015 || (o.op < .97) !== translucide) return;
        gl.depthMask(!translucide); gl.useProgram(p1); gl.uniformMatrix4fv(U.M, false, cam.m); gl.uniform3fv(U.D, o.d); gl.uniform1f(U.S, pas); gl.uniform3fv(U.C, o.c); gl.uniform3fv(U.E, cam.e); gl.uniform1f(U.A, o.op); gl.uniform1f(U.B, o.brille);
        gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.bindBuffer(gl.ARRAY_BUFFER, o.bv); gl.vertexAttribPointer(0, 3, gl.SHORT, false, 8, 0); gl.bindBuffer(gl.ARRAY_BUFFER, o.bm); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 4, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.bi); gl.drawElements(gl.TRIANGLES, o.nb, gl.UNSIGNED_SHORT, 0);
        if (o.nl) { gl.useProgram(p2); gl.uniformMatrix4fv(V.M, false, cam.m); gl.uniform3fv(V.D, o.d); gl.uniform1f(V.S, pas); var cl = o.imp && o.op < .97 ? [1, .35, .43, .55] : [0, 0, 0, .28 * o.op]; gl.uniform4fv(V.C, cl); gl.disableVertexAttribArray(1); gl.bindBuffer(gl.ARRAY_BUFFER, o.bl); gl.vertexAttribPointer(0, 3, gl.SHORT, false, 8, 0); gl.drawArrays(gl.LINES, 0, o.nl); }
      });
    });
    gl.depthMask(true); placer(cam.m);
    if (bouge) suite();
  }
  function placer(m) {   // étiquettes accrochées aux pièces
    var W = vue.clientWidth, H = vue.clientHeight, noms = CFG[cfg][mode].e || [];
    [].forEach.call(etiq.children, function (e) {
      var o = objs.filter(function (x) { return x.n === e.dataset.p; })[0], oui = o && noms.indexOf(e.dataset.p) >= 0; e.classList.toggle("on", !!oui); if (!oui) return;
      var a = /antenne/.test(o.n) ? [o.mi[0], o.mi[1], cfg === 3 && o.n === "antenne RP-SMA" ? o.haut - 12 : o.mi[2]] : o.mi, x = a[0] + o.d[0], y = a[2] + o.d[2], z = -(a[1] + o.d[1]), w = m[3] * x + m[7] * y + m[11] * z + m[15];
      var X = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 + .5, Y = .5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5, l = e.offsetWidth / 2 + 6;
      e.style.transform = "translate(" + Math.round(Math.max(l, Math.min(W - l, X * W))) + "px," + Math.round(Math.max(98, Math.min(H - 8, Y * H))) + "px)";
    });
  }
  function suite() { if (!demande && visible) demande = requestAnimationFrame(dessiner); }
  function taille() { var r = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(vue.clientWidth * r); cv.height = Math.round(vue.clientHeight * r); suite(); }
  function choisir(m) {
    mode = m; var M = CFG[cfg][m], tour = Math.PI * 2; az = M.a[0] + Math.round((azC - M.a[0]) / tour) * tour; el = M.a[1]; dist = M.d || 1; vit = 0; tourne = false; suite();
    [].forEach.call(boite.querySelectorAll("[data-b3d]"), function (b) { b.setAttribute("aria-pressed", String(b.dataset.b3d === m)); });
  }
  boite.addEventListener("click", function (e) { var b = e.target.closest("[data-b3d]"), z = e.target.closest("[data-b3d-z]"); if (b) choisir(b.dataset.b3d); if (z) { zoom = Math.max(.55, Math.min(1.35, zoom * (z.dataset.b3dZ === "+" ? .84 : 1.19))); suite(); } });
  var x0 = 0, y0 = 0, tenu = null;
  cv.addEventListener("pointerdown", function (e) { if (tenu !== null) return; tenu = e.pointerId; x0 = e.clientX; y0 = e.clientY; tourne = false; vit = 0; try { cv.setPointerCapture(e.pointerId); } catch (x) {} cv.classList.add("tenu"); });
  cv.addEventListener("pointermove", function (e) { if (e.pointerId !== tenu) return; var dx = e.clientX - x0, dy = e.clientY - y0; x0 = e.clientX; y0 = e.clientY; vit = -dx * .009; az += vit; azC = az; el = Math.max(-1.35, Math.min(1.45, el + dy * .008)); suite(); });
  function lacher(e) { if (e.pointerId === tenu) { tenu = null; if (calme) vit = 0; cv.classList.remove("tenu"); suite(); } }
  cv.addEventListener("pointerup", lacher); cv.addEventListener("pointercancel", lacher);
  cv.addEventListener("keydown", function (e) { var k = { ArrowLeft: [-.2, 0], ArrowRight: [.2, 0], ArrowUp: [0, .15], ArrowDown: [0, -.15] }[e.key]; if (!k) return; e.preventDefault(); tourne = false; az += k[0]; el = Math.max(-1.35, Math.min(1.45, el + k[1])); suite(); });
  cv.addEventListener("webglcontextlost", function (e) { e.preventDefault(); boite.classList.remove("pret"); });

  // change de boîtier : le modèle est chargé une seule fois, l'image fixe reste affichée en attendant
  function boitier(n) {
    veut = n;
    [].forEach.call(boite.querySelectorAll("[data-b3d]"), function (b) { b.hidden = !CFG[n][b.dataset.b3d]; });
    if (!modeles[n]) {
      boite.classList.remove("pret");
      var p = window.CF_3D ? Promise.resolve(window.CF_3D[n]) : fetch(base + "assets/3d/boitier-" + n + ".json").then(function (r) { if (!r.ok) throw r.status; return r.json(); });
      p.then(function (d) { modeles[n] = preparer(d); if (veut === n) boitier(n); }).catch(function () {});
      return;
    }
    var m = modeles[n]; cfg = n; objs = m.objs; pas = m.pas; dims = m.dims; rayon = m.rayon; zoom = 1;
    objs.forEach(function (o) { o.d = [0, 0, 0]; o.op = 1; });
    choisir("ferme"); azC = az - (calme ? 0 : .5); elC = el; dC = 1; tourne = !calme;
    cv.setAttribute("aria-label", vue.querySelector("img").alt); boite.classList.add("pret"); taille();
  }
  cv.tabIndex = 0; cv.setAttribute("role", "img"); vue.insertBefore(cv, vue.firstChild); addEventListener("resize", taille);
  new IntersectionObserver(function (e) { visible = e[0].isIntersecting; avant = performance.now(); suite(); }).observe(vue);
  window.B3D = { choisir: boitier, vue: function (m) { choisir(m); azC = az; elC = el; dC = dist; }, etat: function () { return { boitier: cfg, mode: mode, pret: boite.classList.contains("pret") }; } };
  boitier(+(boite.dataset.cfg || 1));
})();
