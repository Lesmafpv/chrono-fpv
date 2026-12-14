# 1.1.1 : après « firmware absent », dès que la carte répond (firmware installé, ou carte redémarrée) :
# installateur fermé, retour à l'accueil, puis tutoriel de l'appli lancé (sauf « Ne plus proposer »).
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
async def page0(b, init, store=None):
    ctx=await b.new_context(user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":400,"height":860}); await ctx.add_init_script(MOCK)
    await ctx.add_init_script(init)
    if store: await ctx.add_init_script("if(!sessionStorage.getItem('__s')){sessionStorage.setItem('__s','1');" + "".join("localStorage.setItem(%s,%s);" % (json.dumps(k), json.dumps(json.dumps(v))) for k,v in store.items()) + "}")
    pg=await ctx.new_page(); pg.errs=[]; pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    await pg.goto("http://127.0.0.1:8766/timer.html"); await pg.wait_for_timeout(1500)
    return ctx,pg
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # 1. nouvel utilisateur, carte neuve : guide -> installateur -> firmware installé -> accueil + tutoriel
        ctx,pg=await page0(b,"window.__noFw=true;"); E=pg.evaluate
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(11000)
        check(await E("document.getElementById('c5xTStep').textContent")=="Firmware · 1 / 3","carte neuve : guide firmware")
        for _ in range(3): await E("document.getElementById('c5xTNext').click()"); await pg.wait_for_timeout(500)
        check(await E("C5Flash.isOpen()"),"« Installer maintenant » : installateur ouvert")
        # fin de l'écriture simulée : la carte redémarre sur le firmware et répond
        await E("window.__noFw=false; C5X.hooksRef().c5Send('status')"); await pg.wait_for_timeout(1000)
        check(await E("C5Flash.isOpen()"),"juste après : on laisse le temps de lire la version")
        await pg.wait_for_timeout(1500)
        check(not await E("C5Flash.isOpen()") and await E("!document.getElementById('scrSetup').hidden") and await E("document.querySelector('#c5xTabs [data-tab=chrono]').classList.contains('on')"),"carte prête : installateur fermé, retour à l'accueil")
        t=await E("(document.querySelector('.c5x-toast')||{}).textContent||''")
        check("Firmware OK" in t and "1.2.3" in t,"message : "+t)
        check(await E("document.getElementById('c5xRxState').innerText.trim()")=="Connecté","carte Récepteur : Connecté")
        await pg.wait_for_timeout(2200)
        check(not await E("document.getElementById('c5xTuto').hidden") and await E("document.getElementById('c5xTStep').textContent")=="Étape 1 / 9","tutoriel de l'appli lancé (étape 1 / 9)")
        check("votre récepteur est connecté" in await E("(C5Tuto.quit(), C5Tuto.start(1), new Promise(r=>setTimeout(()=>r(document.getElementById('c5xTText').innerText),500)))"),"   et son étape Récepteur dit bien « connecté »")
        await pg.screenshot(path="shots/fw_then_tuto.png")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()
        # 2. carte restée en mode téléchargement, redémarrée avec le bouton : accueil + tutoriel aussi
        ctx,pg=await page0(b,"window.__noFw=true;",{"c5x.tuto":{"state":"new"}}); E=pg.evaluate
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(11000)
        await E("C5Tuto.quit(); window.__romMode=true; document.getElementById('c5xNoFwReboot').click()"); await pg.wait_for_timeout(8500)
        check(await E("!document.getElementById('c5xTuto').hidden") and await E("document.getElementById('c5xTStep').textContent")=="Étape 1 / 9","carte redémarrée par le bouton : tutoriel lancé")
        await ctx.close()
        # 3. « Ne plus proposer » : accueil seulement, pas de tutoriel
        ctx,pg=await page0(b,"window.__noFw=true;",{"c5x.tuto":{"state":"skipped"}}); E=pg.evaluate
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(11000)
        await E("C5Tuto.quit(); window.__noFw=false; C5X.hooksRef().c5Send('status')"); await pg.wait_for_timeout(4500)
        check(await E("document.getElementById('c5xTuto').hidden") and await E("document.getElementById('c5xRxState').innerText.trim()")=="Connecté","« Ne plus proposer » respecté : accueil, pas de tutoriel")
        await ctx.close()
        # 4. carte avec firmware dès le départ : rien de tout ça
        ctx,pg=await page0(b,"",{"c5x.tuto":{"state":"done"}}); E=pg.evaluate
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(6000)
        check(await E("document.getElementById('c5xTuto')===null || document.getElementById('c5xTuto').hidden"),"firmware présent dès le départ : pas de tutoriel lancé")
        await ctx.close(); await b.close()
    print("TOUT OK" if ok else "ÉCHECS")
asyncio.run(main())
