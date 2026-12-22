# Notes de la prochaine mise à jour Android

À mettre à jour à chaque version. Langage simple, uniquement ce qui est réalisé et testé.
Le détail technique est dans `CHANGELOG.md`.

---

## Chrono FPV – Version 1.0 RC 1 (Release Candidate, pas encore publiée)

**Calibration de la gate en vol (version de test, non essayée sur téléphone ni en vol)**
- Nouvelle calibration : tu fais 5 tours normaux, tu dis combien de fois tu es passé dans la gate, et l'appli apprend à la reconnaître. Elle remplace la calibration avec le drone tenu à la main.
- Petits circuits : l'appli apprend aussi les endroits qui passent tout près de la gate, pour les ignorer et éviter les faux tours.
- Le résultat montre ton vol, les passages reconnus et tes temps, dit si la gate se détache bien et conseille quoi changer.
- Une calibration par pilote ; tes anciennes gates restent utilisables.
- Tutoriel et aides mis à jour.

**Fiabilité (corrections de l'audit, version de test, non essayée sur téléphone)**
- L'historique est récupéré depuis sa copie de secours si le stockage de l'appli a été vidé.
- Stockage plein : tes sessions sont gardées et un message te prévient.
- Restaurer une sauvegarde remplace vraiment toutes les données.
- Reprendre une course interrompue : le chrono repart au bon endroit.
- « Premier à N tours » : le tour du départ compte pour la course, mais plus pour les records ni les moyennes.
- Fin du temps et compte à rebours : plus de tour perdu quand la gate est franchie au mauvais moment.
- « 3 consécutifs » : calculé session par session.
- Branchement USB : la connexion automatique ne se coupe plus toute seule.
- Pendant une session : la touche Retour, la mise à jour d'un firmware ou un changement de taille du texte ne peuvent plus l'interrompre.
- Mise à jour d'un firmware par USB : « Annuler » avant l'écriture laisse la carte intacte.
- Coach : la liste des programmes est de nouveau lisible.
- Course : pas de GO si le récepteur n'envoie aucune mesure ; un message explique quoi vérifier.
- Calibration à plusieurs pilotes : la gate du premier n'est plus écrasée par celle du deuxième.
- Bluetooth : débrancher une carte USB du téléphone ne coupe plus la liaison.
- Messages plus clairs : autorisation Bluetooth refusée, clé de téléchargement refusée, Android System WebView trop ancien.
- Affichage : paysage à 3 et 4 pilotes, « Grand chrono » et grandes polices.
- Annonces : la musique revient même si la voix du téléphone échoue.
- Course à plusieurs : les annonces ne se coupent plus entre elles et toutes les arrivées sont annoncées.
- Commandes vocales plus fiables : micro occupé par une autre appli, écran éteint, démarrages rapprochés.
- Version anglaise complétée ; au premier lancement, l'appli suit la langue du téléphone.

**Mise à jour du pont XIAO par Bluetooth (10e lot, essayée sur le matériel)**
- Nouveau bloc « Pont XIAO en Bluetooth » dans « Mettre à jour un firmware » : envoi du firmware du pont sans câble, avec vérification d'intégrité ; en cas d'échec le boîtier garde son firmware.
- Une écriture par USB du pont v9 est nécessaire une première fois ; le flash USB reste inchangé.
- Nouveau voyant de qualité de la liaison Bluetooth dans l'en-tête (vert excellente, vert clair bonne, jaune moyenne, orange faible, rouge mauvaise).
- Bouton « Mettre à jour la C5 » : envoi du firmware de la C5 par la XIAO, sans fils BOOT/RESET, avec retour automatique à l'ancienne image si la nouvelle n'est pas validée. Si l'envoi échoue, la C5 garde son firmware mais il peut falloir couper puis remettre son alimentation.

**Conseils FPVGate pour la C5 (9e lot, version de test)**
- Temps de tour minimum : case « Régler à N % de votre meilleur tour » (50 à 95 %, 70 % par défaut), basée sur le record de la piste choisie (décochée par défaut ; un réglage à la main la décoche).
- Assistant « Calibrer la gate » : aide sur les canaux voisins (IMD6, puissance en pit).

**Présentation (8e lot, version de test)**
- Page Chrono : « Paramètres de session », « Mode de session » et « Calibrer la gate ou utiliser un preset » ont le même style (flèche et couleur d'accent).

**Modifications (7e lot, version de test)**
- Le code source du pont XIAO n'est plus dans l'appli (il reste sur GitHub) ; la communication avec le pont est inchangée.
- Le calibrage de la gate est marqué « BÊTA ».
- Le conseil pour les petits circuits (prise IPEX) est de retour dans Matériel et firmware › Antenne.

**Corrections (6e lot, version de test)**
- Mode de session : le bouton sélectionné change de couleur même sur un WebView ancien.
- Coach FPV : tous les pilotes enregistrés sont proposés ; les conseils utilisent les données du pilote choisi.

**Corrections (5e lot, version de test)**
- Bluetooth : le bouton sélectionne le mode tout de suite, même sans boîtier (le message « Mode Bluetooth impossible » reste affiché) ; l'aide de branchement est accessible sans connexion. Idem dans Matériel et firmware.
- Course « Premier à N tours » : le chrono démarre exactement au GO ; le premier passage dans la gate est un passage normal (fin du tour 1). N tours = N passages après le GO.
- L'onglet « Pilotes et drones » devient « Pilotes / Drones / Pistes ».

**Nouveau (interface, 4e lot, version de test)**
- Le thème « Compétition » devient « Personnalisé » : même look, avec la couleur de fond de ton choix (Réglages › Affichage et voix). Le dégradé s'adapte à ta couleur et elle est gardée au redémarrage.
- Le bouton « Démarrer » est tout en bas de la page Chrono (il faut faire défiler jusqu'en bas) ; pas de barre fixe (annulé au 5e lot).

**Nouveau (interface, 3e lot, version de test)**
- Pilotes : on peut renommer un emplacement, et ajouter un pilote depuis une fiche déjà enregistrée ou avec un nom générique.
- « Comment brancher le récepteur ? » suit le mode choisi (USB ou Bluetooth).
- Fiches pilotes : suppression avec confirmation ; les sessions sont conservées.
- Les pistes se gèrent dans Réglages › Pilotes et drones.
- Un toucher sur le niveau de réception (en haut à droite) ouvre le choix de l'antenne.
- La clé API firmware n'est plus à gérer dans l'interface (elle est incluse dans l'appli).
- « Temps de tour minimum » remplace « Tour minimum ». Le doublon « Outils de diagnostic » de Matériel et firmware est retiré.

**Nouveau (interface, version de test, non volée)**
- Contour lumineux complet autour de toutes les cartes de la page Chrono.
- Pilotes : liste, sélection et suppression (avec confirmation) directement sur la page Chrono ; l'historique est conservé.
- « Tour minimum » est maintenant dans « Mode de session ».
- Calibrer une gate : messages clairs si impossible ; chaque calibration propose un nom « Gate N » pour apparaître dans la liste.
- Le retour depuis une option ouverte depuis le Chrono revient au Chrono.

**Nouveau**
- Animation d'ouverture de 3 secondes au lancement de l'appli, avec son (ta musique baisse le temps de l'animation). Elle peut se désactiver
  pour les démarrages suivants dans Réglages › Affichage et voix › « Au démarrage ».

**Améliorations**
- Page Chrono réorganisée : « Paramètres de session » (drone, gate, piste, pilotes), puis « Mode de session », puis « Calibrer la gate ou utiliser un preset » (calibrage, sensibilité, tour minimum). La carte « Record perso » n'est plus affichée sur cette page (tes records sont conservés).
- Réglages : nouvelle page « Outils de diagnostic » (diagnostic USB, liaison, puissance Bluetooth, niveau de la C5, test Wi-Fi OSD), avec un retour vers « Matériel et firmware ».
- Le conseil « Petit circuit et petites gates » est retiré.
- Bluetooth plus fiable : reconnexion automatique de plus en plus espacée (jusqu'à 30 minutes) quand le boîtier s'éteint
  ou sort de portée, reprise dès que le Bluetooth du téléphone est réactivé, et bouton « Rechercher le boîtier
  maintenant ». Les commandes envoyées au boîtier sont vérifiées et renvoyées si besoin ; une commande perdue est signalée.
- Accueil : l'état de la connexion se lit d'un coup d'œil (câble USB, Bluetooth et nom du boîtier, recherche,
  reconnexion, Bluetooth du téléphone désactivé, erreur). « Liaison muette » si le boîtier répond mais plus la C5.
- Réglages › Matériel : état détaillé de la connexion, version du pont XIAO et diagnostic Bluetooth.
- Coach : 4 onglets au lieu de 6 (Vue d'ensemble, Analyse, Objectifs, Progression). Rien n'a été retiré : le programme
  est avec les objectifs, l'historique des recommandations avec l'analyse.
- Historique : pour un pilote, sur toutes les pistes, un tableau « Par piste » (record, médiane, régularité).
- Le nom sous l'icône de l'appli devient « Chrono FPV » (au lieu de « FPVGate Timer »).

**Corrections**
- Bluetooth : une seule tentative de reconnexion après une coupure ; un envoi sans réponse pouvait bloquer tous les
  suivants ; un échec de recherche s'affichait comme « aucun boîtier trouvé ».
- Sauvegarde Android de l'appli : elle était abandonnée une fois le module vocal installé (trop volumineux). Le module
  vocal et les firmwares, qui se retéléchargent, ne sont plus sauvegardés.
- Android 8 à 11 : la recherche Bluetooth explique qu'il faut activer la localisation du téléphone.
- Appli en anglais : l'en-tête affichait encore « Lap Timer » et le Coach restait en français. Tout est maintenant traduit.
- Écran du chrono : un nom de pilote long ne se coupe plus en deux.
- Canaux des pilotes : si la C5 ne les a pas reçus (boîtier allumé juste avant la connexion, redémarrage de la C5), elle restait sur sa liste par défaut et ne suivait le pilote que sur une case sur huit. L'appli le voit maintenant aux mesures reçues et renvoie les canaux.
- Bluetooth (pont XIAO v8, à reflasher sur la XIAO) : le pont jetait une grande partie des mesures quand la liaison saturait, d'où des passages manqués et du retard. Il lit maintenant la C5 bien plus vite, ne transmet plus en double les mesures d'un même pilote (jusqu'à 4 fois moins de données, la mesure de la C5 ne change pas), adapte son débit à ce que le Bluetooth fait passer en gardant chaque pic de passage, n'allume son Wi-Fi (OSD des lunettes) que quand l'OSD est utilisé, et règle sa puissance Bluetooth selon la distance du téléphone (elle émettait toujours au plus fort, juste à côté de la C5).

**À savoir**
- Le mode Bluetooth du boîtier 2 cartes a été essayé sur le matériel et fonctionne, mise à jour des firmwares comprise : il n'est plus expérimental.
- Si tu as la 1.0 bêta 4, tes pilotes, ton historique et tes réglages sont conservés.

---

*English*

**New**
- 3-second opening animation with sound when the app starts (your music is lowered meanwhile). It can be turned off for the
  next launches in Settings › Display and voice › "At startup".

**Improvements**
- More reliable Bluetooth: automatic reconnection, more and more spaced out (up to 30 minutes), when the box switches off
  or goes out of range, resuming as soon as the phone's Bluetooth is back on, and a "Search for the box now" button.
  Commands sent to the box are checked and resent if needed; a lost command is reported.
- Home: the connection status is clear at a glance (USB cable, Bluetooth and box name, searching, reconnecting, phone
  Bluetooth off, error). "No readings" when the box answers but the C5 doesn't.
- Settings › Hardware: detailed connection status, XIAO bridge version and Bluetooth diagnostic.
- Coach: 4 tabs instead of 6 (Overview, Analysis, Goals, Progress). Nothing was removed: the programme is with the goals,
  the recommendation history with the analysis.
- History: for one pilot, across all tracks, a "By track" table (best, median, consistency).
- The name under the app icon is now "Chrono FPV" (instead of "FPVGate Timer").

**Fixes**
- Bluetooth: only one reconnection attempt after a drop; a send without answer could block all the following ones; a
  search failure showed as "no box found".
- Android backup of the app: it was dropped once the voice module was installed (too large). The voice module and the
  firmwares, which download again, are no longer backed up.
- Android 8 to 11: the Bluetooth search explains that the phone's location must be on.
- App in English: the header still showed "Lap Timer" and the Coach stayed in French. Everything is now translated.
- Timer screen: a long pilot name no longer wraps onto two lines.
- Pilot channels: if the C5 missed them (box switched on just before connecting, C5 restart), it stayed on its default list and followed the pilot on only one slot in eight. The app now spots it from the readings and sends the channels again.
- Bluetooth (XIAO bridge v8, reflash the XIAO): the bridge threw away a large share of the readings when the link was saturated, so passes were missed and readings lagged. It now reads the C5 much faster, no longer sends duplicate readings of the same pilot (up to 4 times less data, the C5's measurement is unchanged), follows what Bluetooth can carry while keeping every pass peak, only turns its Wi-Fi (goggles OSD) on when the OSD is in use, and sets its Bluetooth power from the phone's distance (it always transmitted at full power, right next to the C5).

**Good to know**
- Bluetooth mode for the 2-board box has been tried on hardware and works, firmware updates included: it is no longer experimental.
- Coming from 1.0 beta 4, your pilots, history and settings are kept.

## Chrono FPV – Version 1.0 bêta 4

**Nouveau**
- « Chrono reprendre » : après un arrêt par « Chrono stop », cette commande vocale relance une nouvelle
  session avec les mêmes réglages, sans toucher le téléphone. L'appli continue d'écouter pendant 5 minutes
  tant que l'écran des résultats est affiché, même écran éteint. Le bouton « Arrêter » coupe l'écoute plus
  tôt.
  Après un arrêt au doigt (« Maintenir pour arrêter »), l'écoute s'arrête tout de suite : la relance se fait
  alors au doigt avec « Recommencer ».
  Pendant une pause, « Chrono reprendre » fait repartir la session, comme « Chrono go ».
- Tutoriel des commandes vocales : à la fin de l'installation du module vocal, un tutoriel lu à voix haute
  explique les mots à dire et les règles (pause, arrêt à la voix ou au doigt, relance). Il se rejoue à tout
  moment depuis Réglages › Affichage et voix › « Comment ça marche ? ».
- Nouveau firmware du récepteur annoncé au démarrage : quand Louis Hitchcock publie une nouvelle version
  officielle de FPVGate C5MK, une fenêtre l'annonce une seule fois, avec ses notes de version et ce que ça
  change pour ta C5 (déjà à jour, à mettre à jour, ou firmware modifié Bluetooth à garder). Le bouton
  « Mettre à jour la C5 » ouvre directement l'installateur.

**Améliorations**
- Firmware modifié inclus dans l'appli : passage en 1.3.1-bp4, basé sur la nouvelle version officielle
  FPVGate C5MK 1.3.1 de Louis Hitchcock (diagnostics de la liaison et correctifs).
- La 1.3.1 officielle gère maintenant l'OSD par le boîtier et le choix d'antenne. Le firmware modifié ne
  sert donc plus qu'au Bluetooth du boîtier 2 cartes : l'installateur et les guides le disent clairement.

**À savoir**
- Le mode Bluetooth du boîtier 2 cartes **n'a toujours pas été testé sur le matériel : il reste
  expérimental**.
- Les commandes vocales restent en option : rien n'est téléchargé et le micro n'est jamais écouté tant que
  tu ne les actives pas.
- Si tu as la 1.0 bêta 3, la mise à jour te sera proposée dans l'appli. Tes pilotes, ton historique et tes
  réglages sont conservés.
- Version bêta : merci de signaler tout problème dans les issues GitHub.

---

*English*

**New**
- "Chrono restart": after a stop by "Chrono stop", this voice command starts a new session with the same
  settings, without touching the phone. The app keeps listening for 5 minutes while the results screen is
  shown, even with the screen off. The "Stop" button ends listening sooner.
  After a stop by touch ("Hold to stop"), listening ends at once: you then restart by touch with
  "Go again".
  During a pause, "Chrono restart" resumes the session, like "Chrono go".
- Voice commands tutorial: once the voice module is installed, a spoken tutorial explains the words to say
  and the rules (pause, stopping by voice or by touch, restarting). Replay it at any time from
  Settings › Display and voice › "How does it work?".
- New receiver firmware announced at startup: when Louis Hitchcock publishes a new official FPVGate C5MK
  version, a window announces it once, with his release notes and what it means for your C5 (already up to
  date, to be updated, or modified Bluetooth firmware to keep). The "Update the C5" button opens the
  installer directly.

**Improvements**
- Modified firmware bundled with the app: moves to 1.3.1-bp4, based on Louis Hitchcock's new official
  FPVGate C5MK 1.3.1 (link diagnostics and fixes).
- The official 1.3.1 now handles the OSD through the box and the antenna choice. The modified firmware is
  therefore only needed for the Bluetooth of the 2-board box: the installer and guides now say so clearly.

**Good to know**
- The Bluetooth mode of the 2-board box **has still not been tested on hardware: it remains
  experimental**.
- Voice commands stay optional: nothing is downloaded and the microphone is never used until you turn them
  on.
- If you have 1.0 beta 3, the update will be offered in the app. Your pilots, history and settings are
  kept.
- Beta version: please report any problem in the GitHub issues.

## Chrono FPV – Version 1.0 bêta 3

**Nouveau**
- Nouvel accueil compact : récepteur, pilotes, calibration, mode et format de course, réglages, tout tient
  sur un écran de cartes claires, même avant de brancher le récepteur.
- Nouveau thème « Compétition » (bleu nuit, bleu électrique et violet). Ton thème et ta couleur actuels sont
  gardés.
- Tutoriel guidé avec la voix : 9 étapes sur les vrais écrans, proposé une fois au lancement et disponible
  dans Réglages › À propos et support. Des icônes ⓘ réexpliquent chaque fonction à tout moment.
- Carte neuve sans firmware : l'appli le détecte et guide pas à pas l'installation du firmware (avec le
  conseil de regarder si un firmware custom existe), redémarre la carte toute seule puis lance le tutoriel.
- Commandes vocales hors ligne, en option : « Chrono pause » pour changer de batterie en entraînement,
  « Chrono go » pour repartir, « Chrono stop » deux fois pour arrêter. En français ou en anglais selon la
  langue du téléphone.
  **Le module vocal n'est ajouté que si tu l'acceptes** (Réglages › Affichage et voix › Commandes vocales) : tant
  que tu ne l'actives pas, rien n'est téléchargé, aucune autorisation micro n'est demandée et le micro
  n'est jamais écouté. À l'activation, l'appli télécharge une seule fois le modèle de ta langue (environ
  42 Mo) et demande l'accès au micro. Tu peux supprimer le modèle à tout moment.
- Mode Bluetooth pour le boîtier 2 cartes (C5-Zero + XIAO ESP32-S3), sans câble entre le récepteur et le
  téléphone. **Pas encore testé sur le matériel : à considérer comme expérimental.** Il ne s'active que si
  la carte XIAO répond ; sinon l'appli reste en USB et explique quoi vérifier.

**Améliorations**
- Le chrono continue en arrière-plan pendant une session (musique, YouTube, écran éteint), avec une
  notification « Chrono en cours ».
- La voix passe devant la musique : le son des autres applis baisse pendant chaque annonce (ou se met en
  pause, au choix), et le volume de la voix se règle jusqu'à 300 %.
- Calibration : la première mesure se fait à 2 m de la gate (au lieu de 10 m), mieux adaptée aux petits
  circuits.
- Calibration : avant de commencer, une animation montre comment trouver le côté de ton drone qui émet le
  plus, avec ton vrai signal en direct. Aux 4 coins, une flèche rappelle de tourner ce côté vers le centre
  de la gate.
- Calibration plus sûre : elle n'est validée que si les réglages détectent vraiment les passages, et elle
  explique pourquoi elle échoue. Quand une gate calibrée est utilisée, ses seuils remplacent l'option
  sensibilité à l'accueil.
- Chronométrage plus fiable si le récepteur redémarre ou si la liaison est coupée : un tour qui ne peut pas
  être mesuré n'est jamais inventé.
- Historique mieux protégé : une session abîmée est mise de côté et signalée, jamais effacée.
- Avant chaque mise à jour, une fenêtre affiche les nouveautés ; le téléchargement ne démarre que si tu
  appuies sur « Mettre à jour ».

**Corrections**
- Après un redémarrage du récepteur, les passages suivants pouvaient ne plus être comptés.
- Une calibration pouvait être annoncée réussie alors que le centre de la gate ne déclenchait pas.
- Une session mal enregistrée pouvait disparaître de l'historique, et une sauvegarde exportée pouvait
  refuser de se restaurer.

**À savoir**
- Si tu as la 1.0 bêta 2, la mise à jour te sera proposée dans l'appli. Tes pilotes, ton historique et tes
  réglages sont conservés.
- L'appli passe d'environ 4 à 11 Mo, car elle contient le moteur de reconnaissance vocale (inactif tant que
  tu n'actives pas les commandes vocales).
- Version bêta : merci de signaler tout problème dans les issues GitHub.

---

*English*: New compact home screen and a "Competition" theme (your theme and colour are kept). Guided voice tour (9 steps on the real screens) with ⓘ help icons. New boards without firmware are detected and you are guided through the firmware install. Optional offline voice commands ("Chrono pause", "Chrono go", "Chrono stop" twice), in French or English depending on your phone language. **The voice module is only added if you turn it on**: until then nothing is downloaded, no microphone permission is asked and the microphone is never used; turning it on downloads your language model once (about 42 MB). Bluetooth mode for the 2-board box: **not yet tested on hardware, experimental**. Timing keeps running in the background (music, YouTube, screen off), the voice ducks other apps and goes up to 300 % volume. Calibration starts 2 m from the gate, shows how to find your quad's strongest side, and only succeeds when the thresholds really detect passes. More reliable timing after receiver restarts, protected session history, and a release notes window before each update. The app grows from about 4 to 11 MB (speech engine, inactive until enabled). Coming from 1.0 beta 2: the update is offered in the app and your data is kept.

## Version web (PWA) — `docs/app/` — non publiée
- **Réalisé** : copie de la page du chrono (`timer.html` + scripts/CSS/polices) dans `docs/app/`, avec `manifest.webmanifest`, `sw.js` (cache hors ligne), `c5-web.js` (bandeau d'information fermable, inactif dans l'APK) et icônes. `noindex` pour ne pas concurrencer le site. Sources de l'APK inchangées ; firmwares et archives de boîtier non copiés.
- **Perdu par rapport à l'APK** : mise à jour des firmwares, commandes vocales hors ligne (Vosk), reconnexion Bluetooth automatique, minuteur en arrière-plan. Récepteur : WebUSB / Web Serial / Web Bluetooth, Chrome ou Edge uniquement.
- **Testé (automatisé, Chromium sans pont natif)** : page chargée sans erreur JavaScript, service worker actif, 47 fichiers en cache, rechargement hors ligne OK, bandeau fermable. **Non testé** : récepteur réel, téléphone, vol.
- Rien n'est poussé sur GitHub : la mise en ligne attend ta validation.
