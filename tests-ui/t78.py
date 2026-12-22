# « Pic lissé » retiré de l'appli (22/12/2026) : option invisible, détecteur Classique partout, anciens réglages ramenés à Classique.
# Les tests de l'option elle-même sont dans reserve_pic_lisse.py.
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and bool(c)
VU="[...document.querySelectorAll('body *')].filter(e=>e.children.length===0&&e.getClientRects().length&&/pic liss|smoothed peak|algorithme de d|detection algorithm/i.test(e.textContent)).length"
P=[{"id":"p1","name":"Marc","mhz":5658},{"id":"p2","name":"Léo","mhz":5843}]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for lang in ("fr","en"):
            for old in (None,{"algo":"peak","algoCompare":True}):
                cfg={"pilots":P,"mode":"practice","laps":3,"minLapS":3,"sens":"high","customThresholds":False}; cfg.update(old or {})
                ctx,pg=await page(b,{"theme":"neon","uiLang":lang,"voiceLang":lang},cfg=cfg); E=pg.evaluate; n=f"{lang}, {'ancien réglage Pic lissé + comparaison' if old else 'réglage normal'}"
                a=await E("C5X.algoState()"); c=await E("JSON.parse(localStorage.getItem('c5mk.timer'))")
                check(a["active"]==["PassDetector","PassDetector"] and a["shadow"]==[], f"{n} : Classique pour tous les pilotes")
                check(not old or (c["algo"]=="classic" and not c["algoCompare"]), f"{n} : réglage ramené à Classique et enregistré"); check(c["sens"]=="high" and c["minLapS"]==3 and len(c["pilots"])==2, f"{n} : autres réglages gardés")
                await E("document.querySelectorAll('#c5xHome details,#scrSetup details').forEach(d=>d.open=true);document.getElementById('btnToggleGraph').click()"); await pg.wait_for_timeout(300); v1=await E(VU)
                await E("C5X.openSettings('timing')"); await pg.wait_for_timeout(500); v2=await E(VU); check(v1==0 and v2==0, f"{n} : option invisible sur la page Chrono et dans Réglages › Chronométrage")
                check(await E("document.getElementById('segSens').getClientRects().length")>0, f"{n} : la sensibilité est toujours là"); check(not pg.errs, f"{n} : aucune erreur JS {pg.errs[:1]}"); await ctx.close()
        ctx,pg=await page(b,{"uiLang":"fr"},cfg={"pilots":P[:1],"algo":"peak","algoCompare":True,"mode":"practice","minLapS":2,"sens":"medium"}); E=pg.evaluate
        await E("window.__peak=20;document.getElementById('btnStart').click()"); await pg.wait_for_timeout(15000); check(len((await E("C5X.hooksRef().osdState().pilots[0].laps")))>=2 and await E("document.getElementById('algoCmp').hidden"), "séance : les tours sont comptés par Classique, pas de texte de comparaison"); await ctx.close()
        await b.close()
    print("RESULT","OK" if ok else "FAIL")
asyncio.run(main())
