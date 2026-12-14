# Tests d'interface (Playwright, faux récepteur)

Servir les assets puis lancer un test :

    python3 -m http.server 8766 --directory app/src/main/assets &
    python3 tests-ui/t53.py

`hudmock.js` simule le pont natif Android (USB, Bluetooth, sauvegardes, mises à jour, copie durable).
Quelques tests prennent des arguments : `t29.py neon fr 2`, `t40.py race fr`, `t47.py neon,oled,osd,soleil,classique`.
