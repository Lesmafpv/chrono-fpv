// FPVGate C5MK - pont Android (WebView).
// Chargé avant le script du chronomètre. Remplace les API que la WebView n'a pas
// (WebUSB, synthèse vocale, wake lock, vibration, téléchargement) par des appels
// au code natif (objet `C5Native` exposé par MainActivity). La logique du
// chronomètre (c5-link, laps, graphique RSSI) reste celle de la page d'origine.
(function () {
  "use strict";
  var N = window.C5Native;
  if (!N) return;

  var pending = {};      // id -> {resolve, reject}
  var nextId = 1;
  function call(fn) {
    return new Promise(function (resolve, reject) {
      var id = nextId++;
      pending[id] = { resolve: resolve, reject: reject };
      try { fn(id); } catch (e) { delete pending[id]; reject(e); }
    });
  }
  function b64ToBytes(s) {
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function bytesToB64(u8) {
    var s = "";
    for (var i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function toU8(data) {
    if (data instanceof Uint8Array) return data;
    if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    return new Uint8Array(data);
  }
  function err(name, msg) { var e = new Error(msg); e.name = name; return e; }
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  // Rend la main au navigateur (une « tâche », pas une micro-tâche), comme le
  // vrai transferIn : sinon un flux continu de données fige l'affichage.
  var yieldChannel = new MessageChannel(), yieldQueue = [];
  yieldChannel.port1.onmessage = function () { var r = yieldQueue.shift(); if (r) r(); };
  function yieldTask() { return new Promise(function (r) { yieldQueue.push(r); yieldChannel.port2.postMessage(0); }); }

  // ---- faux USBDevice ---------------------------------------------------------
  function NativeUsbDevice(info) {
    this.vendorId = info.vendorId;
    this.productId = info.productId;
    this.productName = info.productName || "ESP32-C5";
    this.manufacturerName = info.manufacturerName || "Espressif";
    this.serialNumber = info.serialNumber || "";
    this.configuration = null;   // rempli par open()
    this.opened = false;
  }
  NativeUsbDevice.prototype.open = async function () {
    // Côté natif : openDevice, claim des interfaces CDC, SET_LINE_CODING
    // 115200 8N1, SET_CONTROL_LINE_STATE 0 (DTR/RTS bas), lecture en tâche de fond.
    var r = await call(function (id) { N.open(id); });
    this.configuration = r.configuration;
    this.opened = true;
  };
  NativeUsbDevice.prototype.selectConfiguration = async function () {};
  NativeUsbDevice.prototype.claimInterface = async function () {};     // déjà fait en natif
  NativeUsbDevice.prototype.releaseInterface = async function () {};
  NativeUsbDevice.prototype.controlTransferOut = async function () {    // déjà fait en natif
    return { status: "ok", bytesWritten: 0 };
  };
  NativeUsbDevice.prototype.transferIn = async function () {
    await yieldTask();
    for (;;) {
      var s = N.read();
      if (s === "!" || s === null || s === undefined) {
        this.opened = false;
        throw err("NetworkError", window.C5LANG === "en" ? "Receiver disconnected" : "Récepteur déconnecté");
      }
      if (s.length) {
        var u8 = b64ToBytes(s);
        return { status: "ok", data: new DataView(u8.buffer) };
      }
      await sleep(5);
    }
  };
  NativeUsbDevice.prototype.transferOut = async function (ep, data) {
    var n = N.write(bytesToB64(toU8(data)));
    if (n < 0) throw err("NetworkError", window.C5LANG === "en" ? "USB write failed" : "Écriture USB impossible");
    return { status: "ok", bytesWritten: n };
  };
  NativeUsbDevice.prototype.close = async function () {
    this.opened = false;
    N.close();
  };

  // ---- faux navigator.usb -------------------------------------------------------
  var usb = new EventTarget();
  usb.requestDevice = async function () {
    var info = await call(function (id) { N.requestDevice(id); });
    return new NativeUsbDevice(info);
  };
  usb.getDevices = async function () {
    var list = JSON.parse(N.getDevices() || "[]");
    return list.map(function (i) { return new NativeUsbDevice(i); });
  };
  try { Object.defineProperty(navigator, "usb", { value: usb, configurable: true }); } catch (e) {}

  // ---- appels venant du natif ---------------------------------------------------
  window.__c5native = {
    resolve: function (id, json) {
      var p = pending[id]; if (!p) return; delete pending[id];
      p.resolve(json ? JSON.parse(json) : undefined);
    },
    reject: function (id, name, msg) {
      var p = pending[id]; if (!p) return; delete pending[id];
      p.reject(err(name || "NotFoundError", msg || ""));
    },
    event: function (type, json) {
      var ev = new Event(type);
      if (json) ev.device = new NativeUsbDevice(JSON.parse(json));
      usb.dispatchEvent(ev);
    },
  };

  // ---- synthèse vocale (TextToSpeech Android) ----------------------------------
  function Utterance(text) { this.text = String(text == null ? "" : text); this.rate = 1; this.pitch = 1; this.lang = ""; }
  var synth = {
    speak: function (u) { N.speak(u.text, Number(u.rate) || 1, Number(u.pitch) || 1, u.lang || ""); },
    cancel: function () { N.ttsCancel(); },
    pause: function () {}, resume: function () {},
    getVoices: function () { return []; },
    addEventListener: function () {}, removeEventListener: function () {},
  };
  Object.defineProperty(synth, "pending", { get: function () { return N.ttsPending(); } });
  Object.defineProperty(synth, "speaking", { get: function () { return N.ttsSpeaking(); } });
  try { Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true }); } catch (e) {}
  try { Object.defineProperty(window, "SpeechSynthesisUtterance", { value: Utterance, configurable: true, writable: true }); } catch (e) {}

  // ---- écran allumé (Wake Lock) --------------------------------------------------
  var wakeLock = {
    request: async function () {
      N.keepScreenOn(true);
      var s = new EventTarget();
      s.type = "screen"; s.released = false;
      s.release = async function () { if (!s.released) { s.released = true; N.keepScreenOn(false); } };
      return s;
    },
  };
  try { Object.defineProperty(navigator, "wakeLock", { value: wakeLock, configurable: true }); } catch (e) {}

  // ---- vibration -------------------------------------------------------------------
  try {
    Object.defineProperty(navigator, "vibrate", {
      value: function (p) { if (Array.isArray(p) && p.length > 1 && N.vibratePattern) N.vibratePattern(p.join(",")); else N.vibrate(Array.isArray(p) ? (p[0] || 0) : (p || 0)); return true; },
      configurable: true,
    });
  } catch (e) {}

  // ---- export CSV (lien <a download> sur un blob) ------------------------------
  var origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute("download") && /^blob:/.test(this.href)) {
      var name = this.getAttribute("download") || "laps.csv";
      fetch(this.href).then(function (r) { return r.text(); })
        .then(function (t) { N.saveFile(name, t); })
        .catch(function (e) { console.error("export: " + e); });
      return;
    }
    return origClick.call(this);
  };

  // ---- mention de l'auteur et de la licence ------------------------------------
  document.addEventListener("DOMContentLoaded", function () {
    var f = document.querySelector("footer");
    if (!f) return;
    var p = document.createElement("div");
    p.className = "c5x-license";
    p.style.cssText = "margin-top:8px;font-size:12px;opacity:.75";
    p.innerHTML = 'FPVGate C5MK © Louis Hitchcock — licence ' +
      '<a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>. ' +
      'Appli Android non officielle (page d\'origine modifiée : USB natif), usage personnel non commercial. ' +
      '<a href="https://github.com/LouisHitchcock/FPVGateC5MK">Code source</a>.';
    f.appendChild(p);
  });
})();
