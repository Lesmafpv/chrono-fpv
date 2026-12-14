# 1.1.1 : commandes vocales, modèle selon la langue du téléphone (français / anglais), un seul téléchargé.
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
HEAR="(t)=>C5Voice._ev(JSON.stringify({t:'heard',text:t}))"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # téléphone en anglais
        ctx,pg=await page(b,{"uiLang":"en","voiceLang":"en"},init="window.__phone='en';"); E=pg.evaluate
        await E("C5X.openSettings('display')"); await pg.wait_for_timeout(400)
        t=await E("document.getElementById('c5vSec').innerText")
        check(await E("document.querySelector('#c5vLang .on').dataset.v")=="en" and "EN · to download (41 MB" in t.replace("Mo","MB") and "Chrono resume" in t,"téléphone en anglais : modèle anglais proposé (41 Mo), « Chrono resume » expliqué")
        check("Picked from the phone's language" in t,"indique que la langue vient du téléphone")
        await E("document.getElementById('c5vOn').click()"); await pg.wait_for_timeout(900)
        check(await E("__mocklog.filter(x=>x==='voicedl').length")==1 and "installed" in await E("document.getElementById('c5vSec').innerText"),"un seul téléchargement (le modèle anglais)")
        await E("C5X.back(); C5X.back()"); await pg.wait_for_timeout(300)
        await E("window.__peak=15; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(1500)
        await E(HEAR,"[unk] chronos pause"); await pg.wait_for_timeout(300)
        check(await E("C5X.hooksRef().c5Paused()") and await E("__mocklog.some(x=>x.startsWith('tuto:Paused. Say chrono go'))"),"« chronos pause » (modèle anglais) : pause, confirmée en anglais")
        await E(HEAR,"chronos resume"); await pg.wait_for_timeout(300)
        check(not await E("C5X.hooksRef().c5Paused()"),"« chronos resume » : reprise")
        await E("document.getElementById('btnStop').click()"); await pg.wait_for_timeout(500)
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()
        # téléphone en français, puis passage à l'anglais dans les réglages
        ctx,pg=await page(b,None,init="window.__phone='fr';"); E=pg.evaluate
        await E("C5X.openSettings('display')"); await pg.wait_for_timeout(400)
        check(await E("document.querySelector('#c5vLang .on').dataset.v")=="fr" and "FR · à télécharger (42 Mo" in await E("document.getElementById('c5vSec').innerText"),"téléphone en français : modèle français proposé (42 Mo)")
        await E("document.getElementById('c5vOn').click()"); await pg.wait_for_timeout(900)
        await E("document.querySelector('#c5vLang [data-v=en]').click()"); await pg.wait_for_timeout(900)
        t=await E("document.getElementById('c5vSec').innerText")
        check(await E("__mocklog.includes('voicelang:en')") and await E("__mocklog.filter(x=>x==='voicedl').length")==2 and "EN · installé" in t,"passage à l'anglais : l'autre modèle est remplacé (nouveau téléchargement)")
        check("remplace le modèle" in t,"explique que changer de langue remplace le modèle")
        await pg.screenshot(path="shots/voice_lang.png")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close(); await b.close()
    print("TOUT OK" if ok else "ÉCHECS")
asyncio.run(main())
