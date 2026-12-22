# 1.0 RC, audit lot 1 (données) : copie de secours relue avant la migration, stockage plein, restauration fidèle,
# sauvegarde piégée, copies de sécurité ratées. Faux pont natif : la « copie native » est la clé __histMirror.
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
def S(i,best=8.7,pid="p1"): return {"id":1765000000000+i*3600000,"date":1765000000000+i*3600000,"schema":2,"mode":"practice","status":"completed","pilots":[{"pid":pid,"name":"Marc","laps":[9.1,best,8.9]}]}
def seed(h): return "if(!localStorage.getItem('zz')){localStorage.setItem('zz','1');localStorage.setItem('c5x.schema','2');localStorage.setItem('c5x.history',%s)}"%json.dumps(json.dumps(h))
N="(k=>{const t=localStorage.getItem(k);return t?JSON.parse(t).length:0})"
FULL="(on=>{const P=Storage.prototype;P.__o=P.__o||P.setItem;P.setItem=on?function(k,v){if(k==='c5x.history')throw new DOMException('plein','QuotaExceededError');return P.__o.call(this,k,v)}:P.__o})"
RUN="window.__peak=15;document.getElementById('btnStart').click()"
async def fly(pg):
    await pg.evaluate("(()=>{const t=document.getElementById('c5xToast');if(t)t.textContent=''})()"); await pg.evaluate(RUN); await pg.wait_for_timeout(12000); await pg.evaluate("document.getElementById('btnStop').click()"); await pg.wait_for_timeout(900)
    return await pg.evaluate("(document.getElementById('c5xToast')||{}).textContent||''")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # 1. stockage de la page entièrement perdu
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr"},init=seed([S(i) for i in range(25)])); E=pg.evaluate
        await E("(()=>{const m=localStorage.getItem('__histMirror');localStorage.clear();localStorage.setItem('__histMirror',m);localStorage.setItem('zz','1')})()")
        await pg.reload(); await pg.wait_for_timeout(2500)
        check(await E(N+"('c5x.history')")==25 and await E(N+"('__histMirror')")==25, "stockage vidé : 25 séances retrouvées depuis la copie, copie intacte")
        check(await E("JSON.parse(localStorage.getItem('c5x.history')).every(s=>s.pilots[0].pid==='p1')") and await E("JSON.parse(localStorage.getItem('c5x.pilots')).some(p=>p.id==='p1'&&p.name==='Marc')"), "pilotes rattachés à la même fiche")
        await E("localStorage.setItem('__histMirror','{abîmé')"); await pg.reload(); await pg.wait_for_timeout(2000)
        check(await E("Object.keys(localStorage).some(k=>k.startsWith('__bk:history-copy-unreadable'))") and await E(N+"('c5x.history')")==25, "copie illisible : mise de côté, historique intact")
        check(not [e for e in pg.errs if "abîmé" not in e], f"aucune erreur JS {pg.errs[:2]}"); await ctx.close()
        # 2. stockage plein
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr"},init=seed([S(i) for i in range(5)])); E=pg.evaluate
        await E(FULL+"(true)"); t1=await fly(pg); t2=await fly(pg)
        check(await E(N+"('__histMirror')")==7 and await E(N+"('c5x.history')")==5, "page pleine : les 2 nouvelles séances sont dans la copie")
        check("Stockage de l'appli plein" in t1 and "Stockage de l'appli plein" in t2, "l'utilisateur est prévenu à chaque fois")
        await E("C5X.openSettings('data')"); await pg.wait_for_timeout(300); await E("document.getElementById('bkSave').click()"); await pg.wait_for_timeout(200)
        check(await E("JSON.parse(window.__bkText).counts.sessions")==7, "la sauvegarde complète contient les 7 séances")
        await E("document.querySelector('#c5xTabs [data-tab=chrono]').click()"); await E(FULL+"(false)"); t3=await fly(pg)
        check(await E(N+"('c5x.history')")==8 and "plein" not in t3, "place retrouvée : les 8 séances reviennent dans la page")
        # rien ne peut être écrit
        await E(FULL+"(true);window.__hw=C5Native.historyWrite;C5Native.historyWrite=()=>false"); t4=await fly(pg)
        check("NON enregistrée" in t4 and await E("!!C5Native.liveRead()"), "aucune écriture possible : message clair et séance en direct conservée")
        await E(FULL+"(false);C5Native.historyWrite=window.__hw"); await pg.wait_for_timeout(31000)
        check(await E(N+"('c5x.history')")==9 and await E(N+"('__histMirror')")==9, "place libérée : enregistrée toute seule au nouvel essai")
        await pg.reload(); await pg.wait_for_timeout(1500)
        check(not await E("!!document.getElementById('c5xRecov')"), "séance déjà enregistrée : pas proposée une 2e fois"); check(not pg.errs, f"aucune erreur JS {pg.errs[:2]}"); await ctx.close()
        # 3. restauration = remplacement ; 4. sauvegarde piégée
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr"},init=seed([S(i) for i in range(12)])); E=pg.evaluate
        mk="(d=>C5Backup.build({get:k=>k in d?JSON.stringify(d[k]):null},{version:'x'}).text)"
        good={"c5x.history":[S(100+i,7.5) for i in range(10)],"c5x.schema":2,"c5x.pilots":[{"id":"p1","name":"Marc"}]}
        async def pick(d):
            await E("d=>{window.__pickText=%s(d);C5X.openSettings('data')}"%mk,d); await pg.wait_for_timeout(300); await E("document.getElementById('bkPick').click()"); await pg.wait_for_timeout(400)
        evil=json.loads(json.dumps(good)); evil["c5x.drones"]=[{"id":"\"><img src=x onerror=window.__pwn=1>","name":"X"}]
        await pick(evil); check("identifiant non valide" in await E("document.getElementById('c5xBk').innerText") and not await E("!!document.getElementById('bkDo')"), "sauvegarde piégée refusée à l'import")
        await pick(good); await E("document.getElementById('bkDo').click()"); await pg.wait_for_timeout(200); await E("document.getElementById('bkDo').click()"); await pg.wait_for_timeout(3500)
        check(await E(N+"('c5x.history')")==10 and await E(N+"('__histMirror')")==10, "restauration : exactement les 10 séances du fichier")
        await E("(()=>{const x='\"><img src=x onerror=window.__pwn=1>';localStorage.setItem('c5x.drones',JSON.stringify([{id:x,name:'X'}]));localStorage.setItem('c5x.gates',JSON.stringify([{id:x,name:'G',enter:10,exit:5}]));localStorage.setItem('c5x.tracks',JSON.stringify([{id:x,name:'T'}]))})()")
        await pg.reload(); await pg.wait_for_timeout(1500)
        for k in ("pilots","timing","data"): await E("k=>C5X.openSettings(k)",k); await pg.wait_for_timeout(200)
        check(not await E("!!window.__pwn"), "identifiants piégés déjà présents : affichés sans être exécutés"); await ctx.close()
        # 5. copies de sécurité ratées
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr"},init=seed([S(i,3.2 if i==0 else 8.7) for i in range(300)])); E=pg.evaluate
        await E("window.__bw=C5Native.backupWrite;C5Native.backupWrite=()=>false"); await fly(pg)
        check(await E(N+"('c5x.history')")==301, "archive impossible : aucune ancienne séance retirée")
        await E("document.querySelector('#c5xTabs [data-tab=hist]').click()"); await pg.wait_for_timeout(300); await E("document.querySelector('[data-htab=sessions]').click()"); await pg.wait_for_timeout(300)
        await E("document.getElementById('c5xClear').click()"); await pg.wait_for_timeout(150); await E("document.getElementById('c5xClear').click()"); await pg.wait_for_timeout(300)
        check(await E(N+"('c5x.history')")==301 and "rien n'a été modifié" in await E("document.getElementById('c5xToast').textContent"), "« Tout effacer » refusé sans copie de sécurité")
        await E("C5Native.backupWrite=window.__bw;document.getElementById('c5xClear').click()"); await pg.wait_for_timeout(150); await E("document.getElementById('c5xClear').click()"); await pg.wait_for_timeout(300)
        check(await E(N+"('c5x.history')")==0 and await E("Object.keys(localStorage).some(k=>k.startsWith('__bk:history-before-clear'))"), "avec la copie : effacement normal")
        await ctx.close(); await b.close()
    print("RESULT", "OK" if ok else "FAIL")
asyncio.run(main())
