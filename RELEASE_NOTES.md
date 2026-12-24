# Notes de version

À mettre à jour à chaque version. Langage simple, uniquement ce qui est réalisé et testé.
Le détail technique est dans `CHANGELOG.md`.

---

## Chrono FPV – Version 1.0.1 (24/12/2026)

Correctif pour le boîtier 2 cartes en Bluetooth. En câble USB, rien ne change.

**Corrections**
- Mise à jour par Bluetooth : elle pouvait échouer avec le message « empreinte différente ». C'est corrigé avec le nouveau pont XIAO v13.
- Bluetooth : une commande envoyée au boîtier pouvait parfois se perdre.

**Amélioré**
- **Mises à jour par Bluetooth bien plus rapides : au moins 65 % de temps en moins.** Le pont XIAO se met à jour en moins d'une minute, au lieu d'environ 3 minutes. La C5 en profite aussi.
- La version du pont installée est affichée, et vérifiée à la fin de la mise à jour.

**À faire si tu as le boîtier 2 cartes**
- Installe une fois le pont XIAO v13 par USB, boîtier éteint : *Réglages › Matériel et firmware › Mettre à jour un firmware*. Les mises à jour suivantes pourront se faire en Bluetooth.

---

## Chrono FPV – Version 1.0 (22/12/2026)

Première version officielle. Changements depuis la 1.0 bêta 4. Le détail technique de chaque étape de la 1.0 RC1 est dans `CHANGELOG.md`.

**Nouveautés**
- **Calibration de la gate en vol (bêta)** : 5 tours normaux suffisent, l'appli apprend à reconnaître ta gate et à ignorer les endroits du circuit qui passent tout près.
- Résultat de calibration : courbe du vol, passages reconnus, temps au tour et conseils si la gate se détache mal.
- Coach FPV en 4 onglets plus clairs : Vue d'ensemble, Analyse, Objectifs, Progression.
- Historique : tableau « Par piste » avec record, médiane et régularité.
- Temps de tour minimum réglable à un pourcentage de ton meilleur tour.
- Thème « Personnalisé » : couleur de fond au choix (remplace « Compétition »).
- Animation d'ouverture, désactivable dans les réglages.
- L'appli s'appelle maintenant « Chrono FPV » sous son icône.

**Bluetooth (boîtier 2 cartes)**
- Le mode Bluetooth n'est plus expérimental : il a été testé et validé sur le matériel.
- Liaison plus fiable et plus rapide, jusqu'à 500 mesures par seconde.
- Reconnexion automatique et bouton « Rechercher le boîtier maintenant ».
- Voyant de qualité de la liaison et page de diagnostic.
- Mise à jour de la C5 et du pont XIAO sans câble. La mise à jour par USB reste disponible.

**Interface**
- Améliorations de l'interface utilisateur.
- Pilotes : ajout, renommage et suppression simplifiés.
- Pilotes, drones et pistes réunis dans un seul onglet.
- Aide au branchement adaptée au mode choisi, USB ou Bluetooth.
- Accès direct au choix de l'antenne depuis le niveau de réception.
- Meilleur affichage en paysage à 3 et 4 pilotes, et avec une grande police.

**Corrections**
- De nombreux bugs ont été résolus dans toute l'appli, pour la rendre plus stable et plus fiable.
- Course « Premier à N tours » : le chrono démarre au GO, et ce premier tour ne compte plus dans les records.
- Pas de GO si le récepteur n'envoie aucune mesure.
- Une course interrompue reprend au bon temps.
- Les canaux des pilotes sont renvoyés si le récepteur ne les a pas reçus.
- Branchement USB : la connexion automatique ne se coupe plus toute seule.
- La touche Retour ne ferme plus l'appli pendant une session.
- Historique et sauvegardes mieux protégés, même si le stockage est plein.
- Annonces à plusieurs pilotes : elles ne se coupent plus entre elles.
- Commandes vocales plus fiables, écran éteint compris.
- Version anglaise complétée.

**À savoir**
- Tes pilotes, ton historique, tes réglages et tes gates sont conservés.
- Boîtier 2 cartes : le nouveau firmware du pont XIAO (v9) s'installe une première fois par USB.
- La version web est aussi passée en 1.0 (22/12/2026).

---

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

## Version web (PWA) — `docs/app/` — publiée sur le site le 19/12/2026 (essai)
- **Réalisé** : copie de la page du chrono (`timer.html` + scripts/CSS/polices) dans `docs/app/`, avec `manifest.webmanifest`, `sw.js` (cache hors ligne), `c5-web.js` (bandeau d'information fermable, inactif dans l'APK) et icônes. `noindex` pour ne pas concurrencer le site. Sources de l'APK inchangées ; firmwares et archives de boîtier non copiés.
- **Perdu par rapport à l'APK** : mise à jour des firmwares, commandes vocales hors ligne (Vosk), reconnexion Bluetooth automatique, minuteur en arrière-plan. Récepteur : WebUSB / Web Serial / Web Bluetooth, Chrome ou Edge uniquement.
- **Testé (automatisé, Chromium sans pont natif)** : page chargée sans erreur JavaScript, service worker actif, 47 fichiers en cache, rechargement hors ligne OK, bandeau fermable. **Non testé** : récepteur réel, téléphone, vol.
- Rien n'est poussé sur GitHub : la mise en ligne attend ta validation.
