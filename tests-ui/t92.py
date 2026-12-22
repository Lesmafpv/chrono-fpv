# 1.0 RC, audit lot 3 : deux signaux de branchement USB, badge MàJ et touche Retour en séance, programmes du coach, annulation du flashage.
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
DEV='JSON.stringify({vendorId:0x303A,productId:0x1001})'
# Port natif réaliste : une ouverture prend 60 ms et ferme d'abord le port précédent (comme UsbBridge.openInternal).
PORT="""(()=>{const N=C5Native,o=N.open,c=N.close,r=N.read;window.__opens=0;N.getDevices=()=>'['+%s+']';
 N.open=id=>{__opens++;const k=window.__fail>0?(window.__fail--,1):0;window.__cut=true;setTimeout(()=>{if(k){__c5native.reject(id,'NetworkError','x');return}window.__cut=false;o.call(N,id)},60)};
 N.read=()=>window.__cut?'!':r.call(N);})();""" % DEV
def S(i): return {"id":1765000000000+i*3600000,"date":1765000000000+i*3600000,"schema":2,"mode":"practice","status":"completed","track":"t1","trackName":"Salon","pilots":[{"pid":"p1","name":"Marc","laps":[9.1,8.7,8.9,9.0,8.8,9.2,8.9,9.0],"ch":"R1","mhz":5658,"drone":"d1","droneName":"Tiny","total":None}]}
TOAST="(document.getElementById('c5xToast')||{}).textContent||''"
CON="C5X.hooksRef().c5Connected()"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # 1. rebranchement : deux « connect » à n ms d'écart
        for gap in (0,20,60,90,400):
            ctx,pg=await page(b,{"theme":"neon","uiLang":"fr"},init=PORT); E=pg.evaluate
            await E("__c5native.event('disconnect',%s);window.__cut=true"%DEV); await pg.wait_for_timeout(500); await E("window.__opens=0")
            await E("g=>{__c5native.event('connect',%s);setTimeout(()=>__c5native.event('connect',%s),g)}"%(DEV,DEV),gap); await pg.wait_for_timeout(2000)
            check(await E(CON) and await E("__opens")==1, f"rebranché, 2 signaux à {gap} ms : connecté, une seule ouverture ({await E('__opens')})"); await ctx.close()
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr"},init=PORT); E=pg.evaluate
        await E("__c5native.event('disconnect',%s);window.__cut=true"%DEV); await pg.wait_for_timeout(500)
        await E("(()=>{window.__fail=1;__c5native.event('connect',%s);setTimeout(()=>__c5native.event('connect',%s),30)})()"%(DEV,DEV)); await pg.wait_for_timeout(2500)
        check(await E(CON), "première ouverture ratée : le second signal donne un nouvel essai"); check(not pg.errs, f"aucune erreur JS {pg.errs[:2]}"); await ctx.close()
        # 2. en séance : badge MàJ et Retour
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr"}); E=pg.evaluate
        check(await E("C5X.back()") in (False,None), "accueil, sans séance : Retour quitte comme avant")
        await E("document.getElementById('btnStart').click()"); await pg.wait_for_timeout(1500)
        await E("C5Flash.open({board:'c5zero'})"); await pg.wait_for_timeout(200)
        check(not await E("C5Flash.isOpen()") and "Session en cours" in await E(TOAST), "séance : le flasheur ne s'ouvre pas, message affiché")
        check(await E("C5X.back()") is True and "Maintenir pour arrêter" in await E(TOAST) and await E("C5X.hooksRef().isRunning()"), "séance : Retour ne quitte pas et explique comment arrêter")
        await E("document.getElementById('btnStop').click()"); await pg.wait_for_timeout(500); await E("C5Flash.open({board:'c5zero'})"); await pg.wait_for_timeout(300)
        check(await E("C5Flash.isOpen()"), "séance finie : le flasheur s'ouvre")
        await E("C5Flash._ev(JSON.stringify({t:'error',m:'annulé avant écriture'}))"); await pg.wait_for_timeout(200); t=await E("document.getElementById('c5xFlash').innerText"); check("Rien n'a été écrit" in t, "annulé avant l'écriture : la carte garde son firmware")
        await E("C5Flash._ev(JSON.stringify({t:'error',m:'annulé'}))"); await pg.wait_for_timeout(200); t=await E("document.getElementById('c5xFlash').innerText"); check("qu'une partie" in t, "annulé pendant l'écriture : à réécrire"); check(not pg.errs, f"aucune erreur JS {pg.errs[:2]}"); await ctx.close()
        # 3. programmes du coach
        for th in ("neon","soleil","oled"):
            ctx,pg=await page(b,{"theme":th,"uiLang":"fr","track":"t1"},360,800,{"pilots":[{"id":"p1","name":"Marc","mhz":5658,"drone":"d1"}],"mode":"practice","laps":3,"minLapS":3,"sens":"medium"},"if(!localStorage.getItem('zz')){localStorage.setItem('zz','1');localStorage.setItem('c5x.schema','2');localStorage.setItem('c5x.tracks','[{\"id\":\"t1\",\"name\":\"Salon\"}]');localStorage.setItem('c5x.drones','[{\"id\":\"d1\",\"name\":\"Tiny\"}]');localStorage.setItem('c5x.history',%s);localStorage.setItem('c5x.pilots','[{\"id\":\"p1\",\"name\":\"Marc\"}]')}"%json.dumps(json.dumps([S(i) for i in range(6)]))); E=pg.evaluate
            await E("document.querySelector('#c5xTabs [data-tab=coach]').click()"); await pg.wait_for_timeout(600); await E("document.querySelector('[data-cotab=goals]').click()"); await pg.wait_for_timeout(400)
            r=await E("""[...document.querySelectorAll('.c5x-pgm')].map(e=>{const a=e.getBoundingClientRect(),n=e.querySelector('b'),q=e.querySelector('button').getBoundingClientRect();return {t:a.top,b:a.bottom,nom:n.offsetHeight>0&&n.innerText,bt:q.top,bb:q.bottom}})""")
            check(len(r)==4 and all(x["nom"] for x in r) and all(r[i]["bb"]<=r[i+1]["bt"] and r[i]["b"]<=r[i+1]["t"]+1 for i in range(3)), f"{th} : 4 programmes lisibles, boutons séparés {[x['nom'] for x in r]}")
            await E("document.querySelector('.c5x-pgm').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(200); await pg.screenshot(path=f"/tmp/pgm_{th}.png"); await ctx.close()
        await b.close()
    print("RESULT","OK" if ok else "FAIL")
asyncio.run(main())
