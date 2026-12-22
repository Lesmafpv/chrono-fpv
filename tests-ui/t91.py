# 1.0 RC, audit lot 2 (chronométrage) : tour du départ hors records, reprise d'une course, passage avant le GO, fin du temps.
import asyncio, json
from base import *
SIM=open(os.path.join(HERE,"simmock.js")).read()
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
HIST="JSON.parse(localStorage.getItem('c5x.history')||'[]')"
OSD="C5X.hooksRef().osdState()"
near=lambda a,b,t=0.12: len(a)==len(b) and all(abs(x-y)<t for x,y in zip(a,b))
async def mk(b,mode,laps=3,mn=1,npil=1,timeMin=3):
    cfg={"pilots":[{"id":"p%d"%i,"name":"P%d"%i,"mhz":m} for i,m in enumerate([5658,5843][:npil])],"mode":mode,"laps":laps,"timeMin":timeMin,"sens":"medium","voice":True,"minLapS":mn}
    ctx=await b.new_context(locale="fr-FR", user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile",viewport={"width":400,"height":860})
    await ctx.add_init_script(MOCK); await ctx.add_init_script("window.__s0={up:900};\n"+SIM)   # C5 allumée depuis 15 min
    await ctx.add_init_script("if(!localStorage.getItem('zz')){localStorage.setItem('zz','1');localStorage.setItem('c5x.tuto',JSON.stringify({state:'skipped'}));localStorage.setItem('c5x.prefs',JSON.stringify({theme:'neon',uiLang:'fr',voiceLang:'fr',f1Start:false}));localStorage.setItem('c5mk.timer',%s)}"%json.dumps(json.dumps(cfg)))
    return ctx, await op(ctx)
async def op(ctx):
    pg=await ctx.new_page(); pg.errs=[]; pg.on("pageerror",lambda e:pg.errs.append(str(e)))
    await pg.goto(URL,wait_until="commit"); await pg.wait_for_timeout(1300); await pg.evaluate("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(800); return pg
async def go(pg):   # départ, puis heure du GO dans le repère de la page
    await pg.evaluate("document.getElementById('btnStart').click()")
SET="(l)=>{const n=performance.now()/1000;__s.passes[5658]=l[0].map(x=>n+x);if(l[1])__s.passes[5843]=l[1].map(x=>n+x)}"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # 1. tour du départ : course gagnée au même nombre de tours, mais pas de faux record
        ctx,pg=await mk(b,"race",3,3); E=pg.evaluate; await go(pg); await E(SET,[[3+1.2,3+7.2,3+13.4]]); await pg.wait_for_timeout(18500)
        h=(await E(HIST))[-1]["pilots"][0]
        check(near(h["laps"],[1.2,6,6.2]) and h["goLap"] is True, f"3 tours enregistrés, le 1er marqué départ {[round(x,2) for x in h['laps']]}")
        check(abs(h["total"]-13.4)<0.15, f"temps total depuis le GO inchangé ({h['total']:.2f})")
        r=await E("document.getElementById('resultsCard').innerText"); check("départ" in r.lower() and "6.0" in r and "1.1" not in r.split("TOUR 1")[0] and "1.2" not in r.split("TOUR 1")[0], "résultats : meilleur tour 6 s, tour 1 étiqueté départ")
        v=[x for x in await E("__mocklog") if x.startswith("speak:")]; check(not any("record" in x for x in v), f"aucun « record » annoncé {v[-4:]}")
        await E("document.querySelector('#c5xTabs [data-tab=hist]').click()"); await pg.wait_for_timeout(300); await E("document.querySelector('[data-htab=records]').click()"); await pg.wait_for_timeout(200)
        t=await E("document.getElementById('c5xHistBody').innerText"); check("6.0" in t and "1.1" not in t and "1.2" not in t, "Historique › Records : 6 s")
        await E("document.querySelector('#c5xTabs [data-tab=chrono]').click()"); await E("(()=>{const c=document.getElementById('chkMin70');if(c&&!c.checked)c.click()})()"); await pg.wait_for_timeout(700)
        m=await E("JSON.parse(localStorage.getItem('c5mk.timer')).minLapS"); check(abs(m-4.2)<0.15, f"tour minimum à 70 % du vrai record : {m} s"); check(not pg.errs, f"aucune erreur JS {pg.errs[:2]}"); await ctx.close()
        # 2. reprise d'une course après fermeture
        ctx,pg=await mk(b,"race",6); E=pg.evaluate; await go(pg); await E(SET,[[5.5,8.5]]); await pg.wait_for_timeout(10500); await pg.close()
        pg=await op(ctx); E=pg.evaluate; await E("__s.up=930"); await pg.wait_for_timeout(400); await E("document.getElementById('c5xRecRes').click()"); await pg.wait_for_timeout(900)
        o=await E(OSD); el=o["now"]-o["goT"]; check(6<el<11, f"course reprise : {el:.1f} s écoulées (et non plus de 900)")
        await E(SET,[[1,4,7]]); await pg.wait_for_timeout(8800); o=await E(OSD); check(near(o["pilots"][0]["laps"][2:],[3,3]) and o["running"], f"les tours suivants sont justes {[round(x,2) for x in o['pilots'][0]['laps']]}"); check(not pg.errs, f"aucune erreur JS {pg.errs[:2]}"); await ctx.close()
        # 3. passage pendant le compte à rebours
        ctx,pg=await mk(b,"race",5,6); E=pg.evaluate; await go(pg); await E(SET,[[2.2,5.5,12.5]]); await pg.wait_for_timeout(14500)
        l=(await E(OSD))["pilots"][0]["laps"]; check(near(l,[2.5,7],0.25), f"passage avant le GO : le vrai premier passage est compté {[round(x,2) for x in l]}"); await ctx.close()
        # 4. fin du temps (1 min) : gate franchie 0,15 s avant la fin
        ctx,pg=await mk(b,"timed",3,3,2,1); E=pg.evaluate; await go(pg); await E(SET,[[3+3.85+14*k for k in range(6)],[3+3.10+14*k for k in range(6)]]); await pg.wait_for_timeout(80500)
        s=(await E(HIST))[-1]; n=[len(q["laps"]) for q in s["pilots"]]; check(n==[5,5] and s["order"]==[1,0], f"5 tours chacun, celui qui a franchi en premier est devant ({n}, ordre {s['order']})"); check(not pg.errs, f"aucune erreur JS {pg.errs[:2]}"); await ctx.close()
        await b.close()
    print("RESULT","OK" if ok else "FAIL")
asyncio.run(main())
