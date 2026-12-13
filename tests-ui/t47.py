import asyncio, json, time, random
from base import *
import sys
THEMES=sys.argv[1].split(",")
SIZES=[(320,640),(360,780),(412,915),(860,400),(800,1280)]
now=int(time.time()*1000); random.seed(2)
hist=[]
for k in range(6):
    d=now-86400000*(8-k)
    hist.append({"id":d,"date":d,"schema":2,"status":"completed","mode":"practice","track":"t1","trackName":"Salon",
      "pilots":[{"pid":"pA","name":"Mathieu","ch":"R1","mhz":5658,"laps":[round(4+random.random(),2) for _ in range(10)],"drone":"d1","droneName":"Tinyhawk","total":None},
                {"pid":"pB","name":"Léo","ch":"R3","mhz":5732,"laps":[round(4+random.random()*2,2) for _ in range(10)],"drone":"d2","droneName":"Meteor","total":None}]})
async def check(pg, tag):
    ov = await pg.evaluate("[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect(); return r.width>0 && r.right>innerWidth+2 && getComputedStyle(e).position!=='fixed' && !e.closest('svg') && !e.closest('#c5xPark') && !e.closest('[hidden]')}).slice(0,3).map(e=>e.tagName+'#'+e.id+'.'+String(e.className).slice(0,30)+':'+Math.round(e.getBoundingClientRect().right))")
    sw = await pg.evaluate("document.documentElement.scrollWidth - innerWidth")
    small = await pg.evaluate("[...document.querySelectorAll('button')].filter(b=>{const r=b.getBoundingClientRect(); return r.width>0 && r.height>0 && r.height<36 && !b.closest('[hidden]') && !b.closest('#c5xPark') && !b.closest('svg')}).slice(0,4).map(b=>(b.id||b.className||b.textContent).toString().slice(0,24)+':'+Math.round(b.getBoundingClientRect().height))")
    if sw>2 or ov: print("  OVERFLOW", tag, sw, ov, flush=True)
    return small
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        smalls=set()
        for th in THEMES:
            for (w,h) in SIZES:
                ctx = await b.new_context(user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":w,"height":h}, device_scale_factor=2)
                await ctx.add_init_script(MOCK)
                await ctx.add_init_script("if(!sessionStorage.getItem('__s')){sessionStorage.setItem('__s','1');localStorage.setItem('c5x.history',%s);localStorage.setItem('c5x.prefs',%s);localStorage.setItem('c5x.schema','2');localStorage.setItem('c5x.pilots',%s);localStorage.setItem('c5x.drones',%s);localStorage.setItem('c5x.tracks',%s);localStorage.setItem('c5mk.timer',%s)}" % tuple(json.dumps(json.dumps(x)) for x in [hist,{"theme":th},[{"id":"pA","name":"Mathieu"},{"id":"pB","name":"Léo"}],[{"id":"d1","name":"Tinyhawk"},{"id":"d2","name":"Meteor"}],[{"id":"t1","name":"Salon"}],{"pilots":[{"id":"pA","name":"Mathieu","mhz":5658,"drone":"d1"},{"id":"pB","name":"Léo","mhz":5732,"drone":"d2"}]}]))
                pg = await ctx.new_page(); pg.errs=[]
                pg.on("pageerror", lambda e: pg.errs.append(str(e)))
                await pg.goto("http://127.0.0.1:8766/timer.html", wait_until="commit"); await pg.wait_for_timeout(1200)
                E=pg.evaluate
                await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(1300)
                tag=f"{th}-{w}x{h}"
                smalls.update(await check(pg, tag+"-setup"))
                if (w,h)==(360,780): await pg.screenshot(path=f"u_setup_{th}.png")
                await E("C5X.openSettings()"); await pg.wait_for_timeout(250); smalls.update(await check(pg, tag+"-hub"))
                for c in ["timing","pilots","display","osd","hw","data","about"]:
                    await E(f"C5X.openSettings('{c}')"); await pg.wait_for_timeout(150); smalls.update(await check(pg, tag+"-"+c))
                await E("document.querySelector('#c5xTabs [data-tab=hist]').click()"); await pg.wait_for_timeout(250)
                for t in ["overview","progress","compare","records","reception","sessions"]:
                    await E(f"document.querySelector('[data-htab={t}]').click()"); await pg.wait_for_timeout(150); smalls.update(await check(pg, tag+"-h-"+t))
                    if (w,h)==(360,780) and t in ("overview","compare"): await pg.screenshot(path=f"u_{t}_{th}.png", full_page=True)
                await E("document.querySelector('#c5xTabs [data-tab=coach]').click()"); await pg.wait_for_timeout(250)
                for t in ["dash","analysis","goals","program","progress","recos"]:
                    await E(f"document.querySelector('[data-cotab={t}]').click()"); await pg.wait_for_timeout(150); smalls.update(await check(pg, tag+"-c-"+t))
                    if (w,h)==(360,780) and t in ("dash","goals"): await pg.screenshot(path=f"u_c{t}_{th}.png", full_page=True)
                await E("document.querySelector('#c5xTabs [data-tab=timer]')?.click() || C5X.back()"); await pg.wait_for_timeout(300)
                await E("C5X.back && C5X.back()"); await pg.wait_for_timeout(200)
                if pg.errs: print("ERR", tag, pg.errs[:3])
                await ctx.close()
            print(th, "done", flush=True)
        print("small buttons:", sorted(smalls)[:20])
        await b.close()
asyncio.run(main())
