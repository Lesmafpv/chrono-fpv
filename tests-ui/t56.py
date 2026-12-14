# 1.1.1 : accueil compact (concept « C — Compact »). Vérifie que chaque commande de l'accueil actionne
# bien la fonction d'origine (valeurs lues dans la configuration enregistrée du chrono), l'état réel du
# récepteur, le thème Compétition, la couleur perso / secondaire et la conservation des préférences.
import asyncio, json
from base import *
ok=True
def check(c,msg):
    global ok
    print(("OK  " if c else "FAIL")+" "+msg); ok=ok and c
async def page0(b, prefs=None, w=400, h=860, init=None, keep=None):
    ctx = await b.new_context(user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":w,"height":h}, device_scale_factor=2)
    await ctx.add_init_script(MOCK)
    if init: await ctx.add_init_script(init)
    if prefs is not None: await ctx.add_init_script("if(!sessionStorage.getItem('__p')){sessionStorage.setItem('__p','1');localStorage.setItem('c5x.prefs', %s)}" % json.dumps(json.dumps(prefs)))
    pg = await ctx.new_page(); pg.errs=[]
    pg.on("pageerror", lambda e: pg.errs.append(str(e))); pg.on("console", lambda m: m.type=="error" and pg.errs.append(m.text))
    await pg.goto("http://127.0.0.1:8766/timer.html", wait_until="commit"); await pg.wait_for_timeout(1800)
    return ctx, pg
CFG="JSON.parse(localStorage.getItem('c5mk.timer')||'{}')"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # ---- 1. sans récepteur (nouvelle installation)
        ctx,pg=await page0(b); E=pg.evaluate
        check(await E("!document.getElementById('scrSetup').hidden && document.getElementById('scrConnect').offsetParent===null"),"accueil affiché sans récepteur, ancien écran Connecter masqué")
        t=await E("document.getElementById('c5xRxCard').innerText")
        check("Non connecté" in t and "Connecté\n" not in t,"carte récepteur : Non connecté")
        check(await E("document.getElementById('btnConnect').offsetParent!==null && !!document.querySelector('#c5xRxCard #c5xLinkC')"),"bouton Connecter + choix USB / Bluetooth dans la carte")
        check(await E("document.documentElement.dataset.theme")=="competition","nouvelle installation : thème Compétition")
        await E("document.getElementById('btnStart').click()"); await pg.wait_for_timeout(400)
        check(await E("document.getElementById('scrRun').hidden && document.getElementById('c5xRxCard').classList.contains('c5x-hflash')"),"Démarrer sans récepteur : pas de session, la carte récepteur est montrée")
        await E("document.getElementById('c5xHcHead').click()"); await pg.wait_for_timeout(300)
        check(await E("document.getElementById('calib').hidden"),"calibration sans récepteur : refusée (récepteur requis)")
        await pg.screenshot(path="shots/h56_off.png")
        # connexion depuis la carte
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(1800)
        t=await E("document.getElementById('c5xRxState').innerText")
        check(t.strip()=="Connecté","après connexion : Connecté ("+t.strip()+")")
        check(await E("document.getElementById('c5xRxConnect').offsetParent===null"),"bouton Connecter masqué une fois connecté")
        sub=await E("document.getElementById('c5xRxSub').innerText")
        check("réception en cours" in sub,"réception réelle détectée : "+sub)
        chips=await E("document.getElementById('c5xRxBody').innerText")
        check("Firmware 1.2.3" in chips,"firmware affiché : "+chips.replace("\n"," | "))
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()

        # ---- 2. commandes de l'accueil, récepteur connecté
        ctx,pg=await page(b,{"theme":"competition"}); E=pg.evaluate
        await pg.wait_for_timeout(800)
        n0=await E("document.querySelectorAll('#c5xHpChips .c5x-hchip').length")
        await E("document.getElementById('c5xHpAdd').click()"); await pg.wait_for_timeout(300)
        n1=await E("document.querySelectorAll('#c5xHpChips .c5x-hchip').length")
        check(n1==n0+1 and await E(CFG+".pilots.length")==n0+1,f"ajouter un pilote : {n0} -> {n1}")
        for _ in range(4): await E("document.getElementById('c5xHpAdd').click()"); await pg.wait_for_timeout(150)
        check(await E(CFG+".pilots.length")==4 and await E("document.getElementById('c5xHpAdd').hidden"),"4 pilotes max : bouton Ajouter masqué")
        await E("document.getElementById('c5xHpHead').click()"); await pg.wait_for_timeout(400)
        check(await E("!document.getElementById('c5xPrefs').hidden && !!document.querySelector('#c5xSlotPilots #setupPilots')"),"carte Pilotes -> gestion des pilotes (Réglages)")
        await E("C5X.back(); C5X.back()"); await pg.wait_for_timeout(400)
        check(await E("!!document.querySelector('#c5xHomeSens #segSens') && !!document.querySelector('#c5xHomeMinLap #minLapIn')"),"retour à l'accueil : sensibilité et tour min revenus")
        # mode / format
        sel=lambda v: f"document.querySelector('#c5xHmSess [data-v={v}]').click()"
        await E(sel("practice")); await pg.wait_for_timeout(200)
        check(await E(CFG+".mode")=="practice" and await E("document.getElementById('c5xHmFmtBox').hidden"),"Entraînement : format masqué")
        await E(sel("race")); await pg.wait_for_timeout(200)
        check(await E(CFG+".mode")=="race" and not await E("document.getElementById('c5xHmFmtBox').hidden"),"Course : premier format (Premier à N tours)")
        check(await E("!document.getElementById('lapsBox').hidden && document.getElementById('timeBox').hidden"),"Premier à N tours : réglage des tours")
        l0=await E(CFG+".laps"); await E("document.getElementById('lapsPlus').click()"); await pg.wait_for_timeout(150)
        check(await E(CFG+".laps")==l0+1 and await E("document.getElementById('lapsOut').textContent")==str(l0+1),f"tours + : {l0} -> {l0+1}")
        for v,lab in [("timed","Max de tours"),("bestlap","Meilleur tour"),("consec3","3 consécutifs")]:
            await E(f"document.querySelector('#c5xHmFmt [data-v={v}]').click()"); await pg.wait_for_timeout(150)
            check(await E(CFG+".mode")==v and await E(f"document.querySelector('#c5xHmFmt .on').dataset.v")==v and await E("!document.getElementById('timeBox').hidden && document.getElementById('lapsBox').hidden"),f"format {lab} : mode {v}, durée affichée")
        t0=await E(CFG+".timeMin ?? 3"); await E("document.getElementById('timePlus').click()"); await pg.wait_for_timeout(150)
        check(await E(CFG+".timeMin")==t0+1,f"durée + : {t0} -> {t0+1}")
        await E(sel("practice")); await pg.wait_for_timeout(150); await E(sel("race")); await pg.wait_for_timeout(150)
        check(await E(CFG+".mode")=="consec3","Course : revient au dernier format choisi")
        check(await E("[...document.querySelectorAll('#segMode button')].length")==5,"les 5 modes d'origine sont toujours là")
        # sensibilité, tour minimum, voix
        await E("document.querySelector('#c5xHomeSens [data-v=low]').click()"); await pg.wait_for_timeout(150)
        check(await E(CFG+".sens")=="low","sensibilité Basse -> enregistrée")
        m0=await E(CFG+".minLapS ?? 3"); await E("document.getElementById('minLapPlus').click()"); await pg.wait_for_timeout(150)
        check(await E(CFG+".minLapS")>m0,f"tour minimum + : {m0} -> {await E(CFG+'.minLapS')}")
        await E("document.getElementById('chkVoice').click()"); await pg.wait_for_timeout(150)
        check(await E(CFG+".voice")==False,"voix coupée depuis l'accueil")
        await E("document.getElementById('chkVoice').click()"); await pg.wait_for_timeout(100)
        sub=await E("document.getElementById('c5xHcSub').innerText")
        check("Basse" in sub and "16,0" in sub,"carte calibration : état réel (préréglage Basse 16/8) : "+sub)
        await E("document.getElementById('c5xHcHead').click()"); await pg.wait_for_timeout(400)
        check(await E("!document.getElementById('calib').hidden"),"carte calibration -> assistant de calibration")
        await E("document.getElementById('calCancel').click()"); await pg.wait_for_timeout(300)
        await pg.screenshot(path="shots/h56_on.png")
        # démarrer
        await E(sel("practice")); await pg.wait_for_timeout(150)
        await E("document.getElementById('btnStart').click()"); await pg.wait_for_timeout(800)
        check(await E("!document.getElementById('scrRun').hidden"),"Démarrer (connecté) : la session commence")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()

        # ---- 3. couleurs : accent perso et secondaire, dans les 6 thèmes
        for th in ["competition","neon","oled","osd","soleil","classique"]:
            res=[]
            for acc in [None,"#ff2d95"]:
                pr={"theme":th} if not acc else {"theme":th,"accent":"perso","customAccent":acc}
                ctx,pg=await page(b,pr); E=pg.evaluate
                await pg.wait_for_timeout(500)
                res.append(await E("(()=>{const cs=getComputedStyle(document.documentElement); const on=document.querySelector('#c5xHmSess .on'); return {a:cs.getPropertyValue('--accent').trim(), a2:cs.getPropertyValue('--accent-2').trim(), on:getComputedStyle(on).backgroundImage+getComputedStyle(on).backgroundColor, ring:getComputedStyle(document.querySelector('#c5xRxCard .c5x-hring')).color}})()"))
                errs=pg.errs; await ctx.close()
            a,bb=res
            check(bb["a"].lower()=="#ff2d95" and a["on"]!=bb["on"] and a["a2"]!=bb["a2"] and a["ring"]!=bb["ring"] and not errs,f"{th} : la couleur perso change accent, secondaire, boutons actifs et icônes ({a['a2']} -> {bb['a2']})")
        # ---- 4. préférences des anciennes versions
        ctx,pg=await page0(b,{"theme":"neon","accent":"cyan"}); E=pg.evaluate
        check(await E("document.documentElement.dataset.theme")=="neon" and await E("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()")=="#46d9ff","ancien utilisateur Néon + cyan : gardé")
        await ctx.close()
        ctx,pg=await page0(b,{"voiceLang":"fr"}); E=pg.evaluate
        check(await E("document.documentElement.dataset.theme")=="neon","préférences existantes sans thème : Néon (ancien défaut), pas de changement imposé")
        await ctx.close()
        ctx,pg=await page0(b,{"theme":"sombre"}); E=pg.evaluate
        check(await E("document.documentElement.dataset.theme")=="classique","migration des très anciens thèmes conservée (sombre -> classique)")
        # persistance après « fermeture » (rechargement)
        await E("C5X.openSettings('display')"); await pg.wait_for_timeout(300)
        await E("document.querySelector('#c5xTheme [data-v=competition]').click()"); await pg.wait_for_timeout(200)
        await pg.reload(); await pg.wait_for_timeout(1500)
        check(await E("document.documentElement.dataset.theme")=="competition","thème choisi gardé après rechargement")
        await ctx.close()
        # ---- 5. anglais, petits écrans
        for w,h in [(320,640),(360,780),(412,915)]:
            ctx,pg=await page(b,{"uiLang":"en","voiceLang":"en"},w=w,h=h); E=pg.evaluate
            await pg.wait_for_timeout(500)
            t=await E("document.getElementById('scrSetup').innerText")
            ov=await E("document.documentElement.scrollWidth>innerWidth")
            small=await E("[...document.querySelectorAll('#scrSetup button')].filter(x=>x.offsetParent&&x.getBoundingClientRect().height<40).map(x=>x.id||x.textContent.trim().slice(0,12))")
            check("Session mode" in t and "Pilots" in t and "Calibrate the gate" in t and not ov and not small and not pg.errs,f"anglais {w}px : textes, overflow={ov}, petits boutons={small}, errs={pg.errs}")
            if w==360: await pg.screenshot(path="shots/h56_en_360.png", full_page=True)
            await ctx.close()
        await b.close()
    print("TOUT OK" if ok else "ÉCHECS")
asyncio.run(main())
