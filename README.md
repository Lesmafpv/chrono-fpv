# Chrono FPV — version 1.0 bêta 3 (en préparation)

**🇫🇷 Français** · [🇬🇧 English below](#english) · 🌐 [Site / Website](https://lesmafpv.github.io/chrono-fpv/)

Application Android **gratuite et non officielle** pour le récepteur de chronométrage FPV **FPVGate C5MK**.
Branche le récepteur sur ton téléphone en USB-C : Chrono FPV compte tes tours, anime tes courses, suit ta progression et te coache. Tout fonctionne sur le téléphone, sans internet, sans compte et sans abonnement.

> ⚠️ **Version bêta.** L'appli est encore en test. Si quelque chose ne marche pas comme prévu, ouvre une [issue](../../issues) en décrivant ce que tu faisais, ton téléphone et ta carte C5.

<p>
<img src="docs/captures/01-chrono.webp" width="200" alt="Écran Chrono">
<img src="docs/captures/02-course.webp" width="200" alt="Course en cours">
<img src="docs/captures/06-coach.webp" width="200" alt="Coach FPV">
<img src="docs/captures/10-historique.webp" width="200" alt="Historique">
</p>

## Fonctions

- **Chronométrage** : 5 modes (entraînement, course en N tours, maximum de tours en temps limité, meilleur tour, 3 tours consécutifs), plusieurs pilotes à la fois, départ aux feux F1, grand chrono lisible de loin, annonces vocales, vibrations, temps dans les lunettes HDZero (OSD, avec une carte Seeed Studio XIAO ESP32-S3).
- **Historique et statistiques** : vue générale par pilote et par drone, progression, comparateur de pilotes ou de drones, records par piste, export CSV.
- **Coach FPV** : bilan d'entraînement après chaque session, objectifs personnalisés (facile, intermédiaire, ambitieux), programmes de 4 séances qui s'adaptent, points forts et axes de travail, chaque constat avec son niveau de confiance.
- **Analyse de la réception** : qualité de mesure, marge des passages au-dessus du seuil, anomalies rattachées au bon tour, alertes facultatives, lien vers la calibration.
- **Matériel** : mise à jour du firmware du récepteur par USB depuis les versions officielles, diagnostic USB, antenne intégrée ou IPEX, calibration de la gate.
- **Données** : sauvegarde à chaque tour et reprise après interruption, sauvegarde complète dans un fichier pour changer de téléphone, identifiants permanents des pilotes et des drones.
- **5 thèmes** : Néon, OLED, OSD, Plein soleil, Classique. Interface en français et en anglais.

## Matériel nécessaire

- Un téléphone **Android 8.0 ou plus récent** avec USB-C (OTG).
- Un récepteur **FPVGate C5MK** : Waveshare ESP32-C5-Zero, Seeed XIAO ESP32-C5 ou C5MK AIO, avec son antenne 5,8 GHz.
- Un câble ou un adaptateur **USB-C OTG**.
- En option, pour l'OSD des lunettes HDZero : une carte **Seeed Studio XIAO ESP32-S3**.

## Installation

1. Télécharge le fichier `.apk` dans la page [Releases](../../releases).
2. Ouvre-le sur ton téléphone. Android demande d'autoriser l'installation depuis cette source : accepte.
3. Branche le récepteur et ouvre Chrono FPV.

**Tu avais une version de test ?** Elle n'a pas la même signature : Android refuse la mise à jour.
Fais d'abord *Réglages › Sauvegarde et restauration › Enregistrer le fichier…*, désinstalle l'ancienne appli, installe la nouvelle puis restaure ta sauvegarde.

**Vérifier l'APK** — empreinte SHA-256 du certificat de signature :
```
36:31:5D:00:9F:28:94:97:90:71:7B:10:2D:C5:91:9B:06:F1:29:A4:A6:5C:05:4C:79:5F:13:ED:8D:EE:FF:A2
```
(`apksigner verify --print-certs Chrono-FPV-1.0-beta2.apk`)

### Mises à jour

Depuis la 1.0 bêta 2, l'appli vérifie une fois par jour s'il existe une nouvelle version dans les [Releases](../../releases).
Si oui, une carte « Nouvelle version » s'affiche : *Voir › Mettre à jour*, puis Android demande de confirmer d'un appui.
L'APK est vérifié avant l'installation (même signature que l'appli installée) et tes données sont conservées.
Tout se règle dans *Réglages › À propos et support › Mises à jour* : vérification automatique, versions bêta, « Vérifier maintenant ».
Seule la liste des versions est lue sur GitHub ; le chrono lui-même fonctionne toujours sans internet.

**Si tu as la 1.0 bêta (la toute première)** : installe la 1.0 bêta 2 une fois à la main, par-dessus (même signature, données conservées).

Journal des évolutions : [CHANGELOG.md](CHANGELOG.md) · notes de la prochaine version : [RELEASE_NOTES.md](RELEASE_NOTES.md) · suivi : [VERSION_HISTORY.md](VERSION_HISTORY.md).

## Mode Bluetooth (expérimental : pas encore essayé sur le matériel)

Boîtier 2 cartes sans câble : la Seeed Studio XIAO ESP32-S3 relie le récepteur C5 au téléphone en Bluetooth Low Energy et continue d'envoyer l'OSD aux lunettes HDZero.

- **C5** : FPVGate C5MK modifié `1.3.1-bp4` (1.3.1 officielle + « link UART host » : lignes `~` sur l'UART du lien, trames renvoyées sur l'UART). Pour l'OSD et le choix d'antenne seuls, la 1.3.1 officielle suffit.
- **XIAO S3** : pont OSD + Bluetooth (`xiao-s3-pont-ble-complet.bin`, GPL-3.0, sources dans l'appli).
- **Câblage** : les 4 fils du boîtier, le 4e (XIAO D6 → C5 4) porte les commandes du téléphone. Alimentation par batterie USB sur la prise USB-C de la C5.
- **Appli** : *Réglages › Matériel › Connexion au récepteur › Bluetooth*, ou le choix sous « Connecter ».
- Les mesures restent horodatées par la C5. Le boîtier en envoie 100 à 200 par seconde (au lieu de 1000) en gardant chaque pic de passage.
- Le flash du firmware de la C5 se fait toujours en USB.

## Compiler depuis le code source

Android Studio, ou le Gradle Wrapper fourni (télécharge Gradle 8.14.3 la première fois), JDK 17 ou plus, SDK Android 34.

```
./gradlew assembleDebug          # APK de test (Windows : gradlew.bat assembleDebug)
./gradlew testDebugUnitTest      # tests (Kotlin + Node.js si installé)
```

Tests d'interface (Playwright, faux récepteur) : voir `tests-ui/LISEZMOI.md`.

- **Clé de l'API firmware FPVGate** (facultative, pour télécharger les firmwares officiels) : crée `fpvgate-api.properties` à la racine avec `key=TA_CLE`. Une clé gratuite se demande sur https://fpvgate.xyz/firmware-api-key. Ce fichier ne doit jamais être publié.
- **Version signée** : copie `keystore.properties.example` en `keystore.properties`, renseigne ta propre clé, puis `./gradlew assembleRelease`. Ne publie jamais ta clé ni ce fichier.

## Crédits et licences

- **FPVGate C5MK** (page du chronomètre et firmware) © **Louis Hitchcock** — [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Projet d'origine : https://github.com/LouisHitchcock/FPVGateC5MK
- **Chrono FPV**, adaptation Android par **LesmaFPV**, avec l'accord de Louis Hitchcock, partagée sous la même licence **CC BY-NC-SA 4.0** : usage non commercial, attribution, partage dans les mêmes conditions.
- **Pont XIAO ESP32-S3** (dérivé d'ExpressLRS) : GPL-3.0, code source fourni dans l'appli.
- **Polices** : SIL Open Font License 1.1.

Voir [LICENSE](LICENSE).

---

<a id="english"></a>

# Chrono FPV — version 1.0 beta 3 (in preparation)

**🇬🇧 English** · [🇫🇷 Français plus haut](#chrono-fpv--version-10-bêta)

A **free, unofficial** Android app for the **FPVGate C5MK** FPV lap-timing receiver.
Plug the receiver into your phone over USB-C: Chrono FPV counts your laps, runs your races, tracks your progress and coaches you. Everything runs on the phone: no internet, no account, no subscription.

> ⚠️ **Beta version.** The app is still being tested. If something doesn't work as expected, please open an [issue](../../issues) describing what you were doing, your phone and your C5 board.

## Features

- **Lap timing**: 5 modes (practice, N-lap race, most laps in a set time, best lap, best 3 consecutive laps), several pilots at once, F1-style start lights, big timer readable from afar, voice call-outs, vibration, times in HDZero goggles (OSD, with a Seeed Studio XIAO ESP32-S3 board).
- **History and stats**: overview by pilot and by drone, progress, pilot or drone comparison, records by track, CSV export.
- **FPV Coach**: training report after every session, tailored goals (easy, medium, ambitious), adaptive 4-session programmes, strengths and areas to work on, each finding with its confidence level.
- **Reception analysis**: measuring quality, pass margin over the threshold, anomalies tied to the right lap, optional alerts, link to calibration.
- **Hardware**: receiver firmware updates over USB from the official releases, USB diagnostics, built-in or IPEX antenna, gate calibration.
- **Data**: saved on every lap and resumed after an interruption, full backup to a single file to switch phones, permanent pilot and drone IDs.
- **5 themes**: Neon, OLED, OSD, Full sun, Classic. French and English interface.

## What you need

- An **Android 8.0 or newer** phone with USB-C (OTG).
- An **FPVGate C5MK** receiver: Waveshare ESP32-C5-Zero, Seeed XIAO ESP32-C5 or C5MK AIO, with its 5.8 GHz antenna.
- A **USB-C OTG** cable or adapter.
- Optional, for the HDZero goggles OSD: a **Seeed Studio XIAO ESP32-S3** board.

## Install

1. Download the `.apk` file from the [Releases](../../releases) page.
2. Open it on your phone. Android asks to allow installs from this source: accept.
3. Plug in the receiver and open Chrono FPV.

**Had a test build installed?** It has a different signature, so Android refuses the update.
First use *Settings › Backup and restore › Save the file…*, uninstall the old app, install the new one, then restore your backup.

**Verify the APK** — SHA-256 fingerprint of the signing certificate:
```
36:31:5D:00:9F:28:94:97:90:71:7B:10:2D:C5:91:9B:06:F1:29:A4:A6:5C:05:4C:79:5F:13:ED:8D:EE:FF:A2
```

### Updates

Since 1.0 beta 2, the app checks once a day for a new version in the [Releases](../../releases).
If there is one, a "New version" card appears: *View › Update*, then Android asks you to confirm with one tap.
The APK is checked before installing (same signature as the installed app) and your data is kept.
Everything is in *Settings › About and support › Updates*: automatic check, beta versions, "Check now".
Only the list of versions is read from GitHub; the timer itself still works without internet.

**If you have 1.0 beta (the very first one)**: install 1.0 beta 2 once by hand, over it (same signature, data kept).

## Bluetooth mode (experimental: not yet tried on hardware)

Cable-free 2-board box: the Seeed Studio XIAO ESP32-S3 links the C5 receiver to the phone over Bluetooth Low Energy and still sends the OSD to the HDZero goggles. C5: modified FPVGate C5MK `1.3.1-bp4` (official 1.3.1 + link UART host; the official 1.3.1 alone covers the OSD and antenna choice). XIAO: OSD + Bluetooth bridge (`xiao-s3-pont-ble-complet.bin`, GPL-3.0). The 4th wire (XIAO D6 → C5 4) carries the phone's commands; power from a USB power bank on the C5's USB-C. In the app: *Settings › Hardware › Receiver connection › Bluetooth*. Readings stay timestamped by the C5; the box sends 100-200 per second (instead of 1000), keeping every pass peak. Flashing the C5 is still done over USB.

## Build from source

Android Studio or the bundled Gradle Wrapper, JDK 17+, Android SDK 34: `./gradlew assembleDebug`, tests with `./gradlew testDebugUnitTest`.
Optional FPVGate firmware API key in `fpvgate-api.properties` (`key=YOUR_KEY`, free key at https://fpvgate.xyz/firmware-api-key). Signed builds: copy `keystore.properties.example` to `keystore.properties` with your own key. Never publish either file.

## Credits and licences

- **FPVGate C5MK** (timer page and firmware) © **Louis Hitchcock** — [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Original project: https://github.com/LouisHitchcock/FPVGateC5MK
- **Chrono FPV**, Android adaptation by **LesmaFPV**, with Louis Hitchcock's approval, shared under the same **CC BY-NC-SA 4.0** licence: non-commercial, attribution, share-alike.
- **XIAO ESP32-S3 bridge** (derived from ExpressLRS): GPL-3.0, source code included in the app.
- **Fonts**: SIL Open Font License 1.1.
