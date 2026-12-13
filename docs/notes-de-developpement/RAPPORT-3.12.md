# Chrono FPV (FPVGate C5MK Timer) — version 3.12 : rapport

**Base et compatibilité.**
- Base : 3.11 (tag git `v3.11`, ZIP 3.11 conservé). versionCode 35, versionName 3.12.
- L'APK a la même signature de débogage (certificat 513b3894…4688) : il s'installe par-dessus la 3.11 sans perte.

**Ce qui n'a pas été modifié** (rien retiré des points 1 à 5) :
- chronométrage, détection des passages, USB et communication avec la C5 ;
- firmware, flasheur, OSD HDZero ;
- pilotes et drones, statistiques et comparateur.

**Ajouts dans `timer.html`** : uniquement des appels en lecture vers l'analyse de réception (voir point 7) et la fonction `say` exposée pour les alertes vocales.

## Point 6 — Sauvegarde et restauration complètes

Accès : Réglages › Données › **Sauvegarde et restauration**. Code : `c5-backup.js`, plus 6 fonctions natives dans `MainActivity.kt`.

### Contenu

- **Inclus** (8 données, rien d'oublié dans le stockage de l'appli) :

  | Donnée | Contenu |
  |---|---|
  | `c5mk.timer` | pilotes avec identifiants, canaux, drone de chaque pilote, sensibilité, seuils perso, temps minimum, voix, mode de course |
  | `c5x.prefs` | thème, couleurs, affichage, voix, OSD, piste choisie, réglages de l'analyse de réception |
  | `c5x.history` | sessions, tours, statuts, bilans de réception |
  | `c5x.pilots` | fiches pilotes et identifiants permanents |
  | `c5x.drones` | drones et identifiants |
  | `c5x.tracks` | pistes |
  | `c5x.gates` | modèles de gate |
  | `c5x.schema` | version du format de l'historique |

- **Exclus volontairement :**
  - la session en cours (temporaire) ;
  - les copies de sécurité ;
  - le cache des firmwares (retéléchargeable) ;
  - **la clé API firmware** (un secret : jamais exportée ; un test le vérifie).

### Format du fichier

- Fichier JSON lisible, par exemple `chrono-fpv-sauvegarde-2026-12-13-09h05.json`.
- Champs : `format`, `formatVersion` (1), `minReaderVersion`, version de l'appli, date de création, compteurs, liste des données et empreinte **SHA-256**.
- L'empreinte est calculée sur tout le fichier, clés triées. Elle détecte un fichier tronqué, abîmé ou modifié.

### Créer une sauvegarde

- **« Enregistrer le fichier… »** ouvre le sélecteur Android : mémoire du téléphone, Google Drive, carte SD. Le fichier écrit est **relu et comparé** avant d'afficher « enregistrée ».
- **« Envoyer… »** passe par le partage Android : Quick Share vers un autre téléphone, PC, mail.
- Une donnée illisible sur le téléphone est signalée avant l'export, jamais omise en silence.

### Restaurer

1. « Choisir un fichier… ».
2. Contrôles avant toute modification : empreinte, format compatible, type et contenu de chaque donnée (temps au tour numériques, identifiants uniques, etc.). **Une seule erreur bloque tout** : pas de restauration partielle.
3. Récapitulatif : pilotes, drones, pistes, sessions, date, version d'origine, avertissements.
4. Confirmation en deux appuis.
5. **Copie de sécurité** des données actuelles, écrite puis relue. Si elle échoue, rien n'est restauré.
6. Remplacement tout-ou-rien : en cas d'erreur d'écriture (stockage plein), l'état d'avant est remis.
7. Rechargement de l'appli et message indiquant le nom de la copie de sécurité.

Les identifiants des pilotes et des drones sont conservés tels quels.

### Versions

- Un fichier d'un format plus ancien passe par une table de migrations, prête pour les évolutions futures.
- Un historique d'avant la 3.11 (sans identifiants) est restauré avec `c5x.schema = 1`. L'appli refait alors la migration des identifiants au démarrage, avec sa propre copie de sécurité.
- Un fichier d'une version plus récente est refusé, sauf si son `minReaderVersion` le permet. Dans ce cas, les données inconnues sont ignorées et un avertissement s'affiche.

### Copies de sécurité

- La liste des copies internes est affichée : avant restauration, avant migration, avant « Tout effacer », historique illisible.
- Chaque copie peut être **restaurée** (s'il s'agit d'une sauvegarde complète) ou **envoyée**.

## Point 7 — Analyse de la réception

Code : `c5-rx.js`.

### Données réellement disponibles

Vérifié dans le firmware, `multipilot/src/frame.h` et `main.cpp`.

- **Par pilote et par cycle de mesure :**
  - heure de la C5 ;
  - niveau brut et filtré en dB ;
  - gain ;
  - nombre d'échantillons saturés ;
  - indicateurs « mesure ratée », « gain déplacé », « saturation », « mode de secours ».
- **Par trame :**
  - numéro de séquence (révèle les trames perdues) ;
  - compteur de trames abandonnées par la C5 ;
  - durée du cycle.

**Limites de ces mesures :**
- **Le dB de la C5 est relatif** (10·log10 de la puissance de bande), pas des dBm. Il dépend du gain et du récepteur.
- Le niveau baisse aussi **normalement** quand le drone s'éloigne de la gate.
- Une « chute » en plein tour n'est donc pas une anomalie, et l'appli ne la présente jamais comme telle.

### Écoute passive

- `timer.html` transmet à l'analyseur ce que le détecteur a déjà calculé : fond, niveau au-dessus du fond, passages acceptés ou rejetés, tours comptés.
- Rien n'est renvoyé vers la détection, et la calibration n'est pas analysée.

### Deux indicateurs sur 5 niveaux (Excellente / Bonne / Moyenne / Faible / Critique)

- **Qualité de mesure, seconde par seconde.** Part des mesures attendues réellement reçues et valides. Le rythme attendu est **mesuré** pendant la session (médiane des écarts entre mesures), il n'est pas supposé.
  - Excellente : au moins 98 % et pas de saturation.
  - Bonne : au moins 90 %.
  - Moyenne : au moins 75 %.
  - Faible : en dessous de 75 %.
  - Critique : aucune mesure dans la seconde.
  - C'est la base du « % du temps dans chaque niveau ».
- **Qualité des passages.** Marge entre le pic et le seuil d'entrée **en vigueur à ce passage**. Les seuils sont exprimés en multiples de h = entrée − sortie (l'hystérésis du détecteur) :
  - Faible : marge < 1 h ;
  - Moyenne : < 2 h ;
  - Bonne : < 4 h ;
  - Excellente : au-delà.
- Tous ces seuils se règlent dans Chronométrage › Analyse de la réception (avancé). **Ce sont des valeurs de départ à valider avec ta C5** (voir « Tests matériel » plus bas).

### Anomalies détectées

Chacune est rattachée au tour concerné grâce à l'horloge commune de la C5 (mesures et passages). Sans tour compté, aucune correspondance n'est inventée.

| Anomalie | Critère |
|---|---|
| Perte prolongée | aucune mesure valide pendant au moins 1 s ; une micro-coupure plus courte n'est pas une anomalie |
| Période instable | plus de 20 % de mesures ratées sur 2 s, périodes regroupées |
| Fond de bruit en hausse | au moins 6 dB au-dessus de sa médiane, pendant au moins 3 s |
| Passage faible | marge sous le seuil « faible » |
| Passage saturé | saturation pendant le passage |
| Passage nettement plus faible que d'habitude | au moins 6 dB sous la médiane des 4 passages précédents ou plus |
| Pics proches du seuil (risque de faux tours) | pic hors passage atteignant 70 % du seuil d'entrée, compté seulement s'il retombe sans passage |
| Tour anormalement long (passage peut-être manqué) | au moins 1,8 × la médiane, avec 4 tours au minimum |

### Bilan après chaque session

- Bouton « Bilan de réception » sur l'écran des résultats, et « Réception » sur chaque session de l'historique.
- **Cohérence des mesures** : liste de constats expliqués ou « Mesures cohérentes ✓ ».
  - Constats possibles : trames perdues, mesures ratées, saturation, passages trop proches du seuil, fond instable, pics de bruit, aucun passage, mode de secours.
  - Quand c'est utile : bouton **« Ouvrir la calibration de la gate »**. Rien n'est modifié automatiquement.
- **Chiffres** : niveau moyen, minimum et maximum, marge médiane, chutes importantes, durée cumulée de mauvaise réception.
- **Répartition** du temps par niveau et des passages par niveau.
- **Graphique temporel** : niveau au-dessus du fond seconde par seconde, ligne du seuil, passages colorés selon leur marge, bande de qualité de mesure, repères d'anomalie.
- **Liste des anomalies** avec l'heure et le tour.

**Stockage du bilan :**
- environ 2 à 3 Ko par session de 30 s, sauvegardé avec la session ;
- le détail seconde par seconde n'est gardé que pour les 40 dernières sessions ; les chiffres restent toujours.

### Alertes en course (facultatives, désactivées par défaut)

- Déclenchement : plus aucune mesure pendant au moins 2 s, ou deux passages faibles de suite.
- Forme : un message discret, plus une voix et une vibration (chacune désactivable).
- **Une alerte par problème** : réarmée seulement après 10 s de retour à la normale, et au plus une toutes les 30 s.
- Pendant la course, une pastille « Réception » à côté du mode indique la qualité de mesure des 2 dernières secondes.

### Comparaison (Historique › Réception)

- Regroupement par session, par pilote, par drone ou par récepteur.
- Filtres existants : pilote, drone, piste, période, type.
- Pour chaque groupe : marge médiane, % de passages faibles, pertes par minute, répartition du temps.
- **Avertissements** si les récepteurs ou antennes, les gains ou les pistes diffèrent, ou s'il y a moins de 10 passages. Le fond de bruit brut n'est affiché que si la comparaison est valable.
- Un texte rappelle que la réception dépend aussi de la place de la gate, de l'antenne et du canal. Aucun « meilleur pilote » n'est désigné.

### Réglages › Matériel

Une ligne « Mesures (dernière session) : cohérentes ✓ / à vérifier », avec un lien vers le bilan.

### Limite assumée

Pas de « type de récepteur » détecté au-delà de ce que la C5 annonce : carte, firmware et antenne si le firmware le gère. Le gain est enregistré pour chaque session.

## Point 8 — Refonte visuelle et ergonomique

L'interface n'a pas été reconstruite : le travail porte sur la présentation de l'existant.

- **Socle commun aux 5 thèmes** (`c5-themes.css`) :
  - zones tactiles d'au moins 44 px, 48 px pour les boutons d'action ;
  - champs et menus uniformes ;
  - contour de focus visible ;
  - badge « avancé ».
  - Couleurs, polices et formes restent propres à chaque thème.
- **Écran Chrono :**
  - Une barre **« Démarrer »** reste à portée de pouce au-dessus des onglets dès que le vrai bouton sort de l'écran. Elle ne fait qu'actionner ce bouton : même logique.
  - Pastille de réception pendant la course.
- **Réglages :**
  - Accueil regroupé en **Réglages courants / Matériel / Données / Aide et maintenance**.
  - Badge « avancé » sur les seuils.
  - Seuils de l'analyse rangés dans un bloc « avancé » replié, avec une courte explication pour chacun.
- **Historique :**
  - 6 vues (ajout de « Réception ») sur deux lignes lisibles.
  - Cartes de chiffres, barres de qualité et légendes communes à l'Historique, aux Bilans et aux Réglages.
- **Animations discrètes** (0,14 à 0,18 s) : apparition d'un écran ou d'un panneau, message de validation, alerte. Elles sont coupées si Android demande moins d'animations.
- **Petits écrans** : les sélecteurs à 4 ou 5 choix passent sur deux lignes sous 400 px, et les grilles de chiffres sur 2 colonnes sous 350 px.
- **Corrigé :**
  - débordements horizontaux à 320 et 360 px (choix de sensibilité, de thème et de mesure de progression) ;
  - un **bug qui figeait la page**, trouvé par les tests : l'observateur de la barre Démarrer se relançait sans fin. Corrigé avant livraison.

## Tests

### Automatisés : `gradle testDebugUnitTest` (tâche Node `jsTest` incluse)

| Suite | Tests | Réussis | Échecs | Ignorés |
|---|---|---|---|---|
| EspRomFlasherTest (Kotlin + simulateur ROM) | 6 | 6 | 0 | 0 |
| DurableStoreTest (Kotlin) | 4 | 4 | 0 | 0 |
| engine.test.mjs (moteur de chrono) | 10 | 10 | 0 | 0 |
| data.test.mjs (stats, migration, comparateur) | 24 | 24 | 0 | 0 |
| **backup.test.mjs (nouveau)** | 12 | 12 | 0 | 0 |
| **rx.test.mjs (nouveau)** | 18 | 18 | 0 | 0 |
| **Total** | **74** | **74** | **0** | **0** |

**backup.test.mjs couvre :**
- SHA-256 identique à celui de Node ;
- export complet sans secret ni donnée temporaire ;
- transfert vers une installation vierge (données et identifiants identiques, stats recalculées) ;
- export → import → export identique (aucune perte) ;
- remplacement complet ;
- fichier tronqué, modifié ou sans empreinte ;
- contenu incohérent avec une empreinte refaite ;
- autre format, version future lisible ou non ;
- ancien historique sans identifiants puis migration ;
- échec d'écriture avec retour à l'état d'avant ;
- donnée illisible signalée à l'export.

**rx.test.mjs couvre :**
- signal stable ;
- statistiques exactes ;
- chute brutale rattachée au bon tour ;
- perte prolongée contre micro-coupure ;
- mesures ratées ;
- passages faibles en série ;
- interférence durable contre brève ;
- saturation et pics de bruit ;
- tour anormalement long ;
- trames perdues ;
- aucune mesure (rien d'inventé) ;
- aucun tour (aucune correspondance inventée) ;
- une seule alerte par perte, aucune alerte si désactivées, une alerte pour deux passages faibles ;
- comparaison avec récepteurs différents ;
- niveaux réglables ;
- bilan allégé.

### Interface (Playwright, C5 simulée), dans `tests-ui/`

- **Régressions** t28, t29, t31, t34, t38, t39, t40 (3 modes), t42, t43, t44 : OK.
- **Nouveaux :**
  - t45 : sauvegarde sur un « téléphone A », restauration sur un « téléphone B » vierge d'un autre thème, copie de sécurité, fichier abîmé refusé.
  - t46 : pastille, perte simulée, alerte unique, bilan, onglet Réception, réglages, ligne Matériel.
  - t47 : **5 thèmes × 5 tailles** (320×640, 360×780, 412×915, paysage 860×400, tablette 800×1280) × 14 pages. Aucun débordement, aucune erreur, aucun bouton de moins de 36 px.

### Ce qui n'a pas pu être vérifié ici

- L'installation et le démarrage sur un vrai téléphone : pas d'émulateur Android dans cet environnement. L'APK est construit, signé et vérifié (`apksigner`, `aapt`), mais le lancement réel reste à faire.
- Les sélecteurs Android (enregistrer sous / ouvrir / partager) : simulés dans les tests.
- La taille de police système d'Android (accessibilité).
- Tout ce qui dépend d'une vraie C5 : voir ci-dessous.

## Tests matériel à faire (vraie C5)

1. **Installer** l'APK par-dessus la 3.11 : l'historique, les pilotes et le thème doivent être intacts.
2. **Sauvegarde :**
   - Enregistrer le fichier dans Drive, puis dans Téléchargements.
   - Installer l'appli sur un second téléphone, restaurer ce fichier, vérifier les sessions, records, pilotes et drones.
   - Vérifier que la clé API n'est pas dans le fichier : l'ouvrir et chercher `fgk_`.
3. **Rythme de mesure :** faire une session de 2 min. Le bilan affiche « N mesures/s par pilote » : note la valeur avec 1, 2 et 4 pilotes.
4. **Seuils des passages :** voler 20 tours à ta place habituelle et regarder la répartition. Si de bons passages sortent « faibles », ou l'inverse, ajuste les multiples de h dans Chronométrage › Analyse de la réception (avancé).
5. **Perte :** débrancher la C5 3 s pendant la course. Le bilan doit montrer une perte de 3 s sur le bon tour, et une seule alerte si elles sont activées.
6. **Saturation :** passer très près de l'antenne de la gate. Le constat « saturation » doit apparaître si la C5 signale l'écrêtage.
7. **Interférence :** allumer un second VTX sur un canal voisin pendant 10 s. Vérifier « fond de bruit en hausse ».
8. **Comparaison :** une session antenne intégrée, une en IPEX. Historique › Réception › Par récepteur doit afficher l'avertissement « récepteurs différents ».

## Limitations connues

- Le bilan d'une session reprise après interruption ne couvre que la partie depuis la reprise (signalé dans le bilan). Une session « enregistrée comme interrompue » n'a pas de bilan.
- La restauration **remplace** les données : il n'y a pas de fusion entre deux téléphones. La copie de sécurité permet de revenir en arrière.
- Les seuils par défaut de l'analyse sont raisonnés (rythme mesuré, hystérésis du détecteur) mais **pas encore validés sur une vraie C5**.
- La courbe garde le maximum de chaque seconde : un passage très bref apparaît, mais pas sa forme exacte.

## Retour arrière

- Tag git `v3.11` et ZIP 3.11 conservés.
- Les données restent compatibles : la 3.11 ignore les champs `rx` et les nouvelles préférences.
