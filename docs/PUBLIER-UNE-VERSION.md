# Publier une nouvelle version (pour que l'appli la propose)

0. Mets à jour `CHANGELOG.md` (technique), `RELEASE_NOTES.md` (texte public de la release) et
   `VERSION_HISTORY.md` (une ligne par version), à la racine du dépôt.
1. Dans `app/build.gradle.kts`, augmente **versionCode** (+1) et change **versionName**
   (ex. `1.0-beta3`, `1.0`, `1.1-beta`, `1.1`).
2. Compile l'APK signé (`gradlew assembleRelease`, avec les fichiers secrets à la racine) et
   renomme-le `Chrono-FPV-<versionName>.apk`.
3. Sur GitHub : *Releases › Draft a new release*.
   - **Tag** : `v` + versionName, exactement (ex. `v1.0-beta3`). C'est ce tag que l'appli compare.
   - Attache le fichier **`.apk`** (pas de ZIP).
   - Version bêta (`-beta…`) : coche **Set as a pre-release**. Version finale : ne coche pas.
   - *Publish release*.
4. Version web : `python3 tools/version_web.py`, puis `python3 tests-ui/web.py`, et envoie `docs/app/`.
5. C'est tout : chaque appli la propose au plus tard le lendemain (ou tout de suite avec
   *Réglages › À propos et support › Mises à jour › Vérifier maintenant*).

Règles respectées par l'appli :
- ordre des versions : `1.0-beta` < `1.0-beta2` < `1.0-rc1` < `1.0` < `1.0.1` < `1.1-beta` < `1.1` ;
- les bêtas ne sont proposées qu'aux utilisateurs qui ont coché « Recevoir aussi les versions bêta »
  (coché par défaut sur une version bêta) ; une version finale est proposée à tous ;
- un APK signé par une autre clé, d'un autre paquet ou pas plus récent est refusé ;
- seuls les liens `https://github.com/Lesmafpv/chrono-fpv/releases/download/…` sont acceptés.
