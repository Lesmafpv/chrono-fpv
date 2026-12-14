# 1.1.1 : carte restée en mode téléchargement (BOOT maintenu, ou après une installation) :
# redémarrage automatique sur son firmware, sans débrancher ; bouton « Redémarrer la carte ».
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
async def page0(b, init, store=None, prefs=None):
    ctx=await b.new_context(user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":400,"height":860}); await ctx.add_init_script(MOCK)
    await ctx.add_init_script(init)
    st=dict(store or {"c5x.tuto":{"state":"done"}})
    if prefs: st["c5x.prefs"]=prefs
    await ctx.add_init_script("if(!sessionStorage.getItem('__s')){sessionStorage.setItem('__s','1');" + "".join("localStorage.setItem(%s,%s);" % (json.dumps(k), json.dumps(json.dumps(v))) for k,v in st.items()) + "}")
    pg=await ctx.new_page(); pg.errs=[]; pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    await pg.goto("http://127.0.0.1:8766/timer.html"); await pg.wait_for_timeout(1500)
    return ctx,pg
ST="document.getElementById('c5xRxState').innerText.trim()"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # 1. carte restée en mode téléchargement : redémarrée toute seule, sans guide
        ctx,pg=await page0(b,"window.__noFw=true;window.__romMode=true;window.__rebootMs=3000;"); E=pg.evaluate
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(9300)
        check(await E("__mocklog.includes('flashreboot')"),"7 s sans réponse : redémarrage automatique de la carte tenté")
        check("redémarrage de la carte" in await E("document.getElementById('c5xRxSub').innerText") and await E(ST)!="Firmware absent","pendant le redémarrage : « redémarrage de la carte… », pas « Firmware absent »")
        await pg.wait_for_timeout(7000)
        check(await E(ST)=="Connecté" and not await E("document.body.classList.contains('c5x-nofw')"),"firmware démarré : « Connecté », sans débrancher")
        check(await E("document.getElementById('c5xTuto')===null || document.getElementById('c5xTuto').hidden"),"aucun guide d'installation")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()
        # 2. carte vide (pas en mode téléchargement) : une tentative, puis « Firmware absent » + guide, sans boucle
        ctx,pg=await page0(b,"window.__noFw=true;"); E=pg.evaluate
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(11000)
        check(await E(ST)=="Firmware absent" and await E("!document.getElementById('c5xTuto').hidden"),"carte sans firmware : tentative inutile, puis « Firmware absent » + guide")
        await E("C5Tuto.quit()"); await pg.wait_for_timeout(12000)
        check(await E("__mocklog.filter(x=>x==='flashreboot').length")==1,"pas de redémarrages en boucle (1 seul en 20 s)")
        # bouton manuel sur une carte qui n'est pas en mode téléchargement
        await E("document.getElementById('c5xNoFwReboot').click()"); await pg.wait_for_timeout(900)
        t=await E("(document.querySelector('.c5x-toast')||{}).textContent||''")
        check("pas en mode installation" in t,"« Redémarrer la carte » sur une carte vide : explique quoi faire ("+t[:60]+")")
        await ctx.close()
        # 3. carte repassée en mode téléchargement peu après (ex. nouveau test BOOT) : pas de 2e essai
        #    automatique avant 2 min, guide, et le bouton « Redémarrer la carte » suffit
        ctx,pg=await page0(b,"window.__noFw=true;"); E=pg.evaluate
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(10500)
        await E("C5Tuto.quit(); window.__romMode=true;"); await pg.wait_for_timeout(200)
        await pg.screenshot(path="shots/reboot_card.png")
        await E("document.getElementById('c5xNoFwReboot').click()"); await pg.wait_for_timeout(5500)
        check(await E(ST)=="Connecté","bouton « Redémarrer la carte » : carte relancée sur son firmware, sans débrancher")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()
        await b.close()
    print("TOUT OK" if ok else "ÉCHECS")
asyncio.run(main())
