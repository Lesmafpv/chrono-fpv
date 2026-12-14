# 1.1.1 : chrono en arrière-plan. La page prévient Android au début de la session (titre traduit, pour la
# notification « Chrono en cours ») et à la fin ; les tours continuent d'être comptés pendant ce temps.
import asyncio
from base import *
ok=True
def check(c,msg):
    global ok
    print(("OK  " if c else "FAIL")+" "+msg); ok=ok and c
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for lang in ["fr","en"]:
            ctx,pg=await page(b,{"uiLang":lang,"voiceLang":lang}); E=pg.evaluate
            await pg.wait_for_timeout(1000)
            await E("window.__peak=15; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(1500)
            logs=await E("__mocklog.filter(x=>x.startsWith('session:'))")
            check(len(logs)==1 and logs[0].startswith("session:true:") and len(logs[0])>len("session:true:"),f"{lang} : début de session signalé : {logs}")
            if lang=="fr": check(not any(w in logs[0] for w in ["Practice","Race","laps"]),"titre en français : "+logs[0])
            await pg.wait_for_timeout(9000)
            await E("document.getElementById('btnStop').click()"); await pg.wait_for_timeout(800)
            logs=await E("__mocklog.filter(x=>x.startsWith('session:'))")
            check(logs[-1]=="session:false:" and len(logs)==2,f"{lang} : fin de session signalée : {logs}")
            check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()
        await b.close()
    print("TOUT OK" if ok else "ÉCHECS")
asyncio.run(main())
