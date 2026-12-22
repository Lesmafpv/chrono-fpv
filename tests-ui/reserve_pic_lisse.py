# EN RÉSERVE : « Pic lissé » est retiré de l'appli (PEAK_OPTION = false dans timer.html). À relancer quand l'option reviendra.
# Détecteur « Pic lissé » (option) : réglage, persistance, comparaison, et une vraie séance avec le récepteur simulé.
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr","voiceLang":"fr"}); E=pg.evaluate
        cfg=lambda: E("JSON.parse(localStorage.getItem('c5mk.timer'))")
        check(await E("!!document.getElementById('c5xHomeSensBox').querySelector('#segAlgo')"), "le choix d'algorithme est dans la section Calibrer/preset de la page Chrono")
        check((await cfg()).get("algo","classic")=="classic" and (await E("C5X.algoState().active[0]"))=="PassDetector", "par défaut : Classique (PassDetector)")
        check("Classique" in await E("document.querySelector('#segAlgo .on').innerText"), "bouton Classique actif")
        await E("document.querySelector('#segAlgo [data-v=peak]').click()"); await pg.wait_for_timeout(300)
        check((await cfg())["algo"]=="peak" and (await E("C5X.algoState().active[0]"))=="PeakDetector", "choisir Pic lissé : enregistré et détecteur remplacé")
        check("Pic lissé" in await E("document.getElementById('algoHint').innerText") or "Lisse" in await E("document.getElementById('algoHint').innerText"), "explication affichée")
        # séance avec le pic lissé, comparaison activée
        await E("document.getElementById('chkAlgoCmp').click()"); await pg.wait_for_timeout(300)
        check((await cfg())["algoCompare"]==True and (await E("C5X.algoState().shadow.length"))==1 and (await E("C5X.algoState().shadow[0]"))=="PassDetector", "comparaison : le détecteur classique tourne en parallèle")
        await E("window.__peak=20; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(22000)
        laps=await E("(window.__lapsCount||0)")
        txt=await E("document.getElementById('algoCmp').innerText")
        print("   comparaison :", txt.replace("\n"," | "))
        c=(await E("C5X.algoState().cmp[0]"))
        check(len(c["main"])>=3, f"le pic lissé a compté {len(c['main'])} passages en 22 s (boucle simulée ~4 s)")
        check(len(c["alt"])>=3, f"le classique a vu {len(c['alt'])} passages en parallèle")
        check("communs" in txt and "Pic lissé" in txt, "texte de comparaison affiché")
        await E("document.getElementById('btnStop').click()"); await pg.wait_for_timeout(600)
        # retour au classique : rien d'autre ne change
        await E("document.querySelector('#segAlgo [data-v=classic]').click()"); await pg.wait_for_timeout(300)
        check((await E("C5X.algoState().active[0]"))=="PassDetector" and (await E("C5X.algoState().shadow[0]"))=="PeakDetector", "retour à Classique : rôles inversés pour la comparaison")
        await E("document.getElementById('chkAlgoCmp').click()"); await pg.wait_for_timeout(300)
        check((await E("C5X.algoState().shadow.length"))==0 and await E("document.getElementById('algoCmp').hidden"), "comparaison désactivée : plus de second détecteur, texte masqué")
        # persistance après rechargement
        await E("document.querySelector('#segAlgo [data-v=peak]').click()"); await pg.wait_for_timeout(300)
        await pg.reload(); await pg.wait_for_timeout(2500)
        check((await E("C5X.algoState().algo"))=="peak" and True, "le choix survit au rechargement")
        # réglages > chronométrage : même bloc
        await E("C5X.openSettings('timing')"); await pg.wait_for_timeout(600)
        check(await E("!!document.querySelector('#c5xSlotSens #segAlgo')"), "le choix est aussi dans Réglages › Chronométrage")
        check(not pg.errs, "aucune erreur JS "+str(pg.errs[:2])); await ctx.close()
        # tailles / langue
        for th,w,lang in [("neon",320,"fr"),("soleil",360,"en"),("osd",412,"fr"),("oled",1280,"en")]:
            ctx,pg=await page(b,{"theme":th,"uiLang":lang,"voiceLang":lang},w=w,h=800); E=pg.evaluate; await pg.wait_for_timeout(800)
            ov=await E("document.documentElement.scrollWidth>innerWidth"); t=await E("document.getElementById('algoTitle').innerText")
            check(not ov and (t=="Detection algorithm")==(lang=="en") and not pg.errs, f"{th} {w}px {lang} : titre « {t} », débordement={ov}"); await ctx.close()
        await b.close()
    print("RESULT","OK" if ok else "FAIL")
asyncio.run(main())
