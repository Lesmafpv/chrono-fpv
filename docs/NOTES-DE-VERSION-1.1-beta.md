Mode Bluetooth : boîtier 2 cartes sans câble. **Version bêta, pas encore testée sur le matériel.**

**Nouveautés**
- Connexion au récepteur par câble USB ou en **Bluetooth** (boîtier 2 cartes : Waveshare C5-Zero + Seeed XIAO ESP32-S3) : choix sous « Connecter » ou dans *Réglages › Matériel*.
- La XIAO relie la C5 au téléphone en Bluetooth Low Energy et continue d'envoyer l'OSD aux lunettes HDZero.
- Firmwares intégrés à l'appli : FPVGate C5MK modifié **1.3.0-bp3** (C5) et **Pont XIAO S3 (OSD + Bluetooth)**.
- État du boîtier dans *Réglages › Matériel* (mesures transmises, pertes) et « Oublier ce boîtier ».

**À savoir**
- Il faut le 4e fil (XIAO D6 → C5 4) et une batterie USB sur la prise USB-C de la C5.
- Les mesures restent horodatées par la C5 ; le boîtier en envoie 100 à 200 par seconde en gardant chaque pic de passage.
- Le flash du firmware de la C5 se fait toujours en USB.
- Android demande l'autorisation « Appareils à proximité » (Bluetooth) la première fois.

---

Bluetooth mode (beta, not yet tested on hardware): cable-free 2-board box, C5 firmware 1.3.0-bp3 and XIAO S3 OSD + Bluetooth bridge built into the app. Choose USB or Bluetooth under "Connect" or in Settings › Hardware.
