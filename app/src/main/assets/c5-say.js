/* Chrono FPV — file d'attente des annonces vocales (AN-27).
 *
 * Avant : dès qu'une annonce attendait, la suivante vidait la file et coupait la phrase en cours. À 4 pilotes groupés,
 * près de la moitié des annonces étaient coupées ou jamais dites, dont des arrivées.
 * Maintenant : une phrase commencée n'est jamais coupée ; chaque pilote a au plus une annonce en attente (la plus
 * récente remplace l'ancienne) ; une arrivée n'est jamais remplacée ni jetée ; quand d'autres pilotes attendent, le
 * texte court est dit ; un temps de tour qui attend depuis trop longtemps n'est plus dit (la voix ne prend pas de retard).
 * Le chronométrage n'est pas concerné : les tours sont comptés et enregistrés avant d'arriver ici.
 */
(function (root) {
  "use strict";
  var MAX_WAIT_MS = 6000, POLL_MS = 50;

  // io : { speak(texte), cancel(), busy() -> bool, now() -> ms, later(fonction, ms) }
  function make(io) {
    var q = [], armed = false;
    function arm() { if (!armed && q.length) { armed = true; io.later(function () { armed = false; tick(); }, POLL_MS); } }
    function tick() {
      var now = io.now();
      q = q.filter(function (x) { return x.keep || now - x.at <= MAX_WAIT_MS; });
      if (q.length && !io.busy()) {
        var x = q.shift();
        // le texte court sert quand un autre pilote attend déjà derrière
        io.speak(q.length && x.short ? x.short : x.text);
      }
      arm();
    }
    return {
      // o : { key: une seule annonce en attente par clé (pilote…), short: texte court, keep: jamais jetée, first: passe devant,
      //       now: coupe tout et parle tout de suite (GO) }
      say: function (text, o) {
        o = o || {};
        if (o.now) { q = []; if (io.busy()) io.cancel(); io.speak(text); return; }
        var it = { text: text, key: o.key || null, short: o.short || "", keep: !!o.keep, at: io.now() }, at = -1;
        if (it.key) q.some(function (x, i) { if (x.key === it.key && !x.keep) { at = i; return true; } return false; });
        if (at >= 0 && !it.keep) q[at] = it;   // garde sa place dans la file
        else if (at >= 0) { q.splice(at, 1); q.push(it); }   // arrivée : derrière les arrivées déjà en attente
        else if (o.first) q.unshift(it);
        else q.push(it);
        tick();
      },
      clear: function () { q = []; },                                              // nouvelle session
      flush: function () { q = q.filter(function (x) { return x.keep; }); },       // fin de session : les arrivées restent
      size: function () { return q.length; },
    };
  }
  var api = { make: make, MAX_WAIT_MS: MAX_WAIT_MS, POLL_MS: POLL_MS };
  if (typeof module === "object" && module.exports) module.exports = api; else root.C5Say = api;
})(this);
