# 1.1.1 : volume de la voix (50 à 300 %) et comportement de la musique pendant une annonce (baisse / pause).
import asyncio
from base import *
ok=True
def check(c,msg):
    global ok
    print(("OK  " if c else "FAIL")+" "+msg); ok=ok and c
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx,pg=await page(b,None); E=pg.evaluate
        check(await E("__mocklog.includes('vol:100') && __mocklog.includes('duck:duck')"),"au démarrage : 100 %, musique baissée (par défaut) envoyés à Android")
        await E("C5X.openSettings('display')"); await pg.wait_for_timeout(400)
        check(await E("document.getElementById('c5xVolOut').textContent")=="100 %","réglage affiché : 100 %")
        await E("const r=document.getElementById('c5xVol'); r.value=220; r.dispatchEvent(new Event('input')); r.dispatchEvent(new Event('change'))"); await pg.wait_for_timeout(300)
        check(await E("window.__vol")==220 and await E("document.getElementById('c5xVolOut').textContent")=="220 %","volume 220 % -> Android")
        check(await E("__mocklog.some(x=>x.startsWith('speak:'))"),"la voix de test est jouée au relâchement du curseur")
        await E("document.querySelector('#c5xDuck [data-v=pause]').click()"); await pg.wait_for_timeout(200)
        check(await E("window.__duck")=="pause" and await E("document.querySelector('#c5xDuck .on').dataset.v")=="pause","musique en pause pendant l'annonce -> Android")
        await E("document.getElementById('c5xVolOut').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(200)
        await pg.screenshot(path="shots/vol.png")
        await pg.reload(); await pg.wait_for_timeout(1500)
        check(await E("__mocklog.includes('vol:220') && __mocklog.includes('duck:pause')"),"après redémarrage : réglages gardés et renvoyés à Android")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()
        for th,w,lang in [("competition",320,"en"),("soleil",360,"fr"),("osd",320,"fr")]:
            ctx,pg=await page(b,{"theme":th,"uiLang":lang,"voiceLang":lang},w=w,h=700); E=pg.evaluate
            await E("C5X.openSettings('display')"); await pg.wait_for_timeout(400)
            t=await E("document.getElementById('c5xPrefsBody').innerText")
            ov=await E("document.documentElement.scrollWidth>innerWidth")
            small=await E("[...document.querySelectorAll('#c5xDuck button')].filter(x=>x.getBoundingClientRect().height<40).length")
            lab="Voice volume" if lang=="en" else "Volume de la voix"
            check(lab in t and not ov and small==0 and not pg.errs,f"{th} {w}px {lang} : libellé, overflow={ov}, petits boutons={small}")
            await ctx.close()
        await b.close()
    print("TOUT OK" if ok else "ÉCHECS")
asyncio.run(main())
