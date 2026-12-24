# Chrono FPV

**🇫🇷 Français** · [🇬🇧 English below](#english) · 🌐 **[Site et téléchargement](https://lesmafpv.github.io/chrono-fpv/)** · 📦 **[Dernière version](../../releases/latest)**

Application Android **gratuite et non officielle** pour le récepteur de chronométrage FPV **FPVGate C5MK**.
Un petit récepteur posé à la gate, une appli sur ton téléphone : chaque tour est compté, annoncé à la voix et analysé. Sans publicité, sans compte, et le chrono fonctionne sans internet.

<p>
<img src="docs/captures/1.0/02-course-400.webp" width="190" alt="Course en cours">
<img src="docs/captures/1.0/21-calibration-resultat-400.webp" width="190" alt="Résultat de la calibration en vol">
<img src="docs/captures/1.0/06-coach-400.webp" width="190" alt="Coach FPV">
<img src="docs/captures/1.0/23-historique-pistes-400.webp" width="190" alt="Historique par piste">
</p>

## Fonctions

- **Chronométrage** : 5 modes (entraînement, premier à N tours, maximum de tours en temps limité, meilleur tour, 3 tours consécutifs), jusqu'à 4 pilotes, départ aux feux, grand chrono lisible de loin, annonces vocales. Le chrono continue écran éteint.
- **Calibration en vol (bêta)** : 5 tours normaux, et l'appli apprend à reconnaître ta gate et à ignorer les endroits du circuit qui passent tout près.
- **Commandes vocales hors ligne**, en option : « Chrono pause », « Chrono go », « Chrono stop », « Chrono reprendre ».
- **Coach FPV** : bilan après chaque session, objectifs, programmes de 4 séances, chaque constat avec son niveau de confiance.
- **Historique** : par pilote, par drone et par piste, progression, comparateur, records, export CSV.
- **Analyse de la réception** : qualité du signal, marge des passages, anomalies rattachées au bon tour.
- **USB ou Bluetooth** : câble USB-C, ou sans fil avec une deuxième carte.
- **Matériel** : mise à jour des firmwares par USB ou par Bluetooth, choix de l'antenne, diagnostic.
- **Données** : enregistrement à chaque tour, reprise après une coupure, sauvegarde complète dans un fichier.
- **6 thèmes**, en français et en anglais.

## Matériel nécessaire

- Un téléphone **Android 8.0 ou plus récent** avec USB-C (OTG).
- Un récepteur **FPVGate C5MK** : Waveshare ESP32-C5-Zero, Seeed XIAO ESP32-C5 ou C5MK AIO.
- Un câble ou un adaptateur **USB-C OTG**.
- En option, une **Seeed Studio XIAO ESP32-S3** pour le Bluetooth et l'affichage dans les lunettes HDZero.

## Boîtiers à imprimer

| Boîtier | Statut | Fichiers |
|---|---|---|
| **1 carte** : récepteur relié au téléphone en USB-C | ✅ Validé | [STL](docs/assets/stl/Chrono-FPV-boitier-1-carte.zip) |
| **2 cartes, batterie USB externe** : liaison Bluetooth | ⚠️ Non testé : ni imprimé, ni monté | [STL non testé](docs/assets/stl/Chrono-FPV-boitier-2-cartes-NON-TESTE.zip) |
| **Autonome** : Bluetooth et batterie 18650 intégrée | 🛠️ En développement | STL bientôt disponible |

Les vues 3D et les schémas de câblage sont sur le [site](https://lesmafpv.github.io/chrono-fpv/#boitiers).

> **Boîtier autonome : ne branche surtout pas l'USB quand le boîtier est allumé.** Il est prévu pour un **shield 18650 V3** ; un autre modèle peut avoir des cotes différentes. Le 5V et le GND se soudent à la place de la prise USB-A retirée, car l'interrupteur ne coupe pas les broches 5V du shield.

## Installation

1. Télécharge le fichier `.apk` dans la page [Releases](../../releases/latest).
2. Ouvre-le sur ton téléphone. Android demande d'autoriser l'installation depuis cette source : accepte.
3. Branche le récepteur et ouvre Chrono FPV.

**Mises à jour** : l'appli vérifie une fois par jour s'il existe une nouvelle version, puis te propose de l'installer. L'APK est vérifié avant l'installation et tes données sont conservées. Depuis la toute première 1.0 bêta, installe la nouvelle version à la main, par-dessus.

**Vérifier l'APK** : empreinte SHA-256 du certificat de signature (`apksigner verify --print-certs Chrono-FPV-1.0.apk`)
```
36:31:5D:00:9F:28:94:97:90:71:7B:10:2D:C5:91:9B:06:F1:29:A4:A6:5C:05:4C:79:5F:13:ED:8D:EE:FF:A2
```

**Sans installer** : une [version web](https://lesmafpv.github.io/chrono-fpv/app/timer.html) fonctionne dans Google Chrome ou Microsoft Edge, en USB. Elle n'a ni le Bluetooth, ni la mise à jour du récepteur, ni les commandes vocales, ni le chrono écran éteint. Elle est en version 1.0 et peut échanger ses données avec l'appli par une sauvegarde.

Un problème ou une idée ? Ouvre une [issue](../../issues) en décrivant ce que tu faisais, ton téléphone et ta carte.

## Mode Bluetooth

La XIAO ESP32-S3 relie le récepteur C5 au téléphone en Bluetooth Low Energy et envoie les temps aux lunettes HDZero. Mode testé et validé sur le matériel.

- **Firmwares**, à installer depuis l'appli (*Réglages › Matériel et firmware*) : C5 en `1.3.1-bp4` (1.3.1 officielle modifiée) et pont XIAO v13. Le premier envoi du pont v13 se fait par USB, les suivants peuvent se faire en Bluetooth.
- **Câblage**, 4 fils : 5V–5V, GND–GND, C5 `5` → XIAO `D7`, XIAO `D6` → C5 `4`. La C5 alimente la XIAO.
- **Alimentation** du boîtier 2 cartes : batterie USB sur la prise de la **C5**, jamais sur celle de la XIAO, et jamais les deux en même temps.
- Les mesures sont datées par la C5 : le délai du Bluetooth ne décale pas les temps. Le pont en transmet jusqu'à 500 par seconde.

## Code source

| Dossier | Contenu |
|---|---|
| `app/` | Application Android (Kotlin) et page du chronomètre (`app/src/main/assets`) |
| `sources/` | Sources des firmwares modifiés : pont XIAO ESP32-S3 et patch du récepteur C5 |
| `docs/` | Site (GitHub Pages) et version web |
| `tests-ui/` | Tests d'interface avec récepteur simulé, voir `tests-ui/LISEZMOI.md` |
| `tools/` | Outils du site : version web, page anglaise, modèles 3D, mise à jour à chaque version |

Compiler : Android Studio, ou le Gradle Wrapper fourni, avec JDK 17 ou plus et le SDK Android 34.

```
./gradlew assembleDebug          # APK de test (Windows : gradlew.bat assembleDebug)
./gradlew testDebugUnitTest      # tests Kotlin, et JavaScript si Node.js est installé
```

- **Clé de l'API firmware FPVGate**, facultative : crée `fpvgate-api.properties` à la racine avec `key=TA_CLE` (clé gratuite sur https://fpvgate.xyz/firmware-api-key). Ne publie jamais ce fichier.
- **Version signée** : copie `keystore.properties.example` en `keystore.properties`, renseigne ta propre clé, puis `./gradlew assembleRelease`. Ne publie jamais ta clé ni ce fichier.

Évolutions : [notes de version](RELEASE_NOTES.md) · [journal technique](CHANGELOG.md) · [suivi des versions](VERSION_HISTORY.md).

## Crédits et licences

- **FPVGate C5MK** (page du chronomètre et firmware) © **Louis Hitchcock**, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Projet d'origine : https://github.com/LouisHitchcock/FPVGateC5MK
- **Chrono FPV**, adaptation Android par **LesmaFPV**, avec l'accord de Louis Hitchcock, sous la même licence **CC BY-NC-SA 4.0** : usage non commercial, attribution, partage dans les mêmes conditions.
- **Pont XIAO ESP32-S3**, dérivé d'[elrs-netpack](https://github.com/yanazoo/elrs-netpack) de yanazoo : GPL-3.0, sources dans `sources/`.
- **Vosk** (commandes vocales) : Apache 2.0. **usb-serial-for-android** : MIT. **Polices** : SIL Open Font License 1.1.

Voir [LICENSE](LICENSE).

---

<a id="english"></a>

# Chrono FPV (English)

[🇫🇷 Français plus haut](#chrono-fpv) · 🌐 **[Website and download](https://lesmafpv.github.io/chrono-fpv/en/)** · 📦 **[Latest release](../../releases/latest)**

A **free, unofficial** Android app for the **FPVGate C5MK** FPV lap-timing receiver.
A small receiver at the gate, an app on your phone: every lap is counted, called out loud and analysed. No ads, no account, and the timer works without internet.

## Features

- **Lap timing**: 5 modes (practice, first to N laps, most laps in a set time, best lap, best 3 consecutive laps), up to 4 pilots, start lights, big timer readable from afar, voice call-outs. Timing goes on with the screen off.
- **In-flight calibration (beta)**: fly 5 normal laps and the app learns to recognise your gate, and to ignore the parts of the track that pass close to it.
- **Offline voice commands**, optional: "Chrono pause", "Chrono go", "Chrono stop", "Chrono restart".
- **FPV Coach**: report after every session, goals, 4-session programmes, each finding with its confidence level.
- **History**: by pilot, by drone and by track, progress, comparison, records, CSV export.
- **Reception analysis**: signal quality, pass margin, anomalies tied to the right lap.
- **USB or Bluetooth**: USB-C cable, or wireless with a second board.
- **Hardware**: firmware updates over USB or Bluetooth, antenna choice, diagnostics.
- **Data**: saved on every lap, resumed after an interruption, full backup to a single file.
- **6 themes**, in French and English.

## What you need

- An **Android 8.0 or newer** phone with USB-C (OTG).
- An **FPVGate C5MK** receiver: Waveshare ESP32-C5-Zero, Seeed XIAO ESP32-C5 or C5MK AIO.
- A **USB-C OTG** cable or adapter.
- Optional: a **Seeed Studio XIAO ESP32-S3** for Bluetooth and the display in HDZero goggles.

## Cases to print

| Case | Status | Files |
|---|---|---|
| **1 board**: receiver connected to the phone over USB-C | ✅ Validated | [STL](docs/assets/stl/Chrono-FPV-boitier-1-carte.zip) |
| **2 boards, external USB power bank**: Bluetooth link | ⚠️ Untested: neither printed nor assembled | [Untested STL](docs/assets/stl/Chrono-FPV-boitier-2-cartes-NON-TESTE.zip) |
| **Standalone**: Bluetooth and built-in 18650 battery | 🛠️ In development | STL coming soon |

3D views and wiring diagrams are on the [website](https://lesmafpv.github.io/chrono-fpv/en/#boitiers).

> **Standalone case: never plug in USB while the case is switched on.** It is designed for an **18650 V3 shield**; another model may have different dimensions. 5V and GND are soldered in place of the removed USB-A socket, because the switch does not cut the shield's 5V pins.

## Install

1. Download the `.apk` file from the [Releases](../../releases/latest) page.
2. Open it on your phone. Android asks to allow installs from this source: accept.
3. Plug in the receiver and open Chrono FPV.

**Updates**: the app checks once a day for a new version, then offers to install it. The APK is verified before installing and your data is kept. From the very first 1.0 beta, install the new version by hand, over it.

**Verify the APK**: SHA-256 fingerprint of the signing certificate
```
36:31:5D:00:9F:28:94:97:90:71:7B:10:2D:C5:91:9B:06:F1:29:A4:A6:5C:05:4C:79:5F:13:ED:8D:EE:FF:A2
```

**Without installing**: a [web version](https://lesmafpv.github.io/chrono-fpv/app/timer.html?lang=en) runs in Google Chrome or Microsoft Edge, over USB. It has no Bluetooth, receiver updates, voice commands or timing with the screen off. It is on version 1.0 and can exchange data with the app through a backup.

A problem or an idea? Open an [issue](../../issues) describing what you were doing, your phone and your board.

## Bluetooth mode

The XIAO ESP32-S3 links the C5 receiver to the phone over Bluetooth Low Energy and sends the times to the HDZero goggles. Tested and validated on hardware.

- **Firmwares**, installed from the app (*Settings › Hardware and firmware*): C5 on `1.3.1-bp4` (modified official 1.3.1) and XIAO bridge v13. The first install of bridge v13 is done over USB; later ones can use Bluetooth.
- **Wiring**, 4 wires: 5V–5V, GND–GND, C5 `5` → XIAO `D7`, XIAO `D6` → C5 `4`. The C5 powers the XIAO.
- **Power** for the 2-board case: USB power bank on the **C5's** socket, never the XIAO's, and never both at once.
- Readings are timestamped by the C5, so the Bluetooth delay does not shift your times. The bridge sends up to 500 per second.

## Source code

`app/` holds the Android app (Kotlin) and the timer page, `sources/` the modified firmwares (XIAO bridge and C5 patch), `docs/` the website and web version, `tests-ui/` the interface tests, `tools/` the website tools.

Build with Android Studio or the bundled Gradle Wrapper, JDK 17+ and Android SDK 34: `./gradlew assembleDebug`, tests with `./gradlew testDebugUnitTest`.
Optional FPVGate firmware API key in `fpvgate-api.properties` (`key=YOUR_KEY`, free at https://fpvgate.xyz/firmware-api-key). Signed builds: copy `keystore.properties.example` to `keystore.properties` with your own key. Never publish either file.

## Credits and licences

- **FPVGate C5MK** (timer page and firmware) © **Louis Hitchcock**, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Original project: https://github.com/LouisHitchcock/FPVGateC5MK
- **Chrono FPV**, Android adaptation by **LesmaFPV**, with Louis Hitchcock's approval, under the same **CC BY-NC-SA 4.0** licence: non-commercial, attribution, share-alike.
- **XIAO ESP32-S3 bridge**, derived from [elrs-netpack](https://github.com/yanazoo/elrs-netpack) by yanazoo: GPL-3.0, source in `sources/`.
- **Vosk** (voice commands): Apache 2.0. **usb-serial-for-android**: MIT. **Fonts**: SIL Open Font License 1.1.
