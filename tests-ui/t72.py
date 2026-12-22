# 1.0 RC : état du lien Bluetooth sur l'accueil et dans Matériel, Coach en 4 onglets, historique par piste.
import asyncio, json, time
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
now=int(time.time()*1000)
def sess(k,track,tname,base):
    d=now-86400000*(20-k)
    return {"id":d,"date":d,"schema":2,"status":"completed","mode":"practice","track":track,"trackName":tname,
      "pilots":[{"pid":"pA","name":"Mathieu","ch":"R1","mhz":5658,"laps":[round(base+0.1*(i%3),3) for i in range(8)],"drone":"d1","droneName":"Tinyhawk","total":None}]}
HIST=[sess(k,"t1","Salon",4.2) for k in range(4)]+[sess(k+5,"t2","Jardin",7.5) for k in range(3)]
async def ctxpage(b, init):
    ctx = await b.new_context(locale="fr-FR", user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":400,"height":860})
    await ctx.add_init_script(MOCK); await ctx.add_init_script(init)
    pg = await ctx.new_page(); pg.errs=[]; pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    await pg.goto(URL); await pg.wait_for_timeout(1800)
    return ctx, pg
def seed(link):
    return SEED0 % tuple(json.dumps(json.dumps(x)) for x in [{"theme":"neon","link":link},HIST,[{"id":"pA","name":"Mathieu"}],[{"id":"d1","name":"Tinyhawk"}],[{"id":"t1","name":"Salon"},{"id":"t2","name":"Jardin"}]])
SEED0="localStorage.setItem('c5x.tuto',JSON.stringify({state:'skipped',v:2}));if(!sessionStorage.getItem('__s')){sessionStorage.setItem('__s','1');localStorage.setItem('c5x.prefs',%s);localStorage.setItem('c5x.history',%s);localStorage.setItem('c5x.schema','2');localStorage.setItem('c5x.pilots',%s);localStorage.setItem('c5x.drones',%s);localStorage.setItem('c5x.tracks',%s)}"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx,pg=await ctxpage(b, "window.__transport='ble'; window.__bleAddr='AA:BB'; "+seed("ble")); E=pg.evaluate
        ST="(document.getElementById('c5xRxState').innerText+' | '+document.getElementById('c5xRxSub').innerText)"
        async def push(o):
            await E("window.__bleState=%s; window.__c5bleState(JSON.stringify(window.__bleState))" % json.dumps(o)); await pg.wait_for_timeout(250)
            return await E(ST)
        t=await push({"state":"reconnecting","attempt":3,"nextInMs":4200,"mtu":23,"txFailed":0,"txRetried":0,"reconnects":0})
        check("Reconnexion" in t and "essai 3" in t and "5 s" in t and "ChronoFPV-A1B2" in t, "reconnexion : essai et attente affichés, nom du boîtier ("+t+")")
        check(await E("!!document.getElementById('c5xBleRetry')"), "bouton « Rechercher le boîtier maintenant »")
        await E("document.getElementById('c5xBleRetry').click()"); await pg.wait_for_timeout(200)
        check("bleretry" in await E("JSON.stringify(window.__mocklog)"), "recherche manuelle envoyée au natif")
        t=await push({"state":"btoff","msg":"Bluetooth du téléphone désactivé"}); check("Bluetooth désactivé" in t and "active le Bluetooth" in t, "Bluetooth du téléphone coupé ("+t+")")
        t=await push({"state":"scan"}); check("Recherche Bluetooth" in t, "recherche en cours")
        t=await push({"state":"error","msg":"Recherche Bluetooth impossible : trop de recherches rapprochées : attends 30 secondes et réessaie"}); check("Erreur Bluetooth" in t and "30 secondes" in t, "erreur de recherche expliquée")
        t=await push({"state":"lost","msg":"Boîtier introuvable depuis 30 min"}); check("Boîtier introuvable" in t, "abandon après 30 min")
        await E("C5X.openSettings('hw')"); await pg.wait_for_timeout(400)
        await push({"state":"reconnecting","attempt":2,"nextInMs":1000,"mtu":23,"txFailed":2,"txRetried":5,"reconnects":1})
        hw=await E("document.getElementById('c5xLinkInfo').innerText")
        check("reconnexion (essai 2)" in hw, "Matériel : état de reconnexion ("+hw.replace(chr(10),' / ')[:120]+")")
        await E("C5X.openSettings('diag')"); await pg.wait_for_timeout(400)
        await push({"state":"reconnecting","attempt":2,"nextInMs":1000,"mtu":23,"txFailed":2,"txRetried":5,"reconnects":1})
        hw=await E("document.getElementById('c5xLinkDiag').innerText")
        check("MTU 23" in hw and "2 envoi(s) perdu(s)" in hw and "5 envoi(s) répété(s)" in hw and "1 reconnexion" in hw, "Outils de diagnostic : état détaillé ("+hw.replace(chr(10),' / ')[:200]+")")
        check(not pg.errs, "aucune erreur JS "+str(pg.errs[:2])); await ctx.close()
        # USB connecté : accueil et Matériel
        ctx,pg=await ctxpage(b, seed('usb')); E=pg.evaluate
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(2500)
        t=await E(ST); check("Connecté" in t and "câble USB" in t, "USB connecté ("+t+")")
        await E("C5X.openSettings('hw')"); await pg.wait_for_timeout(400)
        check("C5 connectée en USB" in await E("document.getElementById('c5xLinkInfo').innerText"), "Matériel : état USB")
        check(not await E("!!document.getElementById('c5xDiag')") and not await E("!!document.getElementById('c5xGoDiag')"), "Matériel : le diagnostic USB a quitté la page et le doublon « Outils de diagnostic » aussi (l'onglet du menu suffit)")
        await E("C5X.openSettings('diag')"); await pg.wait_for_timeout(400)
        check(await E("!!document.getElementById('c5xDiag')"), "Outils de diagnostic : le bouton Diagnostic USB est là")
        # Coach : 4 onglets, rien de perdu
        await E("C5X.back && C5X.back()"); await pg.wait_for_timeout(300)
        await E("document.querySelector('#c5xTabs [data-tab=coach]').click()"); await pg.wait_for_timeout(500)
        tabs=await E("[...document.querySelectorAll('[data-cotab]')].map(b=>b.dataset.cotab+':'+b.innerText).join(',')")
        check(tabs=="dash:Vue d'ensemble,analysis:Analyse,goals:Objectifs,progress:Progression" or tabs.lower()=="dash:vue d'ensemble,analysis:analyse,goals:objectifs,progress:progression", "Coach : 4 onglets ("+tabs+")")
        await E("var s=document.getElementById('coPid'); if(s){s.value='pA'; s.dispatchEvent(new Event('change'))}"); await pg.wait_for_timeout(300)
        await E("document.querySelector('[data-cotab=goals]').click()"); await pg.wait_for_timeout(300)
        g=await E("document.getElementById('c5xCoachBody').innerText")
        check(await E("!!document.querySelector('[data-prog]')") or "Programme" in g, "Objectifs contient aussi le programme ("+g.replace(chr(10),' / ')[:300]+")")
        await E("document.querySelector('[data-cotab=analysis]').click()"); await pg.wait_for_timeout(300)
        a=await E("document.getElementById('c5xCoachBody').innerText")
        check("Historique des recommandations" in a or "historique des recommandations" in a.lower(), "Analyse contient l'historique des recommandations")
        # Historique : par piste pour un pilote, toutes pistes
        await E("document.querySelector('#c5xTabs [data-tab=hist]').click()"); await pg.wait_for_timeout(500)
        await E("document.querySelector('[data-htab=overview]') && document.querySelector('[data-htab=overview]').click()"); await pg.wait_for_timeout(300)
        await E("var s=document.getElementById('hfTrack'); s.value='*'; s.dispatchEvent(new Event('change'))"); await pg.wait_for_timeout(300)
        await E("var s=document.getElementById('hfPid'); s.value='pA'; s.dispatchEvent(new Event('change'))"); await pg.wait_for_timeout(400)
        bt=await E("(document.querySelector('.c5x-bytrack')||{}).innerText||''")
        check("Salon" in bt and "Jardin" in bt and "4 sessions" in bt and "3 sessions" in bt and "4,2" in bt.replace(".",",") , "Historique : performances par piste ("+bt.replace(chr(10),' / ')[:160]+")")
        await pg.screenshot(path="t72_bytrack.png", full_page=True)
        check(not pg.errs, "aucune erreur JS "+str(pg.errs[:2]))
        await b.close()
    print("RESULTAT:", "OK" if ok else "ECHEC"); sys.exit(0 if ok else 1)
asyncio.run(main())
