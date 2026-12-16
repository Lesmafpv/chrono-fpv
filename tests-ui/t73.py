# 1.0 RC : réglage de l'animation d'ouverture (Réglages › Affichage et voix › Au démarrage).
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for lang in ["fr","en"]:
            ctx,pg=await page(b, prefs={"theme":"neon","uiLang":lang}, w=320); E=pg.evaluate
            await E("C5X.openSettings('display')"); await pg.wait_for_timeout(400)
            check(await E("!!document.getElementById('c5xIntroChk') && document.getElementById('c5xIntroChk').checked"), lang+" : option présente et cochée par défaut")
            t=await E("document.getElementById('c5xIntroChk').closest('.card, section, div').innerText")
            check(("Animation d'ouverture" in t) if lang=="fr" else ("Opening animation" in t), lang+" : libellé ("+t.replace(chr(10),' / ')[:90]+")")
            await E("var c=document.getElementById('c5xIntroChk'); c.checked=false; c.dispatchEvent(new Event('change'))"); await pg.wait_for_timeout(200)
            check(await E("window.__intro===false && window.__mocklog.includes('intro:false')"), lang+" : décoché → enregistré côté natif")
            await E("C5X.back && C5X.back()"); await pg.wait_for_timeout(200)
            await E("C5X.openSettings('display')"); await pg.wait_for_timeout(300)
            check(await E("!document.getElementById('c5xIntroChk').checked"), lang+" : l'état décoché est relu")
            over=await E("document.documentElement.scrollWidth>document.documentElement.clientWidth")
            check(not over, lang+" : pas de débordement à 320 px")
            check(not pg.errs, lang+" : aucune erreur JS "+str(pg.errs[:2])); await ctx.close()
        await b.close()
    print("RESULTAT:", "OK" if ok else "ECHEC"); sys.exit(0 if ok else 1)
asyncio.run(main())
