import asyncio, json, time, random, sys
from base import *
theme = sys.argv[1] if len(sys.argv)>1 else "neon"
W = int(sys.argv[2]) if len(sys.argv)>2 else 400
now=int(time.time()*1000); random.seed(4)
hist=[]
for k in range(10):
    d=now-86400000*(20-k*2)
    sp = 0.9 - 0.06*k
    laps=[round(4.4 - 0.02*k + random.uniform(-sp, sp), 3) for _ in range(14)]
    if k==3: laps[2]=9.5
    hist.append({"id":d,"date":d,"schema":2,"status":"completed","mode":"practice","track":"t1","trackName":"Salon",
      "pilots":[{"pid":"pA","name":"Mathieu","ch":"R1","mhz":5658,"laps":laps,"drone":"d1","droneName":"Tinyhawk","total":None}]})
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(locale="fr-FR", user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":W,"height":860}, device_scale_factor=2)
        await ctx.add_init_script(MOCK)
        await ctx.add_init_script("if(!sessionStorage.getItem('__s')){sessionStorage.setItem('__s','1');localStorage.setItem('c5x.history',%s);localStorage.setItem('c5x.prefs',%s);localStorage.setItem('c5x.schema','2');localStorage.setItem('c5x.pilots',%s);localStorage.setItem('c5x.drones',%s);localStorage.setItem('c5x.tracks',%s);localStorage.setItem('c5mk.timer',%s)}" % tuple(json.dumps(json.dumps(x)) for x in [hist,{"theme":theme,"track":"t1"},[{"id":"pA","name":"Mathieu"}],[{"id":"d1","name":"Tinyhawk"}],[{"id":"t1","name":"Salon"}],{"pilots":[{"id":"pA","name":"Mathieu","mhz":5658,"drone":"d1"}]}]))
        pg = await ctx.new_page(); pg.errs=[]
        pg.on("pageerror", lambda e: pg.errs.append(str(e)+" @ "+(e.stack or "")[:300]))
        await pg.goto(URL, wait_until="commit"); await pg.wait_for_timeout(1500)
        E=pg.evaluate
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(1500)
        st=json.loads(await E("localStorage.getItem('c5x.coach')"))
        print("init state recos:", len(st['pilots']['pA']['recos']), "obs:", [o['id'] for o in st['pilots']['pA']['obs']])
        await E("document.querySelector('#c5xTabs [data-tab=coach]').click()"); await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"c_dash_{theme}.png", full_page=True)
        print("dash:", (await E("document.getElementById('c5xCoachBody').innerText")).replace("\n"," | ")[:500])
        for t in ["analysis","goals","progress"]:   # 1.0 RC : 4 onglets (programme avec les objectifs, recommandations avec l'analyse)
            await E(f"document.querySelector('[data-cotab={t}]').click()"); await pg.wait_for_timeout(250)
            await pg.screenshot(path=f"c_{t}_{theme}.png", full_page=True)
        # choose a goal
        await E("document.querySelector('[data-cotab=goals]').click()"); await pg.wait_for_timeout(200)
        await E("document.getElementById('coGType').value='regularity'; document.getElementById('coGType').dispatchEvent(new Event('change'))"); await pg.wait_for_timeout(200)
        await E("document.querySelector('#coGLevel [data-v=easy]').click()"); await pg.wait_for_timeout(200)
        print("goal preview:", await E("document.querySelector('.c5x-goal:last-of-type')?.innerText"))
        await E("document.getElementById('coGSet').click()"); await pg.wait_for_timeout(300)
        # start a program
        await E("document.querySelector('[data-cotab=goals]').click()"); await pg.wait_for_timeout(200)   # programme : dans Objectifs
        await E("document.querySelector('[data-prog=regularity]').click()"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"c_program2_{theme}.png", full_page=True)
        st=json.loads(await E("localStorage.getItem('c5x.coach')")); ps=st['pilots']['pA']
        print("goals:", [(g['type'],g['level'],g.get('program',False)) for g in ps['goals']], "program step", ps['program']['step'])
        # fly a session
        await E("document.querySelector('#c5xTabs [data-tab=chrono]').click()"); await pg.wait_for_timeout(300)
        await E("window.__peak=18; window.__laps=[4.3,4.35,4.28,4.32,4.3,4.33,4.29,4.31]; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(45000)
        await E("document.getElementById('btnStop').click()"); await pg.wait_for_timeout(1200)
        print("coach btn:", await E("!document.getElementById('c5xCoachBtn').hidden"))
        await pg.screenshot(path=f"c_results_{theme}.png", full_page=True)
        await E("document.getElementById('c5xCoachBtn').click()"); await pg.wait_for_timeout(400)
        print("report:", (await E("document.getElementById('c5xSheet').innerText")).replace("\n"," | ")[:900])
        await pg.set_viewport_size({"width":W,"height":2400}); await pg.wait_for_timeout(200)
        await pg.screenshot(path=f"c_report_{theme}.png")
        st=json.loads(await E("localStorage.getItem('c5x.coach')")); ps=st['pilots']['pA']
        print("after: done", [(g['type'],g['level']) for g in ps['done']], "program", ps['program']['step'], [h['result'] for h in ps['program']['history']], "levels", ps['levels'])
        print("errors", pg.errs); await b.close()
asyncio.run(main())
