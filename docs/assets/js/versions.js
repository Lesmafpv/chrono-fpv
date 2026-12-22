/* Versions : lit les GitHub Releases (API publique, sans clé) et met la page à jour.
 * - bouton de téléchargement, numéro et taille : dernière release qui contient un APK ;
 * - actualités : une carte par release qui n'est pas déjà écrite dans index.html ;
 * - data-since="x" : l'étiquette devient « Disponible » quand la version x est publiée
 *   (ou prend la valeur de data-texte) ;
 * - data-until="x" : le bloc disparaît quand la version x est publiée ; data-des="x" : il apparaît à ce moment-là.
 * Si GitHub ne répond pas : copie des releases faite par la GitHub Action à chaque publication
 * (assets/data/releases.json), sinon les informations écrites dans index.html.
 * Les versions remplacées sans étiquette reçoivent « Remplacée par la … ». */
(function () {
  "use strict";
  var REPO = "Lesmafpv/chrono-fpv", API = "https://api.github.com/repos/" + REPO + "/releases?per_page=20";
  var DL = "https://github.com/" + REPO + "/releases/", CLE = "chrono-fpv-releases", DUREE = 15 * 60 * 1000;
  var releases = null;

  // Même règle d'ordre que l'appli (c5-update.js) : 1.0-beta < 1.0-beta2 < 1.0-rc1 < 1.0 < 1.1-beta
  function lire(s) {
    var m = /^v?(\d+(?:\.\d+){0,3})(?:[\s._-]*(alpha|beta|rc)[\s._-]*(\d*))?$/i.exec(String(s || "").trim().replace(/bêta/i, "beta"));
    if (!m) return null;
    var e = m[2] ? { alpha: 1, beta: 2, rc: 3 }[m[2].toLowerCase()] : 4;
    return { nums: m[1].split(".").map(Number), e: e, n: m[2] ? Number(m[3] || 1) : 0 };
  }
  function comparer(a, b) {
    var x = lire(a), y = lire(b);
    if (!x || !y) return (x ? 1 : 0) - (y ? 1 : 0);
    for (var i = 0; i < 4; i++) { var d = (x.nums[i] || 0) - (y.nums[i] || 0); if (d) return d; }
    return x.e - y.e || x.n - y.n;
  }
  function nom(tag, en) {
    var p = lire(tag); if (!p) return String(tag);
    return p.nums.join(".") + (p.e === 4 ? "" : "\u00a0" + { 1: "alpha", 2: en ? "beta" : "bêta", 3: "RC" }[p.e] + (p.n > 1 ? "\u00a0" + p.n : ""));
  }
  function apk(r) {
    return (r.assets || []).filter(function (a) { return /\.apk$/i.test(a.name) && String(a.url).indexOf(DL + "download/") === 0; })[0] || null;
  }

  function el(t, c, texte) { var e = document.createElement(t); if (c) e.className = c; if (texte != null) e.textContent = texte; return e; }
  // Markdown réduit (gras, italique, code) écrit avec textContent : aucun HTML venu de GitHub n'est interprété.
  function riche(e, s) {
    s.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").split(/(\*\*[^*]+\*\*)/).forEach(function (p) {
      if (/^\*\*/.test(p)) e.appendChild(el("b", "", p.slice(2, -2)));
      else e.appendChild(document.createTextNode(p.replace(/[*`]/g, "")));
    });
    return e;
  }
  // Notes : français d'abord, puis « --- », puis anglais (format des releases du projet).
  function notes(corps, en) {
    var parts = String(corps || "").replace(/\r/g, "").split(/\n-{3,}\s*\n/);
    var md = en && parts.length > 1 ? parts.slice(1).join("\n") : parts[0];
    var box = el("div", "rel-b"), col = null, ul = null;
    function colonne() { col = box.appendChild(el("div")); ul = null; }
    md.split("\n").forEach(function (l) {
      var t = l.trim(), h = /^(?:#{1,6}\s+(.+)|\*\*([^*]+)\*\*\s*:?)$/.exec(t), li = /^[-*]\s+(.+)$/.exec(t);
      if (!t) return;
      if (/^\*{1,2}(english|anglais)\*{1,2}\s*:?$/i.test(t)) return;   // ligne « *English* » qui sépare les langues
      if (h) { if (/^#\s/.test(t)) return; colonne(); col.appendChild(el("h4", "", (h[1] || h[2]).replace(/[*:]+$/, "").trim())); return; }
      if (!col) colonne();
      if (li) { if (!ul) ul = col.appendChild(el("ul")); ul.appendChild(riche(el("li"), li[1])); return; }
      if (ul && /^\s{2,}/.test(l)) { riche(ul.lastChild.appendChild(document.createTextNode(" ")).parentNode, t); return; }
      ul = null; col.appendChild(riche(el("p"), t));
    });
    return box;
  }

  function afficher() {
    if (!releases || !releases.length) return;
    var en = window.CF && CF.langue() === "en", log = document.getElementById("versions");
    var tri = releases.slice().sort(function (a, b) { return comparer(b.tag, a.tag); });
    var der = tri.filter(apk)[0];
    if (der) {
      var a = apk(der), mo = (a.size / 1e6).toFixed(1);
      document.querySelectorAll("[data-apk]").forEach(function (e) { e.href = a.url; });
      document.querySelectorAll("[data-ver]").forEach(function (e) { e.textContent = nom(der.tag, en); });
      document.querySelectorAll("[data-size]").forEach(function (e) { e.textContent = en ? mo + " MB" : mo.replace(".", ",") + " Mo"; });
      document.querySelectorAll("[data-since]").forEach(function (e) {
        if (comparer(der.tag, e.dataset.since) >= 0) {
          if (e.dataset.texte) e.textContent = e.dataset.texte;
          else { e.textContent = en ? "Available" : "Disponible"; e.className = "chip red"; }
        }
      });
      document.querySelectorAll("[data-des]").forEach(function (e) { e.hidden = comparer(der.tag, e.dataset.des) < 0; });
      document.querySelectorAll("[data-until]").forEach(function (e) { e.hidden = comparer(der.tag, e.dataset.until) >= 0; });
    }
    log.querySelectorAll("[data-auto]").forEach(function (e) { e.remove(); });
    log.querySelectorAll("[data-rempl]").forEach(function (e) { e.remove(); });
    var ecrites = [].map.call(log.querySelectorAll("[data-tag]"), function (e) { return e.dataset.tag; });
    tri.forEach(function (r) {
      if (ecrites.indexOf(r.tag) >= 0) return;
      var c = el("details", "rel"); c.dataset.auto = r.tag; c.open = !!der && r.tag === der.tag && innerWidth > 860;
      var h = c.appendChild(el("summary"));
      h.appendChild(el("h3", "", "Version " + nom(r.tag, en)));
      var d = new Date(r.date), t = h.appendChild(el("time", "", d.toLocaleDateString(en ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" })));
      t.dateTime = String(r.date).slice(0, 10);
      if (der && r.tag === der.tag) h.appendChild(el("span", "chip red", en ? "Available version" : "Version disponible"));
      c.appendChild(notes(r.body, en));
      var p = c.appendChild(el("p", "rel-l")), l = p.appendChild(el("a", "", en ? "Full notes on GitHub" : "Notes complètes sur GitHub"));
      l.href = DL + "tag/" + encodeURIComponent(r.tag);
      var place = [].filter.call(log.querySelectorAll("[data-tag]"), function (e) { return comparer(r.tag, e.dataset.tag) > 0; })[0];
      if (place) place.parentNode.insertBefore(c, place); else log.appendChild(c);
    });
    log.querySelectorAll("time[data-publie]").forEach(function (e) {   // date exacte de la release
      var r = tri.filter(function (x) { return x.tag === e.closest("[data-tag]").dataset.tag; })[0]; if (!r || !r.date) return;
      e.dateTime = String(r.date).slice(0, 10); e.textContent = new Date(r.date).toLocaleDateString(en ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" });
    });
    document.querySelectorAll("[data-cur]").forEach(function (e) { e.hidden = !!der && e.closest("[data-tag]").dataset.tag !== der.tag; });
    // « Remplacée par la bêta 4 » sur une version plus ancienne que la dernière, si elle n'a pas déjà son étiquette
    if (der) [].forEach.call(log.querySelectorAll("details"), function (c) {
      var tag = c.dataset.tag || c.dataset.auto;
      if (!tag || comparer(tag, der.tag) >= 0 || c.querySelector("summary .chip:not([data-cur])")) return;
      var suiv = tri.filter(function (r) { return comparer(r.tag, tag) > 0; }).pop();
      if (!suiv) return;
      var a = lire(tag), b = lire(suiv.tag), court = nom(suiv.tag, en);
      if (a && b && a.nums.join(".") === b.nums.join(".") && b.e < 4) court = court.replace(/^[\d.]+\u00a0/, "");
      var ch = el("span", "chip", (en ? "Replaced by " : "Remplacée par la ") + court);
      ch.dataset.rempl = "1";
      c.querySelector("summary").appendChild(ch);
    });
  }

  function recevoir(js) {
    releases = (Array.isArray(js) ? js : []).filter(function (r) { return r && !r.draft && lire(r.tag_name); }).map(function (r) {
      return { tag: r.tag_name, date: r.published_at, body: r.body, assets: (r.assets || []).map(function (a) { return { name: a.name, url: a.browser_download_url, size: a.size }; }) };
    });
    afficher();
  }
  document.addEventListener("cf-langue", afficher);
  var memo = null;
  try { memo = JSON.parse(sessionStorage.getItem(CLE)); } catch (e) {}
  if (memo && Date.now() - memo.t < DUREE) { releases = memo.r; afficher(); return; }
  fetch(API, { headers: { Accept: "application/vnd.github+json" } }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }).then(function (js) {
    recevoir(js);
    try { sessionStorage.setItem(CLE, JSON.stringify({ t: Date.now(), r: releases })); } catch (e) {}
  }).catch(function () {
    // GitHub injoignable : copie publiée avec le site par la GitHub Action, sinon la page telle qu'écrite
    fetch((document.documentElement.dataset.base || "") + "assets/data/releases.json").then(function (r) { if (!r.ok) throw r.status; return r.json(); }).then(recevoir).catch(function () {});
  });
})();
