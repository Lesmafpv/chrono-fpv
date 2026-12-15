# Notes de la prochaine mise à jour Android

À mettre à jour à chaque version. Langage simple, uniquement ce qui est réalisé et testé.
Le détail technique est dans `CHANGELOG.md`.

---

## Chrono FPV – Version 1.1.1 bêta (en préparation, pas encore publiée)

**Nouveau**
- Commandes vocales hors ligne (option) : « Chrono pause » pour changer de batterie en entraînement,
  « Chrono go » pour repartir, « Chrono stop » deux fois pour arrêter. Le modèle de reconnaissance (42 Mo)
  se télécharge une fois à l'activation.
- Tutoriel guidé avec la voix : 9 étapes sur les vrais écrans pour découvrir l'appli, proposé au premier
  lancement et disponible dans Réglages › À propos et support. Icônes ⓘ pour réentendre l'explication
  d'une fonction à tout moment.
- Nouvel accueil plus compact : récepteur, pilotes, calibration, mode et format de course, réglages, tout
  tient sur un écran de cartes claires, même avant de brancher le récepteur.
- Nouveau thème « Compétition » (bleu nuit, bleu électrique et violet). Ton thème et ta couleur actuels sont
  gardés ; la couleur perso colore aussi tout le nouvel accueil.
- Mode Bluetooth pour le boîtier 2 cartes (C5-Zero + XIAO ESP32-S3) : plus besoin de câble entre le
  récepteur et le téléphone. *Version bêta : pas encore essayée sur le matériel.*
  Le mode Bluetooth ne s'active que si la carte XIAO ESP32-S3 du boîtier répond ; sinon l'appli reste en USB
  et explique quoi vérifier.

**Améliorations**
- Avant chaque mise à jour, une fenêtre affiche les nouveautés de la version (en français ou en anglais selon
  la langue de l'appli) ; le téléchargement ne démarre que si tu appuies sur « Mettre à jour ».
- Le chrono continue pendant une session même si tu passes sur une autre appli (musique, YouTube) ou si tu
  éteins l'écran : une notification « Chrono en cours » s'affiche jusqu'à la fin de la session.
- Les annonces vocales passent devant la musique : le son des autres applis baisse le temps de chaque phrase
  (ou se met en pause, au choix).
- Volume de la voix réglable jusqu'à 300 % pour l'entendre par-dessus la musique.
- Chronométrage plus fiable si le récepteur redémarre ou si la liaison est coupée : les temps restent justes,
  et un tour qui ne peut pas être mesuré n'est jamais inventé.
- Calibration de la gate plus sûre : elle n'est validée que si les réglages détectent vraiment les passages,
  et elle explique précisément pourquoi elle échoue (signal trop faible, trop bruité, saturé, point incohérent…).
- Calibration : avant de commencer, une animation montre comment trouver le côté de ton drone qui émet le
  plus (le drone pivote, la courbe du signal monte et descend), avec ton vrai signal en direct et le meilleur
  niveau atteint. Pour les 4 coins, une flèche rappelle de tourner ce côté vers le centre de la gate.
- Calibration adaptée aux petits circuits : la première mesure se fait à 2 m de la gate (au lieu de 10 m),
  ce qui donne des seuils proches du niveau réel en vol.
- Historique des sessions mieux protégé : une session abîmée n'est plus jamais effacée, elle est mise de côté
  et signalée ; une copie de sécurité est gardée en permanence sur le téléphone.

**Corrections**
- Après un redémarrage du récepteur, les passages suivants pouvaient ne plus être comptés.
- Une calibration pouvait être annoncée réussie alors que le centre de la gate ne déclenchait pas.
- Une session mal enregistrée pouvait disparaître de l'historique sans prévenir, et une sauvegarde exportée
  pouvait refuser de se restaurer.

**À savoir**
- Si tu as la 1.0 bêta 2 : la mise à jour te sera proposée dans l'appli.
- Version bêta : merci de signaler tout problème dans les issues GitHub.

---

*English*: Calibration now shows how to find your quad's strongest side (yaw animation + live signal) and to point it at the gate centre for the corners. Release notes window before each update (download only starts when you tap “Update”). Offline voice commands (option): “Chrono pause”, “Chrono go”, “Chrono stop” (twice). Guided voice tour (9 steps on the real screens) and ⓘ help icons. New compact home screen and a "Competition" theme (your theme and colour are kept). Timing keeps running in the background during a session (music, YouTube, screen off), and voice
announcements lower the other apps' sound. Bluetooth mode for the 2-board box (beta, not yet tried on hardware). More reliable timing when the
receiver restarts or the link drops (no invented lap times), safer gate calibration with clear reasons when it
fails (first measurement now 2 m from the gate instead of 10 m, for small tracks), and a protected session history (damaged sessions are set aside, never deleted).
