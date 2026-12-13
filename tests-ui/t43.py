import asyncio, json, time, random, sys
from base import *
theme = sys.argv[1] if len(sys.argv)>1 else "neon"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        now=int(time.time()*1000); random.seed(5)
        hist=[]
        for k in range(8):
            d=now-86400000*(12-k)
            # Mathieu: steady; Léo: same best, erratic
            m=[round(4.2+random.uniform(0,0.35)-0.03*k,2) for _ in range(9)]
            l=[round(4.2+random.choice([0,0.1,0.9,1.6,0.4,2.2])-0.03*k,2) for _ in range(9)]
            m[0]=l[0]=round(4.15-0.03*k,2)
            hist.append({"id":d,"date":d,"mode":"practice","track":"t1","trackName":"Salon",
              "pilots":[{"name":"Mathieu","ch":"R1","mhz":5658,"laps":m,"droneName":"Tinyhawk","drone":"d1","total":None},
                        {"name":"Léo","ch":"R3","mhz":5732,"laps":l,"droneName":"Meteor","drone":"d2","total":None}]})
        hist.append({"id":now-1000,"date":now-1000,"mode":"race","lapsToWin":3,"track":"t2","trackName":"Garage",
              "pilots":[{"name":"Mathieu","ch":"R1","mhz":5658,"laps":[5.1,5.0,5.3],"droneName":"Tinyhawk","drone":"d1","total":15.4}]})
        cfg={"pilots":[{"name":"Mathieu","mhz":5658,"drone":"d1"},{"name":"Léo","mhz":5732,"drone":"d2"}],"mode":"practice","laps":3}
        ctx = await b.new_context(user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":400,"height":860}, device_scale_factor=2)
        await ctx.add_init_script(MOCK)
        await ctx.add_init_script("if(!localStorage.getItem('__seeded')){localStorage.setItem('__seeded','1');localStorage.setItem('c5x.history',%s);localStorage.setItem('c5mk.timer',%s);localStorage.setItem('c5x.drones',%s);localStorage.setItem('c5x.tracks',%s);localStorage.setItem('c5x.prefs',%s)}" % tuple(json.dumps(json.dumps(x)) for x in [hist,cfg,[{"id":"d1","name":"Tinyhawk"},{"id":"d2","name":"Meteor"}],[{"id":"t1","name":"Salon"},{"id":"t2","name":"Garage"}],{"theme":theme}]))
        pg = await ctx.new_page(); pg.errs=[]
        pg.on("pageerror", lambda e: pg.errs.append(str(e)+" @ "+(e.stack or "")[:300]))
        await pg.goto("http://127.0.0.1:8766/timer.html", wait_until="commit"); await pg.wait_for_timeout(1500)
        E=pg.evaluate
        print("schema", await E("localStorage.getItem('c5x.schema')"), "registry", await E("localStorage.getItem('c5x.pilots')"))
        print("cfg ids", await E("JSON.parse(localStorage.getItem('c5mk.timer')).pilots.map(p=>p.id)"))
        h=json.loads(await E("localStorage.getItem('c5x.history')"))
        print("pids", set((p['pid'],p.get('pidBy')) for s in h for p in s['pilots']))
        print("backups", [x for x in await E("__mocklog") if x.startswith("backup")], "bak-v1:", bool(await E("localStorage.getItem('c5x.history.bak-v1')")))
        await E("document.querySelector('#c5xTabs [data-tab=hist]').click()"); await pg.wait_for_timeout(500)
        await pg.screenshot(path=f"o_overview_{theme}.png", full_page=True)
        await E("document.querySelector('[data-htab=progress]').click()"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"o_progress_{theme}.png", full_page=True)
        await E("document.querySelector('[data-htab=compare]').click()"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"o_compare_{theme}.png", full_page=True)
        print("cmp:", (await E("document.querySelector('.c5x-cmp')?.innerText")).replace("\n"," | ")[:500])
        await E("document.getElementById('hfTrack').value='*'; document.getElementById('hfTrack').dispatchEvent(new Event('change'))"); await pg.wait_for_timeout(300)
        print("warns:", await E("[...document.querySelectorAll('.c5x-warn')].map(e=>e.innerText)"))
        await E("document.querySelector('#cmpKind [data-v=drone]').click()"); await pg.wait_for_timeout(300)
        print("drone opts:", await E("[...document.getElementById('cmpA').options].map(o=>o.text)"))
        await E("document.querySelector('[data-htab=records]').click()"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"o_records_{theme}.png", full_page=True)
        # rename pilot in cfg via the timer page and check history keeps
        await E("C5X.openSettings('pilots')"); await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"o_reg_{theme}.png", full_page=True)
        print("reg:", (await E("document.getElementById('c5xRegBox').innerText")).replace("\n"," | ")[:400])
        print("errors:", pg.errs); await b.close()
asyncio.run(main())
