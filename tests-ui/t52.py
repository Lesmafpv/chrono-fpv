# Mode Bluetooth (1.1) : choix USB / Bluetooth sur l'écran Connecter et dans Réglages › Matériel,
# état du pont, oubli du boîtier, petits écrans et 5 thèmes.
import asyncio
from base import *
ok=True
def check(c,msg):
    global ok
    print(("OK  " if c else "FAIL")+" "+msg); ok=ok and c
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # 1. écran Connecter, sans connexion auto
        ctx,pg=await page(b,None,init="window.__noAuto=true;"); E=pg.evaluate
        await E("C5X.hooks && 0")
        con=await E("!document.getElementById('scrConnect').hidden")
        if con:
            check(await E("!!document.getElementById('c5xLinkC')"),"choix USB / Bluetooth sur l'écran Connecter")
            await E("document.querySelector('#c5xLinkC [data-v=ble]').click()"); await pg.wait_for_timeout(800)
            check(await E("__mocklog.includes('transport:ble')"),"Bluetooth choisi -> natif")
            check("Bluetooth" in await E("document.getElementById('btnConnect').textContent"),"bouton : Connecter le boîtier Bluetooth")
            await pg.screenshot(path="shots/ble_connect.png")
        else:
            print("(écran Connecter non affiché : connexion automatique du faux récepteur)")
        await ctx.close()
        # 2. Réglages › Matériel en Bluetooth, connecté
        ctx,pg=await page(b,{"link":"ble"},init="window.__transport='ble';window.__bleAddr='AA:BB:CC:DD:A1:B2';"); E=pg.evaluate
        await pg.wait_for_timeout(3000)
        await E("C5X.openSettings('hw')"); await pg.wait_for_timeout(1500)
        t=await E("document.getElementById('c5xLinkInfo').innerText")
        check("ChronoFPV-A1B2" in t,"nom du boîtier affiché")
        check("Mesures transmises" not in t,"Matériel : les mesures transmises ne sont plus dans cette page")
        await E("C5X.openSettings('diag')"); await pg.wait_for_timeout(1500)
        t=await E("document.getElementById('c5xLinkDiag').innerText")
        check("1 sur 5" in t and "3 perdues" in t,"état du pont (mesures transmises, pertes) dans Outils de diagnostic : "+t.replace("\n"," | ")[:160])
        await E("document.getElementById('c5xPrefsDone').click()"); await pg.wait_for_timeout(500)
        check(await E("document.getElementById('c5xPrefs').hidden"),"retour de Outils de diagnostic : on revient au Chrono (plus de doublon dans Matériel)")
        await E("C5X.openSettings('hw')"); await pg.wait_for_timeout(800)
        check(await E("__mocklog.some(x=>x.startsWith('write:!info'))"),"demande !info au pont")
        check(await E("document.querySelector('.c5x-cat[data-cat=hw] .st, #c5xPrefsBody') !== null"),"liste des réglages affichée")
        await pg.screenshot(path="shots/ble_hw.png", full_page=False)
        await E("document.getElementById('c5xLinkInfo').scrollIntoView({block:'start'})"); await pg.wait_for_timeout(200)
        await pg.screenshot(path="shots/ble_hw2.png")
        await E("document.getElementById('c5xBleForget').click()"); await pg.wait_for_timeout(300)
        check(await E("__mocklog.includes('bleforget')"),"oublier le boîtier")
        await E("document.querySelector('#c5xLink [data-v=usb]').click()"); await pg.wait_for_timeout(300)
        check(await E("__mocklog.includes('transport:usb')") and "OTG" in await E("document.getElementById('c5xLinkInfo').innerText"),"retour en USB")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()
        # 3. thèmes et largeurs
        for th in ["neon","oled","osd","soleil","classique"]:
            for w,lang in [(320,"fr"),(360,"en")]:
                ctx,pg=await page(b,{"theme":th,"uiLang":lang,"voiceLang":lang,"link":"ble"},w=w,h=720,init="window.__transport='ble';window.__bleAddr='AA:BB:CC:DD:A1:B2';"); E=pg.evaluate
                await pg.wait_for_timeout(2500)
                await E("C5X.openSettings('hw')"); await pg.wait_for_timeout(1200)
                ov=await E("document.documentElement.scrollWidth>innerWidth")
                small=await E("[...document.querySelectorAll('#c5xLink button,#c5xBleForget')].filter(x=>x.offsetParent&&x.getBoundingClientRect().height<40).length")
                if w==360 and th=="soleil": await E("document.getElementById('c5xLinkInfo').scrollIntoView({block:'center'})"); await pg.screenshot(path=f"shots/ble_hw_{th}_{lang}.png")
                check(not ov and small==0 and not pg.errs,f"{th} {w}px {lang}: overflow={ov} small={small} errs={pg.errs}")
                await ctx.close()
        await b.close()
    print("TOUT OK" if ok else "ÉCHECS")
asyncio.run(main())
