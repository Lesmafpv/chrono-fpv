# CHANGELOG — Chrono FPV

Journal technique permanent de toutes les évolutions. Règles :
1. chaque modification est ajoutée **au moment où elle est faite** ;
2. les anciennes versions ne sont jamais supprimées ni réécrites pour paraître meilleures ;
3. on distingue ce qui est **réalisé** de ce qui est seulement **proposé** ;
4. on distingue les **tests automatisés** des **essais physiques** ;
5. tout ce qui n'a pas été essayé sur du matériel réel est indiqué comme tel.

Les versions 3.10 à 3.13 sont des versions de développement (numérotation interne, APK de test).
Les dates des versions anciennes sont celles des commits du dépôt.

---

## Version web 1.0 — `docs/app/` — 22/12/2026
- Refaite à partir de la page de l'appli 1.0 par un nouvel outil, `tools/version_web.py` (copie de `app/src/main/assets`, différences web écrites dans l'outil, cache hors ligne numéroté tout seul ; `--verifier` dit si elle est à jour). L'APK et ses sources ne changent pas.
- **Nouveau dans la version web** : toute la 1.0 (calibration en vol, Coach en 4 onglets, historique par piste, thème « Personnalisé », corrections). Sauvegarde, restauration, export CSV de l'historique, « Envoyer le signal du vol » et STL des boîtiers y fonctionnent : ces boutons étaient sans effet. Copies de sécurité gardées dans le navigateur (3 dernières), ou téléchargées si le stockage est plein.
- **Réservé à l'appli Android, grisé et expliqué au toucher** : Bluetooth, mise à jour des firmwares, diagnostic USB, commandes vocales, volume de la musique des autres applis.
- **Testé (automatisé, Chromium)** : `tests-ui/web.py` (récepteur simulé vu comme un port WebUSB : course, calibration en vol, séance, sauvegarde et restauration, hors ligne, anglais) et passage de l'ancienne version web à la nouvelle avec ses données. **Non testé** : vrai récepteur et vrai téléphone.

## 1.0.1 — correctif (versionName `1.0.1`, versionCode 50), branche `correctif-1.0.1`, préparée le 24/12/2026

- **Problème** : avec les ponts XIAO v9 (celui de la 1.0) à v12, une mise à jour par Bluetooth du pont ou de la C5 pouvait échouer, avec le message « empreinte différente ». La carte gardait son firmware. **Cause** : la bibliothèque BLE d'Arduino 3.3.x lit chaque écriture un intervalle radio + 5 ms trop tard et prend alors la dernière valeur reçue ; si le paquet suivant est déjà là, un paquet est perdu et l'autre lu deux fois. Le même défaut pouvait faire perdre une commande de temps en temps.
- **Pont XIAO v13** : octets lus sur-le-champ, dans l'ordre ; écriture en flash sans bloquer la réception ; zone de démarrage dans « !info ». Bootloader et table des zones inchangés. Il contient aussi deux fonctions d'essai des versions 1.1 (écoute de l'inter d'une radio ELRS, mesures de deux antennes), inactives tant qu'une appli ne les demande pas : celle-ci ne les demande jamais.
- **Appli** : avec un pont v13, le firmware part par blocs de 4 Ko sans confirmation de chaque paquet, donc bien plus vite. Avec un pont v9 à v12, envoi lent (paquet confirmé, pause de 30 ms), annoncé à l'écran. Un paquet peut-être déjà reçu n'est plus renvoyé en double. Versions du pont « installé » et « dans l'appli » affichées ; la réussite n'est annoncée que lorsque le boîtier redémarré donne la nouvelle version.
- **Rien d'autre ne change par rapport à la 1.0** : détection, chronométrage, protocoles, firmware de la C5 (1.3.1-bp4), clé de signature et identifiant d'application identiques.
- versionCode 50 : au-dessus des versions de test 1.1 (45 à 49), pour pouvoir s'installer par-dessus.
- **Testé (automatisé)** : JS, Kotlin, lint, tests PC du pont (dont la reproduction du défaut), interface (`t87.py` …). **Testé sur le matériel par le pilote (24/12/2026, avec la 1.1 bêta 5, même pont et même code d'envoi)** : mise à jour du pont et de la C5 par Bluetooth. **Non testé sur le matériel** : envoi lent avec un pont v9 à v12.

## 1.0 — première version officielle, 22/12/2026 (versionName `1.0`, versionCode 44)

- **Code de l'appli identique à la 1.0 RC1** (version de test `interface29`) : seuls le numéro de version et la notice du firmware C5 changent. Détection, chronométrage, protocoles, clé API, clé de signature et identifiant d'application inchangés.
- Essais physiques déclarés par l'utilisateur en décembre 2026 : mode Bluetooth du boîtier 2 cartes, mise à jour par Bluetooth, calibration en vol (antenne blindée et antenne intégrée ; d'autres essais sont prévus, la fonction reste en bêta).
- Non essayé sur le matériel : le boîtier imprimé à 2 cartes et le boîtier autonome.
- **Dépôt** : tout le code depuis la bêta 3 est publié sur `main` (la bêta 4 n'y était pas), avec les sources du pont XIAO (`sources/pont-xiao-s3`) et le patch du firmware C5 (`sources/c5mk-1.3.1-bp4.patch`). README réécrit, LICENSE complétée (elrs-netpack, Vosk, JNA).
- **Site** : page réorganisée (principe, fonctions en onglets, trois boîtiers en 3D avec statut et câblage, STL des boîtiers 1 et 2 cartes), captures de la 1.0, page anglaise générée par `tools/site_en.py`.
- Version web (`docs/app/`) : inchangée, elle recevra la 1.0 plus tard.

## 1.0 RC1 — Release Candidate (versionName `1.0-rc1`, versionCode 43) — non publiée seule, devenue la 1.0

### Essai physique du Bluetooth (22/12/2026, déclaré par l'utilisateur)
- Mode Bluetooth du boîtier 2 cartes (C5-Zero + XIAO ESP32-S3) essayé sur son matériel : fonctionne. Mise à jour des firmwares par Bluetooth : validée. Le mode n'est plus présenté comme expérimental dans les notes de version. Aucun changement de code.

### Corrections de l'audit, lots 1 et 2 (22/12/2026, branche `ui-reorg`, non publiée)
Suite à l'audit du 21/12 (verdict B, numéros AN-xx du rapport). Protocoles, détection, seuils, firmwares, clé API, clé de signature et identifiant d'application inchangés. **Aucun essai sur téléphone ni en vol** : tests automatisés avec récepteur simulé, et émulateur Android 11 pour AN-01.
**Lot 1, données**
- **AN-01** : au démarrage, la copie de secours de l'historique est relue **avant** la migration. Avant, si le stockage de la page avait été vidé, la migration écrivait une liste vide par-dessus la copie et tout était perdu. Une copie illisible est mise de côté (`history-copy-unreadable-…`).
- **AN-02** : `saveHistory` vérifie ses écritures. Stockage de la page plein : la liste complète reste en mémoire et dans la copie native, `history()`, la sauvegarde complète et le tour minimum à N % s'en servent, un message s'affiche. Aucune écriture possible : message, session en direct conservée, nouvel essai toutes les 30 s.
- **AN-04** : après une restauration, la copie native suit (ou est marquée périmée, `c5x.mirrorStale`) : les anciennes sessions ne reviennent plus.
- **AN-08** : identifiants neutralisés à l'affichage, textes des bilans de réception importés nettoyés (`rxSafe`), et sauvegarde refusée si un identifiant contient un caractère HTML.
- **AN-40** : `backup()` rend son résultat ; archive au-delà de 300 sessions, « Tout effacer », suppression / séparation / fusion de fiches ne se font plus si la copie de sécurité échoue.
- **AN-41** : `stop()` ne supprime la session en direct qu'après un enregistrement réussi ; un vieux bilan de réception abîmé n'empêche plus d'enregistrer.
**Lot 2, chronométrage** (accord de l'utilisateur le 22/12)
- **AN-03** : reprise d'une course après fermeture : le GO est recalé sur la première mesure reçue (`Session.resumeAt`), jamais sur 0 ; un pilote déjà arrivé garde son temps.
- **AN-07** : « Premier à N tours » : le tour 1 (du GO au premier passage) compte toujours pour la course, son temps total et le classement, mais plus pour les records, les 3 consécutifs, la moyenne, la régularité, le coach et le tour minimum à N %. Il est affiché « départ ». Champ `goLap` dans l'historique ; les anciennes courses terminées sont reconnues quand le temps total est la somme des tours.
- **AN-11** : fin du temps décidée sur l'heure du passage et non sur celle de son annonce.
- **AN-12** : un passage avant le GO ou pendant une pause n'arme plus le tour minimum ; 1 s reste bloquée contre le double comptage du même franchissement.
- **AN-14** (1re partie) : « 3 consécutifs » de la Vue générale et du Comparateur jamais à cheval sur deux sessions. Reste à faire : les pauses et reprises.
- Tests : 185 JS (dont 8 nouveaux), `t90` (données) et `t91` (chronométrage, `simmock.js`), scénarios de l'audit rejoués ; précision inchangée (1 357 passages sur 1 357 en 2 h simulées, σ 3,9 ms).

### « Pic lissé (bêta) » corrigé, AN-06 (22/12/2026, branche `ui-reorg`, non publiée)
Le détecteur Classique (par défaut) n'est pas modifié. **Aucun essai en vol.**
- Mesures gardées : une par milliseconde au plus (la plus haute). Avant, un pilote seul en USB (≈ 8 240 mesures/s) remplissait la mémoire en 2,4 s et le sommet du passage n'y était plus.
- Sécurité « garé » : les 8 s se comptent depuis l'ouverture de la bosse. Sans bosse ouverte, le creux de référence suit le point le plus bas des 2 dernières secondes, sans couper une montée en cours.
- Hauteur minimale adaptative : oubliée à Démarrer et après 60 s (ou 3 tours) sans passage accepté ; une bosse très forte avant le vol ne masque plus les passages plus faibles.
- Mesuré en simulation, avant → après : 1 pilote USB 51 → 72 passages sur 72 ; tours de 18 à 24 s 526 → 560 sur 560 ; tours de 35 à 50 s 531 → 560 sur 560. **Contrepartie : un peu plus de faux passages** sur signal très bruité (11 → 16 pour 560 tours de 35 à 50 s ; Classique : 0). Écart de datation inchangé (≈ 70 ms sur signal bruité ; Classique ≈ 5 ms).
- Tests : 3 nouveaux dans `peak.test.mjs`, qui échouent sur l'ancien code ; vraie page (t08, t10 de l'audit), `t78`.

### Calibration de la gate en vol (22/12/2026, branche `ui-reorg`, à la demande de l'utilisateur)
Remplace l'ancienne calibration (drone tenu à la main dans les coins), qui ne voyait ni les vrais tours ni les branches du circuit proches de la gate. **Aucun essai sur téléphone ni en vol : chiffres issus de vols simulés.**
- **Écrans** (`c5-flyui.js`) : consignes, enregistrement de 5 tours normaux, nombre de passages annoncé par le pilote, courbe du vol avec les passages reconnus, temps des tours, verdict (bien reconnue / marge moyenne / difficile) et conseils, nom de la gate. Si le compte semble faux, un autre nombre est proposé.
- **Calcul** (`c5-flycal.js`) : cherche la suite de bosses la plus forte et la plus régulière, puis apprend la force de la gate, et la force et le moment dans le tour des autres endroits.
- **Détection avec une gate calibrée** (`FlyDetector`, accord de l'utilisateur le 22/12) : `PassDetector` découpe le signal, un filtre décide si la bosse est la gate ou un autre endroit (`rejected: "elsewhere"`, compté dans l'analyse de réception). Temps minimum : celui du réglage, plafonné à 60 % du tour appris. Signal resté haut plus de 4 s (drone allumé ou posé) : nouveau niveau de fond (8 s avec `PassDetector`). **Sans gate calibrée en vol, `PassDetector`, les préréglages et l'Auto sont inchangés.**
- Réglages : modèle par pilote (`p.fly`), `cfg.flyOn` ; choisir une sensibilité ou des seuils à la main l'arrête, choisir la gate dans la liste la remet. Un modèle abîmé est ignoré. Les anciennes gates restent utilisables, marquées « ancienne calibration ».
- « Envoyer le signal du vol » : fichier JSON (temps, niveaux, résultat, sans nom de pilote) pour vérifier la méthode sur un vrai circuit.
- Tutoriel et aides réécrits pour cette méthode, français et anglais.
- Simulation, 100 circuits type RaceGOW, branche à 45-70 cm de la gate, séances de 20 tours : 78 % de séances sans aucune erreur (1,9 % de passages manqués, 0,7 % de faux) ; avec un blindage de 8 dB sur les côtés : 97 %. Ancienne calibration, même méthode de mesure : 15 % et 48 %. Annonce du passage et précision des temps au moins aussi bonnes qu'avant (écart médian 7 à 11 ms).
- Limites : une branche à moins de 40 cm sans blindage reste difficile (60 %) ; un signal très agité aussi (35 %). Drone allumé moins de 3 s avant de voler : les 1 à 2 premiers passages peuvent être perdus (comme avant).
- Retirés : `c5-calib.js`, `calib.test.mjs`, l'animation « bon côté du drone », `t24`, `t68`.
- Tests : `flycal.test.mjs` (9, vols simulés `flysim.mjs`), `t95` (vraie page, vols rejoués) ; `t8`, `t59`, `t79`, `t86`, `t93`, `t94`, `tuto.test.mjs` adaptés. `t61` attendait 2 envois de « status » : la relecture du firmware en fait plus depuis une correction précédente, attente mise à jour.

### « Pic lissé » retiré de l'appli (22/12/2026, branche `ui-reorg`, à la demande de l'utilisateur)
- Le détecteur ne fonctionne pas correctement pour le moment : l'option « Algorithme de détection » et la comparaison ne sont plus affichées, Classique est utilisé partout. Un ancien réglage ou une sauvegarde restaurée avec « Pic lissé » revient à Classique ; les autres réglages sont gardés.
- Le code (`PeakDetector`) et ses tests restent en réserve, inactifs : `PEAK_OPTION` dans `timer.html`, `peak.test.mjs`, `reserve_pic_lisse.py`. Le détecteur Classique n'est pas modifié.
- Tests : `t78` réécrit (option absente, réglages anciens), `t83` adapté.

### Corrections de l'audit, lot 5 (22/12/2026, branche `ui-reorg`, non publiée, demandées par l'utilisateur)
Chronométrage, détection, seuils, protocoles, firmwares, clé API, clé de signature et identifiant d'application inchangés. **Aucun essai sur téléphone ni en vol.**
- **AN-21** : une seule écoute à la fois (`ListenGate`) ; démarrer, arrêter, démarrer pendant le chargement du modèle ne laisse plus un second micro ouvert.
- **AN-22** : boucle d'écoute de l'appli (`ListenLoop`, `MicListener`) à la place de celle de Vosk : micro refusé, perdu ou muet, l'écoute se ferme proprement, le pilote est prévenu, nouvel essai toutes les 5 s. La reconnaissance (Vosk, phrases, modèle) ne change pas.
- **AN-23** : le service déclare le micro dès le départ de la session, puis au démarrage réel de l'écoute et au retour dans l'appli (avant : un seul contrôle à 2,5 s). Micro refusé par Android en arrière-plan : le chrono continue sans l'écoute.
- **AN-27** : file d'annonces (`c5-say.js`) : phrase commencée jamais coupée, une annonce en attente par pilote, arrivées jamais perdues, texte court (« Léo, 8,9 ») quand d'autres pilotes attendent, retard limité à 6 s. Simulation de l'audit, 4 pilotes à 0,8 s d'écart : 16 → 30 annonces dites sur 30 ; course : 7 → 13 sur 13.
- **AN-32** : partie Android en anglais (`Tr.kt` : messages, dialogues, notification, journal d'écriture des firmwares, raisons envoyées par le pont), calibration, sauvegarde, sessions réparées, notes de version. Le rapport de diagnostic reste en français (support).
- **AN-36** : au tout premier lancement, langue du téléphone (français, sinon anglais). Une installation existante garde sa langue.
- Notes de version en anglais : la première ligne de la liste ne perd plus sa puce.
- Tests : `t94` (nouveau), `say.test.mjs` (6), `VoiceLogicTest` (7) : 194 JS, 33 Kotlin, lint 0 erreur, régression UI. Anciens tests réglés sur un téléphone français (AN-36). Émulateur Android 11 : premier lancement en anglais et notification dans les deux langues ; vrai modèle vocal anglais, 15 démarrages et arrêts rapides, une seule écoute, aucun plantage ; modèle chargé en plus de 45 s, micro toujours actif en arrière-plan. Reconnaissance d'une vraie voix et micro pris par une autre appli : à essayer sur téléphone.

### Corrections de l'audit, lot 4 (22/12/2026, branche `ui-reorg`, non publiée, demandées par l'utilisateur)
Détection, seuils, calcul des tours, protocoles, firmwares, clé API, clé de signature et identifiant d'application inchangés. **Aucun essai sur téléphone ni en vol.**
- **AN-13** : courses, pas de GO sans mesure récente (moins de 1,5 s) du récepteur. Contrôle avant les feux (2,5 s au plus) puis au GO (les feux attendent 5 s au plus) ; sinon départ annulé avec message, rien n'est enregistré. L'entraînement ne change pas.
- **AN-15** : à plusieurs pilotes, la calibration propose la gate du pilote ou un nom neuf (`p.gateProfile`), elle n'écrase plus celle du pilote précédent. Le passage d'Auto à Moyenne des autres pilotes est annoncé avant d'appliquer (le comportement lui-même ne change pas).
- **AN-18** : WebView de 80 à 91, avertissement une fois par version ; moins de 80, écran d'explication (`c5-oldwebview.js`, JavaScript ancien). Les défauts d'affichage de ces versions ne sont pas corrigés.
- **AN-19** : en mode Bluetooth, débrancher une carte USB n'envoie plus « disconnect » à la page (`UsbBridge.active`).
- **AN-24** : clé FPVGate refusée (401, 403) : champ de saisie, lien, et retour à la clé de l'appli.
- **AN-28, 29, 30** : paysage à 3 et 4 pilotes sans chevauchement (écart en direct masqué) ; « Grand chrono » en Plein soleil et Classique dans l'écran ; bouton « OK » lisible en OLED.
- **AN-31** : autorisation Bluetooth (Position sur Android 11 et moins) refusée : chemin à suivre et bouton vers les réglages de l'appli.
- **AN-34** : police à 130 %, boutons à la ligne dans l'historique et en séance ; sensibilité sur 3 colonnes jusqu'à 440 px. Écrans trop larges (banc de l'audit) : 116 → 38 à 412 px, 127 → 97 à 360 px. Reste : badge « MàJ » (3 à 19 px) et résumé du coach à 360 px, noms de 16 caractères très larges.
- **AN-35** : annonces suivies par identifiant (`SpeechQueue`), refus et erreurs du moteur vocal pris en compte, et contrôle toutes les 10 s : la musique et le micro ne restent plus bloqués.
- Tests : `t93` (nouveau, 66 vérifications ; 34 échecs relevés sur l’ancien code), 2 tests Kotlin (`SpeechQueueTest`), 188 JS, 26 Kotlin, lint 0 erreur, régression UI. Émulateur Android 11 (WebView 83) : AN-18 vérifié, AN-31 message vérifié et demande envoyée (pas d'appli Réglages dans cette image). AN-19 et AN-35 : code relu et compilé, à essayer sur téléphone.

### Corrections de l'audit, lot 3 (22/12/2026, branche `ui-reorg`, non publiée, acceptées par l'utilisateur le 22/12)
Protocoles, détection, seuils, firmwares, clé API, clé de signature et identifiant d'application inchangés. **Aucun essai sur téléphone, aucun flashage réel.**
- **AN-09** : au branchement USB, Android prévient deux fois ; les deux ouvertures automatiques se croisaient et la seconde fermait le port. Une ouverture automatique attend celle en cours, et réessaie une fois si elle a échoué. Le bouton Connecter n'est jamais bloqué.
- **AN-10** : liste des programmes du Coach illisible (classe CSS `.c5x-prog` partagée avec une barre de progression) ; classe `.c5x-pgm`.
- **AN-16** : taille du texte, langue, clavier ou manette branchés : l'écran n'est plus recréé pendant une séance, une écoute vocale ou une mise à jour de firmware. Hors séance, il l'est pour appliquer la nouvelle taille ou langue.
- **AN-20** : « Annuler » pendant la préparation du flashage USB arrête vraiment avant l'effacement ; message « Rien n'a été écrit », carte relancée sur son firmware. Pendant l'écriture : comme avant (la carte est à réécrire).
- **AN-25** : « Mettre à jour un firmware » ne s'ouvre plus pendant une session.
- **AN-26** : la touche Retour ne ferme plus l'appli pendant une session ; un message explique comment l'arrêter.
- Tests : `t92` (nouveau ; échoue sur l’ancien code, 7 vérifications), 2 nouveaux tests Kotlin (annulation avant et pendant l'écriture, simulateur de puce), 188 JS, 24 Kotlin, lint 0 erreur, régression UI (20 scripts). AN-16 vérifié dans la vraie appli sur émulateur Android 11.

### Mise à jour du pont XIAO par Bluetooth, 10e lot (20/12/2026, branche `ui-reorg`, non publiée)
Ajout seulement : le flash USB (XIAO et C5), le chronométrage, la détection, les protocoles de la C5, la clé API, la clé de signature et l'identifiant d'application sont inchangés. **Aucun essai sur matériel réel** (ni XIAO ni téléphone) : seuls les calculs, la compilation et l'interface simulée sont testés.
- **Pont v9** (source dans `sources/pont-xiao-s3-source.zip`, patch `pont-v9-ota-bluetooth.patch`) : commande `!ota begin <taille> <sha256>`, réception du firmware par blocs de 4 Ko écrits dans la zone inactive (`Update`), accusés `OTA ack`, activation seulement si le SHA-256 est le bon, puis redémarrage. Abandon sans toucher au firmware qui tourne : empreinte différente, 15 s sans données, liaison coupée, erreur d'écriture. Pendant l'envoi : plus de mesures ni de lignes vers la C5. `!info` annonce « bridge ble 9 … ota 1 ».
- **Table de partitions** du pont : `default_8MB.csv` (deux zones de 3,3 Mo) au lieu de `huge_app` (une zone). Passer de la v8 à la v9 demande **une écriture par USB** avec l'image complète (incluse, remplace la v8 dans « Mettre à jour un firmware ») ; les réglages enregistrés dans le pont peuvent alors être remis à zéro. Pas de retour arrière automatique vers l'ancienne version : seules les vérifications d'intégrité protègent ; en cas de souci, réécriture par USB.
- **Appli** : `OtaLogic.kt` (logique testée) + `BleBridge.otaStart/otaCancel/otaInfo` ; pendant l'envoi la page ne reçoit ni n'envoie rien (fenêtre de 12 Ko non accusés, MTU ≥ 100 exigé, délais de 4 s pour « OTA ready » et 20 s sans accusé) ; échec ou annulation = liaison coupée puis rouverte. Firmware app-seul inclus : `firmwares/xiao-s3-pont-ble-v9-app.bin`.
- **Page** (Réglages › Matériel et firmware › Mettre à jour un firmware) : bloc « Pont XIAO en Bluetooth » visible seulement dans l'appli, en mode Bluetooth, avec le firmware inclus ; confirmation en deux appuis, barre de progression, Annuler.
- **Mise à jour de la C5 par la XIAO (TX/RX seulement, sans fils BOOT/RESET)** : le firmware FPVGate C5MK 1.3.1 (firmware 3) sait déjà recevoir une image par sa liaison UART (docs/LINK_PROTOCOL.md « Firmware update », deux zones d'application, vérification taille + SHA-256 + image, retour automatique à l'ancienne image si la nouvelle n'est pas validée en 60 s). Le pont v9 joue le rôle d'hôte (`!ota c5 <taille> <sha256> <carte>`, bibliothèque `lib/c5ota`) : requête d'état Q (contrôle du firmware ≥ 3 et de la carte), `U`, morceaux de 250 octets acquittés un à un (renvoi après 300 ms, 10 essais), `E`, redémarrage, validation par `~node confirm-standalone`. L'image C5 incluse (`1.3.1-bp4+c5zero`) est celle du flasheur USB ; le C5 n'est modifié en rien (aucun flash USB de la C5 nécessaire). Bouton « Mettre à jour la C5 » dans le même bloc ; liaison rouverte après la réussite.
- **Limite connue (C5 en 1.3.1-bp4)** : la requête Q fait passer la C5 en mode « S3 », où elle ignore les lignes `~` du pont jusqu'à son redémarrage. Si la mise à jour échoue avant le redémarrage (carte refusée, fils, coupure), la C5 garde son firmware mais il faut couper puis remettre son alimentation. Une correction côté C5 (accepter `~` en mode S3) demanderait un nouveau firmware C5 flashé une fois par USB : non faite.
- Tests : `test_otalogic.cpp` (17 contrôles PC, SHA-256 et transferts), `test_c5ota.cpp` (fausse C5 : tailles variées, acquittement perdu, morceau abîmé, mauvaise carte, firmware < 3, C5 muette, refus à la vérification, annulation, image qui ne répond pas), `OtaLogicTest` (Kotlin), `t87` (FR/EN, pont et C5) ; build du pont `pio run -e xiao_esp32s3_c5ble` réussi.
- Essai sur matériel (20/12/2026, retour de l'utilisateur) : mise à jour de la C5 par la XIAO réussie ; reconnexion à refaire à la main → cause trouvée (la fermeture automatique du port par la page annulait la reconnexion programmée) et corrigée (`close()` ignoré dans les 4 s après une coupure en reconnexion) ; ligne « Firmware » vide dans Réglages › Matériel (réponse à `status` perdue) → la page redemande `status` toutes les 3 s (6 fois) tant que la version est inconnue ; phrase « mise à jour de la C5 toujours en USB » mise à jour. Non encore essayés sur matériel après correction.
- **Voyant de qualité de la liaison Bluetooth** (en-tête, à droite des barres de réception, Bluetooth seulement) : vert = excellente, vert clair = bonne, jaune = moyenne, orange = faible, rouge = mauvaise ; basé sur le signal du téléphone vu par le pont (≥ −60, −70, −80, −90 dBm) avec un ou deux niveaux en moins si des envois sont perdus ou refaits, des notifications échouent, des mesures sont abandonnées ou le débit est saturé (depuis la dernière mesure, ≈ 6 s) ; toucher le voyant affiche le détail. `!info` est maintenant demandé toutes les 6 s même hors de la page Matériel. Test `t88`.
- **Pastille d'en-tête réorganisée (20/12)** : les barres de réception sont collées à l'étiquette d'antenne (IPEX / INT) ; le voyant de qualité Bluetooth passe dans un encart séparé libellé « BT » (voyant + texte), après un séparateur, pour ne plus être pris pour l'indicateur d'antenne. Mêmes couleurs et même info-bulle ; toujours masqué en USB. Test `t88` complété.
- **Ligne « Firmware » encore vide (essai du 20/12)** : la réponse à `status` (≈ 1 Ko en deux trames) est jetée par la C5 quand le flux de mesures occupe sa file d'envoi (`hostMirror` refuse une trame qui ne tient pas). À partir de la 3e relance, en Bluetooth et hors séance, l'appli envoie `scan off`, `status` (350 ms plus tard) puis `scan on` (1,5 s) ; jamais pendant une séance ni en USB. Cause non confirmée sur matériel. Test `t89`.
- **Ligne « Antenne » vide** : la réponse à `ant` pouvait se perdre à la connexion (même cause que le firmware) → `ant` redemandé toutes les 3 s (6 fois au plus) tant que le réglage est inconnu ; l'étiquette INT/IPEX de l'en-tête apparaît alors aussi.

### Conseils FPVGate pour la C5, 9e lot (19/12/2026, branche `ui-reorg`, non publiée)
Texte seul, d'après la section « ESP32-C5 / C5MK gates » de la documentation de calibration FPVGate (lue sous forme de résumé : la page ne donne ni distances ni valeurs de seuil fixes). Aucun changement de chronométrage, de détection, de RSSI, de seuils, de calculs de calibration, de protocole, de clé API ni de clé de signature. Aucun essai sur téléphone réel.
- **Temps de tour minimum** : la ligne de conseil est remplacée par une case « Régler à N % de votre meilleur tour » (N réglable de 50 à 95 % par pas de 5, 70 % par défaut comme dans la documentation FPVGate, mémorisé) (comme « Annoncer les temps à voix haute »), décochée par défaut. Cochée, le temps de tour minimum prend N % du record de la piste choisie (tous pilotes ; sans piste choisie, record de toutes les séances), par le réglage existant ; elle suit le changement de piste et de record. Un réglage à la main (−, + ou saisie) la décoche. Sans record, rien n'est modifié. L'historique n'est lu qu'en lecture seule.
- **Assistant « Calibrer la gate »** : note « gate libre pendant les mesures, au moins 3 passages de contrôle par pilote à puissance de course, puis manche d'essai » et bloc dépliable « Plusieurs pilotes : vérifier les canaux voisins » (un quad à la fois, canaux plus espacés comme IMD6, ou puissance VTX en pit plus basse).
- Non repris : l'échelle 0–255 de la page et le maintien de sortie de 300 ms (côté firmware) : l'appli règle ses seuils en dB et son calcul de calibration est inchangé.
- Tests : `t86` ajouté (FR/EN, historique de test, réglage inchangé) ; `t85`, `t84`, `t83`, `t81`, `t77`, `t59`, `t51` repassés ; 177 tests JS OK ; build, signature et lint (0 erreur) vérifiés.

### Harmonisation visuelle de la page Chrono, 8e lot (19/12/2026, branche `ui-reorg`, non publiée)
Présentation seulement : menus, boutons, paramètres et interactions inchangés. Aucun essai sur téléphone réel.
- Les intitulés « Paramètres de session », « Mode de session » et « Calibrer la gate ou utiliser un preset » ont la même présentation : police de « Mode de session » (14 px, graisse 600), même petite flèche devant (icône existante), couleur d'accent comme l'état « Lesma (R1) · 1 drone » des Réglages (suit le thème et l'accent personnalisé). Fichiers : `c5-extras.js` (classe et icône), `c5-themes.css` (règle commune).
- Tests : `t85` ajouté (6 thèmes, 320 et 400 px).

### Modifications ciblées, 7e lot (19/12/2026, branche `ui-reorg`, non publiée)
Aucun changement de chronométrage, de détection, de protocole du pont XIAO, de clé API ni de clé de signature. Aucun essai sur téléphone réel.
- **Code source du pont XIAO retiré de l'APK** : `pont-xiao-s3-source.zip` n'est plus dans les ressources (déplacé dans le dépôt : `sources/`, hors APK) ; boutons « Enregistrer le code source du pont XIAO » retirés (À propos et Mettre à jour un firmware) ; méthode native `flashSaveSource` retirée ; textes de licence (appli et `firmwares/LICENCES.txt`) renvoient vers le dépôt GitHub (GPL-3.0 du pont inchangée). Le firmware du pont (`xiao-s3-pont-ble-complet.bin`) et toute la communication Bluetooth restent. APK : 15 182 835 → 15 125 931 octets. **À faire côté GitHub : pousser le dossier `sources/` pour que le lien des licences soit valide.**
- **Calibrage de la gate en bêta** : badge « BÊTA » (réutilise le style du badge de l'en-tête) sur la carte « Calibrer la gate » de l'accueil et dans l'assistant, avec une courte mention « Fonction bêta : encore en cours de développement, elle peut évoluer. » Fonctionnement inchangé.
- **Conseil « Petit circuit et petites gates (type RaceGOW) » remis** : texte d'origine récupéré dans Git (commit ebba0cc, retiré en b30d787), même emplacement (Réglages › Matériel et firmware › Antenne de la C5-Zero), même affichage (quand l'antenne externe IPEX est choisie). Le conseil d'origine dit de laisser la prise IPEX sans antenne pour un petit circuit et de brancher une antenne 5,8 GHz pour un grand : il n'est pas présenté comme universel.
- Tests : `t51` réécrit (conseil visible/masqué), `t84` ajouté.

### Corrections de bugs, 6e lot (18/12/2026, branche `ui-reorg`, non publiée)
Aucun changement de chronométrage, de détection, de calculs ni de conseils du coach ; clé API, enregistrement des pilotes et thèmes inchangés. Aucun essai sur téléphone réel.
- **Boutons de « Mode de session » sans couleur** : cause probable (reproduite en simulant un WebView sans `color-mix()`) : l'état sélectionné de Entraînement/Course, des formats de course (et, en thème Personnalisé, de la sensibilité et de l'algorithme) était écrit avec `color-mix()` dans la même déclaration que `var()`. Sur un WebView ancien, la déclaration est acceptée puis annulée au calcul : le bouton garde la classe « on » (la valeur est bien prise) mais n'a plus de fond. Correction : fond uni d'abord (toujours valide), dégradé et halo ajoutés seulement si `@supports` connaît `color-mix()`. Rendu inchangé sur un WebView récent. Fichier : `c5-themes.css`. La version du WebView du téléphone n'a pas pu être vérifiée.
- **Boutons « Mode de session » : 2e correction, cause confirmée par tes captures** : le dernier bouton touché restait sombre (fond sombre, texte sombre, halo présent). Sur téléphone l'état « survol » (:hover/:focus) reste collé sur le dernier bouton touché, et la règle générale `button:hover` (fond sombre) recouvrait la couleur du bouton choisi. Correction : l'état choisi l'emporte toujours (variantes :hover/:focus/:active + `!important`) dans `c5-themes.css`. Reproduit à l'identique en simulant ce survol collé (t83 échoue sans la correction, passe avec).
- **Coach FPV : un seul pilote proposé** : la liste ne prenait que les pilotes des emplacements actifs et ceux ayant déjà une session ; les fiches enregistrées sans session (ex. pilote 2) manquaient. Correction : la liste ajoute tout le registre des pilotes (`c5x.pilots`, même source que le reste de l'appli). Le coach lit déjà ses données par identifiant permanent du pilote : chaque sélection charge son historique, sans mélange. Nouveau pilote et renommage apparaissent sans autre action. Fichier : `c5-extras.js`.
- Tests : `t83` ajouté (échoue sans les corrections, passe avec) ; `base.py` : option `nocolormix` pour simuler un WebView ancien.

### Corrections de bugs et ajustements, 5e lot (18/12/2026, branche `ui-reorg`, non publiée)
Aucun changement de détection, de RSSI, de seuils, de protocole, de clé de signature ni d'identifiant d'application. Aucun essai en vol ni sur matériel réel.
- **Bluetooth** : la cause était que le mode n'était appliqué que si la recherche trouvait la carte XIAO (sélection confondue avec connexion). Maintenant un toucher sélectionne le mode Bluetooth tout de suite et lance la recherche ; sans boîtier, le message « Mode Bluetooth impossible : … » reste affiché (il précise que le mode reste sélectionné), l'aide « Comment brancher le récepteur ? » montre les étapes Bluetooth sans connexion, et le retour en USB reste possible. Même comportement dans Réglages › Matériel et firmware (le message y est désormais aussi affiché en mode Bluetooth). Boutons de connexion inchangés.
- **Départ de course « Premier à N tours »** : la cause était que le chrono de chaque pilote ne démarrait qu'au premier passage dans la gate (« holeshot » non compté), pas au GO. Maintenant il démarre exactement au GO (compte à rebours 3-2-1 comme feux de départ) : le premier passage après le GO est un passage normal qui termine le tour 1 (temps compté depuis le GO). Les passages avant le GO restent ignorés. Entraînement et modes chronométrés inchangés ; pilote repris après un redémarrage : comportement inchangé. Texte d'aide du mode mis à jour. **Conséquence à connaître : N tours = N passages après le GO (avant : N+1 passages).**
- **Onglet** « Pilotes et drones » → « Pilotes / Drones / Pistes » (anglais « Pilots / Drones / Tracks »), nom seul.
- **Bouton « Démarrer »** : la barre fixe du 4e lot est retirée à la demande. Le bouton d'origine est de nouveau tout en bas du contenu de la page Chrono, dans le flux normal (ni fixe, ni flottant), invisible à l'arrivée, visible en fin de défilement ; son fonctionnement est inchangé. t81 (section 5), t77 et t59 adaptés.
- Tests : `t54` adapté, `t82` ajouté, test moteur « course » mis à jour (177 tests JS OK).

### Évolutions interface, 4e lot (18/12/2026, branche `ui-reorg`, non publiée)
Interface seulement : aucun changement de chronométrage, de pilotes, de sessions, de calculs, ni de la couleur d'accent. Aucun essai sur téléphone réel.
- **Thème « Compétition » → « Personnalisé »** : nom changé partout (liste des thèmes, description, anglais « Custom »). L'identifiant interne reste `competition` : les préférences déjà enregistrées restent valides. Style, polices et dégradé d'origine conservés.
- **Couleur du fond** : dans Réglages › Affichage et voix, sous le choix du thème (visible seulement avec « Personnalisé »), une pastille « Fond » de même style que celle de l'accent (même composant, même enregistrement dans `c5x.prefs`, clé `bgColor`). Un second champ couleur est nécessaire : le premier reste dédié à l'accent, dont le fonctionnement n'est pas modifié. La couleur s'applique pendant le choix. Elle donne la teinte d'un fond foncé (luminosité bornée pour garder le texte clair lisible, contraste ≥ 9 sur toutes les couleurs essayées) et le halo du dégradé ; les surfaces, bordures et textes en dérivent. Bouton « Par défaut » pour revenir à l'aspect d'origine (aucune variable ajoutée tant qu'aucune couleur n'est choisie). Valeur invalide ignorée. La couleur des barres système suit le fond (au choix de la couleur ; au démarrage, comme pour les autres thèmes, c'est l'appli Android qui pose la couleur des barres).
- **Bouton « Démarrer » fixe** : la barre Démarrer, qui n'apparaissait qu'à certains moments de la page, est maintenant toujours affichée en bas de l'écran Chrono, au-dessus des onglets, et ne bouge pas au défilement. Elle actionne le bouton d'origine (même logique, même message sans récepteur) ; celui-ci est masqué quand la barre est là, pour éviter le doublon. Barre absente hors de l'écran Chrono, pendant la séance, pendant la calibration. Marge ajoutée en bas de page.
- « Personnalisé » tient sur une ligne dans le choix du thème (taille adaptée à la largeur).
- Tests : `t81` ajouté.

### Évolutions interface, 3e lot (18/12/2026, branche `ui-reorg`, non publiée)
Aucun changement de chronométrage, de détection, de RSSI, de seuils, de protocole, de clé de signature ni d'identifiant d'application. Aucun essai en vol ni sur matériel réel.
- **Pilotes (écran Chrono)** : toucher le pilote sélectionné (ou le crayon) ouvre un champ pour renommer l'emplacement ; seul le nom change, l'identifiant et la fiche restent (le renommage se reporte à la fiche, comme dans Réglages › Pilotes). Nom vide ou déjà pris par un autre emplacement : refusé. « Ajouter un pilote » propose les fiches enregistrées pas encore sur la séance (même identifiant, même historique) ou un pilote générique « Pilote N » ; une fiche déjà sur la séance n'est jamais proposée ni ajoutée deux fois. Pilote 1 reste le premier, l'ordre est conservé. Nouveaux points d'entrée `renamePilot` et `addPilot` (timer.html).
- **Aide « Comment brancher le récepteur ? »** : étapes USB (d'origine) ou Bluetooth selon le mode de connexion choisi, changement automatique.
- **Doublon « Outils de diagnostic »** retiré de Réglages › Matériel et firmware (le bouton et son texte). Aucun outil supprimé : la page de l'onglet « Outils de diagnostic » est inchangée.
- **Libellé** « Tour minimum (s) » → « Temps de tour minimum (s) » (Mode de session). Texte seul.
- **Fiches pilotes** : suppression avec icône, confirmation (nombre de sessions affiché, annulation auto après 8 s), copie de sécurité avant suppression. Impossible pour une fiche « au chrono ». L'historique n'est pas touché ; les sessions gardent le nom du pilote : `pilotName` retombe sur le nom enregistré dans la session quand la fiche n'existe plus (avant : « ? »). Pas de changement de structure des données.
- **Pistes** déplacées de Réglages › Chronométrage vers Réglages › Pilotes et drones (rubrique unique, descriptif adapté, mêmes données `c5x.tracks`). Ajout d'un bouton « Utiliser » pour choisir la piste depuis cette page. La description de la catégorie Chronométrage ne cite plus le temps de tour minimum (déplacé au lot précédent).
- **Clé API firmware** : seuls la saisie, l'état « clé enregistrée » et le lien « Demander une clé » quittent Réglages › Matériel et firmware. Inchangés : `BuildConfig.FPVGATE_API_KEY`, `FirmwareFlasher.kt`, `flashSetApiKey` / `flashBuiltinKey`, `C5Flash.apiKey/setApiKey`. Une clé personnelle déjà enregistrée reste utilisée.
- **Niveau de réception / antenne** (barres et badge INT/IPEX de l'en-tête) : un toucher ouvre Réglages › Matériel et firmware, positionné sur « Antenne de la C5-Zero » (navigation interne, `C5X.goAntenna`) ; refusé avec un message pendant une séance. Affichage et mesures inchangés.
- Tests : `t80` ajouté ; `t52`, `t72`, `t77`, `t79` adaptés au doublon retiré.

### Amélioration de l'interface et des fonctions (18/12/2026, branche `ui-reorg`, non publiée)
Aucun changement de chronométrage, de détection, de RSSI, de seuils ni de protocole. Aucun test en vol ni sur matériel réel.
- **Contour lumineux** : le liseré gauche est remplacé par un contour complet (4 côtés, coins réguliers) sur toutes les cartes de la page Chrono (cartes d'accueil, Paramètres de session, Récepteur, signal, couloirs de séance). Couleurs et halo conservés ; halo retiré au thème « soleil ».
- **Gates** : une gate n'était enregistrée que si on tapait un nom en fin de calibration, d'où la liste vide. Un nom par défaut « Gate N » est maintenant proposé (jamais un nom déjà pris) ; effacer le nom = ne pas enregistrer. Le menu indique « Aucune gate enregistrée » ou « seuils personnalisés » au lieu de rester muet.
- **Calibrer une gate** : `openCalib()` échouait en silence (récepteur non connecté, séance en cours, recherche en cours). La procédure existante est conservée ; tous les points d'entrée donnent maintenant un message visible (`calibrateGo`, `C5X.say`).
- **Navigation** : tout écran ouvert depuis le Chrono (Pilotes, Récepteur, Drone, Piste, calibration…) ramène au Chrono avec la flèche et le bouton du bas ; la navigation interne des Réglages est inchangée.
- **Pilotes** : liste sur la page Chrono (ajout, sélection, suppression). Suppression avec icône dédiée, confirmation (annulation auto après 8 s), impossible pour le dernier pilote ou en séance. Le pilote est retiré de la séance seulement : historique et records conservés. Le drone affiché suit le pilote sélectionné. Suppression depuis Réglages › Pilotes : inchangée (sans confirmation).
- **Tour minimum** : déplacé dans « Mode de session » (même comportement, même valeur enregistrée) ; retiré de Réglages › Chronométrage (note de renvoi).
- Tests : `t79` ajouté ; `t56`, `t59`, `t77` adaptés. 177 JS, Kotlin, lint 0 erreur, suite UI complète OK (sauf `t8`, déjà en échec avant).

### Réorganisation de l'interface (18/12/2026, branche `ui-reorg`, non publiée)

### Détecteur « Pic lissé » en option, bêta (18/12/2026, branche `ui-reorg`, non publiée)
Le détecteur **classique (`PassDetector`) n'est pas modifié** et reste le réglage par défaut. Aucun changement de protocole ni de matériel.
- Nouvelle classe `PeakDetector` (timer.html, même interface que `PassDetector`) : lissage du signal sur 0,2 s, passage = bosse d'au moins `promMin` dB au-dessus du point bas précédent, confirmée quand le signal est retombé de 40 % de sa hauteur (2 dB minimum). `promMin` = au moins la moitié de l'entrée de la sensibilité, ramenée dans [3 ; 12] dB, et au moins 40 % de la médiane des 5 derniers passages. Heure du passage = milieu du haut de la bosse moins le retard du lissage. Pas de rejet « trop long » ; un signal haut pendant plus de 8 s (drone garé) repart de zéro. Même règle de tour minimum.
- Réglage « Algorithme de détection : Classique / Pic lissé (bêta) » dans la sensibilité (page Chrono et Réglages › Chronométrage), enregistré dans la configuration (`algo`).
- Mode comparaison (`algoCompare`) : l'autre algorithme tourne en parallèle sur les mêmes mesures, sans jamais compter de tour ; la carte du graphique RSSI affiche les passages de chacun et ceux qu'ils ont en commun (heures à 0,8 s près).
- Tests : `peak.test.mjs` (9 tests sur signaux simulés : signal propre, signal bruité de type relevé réel, entrée à 22 dB, bruit seul, tour minimum, drone garé, interface, sensibilité) ; `t78.py` (réglage, persistance, comparaison, séance simulée, tailles et langues).
- Résultats sur signaux **simulés** (pas de vol) : entrée à 22 dB, le classique retrouve 15 passages sur 20, le pic lissé 19 à 20 sur 20. Limite connue : sur un signal très bruité (écart type 5 dB), la sensibilité Moyenne peut donner un faux passage de temps en temps et la Haute beaucoup ; la Basse n'en donne pas. **Rien n'a été essayé en vol.**
Aucun changement de chronométrage, de détection de passage, de RSSI, de seuils ni de protocole. Éléments **déplacés**, pas dupliqués : identifiants, états et données conservés.
- **Page Chrono** : les cartes « Session » et « Pilotes » sont fusionnées en « Paramètres de session » (Drone, Gate, Piste, Pilotes). « Mode de session » vient ensuite (la case « Voix » est à sa fin). Sous lui, une section « Calibrer la gate ou utiliser un preset » regroupe le calibrage manuel, la sensibilité (presets, seuils) et le tour minimum, puis le graphique RSSI. « Historique des sessions » reste en fin de page.
- **Record perso** : la carte n'est plus affichée sur la page Chrono. Elle reste dans le document (masquée) pour que le calcul et les données des records continuent de servir au Coach, à l'historique et aux résultats.
- **Réglages › Outils de diagnostic** (nouvelle page, depuis le hub ou depuis Matériel et firmware, avec retour à « Matériel et firmware ») : Diagnostic USB, état de la liaison (mesures transmises, MTU, reconnexions), sélecteur de puissance Bluetooth, niveau de la C5, test Wi-Fi OSD. « Matériel et firmware » garde récepteur, antenne, firmware et boîtier.
- Conseil « Petit circuit et petites gates » supprimé (il n'était affiché qu'à un endroit).
- Tests : `t51` (absence du conseil), `t52`, `t72`, `t75`, `t76` adaptés ; `t77` ajouté (ordre des sections, Record perso, Historique, Outils de diagnostic, 5 thèmes x 5 tailles). `t8` échoue aussi sans ce changement (id obsolète, script de captures).

Mission « audit, corrections et finalisation en vue de la V1.0 ». Rien de supprimé ; chronométrage, détection des tours,
RSSI, seuils, UUID, protocole NUS / UART et trames **inchangés**. **Aucun essai sur matériel réel** (C5, XIAO, téléphone).

### Bluetooth (`BleBridge.kt`, nouveau `BleLogic.kt`) — défauts confirmés à la lecture du code
- **MTU jamais remis à 23** entre deux connexions (une valeur négociée restait pour le boîtier suivant). Remis à 23 à chaque
  ouverture et fermeture ; plus grand seulement si `onMtuChanged` réussit ; si le téléphone ne répond jamais à la demande de
  MTU, la connexion continue avec 23 après 2 s (avant : échec au bout de 12 s).
- **Écritures GATT non vérifiées** : `onCharacteristicWrite` ignorait le statut ; une écriture sans réponse bloquait tous les
  envois suivants ; une pile occupée faisait réessayer sans fin toutes les 20 ms. Maintenant : statut vérifié, délai de 3 s,
  3 essais par morceau, pile occupée 1 s au plus, perte comptée (`txFailed`), notée au journal et signalée (message au plus
  toutes les 30 s), envois en attente comptés s'ils sont abandonnés à la fermeture.
- **`onScanFailed` absent dans la liste des boîtiers** : la fenêtre affichait « aucun boîtier trouvé » ; l'échec de
  `startScan` donnait « Aucun boîtier choisi ». Les 6 codes d'erreur sont expliqués (`BleLogic.scanError`).
- **Statut de `onServicesDiscovered` ignoré** et retour de `setCharacteristicNotification` / `discoverServices` non vérifiés :
  vérifiés, message clair.
- **Reconnexion** : un seul essai réel après une perte (l'échec de l'essai n'en programmait pas d'autre). Maintenant
  progressive (1,5 s, 1,5 s, 3 s, 5 s, 10 s, 15 s puis 30 s), abandon après 30 min, relance manuelle « Rechercher le boîtier
  maintenant » ; Bluetooth du téléphone coupé : attente sans redemander de l'activer à chaque essai, reprise dès qu'il revient
  (récepteur `ACTION_STATE_CHANGED`) ; une ouverture en cours au moment de la coupure est rejetée (avant : promesse en attente).
- **Android 8 à 11, localisation coupée** : la recherche ne trouvait rien sans le dire ; le message l'explique.
- État du lien exposé à la page (`bleState()`, `__c5bleState`) : idle, scan, connecting, open, reconnecting, btoff, error, lost.

### Interface
- Accueil, carte Récepteur : recherche, connexion, reconnexion (essai, prochain essai), Bluetooth coupé, erreur, boîtier
  introuvable, nom du boîtier ; « Liaison muette » si la liaison est ouverte mais sans mesure depuis 10 s (C5 éteinte derrière
  la XIAO). Écran de course inchangé.
- Réglages › Matériel : état USB ; en Bluetooth, état détaillé, version du pont XIAO, diagnostic (MTU, reconnexions, envois
  répétés et perdus).
- Coach : 4 onglets (Vue d'ensemble, Analyse, Objectifs, Progression) au lieu de 6 ; le programme est sous Objectifs,
  l'historique des recommandations sous Analyse. Rien de retiré.
- Historique › Vue générale : un pilote, toutes pistes → tableau « Par piste » (record, médiane, sessions, régularité).
- Badge « RC » et note « Release Candidate » ; une RC reçoit les versions de test suivantes comme une bêta.

### Animation d'ouverture (demande de l'utilisateur, ajoutée à la RC1)
- Vidéo de 3 s fournie par l'utilisateur, intégrée **à l'identique** à sa demande (`res/raw/intro.mp4`, même empreinte
  SHA-256 que l'original) : 1080×1920, 60 i/s, H.264 High niveau 4.2, son AAC stéréo, 11,5 Mo → APK +11,5 Mo environ.
  (Une version 720p 30 i/s sans son, 0,68 Mo, a été proposée puis écartée par l'utilisateur.)
- Son : en média ; la musique des autres applis baisse pendant les 3 s puis reprend (focus audio transitoire « peut baisser »).
- `IntroView.kt` : lecture matérielle (MediaPlayer + TextureView), recadrage centré plein écran, noir jusqu'à la première
  image, fondu de 250 ms vers la page qui s'est chargée derrière. Impossible à passer (appuis et Retour ignorés). Jamais
  bloquante : erreur de lecture (téléphone qui ne décode pas ce format), appli mise en arrière-plan ou 6 s → retirée.
- Début de la vidéo invisible sur téléphone (retour de l'utilisateur : léger lag au démarrage) : la lecture démarrait
  pendant l'animation d'ouverture de la fenêtre Android, avec un fondu d'entrée de 120 ms, et pendant le chargement de la
  page et du moteur de voix. Maintenant : première image décodée et affichée en pause, départ seulement quand la fenêtre
  est ouverte (`onEnterAnimationComplete`, sinon 700 ms), sans fondu ; page et moteur de voix chargés 350 ms après le
  départ de la vidéo (ou tout de suite sans animation).
- Saccade au passage de la 2e gate (retour de l'utilisateur) : la page et le moteur de voix se chargent maintenant
  **après** la vidéo (la page s'ouvre ~1 s plus tard) ; image réencodée à débit réduit à sa demande (« version 1 ») :
  toujours 1080×1920, 60 i/s, High 4.2, son d'origine copié tel quel, 11 Mbit/s (pointes 14) au lieu de 30,
  4,4 Mo au lieu de 11,5 (SSIM 0,976 avec l'original). APK : 22,3 → 15,2 Mo environ.
- Son de l'animation baissé de 35 % puis de 15 points de plus (demande de l'utilisateur) : `MediaPlayer.setVolume(0.50)`, fichier inchangé.
- Réglages › Affichage et voix › « Au démarrage » : case « Animation d'ouverture », pour les démarrages suivants
  (préférence native `ui/intro`). Test `tests-ui/t73.py` (FR/EN, 320 px) : OK.
- **Non essayé sur un vrai téléphone.** Le 1080p 60 i/s High 4.2 demande un décodeur matériel récent : à vérifier sur un
  téléphone modeste (si le décodage échoue, l'animation est simplement sautée).

### Anglais (demande de l'utilisateur, avant les captures anglaises du site)
- **Nom de l'appli en anglais** : l'en-tête affichait « LAP TIMER » / « FPV LAP TIMER IN YOUR BROWSER » (titres de la page
  d'origine, traduits seulement en français). `timer.html` : « Chrono FPV » ; `c5-i18n.js` : paires adaptées.
- **Coach traduit** : tous les textes du moteur (`c5-coach.js` : constats, synthèse, forces et axes de travail, objectifs,
  mesures, programmes et conseils, observations, recommandations) existent en anglais (`tr(fr, en)`, langue de l'appli) ;
  nombres « 4.31 s » / « 7% » en anglais. Calculs, seuils et structure des programmes inchangés (test). Objectifs affichés
  recalculés dans la langue courante (`goalTxt`) ; les recommandations et observations déjà enregistrées restent dans la
  langue où elles ont été écrites. Test `coach-en.test.mjs` (4 tests). Script de captures : `tests-ui/captures_appli.py`.

### Android et projet
- `usb.host` plus obligatoire (manifeste) ; sans effet sur l'installation de l'APK, utile pour une boutique.
- Sauvegarde Android : le modèle vocal (~42 Mo) et le cache des firmwares sont exclus ; avant, ils dépassaient le quota de
  25 Mo et la sauvegarde Google de l'appli (historique compris) était abandonnée.
- Gradle Wrapper 8.14.3 (`./gradlew`), vérifié ici (téléchargement et lancement).
- Tests d'interface sans chemins absolus (`tests-ui/base.py` : `HERE`, `project_file`, `C5_PORT`, `CHRONO_ROOT`) ; index de
  l'API firmware figé dans `tests-ui/c5idx.json`.

### Tests
Voir `VERSION_HISTORY.md` (1.0 RC1) : JS, Kotlin, interface avant/après, firmware.

## 1.0 bêta 4 — publiée le 16/12/2026 (versionName `1.0-beta4`, versionCode 42)

### Nouvelles fonctionnalités
- **« Chrono reprendre » / « Chrono restart »** (demande de l'utilisateur : après « Chrono stop » dit deux fois, rien ne
  permettait de relancer à la voix). Seulement après un arrêt par « Chrono stop » (arrêt au doigt : écoute coupée tout de suite,
  relance au doigt), l'écoute continue tant que l'écran des résultats est affiché, 5 minutes au plus (`WAIT_MS`), avec un bandeau « Dites « Chrono reprendre » pour relancer une
  session · écoute encore N min » et un bouton « Arrêter ». La commande fait comme le bouton « Recommencer » (même réglage,
  mêmes pilotes) ; si le départ est refusé (récepteur débranché…), la voix le dit. Pendant une pause, elle reprend (comme
  « go ») ; en plein vol, elle est ignorée. Quitter les résultats coupe l'écoute. L'annonce d'arrêt dit maintenant
  « Session arrêtée. Dites chrono reprendre pour en relancer une. »
- **Nouveau firmware FPVGate C5MK signalé au démarrage** (demande de l'utilisateur : jusqu'ici seul un petit badge « MàJ »
  apparaissait, et seulement avec un firmware officiel). La liste fpvgate.xyz, déjà chargée au démarrage, donne la dernière
  version ; si elle dépasse `prefs.fwSeen`, une fenêtre l'annonce une fois : version, date et notes de Louis (GitHub,
  `releases/tags/vX`, lecture publique, via `AppUpdater.fwNotes` ; 6 s au plus, sinon sans notes), puis un conseil selon la C5 :
  à jour, « tu peux la mettre à jour » + bouton « Mettre à jour la C5 » (installateur), ou firmware modifié (pas de bouton :
  l'officiel n'a pas le Bluetooth ; dit si la version modifiée de l'appli est déjà basée dessus ou suivra). La fenêtre attend
  8 s que la C5 donne sa version et se met à jour si elle arrive après. Référence : 1.3.0 pour une appli déjà utilisée (la
  1.3.1 sera donc annoncée), la version du jour pour une première installation. Jamais pendant une session, un tutoriel,
  une calibration, l'installateur ou la fenêtre de mise à jour de l'appli. Textes « firmware modifié » corrigés
  (« (Bluetooth) », « sans le Bluetooth du boîtier »). Tests : `tests-ui/t71.py` (16 vérifications, FR/EN, 320 px).
- **Firmware C5 1.3.1-bp4** (demande de l'utilisateur, après analyse de la 1.3.1 de Louis Hitchcock). La 1.3.1 officielle
  intègre nos commandes `bp` et `ant` (durcies : `bp err hex`, `ant err save`), des compteurs d'erreurs UART, un compteur
  `heard` dans les lignes S, des mises à jour par la gate qui reviennent en arrière si l'hôte ne confirme pas, la libération
  des anciennes broches TX après une mise à jour, les commandes `I` (numéro de série) et `H` (santé), et une variante
  C5-Zero sur GPIO11/12. Protocole USB de l'appli et filtre de détection inchangés. Notre « link UART host » (Bluetooth) a
  été reporté sur la 1.3.1 (3 conflits additifs dans `node.cpp`, résolus en gardant les deux) : tests PC du dépôt OK
  (dont 7 scénarios UART host), image C5-Zero compilée (pioarduino 55.03.35 / ESP-IDF 5.5.1 ; PlatformIO Core 6.1.18,
  la 6.2 casse le build avec SCons 4.11), marge SRAM 1 568 octets (officielle 2 528). Branche locale `c5-131-bp` du dépôt
  firmware, non poussée. Dans l'appli : `firmwares/fpvgate-c5mk-1.3.1-bp4-c5zero/` remplace le bp3, libellé « FPVGate C5MK
  modifié (Bluetooth) », patch source `c5mk-1.3.1-bp4.patch`. La 1.3.1 officielle arrive par l'API fpvgate.xyz (déjà
  « dernière »). Textes corrigés : conseil « firmware custom », tutoriel firmware (le firmware officiel se télécharge une
  fois), notices OSD / antenne / Bluetooth (« 1.3.1 ou plus récent »). Non testé sur le matériel.
- **Tutoriel des commandes vocales** (demande de l'utilisateur) : 6 étapes lues à voix haute (`VOICE_STEPS`, même
  lecteur que le tutoriel principal), lancées à la fin de l'installation du modèle et rejouables (« Comment ça marche ?
  (tutoriel) » dans la section). Contenu : mot d'appel « Chrono » + ordre, écoute seulement en session ; pause et reprise ;
  « Chrono stop » deux fois en 6 s ou bouton « Maintenir pour arrêter » ; après un arrêt à la voix, 5 min d'écoute et
  « Chrono reprendre » ; après un arrêt au doigt, écoute coupée et « Recommencer » ; essai avec « Tester ». Les mots suivent
  la langue de reconnaissance (« Chrono restart » en anglais). Le tutoriel reste dans les réglages. Tests : `tuto.test.mjs`
  (+1), `tests-ui/t70.py` (22 vérifications, FR/EN, 320 px, paysage).
- Android : le service au premier plan (micro compris) n'est plus arrêté à la fin de la session quand l'écoute continue
  (`voiceWait`) ; seule sa notification change (« En attente de « Chrono reprendre » »). Le relancer depuis l'arrière-plan
  serait refusé par Android 12+. La page reste active écran éteint pendant l'attente.
- Grammaires Vosk : « chrono reprendre » (FR) et « chronos restart » (EN). Essais synthétiques (voix espeak, sans bruit) :
  FR 15/15 commandes reconnues ; une phrase piège sur 18, « le chrono reprend », est prise pour « chrono reprendre » (elle ne
  peut relancer qu'après un arrêt, pendant l'attente). EN 13/15 (la voix britannique rate « resume » et « restart »).
- Tests : `voice.test.mjs` (+2), `tests-ui/t69.py` (relance, pièges, pause, bouton Arrêter, arrêt au doigt = pas
  d'écoute, résultats quittés, récepteur débranché, anglais, 320 px), `t65.py` adapté ; t55, t56, t57, t59 relancés : OK.

## 1.0 bêta 3 — publiée le 15/12/2026 (développée sous le nom provisoire « 1.1.1 bêta »)

Nom de publication décidé le 15/12/2026 : **1.0 bêta 3** (`versionName` `1.0-beta3`, tag `v1.0-beta3`,
APK `Chrono-FPV-1.0-beta3.apk`). versionCode 41 (la 1.0 bêta 2 publiée a le 39) : la mise à jour dans l'appli
la propose bien (vérifié avec le comparateur de versions). Les mentions « 1.1.1 » / « 1.1 bêta » ci-dessous et
dans le code désignent cette même version en développement ; aucune n'a été publiée.

Base : 1.1 bêta (branche `bluetooth-1.1`). Branche : `fiabilite-1.1.1`. versionCode 41.
Audit préalable : 3 problèmes reproduits par des tests avant toute correction (voir « Corrections »).

### Nouvelles fonctionnalités
- **Calibration : « le bon côté du drone »** (demande de l'utilisateur : un drone émet souvent plus d'un côté ;
  aux 4 coins, on tourne ce côté vers le centre de la gate). Sur l'écran d'avant la calibration : animation vue de
  dessus (le drone pivote sur le yaw, le lobe d'émission tourne avec lui, la courbe du signal monte quand le côté
  fort regarde le centre et descend de dos ; plus lent si « réduire les animations » est activé), puis le **vrai
  signal du pilote en direct** avec le meilleur niveau atteint et « ← côté fort » quand on y revient, seulement après un tour où le
  signal a varié d'au moins 3 dB (avant : « Tourne le drone sur lui-même ») ; bouton « Remettre à zéro ». Aux 4 coins : flèche vers le centre sur le dessin de la gate et consigne « le côté qui émet
  le plus tourné vers le centre » ; la voix le dit au premier coin. Le tutoriel (aide ⓘ de la calibration) le
  mentionne. Mesures, seuils et calcul de la calibration inchangés. Fichiers : `c5-extras.js` (`C5X.yawDemo`),
  `timer.html` (`calIntro`, `gateSvg`, consigne des coins), `c5-i18n.js`, `c5-tuto-content.js`, `c5-themes.css`.
  Tests : `t68.py` (31 vérifications : animation, synchronisation côté fort/faible, signal réel et maximum, flèche
  aux coins et pas au centre, anglais, 5 thèmes × 3 tailles dont paysage) ; t24, t56, t59 relancés : OK.
- **Fenêtre de patch note avant la mise à jour** (demande de l'utilisateur). Quand une nouvelle version est
  trouvée, une fenêtre affiche la version, « bêta », la taille et les notes de la release GitHub mises en forme
  (`C5Update.notesHtml` : titres, intertitres en gras, listes, gras/italique ; liens et images réduits à leur
  texte, blocs de code retirés, tout le reste échappé ; partie française ou anglaise selon la langue de l'appli,
  séparées par une ligne « *English*: » ou « **English** »). Elle s'ouvre une fois par version au démarrage
  (jamais pendant une course, un tutoriel, une calibration ou le guide firmware : elle attend), par « Voir » sur
  la carte de l'accueil et par « Mettre à jour » dans Réglages › À propos. **Le téléchargement ne démarre que
  par « Mettre à jour » dans la fenêtre**, qui suit ensuite la progression (Annuler) puis propose « Installer ».
  « Plus tard » / ✕ / Retour ferment et masquent la carte pour cette version. Logique de mise à jour (vérification
  de signature, installation) inchangée. Tests : `update.test.mjs` (+5), `t67.py` (36 vérifications : FR/EN,
  5 thèmes × 320×568 / 360×640 / paysage 800×360), `t50.py` adapté et OK.
- **Commandes vocales en anglais** (demande de l'utilisateur) : modèle `vosk-model-small-en-us-0.15`
  (Apache 2.0, 41 205 931 octets, SHA-256 vérifié). **Un seul modèle téléchargé**, choisi d'après la langue
  du téléphone (français -> français, autre -> anglais), modifiable dans les réglages (« Langue reconnue ») ;
  changer de langue supprime l'autre modèle. « chrono » n'existe pas dans le vocabulaire du modèle anglais
  (vérifié : Vosk l'ignore) : la grammaire anglaise utilise « chronos », même son, et on dit toujours
  « Chrono pause / go / resume / stop ». Essais réels (modèle anglais, voix espeak-ng, 4 voix dont un accent
  français) : 13/15 commandes reconnues au calme ; sur 24 phrases pièges, seule « the chrono stopped »
  donne « chronos stop » (qui ne fait que demander confirmation). Tests : `voice.test.mjs`, `t66.py`.
- **Commandes vocales hors ligne : « Chrono pause », « Chrono go » / « Chrono reprise », « Chrono stop »**
  (demande de l'utilisateur ; mot d'appel « Chrono »). Option dans Réglages › Affichage et voix
  (désactivée par défaut).
  - Reconnaissance **Vosk** (`com.alphacephei:vosk-android:0.3.75`, Apache 2.0) sur le téléphone, sans
    serveur, limitée à ces phrases (grammaire + `[unk]`). Modèle `vosk-model-small-fr-0.22` (Apache 2.0)
    **téléchargé une fois** (42 233 323 octets, SHA-256 vérifié, décompression protégée), pas dans
    l'APK ; supprimable. Bibliothèque native seulement ARM 64 / 32 bits, compressée : APK 3,9 -> 10,7 Mo.
  - Décision côté page (`c5-voice.js`, testée) : il faut « chrono » juste avant le mot ; seule la commande
    qui a un sens dans l'état actuel agit (en vol : pause ou stop ; en pause : go / reprise ou stop), donc
    une confusion de la reconnaissance est sans effet ; « stop » à redire dans les 6 s ; chaque commande
    acceptée est confirmée à voix haute (langue des annonces). La course ne se met pas en pause (dit).
  - Pause = `Session.pause()` (timer.html, ajout) : passages ignorés, tour en cours non compté (même règle
    qu'un redémarrage de la C5) ; go = le passage suivant relance (« resume »), tours déjà faits gardés.
    L'historique note le nombre de pauses. Écran de course : bandeau PAUSE + bouton « Reprendre » au
    doigt, témoin d'écoute.
  - Micro (RECORD_AUDIO, demandé à l'activation) coupé pendant que l'appli parle (pas de déclenchement
    par sa propre voix). Écoute seulement pendant une session (et pendant le test des réglages). Écran
    éteint : le service d'arrière-plan déclare aussi le micro (FOREGROUND_SERVICE_MICROPHONE).
  - Essais de reconnaissance réels (Vosk + modèle FR, voix de synthèse espeak-ng, 3 voix) : au calme,
    12/12 commandes reconnues, 0 déclenchement sur 18 phrases pièges ; avec un bruit de moteurs
    artificiel, nombreuses commandes ratées (à répéter) et confusions entre mots — d'où la décision selon
    l'état et le double « stop ». *Pas encore essayé avec une vraie voix sur le terrain.*
  - Fichiers : `VoiceCommands.kt` (nouveau), `MainActivity.kt`, `SessionService.kt`, `AndroidManifest.xml`,
    `app/build.gradle.kts`, `c5-voice.js` (nouveau), `timer.html` (pause + crochets), `c5-extras.js`
    (section des réglages), `c5-themes.css`. Tests : `voice.test.mjs` (9), `tests-ui/t65.py`.
- **Après « firmware absent » : accueil puis tutoriel** (demande de l'utilisateur). Dès que le firmware
  répond (installé par l'installateur, ou carte sortie du mode téléchargement), après 1,2 s pour lire la
  version : installateur fermé, panneaux fermés, accueil, message « Firmware OK : la carte répond
  (version) », puis le tutoriel de l'appli démarre (étape 1, ou reprise s'il était interrompu plus loin).
  Pas de tutoriel si l'utilisateur a choisi « Ne plus proposer », ni pendant une session ; rien de tout
  ça avec une carte qui a déjà son firmware. Test : `t64.py`.
- **Conseil « firmware custom »** (demande de l'utilisateur) : l'installateur de firmware affiche en tête du
  choix « Conseil : vérifiez s'il existe un firmware modifié (« custom ») pour votre carte. Il comporte
  souvent des ajouts absents de la version officielle. », et cite le firmware modifié inclus dans l'appli
  et ses ajouts (OSD dans les lunettes, choix d'antenne, Bluetooth) ; le guide « Installer le firmware »
  le dit aussi (étape 2). Test : `t63.py`.
- **Tutoriel, fin** : dernière phrase ajoutée, « Et pensez à faire un tour dans le menu Réglages pour
  ajuster l'application à vos préférences : thème et couleurs, voix, affichage, alertes de réception. »
- **Carte restée en mode téléchargement : redémarrée sans la débrancher** (retour d'essai de
  l'utilisateur : après le test BOOT, il fallait débrancher / rebrancher, sinon le guide d'installation
  revenait). Cause : sur l'ESP32-C5 branchée par son propre USB (USB-Serial/JTAG), l'impulsion RTS
  peut laisser la puce en mode téléchargement.
  - Fin d'installation (ESP32-C5) : redémarrage complet par le chien de garde LP_WDT, comme le mode
    « watchdog-reset » d'esptool 5.7 (réactivé pour le C5) : mêmes registres et valeurs (0x600B1C00,
    clé 0x50D83AA1, délai 2000, (1<<31)|(5<<28)|(1<<8)|2) ; impulsion RTS en secours
    (`EspRomFlasher.watchdogResetC5`, `writeReg`).
  - Nouveau `FirmwareFlasher.reboot()` / `C5Native.flashReboot()` : si la puce répond en mode
    téléchargement, elle est redémarrée sur son firmware ; rien n'est écrit dans la flash ; sinon rien
    n'est fait. Réponse `C5X.rebootDone`.
  - Firmware muet après 7 s : une tentative automatique de redémarrage avant d'annoncer « Firmware
    absent » (au plus une toutes les 2 minutes : pas de boucle avec une carte vraiment vide). Carte
    Récepteur : « redémarrage de la carte… » pendant ce temps ; bouton « Redémarrer la carte » avec
    une explication ; le guide le mentionne.
  - Tests : `EspRomFlasherTest.c5WatchdogReset` (simulateur ROM : les 4 écritures exactes),
    `tools/romsim.py` (enregistre les WRITE_REG), `tests-ui/t62.py`. *À confirmer sur la vraie carte.*
- **Carte neuve sans firmware : détectée et guidée vers l'installation** (demande de l'utilisateur).
  Avant : une ESP32-C5 vide se présente sur l'USB comme une carte FPVGate ; l'appli affichait
  « Connecté » en vert, sans firmware ni mesure, et la calibration parlait du canal du pilote.
  Maintenant : si ni réponse texte (hors lignes « bridge » du pont Bluetooth) ni mesure n'arrive,
  « status » est redemandé à 3,5 s ; à 7 s la carte Récepteur affiche « Firmware absent » (point et
  pastille orange, plus de « Connecté » vert), une explication, « Installer le firmware » (installateur
  intégré, carte présélectionnée) et « Comment faire ? ». Un guide du style du tutoriel (3 étapes, voix,
  mise en évidence du bouton) s'ouvre tout seul, une fois par connexion, jamais par-dessus le tutoriel
  ni pendant une session ; il ne lance rien : son dernier bouton « Installer maintenant » ouvre
  l'installateur. Démarrer et Calibrer sont refusés tant que le firmware ne répond pas. Le tutoriel
  principal le dit à l'étape Récepteur. Dès que le firmware répond, tout redevient normal.
  Réception et chronométrage inchangés (`timer.html` : un crochet en lecture seule `c5Records`).
  La carte vierge n'est pas reconnue en tant que telle (messages de démarrage de la puce non lus) :
  le message dit « le firmware ne répond pas ». Tests : `t61.py`, `tuto.test.mjs`. *Pas encore essayé
  avec une vraie carte vierge.*
- **Voix du tutoriel et des aides plus rapide : ×1,3 par défaut** (demande de l'utilisateur, au lieu de ×1,0).
  Une vitesse 1,0 enregistrée avant ce changement (ancien défaut) passe à 1,3 ; une vitesse choisie ensuite
  est gardée (`c5x.tuto.v = 2`). Réglable de 0,7 à 1,5 dans Réglages › À propos et support. Test : `t60.py`.
- **Tutoriel guidé vocal et aides contextuelles** (demande de l'utilisateur ; audit et plan validés avant
  le code, correction demandée : ne jamais dire « Pilote 1 »).
  - 9 étapes sur les vrais écrans : Bienvenue, Récepteur C5, Pilotes, Calibration, Entraînement /
    Course, Formats de course, Réglages de course, Historique et statistiques, Fin. La zone concernée
    est mise en évidence (contour lumineux, couleurs du thème actif et de la couleur perso), avec une
    bulle « Étape n / 9 », Précédent, Suivant / Terminer, Réécouter, Pause / Reprendre, Voix, Quitter.
    L'étape 8 ouvre l'Historique (navigation seulement) puis revient à l'accueil.
  - Textes adaptés aux états réels (C5X.tutoCtx, lecture seule) : récepteur connecté (USB / Bluetooth)
    ou non, pilote par défaut / pilotes nommés, gate calibrée (nom, entrée, sortie) ou préréglage, mode,
    formats visibles, nombre de sessions. Rien n'est inventé.
  - Aucune action : une couche transparente bloque les appuis sur l'appli pendant le tutoriel ; aucune
    calibration, aucun changement de mode ou de réglage, aucune donnée modifiée (vérifié par test).
    Le tutoriel se ferme (progression gardée) si une session démarre ; il ne s'ouvre pas pendant une
    session.
  - Voix : moteur TTS d'Android (pas de fichier audio, pas de serveur), lecture phrase par phrase
    (`C5Native.tutoSpeak`, signal de fin `C5Tuto.ttsEvent`), asynchrone ; pause / reprise à la phrase
    près ; arrêt immédiat à la fermeture (`tutoStop`). Le moteur n'est pas libéré : il sert aussi aux
    annonces de tours. `ttsInfo` lit le vrai moteur : prêt, voix de la langue installée, besoin
    d'Internet. Sans moteur, sans voix française ou en cas d'échec : texte seul, tout reste utilisable.
    Voix en français (anglais si l'appli est en anglais). Volume et ducking : ceux des annonces.
  - Proposé au premier lancement, et une fois aux utilisateurs actuels après la mise à jour : Commencer,
    Plus tard (reproposé au lancement suivant après 20 h), Ne plus proposer. Jamais relancé tout seul.
    Mémorisation `c5x.tuto` (état, étape, voix, vitesse) ; fermeture de l'appli pendant le tutoriel =
    interrompu, reprise possible.
  - Réglages › À propos et support › Tutoriel guidé : état, Lancer / Reprendre à l'étape n,
    Recommencer, voix du tutoriel et des aides, vitesse.
  - Aides ⓘ : cartes Récepteur, Pilotes, Calibrer la gate ; Mode, Format, Tours / Durée, Sensibilité,
    Seuils de la gate, Tour minimum sur l'accueil ; Sensibilité, Tour minimum, Calibration dans
    Réglages › Chronométrage ; Historique. Explication écrite + voix, sans déclencher la fonction.
  - Fichiers : nouveaux `c5-tuto-content.js` (textes FR / EN séparés du code), `c5-tuto.js`
    (gestionnaire, mise en évidence, aides) ; `MainActivity.kt` (`ttsInfo`, `tutoSpeak`, `tutoStop`,
    événement de fin de phrase) ; `timer.html` (2 balises script) ; `c5-extras.js` (`tutoCtx`, section
    des réglages, bouton Retour) ; `c5-themes.css` (styles, variables du thème uniquement).
    APK : +42 Ko.
  - Tests : `app/src/test/js/tuto.test.mjs` (6), `tests-ui/t59.py` (les 15 points demandés, récepteur
    connecté et déconnecté). Voix simulée : la vraie voix Android et le hors-ligne réel restent à
    vérifier sur le téléphone. Les tests d'interface existants passent un tutoriel « déjà vu »
    (`base.py`).
  - Correction trouvée par les tests de tailles d'écran (défaut existant, hors tutoriel) : en anglais
    sur 360 px, « Not connected (USB beta) » débordait de l'en-tête ; texte maintenant tronqué.
- **Accueil : seuils de la gate à la place de la sensibilité** (retour de l'utilisateur). Quand une gate
  calibrée est appliquée (valeurs perso, sensibilité autre qu'Auto — même règle que `thresholds()`), le
  sélecteur de sensibilité, qui ne servait plus, est remplacé par « Détection : seuils de la gate »
  (nom de la gate, entrée / sortie, ou valeurs par pilote si elles diffèrent) et un bouton « Utiliser une
  sensibilité à la place » (même effet que décocher « valeurs personnalisées »). Réglages ›
  Chronométrage inchangé. Test : `tests-ui/t58.py`.
- **Volume de la voix réglable** (demande de l'utilisateur : voix trop faible face à YouTube). Réglages ›
  Affichage et voix : curseur 50 à 300 % (100 % = normal). Sous 100 % : paramètre volume du moteur de
  synthèse ; au-dessus : amplification par l'effet `LoudnessEnhancer` d'Android sur une session audio
  réservée aux annonces (`KEY_PARAM_SESSION_ID`), jusqu'à +9,5 dB. Nouveau choix « Pendant une annonce,
  la musique des autres applis : Baisse / Se met en pause » (focus audio transitoire avec ou sans
  baisse). Réglages gardés (`c5x.prefs` : `voiceVol`, `voiceDuck`) et renvoyés à Android au démarrage.
  Test : `tests-ui/t57.py`. *Amplification et pause pas encore essayées sur un téléphone ; le moteur
  de synthèse doit accepter la session audio (cas du moteur Google).*
- **Accueil compact et thème « Compétition »** (demande de l'utilisateur, concept graphique « C — Compact »).
  Audit puis proposition validés avant le code. Refonte visuelle uniquement : chaque commande de
  l'accueil actionne la commande d'origine du chrono (`segMode`, `segSens`, `minLapIn`, `lapsPlus`,
  `timePlus`, `btnAddPilot`, `btnCalib` via `hooks.calibrate`, `btnConnect`, `chkVoice`), déplacée ou
  pilotée, jamais dupliquée ; horloge, réception, détection, calibration, historique, statistiques,
  sauvegardes et paramètres de chronométrage inchangés.
  - Cartes : Récepteur (état réel : connecté / non connecté, USB ou Bluetooth, « réception en cours »
    seulement si le niveau mesuré bouge, firmware, antenne ; bouton Connecter, choix USB / Bluetooth et
    aide de branchement quand il n'est pas connecté), Pilotes (pastilles nom · canal, ajouter, gérer),
    Calibrer la gate (état réel : préréglage, seuils perso avec valeurs et modèle de gate, ou Auto ;
    aucune « calibration nécessaire » inventée), Mode de session (Entraînement / Course), Format de
    course (Premier à N tours, Max de tours, Meilleur tour, 3 consécutifs : les 4 formats existants, le
    dernier choisi est retenu), Tours / Durée, Sensibilité, Tour minimum, Voix. Session (drone, gate,
    piste) et record perso gardés, en plus compact. Graphique RSSI inchangé.
  - **Sans récepteur, l'accueil complet s'affiche** (l'écran Connecter d'origine reste dans la page,
    masqué). Démarrer ou Calibrer sans récepteur : rien ne démarre, la carte Récepteur est montrée
    (même règle qu'avant : `start()` refusait déjà sans récepteur).
  - Sensibilité, tour minimum et voix reviennent sur l'accueil (même élément prêté aux Réglages quand
    on les ouvre, puis rendu : `park()`). La carte Pilotes / Détection / Firmware d'avant
    (`c5xSetupSum`) est masquée, pas supprimée.
  - **Thème « Compétition »** (bleu nuit, accent bleu électrique `#2f7bff`, secondaire violet `#8a5cff`),
    thème par défaut **d'une nouvelle installation seulement** : un thème déjà enregistré est gardé, et
    des préférences existantes sans thème gardent Néon (ancien défaut). Migrations des anciens thèmes
    conservées.
  - **Couleur secondaire** `--accent-2` (tous les thèmes) : celle du thème quand l'accent est « Auto »,
    sinon l'accent décalé de 55° (suit les 12 couleurs et la couleur perso). Tous les nouveaux éléments
    n'utilisent que les variables du thème.
  - Tablette en paysage : accueil sur une colonne centrée. Sélecteur de thème sur 3 colonnes.
  - Fichiers : `c5-extras.js` (thème, `buildHome`, `homeRender`, `park`), `c5-themes.css` (thème +
    composants `.c5x-h*`), `c5-i18n.js` (2 textes), `c5-hud.js` (polices du thème pour l'image partagée).
    Test : `tests-ui/t56.py`.
- **Chrono en arrière-plan pendant une session** (demande de l'utilisateur : écouter de la musique ou
  YouTube en même temps). Avant : en passant sur une autre appli ou en éteignant l'écran, Android mettait
  la page en veille et les passages n'étaient plus comptés. Maintenant, pendant une session :
  service au premier plan `SessionService` (notification « Chrono en cours · <mode> », type
  `connectedDevice`, verrou processeur partiel, 6 h au plus) ; la WebView reste « visible » pour
  Chromium (`KeepAliveWebView`, pas de `onPause`) et son processus garde la priorité
  (`setRendererPriorityPolicy`). Démarré / arrêté par la page (`C5Native.sessionActive`, début et fin de
  session dans `timer.html`). Android 13+ : autorisation des notifications demandée une fois.
  Permissions ajoutées : FOREGROUND_SERVICE, FOREGROUND_SERVICE_CONNECTED_DEVICE, CHANGE_NETWORK_STATE
  (prérequis Android 14 du type `connectedDevice`), WAKE_LOCK, POST_NOTIFICATIONS ; ACCESS_COARSE_LOCATION
  (≤ Android 11, complète FINE, erreur lint existante corrigée). Test : `tests-ui/t55.py`.
- **Annonces vocales prioritaires sur la musique** : pendant chaque annonce, l'appli prend le focus audio
  « transitoire, avec baisse du son » (`AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK`, usage « guidage vocal ») :
  la musique des autres applis baisse puis revient 0,35 s après la dernière phrase. Certaines applis
  mettent en pause au lieu de baisser (choix de l'appli de musique). Les bips ne sont pas concernés.
- *Service, focus audio et fonctionnement écran éteint : compilés et vérifiés par lint, pas encore essayés
  sur un téléphone.*
- **Mode Bluetooth refusé si la carte XIAO ESP32-S3 ne répond pas** (demande de l'utilisateur). Avant :
  le choix « Bluetooth » (écran Connecter et Réglages › Matériel) était accepté sans vérification. Maintenant :
  une courte recherche Bluetooth (5 s, service du pont, `BleBridge.probe()` / `bleProbe` côté page) ;
  pendant la recherche, « Recherche de la carte XIAO ESP32-S3 du boîtier… » ; si aucune XIAO n'est
  entendue, ou si le Bluetooth est désactivé / l'autorisation refusée, le mode reste en câble USB et un
  message explique pourquoi et quoi vérifier (boîtier allumé, à portée, firmware du pont). Une 2e touche
  pendant la recherche est ignorée. Test : `tests-ui/t54.py` (FR / EN, 3 thèmes, 320 px). *Recherche
  Bluetooth réelle pas encore essayée sur le matériel.*
- Journal permanent des évolutions : `CHANGELOG.md`, `RELEASE_NOTES.md`, `VERSION_HISTORY.md`.
- Journal de diagnostic des 10 dernières calibrations de la gate (`c5x.calLog`, compris dans la sauvegarde complète).
- Historique : carte « Contrôle de l'historique » (sessions mises de côté, réparées, récupérées, archivées).

### Corrections
- **Horloge du C5** (`c5-clock.js`, branchée dans `C5Link._chipSeconds` de `timer.html`). Avant : un
  redémarrage du C5 n'était presque jamais détecté (seulement si le compteur de pertes reculait) ;
  reproduit : après un redémarrage à 10 min d'allumage, l'horloge reculait de 598 s et **tous les
  passages suivants étaient rejetés** (« trop tôt ») ; après 40 min, le redémarrage était pris pour un
  débordement et les temps sautaient de **+31,6 min**. Maintenant : chaque saut d'horloge est comparé au
  temps réellement écoulé sur le téléphone : débordement (continuité exacte), petit recul (mesures
  allégées / plusieurs pilotes : ignoré), coupure de liaison avec le même C5 (même référence),
  redémarrage ou autre C5 (nouvelle référence). Après un redémarrage : détecteurs remis à zéro, le tour
  en cours de chaque pilote **n'est pas compté** (aucun temps inventé), le passage suivant repart
  (« resume »), les tours déjà faits sont gardés, la session enregistre `clockResets`, un message
  l'explique. Le temps logique ne recule jamais. Sans incident, les temps sont identiques à ceux de la 1.1.
- **Calibration** (`c5-calib.js`, utilisé par `calResults()`). Avant : reproduit, une calibration était
  déclarée réussie avec une entrée à 8 dB alors que le centre de la gate n'était qu'à 7,5 dB (aucun
  point dans la gate n'atteignait l'entrée). Maintenant : mêmes formules de seuils qu'avant pour les
  calibrations valides (vérifié sur 200 cas), mais refus motivé si l'entrée n'est pas au moins 1 dB sous
  le niveau à détecter (coin le plus faible ou milieu de la gate) et sous le centre, si l'hystérésis
  entrée / sortie est < 1 dB, si la sortie tombe dans le bruit, si le signal à côté de la gate est trop
  fort, si une mesure est instable (> 15 dB de variation dans la gate, > 10 dB de bruit loin de la gate),
  si le récepteur sature pendant les mesures de fond, si un point manque. Avertissements : bruit
  modéré, saturation dans la gate, coin incohérent (> 12 dB sous les autres), mesure un peu instable.
  Saturation lue sur chaque lecture (drapeau CLIP / compteur clips). Les réglages déjà enregistrés ne
  sont pas modifiés.
- **Calibration : mesure de référence à 2 m au lieu de 10 m** (retour d'essai sur le terrain, petit
  circuit type RaceGOW). Constat de l'utilisateur : le préréglage « Basse » (16 / 8 dB) détectait mieux
  que la calibration. Cause : les seuils sont comptés au-dessus du niveau de fond, et pendant le vol ce
  fond se cale sur le point le plus éloigné du tour (quelques mètres seulement sur un petit circuit).
  Une référence prise à 10 m était bien plus basse que ce fond réel, donc l'entrée calculée était trop
  haute et des passages étaient manqués. Maintenant le premier point se mesure à 2 m devant la gate,
  dans l'axe d'arrivée (textes, consigne vocale, aide et traductions mis à jour). Formules inchangées.
  *Pas encore réessayé sur le terrain.*
- **Historique** (`c5-data.js`, `c5-extras.js`, `c5-backup.js`). Avant : reproduit, une session avec une
  date illisible était **supprimée en silence** (résultat « ok ») puis effacée à la sauvegarde
  suivante ; une session avec un temps au tour non numérique était gardée, et l'appli **exportait** cette
  sauvegarde puis **refusait de la restaurer**. Maintenant : une seule validation (`validateSession`)
  pour l'ouverture, l'export et la restauration ; sessions invalides **mises en quarantaine** avec leurs
  données d'origine (`c5x.history.quarantine`, comprise dans la sauvegarde complète), jamais effacées ;
  copie de sécurité native de l'historique d'origine avant toute réparation ; réparations sûres et
  signalées (date en texte, identifiant manquant, nom de pilote manquant, identifiant en double
  renommé) ; doublon exact mis de côté ; temps impossibles (≤ 0, > 24 h, non numériques) refusés, jamais
  corrigés en douce. Restauration d'une sauvegarde partiellement abîmée : sessions valides restaurées,
  sessions abîmées mises de côté et listées (avant : refus complet).

### Optimisations
- Logique d'horloge, de calibration et de validation de l'historique sortie en modules purs testables
  sous Node (`c5-clock.js`, `c5-calib.js`, `validateSession` / `checkSessions`).

### Sécurité et intégrité des données
- Copie durable de l'historique côté Android (`history-mirror.json`, écriture atomique `DurableStore`),
  mise à jour à chaque enregistrement ; au démarrage, les sessions présentes dans la copie mais absentes
  de la page (fermeture brutale juste après l'écriture, stockage WebView vidé) sont remises.
- Au-delà de 300 sessions, les plus anciennes sont d'abord copiées dans un fichier d'archive natif
  (`backups/history-archive-*.json`) au lieu d'être effacées en silence.
- Sauvegarde complète : 2 nouvelles données (`c5x.history.quarantine`, `c5x.calLog`). Format inchangé
  (version 1), les anciennes sauvegardes restent lisibles.

### Compatibilité
- Android : nouvelle interface native `historyWrite` / `historyRead`. Aucune nouvelle permission.
- C5MK, XIAO ESP32-S3, Bluetooth, USB, HDZero : firmwares inchangés (1.3.0-bp3 et pont OSD + Bluetooth de la 1.1).
- La reconnexion USB / Bluetooth passe par la même vérification d'horloge (`reopen`).

### Tests effectués (automatisés, sur PC / navigateur, sans matériel)
- Tests JS (Node) : **142 / 142** réussis (avant : 99 / 99). Nouveaux : `clock.test.mjs` (17, dont
  8 de bout en bout avec les vraies classes C5Link / PassDetector / Session de `timer.html`),
  `calib.test.mjs` (13), `history.test.mjs` (11), `backup.test.mjs` (+2, 1 test adapté : une session
  abîmée n'entraîne plus le refus complet mais sa mise de côté).
- Tests Android (JUnit) : **10 / 10** réussis (inchangés).
- Tests d'interface (Playwright, faux récepteur) : 20 scénarios OK (t24, t28, t29, t31, t34, t37, t38, t39, t40, t42-t46, t48-t53), dont 1 nouveau (t53 : quarantaine, copie durable, réparation de l'historique) ; t47 (5 thèmes × 5 tailles × 20 pages) : aucun débordement, aucune erreur, aucun bouton trop petit.
- Calibration : t24 (scénarios simulés) donne les mêmes seuils qu'avant à ±0,5 dB près ; ce test tire du
  bruit aléatoire et varie d'une exécution à l'autre, y compris sur la 1.1 (constaté).

### Limitations connues
- **Rien n'a été essayé sur du matériel réel** (téléphone + C5 + XIAO) : détection d'un vrai redémarrage
  du C5, coupures Bluetooth / USB réelles, copie durable après un vrai arrêt brutal.
- Un C5 qui redémarre puis atteint, avant la reconnexion, une horloge proche de l'ancienne (coupure
  plus longue que son temps d'allumage précédent) peut ne pas être détecté si les mesures arrivent en
  continu ; à la reconnexion, ce cas est détecté.
- Reprise d'une course après fermeture de l'appli : comportement inchangé (la reprise s'appuie sur le
  temps écoulé, pas sur l'horloge du C5).
- Seuils de stabilité de la calibration (15 dB / 10 dB) choisis sans mesures réelles : à confirmer.

---

## 1.1 bêta — 13/12/2026 (non publiée, branche `bluetooth-1.1`)

### Nouvelles fonctionnalités
- Mode Bluetooth (boîtier 2 cartes) : choix USB / Bluetooth sous « Connecter » et dans Réglages › Matériel ;
  recherche, choix et reconnexion automatique du boîtier ; état de la liaison ; « Oublier ce boîtier ».
- Firmware C5 1.3.0-bp3 (« link UART host » : lignes `~` sur l'UART du lien, trames renvoyées) et pont
  XIAO ESP32-S3 OSD + Bluetooth (service Nordic UART, mesures allégées en gardant les pics).

### Tests effectués
- Automatisés : 99 tests JS, 10 tests Android, tests d'interface ; firmware C5 : tests PC du dépôt + 7
  scénarios « UART host » ; pont XIAO : 20 vérifications de l'allègement des mesures.
### Limitations connues
- Non testé sur le matériel. Les étapes de l'écran « Connecter » parlent encore de brancher le récepteur.

## 1.0 bêta 2 — 13/12/2026 (publiée)
### Nouvelles fonctionnalités
- Mises à jour automatiques depuis les releases GitHub (vérification quotidienne, contrôle de la signature, confirmation Android).
- Conseil « petit circuit : IPEX sans antenne, sensibilité Moyenne ».
### Tests effectués
- Automatisés : 99 tests JS, 10 tests Android, tests d'interface. Pas d'essai sur le matériel.

## 1.0 bêta — 13/12/2026 (publiée, release supprimée ensuite)
- Badge bêta, README, licences, captures, notes de version. APK signé en version de publication.

## 1.0 — 13/12/2026 (non publiée seule)
- Signature de publication (clé `chrono-fpv-release.jks`), libellés sans numéro interne.

## 3.13 — 13/12/2026 (développement)
- Coach FPV : moteur d'analyse, objectifs, programmes adaptatifs, apprentissage, interface, tests.

## 3.12 — 13/12/2026 (développement)
- Sauvegarde complète (export / import / restauration tout-ou-rien), analyse de réception RSSI, refonte visuelle, tests.

## 3.11 — 13/12/2026 (développement)
- Sauvegarde automatique et reprise de session, identifiants permanents des pilotes, historique en 5 vues, comparateur, tests.

## 3.10 — 12/12/2026 (développement)
- État de référence du dépôt.

## Version web (PWA) — `docs/app/` — publiée sur le site le 19/12/2026 (essai)
- **Réalisé** : copie de la page du chrono (`timer.html` + scripts/CSS/polices) dans `docs/app/`, avec `manifest.webmanifest`, `sw.js` (cache hors ligne), `c5-web.js` (bandeau d'information fermable, inactif dans l'APK) et icônes. `noindex` pour ne pas concurrencer le site. Sources de l'APK inchangées ; firmwares et archives de boîtier non copiés.
- **Perdu par rapport à l'APK** : mise à jour des firmwares, commandes vocales hors ligne (Vosk), reconnexion Bluetooth automatique, minuteur en arrière-plan. Récepteur : WebUSB / Web Serial / Web Bluetooth, Chrome ou Edge uniquement.
- **Testé (automatisé, Chromium sans pont natif)** : page chargée sans erreur JavaScript, service worker actif, 47 fichiers en cache, rechargement hors ligne OK, bandeau fermable. **Non testé** : récepteur réel, téléphone, vol.
- Rien n'est poussé sur GitHub : la mise en ligne attend ta validation.
