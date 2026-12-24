# Suivi des versions — Chrono FPV

Une ligne par version produite. « Checkpoint » = commit Git du dépôt `Lesmafpv/chrono-fpv`
(ou du dépôt de travail pour les versions de développement). Les tests sont automatisés sauf mention
contraire. Les premiers essais sur le matériel (récepteur, Bluetooth, vol) datent de décembre 2026 : ils sont
indiqués ligne par ligne, déclarés par l'utilisateur.

| Version | Date | Checkpoint | Modifications | Tests (résultat) | Validation | APK |
|---|---|---|---|---|---|---|
| 3.10 | 12/12/2026 | 007f9a7 (dépôt de travail) | état de référence | — | dev | debug |
| 3.11 | 13/12/2026 | 847aab9 | sauvegarde auto, reprise, identifiants, historique 5 vues | JS + UI : OK | dev | debug |
| 3.12 | 13/12/2026 | 5f3f9c0 | sauvegarde complète, analyse de réception, refonte | JS + UI : OK | dev | debug |
| 3.13 | 13/12/2026 | 33c87fa | Coach FPV | 90 JS + 10 Android + UI : OK | dev | debug |
| 1.0 | 13/12/2026 | cf48f5a | signature de publication | idem 3.13 | non publiée seule | Chrono-FPV-1.0.apk |
| 1.0 bêta | 13/12/2026 | 8a4fe20 (GitHub) | badge bêta, README, licences | 90 JS + 10 Android + UI : OK | publiée (release supprimée) | Chrono-FPV-1.0-beta.apk |
| 1.0 bêta 2 | 13/12/2026 | ebba0cc (tag v1.0-beta2 sur 2ee5d9f) | mises à jour auto, conseil IPEX | 99 JS + 10 Android + UI : OK | **publiée** (GitHub, pre-release) | Chrono-FPV-1.0-beta2.apk |
| 1.1 bêta | 13/12/2026 | 569546c (branche bluetooth-1.1) | mode Bluetooth, firmwares bp3 + pont BLE | 99 JS + 10 Android + UI + firmware : OK | non publiée, matériel non testé | Chrono-FPV-1.1-beta.apk |
| 1.1.1 bêta | 14/12/2026 | voir ci-dessous (branche fiabilite-1.1.1) | horloge, calibration, historique, journal | 142/142 JS, 10/10 Android, 21 tests UI : OK | non publiée, matériel non testé | Chrono-FPV-1.1.1-beta.apk |
| 1.0 bêta 3 | 15/12/2026 | 3e961d3 (main) | accueil, tutoriel, commandes vocales, Bluetooth expérimental | 164 JS, 11 Android, UI : OK | **publiée** (pre-release) | Chrono-FPV-1.0-beta3.apk |
| 1.0 bêta 4 | 16/12/2026 | 822dc4e (branche beta4) | « Chrono reprendre », tutoriel vocal, firmware 1.3.1-bp4, annonce firmware | 164 JS, 11 Android, UI : OK | **publiée** (pre-release) | Chrono-FPV-1.0-beta4-test.2.apk |
| 1.0 RC1 | 16/12/2026 | voir ci-dessous (branche rc1) | Bluetooth fiabilisé, état du lien, Coach 4 onglets, historique par piste, sauvegarde Android | 164/164 JS, 16/16 Android, 40/40 UI, lint 0 erreur, firmware C5 OK | non publiée, **matériel non testé** | Chrono-FPV-1.0-rc1-test.apk |
| 1.0 RC1 + interface | 18/12/2026 | branche ui-reorg (locale) | page Chrono réorganisée, Record perso retiré de la page, page Outils de diagnostic, conseil retiré | 168 JS + Kotlin + lint + UI (t77 …) : OK, t8 déjà en échec avant | à valider | rc1 |
| 1.0 RC1 + détecteur Pic lissé | 18/12/2026 | branche ui-reorg (locale) | option « Pic lissé » (bêta) à côté du détecteur classique, mode comparaison | 177 JS + Kotlin + lint + UI (t77, t78 …) : OK ; essais en vol : aucun | à valider | rc1 |
| 1.0 RC1 + audit lots 1 et 2 | 22/12/2026 | branche ui-reorg (locale) | corrections AN-01, 02, 03, 04, 07, 08, 11, 12, 14 (partie), 40, 41 | 185 JS + Kotlin + lint + UI (t90, t91 …) : OK ; émulateur Android 11 pour AN-01 ; téléphone et vol : aucun | à valider | Chrono-FPV-1.0-rc1-interface23-test.apk |
| 1.0 RC1 + Pic lissé corrigé | 22/12/2026 | cbcfcd6, branche ui-reorg (locale) | AN-06 | 188 JS + UI : OK ; vol : aucun | à valider | Chrono-FPV-1.0-rc1-interface24-pic-lisse-test.apk |
| 1.0 RC1 + audit lot 3 | 22/12/2026 | branche ui-reorg (locale) | corrections AN-09, 10, 16, 20, 25, 26 | 188 JS + 24 Kotlin + lint + UI (t92 …) : OK ; émulateur Android 11 pour AN-16 ; téléphone, vol et flashage réel : aucun | à valider | Chrono-FPV-1.0-rc1-interface25-test.apk |
| 1.0 RC1 + audit lot 4 | 22/12/2026 | branche ui-reorg (locale) | corrections AN-13, 15, 18, 19, 24, 28, 29, 30, 31, 34, 35 | 188 JS + 26 Kotlin + lint + UI (t93 …) : OK ; émulateur Android 11 pour AN-18 et AN-31 ; téléphone et vol : aucun | à valider | Chrono-FPV-1.0-rc1-interface26-test.apk |
| 1.0 RC1 + audit lot 5 | 22/12/2026 | branche ui-reorg (locale) | corrections AN-21, 22, 23, 27, 32, 36 | 194 JS + 33 Kotlin + lint + UI (t94 …) : OK ; émulateur Android 11 (langue, notification, écoute vocale) ; téléphone et vol : aucun | à valider | Chrono-FPV-1.0-rc1-interface27-test.apk |
| 1.0 RC1 sans Pic lissé | 22/12/2026 | branche ui-reorg (locale) | option « Pic lissé » retirée, code en réserve | 194 JS + 33 Kotlin + lint + UI (t78, t83, t91 …) : OK ; téléphone et vol : aucun | à valider | Chrono-FPV-1.0-rc1-interface28-test.apk |
| 1.0 RC1 + calibration en vol | 22/12/2026 | branche ui-reorg (locale) | calibration de la gate en vol, filtre des autres endroits du circuit, ancienne calibration retirée | 190 JS + 33 Kotlin + lint + UI (t95 …) : OK ; vols simulés ; téléphone et vol : aucun | à valider | Chrono-FPV-1.0-rc1-interface29-test.apk |
| **1.0** | 22/12/2026 | tag v1.0 (main) | première version officielle : code de la 1.0 RC1 `interface29`, numéro de version 1.0 | 190 JS, 33 Kotlin, 62 tests d'interface, tests PC du pont XIAO, lint 0 erreur : OK ; Bluetooth, mise à jour Bluetooth et calibration en vol essayés par l'utilisateur | **publiée** | Chrono-FPV-1.0.apk |
| 1.0.1 | 24/12/2026 | main, release v1.0.1 | mise à jour par Bluetooth corrigée et accélérée, pont XIAO v13 | 194 JS + 34 Kotlin + lint + UI (t52, t71, t87, t88, t94, t95) + tests PC du pont : OK ; mises à jour Bluetooth du pont et de la C5 validées par le pilote avec la 1.1 bêta 5 (même pont) ; envoi lent (pont v9 à v12) : simulé seulement | publication demandée par le pilote le 24/12/2026 | Chrono-FPV-1.0.1.apk |

## 1.0 RC1 — détail des tests
- Référence avant modifications (bêta 4, mêmes tests) : JS 164/164, Kotlin 11/11, interface 39/39 (t24 à t71).
- Après : JS 164/164 ; Kotlin 16/16 (dont `BleLogicTest` 5 nouveaux) ; interface 40/40 (39 + `t72.py` nouveau, 16 vérifications) ;
  `lintRelease` : 0 erreur (2 erreurs `WrongConstant` présentes depuis la 1.1 corrigées), 17 avertissements de style ;
  firmware C5 1.3.1-bp4 (tests PC du dépôt FPVGate) : tous OK. Pont XIAO : aucun test automatique existant.
- Tests adaptés au regroupement du Coach : t47 (liste des onglets), t48 (programme sous Objectifs). t24 : lit `t8.py` à côté de lui.
- Différences de sortie avant/après dans t24, t29, t34, t40 : valeurs du faux récepteur qui dépendent de l'horloge ; les fichiers
  de détection et de chronométrage (`timer.html`, `c5-calib.js`, `c5-rx.js`, `c5-clock.js`, `c5-data.js`, `c5-coach.js`) sont
  identiques octet pour octet à la bêta 4.
- Non exécuté : tests instrumentés Android (pas de téléphone ni d'émulateur ici), tout essai Bluetooth/USB réel.


## 1.0 bêta 3 (nom provisoire 1.1.1 bêta) — détail
- Commits : `de63808` horloge, `a47ffd0` calibration, `c885bb4` historique, `6975533` journal et version (branche `fiabilite-1.1.1`).
- Modifications : 3 corrections + 1 nouvelle fonction (journal) ; fichiers : `timer.html`, `c5-extras.js`, `c5-data.js`,
  `c5-backup.js`, `MainActivity.kt`, `build.gradle.kts`, nouveaux `c5-clock.js`, `c5-calib.js`, 3 fichiers de tests JS.
- Tests : JS 142/142 (état initial 99/99) ; Android 10/10 (10/10) ; interface t24, t28, t29, t31, t34, t37, t38, t39,
  t40, t42-t46, t48-t53 : tous OK ; t47 (5 thèmes × 5 tailles × 20 pages) : aucun débordement, aucune erreur, aucun bouton trop petit.
- Ajouts après le premier checkpoint (même version, non publiée) : calibration à 2 m (`0fe7330`), Bluetooth refusé sans
  XIAO (`ecfa33b`), chrono en arrière-plan + voix prioritaire (`29c4764`), accueil compact + thème Compétition (voir git log).
  Tests de l'accueil : `tests-ui/t56.py` 46/46 ; t47 sur 6 thèmes × 5 tailles : aucun débordement, aucun bouton trop petit ;
  anciens tests d'interface relancés et comparés à la version précédente : seules différences attendues.
- Fenêtre de patch note avant la mise à jour : `c5-update.js` (`notesHtml`), `c5-extras.js`, `c5-themes.css` ;
  tests `update.test.mjs`, `tests-ui/t67.py` (OK), `t50.py` adapté (OK), t56/t59/t64 relancés : OK.
- Calibration « le bon côté du drone » (animation yaw + signal réel, flèche vers le centre aux coins) :
  tests `tests-ui/t68.py` (OK), t24/t56/t59 relancés (OK). `t14.py` est un ancien test qui ne correspond plus à
  l'interface (échoue aussi sans ce changement).
- Renommée **1.0 bêta 3** pour la publication (15/12/2026) : `versionName` `1.0-beta3`, versionCode 41, tag prévu
  `v1.0-beta3`. Les lignes « 1.1 bêta » et « 1.1.1 bêta » du tableau sont des étapes internes non publiées de cette version.
- APK : `Chrono-FPV-1.0-beta3.apk`, signé (SHA-256 du certificat `36:31:5D:…:FF:A2`), versionCode 41.
- Série 1.1.2 (interface), 2e lot, 18/12/2026, branche `ui-reorg`, non publiée : contour complet des cartes Chrono, gates par défaut « Gate N »,
  calibration avec messages visibles, retour vers le Chrono, pilotes (liste/sélection/suppression confirmée), tour minimum dans « Mode de session ».
  Tests : 177 JS, Kotlin, lint 0 erreur, UI complète OK (t79 ajouté ; t8 en échec avant et après). Essais physiques : aucun.
- Série 1.1.2 (interface), 3e lot, 18/12/2026, branche `ui-reorg`, non publiée : renommage et ajout de pilotes depuis les fiches, aide de branchement USB/Bluetooth,
  doublon diagnostic retiré, « Temps de tour minimum », suppression de fiches pilotes, Pistes dans « Pilotes et drones », saisie de la clé API retirée de l'interface
  (clé intégrée inchangée), niveau de réception cliquable vers l'antenne. Tests : t80 ajouté. Essais physiques : aucun.
- Série 1.1.2 (interface), 4e lot, 18/12/2026, branche `ui-reorg`, non publiée : thème « Compétition » renommé « Personnalisé » avec couleur de fond au choix
  (dégradé adaptatif, enregistré dans les préférences), barre « Démarrer » fixe en bas de l'écran Chrono (retirée au 5e lot). Tests : t81 ajouté. Essais physiques : aucun.
- Série 1.1.2 (corrections), 5e lot, 18/12/2026, branche `ui-reorg`, non publiée : Bluetooth sélectionnable sans boîtier (sélection distincte de la connexion), départ de course chronométré exactement au GO (1er passage = tour 1), onglet « Pilotes / Drones / Pistes », bouton « Démarrer » de nouveau en bas du contenu (barre fixe retirée). Tests : t54 adapté, t82 ajouté, test moteur course mis à jour. Essais physiques : aucun.
- Série 1.1.2 (corrections), 6e lot, 18/12/2026, branche `ui-reorg`, non publiée : couleur des boutons sélectionnés de « Mode de session » (repli sans color-mix), liste complète des pilotes dans le Coach FPV. Tests : t83 ajouté. Essais physiques : aucun.
- Série 1.1.2 (modifications), 7e lot, 19/12/2026, branche `ui-reorg`, non publiée : code source du pont XIAO retiré de l'APK (dossier `sources/` du dépôt), calibrage de la gate marqué bêta, conseil IPEX petit circuit remis. Tests : t51 réécrit, t84 ajouté. Essais physiques : aucun.
- Série 1.1.2 (conseils), 9e lot, 19/12/2026, branche `ui-reorg`, non publiée : conseils FPVGate pour la C5 en texte seul (case « N % du meilleur tour » (70 % par défaut, réglable, record de la piste choisie), note et aide canaux voisins dans l'assistant de calibration) ; calculs et détection inchangés ; test t86.
- Série 1.1.2 (pont Bluetooth), 10e lot, 20/12/2026, branche `ui-reorg`, non publiée : mise à jour du firmware du pont XIAO par Bluetooth (pont v9, partitions OTA, `OtaLogic`, bloc dans le flasheur) ; mise à jour de la C5 par la XIAO (protocole « Firmware update » de FPVGate, `lib/c5ota`) ; flash USB inchangé ; tests `test_otalogic`, `test_c5ota`, `OtaLogicTest`, t87 ; non essayées sur matériel.
- Série 1.1.2 (présentation), 8e lot, 19/12/2026, branche `ui-reorg`, non publiée : intitulés « Paramètres de session », « Mode de session », « Calibrer la gate ou utiliser un preset » harmonisés (flèche, police, accent). Tests : t85 ajouté. Essais physiques : aucun.

## Version web (PWA) — `docs/app/` — non publiée
- **Réalisé** : copie de la page du chrono (`timer.html` + scripts/CSS/polices) dans `docs/app/`, avec `manifest.webmanifest`, `sw.js` (cache hors ligne), `c5-web.js` (bandeau d'information fermable, inactif dans l'APK) et icônes. `noindex` pour ne pas concurrencer le site. Sources de l'APK inchangées ; firmwares et archives de boîtier non copiés.
- **Perdu par rapport à l'APK** : mise à jour des firmwares, commandes vocales hors ligne (Vosk), reconnexion Bluetooth automatique, minuteur en arrière-plan. Récepteur : WebUSB / Web Serial / Web Bluetooth, Chrome ou Edge uniquement.
- **Testé (automatisé, Chromium sans pont natif)** : page chargée sans erreur JavaScript, service worker actif, 47 fichiers en cache, rechargement hors ligne OK, bandeau fermable. **Non testé** : récepteur réel, téléphone, vol.
- Rien n'est poussé sur GitHub : la mise en ligne attend ta validation.
