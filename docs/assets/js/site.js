/* Chrono FPV, site officiel : langue, navigation, démonstrations, galerie. Sans dépendance. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var all = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var calme = matchMedia("(prefers-reduced-motion: reduce)");

  /* ---- langue : le français est lu dans la page, l'anglais dans en.js, chargé seulement au besoin ---- */
  var ATTR = ["alt", "aria-label"], FR = {}, lang = "fr";
  var T = { titre: { fr: document.title, en: "Chrono FPV: the Android FPV lap timer for FPVGate C5MK" },
    desc: { fr: "", en: "Free FPV lap timer for Android and the FPVGate C5MK receiver: laps, races, coach, statistics and reception analysis, offline. Over USB or Bluetooth." } };
  var desc = document.querySelector('meta[name="description"]');
  T.desc.fr = desc.content;
  all("[data-i]").forEach(function (e) { FR[e.dataset.i] = e.innerHTML; });
  ATTR.forEach(function (a) { all("[data-i-" + a + "]").forEach(function (e) { FR[e.getAttribute("data-i-" + a)] = e.getAttribute(a); }); });

  function finir() { document.documentElement.classList.remove("attend"); }
  function langue(l) {
    if (l === "en" && !window.CF_EN) {
      var sc = document.createElement("script"); sc.src = (document.documentElement.dataset.base || "") + "assets/js/en.js?v=20261222c";
      sc.onload = function () { if (window.CF_EN) langue("en"); else finir(); }; sc.onerror = finir;
      document.head.appendChild(sc); return;
    }
    var dico = l === "en" ? window.CF_EN : FR;
    if (l !== lang) {
      all("[data-i]").forEach(function (e) { var t = dico[e.dataset.i]; if (t != null) e.innerHTML = t; });
      ATTR.forEach(function (a) { all("[data-i-" + a + "]").forEach(function (e) { var t = dico[e.getAttribute("data-i-" + a)]; if (t != null) e.setAttribute(a, t); }); });
    }
    lang = l;
    document.documentElement.lang = l;
    document.title = T.titre[l];
    desc.content = T.desc[l];
    all("[data-set]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.set === l)); });
    captures(l);
    document.dispatchEvent(new CustomEvent("cf-langue", { detail: l }));
    finir();
  }
  // Captures de l'appli dans la langue du site : captures/1.0/ (français) ou captures/1.0/en/ (anglais).
  function captures(l) {
    var AT = ["src", "srcset", "data-src", "data-full", "data-mini"];
    all("[src*='captures/1.0/'],[srcset*='captures/1.0/'],[data-src*='captures/1.0/'],[data-full*='captures/1.0/'],[data-mini*='captures/1.0/']").forEach(function (e) {
      AT.forEach(function (a) {
        var v = e.getAttribute(a); if (!v || v.indexOf("captures/1.0/") < 0) return;
        var w = l === "en" ? v.replace(/captures\/1\.0\/(?!en\/)/g, "captures/1.0/en/") : v.replace(/captures\/1\.0\/en\//g, "captures/1.0/");
        if (w !== v) e.setAttribute(a, w);
      });
    });
  }
  window.CF = { langue: function () { return lang; } };
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-set]"); if (!b) return;
    try { localStorage.setItem("chrono-fpv-lang", b.dataset.set); } catch (x) {}
    if (b.dataset.set !== document.documentElement.dataset.l) location.href = (b.dataset.set === "en" ? "en/" : "../?lang=fr") + location.hash;
  });

  /* ---- menu ---- */
  var top = $("top"), burger = top.querySelector(".burger"), menu = $("menu");
  function ouvrir(o) { top.classList.toggle("open", o); burger.setAttribute("aria-expanded", String(o)); document.body.style.overflow = o ? "hidden" : ""; $("contenu").inert = o; }
  burger.addEventListener("click", function () { ouvrir(!top.classList.contains("open")); });
  menu.addEventListener("click", function (e) { if (e.target.closest("a")) ouvrir(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && top.classList.contains("open")) { ouvrir(false); burger.focus(); } });
  matchMedia("(min-width: 1321px)").addEventListener("change", function () { ouvrir(false); });

  /* ---- section en cours ---- */
  var liens = all("a", menu), cibles = liens.map(function (a) { return document.querySelector(a.hash); });
  // mini-circuit de la barre : un tour de piste = la page entière
  var mini = $("mini"), fait = mini.querySelector(".fait"), point = mini.querySelector("circle"), tour = mini.querySelector("path"), L = tour.getTotalLength();
  var attente = false;
  function suivre() {
    attente = false;
    var y = innerHeight * .4, n = 0;
    cibles.forEach(function (c, i) { if (c.getBoundingClientRect().top <= y) n = i; });
    liens.forEach(function (a, i) { if (i === n) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
    top.classList.toggle("solid", scrollY > 12);
    var p = Math.min(1, Math.max(0, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight))), c = tour.getPointAtLength(L * p);
    fait.style.strokeDashoffset = 1 - p; point.setAttribute("cx", c.x); point.setAttribute("cy", c.y);
  }
  /* ---- bouton de téléchargement sur téléphone : entre l'accueil et la section, jamais par-dessus un
   * autre bouton. Il s'efface quand on lit en descendant et revient dès qu'on remonte ; il se montre une fois en quittant l'accueil. ---- */
  var dock = $("dock"), tPetit = matchMedia("(max-width: 860px)"), yAv = scrollY, monte = false, salut = 0;
  function placer() {
    if (!tPetit.matches) return;
    if (Math.abs(scrollY - yAv) > 6) { monte = scrollY < yAv; yAv = scrollY; }
    var h = innerHeight, o = $("accueil").getBoundingClientRect().bottom < h * .4 && $("telecharger").getBoundingClientRect().top > h * .9;
    if (o && !salut) { salut = Date.now() + 3000; setTimeout(placer, 3050); }
    o = o && (monte || Date.now() < salut);
    if (o) { var x = innerWidth - 74, y = h - 78; o = !all("main a, main button, main summary, main input").some(function (e) { var r = e.getBoundingClientRect(); return r.width && r.right > x && r.bottom > y && r.top < h - 8; }); }
    dock.classList.toggle("on", o);
  }
  var tDock = 0;
  addEventListener("scroll", function () { if (!tDock) tDock = setTimeout(function () { tDock = 0; placer(); }, 120); }, { passive: true });

  function plusTard() { if (!attente) { attente = true; requestAnimationFrame(suivre); } }
  addEventListener("scroll", plusTard, { passive: true });
  addEventListener("resize", plusTard);

  /* ---- apparitions, jouées une fois (le reste des mouvements est dans site.css) ---- */
  if ("IntersectionObserver" in window && !calme.matches) {
    var io = new IntersectionObserver(function (es) {
      var rang = 0;
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var t = e.target; io.unobserve(t);
        t.style.setProperty("--d", Math.min(rang++, 5) * 70 + "ms");
        t.classList.add("vu");
        // une fois arrivé, l'élément retrouve ses propres transitions
        setTimeout(function () { t.classList.remove("rv", "balaye", "trace1", "allume", "vu"); t.style.removeProperty("--d"); }, 2300);
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    var suivi = function (sel, c) { all(sel).forEach(function (e) { if (e.getBoundingClientRect().top > innerHeight) { e.classList.add(c); io.observe(e); } }); };
    suivi("h2", "balaye");
    suivi(".steps li, .pq > li, .ligne, .legende li, .modes, .trio li, .ordres li, .flux li, .disp > div, .ticks li, .portee, .th-list button, .etats section, .chain, .spec div, .qr", "rv");
    suivi(".pods", "allume"); suivi(".scope svg, .onde svg", "trace1");
  }

  /* ---- groupes de boutons : un seul actif ---- */
  function groupe(bs, agir) {
    bs.forEach(function (b) { b.addEventListener("click", function () { bs.forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); agir(b); }); });
  }
  // images à la demande : data-src devient src quand on en a besoin
  function charger(i) { if (i && i.dataset.src) { i.src = i.dataset.src; i.removeAttribute("data-src"); } }
  function voir(boite, n) { charger(boite.querySelector('[data-n="' + n + '"]')); all("img", boite).forEach(function (i) { i.classList.toggle("on", i.dataset.n === n); }); }

  // capture annotée : légende et repères se répondent
  all(".legende li").forEach(function (li) {
    function viser(o) { all('[data-p="' + li.dataset.p + '"]').forEach(function (x) { x.classList.toggle("vise", o); }); }
    li.addEventListener("pointerenter", function () { viser(true); }); li.addEventListener("pointerleave", function () { viser(false); });
  });
  groupe(all(".modes [data-mode]"), function (b) { b.closest(".modes").dataset.mode = b.dataset.mode; });
  groupe(all("button[data-ant]"), function (b) { b.closest(".portee").dataset.ant = b.dataset.ant; });
  groupe(all("[data-dit]"), function (b) { voir($("voix-ph"), b.dataset.dit); });

  /* ---- thèmes : le thème choisi à gauche, le précédent à droite ---- */
  var th = all("[data-th]"), cmp = document.querySelector(".cmp"), thR = $("th-r"), thA = "theme-competition", thB = "theme-soleil";
  function regle(v) { cmp.style.setProperty("--p", v + "%"); thR.value = v; }
  function nomTh(n) { return document.querySelector('[data-th="' + n + '"] b').textContent; }
  function themes() {
    [thA, thB].forEach(function (n) { charger(document.querySelector('#th-ph [data-n="' + n + '"]')); });
    all("#th-ph img").forEach(function (i) { i.className = i.dataset.n === thA ? "a" : i.dataset.n === thB ? "b" : ""; });
    $("th-a").textContent = nomTh(thA); $("th-b").textContent = nomTh(thB);
  }
  groupe(th, function (b) {
    if (b.dataset.th === thA) return;
    cmp.classList.remove("glisse"); thB = thA; thA = b.dataset.th; regle(0); themes(); void cmp.offsetWidth;
    cmp.classList.add("glisse"); regle(62);
  });
  thR.addEventListener("input", function () { cmp.classList.remove("glisse"); regle(+thR.value); });
  document.addEventListener("cf-langue", themes);

  /* ---- feux de départ : même séquence que l'appli (1 feu par seconde, extinction après 0,4 à 2 s) ---- */
  var feux = $("feux"), ft = $("feux-t"), fb = $("feux-b"), pods = all(".pods i"), seq = 0;
  var pause = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  fb.addEventListener("click", async function () {
    var moi = ++seq;
    fb.disabled = true; feux.classList.remove("go"); ft.textContent = lang === "en" ? "Ready" : "Prêt";
    await pause(900);
    for (var i = 0; i < 5; i++) { pods[i].classList.add("on"); ft.textContent = String(i + 1); await pause(1000); }
    ft.textContent = " ";
    await pause(400 + Math.random() * 1600);
    pods.forEach(function (p) { p.classList.remove("on"); });
    feux.classList.add("go"); ft.textContent = "GO";
    if (navigator.vibrate) try { navigator.vibrate(180); } catch (e) {}
    await pause(1200);
    if (moi === seq) fb.disabled = false;
  });

  /* ---- galerie : carrousel ---- */
  var rail = $("rail"), shots = all(".shot"), gp = $("g-prev"), gn = $("g-next"), centre = 0, galProche = false;
  // la galerie ne charge rien tant qu'on ne s'en approche pas, puis seulement la capture centrale et ses voisines
  if ("IntersectionObserver" in window) {
    var iog = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { iog.disconnect(); galProche = true; situer(); } }, { rootMargin: "900px 0px" });
    iog.observe(rail);
  } else galProche = true;
  function visibles() { return shots.filter(function (s) { return !s.hidden; }); }
  function nom(s) { return s.querySelector("span").textContent; }
  function situer() {
    var v = visibles(), m = rail.scrollLeft + rail.clientWidth / 2, d = 1e9;
    v.forEach(function (s, i) { var e = Math.abs(s.offsetLeft - rail.offsetLeft + s.offsetWidth / 2 - m); if (e < d) { d = e; centre = i; } });
    $("g-cap").textContent = nom(v[centre]); $("g-n").textContent = (centre + 1) + " / " + v.length;
    if (galProche) [0, 1, -1, 2].forEach(function (k) { if (v[centre + k]) charger(v[centre + k].querySelector("img")); });
    gp.disabled = centre === 0; gn.disabled = centre === v.length - 1;
  }
  function centrer(i, net) {
    var v = visibles(), s = v[Math.max(0, Math.min(v.length - 1, i))];
    rail.scrollTo({ left: s.offsetLeft - rail.offsetLeft + s.offsetWidth / 2 - rail.clientWidth / 2, behavior: net || calme.matches ? "auto" : "smooth" });
  }
  groupe(all(".tabs button"), function (b) {
    shots.forEach(function (s) { s.hidden = !!b.dataset.cat && s.dataset.cat.split(" ").indexOf(b.dataset.cat) < 0; });
    centrer(0, true); situer();
    var t = b.parentNode; t.scrollTo({ left: b.offsetLeft - t.offsetLeft - (t.clientWidth - b.offsetWidth) / 2, behavior: calme.matches ? "auto" : "smooth" });
  });
  gp.addEventListener("click", function () { centrer(centre - 1); });
  gn.addEventListener("click", function () { centrer(centre + 1); });
  var prevu = false;
  rail.addEventListener("scroll", function () { if (!prevu) { prevu = true; requestAnimationFrame(function () { prevu = false; situer(); }); } }, { passive: true });
  rail.addEventListener("keydown", function (e) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault(); centrer(centre + (e.key === "ArrowRight" ? 1 : -1));
  });
  addEventListener("resize", situer);
  document.addEventListener("cf-langue", situer);

  /* ---- visionneuse : boutons, clavier, glisser, bouton Retour du téléphone ---- */
  var lb = $("lb"), img = $("lb-img"), vign = $("lb-v"), n = 0, liste = [], dela = null, retour = false, ou = 0;
  function montrer(i, sens) {
    n = (i + liste.length) % liste.length;
    var s = liste[n];
    img.className = ""; img.style.transform = ""; img.style.opacity = ""; img.src = s.dataset.full; img.alt = nom(s);
    if (sens) { void img.offsetWidth; img.className = sens > 0 ? "r" : "l"; }
    $("lb-cap").textContent = nom(s); $("lb-n").textContent = (n + 1) + " / " + liste.length;
    all("button", vign).forEach(function (b, k) { if (k === n) { b.setAttribute("aria-current", "true"); vign.scrollLeft = b.offsetLeft - vign.clientWidth / 2; } else b.removeAttribute("aria-current"); });
    new Image().src = liste[(n + 1) % liste.length].dataset.full;
  }
  function agrandir(l, i, de) {
    liste = l; dela = de; ou = scrollY; vign.textContent = "";
    if (getComputedStyle(vign).display !== "none") l.forEach(function (s, k) {
      var b = document.createElement("button"), v = new Image(); b.type = "button"; b.setAttribute("aria-label", nom(s)); v.alt = ""; v.src = s.dataset.mini;
      b.appendChild(v); b.addEventListener("click", function () { montrer(k, k > n ? 1 : -1); }); vign.appendChild(b);
    });
    document.body.style.overflow = "hidden"; lb.showModal(); montrer(i);
    try { history.scrollRestoration = "manual"; history.pushState({ cfVue: 1 }, ""); retour = true; } catch (e) { retour = false; }
  }
  shots.forEach(function (s) { s.addEventListener("click", function () { var v = visibles(); agrandir(v, v.indexOf(s), s); }); });
  all("[data-z]").forEach(function (b) {
    b.addEventListener("click", function () { agrandir(shots, shots.findIndex(function (s) { return s.dataset.n === b.dataset.z; }), b); });
  });
  // l'entrée d'historique de la visionneuse ne doit jamais déplacer la page
  function replacer() { scrollTo({ top: ou, behavior: "instant" }); requestAnimationFrame(function () { scrollTo({ top: ou, behavior: "instant" }); try { history.scrollRestoration = "auto"; } catch (e) {} }); }
  var rendre = false;
  addEventListener("popstate", function () { if (lb.open) { retour = false; lb.close(); replacer(); } else if (rendre) { rendre = false; replacer(); } });
  lb.addEventListener("close", function () {
    document.body.style.overflow = "";
    if (retour) { retour = false; rendre = true; history.back(); }
    if (dela && dela.classList.contains("shot") && !liste[n].hidden) { centrer(visibles().indexOf(liste[n]), true); dela = liste[n]; }
    if (dela) dela.focus({ preventScroll: true });
  });
  $("lb-x").addEventListener("click", function () { lb.close(); });
  $("lb-p").addEventListener("click", function () { montrer(n - 1, -1); });
  $("lb-s").addEventListener("click", function () { montrer(n + 1, 1); });
  lb.addEventListener("click", function (e) { if (!e.target.closest("button, img, figcaption, .lb-v")) lb.close(); });
  lb.addEventListener("keydown", function (e) { if (e.key === "ArrowLeft") montrer(n - 1, -1); if (e.key === "ArrowRight") montrer(n + 1, 1); });
  // au doigt : l'image suit ; de côté pour changer, vers le bas pour fermer
  var x0 = null, y0 = 0, axe = "";
  lb.addEventListener("touchstart", function (e) { x0 = e.touches.length === 1 && !e.target.closest("button") ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; axe = ""; }, { passive: true });
  lb.addEventListener("touchmove", function (e) {
    if (x0 == null || e.touches.length > 1) { x0 = null; return; }
    var dx = e.touches[0].clientX - x0, dy = e.touches[0].clientY - y0;
    if (!axe && Math.hypot(dx, dy) > 8) axe = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    if (axe === "x") img.style.transform = "translateX(" + dx + "px)";
    if (axe === "y" && dy > 0) { img.style.transform = "translateY(" + dy + "px) scale(" + (1 - dy / 1600) + ")"; img.style.opacity = 1 - dy / 600; }
  }, { passive: true });
  lb.addEventListener("touchend", function (e) {
    if (x0 == null) return;
    var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (axe === "x" && Math.abs(dx) > 50) return montrer(n + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    if (axe === "y" && dy > 110) return lb.close();
    img.style.transform = ""; img.style.opacity = "";
  });

  /* ---- onglets (fonctions de l'appli, boîtiers) : flèches du clavier, liens internes, un seul panneau visible ---- */
  function onglets(liste, choisir) {
    liste.forEach(function (b, i) {
      b.addEventListener("click", function () { choisir(b); });
      b.addEventListener("keydown", function (e) {
        var d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
        e.preventDefault(); var n = liste[(i + d + liste.length) % liste.length]; n.focus(); choisir(n);
      });
    });
  }
  function actif(liste, b) { liste.forEach(function (x) { x.setAttribute("aria-selected", String(x === b)); x.tabIndex = x === b ? 0 : -1; }); }
  var ong = all(".onglets [role=tab]"), barre = document.querySelector(".onglets");
  function fonction(id, aller) {
    var b = ong.filter(function (x) { return x.dataset.pan === id; })[0]; if (!b) return;
    actif(ong, b); all(".pan").forEach(function (p) { p.classList.toggle("on", p.id === "pan-" + id); });
    barre.scrollTo({ left: b.offsetLeft - barre.offsetLeft - (barre.clientWidth - b.offsetWidth) / 2, behavior: calme.matches ? "auto" : "smooth" });
    if (aller) $("pan-" + id).scrollIntoView({ behavior: "instant", block: "start" });
  }
  onglets(ong, function (b) { fonction(b.dataset.pan, barre.getBoundingClientRect().top <= innerHeight * .2); });
  all(".pan-s [data-pan]").forEach(function (b) { b.addEventListener("click", function () { fonction(b.dataset.pan, true); }); });
  var cfgs = all(".cfg"), b3 = $("b3d");
  function boitier(n) {
    var b = cfgs.filter(function (x) { return x.dataset.cfg === String(n); })[0]; if (!b) return;
    actif(cfgs, b); all(".cfg-p").forEach(function (p) { p.classList.toggle("on", p.dataset.cfg === String(n)); });
    b3.dataset.cfg = n; b3.querySelector(".b3d-vue img").src = b.querySelector("img").src;
    if (window.B3D) window.B3D.choisir(+n);
  }
  onglets(cfgs, function (b) { boitier(b.dataset.cfg); });
  // un lien vers une fonction (#coach), un volet (#bluetooth) ou l'ancien #boitier ouvre le bon panneau
  function viser(h) {
    var id = decodeURIComponent(h || "").slice(1), e = id && $(id); if (!e) return false;
    if (id === "boitier") boitier(3); if (id === "bluetooth") boitier(2);
    if (e.tagName === "DETAILS") { e.open = true; return false; }
    var p = e.closest(".pan"); if (!p) return false;
    if (!p.classList.contains("on")) fonction(p.id.slice(4)); return p;
  }
  document.addEventListener("click", function (e) { var a = e.target.closest('a[href^="#"]'), p = a && viser(a.getAttribute("href")); if (p) { e.preventDefault(); p.scrollIntoView({ behavior: "instant", block: "start" }); try { history.replaceState(null, "", a.getAttribute("href")); } catch (x) {} } });
  // arrivée directe sur un lien : la page change de hauteur (onglet, volets, versions), on revient sur la bonne ligne
  var cible = location.hash && (viser(location.hash) || $(decodeURIComponent(location.hash).slice(1)));
  if (cible) { var caler = function () { cible.scrollIntoView({ behavior: "instant", block: "start" }); }; setTimeout(caler, 60); addEventListener("load", function () { setTimeout(caler, 250); }); }

  /* ---- schémas de câblage ---- */
  all("[data-cab]").forEach(function (b) { b.addEventListener("click", function () { var d = $("cab-" + b.dataset.cab); document.body.style.overflow = "hidden"; d.showModal(); d.scrollTop = 0; }); });
  all("dialog.cab").forEach(function (d) {
    d.addEventListener("click", function (e) { if (e.target === d || e.target.closest("[data-cab-x]")) d.close(); });
    d.addEventListener("close", function () { document.body.style.overflow = ""; });
  });

  /* ---- vue 3D : chargée quand on approche de la section ---- */
  if (b3 && "IntersectionObserver" in window) {
    var io3 = new IntersectionObserver(function (e) {
      if (!e[0].isIntersecting) return; io3.disconnect();
      var s = document.createElement("script"); s.src = (document.documentElement.dataset.base || "") + "assets/js/boitier3d.js?v=20261222c"; document.head.appendChild(s);
    }, { rootMargin: "600px 0px" });
    io3.observe(b3);
  }

  /* ---- mise en route ---- */
  langue(document.documentElement.dataset.l);   // choisie dans <head>, avant l'affichage
  // sur téléphone, les notes de version et les listes détaillées commencent repliées
  if (innerWidth <= 860) all("#versions .rel, .plus").forEach(function (d) { d.open = false; });
  matchMedia("(min-width: 861px)").addEventListener("change", function (e) { if (e.matches) all(".plus").forEach(function (d) { d.open = true; }); });
  suivre(); centrer(1, true); situer();
  // Anciens liens de la version anglaise (#en-chrono, #en-telecharger…) : toujours valables.
  var m = /^#en-([a-z]+)$/.exec(location.hash);
  if (m && $(m[1])) location.replace("#" + m[1]);
})();
