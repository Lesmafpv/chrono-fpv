# 1.1.2 (7e série) : code source du pont XIAO retiré de l'appli, calibrage de la gate en bêta (badge + mention), conseil IPEX (voir t51).
import asyncio
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for lang,beta,note in [("fr","BÊTA","Fonction bêta"),("en","BETA","Beta feature")]:
            ctx,pg=await page(b,{"theme":"neon","uiLang":lang,"voiceLang":lang},400,860); E=pg.evaluate; await pg.wait_for_timeout(1200)
            h=await E("(document.querySelector('#c5xHcHead .c5x-beta')||{}).textContent||''")
            check(h==beta, f"{lang} : badge {beta} sur la carte « Calibrer la gate » de l'accueil ({h})")
            check(await E("document.querySelectorAll('#c5xHcHead .c5x-beta').length")==1, f"{lang} : un seul badge (pas de doublon)")
            await E("document.getElementById('c5xHcHead').click()"); await pg.wait_for_timeout(700)
            check(await E("!document.getElementById('calib').hidden && document.getElementById('calib').getBoundingClientRect().height>300"), f"{lang} : le calibrage s'ouvre toujours (fonction non désactivée)")
            t=await E("document.querySelector('#calib .calib-top').innerText"); n=await E("(document.querySelector('.c5x-calnote')||{}).innerText||''")
            check(beta in t and note in n, f"{lang} : badge et courte mention dans l'assistant ({n})")
            check(await E("!!document.getElementById('calGo') || !!document.getElementById('calCancel')"), f"{lang} : boutons de l'assistant présents")
            await pg.screenshot(path=f"/tmp/t84_calib_{lang}.png")
            check(not await E("document.documentElement.scrollWidth>innerWidth") and not pg.errs, f"{lang} : pas de débordement ni d'erreur {pg.errs[:2]}"); await ctx.close()
        # plus de bouton « code source du pont XIAO » : Réglages > À propos et écran Mettre à jour un firmware
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr"},400,860); E=pg.evaluate; await pg.wait_for_timeout(1000)
        await E("C5X.openSettings('about')"); await pg.wait_for_timeout(500)
        t=await E("document.body.innerText")
        check(not await E("!!document.getElementById('c5xSrcXiao')") and "Enregistrer le code source" not in t, "À propos : plus de bouton « Enregistrer le code source du pont XIAO »")
        check("GPL-3.0" in t and "GitHub" in t, "À propos : la licence GPL-3.0 du pont est toujours mentionnée, code source renvoyé vers GitHub")
        await E("C5X.openSettings('hw')"); await pg.wait_for_timeout(400)
        await E("document.getElementById('c5xFlashOpen').click()"); await pg.wait_for_timeout(800)
        t=await E("document.body.innerText")
        check(not await E("!!document.getElementById('c5fSrc')") and "Enregistrer le code source" not in t, "Mettre à jour un firmware : plus de bouton code source")
        check(await E("!!document.getElementById('c5fPick')"), "Mettre à jour un firmware : l'écran fonctionne toujours (choix du fichier .bin)")
        check(not pg.errs, "aucune erreur JS "+str(pg.errs[:2])); await ctx.close(); await b.close()
    print("RESULT","OK" if ok else "FAIL")
asyncio.run(main())
