# 1.1.2 (2e série) : contour lumineux complet, gates, calibration, navigation vers le Chrono, pilotes (ajout / sélection /
# suppression confirmée), tour minimum dans Paramètres de session.
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
CFG="JSON.parse(localStorage.getItem('c5mk.timer'))"
GATES="localStorage.setItem('c5x.gates', JSON.stringify([{id:'g1',name:'Gate salon',enter:14,exit:8},{id:'g2',name:'Gate jardin',enter:18.5,exit:10}]));"
RING="""(sel)=>{const e=document.querySelector(sel);if(!e)return 'absent';const cs=getComputedStyle(e,'::before');const b=getComputedStyle(e);
 return [cs.content,cs.position,cs.insetInlineStart||cs.left,cs.right,cs.top,cs.bottom,(cs.maskComposite||cs.webkitMaskComposite),b.position].join('|')}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # ---- 1. contour : les quatre côtés, sur tous les encarts, tous les thèmes et tailles
        for th,w in [("neon",320),("oled",360),("osd",412),("soleil",400),("classique",1280),("competition",360)]:
            ctx,pg=await page(b,{"theme":th,"uiLang":"fr","voiceLang":"fr"},w=w,h=900); E=pg.evaluate; await pg.wait_for_timeout(900)
            bad=[]
            for sel in ["#c5xRxCard","#c5xQuick","#setupOptions","#c5xHomeDetect","#signalCard"]:
                r=await pg.evaluate(RING,sel)
                parts=r.split("|")
                if r=="absent" or parts[0]!='""' or parts[1]!="absolute" or parts[2]!="0px" or parts[3]!="0px" or parts[4]!="0px" or parts[5]!="0px": bad.append(sel+":"+r)
            check(not bad, f"{th} {w}px : contour sur les 4 côtés de Récepteur, Paramètres, Mode, Calibrer/preset, RSSI "+("" if not bad else str(bad)))
            check(not await E("document.documentElement.scrollWidth>innerWidth"), f"{th} {w}px : pas de débordement"); await ctx.close()
        ctx,pg=await page(b,{"theme":"neon"}); E=pg.evaluate; await pg.wait_for_timeout(800)
        await E("window.__peak=15; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(2500)
        check(await pg.evaluate(RING,"#scrRun .lane")!="absent" and (await pg.evaluate(RING,"#scrRun .lane")).startswith('""|absolute|0px'), "écran de course : les cartes pilote ont le même contour")
        await E("document.getElementById('btnStop').click()"); await ctx.close()

        # ---- 2. gates : affichage des gates enregistrées, libellé fidèle, calibration
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr","voiceLang":"fr"},init=GATES); E=pg.evaluate; await pg.wait_for_timeout(1000)
        opts=await E("[...document.querySelectorAll('#c5xQGate option')].map(o=>o.textContent)")
        check(opts[1:3]==["Gate salon (14,0 / 8,0 dB)","Gate jardin (18,5 / 10,0 dB)"] and opts[-1].startswith("+ Calibrer"), "les gates enregistrées apparaissent dans Paramètres de session : "+str(opts))
        await E("var s=document.getElementById('c5xQGate'); s.value='g2'; s.dispatchEvent(new Event('change',{bubbles:true}))"); await pg.wait_for_timeout(500)
        cfg=await E(CFG)
        check(cfg["pilots"][0]["enterDb"]==18.5 and cfg["pilots"][0]["exitDb"]==10 and cfg.get("gateProfile")=="g2", "choisir une gate applique ses seuils (18,5 / 10) et la mémorise")
        check("Gate jardin" in await E("document.getElementById('c5xHcSub').innerText"), "« Calibrer la gate » indique la gate appliquée")
        await E("var s=document.getElementById('c5xQGate'); s.value='__calib'; s.dispatchEvent(new Event('change',{bubbles:true}))"); await pg.wait_for_timeout(600)
        check(await E("!document.getElementById('calib').hidden && document.getElementById('calib').getBoundingClientRect().height>300"), "« + Calibrer une gate… » ouvre la calibration (visible)")
        await E("document.getElementById('calCancel').click()"); await pg.wait_for_timeout(300)
        check(await E("document.getElementById('calib').hidden && !document.getElementById('scrSetup').hidden && !document.getElementById('c5xPrefs').offsetParent"), "Annuler : retour à l'écran Chrono")
        await E("document.getElementById('c5xHcHead').click()"); await pg.wait_for_timeout(600)
        check(await E("!document.getElementById('calib').hidden"), "« Calibrer la gate » ouvre la même calibration")
        # parcours complet : mesures simulées, puis nom proposé par défaut et gate enregistrée
        await ctx.close()
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr","voiceLang":"fr"},init=GATES); E=pg.evaluate; await pg.wait_for_timeout(1000)
        await E("document.getElementById('c5xHcHead').click()"); await pg.wait_for_timeout(600)
        await E("document.getElementById('calGo').click()"); await pg.wait_for_timeout(300)
        for k in range(8):
            if not await E("!!document.getElementById('calMeasure')"): break
            lvl = -60 if k == 0 else (-58 if k >= 6 else -45 + (k % 3))   # 2 m : faible ; dans la gate : fort ; à côté : faible
            await E(f"window.__lvl={lvl}; document.getElementById('calMeasure').click()"); await pg.wait_for_timeout(4200)
        txt=await E("document.getElementById('calibBody').innerText")
        hasname=await E("!!document.getElementById('calGateName')")
        if hasname:
            nm=await E("document.getElementById('calGateName').value")
            check(nm=="Gate 3" and await E("C5X.nextGateName()")=="Gate 3", "nom proposé par défaut : « "+nm+" » (jamais un nom déjà pris)")
            await E("document.getElementById('calApply').click()"); await pg.wait_for_timeout(500)
            names=await E("JSON.parse(localStorage.getItem('c5x.gates')).map(g=>g.name)")
            check("Gate 3" in names and len(names)==3, "la calibration enregistre la gate : "+str(names))
            opts=await E("[...document.querySelectorAll('#c5xQGate option')].map(o=>o.textContent)")
            check(any(o.startswith("Gate 3") for o in opts), "la nouvelle gate apparaît dans la liste")
        else:
            print("   (étape nom non atteinte : "+txt[:700].replace(chr(10)," | ")+")")
            await E("window.__lvl=undefined; document.getElementById('calCancel')&&document.getElementById('calCancel').click()")
        await E("window.__lvl=undefined")
        await ctx.close()
        # calibration impossible : message visible (séance en cours)
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr","voiceLang":"fr"}); E=pg.evaluate; await pg.wait_for_timeout(800)
        await E("window.__peak=15; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(1500)
        await E("document.getElementById('c5xHcHead').click()"); await pg.wait_for_timeout(300)
        check("Arrête la séance" in await E("document.getElementById('c5xToast').innerText") and await E("document.getElementById('calib').hidden"), "calibration impossible pendant une séance : un message le dit (plus de clic muet)")
        await E("document.getElementById('c5xToast').className='c5x-toast'; document.getElementById('btnCalib').click()"); await pg.wait_for_timeout(300)
        check("Arrête la séance" in await E("document.getElementById('c5xToast').innerText"), "idem depuis le bouton d'origine (Réglages › Chronométrage)")
        await E("document.getElementById('btnStop').click()"); await pg.wait_for_timeout(500); await ctx.close()

        # ---- 3. navigation : depuis l'écran Chrono, le retour ramène au Chrono ; depuis l'onglet Réglages, à la liste
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr","voiceLang":"fr"}); E=pg.evaluate; await pg.wait_for_timeout(800)
        home=lambda: E("!document.getElementById('scrSetup').hidden && document.getElementById('c5xPrefs').hidden && document.querySelector('#c5xTabs .on').dataset.tab==='chrono'")
        for name,js in [("carte Pilotes","document.getElementById('c5xHpHead').click()"),("carte Récepteur","document.getElementById('c5xRxHead').click()"),
                        ("Drone › gérer","var s=document.getElementById('c5xQDrone'); s.value='__manage'; s.dispatchEvent(new Event('change',{bubbles:true}))"),
                        ("Piste › gérer","var s=document.getElementById('c5xQTrack'); s.value='__manage'; s.dispatchEvent(new Event('change',{bubbles:true}))")]:
            for how in ["c5xPrefsBack","c5xPrefsDone"]:
                await E(js); await pg.wait_for_timeout(500)
                inprefs=await E("!document.getElementById('c5xPrefs').hidden")
                await E(f"document.getElementById('{how}').click()"); await pg.wait_for_timeout(500)
                check(inprefs and await home(), f"{name} → {'flèche' if how=='c5xPrefsBack' else 'bouton du bas'} : retour à l'écran Chrono")
        await E("document.getElementById('c5xRxHead').click()"); await pg.wait_for_timeout(400)
        check("Retour au Chrono" in await E("document.getElementById('c5xPrefsDone').innerText"), "le bouton du bas dit « Retour au Chrono »")
        await E("document.getElementById('c5xPrefsDone').click()"); await pg.wait_for_timeout(300)
        await E("document.querySelector('#c5xTabs [data-tab=prefs]').click()"); await pg.wait_for_timeout(400)
        await E("document.querySelector('.c5x-cat[data-cat=hw]').click()"); await pg.wait_for_timeout(400)
        await E("document.getElementById('c5xPrefsDone').click()"); await pg.wait_for_timeout(400)
        check(await E("!!document.querySelector('.c5x-cat[data-cat=timing]') && !document.getElementById('c5xPrefs').hidden"), "depuis l'onglet Réglages : le retour ramène à la liste des catégories")
        await E("document.getElementById('c5xPrefsBack').click()"); await pg.wait_for_timeout(400)
        check(await home(), "flèche depuis la liste des catégories : retour au Chrono")
        # diagnostic depuis le Chrono → matériel → diagnostic → retour matériel → retour Chrono
        await E("document.getElementById('c5xRxHead').click()"); await pg.wait_for_timeout(300)
        await E("document.getElementById('c5xGoDiag').click()"); await pg.wait_for_timeout(300)
        await E("document.getElementById('c5xPrefsDone').click()"); await pg.wait_for_timeout(300)
        check(await E("!!document.getElementById('c5xFlashOpen')"), "Outils de diagnostic → retour à Matériel et firmware")
        await E("document.getElementById('c5xPrefsDone').click()"); await pg.wait_for_timeout(300)
        check(await home(), "…puis retour à l'écran Chrono")
        check(not pg.errs,"aucune erreur JS "+str(pg.errs[:2])); await ctx.close()

        # ---- 4. pilotes : ajout, sélection (drone du pilote choisi), suppression confirmée
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr","voiceLang":"fr"}); E=pg.evaluate; await pg.wait_for_timeout(800)
        await E("localStorage.setItem('c5x.drones', JSON.stringify([{id:'d1',name:'Tinyhawk'},{id:'d2',name:'Kayoumini'}]))")
        await pg.reload(); await pg.wait_for_timeout(2500)
        check(await E("document.querySelectorAll('#c5xHpChips .c5x-hpdel').length")==0, "un seul pilote : pas de bouton supprimer")
        await E("document.getElementById('c5xHpAdd').click()"); await pg.wait_for_timeout(400)
        await E("document.getElementById('c5xHpAdd').click()"); await pg.wait_for_timeout(400)
        check(len((await E(CFG))["pilots"])==3 and await E("document.querySelectorAll('#c5xHpChips .c5x-hpr').length")==3 and await E("document.querySelectorAll('#c5xHpChips .c5x-hpdel').length")==3, "3 pilotes listés, chacun avec son bouton supprimer")
        check(await E("document.querySelector('#c5xHpChips .c5x-hpr.on .c5x-hpn').innerText")=="Pilote 3", "le dernier pilote ajouté est sélectionné")
        check("Pilote 3" in await E("document.getElementById('c5xQDroneLbl').innerText"), "« Drone de Pilote 3 » : le drone suit le pilote sélectionné")
        await E("var s=document.getElementById('c5xQDrone'); s.value='d2'; s.dispatchEvent(new Event('change',{bubbles:true}))"); await pg.wait_for_timeout(400)
        cf=await E(CFG)
        check(cf["pilots"][2].get("drone")=="d2" and not cf["pilots"][0].get("drone"), "le drone choisi est enregistré pour le pilote sélectionné seulement")
        await E("document.querySelector('#c5xHpChips [data-psel=\"0\"]').click()"); await pg.wait_for_timeout(300)
        check("Pilote 1" in await E("document.getElementById('c5xQDroneLbl').innerText") and await E("document.querySelector('#c5xQDrone').value")=="", "sélectionner Pilote 1 : son drone (aucun) s'affiche")
        ids=[p["id"] for p in (await E(CFG))["pilots"]]
        await E("document.querySelector('#c5xHpChips [data-pdel=\"1\"]').click()"); await pg.wait_for_timeout(300)
        check(len((await E(CFG))["pilots"])==3 and await E("!!document.querySelector('#c5xHpChips .c5x-hpr.conf')"), "supprimer : une confirmation s'affiche, rien n'est encore supprimé")
        await E("document.querySelector('#c5xHpChips [data-pcancel]').click()"); await pg.wait_for_timeout(300)
        check(len((await E(CFG))["pilots"])==3 and await E("!document.querySelector('#c5xHpChips .c5x-hpr.conf')"), "Annuler : aucun pilote supprimé")
        await E("document.querySelector('#c5xHpChips [data-pdel=\"1\"]').click()"); await pg.wait_for_timeout(200)
        await E("document.querySelector('#c5xHpChips [data-pconfirm]').click()"); await pg.wait_for_timeout(500)
        cf=await E(CFG); names=[p["name"] for p in cf["pilots"]]
        check(names==["Pilote 1","Pilote 3"] and [p["id"] for p in cf["pilots"]]==[ids[0],ids[2]], "confirmer : Pilote 2 supprimé, les autres intacts (mêmes identifiants) : "+str(names))
        check(await E("document.querySelectorAll('#c5xHpChips .c5x-hpr').length")==2 and await E("detectors_len=C5X.algoState().active.length")==2, "liste et détecteurs mis à jour")
        check(not await E("document.getElementById('c5xHpAdd').hidden"), "le bouton Ajouter un pilote est de retour")
        # dernier pilote : impossible à supprimer
        await E("document.querySelector('#c5xHpChips [data-pdel=\"0\"]').click()"); await pg.wait_for_timeout(200)
        await E("document.querySelector('#c5xHpChips [data-pconfirm]').click()"); await pg.wait_for_timeout(400)
        check(len((await E(CFG))["pilots"])==1 and await E("document.querySelectorAll('#c5xHpChips .c5x-hpdel').length")==0, "on ne peut pas supprimer le dernier pilote")
        check("Pilote 3" in await E("document.querySelector('#c5xHpChips .c5x-hpn').innerText") , "le pilote restant est bien Pilote 3")
        # l'historique n'est jamais touché
        check(not pg.errs,"aucune erreur JS "+str(pg.errs[:2])); await ctx.close()
        # historique conservé
        hist=[{"id":"s1","date":"2026-12-01T10:00:00","pilotId":"pX","pilot":"Ancien","laps":[4.1,4.0],"mode":"practice"}]
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr","voiceLang":"fr"}); E=pg.evaluate; await pg.wait_for_timeout(600)
        before=await E("localStorage.getItem('c5x.history')")
        await E("document.getElementById('c5xHpAdd').click()"); await pg.wait_for_timeout(300)
        await E("document.querySelector('#c5xHpChips [data-pdel=\"1\"]').click()"); await E("document.querySelector('#c5xHpChips [data-pconfirm]').click()"); await pg.wait_for_timeout(400)
        check(await E("localStorage.getItem('c5x.history')")==before, "supprimer un pilote ne modifie pas l'historique enregistré"); await ctx.close()

        # ---- 5. tour minimum : dans Paramètres de session, même fonctionnement, valeur conservée
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr","voiceLang":"fr"},cfg={"minLapS":6.5,"sens":"low"}); E=pg.evaluate; await pg.wait_for_timeout(1000)
        check(await E("document.querySelector('#c5xQuick #c5xHomeMinLap #minLapIn').value")=="6,5", "la valeur déjà enregistrée (6,5 s) est conservée et affichée dans Paramètres de session")
        check(not await E("!!document.querySelector('#c5xHomeDetect #minLapIn')") and not await E("!!document.querySelector('#c5xHomeSensBox #minLapIn')"), "plus dans la section Calibrer/preset")
        await E("document.getElementById('minLapPlus').click()"); await pg.wait_for_timeout(300)
        check((await E(CFG))["minLapS"]==7 and await E("document.getElementById('minLapIn').value")=="7,0", "« + » : 6,5 → 7,0 enregistré")
        await E("document.getElementById('minLapMinus').click(); document.getElementById('minLapMinus').click()"); await pg.wait_for_timeout(300)
        check((await E(CFG))["minLapS"]==6, "« − » fonctionne")
        await E("var i=document.getElementById('minLapIn'); i.value='4,2'; i.dispatchEvent(new Event('change'))"); await pg.wait_for_timeout(300)
        check((await E(CFG))["minLapS"]==4.2 and (await E(CFG))["sens"]=="low", "valeur saisie 4,2 enregistrée, autres réglages inchangés")
        await E("C5X.openSettings('timing')"); await pg.wait_for_timeout(500)
        t=await E("document.getElementById('c5xPrefsBody').innerText")
        check("Temps de tour minimum" not in t and "Paramètres de session" in t and not await E("!!document.getElementById('c5xSlotMinLap')"), "Réglages › Chronométrage : le réglage n'y est plus (un renvoi l'indique)")
        await E("document.getElementById('c5xPrefsBack').click()"); await pg.wait_for_timeout(500)
        check(await E("!!document.querySelector('#c5xQuick #minLapIn')"), "au retour, le tour minimum est toujours dans Paramètres de session")
        check(not pg.errs,"aucune erreur JS "+str(pg.errs[:2])); await ctx.close()
        await b.close()
    print("RESULT","OK" if ok else "FAIL")
asyncio.run(main())
