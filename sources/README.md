# Sources des firmwares fournis avec Chrono FPV

L'appli contient deux firmwares modifiés, utiles seulement pour le Bluetooth du boîtier à 2 cartes. Leurs sources sont ici.

| Fichier ou dossier | Contenu | Licence |
|---|---|---|
| `pont-xiao-s3/` | Pont OSD + Bluetooth v13 pour la Seeed Studio XIAO ESP32-S3 (`xiao-s3-pont-ble-complet.bin`), dérivé d'[elrs-netpack](https://github.com/yanazoo/elrs-netpack) de yanazoo. Compilation : voir `LISEZMOI.txt`. | GPL-3.0 |
| `pont-xiao-s3-source.zip` | Le même contenu en un seul fichier. | GPL-3.0 |
| `c5mk-1.3.1-bp4.patch` | Modification du firmware du récepteur (« link UART host »), à appliquer sur le tag `v1.3.1` de [FPVGateC5MK](https://github.com/LouisHitchcock/FPVGateC5MK) © Louis Hitchcock. | CC BY-NC-SA 4.0 |

Les firmwares officiels de FPVGate ne sont pas dans ce dépôt : l'appli les télécharge depuis l'API de Louis Hitchcock.

---

**English.** The app bundles two modified firmwares, only needed for the Bluetooth of the 2-board box. `pont-xiao-s3/` holds the full source of the XIAO ESP32-S3 bridge (GPL-3.0, derived from elrs-netpack by yanazoo; build steps in `LISEZMOI.txt`). `c5mk-1.3.1-bp4.patch` applies to tag `v1.3.1` of FPVGateC5MK (© Louis Hitchcock, CC BY-NC-SA 4.0). Official FPVGate firmwares are not in this repository: the app downloads them from Louis Hitchcock's API.
