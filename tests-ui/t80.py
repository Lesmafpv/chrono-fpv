# 1.1.2 (3e série) : renommer un emplacement pilote, ajout depuis une fiche, aide de branchement USB / Bluetooth,
# doublon « Outils de diagnostic », libellé « Temps de tour minimum », suppression de fiche, Pistes dans « Pilotes et drones »,
# clé API (interface seule), niveau de réception cliquable vers le choix de l'antenne.
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
CFG="JSON.parse(localStorage.getItem('c5mk.timer'))"
REG="JSON.parse(localStorage.getItem('c5x.pilots')||'[]')"
HIST="JSON.parse(localStorage.getItem('c5x.history')||'[]')"
def S(i, pid, name, laps):
    return {"id":"s%d"%i,"date":1765000000000+i*1000,"schema":2,"mode":"practice","status":"completed","pilots":[{"pid":pid,"name":name,"laps":laps}]}
HISTORY=[S(1,"pMarc","Marc",[9.1,8.7,8.9]),S(2,"pMarc","Marc",[8.6,8.8]),S(3,"pLeo","Léo",[10.2,9.9])]
REGISTRY=[{"id":"pMarc","name":"Marc"},{"id":"pLeo","name":"Léo"},{"id":"pVide","name":"Sans session"}]
SEED="if(!sessionStorage.getItem('seed')){sessionStorage.setItem('seed','1');localStorage.setItem('c5x.schema','2');localStorage.setItem('c5x.history',%s);localStorage.setItem('c5x.pilots',%s)}" % (json.dumps(json.dumps(HISTORY)),json.dumps(json.dumps(REGISTRY)))
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr","voiceLang":"fr"},400,900,None,SEED); E=pg.evaluate; await pg.wait_for_timeout(1500)
        cfg0=await E(CFG)
        pid1=cfg0["pilots"][0]["id"]

        # ---- 1-3. emplacements pilotes
        await E("document.getElementById('c5xHpAdd').click()"); await pg.wait_for_timeout(400)
        check(await E("!!document.querySelector('#c5xHpPick .c5x-hpick')"), "Ajouter un pilote : le choix apparaît quand des fiches libres existent")
        t=await E("document.getElementById('c5xHpPick').innerText")
        check("Marc" in t and "Léo" in t and "Sans session" in t and "Nouveau pilote : Pilote 2" in t, "le choix propose les fiches enregistrées et un nom générique ("+t.replace("\n"," | ")[:110]+")")
        check("2 sessions" in t and "0 session" in t, "le nombre de sessions de chaque fiche est affiché")
        await E("document.querySelector('[data-pfiche=pMarc]').click()"); await pg.wait_for_timeout(500)
        c=await E(CFG)
        check(len(c["pilots"])==2 and c["pilots"][1]["id"]=="pMarc" and c["pilots"][1]["name"]=="Marc", "fiche choisie : pilote 2 = Marc, avec l'identifiant de sa fiche")
        check(c["pilots"][0]["id"]==pid1, "Pilote 1 reste le premier de la liste, même identifiant")
        check(c["pilots"][1]["mhz"]!=c["pilots"][0]["mhz"], "canal libre attribué au nouveau pilote")
        await E("document.getElementById('c5xHpAdd').click()"); await pg.wait_for_timeout(300)
        t=await E("document.getElementById('c5xHpPick').innerText")
        check("Marc" not in t and "Léo" in t, "une fiche déjà sur la séance n'est plus proposée (pas de doublon)")
        check(not await E("(()=>{const r=window.C5X.hooksRef?C5X.hooksRef():null;return r&&r.addPilot?r.addPilot({id:'pMarc',name:'Marc'}):false})()"), "l'ajout direct de la même fiche est refusé")
        await E("document.querySelector('[data-pnew]').click()"); await pg.wait_for_timeout(500)
        c=await E(CFG)
        check(len(c["pilots"])==3 and c["pilots"][2]["name"]=="Pilote 3" and c["pilots"][2]["id"] not in ("pMarc","pLeo"), "nom générique « Pilote 3 » avec un nouvel identifiant")
        check([q["name"] for q in c["pilots"]]==["Pilote 1","Marc","Pilote 3"], "ordre conservé : Pilote 1, Marc, Pilote 3")

        # renommer : emplacement générique
        await E("document.querySelector('[data-psel=\"0\"]').click()"); await pg.wait_for_timeout(300)
        await E("document.querySelector('[data-psel=\"2\"]').click()"); await pg.wait_for_timeout(300)
        check(not await E("!!document.getElementById('c5xHpEdit')"), "un premier toucher sur un autre emplacement le sélectionne seulement")
        await E("document.querySelector('[data-psel=\"2\"]').click()"); await pg.wait_for_timeout(300)
        check(await E("!!document.getElementById('c5xHpEdit')"), "toucher le pilote sélectionné ouvre le champ de nom")
        await E("document.getElementById('c5xHpEdit').value='Zoé'"); await pg.wait_for_timeout(1500)   # la mise à jour périodique ne doit pas effacer la saisie
        check(await E("document.getElementById('c5xHpEdit') && document.getElementById('c5xHpEdit').value")=="Zoé", "la saisie résiste à la mise à jour périodique de l'écran")
        await E("document.querySelector('[data-pok]').click()"); await pg.wait_for_timeout(500)
        c=await E(CFG); idz=c["pilots"][2]["id"]
        check(c["pilots"][2]["name"]=="Zoé" and idz not in ("pMarc","pLeo"), "renommé : nom changé, identifiant inchangé")
        check(any(r["id"]==idz and r["name"]=="Zoé" for r in await E(REG)), "la fiche du pilote suit (même identifiant, nouveau nom)")
        # renommer : pilote venu d'une fiche
        await E("document.querySelector('[data-pedit=\"1\"]').click()"); await pg.wait_for_timeout(300)
        await E("document.getElementById('c5xHpEdit').value='Marc B'"); await E("document.querySelector('[data-pok]').click()"); await pg.wait_for_timeout(500)
        c=await E(CFG)
        check(c["pilots"][1]["id"]=="pMarc" and c["pilots"][1]["name"]=="Marc B", "pilote d'une fiche renommé : toujours rattaché à sa fiche pMarc")
        h=await E(HIST)
        check(all(s["pilots"][0]["pid"]==("pMarc" if s["id"] in ("s1","s2") else "pLeo") for s in h) and len(h)==3, "l'historique est intact après les renommages")
        # doublon de nom, vide, annuler
        await E("document.querySelector('[data-pedit=\"0\"]').click()"); await pg.wait_for_timeout(300)
        await E("document.getElementById('c5xHpEdit').value='zoé'"); await E("document.querySelector('[data-pok]').click()"); await pg.wait_for_timeout(300)
        check((await E(CFG))["pilots"][0]["name"]=="Pilote 1" and await E("!!document.getElementById('c5xHpEdit')"), "un nom déjà pris par un autre emplacement est refusé")
        await E("document.getElementById('c5xHpEdit').value='   '"); await E("document.querySelector('[data-pok]').click()"); await pg.wait_for_timeout(300)
        check((await E(CFG))["pilots"][0]["name"]=="Pilote 1", "un nom vide est refusé")
        await E("document.querySelector('[data-pedcancel]').click()"); await pg.wait_for_timeout(300)
        check(not await E("!!document.getElementById('c5xHpEdit')") and (await E(CFG))["pilots"][0]["name"]=="Pilote 1", "Annuler ferme sans rien changer")
        await E("document.querySelector('[data-pedit=\"0\"]').click()"); await pg.wait_for_timeout(300)
        await E("document.getElementById('c5xHpEdit').value='Mathieu'"); await E("document.getElementById('c5xHpEdit').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))"); await pg.wait_for_timeout(400)
        c=await E(CFG)
        check(c["pilots"][0]["name"]=="Mathieu" and c["pilots"][0]["id"]==pid1, "Entrée valide ; le Pilote 1 garde son identifiant")
        await pg.reload(); await pg.wait_for_timeout(2500)
        c=await E(CFG)
        check([q["name"] for q in c["pilots"]]==["Mathieu","Marc B","Zoé"] and c["pilots"][1]["id"]=="pMarc", "rechargement : noms, ordre et identifiants conservés")

        # ---- 4. libellé du tour minimum
        t=await E("document.querySelector('#c5xHomeMinRow .c5x-hlbl').innerText")
        check("Temps de tour minimum (s)" in t and "Tour minimum" not in t.replace("Temps de tour minimum",""), "libellé « Temps de tour minimum (s) » dans Mode de session ("+t+")")
        check(await E("document.getElementById('c5xHomeMode').contains(document.getElementById('minLapIn'))") and (await E(CFG))["minLapS"]==cfg0["minLapS"], "même champ, même valeur enregistrée")
        check(not pg.errs, "aucune erreur JS "+str(pg.errs[:2])); await ctx.close()

        # ---- 5. suppression de fiches
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr","voiceLang":"fr"},400,900,None,SEED); E=pg.evaluate; await pg.wait_for_timeout(1500)
        await E("C5X.openSettings('pilots')"); await pg.wait_for_timeout(500)
        check(await E("document.querySelectorAll('#c5xRegBox [data-regdel]').length")==3, "une action de suppression par fiche non utilisée au chrono")
        # fiche du pilote 1 (au chrono) : pas de suppression
        await E("C5X.back && C5X.back()"); await pg.wait_for_timeout(200)
        await E("document.getElementById('c5xHpAdd').click()"); await pg.wait_for_timeout(300)
        await E("document.querySelector('[data-pfiche=pLeo]').click()"); await pg.wait_for_timeout(500)
        await E("C5X.openSettings('pilots')"); await pg.wait_for_timeout(500)
        check(await E("document.querySelectorAll('#c5xRegBox [data-regdel]').length")==2 and not await E("!!document.querySelector('#c5xRegBox [data-regdel=pLeo]')"), "une fiche « au chrono » (Léo) n'a pas d'action de suppression")
        await E("document.querySelector('#c5xRegBox [data-regdel=pMarc]').click()"); await pg.wait_for_timeout(300)
        t=await E("document.querySelector('.c5x-regconf').innerText")
        check("Marc" in t and "2 sessions" in t, "confirmation avec le nombre de sessions conservées ("+t.replace("\n"," ")[:90]+")")
        await E("document.querySelector('[data-regdelno]').click()"); await pg.wait_for_timeout(300)
        check(len(await E(REG))==4 and not await E("!!document.querySelector('.c5x-regconf')"), "Annuler : rien n'est supprimé")
        await E("document.querySelector('#c5xRegBox [data-regdel=pMarc]').click()"); await pg.wait_for_timeout(200)
        await E("document.querySelector('[data-regdelyes=pMarc]').click()"); await pg.wait_for_timeout(500)
        reg=await E(REG)
        check(not any(r["id"]=="pMarc" for r in reg) and any(r["id"]=="pLeo" for r in reg), "confirmé : la fiche disparaît de la liste enregistrée, les autres restent")
        check(not await E("!!document.querySelector('#c5xRegBox [data-regdel=pMarc]')"), "la liste est mise à jour immédiatement")
        h=await E(HIST)
        check(len(h)==3 and sum(1 for s in h if s["pilots"][0]["pid"]=="pMarc")==2 and h[0]["pilots"][0]["laps"]==[9.1,8.7,8.9], "les 3 sessions et leurs temps sont intacts")
        # l'historique affiche encore le nom
        await E("C5X.back && C5X.back()"); await pg.wait_for_timeout(200)
        await E("document.querySelector('#c5xTabs [data-tab=hist]').click()"); await pg.wait_for_timeout(800)
        t=await E("document.body.innerText")
        check("Marc" in t and "?" not in await E("[...document.querySelectorAll('#hfPid option')].map(o=>o.textContent).join('|')"), "l'historique affiche toujours « Marc » (pas de « ? »)")
        await E("C5X.openSettings('pilots')"); await pg.wait_for_timeout(500)
        await E("document.querySelector('#c5xRegBox [data-regdel=pVide]').click()"); await pg.wait_for_timeout(200)
        check("Aucune session" in await E("document.querySelector('.c5x-regconf').innerText"), "fiche sans session : confirmation adaptée")
        await E("document.querySelector('[data-regdelyes=pVide]').click()"); await pg.wait_for_timeout(400)
        check(not any(r["id"]=="pVide" for r in await E(REG)) and len(await E(HIST))==3, "fiche sans session supprimée")

        # ---- 6. Pistes uniquement dans Pilotes et drones
        await E("C5X.openSettings('timing')"); await pg.wait_for_timeout(500)
        check(not await E("!!document.getElementById('c5xTracks') || !!document.getElementById('c5xTrackName')"), "Chronométrage : plus de rubrique Pistes")
        check("Pistes" not in await E("document.getElementById('c5xPrefsBody').innerText"), "Chronométrage : le mot « Pistes » n'y figure plus")
        await E("C5X.back && C5X.back()"); await pg.wait_for_timeout(200)
        await E("C5X.openSettings('pilots')"); await pg.wait_for_timeout(500)
        check(await E("document.querySelectorAll('#c5xPrefsBody #c5xTracks').length")==1 and await E("document.querySelectorAll('[id=c5xTracks]').length")==1, "Pilotes et drones : une seule rubrique Pistes")
        t=await E("document.getElementById('c5xTracks').innerText")
        check("Gère ici les pistes disponibles" in t and "choisis celle qui est utilisée" in t, "descriptif adapté à son nouvel emplacement")
        await E("document.getElementById('c5xTrackName').value='Salon'"); await E("document.getElementById('c5xTrackAdd').click()"); await pg.wait_for_timeout(400)
        await E("document.getElementById('c5xTrackName').value='Garage'"); await E("document.getElementById('c5xTrackAdd').click()"); await pg.wait_for_timeout(400)
        tr=await E("JSON.parse(localStorage.getItem('c5x.tracks')||'[]')"); pr=await E("JSON.parse(localStorage.getItem('c5x.prefs')).track")
        check([x["name"] for x in tr]==["Salon","Garage"] and pr==tr[1]["id"], "ajout de pistes : enregistrées, la dernière est utilisée")
        await E("document.querySelector('[data-usetrack]').click()"); await pg.wait_for_timeout(400)
        check(await E("JSON.parse(localStorage.getItem('c5x.prefs')).track")==tr[0]["id"], "« Utiliser » sélectionne la piste")
        await E("document.querySelector('[data-deltrack]').click()"); await E("document.querySelector('[data-deltrack][data-armed]').click()"); await pg.wait_for_timeout(400)
        check(len(await E("JSON.parse(localStorage.getItem('c5x.tracks')||'[]')"))==1, "suppression d'une piste toujours en deux temps")
        await E("C5X.back && C5X.back()"); await pg.wait_for_timeout(200)
        await E("(()=>{const s=document.getElementById('c5xQGate');})()")
        sel=await E("[...document.querySelectorAll('#c5xQuick select')].map(s=>[...s.options].map(o=>o.textContent).join(',')).join(' || ')")
        check("Garage" in sel or "Salon" in sel, "la liste des pistes de Paramètres de session est alimentée")

        # ---- 7-8. clé API : interface retirée, fonctionnement interne conservé
        await E("C5X.openSettings('hw')"); await pg.wait_for_timeout(500)
        t=await E("document.getElementById('c5xPrefsBody').innerText"); html=await E("document.getElementById('c5xPrefsBody').innerHTML")
        check(not any(x in html for x in ["c5xKeyIn","c5xKeySave","c5xKeyStat","firmware-api-key"]), "plus de champ de clé, de bouton Enregistrer ni de lien de demande")
        check("Clé API" not in t and "Demander une clé" not in t, "plus aucun texte de clé API dans Matériel et firmware")
        check("mettre à jour un firmware" in t.lower() and "FPVGate C5MK sur GitHub" in t, "le reste de la section Firmware est conservé")
        check(await E("typeof C5Flash.apiKey==='function' && typeof C5Flash.setApiKey==='function' && C5Flash.apiKey()===''"), "C5Flash.apiKey / setApiKey toujours présents")
        await E("C5Flash.setApiKey('k-test-1234'); null"); await pg.wait_for_timeout(100)
        check(await E("C5Flash.apiKey()")=="k-test-1234", "une clé déjà enregistrée reste lue")
        await E("C5Flash.setApiKey(''); null")
        check(not pg.errs, "aucune erreur JS "+str(pg.errs[:2])); await ctx.close()

        # ---- 9. aide de branchement selon le mode
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr","voiceLang":"fr"},400,900); E=pg.evaluate; await pg.wait_for_timeout(1500)
        det="document.querySelector('.c5x-hhelp')"
        check(await E("!!"+det) and "Comment brancher" in await E(det+".innerText"), "rubrique « Comment brancher le récepteur ? » présente")
        await E(det+".open=true")
        vis=await E("""(()=>{const v=id=>{const e=document.getElementById(id);return !!e&&!e.hidden&&getComputedStyle(e).display!=='none'};return [v('c5xStepsUsb'),v('c5xStepsBle')]})()""")
        check(vis==[True,False], "mode USB : étapes USB seules visibles")
        check("USB-C" in await E("document.getElementById('c5xStepsUsb').innerText") and "Bluetooth" not in await E("document.getElementById('c5xStepsUsb').innerText"), "le texte USB ne parle pas de Bluetooth")
        await E("document.querySelector('#c5xLinkC [data-v=ble]').click()"); await pg.wait_for_timeout(900)
        vis=await E("""(()=>{const v=id=>{const e=document.getElementById(id);return !!e&&!e.hidden&&getComputedStyle(e).display!=='none'};return [v('c5xStepsUsb'),v('c5xStepsBle')]})()""")
        check(vis==[False,True], "mode Bluetooth : étapes Bluetooth seules visibles, changement automatique")
        t=await E("document.getElementById('c5xStepsBle').innerText")
        check("boîtier" in t.lower() and "USB-C" not in t and t.count("\n")>=3, "le texte Bluetooth ne parle pas de câble USB ("+t.replace("\n"," ")[:80]+")")
        await pg.screenshot(path="/tmp/t80_ble.png")
        await E("document.querySelector('#c5xLinkC [data-v=usb]').click()"); await pg.wait_for_timeout(900)
        check(await E("document.getElementById('c5xStepsBle').hidden")==True and await E("document.getElementById('c5xStepsUsb').hidden")==False, "retour en USB : les étapes USB reviennent")
        check(not pg.errs, "aucune erreur JS "+str(pg.errs[:2])); await ctx.close()

        # ---- 10. niveau de réception cliquable
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr","voiceLang":"fr"},400,900); E=pg.evaluate; await pg.wait_for_timeout(2000)
        check(await E("!document.querySelector('#c5xPill .sig').hidden"), "le niveau de réception est affiché quand le récepteur est connecté")
        check(await E("getComputedStyle(document.querySelector('#c5xPill .sig')).cursor")=="pointer", "il est présenté comme cliquable")
        await E("document.querySelector('#c5xPill .sig').click()"); await pg.wait_for_timeout(800)
        check(await E("!document.getElementById('c5xPrefs').hidden && !!document.getElementById('c5xAnt')"), "un clic ouvre directement Matériel et firmware")
        pos=await E("(()=>{const r=document.getElementById('c5xAntSec').getBoundingClientRect();return r.top>-30&&r.top<200})()")
        check(pos, "…positionné sur le choix de l'antenne")
        await E("document.getElementById('c5xPrefsBack').click()"); await pg.wait_for_timeout(400)
        check(await E("document.getElementById('c5xPrefs').hidden"), "le retour revient à l'écran Chrono")
        await E("document.querySelector('#c5xPill .ant').click()"); await pg.wait_for_timeout(500)
        check(await E("!!document.getElementById('c5xAnt')"), "le badge d'antenne mène au même endroit")
        await E("C5X.back && C5X.back(); C5X.back && C5X.back()")
        c0=await E("JSON.parse(localStorage.getItem('c5x.prefs')).ant")
        check(not pg.errs, "aucune erreur JS "+str(pg.errs[:2])); await ctx.close()

        # ---- tailles d'écran : les nouveaux contrôles tiennent (pas de débordement horizontal)
        for w in (320,360,412):
            ctx,pg=await page(b,{"theme":"neon","uiLang":"fr","voiceLang":"fr"},w,800,None,SEED); E=pg.evaluate; await pg.wait_for_timeout(1500)
            await E("document.getElementById('c5xHpAdd').click()"); await pg.wait_for_timeout(300)
            await E("document.querySelector('[data-pfiche=pMarc]').click()"); await pg.wait_for_timeout(400)
            await E("document.querySelector('[data-pedit=\"1\"]').click()"); await pg.wait_for_timeout(300)
            ov=await E("document.documentElement.scrollWidth-document.documentElement.clientWidth")
            check(ov<=1, "%d px : saisie du nom sans débordement (%d)"%(w,ov))
            await pg.screenshot(path="/tmp/t80_%d.png"%w)
            await E("document.querySelector('[data-pedcancel]').click()"); await pg.wait_for_timeout(200)
            await E("document.getElementById('c5xHpAdd').click()"); await pg.wait_for_timeout(300)
            ov=await E("document.documentElement.scrollWidth-document.documentElement.clientWidth")
            check(ov<=1, "%d px : choix de fiche sans débordement (%d)"%(w,ov))
            await ctx.close()
        await b.close()
    print("RESULT", "OK" if ok else "FAIL")
asyncio.run(main())
