/* Android app: « Mettre à jour un firmware » (écrit un .bin dans un ESP32 branché en USB).
   Le flashage est fait en natif (FirmwareFlasher.kt / EspRomFlasher.kt, protocole du chargeur ROM
   d'Espressif, comme esptool). Firmwares C5 et XIAO intégrés (assets/firmwares), ou fichier au choix. */
(function () {
  "use strict";
  var N = window.C5Native || null;
  function $(id) { return document.getElementById(id); }
  function L(fr, en) { return window.C5LANG === "en" ? en : fr; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function kb(n) { return Math.round(n / 1024) + L(" Ko", " KB"); }

  var st = { file: null, devs: [], dev: null, offset: "0x0", force: false, busy: false, prog: 0, logs: [], result: null, chip: "", armed: false };
  var root = null, devTimer = null, bundled = null;
  // API firmware FPVGate : versions officielles téléchargées à la demande (plus dans l'APK).
  var api = { state: "idle", index: null, offline: false, error: "", ver: null, sel: null, dl: null, preset: null };
  // La clé (celle de l'appli ou celle saisie) a été refusée par le serveur (401/403) : on montre le champ de saisie (AN-24).
  var keyBad = false;
  function builtinKey() { return !!(N && N.flashBuiltinKey && N.flashBuiltinKey()); }
  function keyFieldHtml() {
    return '<div style="display:flex;gap:8px;margin-top:8px"><input type="text" id="c5fKey" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + L("clé API", "API key") + '"><button id="c5fKeySave" style="flex:none">OK</button></div>' +
      '<a class="c5x-gh" style="margin-top:8px" href="https://fpvgate.xyz/firmware-api-key">' + L("Demander une clé (fpvgate.xyz) ↗", "Request a key (fpvgate.xyz) ↗") + "</a>";
  }
  var KEY_LS = "c5x.fwApiKey";
  function apiKey() { try { return localStorage.getItem(KEY_LS) || ""; } catch (e) { return ""; } }
  function pushKey() { try { if (N && N.flashSetApiKey) N.flashSetApiKey(apiKey()); } catch (e) {} }
  function hasKey() { return !!apiKey() || !!(N && N.flashBuiltinKey && N.flashBuiltinKey()); }
  var idxListeners = [];
  function apiFetch() {
    if (!N || !N.flashApiIndex) { api.state = "none"; return; }
    pushKey();
    api.state = "loading"; api.error = "";
    N.flashApiIndex();
  }
  function vcmp(a, b) {   // v1.10.0 > v1.9.2
    var x = String(a).replace(/^v/, "").split(/[.-]/), y = String(b).replace(/^v/, "").split(/[.-]/);
    for (var i = 0; i < Math.max(x.length, y.length); i++) { var d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0); if (d) return d; }
    return 0;
  }
  function apiVersions() { return api.index ? Object.keys(api.index.versions || {}).sort(function (a, b) { return vcmp(b, a); }) : []; }
  var BOARD_HINT = {
    c5zero: ["Récepteur Waveshare seul.", "Waveshare receiver on its own."],
    xiaoc5: ["XIAO C5 en récepteur fait maison ou premiers AIO (liaison D4/D5).", "DIY XIAO C5 receiver or early AIOs (D4/D5 link)."],
    c5mkaio: ["Carte FPVGate C5MK AIO standard (XIAO C5, liaison D6/D7).", "Standard FPVGate C5MK AIO board (XIAO C5, D6/D7 link)."],
  };
  function apiHtml() {
    if (api.state === "none") return "";
    var h = '<p style="margin:0 0 8px;color:var(--soft);font-weight:700">' + L("Officiels FPVGate C5MK", "Official FPVGate C5MK") + "</p>";
    if (api.state === "loading" && !api.index) return h + '<p class="muted">' + L("Recherche des versions sur fpvgate.xyz…", "Looking up versions on fpvgate.xyz…") + "</p>";
    if (!api.index) return h + '<div class="msg warn">' + L("Liste des firmwares indisponible : ", "Firmware list unavailable: ") + esc(api.error || "") +
      L(". Connecte le téléphone à Internet une première fois ; ensuite, les firmwares téléchargés restent utilisables hors ligne.", ". Connect the phone to the Internet once; after that, downloaded firmwares stay usable offline.") +
      '</div><button id="c5fApiRetry" style="width:100%;margin-top:8px">' + L("Réessayer", "Retry") + "</button>";
    var vs = apiVersions(), latest = api.index.latest;
    if (!api.ver || vs.indexOf(api.ver) < 0) api.ver = latest && vs.indexOf(latest) >= 0 ? latest : vs[0];
    if (api.offline) h += '<p class="muted" style="margin:0 0 8px">' + L("Hors ligne : seuls les firmwares déjà téléchargés peuvent être écrits.", "Offline: only firmwares already downloaded can be written.") + "</p>";
    if (vs.length > 1) h += '<div class="seg" id="c5fVers" style="margin-bottom:8px">' + vs.map(function (v) {
      return '<button data-v="' + esc(v) + '" class="' + (v === api.ver ? "on" : "") + '">' + esc(v) + (v === latest ? " ★" : "") + "</button>";
    }).join("") + "</div>";
    var boards = ((api.index.versions[api.ver] || {}).boards) || {};
    var order = ["c5zero", "xiaoc5", "c5mkaio"];
    var rank = function (k) { var i = order.indexOf(k); return i < 0 ? 99 : i; };
    var keys = Object.keys(boards).sort(function (a, b) { return rank(a) - rank(b); });
    var needKey = !hasKey();
    h += '<div style="display:grid;gap:8px">' + keys.map(function (k) {
      var b = boards[k], size = (b.parts || []).reduce(function (a, p) { return a + (p.size || 0); }, 0);
      var on = api.sel === api.ver + "/" + k && st.file && st.file.api;
      var dis = st.busy || (!b.cached && (api.offline || needKey));
      var tag = b.cached ? L("dans le téléphone ✓", "on the phone ✓") : api.offline ? L("non téléchargé", "not downloaded") : L("à télécharger · ", "to download · ") + kb(size);
      var hint = BOARD_HINT[k] ? L(BOARD_HINT[k][0], BOARD_HINT[k][1]) + " " : "";
      return '<button class="dev fwapi' + (on ? " on" : "") + '" data-v="' + esc(api.ver) + '" data-b="' + esc(k) + '"' + (dis ? " disabled" : "") + '><span class="dot"></span><span><b>' +
        esc(b.name || k) + "</b><small>" + esc(hint) + esc(api.ver) + (api.ver === latest ? L(" (dernière)", " (latest)") : "") + " · " + esc(tag) + "</small></span></button>";
    }).join("") + "</div>";
    if (api.dl) h += '<div class="bar" style="margin-top:8px"><i id="c5fDlBar" style="width:' + Math.round(api.dl.p * 100) + '%"></i></div><p class="muted" id="c5fDlTxt" style="margin-top:4px">' +
      L("Téléchargement ", "Downloading ") + esc(api.dl.file) + " · " + Math.round(api.dl.p * 100) + " %</p>";
    if (needKey) h += '<div class="msg warn" style="margin-top:8px">' + L("Clé API FPVGate requise pour télécharger un firmware officiel. Demande-la gratuitement sur fpvgate.xyz, puis colle-la ici.", "An FPVGate API key is needed to download an official firmware. Request one for free on fpvgate.xyz, then paste it here.") +
      keyFieldHtml() + "</div>";
    else if (keyBad) h += '<div class="msg warn" id="c5fKeyBad" style="margin-top:8px">' + L("Le serveur FPVGate a refusé la clé utilisée. Demande une clé gratuite, colle-la ici, puis relance le téléchargement. Les firmwares déjà dans le téléphone restent utilisables.",
      "The FPVGate server refused the key in use. Request a free key, paste it here, then start the download again. Firmwares already on the phone stay usable.") + keyFieldHtml() +
      (apiKey() && builtinKey() ? '<button id="c5fKeyApp" style="width:100%;margin-top:8px">' + L("Revenir à la clé de l'appli", "Back to the app's key") + "</button>" : "") + "</div>";
    h += '<p class="muted" style="margin-top:8px;font-size:13px">' + L("Téléchargés depuis l'API firmware FPVGate (© Louis Hitchcock, CC BY-NC-SA 4.0), vérifiés (SHA-256) avant l'écriture et gardés dans le téléphone pour flasher hors ligne. Les nouvelles versions apparaissent ici d'elles-mêmes.",
      "Downloaded from the FPVGate firmware API (© Louis Hitchcock, CC BY-NC-SA 4.0), checked (SHA-256) before writing and kept on the phone for offline flashing. New versions show up here on their own.") + "</p>";
    return h;
  }

  function loadBundledList() {
    if (bundled) return;
    try { bundled = JSON.parse(N && N.flashBundled ? N.flashBundled() : "[]") || []; } catch (e) { bundled = []; }
  }

  // Conseil (1.1.1) : avant d'installer, regarder si une version modifiée (« custom ») existe pour la
  // carte : elle ajoute souvent des fonctions absentes de la version officielle.
  function customTipHtml() {
    var mods = (bundled || []).filter(function (b) { return /modifi|modified/i.test(b.fr + " " + b.en); });
    return '<div class="msg" id="c5fCustomTip" style="margin:0 0 10px;font-size:14px;line-height:1.45;border-color:var(--accent)">' +
      "<b>" + L("Conseil : vérifiez s'il existe un firmware modifié (« custom ») pour votre carte.", "Tip: check whether a modified (“custom”) firmware exists for your board.") + "</b> " +
      L("Il comporte souvent des ajouts absents de la version officielle.", "It often adds features the official version doesn't have.") +
      (mods.length ? " " + L("Ici, « ", "Here, “") + esc(L(mods[0].fr, mods[0].en)) + L(" » ajoute la connexion Bluetooth par le boîtier 2 cartes. L'OSD dans les lunettes et le choix d'antenne sont déjà dans la version officielle depuis la 1.3.1.", "” adds the Bluetooth connection through the 2-board box. The OSD in the goggles and the antenna choice are already in the official version since 1.3.1.") : "") +
      "</div>";
  }

  function bundledHtml() {
    if (!bundled || !bundled.length) return "";
    return '<p style="margin:16px 0 8px;color:var(--soft);font-weight:700">' + L("Inclus dans l'appli", "Included in the app") + '</p><div style="display:grid;gap:8px">' + bundled.map(function (b) {
      var on = st.file && st.file.bundled && !st.file.api && st.file.name === b.file;
      return '<button class="dev fw' + (on ? " on" : "") + '" data-file="' + esc(b.file) + '"' + (st.busy ? " disabled" : "") + '><span class="dot"></span><span><b>' +
        esc(L(b.fr, b.en)) + "</b><small>" + esc(L(b.dfr, b.den)) + " · " + esc(b.version) + "</small></span></button>";
    }).join("") + "</div>";
  }

  var css = [
    "#c5xFlash{position:fixed;inset:0;z-index:60;background:var(--bg);color:var(--text);overflow:auto;-webkit-overflow-scrolling:touch}",
    "#c5xFlash .in{max-width:720px;margin:0 auto;padding:16px 16px 40px;display:grid;gap:16px}",
    "#c5xFlash .row{display:flex;align-items:center;gap:10px}",
    "#c5xFlash .dev{display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--panel2);color:var(--text);min-height:56px}",
    "#c5xFlash .dev.on{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent) inset}",
    "#c5xFlash .dev b{display:block}#c5xFlash .dev small{color:var(--muted)}",
    "#c5xFlash .dot{width:18px;height:18px;border-radius:50%;border:2px solid var(--line2);flex:none}#c5xFlash .dev.on .dot{border-color:var(--accent);background:radial-gradient(var(--accent) 45%,transparent 50%)}",
    "#c5xFlash .bar{height:14px;border-radius:7px;background:var(--panel2);overflow:hidden;border:1px solid var(--line)}",
    "#c5xFlash .bar i{display:block;height:100%;width:0;background:var(--accent);transition:width .2s}",
    "#c5xFlash .log{font-family:var(--mono);font-size:12px;color:var(--soft);white-space:pre-wrap;max-height:180px;overflow:auto;background:var(--panel2);border-radius:8px;padding:8px}",
    "#c5xFlash .msg{padding:12px;border-radius:10px;border:1px solid var(--line)}",
    "#c5xFlash .msg.ok{border-color:var(--ok);color:var(--ok)}#c5xFlash .msg.bad{border-color:var(--bad);color:var(--bad)}#c5xFlash .msg.warn{border-color:var(--warn);color:var(--warn)}",
    "#c5xFlash input[type=text]{font-family:var(--mono)}",
    ".c5x-gh{display:flex;align-items:center;justify-content:center;min-height:48px;padding:10px 14px;border:1px solid var(--accent-fill,var(--accent));border-radius:12px;color:var(--text);text-decoration:none;font-weight:600;text-align:center}",
    "#c5xFlash .kv{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;color:var(--soft);font-size:14px}#c5xFlash .kv b{color:var(--text);overflow-wrap:anywhere;font-weight:600}",
  ].join("\n");

  function parseOffset() {
    var t = String(st.offset || "0").trim().toLowerCase();
    var v = /^0x[0-9a-f]+$/.test(t) ? parseInt(t.slice(2), 16) : /^[0-9]+$/.test(t) ? parseInt(t, 10) : NaN;
    return isFinite(v) && v >= 0 && v < 0x4000000 ? v : NaN;
  }

  function kindLabel(k) {
    return k === "esp-usb" ? L("ESP32 en USB natif (C5, S3, C3…)", "ESP32 native USB (C5, S3, C3…)")
      : k === "uart" ? L("Puce USB-série (CP210x, CH340…)", "USB-serial chip (CP210x, CH340…)")
      : L("Carte Espressif", "Espressif board");
  }

  function refreshDevices() {
    if (!N || !N.flashDevices) { st.devs = []; return; }
    try { st.devs = JSON.parse(N.flashDevices()) || []; } catch (e) { st.devs = []; }
    if (st.dev != null && !st.devs.some(function (d) { return d.id === st.dev; })) st.dev = null;
    if (st.dev == null && st.devs.length === 1) st.dev = st.devs[0].id;
  }

  function fileHtml() {
    var f = st.file;
    if (!f) return '<p class="muted">' + L("Choisis un firmware de la liste, ou un autre fichier .bin copié dans le téléphone.", "Pick a firmware from the list, or another .bin file copied to the phone.") + "</p>";
    if (f.error) return '<div class="msg bad">' + esc(f.error) + "</div>";
    var off = parseOffset();
    var h = '<div class="kv"><span>' + L("Fichier", "File") + "</span><b>" + esc(f.name) + "</b>" +
      "<span>" + L("Taille", "Size") + "</span><b>" + kb(f.size) + "</b>" +
      "<span>" + L("Pour la puce", "For chip") + "</span><b>" + (f.chipName ? esc(f.chipName) : L("inconnue", "unknown")) + "</b>" +
      (f.flashMB ? "<span>" + L("Flash prévue", "Flash size") + "</span><b>" + f.flashMB + (window.C5LANG === "en" ? " MB" : " Mo") + "</b>" : "") +
      "<span>MD5</span><b style=\"font-family:var(--mono);font-size:12px\">" + esc(f.md5 || "") + "</b></div>";
    if (f.multi) {
      h += '<div class="msg ok" style="margin-top:10px">' + (f.api ? L("Paquet officiel, vérifié (SHA-256) : chaque fichier est écrit à son adresse. Les réglages enregistrés dans la carte sont gardés.", "Official package, checked (SHA-256): each file is written at its own address. Settings saved in the board are kept.")
        : L("Paquet en plusieurs fichiers : chaque fichier est écrit à son adresse. Les réglages enregistrés dans la carte sont gardés.", "Multi-file package: each file is written at its own address. Settings saved in the board are kept.")) +
        '<div class="kv" style="margin-top:6px">' + f.parts.map(function (p) { return "<span>" + esc(p.offset) + "</span><b>" + esc(p.name) + " · " + kb(p.size) + "</b>"; }).join("") + "</div></div>";
      return h;
    }
    if (off === 0 && f.complete) h += '<div class="msg ok" style="margin-top:10px">' + L("Image complète (bootloader + partitions + appli) : à écrire à l'adresse 0x0.", "Complete image (bootloader + partitions + app): write it at address 0x0.") + "</div>";
    else if (off === 0) h += '<div class="msg warn" style="margin-top:10px">' + L("Ce n'est pas une image complète. Écrite à 0x0, la carte ne démarrerait plus. Indique la bonne adresse (souvent 0x10000 ou 0x20000 pour une appli seule).", "This isn't a complete image. Written at 0x0 the board would no longer boot. Enter the right address (often 0x10000 or 0x20000 for an app alone).") + "</div>";
    if (f.complete) h += '<p class="muted" style="margin-top:8px">' + L("Une image complète efface aussi les réglages enregistrés dans la carte (ex. gain de la C5).", "A complete image also erases the settings saved in the board (e.g. the C5's gain).") + "</p>";
    return h;
  }

  function devHtml() {
    if (!st.devs.length) return '<p class="muted">' + L("Aucune carte détectée. Branche la carte en USB-C (câble OTG). Si elle n'apparaît pas : maintiens BOOT en la branchant.", "No board found. Plug the board in over USB-C (OTG cable). If it doesn't show: hold BOOT while plugging it in.") + "</p>";
    return '<div style="display:grid;gap:8px">' + st.devs.map(function (d) {
      return '<button class="dev' + (d.id === st.dev ? " on" : "") + '" data-id="' + d.id + '"' + (st.busy ? " disabled" : "") + '><span class="dot"></span><span><b>' + esc(d.name) + "</b><small>" +
        esc(kindLabel(d.kind)) + " · " + ("0000" + d.vid.toString(16)).slice(-4).toUpperCase() + ":" + ("0000" + d.pid.toString(16)).slice(-4).toUpperCase() + "</small></span></button>";
    }).join("") + "</div>";
  }

  // ── Mise à jour du pont XIAO (v9) par Bluetooth : bloc à part, rafraîchi seul ──
  var ota = { state: "", p: 0, msg: "", armed: "", target: "" };
  function otaInfo() {
    try { if (N && N.bleOtaInfo && N.getTransport && N.getTransport() === "ble") return JSON.parse(N.bleOtaInfo()); } catch (e) {}
    return null;
  }
  function otaBusy() { return ota.state === "begin" || ota.state === "send"; }
  function otaShown() { var oi = otaInfo(); return !!(oi && (oi.available || (oi.c5 && oi.c5.available))); }
  // Après la mise à jour du pont : la version annoncée par le boîtier une fois redémarré (la seule vraie preuve).
  var chk = null, chkT = null, CHK_MS = 45000;
  var FAST_BRIDGE = 13;   // premier pont qui supporte l'envoi rapide (même valeur que OtaLogic.FAST_BRIDGE)
  function bridgeNow() { try { return window.C5X && C5X.bridgeInfo ? C5X.bridgeInfo() : null; } catch (e) { return null; } }
  function chkStart(want) {
    chk = want ? { want: want, at: Date.now(), state: "wait", v: 0 } : null; clearInterval(chkT); if (!chk) return;
    chkT = setInterval(function () {
      var i = bridgeNow();
      if (i && i.at > chk.at + 4000) { chk.v = i.v; chk.part = i.part || ""; chk.state = i.v >= chk.want ? "ok" : "old"; }   // il redémarre 2,5 s après la fin
      else if (Date.now() - chk.at > CHK_MS) chk.state = "mute";
      else return;
      clearInterval(chkT); refreshOta();
    }, 500);
  }
  function chkHtml() {
    if (chk.state === "ok") return '<div class="msg ok" style="margin-top:10px">' + L("Mise à jour réussie : le boîtier a redémarré avec le pont v" + chk.v + ".", "Update successful: the box restarted with bridge v" + chk.v + ".") + "</div>";
    if (chk.state === "old") return '<div class="msg bad" style="margin-top:10px">' + L("Le boîtier a redémarré avec l'ancien pont (v" + chk.v + ") au lieu de la v" + chk.want + ". Recommence une fois ; si cela se reproduit, installe-le par USB.", "The box restarted with the old bridge (v" + chk.v + ") instead of v" + chk.want + ". Try once more; if it happens again, install it over USB.") + "</div>";
    if (chk.state === "mute") return '<div class="msg warn" style="margin-top:10px">' + L("Firmware envoyé et vérifié, mais le boîtier ne s'est pas encore reconnecté : sa version n'a pas pu être contrôlée. Reconnecte-le, elle s'affichera ici.", "Firmware sent and verified, but the box hasn't reconnected yet: its version couldn't be checked. Reconnect it and it will show here.") + "</div>";
    return '<div class="msg ok" style="margin-top:10px">' + L("Firmware envoyé. Le boîtier redémarre et se reconnecte tout seul : je vérifie sa version…", "Firmware sent. The box restarts and reconnects by itself: checking its version…") + "</div>";
  }
  function otaBtn(id, label, confirmLabel, on, enabled) {
    return '<button class="primary big" id="' + id + '" style="width:100%;margin-top:8px"' + (enabled ? "" : " disabled") + ">" + (on && enabled ? confirmLabel : label) + "</button>";
  }
  function otaHtml() {
    var oi = otaInfo(); if (!oi || !(oi.available || (oi.c5 && oi.c5.available))) return "";
    var pct = Math.round(ota.p * 100), isC5 = ota.target === "c5", h = "<h2>" + L("Mise à jour en Bluetooth", "Update over Bluetooth") + "</h2>";
    h += '<p class="muted" style="margin:0 0 8px">' + L(
      "Met à jour un firmware sans câble USB, par le boîtier XIAO. Si l'envoi échoue ou si la liaison coupe, la carte garde son firmware actuel. Le pont XIAO doit être en v9 ou plus récent (à installer une fois par USB, plus haut) ; la C5 doit avoir le firmware 1.3.1 ou plus récent.",
      "Updates a firmware without a USB cable, through the XIAO box. If the transfer fails or the link drops, the board keeps its current firmware. The XIAO bridge must be v9 or newer (install it once over USB, above); the C5 must run firmware 1.3.1 or newer.") + "</p>";
    var br = bridgeNow();
    if (oi.available && oi.bridge) h += '<div class="kv" style="margin:0 0 8px"><span>' + L("Pont XIAO installé", "Installed XIAO bridge") + "</span><b>" + (br && br.v ? "v" + br.v : "–") + "</b><span>" + L("Dans l'appli", "In the app") + "</span><b>v" + oi.bridge + "</b></div>";
    if (br && br.v && br.v < FAST_BRIDGE) h += '<p class="c5x-betanote" id="c5fOtaOld" style="margin:0 0 8px">' + L("Le pont v" + br.v + " ne supporte que l'envoi lent : compte 5 à 6 minutes, l'appli ouverte et le téléphone tout près. Par USB c'est plus rapide. À partir du pont v" + FAST_BRIDGE + ", les mises à jour par Bluetooth sont rapides.", "Bridge v" + br.v + " only supports the slow transfer: allow 5 to 6 minutes, with the app open and the phone very close. USB is faster. From bridge v" + FAST_BRIDGE + " on, Bluetooth updates are fast.") + "</p>";
    if (otaBusy()) {
      h += '<p style="margin:0 0 6px;font-weight:600">' + (isC5 ? L("C5 : envoi du firmware", "C5: sending the firmware") : L("Pont XIAO : envoi du firmware", "XIAO bridge: sending the firmware")) + "</p>" +
        '<div class="bar"><i id="c5fOtaBar" style="width:' + pct + '%"></i></div><p class="row" style="margin-top:6px"><span id="c5fOtaPct" style="flex:1">' +
        (ota.state === "begin" ? L("Contact avec la carte…", "Contacting the board…") : pct + " %") + "</span></p>" +
        '<button id="c5fOtaCancel" style="width:100%">' + L("Annuler", "Cancel") + "</button>" +
        '<p class="muted" style="margin-top:8px">' + L("Garde l'appli ouverte et le téléphone près du boîtier.", "Keep the app open and the phone close to the box.") + "</p>";
    } else {
      if (!oi.connected) h += '<p class="muted">' + L("Connecte d'abord le boîtier en Bluetooth (écran Chrono).", "Connect the box over Bluetooth first (Timer screen).") + "</p>";
      else if (ota.armed === "xiao") h += '<p style="color:var(--soft);margin:0 0 4px">' + L("Envoyer le firmware du pont XIAO (" + oi.sizeKb + " Ko) au boîtier ?", "Send the XIAO bridge firmware (" + oi.sizeKb + " KB) to the box?") + "</p>";
      else if (ota.armed === "c5" && oi.c5) h += '<p style="color:var(--soft);margin:0 0 4px">' + L("Envoyer le firmware C5 " + oi.c5.version + " (" + oi.c5.sizeKb + " Ko) à la C5 par la XIAO ? Garde l'alimentation branchée pendant tout l'envoi.", "Send the C5 firmware " + oi.c5.version + " (" + oi.c5.sizeKb + " KB) to the C5 through the XIAO? Keep power connected during the whole transfer.") + "</p>";
      if (oi.available) h += otaBtn("c5fOtaGo", L("Mettre à jour le pont XIAO", "Update the XIAO bridge") + (oi.bridge ? " (v" + oi.bridge + ")" : ""), L("Confirmer et envoyer", "Confirm and send"), ota.armed === "xiao", oi.connected);
      if (oi.c5 && oi.c5.available) h += otaBtn("c5fOtaGoC5", L("Mettre à jour la C5 (" + oi.c5.version + ")", "Update the C5 (" + oi.c5.version + ")"), L("Confirmer et envoyer à la C5", "Confirm and send to the C5"), ota.armed === "c5", oi.connected);
    }
    if (ota.state === "done" && !isC5 && chk) h += chkHtml();
    else if (ota.state === "done") h += '<div class="msg ok" style="margin-top:10px">' + (isC5
      ? L("Firmware envoyé, vérifié et validé par la C5, qui a redémarré dessus. La liaison se rouvre toute seule dans quelques secondes.", "Firmware sent, verified and confirmed by the C5, which restarted on it. The link reopens by itself in a few seconds.")
      : L("Firmware envoyé et vérifié. Le boîtier redémarre et se reconnecte tout seul dans quelques secondes.", "Firmware sent and verified. The box restarts and reconnects by itself in a few seconds.")) + "</div>";
    if (ota.state === "error") h += '<div class="msg bad" style="margin-top:10px">' + esc(ota.msg) + "</div>";
    return h;
  }
  function otaGo(target, id) {
    var b = $(id); if (!b) return;
    b.onclick = function () {
      if (ota.armed !== target) { ota.armed = target; ota.state = ""; refreshOta(); return; }
      chkStart(0); ota.armed = ""; ota.target = target; ota.state = "begin"; ota.p = 0; ota.msg = "";
      try { N.keepScreenOn(true); } catch (e) {}
      refreshOta();
      var b = bridgeNow(), v = b && b.v ? b.v : 0; ota.slow = v < FAST_BRIDGE;
      if (N.bleOtaStartFor) N.bleOtaStartFor(target, v); else N.bleOtaStart(target);
    };
  }
  function otaBind() {
    otaGo("xiao", "c5fOtaGo"); otaGo("c5", "c5fOtaGoC5");
    var c = $("c5fOtaCancel");
    if (c) c.onclick = function () { if (N && N.bleOtaCancel) N.bleOtaCancel(); };
  }
  function refreshOta() { var el = $("c5fOta"); if (!el) return; el.innerHTML = otaHtml(); otaBind(); }
  function onOta(json) {
    var e; try { e = JSON.parse(json); } catch (x) { return; }
    ota.state = e.state; ota.p = e.p || 0; ota.msg = e.msg || "";
    if (e.state === "done" || e.state === "error") { ota.armed = ""; try { N.keepScreenOn(false); } catch (x) {} }
    if (e.state === "done" && ota.target !== "c5") { var oi = otaInfo(); chkStart(oi && oi.bridge); }
    if (e.state === "send" && $("c5fOtaBar")) {   // progression : sans tout redessiner
      $("c5fOtaBar").style.width = Math.round(ota.p * 100) + "%"; $("c5fOtaPct").textContent = Math.round(ota.p * 100) + " %"; return;
    }
    refreshOta();
  }

  function render() {
    if (!root) return;
    var off = parseOffset();
    var canGo = !st.busy && st.file && !st.file.error && st.dev != null && !isNaN(off) && (off !== 0 || st.file.complete || st.force);
    var res = st.result;
    root.innerHTML = '<div class="in">' +
      '<div class="c5x-top"><button class="ghost" id="c5fBack" aria-label="' + L("Retour", "Back") + '">←</button><h1>' + L("Mettre à jour un firmware", "Update a firmware") + "</h1></div>" +
      '<div class="card c5x-opts"><div><h2>' + L("1. Firmware", "1. Firmware") + '</h2>' + customTipHtml() + '<div id="c5fFws">' + apiHtml() + bundledHtml() + "</div>" +
      '<button id="c5fPick" style="width:100%;margin-top:8px' + (st.file && !st.file.error && !st.file.bundled ? ";border-color:var(--accent)" : "") + '"' + (st.busy ? " disabled" : "") + ">" +
      (st.file && !st.file.error && !st.file.bundled ? L("Fichier choisi ✓ — en choisir un autre…", "File chosen ✓ — choose another…") : L("Autre fichier .bin…", "Other .bin file…")) + "</button>" +
      '<div style="margin-top:12px">' + fileHtml() + "</div>" +
      (bundled && bundled.length ? '<p class="muted" style="margin-top:8px;font-size:13px">' + L("Inclus dans l'appli : C5 modifié = FPVGate C5MK © Louis Hitchcock (CC BY-NC-SA 4.0), modifié ; pont XIAO = elrs-netpack (GPL-3.0, modifié), code source sur GitHub (Lesmafpv/chrono-fpv, dossier sources).", "Included in the app: modified C5 = FPVGate C5MK © Louis Hitchcock (CC BY-NC-SA 4.0), modified; XIAO bridge = elrs-netpack (GPL-3.0, modified), source code on GitHub (Lesmafpv/chrono-fpv, sources folder).") + "</p>" +
        '<a class="c5x-gh" href="https://github.com/LouisHitchcock/FPVGateC5MK">' + L("Page GitHub de Louis Hitchcock (FPVGate C5MK) ↗", "Louis Hitchcock's GitHub page (FPVGate C5MK) ↗") + "</a>" +
        "" : "") +
      "</div>" +
      '<div><h2>' + L("2. Carte", "2. Board") + '</h2><div id="c5fDevs">' + devHtml() + "</div>" +
      '<p class="muted" style="margin-top:8px">' + L("Une carte à la fois. Pour la XIAO du boîtier : débranche la C5 du téléphone, puis branche la XIAO seule. La C5 se met à jour directement à sa place habituelle.", "One board at a time. For the box's XIAO: unplug the C5 from the phone, then plug in the XIAO alone. The C5 updates right where it usually is.") + "</p></div>" +
      '<div><h2>' + L("3. Écrire", "3. Write") + "</h2>" +
      (st.file && st.file.multi ? "" : '<label style="display:block;color:var(--soft)">' + L("Adresse dans la flash", "Flash address") + '<input type="text" id="c5fOff" value="' + esc(st.offset) + '" autocomplete="off" autocapitalize="off" spellcheck="false" style="margin-top:6px"' + (st.busy ? " disabled" : "") + "></label>") +
      (isNaN(off) ? '<p style="color:var(--bad)">' + L("Adresse invalide (ex. 0x0 ou 0x10000).", "Invalid address (e.g. 0x0 or 0x10000).") + "</p>" : "") +
      (st.file && !st.file.complete && !st.file.multi ? '<label class="check"><input type="checkbox" id="c5fForce"' + (st.force ? " checked" : "") + (st.busy ? " disabled" : "") + ">" + L("Je sais ce que je fais (fichier non complet)", "I know what I'm doing (not a complete file)") + "</label>" : "") +
      (st.busy
        ? '<div class="bar" style="margin-top:12px"><i id="c5fBar" style="width:' + Math.round(st.prog * 100) + '%"></i></div><p class="row" style="margin-top:6px"><span id="c5fPct" style="flex:1">' + Math.round(st.prog * 100) + ' %</span></p>' +
          '<button id="c5fCancel" style="width:100%">' + L("Annuler", "Cancel") + "</button>" +
          '<p class="muted" style="margin-top:8px">' + L("Ne débranche pas la carte et laisse l'appli ouverte.", "Don't unplug the board and keep the app open.") + "</p>"
        : (st.armed && canGo ? '<p style="margin-top:12px;color:var(--soft)">' + esc(confirmText()) + "</p>" : "") +
          '<button class="primary big" id="c5fGo" style="width:100%;margin-top:12px"' + (canGo ? "" : " disabled") + ">" +
          (st.armed && canGo ? L("Confirmer et écrire", "Confirm and write") : L("Écrire le firmware", "Write firmware")) + "</button>") +
      (res ? '<div class="msg ' + (res.ok ? "ok" : "bad") + '" style="margin-top:12px">' + esc(res.text) + "</div>" : "") +
      (st.logs.length ? '<div class="log" id="c5fLog" style="margin-top:12px">' + esc(st.logs.join("\n")) + "</div>" : "") +
      "</div></div>" +
      (otaShown() ? '<div class="card c5x-opts" id="c5fOta">' + otaHtml() + "</div>" : "") +
      '<p class="muted">' + L("Même méthode qu'esptool (chargeur intégré à la puce, sans stub), avec vérification MD5 à la fin. Si ça échoue, la carte reste en mode téléchargement : rebranche-la et recommence.", "Same method as esptool (the chip's built-in loader, no stub), with an MD5 check at the end. If it fails, the board stays in download mode: replug it and try again.") + "</p>" +
      "</div>";
    $("c5fBack").onclick = close;
    otaBind();
    $("c5fPick").onclick = function () { if (N && N.flashPickFile) N.flashPickFile(); };
    $("c5fFws").onclick = function (e) {
      if (st.busy) return;
      var a = e.target.closest("button.fwapi");
      if (a) { api.sel = a.dataset.v + "/" + a.dataset.b; if (N && N.flashApiLoad) { pushKey(); N.flashApiLoad(a.dataset.v, a.dataset.b); } return; }
      var v = e.target.closest("#c5fVers button");
      if (v) { api.ver = v.dataset.v; render(); return; }
      if (e.target.closest("#c5fApiRetry")) { apiFetch(); render(); return; }
      if (e.target.closest("#c5fKeySave")) {
        var k = ($("c5fKey").value || "").trim();
        if (k) { try { localStorage.setItem(KEY_LS, k); } catch (x) {} keyBad = false; st.file = null; pushKey(); if (window.C5X && C5X.keyChanged) C5X.keyChanged(); render(); }
        return;
      }
      if (e.target.closest("#c5fKeyApp")) { try { localStorage.removeItem(KEY_LS); } catch (x) {} keyBad = false; st.file = null; pushKey(); if (window.C5X && C5X.keyChanged) C5X.keyChanged(); render(); return; }
      var b = e.target.closest("button.fw"); if (!b) return; if (N && N.flashLoadBundled) N.flashLoadBundled(b.dataset.file);
    };
    $("c5fDevs").onclick = function (e) { var b = e.target.closest("button.dev"); if (!b || st.busy) return; st.dev = Number(b.dataset.id); st.armed = false; render(); };
    if ($("c5fOff")) $("c5fOff").onchange = function () {
      if (this.value === st.offset) return;
      st.offset = this.value; st.result = null; st.armed = false; refreshFileInfo();
      setTimeout(render, 0);   // pas pendant le « blur » de ce champ
    };
    if ($("c5fForce")) $("c5fForce").onchange = function () { st.force = this.checked; st.armed = false; render(); };
    if ($("c5fGo")) $("c5fGo").onclick = start;
    if ($("c5fCancel")) $("c5fCancel").onclick = function () { if (N && N.flashCancel) N.flashCancel(); };
    var lg = $("c5fLog"); if (lg) lg.scrollTop = lg.scrollHeight;
  }

  function refreshFileInfo() {
    if (!st.file || st.file.error || !N || !N.flashFileInfo) return;
    var off = parseOffset(); if (isNaN(off)) return;
    try { var f = JSON.parse(N.flashFileInfo(off)); if (!f.error) st.file = f; } catch (e) {}
  }

  function confirmText() {
    var d = st.devs.filter(function (x) { return x.id === st.dev; })[0];
    var at = st.file.multi ? "" : L(" à l'adresse ", " at address ") + st.offset;
    return L("Écrire « " + st.file.name + " »" + (st.file.chipName ? " (" + st.file.chipName + ")" : "") + " dans " + (d ? d.name : "la carte") + at + " ?",
      "Write “" + st.file.name + "”" + (st.file.chipName ? " (" + st.file.chipName + ")" : "") + " to " + (d ? d.name : "the board") + at + "?");
  }

  function start() {
    var off = parseOffset();
    if (st.busy || isNaN(off) || st.dev == null || !st.file) return;
    if (!st.armed) { st.armed = true; render(); return; }   // 2e appui = confirmation
    st.armed = false;
    st.busy = true; st.prog = 0; st.logs = []; st.result = null; st.chip = "";
    try { N.keepScreenOn(true); } catch (e) {}
    render();
    N.flashStart(st.dev, off, !!st.force);
  }

  // Événements du natif
  function onEvent(json) {
    var e; try { e = JSON.parse(json); } catch (x) { return; }
    if (e.t === "api") {
      if (e.ok) { api.index = e.index; api.offline = !!e.offline; api.state = "ok"; idxListeners.forEach(function (f) { try { f(api.index, api.offline); } catch (x) {} }); }
      else if (api.index) { api.offline = true; api.state = "ok"; }   // garde la liste déjà reçue
      else { api.state = "error"; api.error = e.error || ""; }
      if (api.preset && api.index) {   // lien « flasheur C5 » : dernière version pour la carte demandée
        var pv = api.index.latest, pb = (((api.index.versions || {})[pv] || {}).boards || {})[api.preset];
        if (pb && (pb.cached || (!api.offline && hasKey())) && !st.busy && (!st.file || st.file.error)) { api.ver = pv; api.sel = pv + "/" + api.preset; pushKey(); N.flashApiLoad(pv, api.preset); }
        api.preset = null;
      }
      if (root) render(); return;
    }
    if (e.t === "dl") {
      api.dl = { file: e.file, p: e.p };
      var db = $("c5fDlBar"), dt = $("c5fDlTxt");
      if (db && dt) { db.style.width = Math.round(e.p * 100) + "%"; dt.textContent = L("Téléchargement ", "Downloading ") + e.file + " · " + Math.round(e.p * 100) + " %"; }
      else render();
      return;
    }
    if (e.t === "file") {
      if (e.cancel) return;
      api.dl = null;
      if (e.api && api.index) {   // le paquet est maintenant dans le téléphone
        var sp = (api.sel || "").split("/"), bb = (((api.index.versions || {})[sp[0]] || {}).boards || {})[sp[1]];
        if (bb) bb.cached = true;
      }
      if (e.error) api.sel = null;
      var refused = !!e.error && /\((401|403)\)/.test(e.error);
      if (refused) keyBad = true; else if (e.api && !e.error) keyBad = false;
      st.file = refused ? { error: L("Téléchargement refusé : ", "Download refused: ") + e.error } : e.error ? { error: L("Fichier illisible : ", "Can't read file: ") + e.error } : e;
      st.force = false; st.result = null; st.armed = false;
      if (!e.error) { st.offset = "0x0"; refreshFileInfo(); }
      render(); return;
    }
    if (e.t === "log") { st.logs.push(e.m); if (st.logs.length > 60) st.logs.shift(); var lg = $("c5fLog"); if (lg) { lg.textContent = st.logs.join("\n"); lg.scrollTop = lg.scrollHeight; } else render(); return; }
    if (e.t === "chip") { st.chip = e.name; return; }
    if (e.t === "progress") {
      st.prog = e.p; var b = $("c5fBar"), p = $("c5fPct");
      if (b) b.style.width = Math.round(e.p * 100) + "%";
      if (p) p.textContent = Math.round(e.p * 100) + " %";
      return;
    }
    if (e.t === "done") {
      st.result = { ok: true, text: L("Terminé : firmware écrit et vérifié sur " + e.chipName + " en " + e.secs + " s. La carte redémarre.", "Done: firmware written and verified on " + e.chipName + " in " + e.secs + " s. The board is restarting.") };
      try { N.vibrate(200); } catch (x) {}
      return;
    }
    if (e.t === "error") {
      var m = e.m === "annulé avant écriture" ? L("Annulé. Rien n'a été écrit : la carte garde son firmware.", "Cancelled. Nothing was written: the board keeps its firmware.")
        : e.m === "annulé" ? L("Annulé. La carte n'a reçu qu'une partie du firmware : recommence avant de l'utiliser.", "Cancelled. The board only got part of the firmware: write it again before using it.") : L("Échec : ", "Failed: ") + e.m;
      st.result = { ok: false, text: m };
      if (!st.busy) render();
      return;
    }
    if (e.t === "idle") {
      st.busy = false;
      try { N.keepScreenOn(false); } catch (x) {}
      refreshDevices(); render();
    }
  }

  function open(opts) {
    try {   // jamais par-dessus un chrono en cours : un appui sur « MàJ » pouvait mener à écrire le récepteur en vol (AN-25)
      var hk = window.C5X && C5X.hooksRef ? C5X.hooksRef() : null;
      if (hk && hk.isRunning && hk.isRunning()) { C5X.toast(L("Session en cours : termine-la avant de mettre à jour un firmware.", "Session running: end it before updating a firmware."), 3500); return; }
    } catch (e) {}
    if (!root) {
      var s = document.createElement("style"); s.textContent = css; document.head.appendChild(s);
      root = document.createElement("section"); root.id = "c5xFlash"; root.hidden = true;
      document.body.appendChild(root);
    }
    if (N && N.flashBusy) st.busy = !!N.flashBusy();
    loadBundledList();
    refreshDevices();
    // Ouvert depuis un lien « flasheur C5 » : dernière version officielle pour la carte demandée.
    api.preset = opts && opts.board ? opts.board : null;
    if (opts && opts.preset && !st.busy && (!st.file || st.file.error) && N && N.flashLoadBundled &&
        bundled && bundled.some(function (b) { return b.file === opts.preset; })) N.flashLoadBundled(opts.preset);
    apiFetch();   // à chaque ouverture : nouvelles versions éventuelles (sinon la liste gardée hors ligne)
    root.hidden = false;
    render();
    clearInterval(devTimer);
    devTimer = setInterval(function () {   // cartes branchées / débranchées
      if (!root || root.hidden) { clearInterval(devTimer); return; }
      if (st.busy) return;
      var before = JSON.stringify(st.devs.map(function (d) { return d.id; })) + st.dev;
      refreshDevices();
      if (JSON.stringify(st.devs.map(function (d) { return d.id; })) + st.dev !== before) render();
    }, 1500);
  }

  function close() {
    if (otaBusy()) return;   // envoi Bluetooth en cours : « Annuler » d'abord
    if (st.busy) { st.result = { ok: false, text: L("Écriture en cours : attends la fin ou appuie sur « Annuler ».", "Writing in progress: wait for it to finish or tap “Cancel”.") }; render(); return; }
    st.armed = false;
    if (root) root.hidden = true;
    clearInterval(devTimer);
  }

  // Les liens vers le flasheur web (fpvgate.xyz/c5.html#flasher) ouvrent le flasheur intégré :
  // Chrome sur Android ne peut pas ouvrir le port USB d'un ESP32.
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || !/fpvgate\.xyz\/c5\.html#flasher/.test(a.getAttribute("href") || "")) return;
    if (!N || !N.flashDevices) return;   // hors de l'appli : lien normal
    e.preventDefault(); e.stopPropagation();
    open({ board: "c5zero" });
  }, true);

  window.C5Flash = {
    open: open, close: close,
    isOpen: function () { return !!root && !root.hidden; },
    apiKey: apiKey,
    setApiKey: function (k) { try { if (k) localStorage.setItem(KEY_LS, k.trim()); else localStorage.removeItem(KEY_LS); } catch (e) {} pushKey(); },
    hasKey: hasKey,
    // Dernière version officielle, pour le bandeau « firmware à jour » (c5-extras.js).
    refreshIndex: function () { if (!st.busy) apiFetch(); },
    onIndex: function (f) { idxListeners.push(f); if (api.index) f(api.index, api.offline); },
    vcmp: vcmp,
    _ev: onEvent,
    _ota: onOta,
  };
})();
