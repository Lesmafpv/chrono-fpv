# Chrono FPV (FPVGate C5MK Timer) — version 3.11 : rapport

Base : 3.10 (tag git `v3.10`, ZIP `FPVGate-C5MK-Timer-3.10-source.zip` conservé).
versionCode 34, versionName 3.11. L'APK est signé avec la même clé de débogage
(SHA-256 du certificat 513b3894…4688) : il s'installe par-dessus la 3.10 sans perte de données.

## 1. Sauvegarde automatique et récupération

- **Quand l'appli sauvegarde.** La session en cours est écrite :
  - au départ ;
  - à chaque tour validé ;
  - toutes les 5 s.
- **Où elle est écrite.** À deux endroits :
  - un fichier natif `live-session.json`, écrit de façon atomique (fichier temporaire, fsync, puis renommage ; `DurableStore.kt`) ;
  - une copie dans le stockage de la page (`c5x.live`).
  - Au lancement, la copie la plus complète l'emporte.
- **Ce qui est sauvegardé.** Seuls les tours validés par le moteur. Ne sont jamais enregistrés comme tours :
  - les passages rejetés (trop tôt, trop longs) ;
  - le tour en cours.
- **Au lancement suivant**, une fenêtre « Session interrompue » propose :
  - **Reprendre la session**. Le bouton n'apparaît que si la C5 est connectée et si la session peut encore continuer : temps restant > 5 s, ou course pas finie. Les tours déjà faits sont gardés. Le tour en cours au moment de la coupure est perdu : le chrono de chaque pilote repart à son prochain passage. En mode chronométré, le temps restant continue.
  - **Enregistrer comme interrompue** : la session entre dans l'historique avec le statut `interrupted`.
  - **Voir les résultats partiels** : l'enregistre, puis ouvre Historique › Sessions.
  - **Abandonner** : demande une confirmation en deux appuis. Une trace est gardée dans `backups/`, hors historique.
- **Pas de doublon.** Chaque session a un identifiant. L'enregistrement remplace une entrée de même identifiant (`upsert`), qu'il s'agisse d'une reprise, d'un arrêt ou d'un double appel.
- **Statuts** : `completed` / `interrupted`. Une session abandonnée n'entre pas dans l'historique.
- **Historique illisible** (données corrompues). Il n'est plus jamais écrasé :
  - son texte est copié (fichier `backups/history-unreadable-….json` + clé `c5x.history.unreadable`) ;
  - un avertissement s'affiche dans Historique.
- **« Tout effacer »** fait d'abord une copie dans `backups/`.

## 2. Identifiants permanents des pilotes

- Chaque pilote du chrono a un identifiant (`id`). Le nom n'est plus qu'une étiquette : renommer garde l'historique, les records, les stats et les comparaisons.
- **Migration unique** (schéma 2, clé `c5x.schema`) :
  - Copie préalable de l'historique d'origine : fichier `backups/history-before-v2-….json` + clé `c5x.history.bak-v1`.
  - Les anciennes sessions sont rattachées au pilote du même nom et marquées « par le nom ».
  - Deux pilotes d'une même session ne reçoivent jamais le même identifiant.
  - Un drone est rattaché par son nom seulement si ce nom est unique.
  - Aucun temps n'est modifié et rien n'est supprimé.
- **Correction manuelle** dans Réglages › Pilotes et drones › Fiches pilotes :
  - « Séparer » : les sessions rattachées par le nom vont vers une fiche à part ;
  - « Fusionner deux fiches ».
  - Une copie de l'historique est faite avant chaque correction, et aucune session n'est supprimée.
- Les drones avaient déjà un identifiant depuis la 3.4.

## 3. Historique : 5 vues, dans la section Historique existante

Les 3 sections Chrono / Historique / Réglages sont inchangées.

- **Filtres communs.** Pilote, drone, piste, période (7 j / 30 j / 3 mois / tout) et type (entraînement, toutes courses, chaque mode).
  - Par défaut, la piste choisie au chrono, sinon la piste la plus utilisée : les tracés ne sont pas mélangés.
  - « Toutes les pistes » affiche un avertissement.
- **Vue générale.** Une carte par pilote et une par drone, avec :
  - meilleur, moyenne, médiane, écart-type, % de tours proches du record (≤ 5 %), 3 consécutifs ;
  - une **barre de dispersion** : point doré = meilleur, boîte = la moitié centrale des tours, trait = médiane. Deux pilotes au même meilleur tour mais de régularité différente se distinguent d'un coup d'œil (boîte courte ou longue, « très régulier » à « très irrégulier ») ;
  - le nombre de tours et de sessions, et « peu de données » sous 15 tours.
- **Progression.**
  - Courbe par session (meilleur, moyenne, régularité σ ou % proches), « plus haut = mieux ».
  - Les points pâles correspondent à moins de 5 tours.
  - La tendance n'est affichée qu'avec au moins 4 sessions et 15 tours de chaque côté ; sinon « pas assez de données ».
- **Comparateur.**
  - Comparaisons possibles : deux pilotes, deux drones (tous pilotes), ou drone · pilote.
  - Affichage :
    - deux colonnes avec écart B − A ;
    - le meilleur des deux en vert ;
    - deux courbes superposées (meilleur tour, régularité) aux couleurs A et B.
  - Avertissements : pistes mélangées, types de session différents, peu de tours.
  - Si un côté n'a aucun tour, rien n'est inventé : un message s'affiche.
- **Records.** Par piste : meilleur tour et 3 consécutifs, avec pilote · drone.
- **Sessions.** Liste existante, avec le badge « interrompue » et « par le nom » pour les anciennes sessions. Export CSV : colonnes `statut` et `id_pilote` ajoutées.

## 4. Tests automatisés

Commande unique : `gradle testDebugUnitTest`. Elle lance aussi la tâche `jsTest` (Node).

| Suite | Tests | Réussis | Échecs | Ignorés |
|---|---|---|---|---|
| EspRomFlasherTest (Kotlin + simulateur ROM Python) | 6 | 6 | 0 | 0 |
| DurableStoreTest (Kotlin) | 4 | 4 | 0 | 0 |
| engine.test.mjs (moteur extrait de timer.html) | 10 | 10 | 0 | 0 |
| data.test.mjs (stats, sauvegarde, migration, comparateur) | 24 | 24 | 0 | 0 |
| **Total** | **44** | **44** | **0** | **0** |

- **EspRomFlasherTest corrigé.**
  - Il ne dépend plus de `/home/claude/firmwares_out` : il utilise les firmwares du dépôt (les 4 fichiers bp2 réunis en image complète, et le pont XIAO). C'est reproductible depuis le ZIP.
  - Avant, 3 tests passaient seulement grâce à des fichiers locaux, et 1 était silencieusement ignoré.
- **Nouveaux tests.**
  - Câble débranché en plein flash : nouvelle option `--drop-after` du simulateur. L'erreur doit être claire, et jamais un succès.
  - Aucune réponse de la puce.
  - Écriture atomique.
- **Sans python3**, les tests du simulateur sont ignorés avec un message explicite. Sans Node, `jsTest` est ignoré avec un message. Rien n'est désactivé en douce.
- **Couverture JS.**
  - Détection d'un passage, signal faible, rejet « trop tôt », bruit.
  - Temps au tour, meilleur tour, 3 consécutifs.
  - Course au nombre de tours, course au temps (expiration, dernier tour), multi-pilotes, classements.
  - Stats (moyenne, médiane, σ, quartiles, % proches), régularité à meilleur tour égal.
  - Historique corrompu, dédoublonnage, historique existant intact.
  - Instantané, choix de la copie la plus complète, conditions de reprise, session interrompue.
  - Migration (rattachement par nom, idempotence, drone ambigu), renommage, séparer/fusionner, bon drone.
  - Filtres, tendance avec données insuffisantes, comparateur (pilotes, drones, avertissements, données manquantes).
- **Tests d'interface (Playwright, simulateur USB)**, hors Gradle :
  - Régressions t28, t29, t31, t34, t38, t39, t40 (timed, consec3, bestlap) : OK.
  - Nouveaux : t42 (coupure, puis reprise et enregistrement comme interrompue), t43 (migration, les 5 vues, plusieurs thèmes), t44 (reprise d'une course au temps).
  - t41 (ancienne vue Progression) est remplacé par t43.

## 5. Ce qui n'a pas été modifié

USB, OSD HDZero, flasher et API firmware, calibrage, détection des passages, moteur de chronométrage. Seules exceptions :

- `start()` accepte un instantané de reprise ;
- un appel de sauvegarde après chaque tour validé.

Les identifiants des éléments et les clés de stockage existantes sont conservés.

## 6. Limites et points ouverts (à vérifier avec une vraie C5)

- **Reprise avec la vraie C5.** La reprise s'appuie sur l'horloge de la C5 au moment de la reconnexion. Elle a été testée avec le simulateur, pas avec une C5 réelle (débranchée puis rebranchée, ou C5 redémarrée).
- **Écart sur le temps restant.** Il peut aller jusqu'à 5 s (intervalle de sauvegarde) en mode chronométré : le temps écoulé depuis la dernière sauvegarde n'est pas décompté.
- **Arrêt brutal.** Si Android tue l'appli entre deux sauvegardes, rien n'est perdu sur les tours validés : ils sont écrits à chaque tour. Le test réel d'un arrêt forcé sur le téléphone reste à faire.
- **Flash.** Il est testé contre un simulateur du chargeur ROM, pas contre un vrai câble ni une vraie puce.
- **Fiches pilotes.**
  - Deux personnes qui portaient le même nom avant la 3.11 sont rattachées à la même fiche. Il faut les séparer à la main (bouton « Séparer »).
  - « Séparer » déplace toutes les sessions rattachées par le nom d'une fiche : un tri session par session n'est pas proposé.
- **Fichiers de sauvegarde.** Ceux de `backups/` ne sont pas encore listés dans l'appli : ils sont accessibles uniquement par un export ou par adb.
- **Clé API.** La clé n'est pas dans le ZIP source (`fpvgate-api.properties` exclu).

## Retour à la 3.10

Retour par le tag git `v3.10`, ou par le ZIP 3.10 conservé. L'historique 3.10 d'origine est gardé dans `c5x.history.bak-v1` et dans `backups/history-before-v2-*.json`.
