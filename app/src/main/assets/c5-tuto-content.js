/* Chrono FPV (appli Android non officielle pour FPVGate C5MK) — contenu du tutoriel guidé et des
 * aides contextuelles (1.1.1). Textes seulement, séparés du code d'affichage (c5-tuto.js) pour pouvoir
 * les modifier ou les traduire sans toucher au reste.
 *
 * Chaque étape : { id, target(ctx) -> sélecteur(s) CSS de la zone à mettre en évidence (ou null),
 *   screen : "home" | "history", title: {fr, en}, text(ctx, lang) -> texte (phrases lues une à une) }.
 * ctx vient des vrais états de l'appli (C5X.tutoCtx) : rien n'est inventé ici.
 * On ne dit jamais « Pilote 1 » : seulement « pilote », ou les vrais noms donnés par l'utilisateur.
 * Licence du projet : CC BY-NC-SA 4.0.
 */
(function (root) {
  "use strict";
  function num(v, lang) { var s = (Math.round(v * 10) / 10).toFixed(1); return lang === "en" ? s : s.replace(".", ","); }
  function list(a, lang) {
    if (a.length <= 1) return a.join("");
    return a.slice(0, -1).join(", ") + (lang === "en" ? " and " : " et ") + a[a.length - 1];
  }
  var MODE = {
    fr: { practice: "Entraînement", race: "Course, premier à N tours", timed: "Course, max de tours", bestlap: "Course, meilleur tour", consec3: "Course, trois consécutifs" },
    en: { practice: "Practice", race: "Race, first to N laps", timed: "Race, most laps", bestlap: "Race, best lap", consec3: "Race, three in a row" },
  };

  // ---- textes partagés entre le tutoriel et les aides ------------------------------------------
  var T = {
    rx: function (c, l) {
      var fr = l !== "en", out = [];
      out.push(fr ? "Cette carte, c'est votre récepteur C5 : il capte la vidéo de vos drones et mesure chaque passage dans la gate."
        : "This card is your C5 receiver: it picks up your quads' video and measures every pass through the gate.");
      if (c.fwMissing) {
        out.push(fr ? "Le téléphone voit bien votre carte, mais aucun firmware FPVGate ne lui répond : c'est normal avec une carte neuve."
          : "The phone does see your board, but no FPVGate firmware answers: that's normal with a new board.");
        out.push(fr ? "Touchez « Installer le firmware » dans cette carte : l'installation se fait depuis l'appli, avec le même câble. Le bouton « Comment faire ? » vous guide pas à pas."
          : "Tap “Install the firmware” in this card: it's installed from the app, with the same cable. The “How?” button guides you step by step.");
      } else if (c.con) {
        out.push(fr ? "Bonne nouvelle : votre récepteur est connecté, en " + (c.ble ? "Bluetooth" : "câble USB") + "."
          : "Good news: your receiver is connected, over " + (c.ble ? "Bluetooth" : "USB cable") + ".");
        out.push(fr ? "Le point vert et le mot Connecté le confirment. Quand « réception en cours » s'affiche, les mesures arrivent bien."
          : "The green dot and the word Connected confirm it. When “receiving” shows, the readings are coming in.");
      } else {
        out.push(fr ? "Pour l'instant, il n'est pas connecté : le point est rouge."
          : "Right now it isn't connected: the dot is red.");
        out.push(fr ? "Branchez le C5 au téléphone avec un câble USB-C OTG, ou choisissez Bluetooth pour le boîtier deux cartes, puis touchez « Connecter le récepteur »."
          : "Plug the C5 into the phone with a USB-C OTG cable, or choose Bluetooth for the two-board box, then tap “Connect receiver”.");
        out.push(fr ? "Une fois connecté, le point devient vert et la carte affiche Connecté."
          : "Once connected, the dot turns green and the card shows Connected.");
      }
      out.push(fr ? "Touchez la carte pour retrouver le firmware, l'antenne et le diagnostic, dans Réglages, Matériel. La pastille en haut à droite rappelle l'état du récepteur à tout moment."
        : "Tap the card to find the firmware, antenna and diagnostics, in Settings, Hardware. The pill at the top right always shows the receiver's state.");
      return out.join(" ");
    },
    pilots: function (c, l) {
      var fr = l !== "en", out = [];
      out.push(fr ? "Ici, les pilotes qui volent ensemble : jusqu'à quatre, chacun sur son canal vidéo."
        : "Here are the pilots flying together: up to four, each on their own video channel.");
      if (c.defaultPilots) {
        out.push(fr ? "Pour l'instant, il n'y a que le pilote par défaut. Touchez la carte pour lui donner votre nom et choisir le canal de votre drone."
          : "For now there's only the default pilot. Tap the card to give it your name and pick your quad's channel.");
      } else if (c.allDefault) {
        out.push(fr ? "Vous avez déjà " + c.pilots.length + " pilotes, avec leurs noms par défaut. Touchez la carte pour leur donner leurs vrais noms."
          : "You already have " + c.pilots.length + " pilots, with their default names. Tap the card to give them their real names.");
      } else {
        var n = c.pilots.length;
        out.push(fr ? (n > 1 ? "Vous avez déjà " + n + " pilotes : " : "Vous avez déjà un pilote : ") + list(c.pilots.map(function (p) { return p.name; }), l) + "."
          : (n > 1 ? "You already have " + n + " pilots: " : "You already have one pilot: ") + list(c.pilots.map(function (p) { return p.name; }), l) + ".");
      }
      out.push(fr ? "Il n'y a pas de pilote à sélectionner : tous ceux de la liste sont chronométrés en même temps. Il suffit qu'un pilote soit dans la liste, avec le bon canal."
        : "There's no pilot to select: everyone in the list is timed at the same time. A pilot just needs to be in the list, on the right channel.");
      out.push(fr ? "« Ajouter un pilote » en crée un nouveau sur un canal libre. Touchez la carte pour gérer les noms, les canaux, les drones, et les fiches pilotes qui gardent l'historique de chacun."
        : "“Add a pilot” creates a new one on a free channel. Tap the card to manage names, channels, quads, and the pilot records that keep each pilot's history.");
      return out.join(" ");
    },
    calib: function (c, l) {
      var fr = l !== "en", out = [];
      out.push(fr ? "La calibration apprend à l'appli la force du signal de votre drone autour de votre gate, pour compter les passages dans la gate et pas ceux d'à côté."
        : "Calibration teaches the app how strong your quad's signal is around your gate, so it counts passes through the gate and not the ones beside it.");
      out.push(fr ? "Faites-la à la première utilisation, ou quand vous changez de gate, d'antenne ou d'emplacement du récepteur."
        : "Do it the first time, or when you change gate, antenna or receiver position.");
      out.push(fr ? "Un drone émet souvent plus d'un côté : pour les quatre coins, tournez le côté qui émet le plus vers le centre de la gate. L'écran de calibration vous montre comment le trouver."
        : "A quad often transmits more on one side: for the four corners, turn the side that transmits the most towards the centre of the gate. The calibration screen shows you how to find it.");
      if (c.gateTh) {
        out.push(fr ? "Votre gate est déjà calibrée" + (c.gateName ? ", « " + c.gateName + " »" : "") + ", avec une entrée à " + num(c.enter, l) + " décibels et une sortie à " + num(c.exit, l) + " décibels. Pas besoin de recommencer."
          : "Your gate is already calibrated" + (c.gateName ? ", “" + c.gateName + "”" : "") + ", with entry at " + num(c.enter, l) + " decibels and exit at " + num(c.exit, l) + " decibels. No need to do it again.");
      } else if (c.sens === "auto") {
        out.push(fr ? "Pour l'instant, la sensibilité Auto ajuste les seuils toute seule en vol." : "Right now, Auto sensitivity adjusts the thresholds by itself in flight.");
      } else {
        out.push(fr ? "Pour l'instant, la détection utilise le préréglage de sensibilité " + c.sensLabel + "." : "Right now, detection uses the " + c.sensLabel + " sensitivity preset.");
      }
      out.push(fr ? "Pour la lancer, touchez cette carte, récepteur connecté et drone allumé : l'appli vous guide position par position, à deux mètres de la gate puis dans les coins."
        : "To start it, tap this card with the receiver connected and the quad powered: the app guides you position by position, two metres from the gate, then in the corners.");
      out.push(fr ? "À la fin, elle propose une entrée et une sortie en décibels. Si une mesure ne colle pas, elle explique pourquoi et vous pouvez recommencer."
        : "At the end it suggests an entry and an exit in decibels. If a reading doesn't fit, it explains why and you can start again.");
      return out.join(" ");
    },
    mode: function (c, l) {
      var fr = l !== "en";
      return (fr ? "Deux façons de voler. Entraînement : votre premier passage dans la gate lance le chrono, et vous enchaînez les tours aussi longtemps que vous voulez. Course : un départ avec compte à rebours, puis une course avec un format précis."
        : "Two ways to fly. Practice: your first pass through the gate starts the clock, and you fly as many laps as you like. Race: a countdown start, then a race with a set format.") +
        " " + (fr ? "Le mode choisi en ce moment : " : "The mode chosen right now: ") + (MODE[fr ? "fr" : "en"][c.mode] || c.mode) + ".";
    },
    format: function (c, l) {
      var fr = l !== "en", out = [];
      out.push(fr ? "En mode Course, quatre formats sont disponibles." : "In Race mode, four formats are available.");
      out.push(fr ? "Premier à N tours : le premier pilote qui boucle le nombre de tours gagne." : "First to N laps: the first pilot to complete the lap count wins.");
      out.push(fr ? "Max de tours : un temps limité, celui qui fait le plus de tours gagne." : "Most laps: a time limit, the most laps wins.");
      out.push(fr ? "Meilleur tour : le tour le plus rapide avant la fin du temps gagne." : "Best lap: the fastest single lap before time runs out wins.");
      out.push(fr ? "Trois consécutifs : les trois tours d'affilée les plus rapides gagnent." : "Three in a row: the fastest three consecutive laps win.");
      if (!c.fmtVisible) out.push(fr ? "Ces formats apparaissent ici dès que vous choisissez Course." : "These formats show up here as soon as you choose Race.");
      return out.join(" ");
    },
    laps: function (c, l) {
      var fr = l !== "en";
      return fr ? "Le nombre de tours sert au format Premier à N tours, et la durée de course aux formats chronométrés : Max de tours, Meilleur tour et Trois consécutifs. Seul le réglage utile au format choisi s'affiche."
        : "The lap count is for the First to N laps format, and the race time for the timed formats: Most laps, Best lap and Three in a row. Only the setting the chosen format uses is shown.";
    },
    sens: function (c, l) {
      var fr = l !== "en";
      return fr ? "La sensibilité règle à partir de quel niveau de signal un passage compte. Basse ou Très basse si le récepteur est tout près de la gate, Moyenne pour la plupart des installations, Haute si le signal est faible, et Auto pour laisser l'appli s'ajuster pendant le vol."
        : "Sensitivity sets how strong the signal must be for a pass to count. Low or Very low if the receiver is right by the gate, Medium for most setups, High if the signal is weak, and Auto to let the app adjust in flight.";
    },
    gate: function (c, l) {
      var fr = l !== "en";
      return fr ? "Avec une gate calibrée, ce sont ses seuils qui détectent les passages : l'encadré affiche son entrée et sa sortie, et la sensibilité ne s'applique pas. Le bouton « Utiliser une sensibilité à la place » revient aux préréglages ; pour retrouver la gate, choisissez-la dans la carte Session."
        : "With a calibrated gate, its thresholds detect the passes: the box shows its entry and exit, and sensitivity doesn't apply. The “Use a sensitivity instead” button goes back to the presets; to get the gate back, pick it in the Session card.";
    },
    minlap: function (c, l) {
      var fr = l !== "en";
      return fr ? "Le tour minimum ignore un passage trop rapproché du précédent, par exemple après un crash ou un demi-tour dans la gate. Réglez-le un peu sous votre tour le plus rapide."
        : "The minimum lap ignores a pass too soon after the previous one, for example after a crash or a turn back through the gate. Set it a little under your fastest lap.";
    },
    history: function (c, l) {
      var fr = l !== "en", out = [];
      out.push(fr ? "Voici l'historique : chaque session terminée y est gardée, sur ce téléphone." : "This is the history: every finished session is kept here, on this phone.");
      if (!c.sessions) out.push(fr ? "Il est encore vide : il se remplira dès votre première session." : "It's still empty: it fills up from your first session.");
      else out.push(fr ? "Vous avez déjà " + c.sessions + " session" + (c.sessions > 1 ? "s" : "") + " enregistrée" + (c.sessions > 1 ? "s" : "") + "."
        : "You already have " + c.sessions + " saved session" + (c.sessions > 1 ? "s" : "") + ".");
      out.push(fr ? "Vue générale résume votre activité. Progression suit vos chronos dans le temps. Comparateur met deux pilotes ou deux périodes côte à côte. Records garde vos meilleurs tours. Réception analyse la qualité du signal pendant vos sessions. Et Sessions liste chaque vol avec tous ses tours."
        : "Overview sums up your activity. Progress follows your times over time. Compare puts two pilots or two periods side by side. Records keeps your best laps. Reception analyses the signal quality during your sessions. And Sessions lists every flight with all its laps.");
      out.push(fr ? "L'onglet Coach, en bas de l'écran, vous propose des objectifs d'entraînement à partir de vos statistiques."
        : "The Coach tab, at the bottom of the screen, suggests training goals based on your statistics.");
      return out.join(" ");
    },
  };

  var STEPS = [
    { id: "welcome", screen: "home", target: function () { return null; },
      title: { fr: "Bienvenue", en: "Welcome" },
      text: function (c, l) {
        return l === "en"
          ? "Welcome to Chrono FPV! I'll walk you through your app and show you how to set up your FPV lap timer. This short tour only takes a few minutes. You can restart it at any time from the settings. At the bottom of this window: Next and Previous to move along, Replay, Pause, and the speaker to turn the voice off. The cross closes the tour; you'll pick it up where you left off."
          : "Bienvenue dans Chrono FPV ! Je vais vous accompagner pour découvrir votre application et vous expliquer comment configurer votre chronomètre FPV. Ce petit parcours ne prendra que quelques minutes. Vous pourrez le recommencer à tout moment depuis les paramètres. En bas de cette fenêtre : Suivant et Précédent pour avancer, Réécouter, Pause, et le haut-parleur pour couper la voix. La croix ferme le parcours ; vous le reprendrez là où vous l'avez laissé.";
      } },
    { id: "rx", screen: "home", target: function () { return ["#c5xRxCard"]; },
      title: { fr: "Le récepteur C5", en: "The C5 receiver" }, text: T.rx },
    { id: "pilots", screen: "home", target: function () { return ["#c5xHomePilots"]; },
      title: { fr: "Les pilotes", en: "Pilots" }, text: T.pilots },
    { id: "calib", screen: "home", target: function () { return ["#c5xHomeCalib"]; },
      title: { fr: "La calibration de la gate", en: "Gate calibration" }, text: T.calib },
    { id: "mode", screen: "home", target: function () { return ["#c5xHmSess"]; },
      title: { fr: "Entraînement et Course", en: "Practice and Race" }, text: T.mode },
    { id: "format", screen: "home", target: function (c) { return c.fmtVisible ? ["#c5xHmFmtBox"] : ["#c5xHmSess [data-v=race]"]; },
      title: { fr: "Les formats de course", en: "Race formats" }, text: T.format },
    { id: "settings", screen: "home", target: function () { return ["#c5xHomeLT:not([hidden])", "#c5xHomeSensBox"]; },
      title: { fr: "Les réglages de course", en: "Race settings" },
      text: function (c, l) {
        var fr = l !== "en";
        return T.laps(c, l) + " " + (c.gateTh ? T.gate(c, l) : T.sens(c, l)) + " " + T.minlap(c, l) + " " +
          (fr ? "Et la case du bas annonce vos temps à voix haute à chaque tour." : "And the box at the bottom reads your times out loud at every lap.");
      } },
    { id: "history", screen: "history", target: function () { return [".c5x-htabs", "#c5xHistBody"]; },
      title: { fr: "Historique et statistiques", en: "History and statistics" }, text: T.history },
    { id: "end", screen: "home", target: function () { return null; },
      title: { fr: "C'est parti !", en: "You're all set!" },
      text: function (c, l) {
        return l === "en"
          ? "Congratulations! You now know the main features of Chrono FPV. You're ready for your first sessions. You can find this tour at any time in the settings. Have a good flight! And take a look at the Settings menu to tune the app to your liking: theme and colours, voice, display, reception alerts."
          : "Félicitations ! Vous connaissez maintenant les principales fonctionnalités de Chrono FPV. Vous êtes prêt à commencer vos premières sessions. Vous pourrez retrouver ce tutoriel à tout moment dans les paramètres. Bon vol ! Et pensez à faire un tour dans le menu Réglages pour ajuster l'application à vos préférences : thème et couleurs, voix, affichage, alertes de réception.";
      } },
  ];

  // Guide « Installer le firmware » (1.1.1) : ouvert tout seul quand la carte est vue mais que le
  // firmware ne répond pas (carte neuve), ou par « Comment faire ? ». Ne lance rien : le dernier bouton
  // « Installer maintenant » ouvre l'installateur, c'est l'utilisateur qui démarre l'écriture.
  var FW_STEPS = [
    { id: "fw-what", screen: "home", target: function () { return ["#c5xRxCard"]; },
      title: { fr: "Votre carte a besoin du firmware", en: "Your board needs the firmware" },
      text: function (c, l) {
        return l === "en"
          ? "Your receiver is plugged in: the phone sees the board. But no FPVGate firmware answers it. That's normal with a new board, like a Waveshare ESP32-C5 you've just received: the timer firmware has to be installed first. Don't worry, it's done right from the app, with the same cable, in about a minute. And if you've just held the BOOT button or installed the firmware, the board may simply still be in install mode: tap “Restart the board”."
          : "Votre récepteur est bien branché : le téléphone voit la carte. Mais aucun firmware FPVGate ne lui répond. C'est normal avec une carte neuve, comme une Waveshare ESP32-C5 tout juste reçue : il faut d'abord y installer le firmware du chronomètre. Rassurez-vous, ça se fait directement depuis l'appli, avec le même câble, en une minute environ. Et si vous venez de maintenir le bouton BOOT ou d'installer le firmware, la carte est peut-être juste restée en mode installation : touchez « Redémarrer la carte ».";
      } },
    { id: "fw-how", screen: "home", target: function () { return ["#c5xNoFwInstall"]; },
      title: { fr: "L'installateur intégré", en: "The built-in installer" },
      text: function (c, l) {
        return l === "en"
          ? "This button opens the built-in installer. The firmware is already inside the app: no computer and no internet needed. Before choosing, look for a modified, “custom” firmware for your board: it often adds features the official version doesn't have. Here, “Modified FPVGate C5MK” brings the OSD in the goggles, the antenna choice and Bluetooth. Check that your board is selected, for example Waveshare ESP32-C5-Zero, then start the installation. If the installer doesn't find the board: unplug it, hold its BOOT button, plug it back in, then let go."
          : "Ce bouton ouvre l'installateur intégré. Le firmware est déjà dans l'appli : pas besoin d'ordinateur ni d'Internet. Avant de choisir, regardez s'il existe un firmware modifié, dit « custom », pour votre carte : il comporte souvent des ajouts absents de la version officielle. Ici, « FPVGate C5MK modifié » apporte l'OSD dans les lunettes, le choix d'antenne et le Bluetooth. Vérifiez que votre carte est choisie, par exemple Waveshare ESP32-C5-Zero, puis lancez l'installation. Si l'installateur ne trouve pas la carte : débranchez-la, maintenez son bouton BOOT, rebranchez-la, puis relâchez le bouton.";
      } },
    { id: "fw-after", screen: "home", target: function () { return ["#c5xRxCard"]; },
      title: { fr: "Pendant et après", en: "During and after" },
      text: function (c, l) {
        return l === "en"
          ? "During the installation, don't unplug the board and keep the screen on. At the end, the board restarts and the app connects again: the Receiver card then shows Connected, with the firmware version. You can then calibrate your gate. Tap “Install now” when you're ready."
          : "Pendant l'installation, ne débranchez pas la carte et gardez l'écran allumé. À la fin, la carte redémarre et l'appli se reconnecte : la carte Récepteur affiche alors Connecté, avec la version du firmware. Vous pourrez ensuite calibrer votre gate. Touchez « Installer maintenant » quand vous êtes prêt.";
      } },
  ];

  // Aides contextuelles (icône ⓘ) : même contenu, une fonction à la fois.
  var HELP = {
    rx: { title: { fr: "Récepteur C5", en: "C5 receiver" }, text: T.rx },
    pilots: { title: { fr: "Pilotes", en: "Pilots" }, text: T.pilots },
    calib: { title: { fr: "Calibration de la gate", en: "Gate calibration" }, text: T.calib },
    mode: { title: { fr: "Mode de session", en: "Session mode" }, text: T.mode },
    format: { title: { fr: "Formats de course", en: "Race formats" }, text: T.format },
    laps: { title: { fr: "Tours et durée", en: "Laps and race time" }, text: T.laps },
    sens: { title: { fr: "Sensibilité", en: "Sensitivity" }, text: T.sens },
    gate: { title: { fr: "Seuils de la gate", en: "Gate thresholds" }, text: T.gate },
    minlap: { title: { fr: "Tour minimum", en: "Minimum lap" }, text: T.minlap },
    history: { title: { fr: "Historique", en: "History" }, text: T.history },
  };

  // Découpe en phrases (lues une à une : pause et reprise à la phrase près).
  function sentences(text) {
    return String(text).split(/(?<=[.!?…])\s+(?=[A-ZÀ-ÖØ-Þ«“0-9])/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  var api = { STEPS: STEPS, FW_STEPS: FW_STEPS, HELP: HELP, sentences: sentences };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.C5TutoContent = api;
})(this);
