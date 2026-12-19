# 1.1.2 (9e série) : conseils FPVGate pour la C5 (affichage seul) : tour minimum ≈ 70 % du meilleur tour,
# aide « canaux voisins » et note « gate libre / passages de contrôle » dans l'assistant de calibration.
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
HIST=json.dumps([{"id":"s1","date":1766000000000,"mode":"practice","pilots":[{"name":"Lesma","laps":[12.4,8.0,11.2],"total":None}]}])
SEED="if(!sessionStorage.getItem('__h')){sessionStorage.setItem('__h','1');localStorage.setItem('c5x.history',%s)}"%json.dumps(HIST)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for lang in ("fr","en"):
            ctx,pg=await page(b,{"theme":"neon","uiLang":lang},400,860,init=SEED); E=pg.evaluate; await pg.wait_for_timeout(1200)
            tip=await E("(document.getElementById('c5xMinTip')||{}).innerText||''")
            sec="5,6" if lang=="fr" else "5.6"; best="8,0" if lang=="fr" else "8.0"
            check(sec in tip and best in tip and ("70" in tip), f"{lang} : conseil tour minimum d'après l'historique : « {tip[:110]} »")
            vis=await E("(()=>{const e=document.getElementById('c5xMinTip');if(!e)return false;const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).display!=='none'})()")
            check(vis, f"{lang} : le conseil est visible sur la page Chrono")
            v0=await E("document.getElementById('minLapIn').value")
            await E("document.getElementById('c5xMinTip').click()"); 
            check(await E("document.getElementById('minLapIn').value")==v0, f"{lang} : le réglage du tour minimum n'est pas modifié ({v0})")
            await E("document.getElementById('c5xHcHead').click()"); await pg.wait_for_timeout(600)
            txt=await E("(document.getElementById('c5xCalHelp')||{}).textContent||''")
            check(("3" in txt) and (("IMD6" in txt)), f"{lang} : aide de calibration présente (gate libre, 3 passages, IMD6)")
            check(await E("!!document.querySelector('#c5xCalHelp details.c5x-caldet')"), f"{lang} : bloc canaux voisins dépliable")
            if lang=="fr":
                await E("document.querySelector('#c5xCalHelp details').open=true"); await pg.screenshot(path="/tmp/t86_cal.png")
            check(not await E("document.documentElement.scrollWidth>innerWidth") and not pg.errs, f"{lang} : pas de débordement ni d'erreur {pg.errs[:2]}")
            await ctx.close()
        # sans historique : exemple 10,0 s -> 7,0 s
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr"},400,860); E=pg.evaluate; await pg.wait_for_timeout(1000)
        tip=await E("(document.getElementById('c5xMinTip')||{}).innerText||''")
        check("70 %" in tip and "7,0" in tip, f"sans historique : exemple générique « {tip[:90]} »"); await ctx.close()
        await b.close()
    print("RESULT","OK" if ok else "FAIL")
asyncio.run(main())
