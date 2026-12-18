/* Chrono FPV (appli Android non officielle pour FPVGate C5MK) — horloge du récepteur C5.
 *
 * Les temps de tour reposent sur l'horloge du C5 (compteur 32 bits en microsecondes, horodatage
 * de chaque mesure) : ils ne dépendent ni de la latence USB / Bluetooth ni du téléphone. Ce module
 * transforme ce compteur en une horloge logique continue, en secondes, et repère :
 *   - le débordement naturel (toutes les 71,58 min) : l'horloge continue sans saut ;
 *   - un redémarrage du C5 (ou un autre C5) : l'horloge recule, ou avance beaucoup plus que le
 *     temps réellement écoulé sur le téléphone. Une NOUVELLE RÉFÉRENCE (époque) commence, et
 *     l'événement est signalé : un tour à cheval sur deux références n'a pas de temps fiable ;
 *   - une coupure de liaison (USB / Bluetooth) : si le C5 n'a pas redémarré, son horloge a avancé
 *     d'à peu près le temps écoulé sur le téléphone : même référence, rien n'est perdu.
 * Les petits reculs (quelques ms, mesures allégées par le pont Bluetooth, plusieurs pilotes par
 * mesure) ne changent pas la référence.
 *
 * Le temps logique ne recule jamais. Après un redémarrage, il reprend à « dernier temps + temps
 * écoulé sur le téléphone » (estimation, uniquement pour l'affichage et la durée de course) ; aucun
 * temps de tour n'est calculé à travers un redémarrage (voir Session.clockReset dans timer.html).
 * Tests : src/test/js/clock.test.mjs. Licence du projet : CC BY-NC-SA 4.0.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.C5Clock = factory();
})(this, function () {
  "use strict";

  var WRAP = 4294967296;   // 2^32 µs
  var TOL_S = 3;           // écart toléré entre l'horloge du C5 et le temps écoulé sur le téléphone
  var JITTER_S = 1;        // petit recul accepté sans changer de référence

  function Clock(opts) {
    opts = opts || {};
    this.tolS = opts.tolS || TOL_S;
    this.jitterS = opts.jitterS || JITTER_S;
    this.epoch = 0;          // nombre de références (0 = la première)
    this.resets = 0;         // redémarrages détectés
    this.wraps = 0;
    this.prevUs = -1;        // dernier compteur pris comme référence
    this.prevPerf = 0;       // ms, temps du téléphone à cette mesure
    this.shiftS = 0;         // décalage de la référence en cours (s)
    this.lastT = null;       // dernier temps logique rendu (s)
    this.strict = false;     // juste après une reconnexion : vérifier aussi un C5 « en retard »
  }

  // Reconnexion au récepteur (USB rouvert, Bluetooth reconnecté) : rien n'est oublié, mais la
  // mesure suivante doit être cohérente avec le temps écoulé, dans les deux sens.
  Clock.prototype.reopen = function () { this.strict = true; };

  // Compteur du C5 (µs, 0..2^32-1) et instant d'arrivée sur le téléphone (ms, performance.now()).
  // Rend { t, epoch, event } ; event : null, "wrap" ou "restart" (avec gapS, le temps écoulé).
  Clock.prototype.toSeconds = function (us, perfMs) {
    us = us >>> 0;
    if (this.prevUs < 0) {   // toute première mesure : même calcul qu'avant (µs / 1e6)
      this.prevUs = us; this.prevPerf = perfMs; this.strict = false;
      return this._out(us / 1e6 + this.shiftS, null);
    }
    var dPerf = Math.max(0, (perfMs - this.prevPerf) / 1000);
    var strict = this.strict;
    this.strict = false;
    var event = null;
    if (us >= this.prevUs) {
      var f = (us - this.prevUs) / 1e6;
      var across = (this.prevUs + WRAP - us) / 1e6;
      if (this.wraps > 0 && f > WRAP / 2e6 && across <= this.jitterS && !strict) {
        // petit recul juste avant le débordement, reçu après lui : même référence
        return { t: (us + (this.wraps - 1) * WRAP) / 1e6 + this.shiftS, epoch: this.epoch, event: null };
      }
      if (f > dPerf + this.tolS || (strict && f < dPerf - this.tolS)) event = "restart";
    } else {
      var back = (this.prevUs - us) / 1e6;
      if (back <= this.jitterS && !strict) {
        // petit recul (mesures légèrement désordonnées) : même référence, rien à mémoriser
        return { t: this._logical(us), epoch: this.epoch, event: null };
      }
      var fw = (us + WRAP - this.prevUs) / 1e6;
      var wrapOk = this.prevUs >= WRAP / 2 && fw <= dPerf + this.tolS && !(strict && fw < dPerf - this.tolS);
      event = wrapOk ? "wrap" : "restart";
    }
    if (event === "wrap") this.wraps++;
    if (event === "restart") {
      // nouvelle référence : continuité estimée avec le temps écoulé sur le téléphone
      var base = this.lastT === null ? 0 : this.lastT;
      this.epoch++; this.resets++; this.wraps = 0;
      this.shiftS = base + dPerf - us / 1e6;
      this.prevUs = us; this.prevPerf = perfMs;
      var o = this._out(us / 1e6 + this.shiftS, "restart");
      o.gapS = dPerf;
      return o;
    }
    this.prevUs = us; this.prevPerf = perfMs;
    return this._out(this._logical(us), event);
  };

  Clock.prototype._logical = function (us) {
    return (us + this.wraps * WRAP) / 1e6 + this.shiftS;
  };

  Clock.prototype._out = function (t, event) {
    if (this.lastT === null || t > this.lastT) this.lastT = t;
    return { t: t, epoch: this.epoch, event: event };
  };

  return { Clock: Clock, WRAP: WRAP, TOL_S: TOL_S, JITTER_S: JITTER_S };
});
