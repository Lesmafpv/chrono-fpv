# 1.0 bêta 4 : tutoriel des commandes vocales à l'installation du modèle (et rejouable).
import asyncio
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
TXT="(document.getElementById('c5xTText')||{}).textContent||''"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx,pg=await page(b,{"theme":"competition"}); E=pg.evaluate
        await E("C5X.openSettings('display')"); await pg.wait_for_timeout(400)
        check(await E("!document.getElementById('c5vTuto')"),"modèle pas installé : pas de bouton tutoriel")
        await E("document.getElementById('c5vOn').click()"); await pg.wait_for_timeout(1800)
        check(await E("!!document.getElementById('c5xTuto') && !document.getElementById('c5xTuto').hidden"),"modèle installé : le tutoriel vocal s'ouvre tout seul")
        check("Commandes vocales · 1 / 6" in await E("document.getElementById('c5xTStep').textContent"),"étape 1 / 6 « Commandes vocales »")
        check(await E("__mocklog.some(x=>x.startsWith('tuto:Vous pouvez maintenant piloter le chrono à la voix'))"),"le texte est lu à voix haute")
        check(await E("!!document.querySelector('.c5x-tspot') && !document.querySelector('.c5x-tspot').hidden"),"la section Commandes vocales est mise en évidence")
        await pg.screenshot(path="shots/vtuto_1.png")
        seen=[]
        for i in range(6):
            seen.append(await E(TXT))
            if i==4: await pg.screenshot(path="shots/vtuto_5.png")
            await E("document.getElementById('c5xTNext').click()"); await pg.wait_for_timeout(250)
        allt=" ".join(seen)
        for w in ["« Chrono pause »","« Chrono go »","« Chrono reprise »","« Chrono stop » deux fois","six secondes","cinq minutes","« Chrono reprendre »","Après un arrêt au doigt","« Recommencer »","« Tester »"]:
            check(w in allt,"contenu : "+w)
        check(await E("document.getElementById('c5xTuto').hidden") and await E("!document.getElementById('c5xPrefs').hidden && !!document.getElementById('c5vSec')"),"Terminer : on reste dans les réglages")
        await E("document.getElementById('c5vTuto').click()"); await pg.wait_for_timeout(400)
        check(await E("!document.getElementById('c5xTuto').hidden") and "1 / 6" in await E("document.getElementById('c5xTStep').textContent"),"bouton « Comment ça marche ? » : le tutoriel se rouvre")
        await E("document.getElementById('c5xTQuit').click()"); await pg.wait_for_timeout(300)
        check(await E("document.getElementById('c5xTuto').hidden && !document.getElementById('c5xPrefs').hidden"),"quitter : retour aux réglages")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()
        # anglais, reconnaissance anglaise
        ctx,pg=await page(b,{"uiLang":"en"}); E=pg.evaluate
        await E("window.__phone='en'"); await E("C5X.openSettings('display')"); await pg.wait_for_timeout(400)
        await E("window.__v=null; window.__phone='en'"); await E("document.getElementById('c5vOn').click()"); await pg.wait_for_timeout(1800)
        txt=""
        for i in range(6):
            txt+=await E(TXT); await E("document.getElementById('c5xTNext').click()"); await pg.wait_for_timeout(200)
        check("“Chrono restart”" in txt and "twice" in txt and "five minutes" in txt and "Go again" in txt,"anglais : « Chrono restart », règles d'arrêt et de relance")
        await ctx.close()
        # petit écran et paysage
        for (w,h) in [(320,568),(800,360)]:
            ctx,pg=await page(b,{"theme":"light"},w=w,h=h); E=pg.evaluate
            await E("C5X.openSettings('display')"); await pg.wait_for_timeout(400)
            await E("document.getElementById('c5vOn').click()"); await pg.wait_for_timeout(1800)
            await E("for(let i=0;i<3;i++) document.getElementById('c5xTNext').click()"); await pg.wait_for_timeout(400)
            r=await E("""(()=>{const b=document.querySelector('#c5xTuto .c5x-tbub').getBoundingClientRect();const n=document.getElementById('c5xTNext').getBoundingClientRect();
              return {fit:b.top>=0&&b.bottom<=innerHeight+1&&b.left>=0&&b.right<=innerWidth+1, btn:n.bottom<=innerHeight&&n.height>=32}})()""")
            check(r['fit'] and r['btn'],"%dx%d : bulle et boutons visibles"%(w,h))
            if w==320: await pg.screenshot(path="shots/vtuto_320.png")
            await ctx.close()
        await b.close()
    print("TOUT OK" if ok else "ÉCHEC")
asyncio.run(main())
