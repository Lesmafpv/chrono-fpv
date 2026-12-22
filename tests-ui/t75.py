# 1.0 RC : test de puissance Bluetooth dans Matériel (pont v8) : sélecteur, commandes envoyées, niveau de la C5.
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
INFO="bridge ble 8 rate auto mtu 247 in 100 out 100 drops 0 budget 40000 wifi 0 itvl 15 nerr 0 sent 1 lps 71000 crc 0 merge 1/8 txp %s rssi %s"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx = await b.new_context(locale="fr-FR", user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":400,"height":860})
        await ctx.add_init_script(MOCK)
        await ctx.add_init_script("window.__transport='ble'; window.__bleAddr='AA:BB'; window.__info=%s; localStorage.setItem('c5x.tuto',JSON.stringify({state:'skipped',v:2})); localStorage.setItem('c5x.prefs',JSON.stringify({theme:'neon',link:'ble',osdPhrase:'test'}));" % json.dumps(INFO % ("9 auto","-82")))
        pg=await ctx.new_page(); pg.errs=[]; pg.on("pageerror", lambda e: pg.errs.append(str(e))); E=pg.evaluate
        await pg.goto(URL); await pg.wait_for_timeout(1800)
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(2500)
        await E("C5X.openSettings('diag')"); await pg.wait_for_timeout(6500)
        t=await E("(document.getElementById('c5xLinkDiag')||{}).innerText||''")
        check("Puissance Bluetooth (test)" in t and "+9 dBm · auto" in t, "puissance actuelle affichée ("+t.replace(chr(10),' / ')[:260]+")")
        check("−82 dBm" in t, "signal du téléphone affiché")
        lv=await E("(()=>{const k=[...document.querySelectorAll('#c5xLinkDiag .c5x-kv')].find(x=>x.innerText.includes('Niveau C5'));return k?k.querySelector('b').innerText:''})()")
        check(lv.endswith(" dB") and lv!="–", "niveau moyen de la C5 affiché ("+lv+")")
        check(await E("document.querySelector('#c5xTxp button.on').dataset.v")=="auto", "Auto sélectionné")
        await E("document.querySelector('#c5xTxp [data-v=\"-21\"]').click()"); await pg.wait_for_timeout(300)
        check("write:!txp -21" in await E("__mocklog"), "commande « !txp -21 » envoyée")
        await E("window.__info=%s" % json.dumps(json.dumps(INFO % ("-21","-50"))[1:-1].join(['"','"']) if False else json.dumps(INFO % ("-21","-50"))))
        await pg.wait_for_timeout(6000)
        t=await E("document.getElementById('c5xLinkDiag').innerText")
        check("−21 dBm · fixée" in t and await E("document.querySelector('#c5xTxp button.on').dataset.v")=="-21", "puissance fixée affichée et gardée ("+t.replace(chr(10),' / ')[:200]+")")
        await E("document.querySelector('#c5xTxp [data-v=auto]').click()"); await pg.wait_for_timeout(300)
        check("write:!txp auto" in await E("__mocklog"), "retour en auto envoyé")
        check(not any(x.startswith("write:!txp") for x in (await E("__mocklog"))[:3]), "rien envoyé sans action")
        bp=lambda: E("__mocklog.filter(x=>x.startsWith('write:bp ')).length")
        b0=await bp(); await pg.wait_for_timeout(2500)
        check(await bp()==b0, "pas d'OSD envoyé sans le test")
        await E("window.__info=%s" % json.dumps((INFO % ("9 auto","-60")).replace("wifi 0","wifi 1")))
        await E("document.getElementById('c5xWifiTest').click()"); await pg.wait_for_timeout(4200)
        b1=await bp(); check(b1-b0>=3, "test Wi-Fi : OSD renvoyé chaque seconde (%d écritures)" % (b1-b0))
        await pg.wait_for_timeout(3000)
        t=await E("document.getElementById('c5xLinkDiag').innerText")
        check("Wi-Fi OSD de la XIAO\nallumé" in t or "allumé" in t, "Wi-Fi affiché allumé")
        check("Arrêter le test Wi-Fi OSD" in t, "bouton d'arrêt affiché")
        await E("document.getElementById('c5xWifiTest').click()"); await pg.wait_for_timeout(4000)
        b2=await bp(); await pg.wait_for_timeout(3000)
        check(await bp()==b2, "test arrêté : plus d'OSD envoyé")
        await pg.screenshot(path="t75_txp.png", full_page=True)
        check(not pg.errs, "aucune erreur "+str(pg.errs)); await ctx.close(); await b.close()
    print("RESULT", "OK" if ok else "FAIL")
asyncio.run(main())
