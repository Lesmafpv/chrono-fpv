// FPVGate C5MK - langue de l'interface (appli Android).
// La page d'origine est en anglais et les écrans ajoutés par l'appli en français.
// Ce module traduit les textes affichés, au fil de leurs changements :
//   - langue « fr » : textes anglais de la page -> français ;
//   - langue « en » : textes français de l'appli -> anglais.
// Les noms de pilotes et les valeurs saisies ne sont pas touchés.
(function () {
  "use strict";
  var prefs = {};
  try { prefs = JSON.parse(localStorage.getItem("c5x.prefs")) || {}; } catch (e) {}
  var LANG = prefs.uiLang === "en" ? "en" : "fr";
  document.documentElement.lang = LANG;
  try { if (window.C5Native && C5Native.setUiLang) C5Native.setUiLang(LANG); } catch (e) {}   // messages Android (AN-32)

  // [anglais, français]
  var PAIRS = [
    ["Start", "Commencer"],
    ["The lap-timing look (midnight blue, electric blue and violet), with the background colour of your choice.", "Le look chrono de compétition (bleu nuit, bleu électrique et violet), avec la couleur de fond de ton choix."],
    ["USB diagnostic", "Diagnostic USB"],
    ["Receiver", "Récepteur"],
    ["My drones", "Mes drones"], ["No drones saved.", "Aucun drone enregistré."], ["Drone name", "Nom du drone"], ["Add", "Ajouter"], ["Delete", "Supprimer"],
    ["Pick each pilot's drone in the session settings: history and best laps are then kept per drone.",
     "Choisis le drone de chaque pilote dans les réglages de session : l'historique et les records sont ensuite séparés par drone."],
    ["Gate models", "Modèles de gate"],
    ["No gate models. At the end of a calibration, give it a name to save it.", "Aucun modèle de gate. À la fin d'une calibration, donne-lui un nom pour l'enregistrer."],
    ["Gate model", "Modèle de gate"], ["— current setting —", "— réglage actuel —"],
    ["Save as a gate model (optional)", "Enregistrer comme modèle de gate (facultatif)"], ["e.g. 60 cm gate", "ex. Gate 60 cm"],
    ["Pilot and drone", "Pilote et drone"],
    ["Minimum lap time", "Temps de tour minimum"], ["Minimum lap time in seconds", "Temps de tour minimum en secondes"], ["Shorter minimum lap", "Temps minimum plus court"], ["Longer minimum lap", "Temps minimum plus long"],
    ["A pass sooner than this after the last lap is ignored: a crash or a turn back through the gate right after passing it doesn't count as a lap. Set it a little under your fastest lap.",
     "Un passage détecté moins de ce temps après le précédent est ignoré : une chute ou un demi-tour devant la gate juste après l'avoir passée ne compte pas un tour. Règle-le un peu en dessous de ton tour le plus rapide."],
    ["Goggles OSD (HDZero)", "OSD des lunettes (HDZero)"], ["Show the lap timer in the goggles OSD", "Afficher le chrono dans l'OSD des lunettes"],
    ["Goggles bind phrase", "Bind phrase des lunettes"], ["your bind phrase", "ta bind phrase"],
    ["OSD row (0 = top, 17 = bottom)", "Ligne de l'OSD (0 = haut, 17 = bas)"], ["Row up", "Ligne plus haute"], ["Row down", "Ligne plus basse"],
    ["Pilot shown", "Pilote affiché"], ["Test the OSD", "Tester l'OSD"],
    ["Detection, permission, interfaces and bytes received. Useful if the receiver won't connect.", "Détection, permission, interfaces et octets reçus. Utile si le récepteur ne se connecte pas."],
    ["Green", "Vert"], ["Lime", "Lime"], ["Turquoise", "Turquoise"], ["Cyan", "Cyan"], ["Blue", "Bleu"], ["Violet", "Violet"], ["Lavender", "Lavande"],
    ["Magenta", "Magenta"], ["Pink", "Rose"], ["Red", "Rouge"], ["Orange", "Orange"], ["Amber", "Ambre"], ["Yellow", "Jaune"],
    ["Theme colour", "Couleur du thème"], ["Custom colour", "Couleur perso"], ["Back", "Retour"], ["Delete this session", "Supprimer cette session"],   // calibration (« Start » de la page = « Démarrer », plus bas)
    ["FPVGate C5MK © Louis Hitchcock — licence", "FPVGate C5MK © Louis Hitchcock — licence"],
    [". Unofficial Android app (original page modified: native USB), personal non-commercial use.", ". Appli Android non officielle (page d'origine modifiée : USB natif), usage personnel non commercial."],
    ["Source code", "Code source"],
    // en-tête, connexion
    ["Not connected", "Non connecté"], ["Not connected (USB beta)", "Non connecté"],
    ["Connected", "Connecté"], ["Connecting…", "Connexion…"],
    ["Chrono FPV", "Chrono FPV"],
    ["Plug a C5MK receiver into an Android phone or computer, pick your quad's channel and fly. Every pass through the gate is a lap.",
     "Branche un récepteur C5MK sur ton téléphone, choisis le canal de ton drone et vole. Chaque passage dans la gate compte un tour."],
    ["Flash C5MK onto an ESP32-C5", "Flashe C5MK sur un ESP32-C5"], ["With the", "Avec le"], ["C5 flasher", "flasheur C5"],
    [", and fit a 5.8 GHz antenna.", ", et monte une antenne 5,8 GHz."], ["Plug it in", "Branche-le"],
    ["Into an Android phone (USB-C) or a computer. Put it near your gate.", "Sur ton téléphone Android (USB-C). Place-le près de la gate."],
    ["Press Connect", "Touche « Connecter »"],
    ["Pick the C5 from the list. Next time it connects by itself.", "Accepte la permission USB. Ensuite, la connexion se fait toute seule."],
    ["Connect receiver", "Connecter le récepteur"],
    ["Live signal view", "Signal en direct"], ["VTX check", "Test VTX"], ["· runs in your browser, nothing is uploaded", "· tout se passe sur le téléphone, rien n'est envoyé"],
    // réglage de la session
    ["Pilots", "Pilotes"], ["+ Add a pilot", "+ Ajouter un pilote"], ["Find my quad", "Trouver mon drone"],
    ["Fly past the gate: the bar jumps and \"pass seen\" lights up. If it doesn't, try High sensitivity.",
     "Passe devant la gate : la barre monte et « passage vu » s'allume. Sinon, essaie la sensibilité Haute."],
    ["no pass yet", "aucun passage"], ["pass seen ✓", "passage vu ✓"],
    ["Pilot name", "Nom du pilote"], ["Channel", "Canal"], ["Remove pilot", "Retirer le pilote"],
    ["Practice", "Entraînement"], ["Race", "Course"], ["Laps to win", "Tours pour gagner"],
    ["Most laps", "Max de tours"], ["Best lap", "Meilleur tour"], ["3 in a row", "3 consécutifs"], ["Race time", "Durée de la course"],
    ["Shorter race", "Course plus courte"], ["Longer race", "Course plus longue"], ["Last lap", "Dernier tour"],
    ["Start lights, then fly as many laps as you can before the time runs out. Most laps wins.",
     "Feux de départ, puis fais un maximum de tours avant la fin du temps. Le plus de tours gagne."],
    ["Start lights, then the fastest single lap before the time runs out wins.",
     "Feux de départ, puis le tour le plus rapide avant la fin du temps gagne."],
    ["Start lights, then the fastest 3 laps in a row before the time runs out wins.",
     "Feux de départ, puis les 3 tours consécutifs les plus rapides avant la fin du temps gagnent."],
    ["Sensitivity", "Sensibilité"], ["Very low", "Très basse"], ["Low", "Basse"], ["Medium", "Moyenne"], ["High", "Haute"],
    ["Your first pass through the gate starts lap 1. Fly as long as you like.", "Ton premier passage dans la gate lance le tour 1. Vole aussi longtemps que tu veux."],
    ["3-2-1-GO: the clock starts at GO, your first pass through the gate ends lap 1. First to the lap count wins.",
     "3-2-1-GO : le chrono démarre au GO, ton premier passage dans la gate termine le tour 1. Le premier à faire tous les tours gagne."],
    ["Strong passes only. For a timer right by the gate.", "Passages forts uniquement. Pour un récepteur tout près de la gate."],
    ["Very strong passes only. For a shielded receiver right under the gate, or when Low still counts passes beside the gate.",
     "Passages très forts uniquement. Pour un récepteur blindé juste sous la gate, ou si Basse compte encore des passages à côté de la gate."],
    ["Most setups.", "Convient à la plupart des installations."],
    ["Weak signals: low-power VTX or a timer further away.", "Signaux faibles : VTX peu puissant ou récepteur plus loin."],
    ["Read lap times out loud", "Annoncer les temps à voix haute"], ["Start", "Démarrer"],
    // graphique RSSI
    ["RSSI graph", "Graphique RSSI"], ["Show ▾", "Afficher ▾"], ["Hide ▴", "Masquer ▴"], ["How to use the RSSI graph", "Comment utiliser le graphique RSSI"],
    ["What am I looking at?", "Qu'est-ce que je vois ?"],
    ["Each pilot has a live signal trace covering the last 20 seconds. The level is dB above a noise floor the timer tracks automatically. A fly-by should make a clear peak.",
     "Chaque pilote a une courbe du signal en direct sur les 20 dernières secondes. Le niveau est en dB au-dessus d'un bruit de fond suivi automatiquement. Un passage doit faire un pic net."],
    ["How is a pass detected?", "Comment un passage est-il détecté ?"],
    ["The signal must rise above Entry, then fall below Exit. A white marker shows an accepted pass. The timer uses the middle of the peak for its timestamp; the first pass starts your lap clock.",
     "Le signal doit monter au-dessus de l'entrée, puis redescendre sous la sortie. Un trait blanc marque un passage compté. Le chrono prend le milieu du pic comme instant du passage ; le premier passage lance ton chrono."],
    ["How do I tune it?", "Comment le régler ?"],
    ["Start with Medium sensitivity and fly past the gate. If passes are missed, try High. If it triggers too easily, try Low. For finer control, open the graph, expand Advanced and enable custom values, then type numbers or drag the Entry / Exit handles.",
     "Commence en sensibilité Moyenne et passe devant la gate. S'il rate des passages, essaie Haute. S'il se déclenche trop facilement, essaie Basse. Pour affiner, ouvre le graphique, déplie « Avancé », active les valeurs personnalisées, puis tape des valeurs ou fais glisser les poignées Entrée / Sortie."],
    ["Keep Exit below Entry.", "Garde la sortie sous l'entrée."],
    ["The controls keep at least a 0.5 dB gap so signal noise does not repeatedly toggle the gate. Test your settings before starting: threshold editing is available during setup, while the graph can stay open during a session.",
     "Les réglages gardent au moins 0,5 dB d'écart pour que le bruit ne déclenche pas la gate en boucle. Teste tes réglages avant de démarrer : les seuils se modifient pendant la préparation, et le graphique peut rester ouvert pendant la session."],
    ["Live FPVGate receiver signal · last 20 seconds · dB above the tracked noise floor", "Signal du récepteur en direct · 20 dernières secondes · dB au-dessus du bruit de fond"],
    ["– – Entry", "– – Entrée"], ["– – Exit", "– – Sortie"], ["│ Pass detected", "│ Passage détecté"],
    ["Advanced: adjust entry / exit", "Avancé : régler l'entrée / la sortie"], ["Custom entry / exit values", "Valeurs d'entrée / sortie personnalisées"],
    ["Drag the Entry or Exit handle up and down, or type a value below each graph. Values are dB above the noise floor. Exit stays at least 0.5 dB below Entry. Turn custom values off to use Sensitivity presets.",
     "Fais glisser la poignée Entrée ou Sortie, ou tape une valeur sous chaque graphique. Les valeurs sont en dB au-dessus du bruit de fond. La sortie reste au moins 0,5 dB sous l'entrée. Désactive les valeurs personnalisées pour revenir aux préréglages de sensibilité."],
    ["Thresholds (dB above floor)", "Seuils (dB au-dessus du fond)"], ["Entry (dB)", "Entrée (dB)"], ["Exit (dB)", "Sortie (dB)"],
    ["Entry", "Entrée"], ["Exit", "Sortie"],
    ["Waiting for receiver readings…", "En attente des mesures du récepteur…"], ["Waiting…", "En attente…"], ["No recent signal", "Pas de signal récent"],
    ["Finding your quad… graph paused.", "Recherche du drone… graphique en pause."],
    ["Receiver disconnected. Waiting to reconnect…", "Récepteur déconnecté. En attente de reconnexion…"],
    // course et résultats
    ["Get ready", "Prépare-toi"], ["Waiting for first pass", "En attente du premier passage"], ["Finished", "Terminé"],
    ["Last", "Dernier"], ["Best", "Meilleur"],
    ["Race results", "Résultats de la course"], ["Practice laps", "Tours d'entraînement"], ["No laps.", "Aucun tour."],
    ["Lap", "Tour"], ["Time", "Temps"], ["Go again", "Recommencer"], ["Change setup", "Modifier les réglages"], ["Save laps (CSV)", "Enregistrer les tours (CSV)"],
    // messages
    ["Connect the receiver first.", "Connecte d'abord le récepteur."],
    ["Disconnected. Plug the receiver back in to reconnect.", "Déconnecté. Rebranche le récepteur pour te reconnecter."],
    ["The receiver is in use by another program or tab. Close it and try again.", "Le récepteur est utilisé par une autre appli. Ferme-la et réessaie."],
    ["The receiver was unplugged. Laps resume when it's back.", "Le récepteur a été débranché. Les tours reprennent dès son retour."],
    ["Looking for your quad… keep it powered up near the receiver.", "Recherche de ton drone… garde-le allumé près du récepteur."],
    ["No quad found. Is it powered up, with its video transmitter on? Bring it closer and try again.",
     "Aucun drone trouvé. Est-il allumé, avec son émetteur vidéo actif ? Rapproche-le et réessaie."],
    ["Receiver disconnected", "Récepteur déconnecté"],
    // écrans ajoutés par l'appli (écrits en français)
    ["Timer", "Chrono"], ["History", "Historique"], ["Settings", "Réglages"],
    ["Theme", "Thème"], ["Custom", "Personnalisé"], ["Neon", "Néon"], ["Sunlight", "Plein soleil"], ["Classic", "Classique"],
    ["Deep black, neon accent, dashboard-style digits.", "Noir profond, accent néon, chiffres façon tableau de bord."],
    ["Inspired by goggle OSDs: monospace type, corner brackets, cyan.", "Inspiré de l'OSD des lunettes : police monospace, crochets d'angle, cyan."],
    ["White background, bold black, huge digits: readable outdoors.", "Fond blanc, noir épais, très gros chiffres : pour lire l'écran dehors."],
    ["The original FPVGate page look.", "Le look d'origine de la page FPVGate."],
    ["Night blue, electric blue and violet: the race-timing look.", "Bleu nuit, bleu électrique et violet : le look chrono de compétition."],
    ["Pure black for OLED screens: very readable at night and easier on the battery. Race-clock digits.",
     "Noir pur pour les écrans OLED : très lisible la nuit et plus économe en batterie. Chiffres façon chrono de course."],
    ["F1-style race start (5 red lights)", "Départ de course façon F1 (5 feux rouges)"],
    ["Full screen during a session (Android bars hidden)", "Plein écran pendant la session (barres Android masquées)"],
    ["Vibrate on every pass", "Vibrations à chaque passage"],
    ["Turn the phone sideways during a session: the screen becomes a “pit board”, with the clock and times in huge digits.",
     "Tourne le téléphone à l'horizontale pendant la session : l'écran passe en « pit board », le chrono et les temps en très gros."],
    ["Accent colour", "Couleur d'accent"], ["Custom", "Perso"],
    ["“Auto” is the theme's colour. It is used for buttons, lap progress and pilot 1.", "« Auto » = la couleur du thème. Elle s'applique aux boutons, à la progression du tour et au pilote 1."],
    ["Language", "Langue"], ["Changing the language reloads the screen and sets the voice to the same language.", "Changer de langue recharge l'écran et met la voix dans la même langue."],
    ["Voice", "Voix"], ["Speed:", "Vitesse :"], ["Test voice", "Tester la voix"],
    ["Make sure “Read lap times out loud” is ticked in the session settings.", "Pense à cocher « Annoncer les temps à voix haute » dans les réglages de session."],
    ["During a session", "Pendant la session"], ["Big clock (current lap and last lap in huge digits)", "Grand chrono (temps du tour en cours et dernier tour en très gros)"],
    ["You can also switch during a session with the “Big clock” button.", "Tu peux aussi basculer pendant la session avec le bouton « Grand chrono »."],
    ["Big clock", "Grand chrono"], ["Normal view", "Vue normale"], ["Hold to stop", "Maintenir pour arrêter"], ["Gap", "Écart"],
    ["Session history", "Historique des sessions"], ["View history", "Voir l'historique"],
    ["No laps yet. Start a session and your best lap will show here.", "Pas encore de tour enregistré. Lance une session : ton record s'affichera ici."],
    ["avg best", "meilleur moyen"], ["laps", "tours"], ["best", "record"], ["Sessions", "Sessions"],
    ["Progress · best lap per session", "Progression · meilleur tour par session"],
    ["Lap details", "Détail des tours"], ["Export all (CSV)", "Exporter tout (CSV)"], ["Clear all", "Tout effacer"],
    ["Confirm clear?", "Confirmer l'effacement ?"], ["Delete?", "Supprimer ?"],
    ["No sessions saved yet.", "Aucune session enregistrée pour l'instant."],
    ["Every session stopped with at least one lap is kept here, on this phone.", "Chaque session terminée avec au moins un tour (bouton Stop) est gardée ici, sur ce téléphone."],
    ["The chart appears after two sessions.", "La courbe apparaît à partir de deux sessions."],
    ["Calibrate the gate", "Calibrer la gate"], ["Which pilot?", "Quel pilote ?"],
    ["The app measures your quad's signal 2 m from the gate, in each of the 4 corners, in the centre, then right next to the gate. It then sets entry and exit to catch passes through the gate without counting the ones beside it.",
     "L'appli mesure le signal de ton drone à 2 m de la gate, dans chacun des 4 coins, au centre, puis juste à côté de la gate. Elle règle ensuite l'entrée et la sortie pour détecter les passages dans la gate sans compter ceux d'à côté."],
    ["Next to the gate", "À côté de la gate"], ["(outside the gate)", "(hors gate)"],
    ["Where you get false laps: 1 or 2 m from the gate, to the side or behind, without going through it. Hold the quad as in flight.",
     "Là où tu as de faux tours : à 1 ou 2 m de la gate, sur le côté ou derrière, sans la traverser. Tiens le drone comme en vol."],
    ["The corners are almost as weak as next to the gate: the setting targets the middle of the gate. A pass right against an edge may be missed.",
     "Les coins sont presque aussi faibles qu'à côté de la gate : le réglage vise le milieu de la gate. Un passage collé à un bord pourra être manqué."],
    ["Power up the quad, VTX on the pilot's channel, at race power (no pit mode).", "Allume le drone, VTX sur le canal du pilote, à la puissance de course (pas de pit mode)."],
    ["Hold it as in flight, antenna towards the receiver, inside the gate opening.", "Tiens-le comme en vol, antenne vers le récepteur, dans l'ouverture de la gate."],
    ["For each position: get in place, tap “Measure” and keep still for 3 seconds.", "Pour chaque position : mets-toi en place, touche « Mesurer » et ne bouge plus pendant 3 secondes."],
    ["Cancel", "Annuler"], ["2 m from the gate", "À 2 m de la gate"], ["Top left corner", "Coin haut gauche"], ["Top right corner", "Coin haut droit"],
    ["Bottom right corner", "Coin bas droit"], ["Bottom left corner", "Coin bas gauche"], ["Centre of the gate", "Centre de la gate"],
    ["2 m in front of the gate, on the approach line, at flying height. This is the flight floor on a small track. VTX on at race power (no pit mode).",
     "À 2 m devant la gate, dans l'axe d'arrivée, à hauteur de vol. C'est le niveau de fond du vol sur un petit circuit. VTX allumé à la puissance de course (pas de pit mode)."],
    ["Quad inside the gate opening, right in this corner.", "Drone dans l'ouverture de la gate, collé à ce coin."],
    ["Quad inside the gate opening, right in this corner, the side that transmits the most turned towards the centre of the gate.", "Drone dans l'ouverture de la gate, collé à ce coin, le côté qui émet le plus tourné vers le centre de la gate."],
    ["Quad inside the gate opening, in the centre.", "Drone dans l'ouverture de la gate, au centre."],
    ["live signal", "signal en direct"], ["above the level 2 m from the gate", "au-dessus du niveau à 2 m de la gate"],
    ["no readings: check the pilot's channel", "aucune lecture : vérifie le canal du pilote"],
    ["Measure", "Mesurer"], ["← Previous position", "← Position précédente"], ["← Back", "← Retour"], ["result", "résultat"],
    ["gap", "écart"], ["(weakest)", "(le plus faible)"], ["Suggested setting", "Réglage proposé"],
    ["entry / exit, above the noise floor", "entrée / sortie, au-dessus du niveau de fond"],
    ["Applied as custom values (Advanced: custom entry / exit values). You can fine-tune them on the RSSI graph.",
     "Appliqué comme valeurs personnalisées (Avancé : valeurs personnalisées). Tu pourras les ajuster sur le graphique RSSI."],
    ["Applied as custom values (Advanced: custom entry / exit values). You can fine-tune them on the RSSI graph. Auto sensitivity will be replaced by these fixed values.",
     "Appliqué comme valeurs personnalisées (Avancé : valeurs personnalisées). Tu pourras les ajuster sur le graphique RSSI. La sensibilité Auto sera remplacée par ces valeurs fixes."],
    ["Apply", "Appliquer"], ["Redo", "Recommencer"],
    ["The signal in the gate is barely stronger than 2 m from it: detection can't work like this. Check the channel, the VTX power and the receiver antenna, and move the receiver closer to the gate.",
     "Le signal dans la gate est à peine plus fort qu'à 2 m de la gate : la détection ne peut pas marcher comme ça. Vérifie le canal, la puissance du VTX, l'antenne du récepteur, et rapproche le récepteur de la gate."],
    ["No signal during the measurement: check the pilot's channel and the VTX, then try again.", "Pas de signal reçu pendant la mesure : vérifie le canal du pilote et le VTX, puis recommence."],
    ["Auto: thresholds adjust themselves to the noise and to how strong your passes are. Do 2 or 3 passes to calibrate.",
     "Auto : les seuils s'ajustent tout seuls au bruit et à la force de tes passages. Fais 2 ou 3 passages pour l'étalonner."],
  ];

  var dot = function (s) { return String(s).replace(",", "."); };
  var com = function (s) { return String(s).replace(".", ","); };
  var plural = function (n, one, many) { return n + " " + (Number(n) > 1 ? many : one); };
  // Textes qui contiennent des valeurs : [motif, remplacement]
  var PAT_FR = [   // anglais -> français
    [/^last pass (-?\d+) dB$/, "dernier passage $1 dB"],
    [/^Lap (\d+)\/(\d+)$/, "Tour $1/$2"], [/^Lap (\d+)$/, "Tour $1"],
    [/^Race · (\d+) laps?$/, function (m, n) { return "Course · " + plural(n, "tour", "tours"); }],
    [/^Most laps · (\d+) min$/, "Max de tours · $1 min"], [/^Best lap · (\d+) min$/, "Meilleur tour · $1 min"],
    [/^3 in a row · (\d+) min$/, "3 consécutifs · $1 min"],
    [/^(.*) · (\d+) laps?( · total (.+))?$/, function (m, a, n, t, tt) { return a + " · " + plural(n, "tour", "tours") + (t ? " · total " + tt : ""); }],
    [/^· average (.+)$/, "· moyenne $1"],
    [/^(-?[\d.]+) dB above floor$/, "$1 dB au-dessus du fond"],
    [/^(-?[\d.]+) dB · in gate$/, "$1 dB · dans la gate"],
    [/^Drag entry threshold for (.+)$/, "Faire glisser le seuil d'entrée de $1"], [/^Drag exit threshold for (.+)$/, "Faire glisser le seuil de sortie de $1"],
    [/^RSSI history for (.+)$/, "Historique RSSI de $1"],
    [/^RSSI history: (.*)\. Entry (.+) dB, exit (.+) dB above floor\.$/, function (m, a, e, x) {
      return "Historique RSSI : " + window.C5T(a) + ". Entrée " + (+e).toFixed(1) + " dB, sortie " + (+x).toFixed(1) + " dB au-dessus du fond.";
    }],
    [/^Couldn't open the receiver: (.+)$/, "Impossible d'ouvrir le récepteur : $1"],
    [/^Found it: (.+) \((\d+) MHz\)\.$/, "Trouvé : $1 ($2 MHz)."],
    [/^The strongest signal is on (.+), but (.+) is already on it\. Change one of the two quads' channel\.$/,
     "Le signal le plus fort est sur $1, mais $2 l'utilise déjà. Change le canal d'un des deux drones."],
    [/^This receiver runs C5MK (\S+)\. It works, but 1\.2\.3 or later gives smoother timing: update it with the C5 flasher \(Settings › Hardware and firmware › Update a firmware\)\.$/,
     "Ce récepteur a C5MK $1. Ça marche, mais la 1.2.3 ou plus récente donne un chrono plus régulier : mets-le à jour avec le flasheur C5 (Réglages › Matériel et firmware › Mettre à jour un firmware)."],
    [/^now$/, "maintenant"],
    [/^(\d+)\.(\d) s$/, "$1,$2 s"],
    [/^Entry (-?[\d.]+)$/, "Entrée $1"], [/^Exit (-?[\d.]+)$/, "Sortie $1"],
    [/^Receiver tools$/, "Outils du récepteur"],
  ];
  var PAT_EN = [   // français -> anglais
    [/^Record perso · (.+)$/, "Personal best · $1"],
    [/^Record battu cette semaine : ([\d,]+) s de mieux$/, function (m, a) { return "New best this week: " + dot(a) + " s faster"; }],
    [/^Meilleur tour cette semaine : ([\d,:]+) s$/, function (m, a) { return "Best lap this week: " + dot(a) + " s"; }],
    [/^(\d+) sessions? enregistrées?$/, function (m, n) { return plural(n, "session", "sessions") + " saved"; }],
    [/^(\d+) tours?$/, function (m, n) { return plural(n, "lap", "laps"); }],
    [/^Course · (\d+) tours?$/, function (m, n) { return "Race · " + plural(n, "lap", "laps"); }],
    [/^Entraînement$/, "Practice"],
    [/^meilleur$/, "best"], [/^moyenne (.+)$/, "average $1"], [/^total (.+)$/, "total $1"],
    [/^étape (\d+) \/ (\d+)$/, "step $1 / $2"],
    [/^Niveau à 2 m de la gate : (.+) dB · bruit ±(.+) dB$/, function (m, a, b) { return "Level 2 m from the gate: " + dot(a) + " dB · noise ±" + dot(b) + " dB"; }],
    [/^Réglage proposé pour (.+)$/, "Suggested setting for $1"],
    [/^À côté de la gate, le signal est presque aussi fort que dans la gate \(écart (.+) dB\) : la gate ne se distingue pas\. Place le récepteur au plus près du passage \(au sol sous la gate\) et blinde-le sur les côtés\.$/,
     function (m, a) { return "Next to the gate the signal is almost as strong as inside it (gap " + dot(a) + " dB): the gate doesn't stand out. Put the receiver as close as possible to the pass (on the ground under the gate) and shield its sides."; }],
    [/^Gate calibrée( pour (.+))? : entrée (.+) dB, sortie (.+) dB\.( Modèle « (.+) » enregistré\.)?$/, function (m, p, who, a, b, g, gn) {
      return "Gate calibrated" + (p ? " for " + who : "") + ": entry " + dot(a) + " dB, exit " + dot(b) + " dB." + (g ? " Gate model “" + gn + "” saved." : "");
    }],
    [/^Modèle de gate « (.+) » appliqué : entrée (.+) dB, sortie (.+) dB\.$/, function (m, g, a, b) { return "Gate model “" + g + "” applied: entry " + dot(a) + " dB, exit " + dot(b) + " dB."; }],
    [/^Écart faible \((.+) dB\) : la détection risque d'être fragile\. Rapproche le récepteur de la gate ou augmente la puissance du VTX si tu peux\.$/,
     function (m, a) { return "Small gap (" + dot(a) + " dB): detection may be unreliable. Move the receiver closer to the gate or raise the VTX power if you can."; }],
    [/^(?:(.+) : )?mesure du bruit…$/, function (m, who) { return (who ? who + ": " : "") + "measuring noise…"; }],
    [/^(?:(.+) : )?entrée (.+) dB, sortie (.+) dB · bruit (.+) dB · (?:passages ~(.+) dB|passages : (\d+)\/3 pour l'étalonnage)$/,
     function (m, who, e, x, n, p, k) {
       return (who ? who + ": " : "") + "entry " + dot(e) + " dB, exit " + dot(x) + " dB · noise " + dot(n) + " dB · " +
         (p ? "passes ~" + dot(p) + " dB" : "passes: " + k + "/3 to calibrate");
     }],
    [/^Vitesse :$/, "Speed:"],
  ];

  var norm = function (s) { return s.replace(/\s+/g, " ").trim(); };
  var MAP = new Map();
  PAIRS.forEach(function (p) { if (LANG === "fr") MAP.set(norm(p[0]), p[1]); else MAP.set(norm(p[1]), p[0]); });
  var PATS = LANG === "fr" ? PAT_FR : PAT_EN;

  function trLine(line) {
    var key = norm(line);
    if (!key || !/[A-Za-zÀ-ÿ]/.test(key)) return null;
    var hit = MAP.get(key);
    if (hit !== undefined) return hit;
    for (var i = 0; i < PATS.length; i++) {
      if (PATS[i][0].test(key)) return key.replace(PATS[i][0], PATS[i][1]);
    }
    return null;
  }
  function tr(text) {
    if (text.indexOf("\n") >= 0 && norm(text) !== "" && MAP.get(norm(text)) === undefined) {
      var changed = false, out = text.split("\n").map(function (l) { var t = trLine(l); if (t !== null) { changed = true; return t; } return l; });
      return changed ? out.join("\n") : null;
    }
    var t = trLine(text);
    if (t === null) return null;
    var lead = text.match(/^\s*/)[0], trail = text.match(/\s*$/)[0];
    return lead + t + trail;
  }
  window.C5T = function (s) { var t = trLine(s); return t === null ? s : t; };
  window.C5LANG = LANG;

  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, OPTION: 1 };
  var ATTRS = ["aria-label", "title", "placeholder"];
  function doText(n) {
    var p = n.parentNode;
    if (!p || SKIP[p.nodeName] || (p.closest && p.closest("[data-noi18n]"))) return;
    var t = tr(n.nodeValue);
    if (t !== null && t !== n.nodeValue) n.nodeValue = t;
  }
  function doAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      var v = el.getAttribute && el.getAttribute(ATTRS[i]);
      if (v) { var t = tr(v); if (t !== null && t !== v) el.setAttribute(ATTRS[i], t); }
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1 || SKIP[root.nodeName]) return;
    doAttrs(root);
    var w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    var n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) doText(n);
      else if (!SKIP[n.nodeName]) doAttrs(n);
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    var t = tr(document.title); if (t) document.title = t;
    walk(document.body);
    new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (m.type === "characterData") doText(m.target);
        else if (m.type === "attributes") doAttrs(m.target);
        else for (var k = 0; k < m.addedNodes.length; k++) walk(m.addedNodes[k]);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  });
})();
