# 1.1.2 (5e série) : corrections ciblées — Bluetooth (voir t54), départ de course exactement au GO,
# onglet « Pilotes / Drones / Pistes », barre « Démarrer » fixe (voir t81, section 5).
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
ST="C5X.hooksRef().osdState()"
WAIT_GO="(async()=>{for(let i=0;i<200;i++){if(%s.goT!==null)return true;await new Promise(r=>setTimeout(r,100))}return false})()"%ST
WAIT_LAP="(async()=>{for(let i=0;i<150;i++){if(%s.pilots[0].laps.length>=1)return true;await new Promise(r=>setTimeout(r,100))}return false})()"%ST
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for label,prefs in [("décompte 3-2-1",{"f1Start":False,"uiLang":"fr"}),("feux de départ",{"uiLang":"fr"})]:
            ctx,pg=await page(b,prefs,cfg={"mode":"race","laps":3,"minLapS":1},init="window.__np=1e9;"); E=pg.evaluate
            await E("document.getElementById('btnStart').click()"); await pg.wait_for_timeout(700)
            o=await E(ST)
            check(o["goT"] is None and o["pilots"][0]["lastT"] is None and o["countdown"],"%s : décompte en cours, aucun chrono pilote avant le GO (%s)"%(label,o["countdown"]))
            await E("window.__np=%s.now+0.2"%ST); await pg.wait_for_timeout(1300)
            o=await E(ST)
            check(o["goT"] is None and o["pilots"][0]["lastT"] is None and o["pilots"][0]["laps"]==[],"%s : un passage pendant le décompte ne déclenche rien"%label)
            check(await E(WAIT_GO),"%s : le GO a lieu"%label)
            o=await E(ST)
            check(o["pilots"][0]["lastT"]==o["goT"] and o["pilots"][0]["laps"]==[],"%s : le chrono du pilote démarre exactement au GO (t=%.3f)"%(label,o["goT"]))
            await E("window.__np=%s.now+1.5"%ST); target=await E("window.__np-%s.goT"%ST)
            await pg.wait_for_timeout(600)
            clk=await E("document.getElementById('runClock').textContent")
            check(clk not in ("","0.00"),"%s : l'horloge de course tourne dès le GO (%s)"%(label,clk))
            check(await E(WAIT_LAP),"%s : le passage dans la gate est enregistré"%label)
            o=await E(ST); lap=o["pilots"][0]["laps"][0]
            check(abs(lap-target)<0.5 and abs((o["pilots"][0]["lastT"]-o["goT"])-lap)<1e-6,"%s : 1er passage = tour 1 normal compté depuis le GO (%.2f s pour %.2f attendu)"%(label,lap,target))
            check(not pg.errs,"aucune erreur JS "+str(pg.errs[:2])); await ctx.close()
        # entraînement : inchangé (le 1er passage lance le tour 1)
        ctx,pg=await page(b,{"uiLang":"fr"},cfg={"mode":"practice"},init="window.__np=1e9;"); E=pg.evaluate
        await E("document.getElementById('btnStart').click()"); await pg.wait_for_timeout(600)
        await E("window.__np=%s.now+0.3"%ST); await pg.wait_for_timeout(2200)
        o=await E(ST)
        check(o["goT"] is None and o["pilots"][0]["lastT"] is not None and o["pilots"][0]["laps"]==[],"entraînement : le 1er passage lance toujours le tour 1 (inchangé)")
        await ctx.close()
        # onglet renommé
        ctx,pg=await page(b,{"uiLang":"fr"},400,900); E=pg.evaluate; await pg.wait_for_timeout(1200)
        await E("C5X.openSettings()"); await pg.wait_for_timeout(500)
        t=await E("document.body.innerText")
        check("Pilotes / Drones / Pistes" in t and "Pilotes et drones" not in t,"menu Réglages : onglet « Pilotes / Drones / Pistes »")
        await E("C5X.openSettings('pilots')"); await pg.wait_for_timeout(600)
        check(await E("!!document.getElementById('c5xSlotPilots') && !!document.getElementById('c5xTracks') && !!document.getElementById('c5xRegBox')"),"contenu inchangé : pilotes, pistes et fiches toujours dans l'onglet")
        check(not pg.errs,"aucune erreur JS "+str(pg.errs[:2])); await ctx.close()
        ctx,pg=await page(b,{"uiLang":"en"},400,900); E=pg.evaluate; await pg.wait_for_timeout(1200)
        await E("C5X.openSettings()"); await pg.wait_for_timeout(500)
        check("Pilots / Drones / Tracks" in await E("document.body.innerText"),"anglais : « Pilots / Drones / Tracks »")
        await ctx.close(); await b.close()
    print("RESULT", "OK" if ok else "FAIL")
asyncio.run(main())
