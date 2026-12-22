# Tests d'interface (Playwright, faux récepteur)

Servir les assets puis lancer un test :

    python3 -m http.server 8766 --directory app/src/main/assets &
    python3 tests-ui/t53.py

`hudmock.js` simule le pont natif Android (USB, Bluetooth, sauvegardes, mises à jour, copie durable).
Quelques tests prennent des arguments : `t29.py neon fr 2`, `t40.py race fr`, `t47.py neon,oled,osd,soleil,classique`.

Depuis la 1.0 RC, aucun chemin absolu : `base.py` trouve `hudmock.js` et `c5idx.json` à côté des tests et les fichiers
du projet dans le dossier parent (ou dans `CHRONO_ROOT`). Autre port que 8766 : `C5_PORT=8767 python3 tests-ui/t72.py`.
Lancer depuis `tests-ui/` (les captures sont écrites dans le dossier courant) :

    cd tests-ui && python3 t72.py

Version web (`docs/app/`), sans pont Android et avec son propre serveur : `python3 tests-ui/web.py`.
