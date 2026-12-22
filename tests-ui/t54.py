# 1.1.1 : le mode Bluetooth n'est accepté que si la carte XIAO ESP32-S3 du boîtier répond.
# Écran Connecter et Réglages › Matériel : XIAO absente (refus expliqué, reste en USB), erreur Bluetooth,
# XIAO présente (accepté), anglais, petits écrans.
import asyncio
from base import *
ok=True
async def page0(b, prefs=None, w=400, h=860, init=None):   # comme base.page, sans toucher « Connecter »
    ctx = await b.new_context(locale="fr-FR", user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":w,"height":h}, device_scale_factor=2)
    await ctx.add_init_script(MOCK)
    if init: await ctx.add_init_script(init)
    if prefs: await ctx.add_init_script("if(!sessionStorage.getItem('__p')){sessionStorage.setItem('__p','1');localStorage.setItem('c5x.prefs', %s)}" % json.dumps(json.dumps(prefs)))
    pg = await ctx.new_page(); pg.errs=[]
    pg.on("pageerror", lambda e: pg.errs.append(str(e))); pg.on("console", lambda m: m.type=="error" and pg.errs.append(m.text))
    await pg.goto(URL, wait_until="commit"); await pg.wait_for_timeout(1500)
    return ctx, pg
def check(c,msg):
    global ok
    print(("OK  " if c else "FAIL")+" "+msg); ok=ok and c
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # 1. écran Connecter, XIAO absente
        ctx,pg=await page0(b,None,init="window.__probe={ok:false,why:'none'};window.__probeMs=1200;"); E=pg.evaluate
        await pg.wait_for_timeout(600)
        check(await E("!!document.getElementById('c5xLinkC') && document.getElementById('btnConnect').offsetParent!==null"),"choix USB / Bluetooth visible (écran Connecter)")
        await E("document.querySelector('#c5xLinkC [data-v=ble]').click()"); await pg.wait_for_timeout(300)
        t=await E("document.getElementById('c5xLinkPick').innerText")
        check("Recherche de la carte XIAO" in t,"recherche en cours affichée")
        await pg.screenshot(path="shots/probe_search.png")
        await E("document.querySelector('#c5xLinkC [data-v=ble]').click()")   # 2e appui pendant la recherche : ignoré
        await pg.wait_for_timeout(1400)
        t=await E("document.getElementById('c5xLinkPick').innerText")
        check("XIAO ESP32-S3 n'est pas disponible" in t,"refus expliqué : "+t.replace("\n"," | ")[:200])
        check(await E("__mocklog.includes('transport:ble')"),"mode Bluetooth sélectionné malgré l'absence de boîtier (sélection ≠ connexion)")
        check(await E("__mocklog.filter(x=>x==='bleprobe').length")==1,"une seule recherche")
        check(await E("document.querySelector('#c5xLinkC .on').dataset.v")=="ble","le bouton Bluetooth est bien sélectionné")
        check("Mode Bluetooth impossible" in t and "reste sélectionné" in t,"le message « Mode Bluetooth impossible » est conservé")
        check("bluetooth" in (await E("document.getElementById('btnConnect').textContent")).lower() and not await E("document.getElementById('btnConnect').disabled"),"bouton « Connecter le boîtier Bluetooth » présent, contrôle de connexion conservé")
        check(not await E("document.body.classList.contains('c5x-con')"),"aucun boîtier connecté : l'état de connexion reste distinct")
        await E("document.querySelector('.c5x-hhelp').open=true")
        vis=await E("(()=>{const v=id=>{const e=document.getElementById(id);return !!e&&!e.hidden&&e.offsetHeight>0};return [v('c5xStepsUsb'),v('c5xStepsBle')]})()")
        check(vis==[False,True],"« Comment brancher le récepteur ? » accessible sans connexion, avec les étapes Bluetooth "+str(vis))
        await E("document.querySelector('#c5xLinkC [data-v=usb]').click()"); await pg.wait_for_timeout(300)
        check(await E("document.querySelector('#c5xLinkC .on').dataset.v")=="usb" and not await E("!!document.querySelector('#c5xLinkPick .c5x-linkmsg')"),"retour en USB possible, message effacé")
        await pg.screenshot(path="shots/probe_refus.png")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()
        # 2. erreur Bluetooth (désactivé)
        ctx,pg=await page0(b,None,init="window.__probe={ok:false,why:'error',msg:'Bluetooth désactivé'};"); E=pg.evaluate
        await E("document.querySelector('#c5xLinkC [data-v=ble]').click()"); await pg.wait_for_timeout(800)
        t=await E("document.getElementById('c5xLinkPick').innerText")
        check("Bluetooth désactivé" in t and "Mode Bluetooth impossible" in t,"erreur Bluetooth expliquée")
        check(await E("__mocklog.includes('transport:ble')") and await E("document.querySelector('#c5xLinkC .on').dataset.v")=="ble","mode Bluetooth sélectionné malgré l'erreur")
        await ctx.close()
        # 3. XIAO présente : accepté
        ctx,pg=await page0(b,None,init=""); E=pg.evaluate
        await E("document.querySelector('#c5xLinkC [data-v=ble]').click()"); await pg.wait_for_timeout(800)
        check(await E("__mocklog.includes('transport:ble')"),"XIAO présente -> Bluetooth activé")
        check("Bluetooth" in await E("document.getElementById('btnConnect').textContent"),"bouton : Connecter le boîtier Bluetooth")
        check(not await E("!!document.querySelector('#c5xLinkPick .c5x-linkmsg')"),"pas de message d'erreur")
        await ctx.close()
        # 4. Réglages › Matériel, XIAO absente, en anglais
        ctx,pg=await page(b,{"uiLang":"en","voiceLang":"en"},init="window.__probe={ok:false,why:'none'};"); E=pg.evaluate
        await pg.wait_for_timeout(2500)
        await E("C5X.openSettings('hw')"); await pg.wait_for_timeout(1200)
        await E("document.querySelector('#c5xLink [data-v=ble]').click()"); await pg.wait_for_timeout(900)
        t=await E("document.getElementById('c5xLinkInfo').innerText")
        check("XIAO ESP32-S3 board isn't available" in t,"Réglages (en) : refus expliqué : "+t.replace("\n"," | ")[:160])
        check(await E("document.querySelector('#c5xLink .on').dataset.v")=="ble","Réglages : le bouton Bluetooth est sélectionné")
        check(await E("__mocklog.includes('transport:ble')"),"Réglages : mode Bluetooth activé sans boîtier connecté")
        await E("document.querySelector('#c5xLink [data-v=usb]').click()"); await pg.wait_for_timeout(300)
        check(await E("document.querySelector('#c5xLink .on').dataset.v")=="usb","Réglages : retour en USB possible")
        await E("document.getElementById('c5xLinkInfo').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(200)
        await pg.screenshot(path="shots/probe_hw_en.png")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()
        # 5. petits écrans, thèmes
        for th in ["neon","soleil","classique"]:
            ctx,pg=await page0(b,{"theme":th},w=320,h=640,init="window.__probe={ok:false,why:'none'};"); E=pg.evaluate
            await E("document.querySelector('#c5xLinkC [data-v=ble]').click()"); await pg.wait_for_timeout(800)
            ov=await E("document.documentElement.scrollWidth>innerWidth")
            if th=="neon": await E("document.getElementById('c5xLinkPick').scrollIntoView({block:'center'})"); await pg.screenshot(path="shots/probe_320_neon.png")
            check(not ov and not pg.errs,f"{th} 320px : overflow={ov} errs={pg.errs}")
            await ctx.close()
        await b.close()
    print("TOUT OK" if ok else "ÉCHECS")
asyncio.run(main())
