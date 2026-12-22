# 1.1.2 (9e série) : conseils FPVGate pour la C5 (affichage seul) : tour minimum ≈ 70 % du meilleur tour,
# aide « canaux voisins » et note « gate libre / passages de contrôle » dans l'assistant de calibration.
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
HIST=json.dumps([
 {"id":"s1","date":1766000000000,"mode":"practice","track":"ta","trackName":"Piste A","pilots":[{"name":"Lesma","laps":[12.4,8.0,11.2],"total":None}]},
 {"id":"s2","date":1766100000000,"mode":"practice","track":"tb","trackName":"Piste B","pilots":[{"name":"Lesma","laps":[14.0,10.0],"total":None}]}])
SEED=("if(!sessionStorage.getItem('__h')){sessionStorage.setItem('__h','1');localStorage.setItem('c5x.history',%s);"
      "localStorage.setItem('c5x.tracks',%s)}")%(json.dumps(HIST),json.dumps(json.dumps([{"id":"ta","name":"Piste A"},{"id":"tb","name":"Piste B"}])))
fr=lambda x: x.replace(".",",")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for lang in ("fr","en"):
            ctx,pg=await page(b,{"theme":"neon","uiLang":lang,"track":"ta"},400,860,init=SEED); E=pg.evaluate; await pg.wait_for_timeout(1200)
            ml=lambda: E("document.getElementById('minLapIn').value")
            k=(lambda x: fr(x) if lang=="fr" else x)
            check(await E("!document.getElementById('c5xMinTip')"), f"{lang} : la ligne « Conseil FPVGate » a disparu")
            lab=await E("(document.querySelector('#c5xMin70')||{}).textContent||''")
            check((("70 %" in lab) if lang=="fr" else ("70%" in lab)) and k("5.6") in lab and k("8.0") in lab, f"{lang} : libellé avec record piste A : « {lab} »")
            check(await E("(()=>{const e=document.getElementById('chkMin70');if(!e)return false;const r=e.getBoundingClientRect();return r.width>0&&r.height>0})()"), f"{lang} : case visible")
            check(not await E("document.getElementById('chkMin70').checked") and await ml()==k("3.0"), f"{lang} : décochée par défaut, réglage inchangé ({await ml()})")
            await E("document.getElementById('chkMin70').click()"); await pg.wait_for_timeout(500)
            check(await ml()==k("5.6"), f"{lang} : cochée -> 70 % du record piste A = {await ml()}")
            await E("(()=>{const s=document.getElementById('c5xQTrack');s.value='tb';s.dispatchEvent(new Event('change',{bubbles:true}))})()"); await pg.wait_for_timeout(700)
            check(await ml()==k("7.0"), f"{lang} : piste B -> 70 % de son record = {await ml()}")
            check(await E("document.getElementById('c5xMinPct').value")=="70", f"{lang} : pourcentage par défaut 70")
            await E("(()=>{const s=document.getElementById('c5xMinPct');s.value='80';s.dispatchEvent(new Event('change',{bubbles:true}))})()"); await pg.wait_for_timeout(500)
            check(await ml()==k("8.0") and await E("document.getElementById('chkMin70').checked"), f"{lang} : 80 % du record piste B (10,0 s) = {await ml()}, case toujours cochée")
            check(await E("JSON.parse(localStorage.getItem('c5x.prefs')).minLapPct")==80, f"{lang} : pourcentage mémorisé (80)")
            await E("(()=>{const s=document.getElementById('c5xMinPct');s.value='70';s.dispatchEvent(new Event('change',{bubbles:true}))})()"); await pg.wait_for_timeout(500)
            check(await ml()==k("7.0"), f"{lang} : retour à 70 % = {await ml()}")
            await E("document.getElementById('minLapPlus').click()"); await pg.wait_for_timeout(400)
            check(not await E("document.getElementById('chkMin70').checked") and await ml()!=k("7.0"), f"{lang} : un réglage à la main décoche la case ({await ml()})")
            await E("(()=>{const s=document.getElementById('c5xQTrack');s.value='ta';s.dispatchEvent(new Event('change',{bubbles:true}))})()"); await pg.wait_for_timeout(500)
            check(await ml()!=k("5.6"), f"{lang} : case décochée -> le changement de piste ne touche plus le réglage ({await ml()})")
            if lang=="fr":
                await E("document.getElementById('chkMin70').click()"); await pg.wait_for_timeout(400)
                await E("document.getElementById('c5xMin70').scrollIntoView({block:'center'})"); await pg.screenshot(path="/tmp/t86_home.png")
                await E("document.getElementById('c5xHcHead').click()"); await pg.wait_for_timeout(600)
                txt=await E("(document.getElementById('c5xCalHelp')||{}).textContent||''")
                check(("À refaire si tu changes le circuit" in txt) and ("IMD6" in txt) and await E("!!document.querySelector('#c5xCalHelp details.c5x-caldet')"), "fr : aide de calibration présente")
            check(not await E("document.documentElement.scrollWidth>innerWidth") and not pg.errs, f"{lang} : pas de débordement ni d'erreur {pg.errs[:2]}")
            await ctx.close()
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr"},400,860); E=pg.evaluate; await pg.wait_for_timeout(1000)
        lab=await E("(document.querySelector('#c5xMin70')||{}).textContent||''")
        await E("document.getElementById('chkMin70').click()"); await pg.wait_for_timeout(400)
        check("aucun record" in lab and await E("document.getElementById('minLapIn').value")=="3,0", f"sans historique : « {lab} », réglage inchangé"); await ctx.close()
        await b.close()
    print("RESULT","OK" if ok else "FAIL")
asyncio.run(main())
