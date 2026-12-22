# Reprise de 3 captures (02 course, 08 programme, 18 pause vocale) avec un seul pilote : ONLY=02,08,18 python3 captures_appli_reprise.py fr|en DOSSIER
import asyncio, json, time, random, sys, os
LANG=sys.argv[1] if len(sys.argv)>1 else "en"; OUT=sys.argv[2] if len(sys.argv)>2 else "caps_"+LANG; os.makedirs(OUT,exist_ok=True)
TRK="Garden" if LANG=="en" else "Jardin"
from base import *
now=int(time.time()*1000); random.seed(11)
hist=[]
for k in range(12):
    d=now-86400000*(26-k*2)
    spA=0.55-0.03*k; spB=0.9
    lA=[round(4.6-0.025*k+random.uniform(-spA,spA),3) for _ in range(14)]
    lB=[round(4.75-0.01*k+random.uniform(-spB,spB),3) for _ in range(14)]
    hist.append({"id":d,"date":d,"schema":2,"status":"completed","mode":"practice","track":"t1","trackName":TRK,
      "pilots":[{"pid":"pA","name":"Max","ch":"R1","mhz":5658,"laps":lA,"drone":"d1","droneName":"Mobula 7","total":None},
                {"pid":"pB","name":"Léa","ch":"R3","mhz":5732,"laps":lB,"drone":"d2","droneName":"Meteor 75","total":None}]})
cfg={"pilots":[{"id":"pA","name":"Max","mhz":5658,"drone":"d1"},{"id":"pB","name":"Léa","mhz":5732,"drone":"d2"}],"mode":"practice","laps":5}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        async def mk(theme, h=844, extra=None):
            ctx = await b.new_context(user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":390,"height":h}, device_scale_factor=2)
            await ctx.add_init_script(MOCK)
            await ctx.add_init_script("window.__appv='1.0'; localStorage.setItem('c5x.tuto',JSON.stringify({state:'skipped',v:2}))")
            if extra: await ctx.add_init_script(extra)
            await ctx.add_init_script("if(!sessionStorage.getItem('__s')){sessionStorage.setItem('__s','1');localStorage.setItem('c5x.history',%s);localStorage.setItem('c5x.prefs',%s);localStorage.setItem('c5x.schema','2');localStorage.setItem('c5x.pilots',%s);localStorage.setItem('c5x.drones',%s);localStorage.setItem('c5x.tracks',%s);localStorage.setItem('c5mk.timer',%s)}" % tuple(json.dumps(json.dumps(x)) for x in [hist,{"theme":theme,"track":"t1","uiLang":LANG,"voiceLang":LANG},[{"id":"pA","name":"Max"},{"id":"pB","name":"Léa"}],[{"id":"d1","name":"Mobula 7"},{"id":"d2","name":"Meteor 75"}],[{"id":"t1","name":TRK}],cfg]))
            pg = await ctx.new_page(); pg.errs=[]
            pg.on("pageerror", lambda e: pg.errs.append(str(e)))
            await pg.goto("http://127.0.0.1:%s/timer.html" % os.environ.get("CAP_PORT","8790") + "", wait_until="commit"); await pg.wait_for_timeout(1500)
            await pg.evaluate("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(1500)
            return ctx, pg
        VOICE_ON = "localStorage.setItem('c5x.voicecmd', JSON.stringify({enabled:true})); window.__v={installed:true,mic:true,listening:false,downloading:false,lang:'%s',phoneLang:'%s',bytes:42233323};" % (LANG, LANG)
        async def chip_ok(pg):
            for _ in range(120):
                c = await pg.evaluate("document.getElementById('c5xRxChip')?.className||''")
                if 'excellent' in c: return c
                await pg.wait_for_timeout(500)
            return c
        async def shot(pg, n):
            await pg.evaluate("document.getElementById('c5xToast')?.classList.remove('on')"); await pg.wait_for_timeout(250)
            await pg.screenshot(path=f"{OUT}/{n}.png")
        ONLY=os.environ.get("ONLY","02,08,18").split(",")
        if "02" in ONLY:
            ctx,pg = await mk("competition"); E=pg.evaluate
            await E("localStorage.setItem('c5mk.timer', JSON.stringify({pilots:[{id:'pA',name:'Max',mhz:5658,drone:'d1'}],mode:'practice',laps:5}))"); await pg.reload(); await pg.wait_for_timeout(1500); await E("document.getElementById('btnConnect')&&document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(1500)
            await E("window.__peak=18; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(20000)
            print("chip02", await chip_ok(pg)); await shot(pg, "02-course"); await ctx.close()
        if "08" in ONLY:
            ctx,pg = await mk("competition"); E=pg.evaluate
            await E("document.querySelector('#c5xTabs [data-tab=coach]').click()"); await pg.wait_for_timeout(500)
            await E("document.querySelector('[data-cotab=goals]').click()"); await pg.wait_for_timeout(300)
            await E("document.querySelector('[data-prog]').click()"); await pg.wait_for_timeout(500)
            await E("var e=document.querySelector('.c5x-step'); e=e&&e.closest('.card'); if(e) window.scrollTo(0, e.getBoundingClientRect().top+scrollY-70)"); await pg.wait_for_timeout(300)
            await shot(pg, "08-programme"); await ctx.close()
        if "18" in ONLY:
            ctx,pg = await mk("competition", extra=VOICE_ON); E=pg.evaluate
            await E("localStorage.setItem('c5mk.timer', JSON.stringify({pilots:[{id:'pA',name:'Max',mhz:5658,drone:'d1'}],mode:'practice',laps:5}))"); await pg.reload(); await pg.wait_for_timeout(1500); await E("document.getElementById('btnConnect')&&document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(1500)
            await E("window.__peak=18; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(16000)
            print("chip18", await chip_ok(pg))
            await E("C5Voice._ev(JSON.stringify({t:'heard',text:'%s pause'}))" % ("chronos" if LANG=="en" else "chrono")); await pg.wait_for_timeout(1200)
            await E("window.scrollTo(0,0)"); await shot(pg, "18-pause-vocale"); await ctx.close()
        await b.close()
asyncio.run(main())
