# 1.1.1 historique : quarantaine visible, copie de sécurité, copie durable (fermeture brutale), réparation.
import asyncio
from base import *
ok=True
def check(c,msg):
    global ok
    print(("OK  " if c else "FAIL")+" "+msg); ok=ok and c
def S(i, laps, **kw):
    d={"id":i,"date":1765000000000+i*1000,"schema":2,"mode":"practice","status":"completed","pilots":[{"name":"Mathieu","laps":laps}]}; d.update(kw); return d
async def run(b, hist=None, mirror=None, quar=None):
    init=""
    if hist is not None: init+="if(!sessionStorage.getItem('h')){localStorage.setItem('c5x.history',%s);localStorage.setItem('c5x.schema','2');sessionStorage.setItem('h','1');}" % json.dumps(json.dumps(hist))
    if mirror is not None: init+="if(!sessionStorage.getItem('m')){localStorage.setItem('__histMirror',%s);sessionStorage.setItem('m','1');}" % json.dumps(json.dumps(mirror))
    return await page(b,None,init=init)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # a. une session abîmée parmi deux bonnes
        ctx,pg=await run(b, hist=[S(1,[5.1,4.8]), S(2,[4,"x"]), S(3,[6.2])]); E=pg.evaluate
        await pg.wait_for_timeout(800)
        h=await E("JSON.parse(localStorage.getItem('c5x.history')).map(s=>s.id)")
        q=await E("JSON.parse(localStorage.getItem('c5x.history.quarantine')||'[]')")
        check(h==[1,3],"historique : sessions valides gardées "+str(h))
        check(len(q)==1 and q[0]["raw"]["pilots"][0]["laps"]==[4,"x"],"session abîmée en quarantaine avec ses données d'origine")
        check(await E("__mocklog.some(x=>x.startsWith('backup:history-before-repair-'))"),"copie de sécurité native de l'historique d'origine")
        check(await E("JSON.parse(localStorage.getItem('__histMirror')).length")==2,"copie durable à jour")
        await E("document.querySelector('#c5xTabs button[data-tab=hist]').click()"); await pg.wait_for_timeout(500)
        t=await E("document.getElementById('c5xHistBody').innerText")
        check("Mise de côté" in t and "session n° 2" in t and "temps impossible" in t,"avertissement visible dans l'Historique")
        await pg.screenshot(path="shots/hist_quarantine.png")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()
        # b. fermeture brutale : la page a perdu la dernière session, la copie durable l'a
        ctx,pg=await run(b, hist=[S(1,[5]),S(2,[6])], mirror=[S(1,[5]),S(2,[6]),S(3,[4.4,4.2])]); E=pg.evaluate
        await pg.wait_for_timeout(800)
        h=await E("JSON.parse(localStorage.getItem('c5x.history')).map(s=>s.id)")
        check(h==[1,2,3],"session récupérée depuis la copie durable "+str(h))
        await E("document.querySelector('#c5xTabs button[data-tab=hist]').click()"); await pg.wait_for_timeout(400)
        check("récupérée" in await E("document.getElementById('c5xHistBody').innerText"),"récupération signalée")
        await ctx.close()
        # c. première ouverture après la mise à jour : la copie durable est créée
        ctx,pg=await run(b, hist=[S(1,[5]),S(2,[6])]); E=pg.evaluate
        await pg.wait_for_timeout(800)
        check(await E("JSON.parse(localStorage.getItem('__histMirror')||'[]').length")==2,"copie durable créée au premier lancement")
        check(await E("!localStorage.getItem('c5x.history.quarantine')"),"historique sain : aucune quarantaine")
        await E("document.querySelector('#c5xTabs button[data-tab=hist]').click()"); await pg.wait_for_timeout(400)
        check("Contrôle de l'historique" not in await E("document.getElementById('c5xHistBody').innerText"),"historique sain : aucun avertissement")
        await ctx.close()
        # d. relecture après réparation : plus rien à signaler, rien ne repart en quarantaine
        ctx,pg=await run(b, hist=[S(1,[5]), {"id":2,"date":"2026-12-01T10:00:00Z","pilots":[{"laps":[3]}]}, S(1,[5])]); E=pg.evaluate
        await pg.wait_for_timeout(800)
        await pg.reload(); await pg.wait_for_timeout(1500)
        q=await E("JSON.parse(localStorage.getItem('c5x.history.quarantine')||'[]')")
        h=await E("JSON.parse(localStorage.getItem('c5x.history'))")
        check(len(q)==1 and q[0]["why"]=="duplicate","doublon exact mis de côté une seule fois")
        check(sorted(str(s["id"]) for s in h)==["1","2"] and isinstance(h[1]["date"],int),"date réparée, liste propre après rechargement")
        await ctx.close()
        await b.close()
    print("TOUT OK" if ok else "ÉCHECS")
asyncio.run(main())
