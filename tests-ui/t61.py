# 1.1.1 : carte vue mais firmware absent (carte neuve) -> état honnête, guide « Installer le firmware »
# (style tutoriel) ouvert tout seul, bouton qui ouvre l'installateur intégré ; firmware présent -> rien.
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
async def page0(b, prefs=None, init=None, store=None, w=400, h=860):
    ctx=await b.new_context(locale="fr-FR", user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":w,"height":h}); await ctx.add_init_script(MOCK)
    if init: await ctx.add_init_script(init)
    st=dict(store or {})
    if prefs is not None: st["c5x.prefs"]=prefs
    if st: await ctx.add_init_script("if(!sessionStorage.getItem('__s')){sessionStorage.setItem('__s','1');" + "".join("localStorage.setItem(%s,%s);" % (json.dumps(k), json.dumps(json.dumps(v))) for k,v in st.items()) + "}")
    pg=await ctx.new_page(); pg.errs=[]; pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    await pg.goto(URL); await pg.wait_for_timeout(1500)
    return ctx,pg
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # nouvel utilisateur, carte neuve : la proposition du tutoriel est là, puis il branche la carte
        ctx,pg=await page0(b,init="window.__noFw=true;"); E=pg.evaluate
        await pg.wait_for_timeout(800)
        had=await E("!!document.getElementById('c5xTPropose')")
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(2500)
        s=await E("document.getElementById('c5xRxState').innerText")
        check("Connecté" in s or "Firmware" not in s,"premières secondes : on attend la réponse ("+s.strip()+")")
        await pg.wait_for_timeout(11000)
        check((n:=await E("__mocklog.filter(x=>x.startsWith('write:status')).length")) >=2,f"« status » redemandé ({n} fois en tout, carte qui redémarre)")
        s=await E("document.getElementById('c5xRxState').innerText").strip() if False else (await E("document.getElementById('c5xRxState').innerText")).strip()
        check(s=="Firmware absent","carte Récepteur : « Firmware absent » (plus de « Connecté » vert)")
        check(await E("document.body.classList.contains('c5x-nofw') && !!document.getElementById('c5xNoFwInstall')"),"explication + bouton « Installer le firmware »")
        check(had and not await E("!!document.getElementById('c5xTPropose')"),"la proposition du tutoriel s'efface devant le guide firmware")
        check(await E("!document.getElementById('c5xTuto').hidden") and await E("document.getElementById('c5xTStep').textContent")=="Firmware · 1 / 3","guide « Installer le firmware » ouvert tout seul (style tutoriel)")
        check("carte neuve" in await E("document.getElementById('c5xTText').innerText") and await E("__mocklog.some(x=>x.startsWith('tuto:Votre récepteur est bien branché'))"),"explication lue à voix haute")
        await pg.screenshot(path="shots/fw_1.png")
        await E("document.getElementById('c5xTNext').click()"); await pg.wait_for_timeout(600)
        sp=await E("(()=>{const s=document.querySelector('.c5x-tspot').getBoundingClientRect(), b=document.getElementById('c5xNoFwInstall').getBoundingClientRect(); return s.top<=b.top && s.bottom>=b.bottom})()")
        check(sp,"étape 2 : le bouton « Installer le firmware » est mis en évidence")
        await pg.screenshot(path="shots/fw_2.png")
        await E("document.getElementById('c5xTNext').click()"); await pg.wait_for_timeout(500)
        check(await E("document.getElementById('c5xTNext').textContent")=="Installer maintenant","dernière étape : « Installer maintenant »")
        check(await E("!document.getElementById('c5xFlash') || document.getElementById('c5xFlash').hidden"),"le guide n'ouvre rien tout seul")
        await E("document.getElementById('c5xTNext').click()"); await pg.wait_for_timeout(600)
        check(await E("document.getElementById('c5xTuto').hidden && !!document.getElementById('c5xFlash') && !document.getElementById('c5xFlash').hidden"),"« Installer maintenant » : installateur intégré ouvert")
        tu=await E("JSON.parse(localStorage.getItem('c5x.tuto')||'null')")
        check(tu is None or tu.get("state") in ("new",None),"le guide firmware ne compte pas comme tutoriel fait")
        await E("C5X.back()"); await pg.wait_for_timeout(2300)
        check(await E("!!document.getElementById('c5xTPropose')"),"après le guide : le tutoriel est reproposé")
        await E("document.getElementById('c5xTPropLater').click()")
        # Démarrer / Calibrer bloqués
        await E("document.getElementById('btnStart').click()"); await pg.wait_for_timeout(500)
        check(await E("document.getElementById('scrRun').hidden"),"Démarrer sans firmware : rien ne part, la carte Récepteur est montrée")
        await E("document.getElementById('c5xHcHead').click()"); await pg.wait_for_timeout(300)
        check(await E("document.getElementById('calib').hidden"),"Calibrer sans firmware : refusé")
        # « Comment faire ? » rouvre le guide ; le tutoriel principal le mentionne
        await E("document.getElementById('c5xNoFwHow').click()"); await pg.wait_for_timeout(500)
        check(await E("document.getElementById('c5xTStep').textContent")=="Firmware · 1 / 3","« Comment faire ? » rouvre le guide")
        await E("C5Tuto.quit()"); await pg.wait_for_timeout(200)
        await E("C5Tuto.start(1)"); await pg.wait_for_timeout(500)
        check("aucun firmware FPVGate ne lui répond" in await E("document.getElementById('c5xTText').innerText"),"tutoriel, étape Récepteur : dit que le firmware manque")
        await E("C5Tuto.quit()")
        # firmware installé : la carte répond -> tout redevient normal
        await E("window.__noFw=false; C5X.hooksRef().c5Send('status')"); await pg.wait_for_timeout(2200)
        s=(await E("document.getElementById('c5xRxState').innerText")).strip()
        check(s=="Connecté" and not await E("document.body.classList.contains('c5x-nofw')"),"firmware qui répond : « Connecté », message retiré")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()
        # firmware présent dès le départ : aucun message, aucun guide
        ctx,pg=await page0(b,store={"c5x.tuto":{"state":"done"}}); E=pg.evaluate
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(9000)
        check((await E("document.getElementById('c5xRxState').innerText")).strip()=="Connecté" and await E("document.getElementById('c5xTuto')===null || document.getElementById('c5xTuto').hidden"),"firmware présent : aucun message ni guide")
        check(await E("__mocklog.filter(x=>x.startsWith('write:status')).length")==1,"firmware présent : « status » envoyé une seule fois")
        await ctx.close()
        # pendant une session ou un tutoriel : pas d'ouverture automatique par-dessus
        ctx,pg=await page0(b,init="window.__noFw=true;",store={"c5x.tuto":{"state":"skipped"}}); E=pg.evaluate
        await E("C5Tuto.start(0)"); await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(11000)
        check("Étape" in (await E("document.getElementById('c5xTStep').textContent")),"tutoriel en cours : le guide firmware ne s'impose pas par-dessus")
        await ctx.close()
        # anglais, petit écran
        ctx,pg=await page0(b,{"uiLang":"en","voiceLang":"en"},init="window.__noFw=true;",store={"c5x.tuto":{"state":"skipped"}},w=320,h=640); E=pg.evaluate
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(11000)
        t=await E("document.getElementById('c5xTTitle').textContent")
        r=await E("(()=>{const n=document.getElementById('c5xTNext').getBoundingClientRect(); return n.bottom<=innerHeight && document.documentElement.scrollWidth<=innerWidth})()")
        check(t=="Your board needs the firmware" and r and not pg.errs,"anglais 320 px : guide lisible, boutons visibles")
        await pg.screenshot(path="shots/fw_en320.png")
        await ctx.close(); await b.close()
    print("TOUT OK" if ok else "ÉCHECS")
asyncio.run(main())
