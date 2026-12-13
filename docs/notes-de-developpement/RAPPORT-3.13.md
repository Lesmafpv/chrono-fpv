# Chrono FPV (FPVGate C5MK Timer) — version 3.13 : Coach FPV

Base : 3.12 (tag git `v3.12`, ZIP 3.12 conservé). versionCode 36, versionName 3.13. L'APK porte la même signature de débogage : il s'installe par-dessus sans perte.

**Inchangé :** chronométrage, détection, USB, firmware, HDZero, réception, sauvegarde. Aucun identifiant de pilote ou de drone n'est modifié. Aucune donnée existante n'est réécrite.

**Nouveaux fichiers :**
- `c5-coach.js` : le moteur, pur, sans accès au navigateur ;
- la partie interface du Coach dans `c5-extras.js` ;
- `src/test/js/coach.test.mjs` : les tests du moteur.

**Fonctionnement :**
- 100 % local : ni internet, ni compte, ni abonnement.
- Les données restent sur le téléphone, dans la clé de stockage `c5x.coach`, et voyagent avec la sauvegarde complète.

## 1. Le moteur d'analyse

### Données utilisées (déjà présentes)

- Historique des sessions : tours, pilote (identifiant permanent), drone, piste, mode, statut.
- Bilan de réception de la 3.12, quand il existe.

### Jamais de mélange

- **Contexte** = un pilote, une piste et un drone. Les temps ne se comparent qu'à l'intérieur d'un même contexte.
- **Entre pistes**, seule la régularité se compare : la longueur d'un tracé change les temps.
- **Entre drones**, uniquement sur la même piste.

### Tours valides

Ces tours sont comptés et affichés, mais écartés des calculs :
- **« réception »** : tour où le bilan radio note une perte ou une instabilité. Le rattachement se fait par l'horloge de la C5, il est exact.
- **« atypique »** : tour ≥ 1,8 × la médiane de la session (crash, passage manqué) ou ≤ 0,6 × (coupure).

### Réception = contexte, jamais une preuve

- Une session avec une perte de mesure, des mesures ratées ou des trames perdues est **moins représentative** :
  - elle est signalée ;
  - elle est exclue des tendances ;
  - une baisse y est formulée « à confirmer », jamais attribuée au pilote ;
  - elle **ne compte jamais comme un échec d'objectif**.
- Une baisse de RSSI n'est jamais traitée comme une erreur de pilotage.

### Statistiques (fonctions pures, testées)

| Mesure | Définition |
|---|---|
| Indicateurs de base | meilleur, moyenne, médiane, écart-type, quartiles, variation (écart-type / moyenne), 3 tours consécutifs |
| « Bons tours reproduits » | part des tours à 3 % du meilleur de la session |
| « Tours rapides » | part des tours à 2 % du record du contexte |
| Échauffement | 3 premiers tours contre la médiane des suivants (au moins 8 tours) |
| Fin de session | dernier tiers contre le tiers du milieu (au moins 15 tours) |
| Changement de temps moyen | écart en erreurs-types (Welch) : significatif à 2 et au moins 0,5 % |
| Changement de régularité | variation ≤ 0,8 × la référence (ou ≥ 1,25 ×) |
| Tendance | pente des moindres carrés sur les médianes des sessions comparables, avec sa statistique t (au moins 4 sessions) |
| Stagnation | pente non significative et pas de record depuis au moins 4 sessions comparables |
| Variation inhabituelle | variation de la session à plus de 2 écarts-types de ses valeurs habituelles (au moins 4 sessions) |

Les classes de régularité (3 / 7 / 15 %) sont les mêmes que dans l'Historique.

### Confiance

| Niveau | Condition |
|---|---|
| **Faible** | moins de 3 sessions ou moins de 20 tours |
| **Moyenne** | au moins 3 sessions et 20 tours |
| **Élevée** | au moins 6 sessions, 60 tours et une tendance nette |

La formulation suit la confiance : « Ton temps moyen s'améliore » devient « semble s'améliorer » quand la confiance est faible.

### Garde-fous

- Paires incompatibles interdites : amélioration et dégradation, plus et moins régulier, progression et stagnation… Un test le vérifie sur 200 historiques aléatoires.
- **Reproductible** : tout est recalculé depuis l'historique. Mêmes données = même résultat, vérifié par les tests.
- **Idempotent** : une session n'est jamais comptée deux fois.

## 2. Bilan d'entraînement après chaque session

Bouton **« Bilan d'entraînement »** sur l'écran des résultats. Une notification apparaît si un objectif est atteint. Pour chaque pilote :

- **Conclusion en clair**, sur le ton des exemples du cahier des charges. Elle n'est produite que si les constats la justifient :
  - « Ton meilleur tour progresse, mais tes temps restent irréguliers… » demande un nouveau record ou une progression, plus une dispersion ou une difficulté à reproduire.
  - « Ta régularité s'améliore… » demande une tendance ou une nette amélioration.
  - « Tes performances sont stables, mais aucun nouveau record… » demande une stagnation.
- **Chiffres** : meilleur tour, moyenne, médiane, écart-type, tours, tours valides. Chacun avec son écart par rapport aux sessions précédentes comparables (même piste, même drone) et les tours écartés avec leur raison.
- **Constats détectés**, chacun avec sa confiance :
  - nouveau record ;
  - temps moyen meilleur ou moins bon ;
  - plus ou moins régulier ;
  - difficulté à reproduire ;
  - variation inhabituelle (plus régulière ou plus dispersée) ;
  - progression ;
  - ralentissement ;
  - stagnation ;
  - régularité en progrès ;
  - session perturbée par la réception.
- **Objectifs évalués** : atteint, pas encore, ou non compté (réception), avec la valeur mesurée. Si la difficulté a été ajustée, c'est indiqué.
- **Recommandation pour la suite.**

## 3. Objectifs personnalisés

**5 types**, chacun calculé sur **tes propres sessions récentes** (5 dernières, sans problème radio) :

| Type | Cible |
|---|---|
| Régularité | 4, 5 ou 6 tours de suite à ± X s de ton tour de référence |
| Constance | 10 tours de suite (ou 6) avec un écart maximal de Y s |
| Progression | un temps moyen cible sur au moins 8 tours |
| Record | approcher puis battre ton record |
| Endurance | plus de tours, avec un dernier tiers à moins de Z % du premier |

**Niveaux fondés sur tes données :**
- Pour la régularité et la constance, le coach calcule ce qu'il aurait fallu dans chacune de tes sessions de référence. Il en déduit :
  - **facile** ≈ réussi dans 8 sessions sur 10 ;
  - **intermédiaire** ≈ 1 sur 2 ;
  - **ambitieux** ≈ 1 sur 4.
- Pour la progression, la cible va du niveau de tes bonnes sessions jusqu'à un peu mieux que ta meilleure session. Elle n'est jamais plus rapide que le quart le plus rapide de tes tours.
- Sans assez de données, aucun objectif n'est inventé : un message l'explique.

**Recommandation automatique du type**, selon les axes de travail récurrents :

| Situation | Type conseillé |
|---|---|
| Dispersion | régularité |
| Difficulté à reproduire | constance |
| Stagnation | progression |
| Baisse en fin de session | endurance |
| Régulier et reproductible | record |

**Adaptation, sans pénalité :**
- Deux réussites larges : le niveau proposé monte.
- Deux échecs : il baisse.
- Un objectif non atteint reste actif.
- Une session ne fait bouger le niveau d'un type qu'une fois.

## 4. Programmes adaptatifs (4 séances)

- **Programmes disponibles :** « Améliorer la régularité », « Reproduire ses bons tours », « Gagner en vitesse », « Tenir le rythme sur la durée ».
- **Déroulé :**
  - Chaque séance a ses consignes et une cible mesurable, recalculée sur tes derniers tours au moment où elle commence.
  - Cible atteinte : séance suivante.
  - Deux échecs : la cible est revue à la baisse.
  - Session perturbée par la réception : non comptée.
  - Séance 4 : **bilan comparé au point de départ** (tour médian, moyenne, variation, record).
- Un programme peut être arrêté à tout moment.

## 5. Points forts et axes d'amélioration

- **Calcul** : sur les 6 dernières sessions propres du contexte.
- **Points forts possibles :**
  - bonne régularité ;
  - bonne reproductibilité ;
  - progression constante ;
  - sessions stables ;
  - tours rapides fréquents.
- **Axes possibles :**
  - temps très dispersés ;
  - difficulté à reproduire ;
  - stagnation ;
  - sessions très variables.
- **Ponctuel ≠ récurrent :** un axe n'est retenu que s'il touche au moins 2 sessions sur 3. Une seule mauvaise session devient « ponctuel » (confiance faible) et **ne change ni la recommandation ni le programme** (testé).

## 6 et 9. Section « Coach FPV »

**4ᵉ onglet de la navigation.** En haut, deux sélecteurs : le pilote, et le contexte « piste · drone ».

| Vue | Contenu |
|---|---|
| Tableau de bord | niveau de régularité, progression récente, record, objectif actuel, dernière analyse, recommandation principale, prochaine séance proposée |
| Analyse | profil chiffré, points forts et axes avec leur confiance, ce que le coach a appris, régularité par piste, drones sur la même piste |
| Objectifs | objectifs en cours, nouvel objectif (type conseillé, 3 niveaux, aperçu de la cible et de sa base de calcul), objectifs atteints |
| Programme | séances (✓ / en cours), consignes, cible, séances faites, bilan avant/après, choix d'un programme (conseillé mis en avant) |
| Progression | graphiques par semaine ou par mois (tour médian et meilleur, régularité), périodes de progrès, de palier et de ralentissement |
| Recommandations | historique des recommandations, journal de ce que le coach a appris (nouvelle, corrigée, retirée) |

**Chaque recommandation contient :**
- **ce qui a été observé ;**
- **pourquoi c'est important ;**
- **ce que tu peux faire ;**
- **comment mesurer.**

Elles ont toutes des chiffres ou des critères mesurables : aucune ne dit « vole mieux ».

## 7. Apprentissage personnalisé

**Observateurs**, des fonctions pures qui sortent un constat seulement quand il est étayé :

| Observateur | Condition |
|---|---|
| Effet de l'échauffement | au moins 5 sessions et au moins 70 % concordantes |
| Baisse en fin de session | au moins 4 sessions longues et 70 % concordantes |
| Piste plus stable | au moins 3 sessions par piste et variation au moins 30 % plus basse |
| Drone plus rapide sur une piste | au moins 3 sessions par drone et écart significatif d'au moins 2 % |
| Record après une session régulière | comparé au taux de base, avec au moins 4 records |

**Cycle de vie des observations :**
- Recalculées après chaque session.
- **Ajoutées, corrigées ou retirées** quand les données changent.
- Un journal est gardé, avec l'historique des objectifs et des recommandations.
- Testé : l'effet d'échauffement apparaît, puis disparaît quand 8 sessions le contredisent.

**Évolution prévue :**
- Pas de machine learning artificiel : les données d'un pilote (quelques dizaines de sessions) ne le justifient pas encore.
- Architecture prête : `OBSERVERS` et les détecteurs ont une interface simple (séries du contexte → constat + confiance). Un modèle appris pourra s'y brancher.

## 10. Hors ligne et vie privée

- Tout est calculé sur le téléphone, sans aucun appel réseau.
- L'état est versionné (`v: 1`) et migré au chargement : un état ancien ou abîmé est complété ou réinitialisé, jamais une erreur.
- À la première ouverture, le coach **apprend l'historique existant** : observations et recommandations, mais aucun objectif imposé.

## 11. Tests

`gradle testDebugUnitTest`, tâche Node incluse : **100 tests, 100 réussis, 0 échec, 0 ignoré.**

| Suite | Tests | Réussis |
|---|---|---|
| EspRomFlasherTest + DurableStoreTest (Kotlin) | 10 | 10 |
| engine (moteur de chrono) | 10 | 10 |
| data (statistiques, migration, comparateur) | 24 | 24 |
| backup (l'état du coach fait partie de la sauvegarde) | 12 | 12 |
| rx (réception) | 18 | 18 |
| **coach (nouveau)** | **26** | **26** |

`coach.test.mjs` couvre :
- une seule session, plusieurs sessions, historique insuffisant ;
- progression, stagnation, dégradation ;
- nouveau record, régularité en hausse ;
- la conclusion « meilleur tour qui progresse mais irrégulier » ;
- pistes, drones, pilotes jamais mélangés ;
- cibles réalistes : taux de réussite mesurés sur 40 sessions simulées, facile au moins 60 %, ambitieux au plus 50 % ;
- objectifs atteints ou non, adaptation de la difficulté ;
- programme complet (séances, allègement, bilan) ;
- RSSI présent et absent, données incohérentes ;
- observations ajoutées puis retirées, mauvaise session isolée ;
- recommandation complète et concrète ;
- 200 historiques aléatoires sans contradiction ;
- reproductibilité, idempotence ;
- conservation après redémarrage et après mise à jour (état ancien, incomplet ou abîmé) ;
- séries par semaine et par mois.

**Interface (Playwright, C5 simulée, dans `tests-ui/`) :**
- **t48** : apprentissage de l'historique existant, les 6 vues, choix d'un objectif, démarrage d'un programme, vraie session simulée, bilan, objectif atteint, séance suivante.
- **t47** : 5 thèmes × 5 tailles × 20 pages (Coach compris) ; aucun débordement, aucune erreur, aucun bouton trop petit.
- **Régressions** : t28, t29, t31, t34, t38, t39, t40 ×3, t42–t46, toutes OK.

## Tester le Coach sur le téléphone

1. Installer l'APK par-dessus la 3.12. Ouvrir **Coach** : avec un historique, le tableau de bord et les recommandations sont déjà remplis.
2. Choisir la piste dans la carte Session (écran Chrono) et le drone de chaque pilote : c'est ce qui définit le contexte.
3. Faire 3 sessions d'au moins 10 tours dans le même contexte. La confiance passe à « moyenne » et des objectifs deviennent disponibles.
4. Coach › Objectifs : choisir l'objectif conseillé en « Facile », faire une session, ouvrir « Bilan d'entraînement ».
5. Coach › Programme : commencer le programme conseillé et suivre les séances. Après la séance 4, regarder le bilan avant/après.
6. Faire une session en débranchant la C5 quelques secondes. Le bilan doit dire « moins représentative » et l'objectif ne doit pas compter comme raté.
7. Sauvegarde complète, puis restauration sur un autre téléphone : le Coach retrouve objectifs, programme et recommandations.

## Limites

- **Seuils** : ceux du coach (5 %, 6 %, 2 erreurs-types, 1,8 × la médiane…) sont raisonnés et testés sur des données simulées. **Ils restent à éprouver sur tes vraies sessions**, et seront ajustés si besoin.
- **Fiabilité selon le volume** : avec peu de tours par session (moins de 8), plusieurs constats ne sont pas calculés (échauffement, difficulté à reproduire). C'est voulu.
- **Programmes** : les 4 séances et leurs consignes sont des modèles fixes ; seules les cibles s'adaptent.
- **Contexte** : le coach ne connaît pas la météo, le vent, les batteries ou les réglages du drone. Il le rappelle quand il voit un ralentissement.
- **Sessions sans piste** : elles forment leur propre contexte « Sans piste ». Choisir une piste améliore la pertinence.
- **Vrai téléphone** : non vérifié ici (pas d'émulateur). L'APK est construit, signé et vérifié.
