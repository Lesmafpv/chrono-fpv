import asyncio, json, sys
from base import *
theme = sys.argv[1] if len(sys.argv)>1 else "neon"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # phone A with data
        ctx,pg = await page(b, {"theme":"osd"}, cfg={"pilots":[{"name":"Mathieu","mhz":5658},{"name":"Léo","mhz":5732}],"mode":"race","laps":4})
        E=pg.evaluate
        await E("localStorage.setItem('c5x.drones', JSON.stringify([{id:'d1',name:'Tinyhawk'}])); localStorage.setItem('c5x.tracks', JSON.stringify([{id:'t1',name:'Salon'}])); localStorage.setItem('c5x.fwApiKey','fgk_SECRET')")
        await E("document.getElementById('btnStart').click()"); await pg.wait_for_timeout(16000)
        await E("document.getElementById('btnStop').click()"); await pg.wait_for_timeout(600)
        await E("C5X.openSettings()"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"b_hub_{theme}.png", full_page=True)
        await E("C5X.openSettings('data')"); await pg.wait_for_timeout(300)
        await E("document.getElementById('bkSave').click()"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"b_data_{theme}.png", full_page=True)
        text = await E("window.__bkText")
        f=json.loads(text); print("exported keys", sorted(f['data'].keys()), "counts", f['counts'], "secret in file:", "fgk_SECRET" in text)
        ids_a = await E("JSON.parse(localStorage.getItem('c5x.pilots')).map(p=>p.id)")
        await ctx.close()
        # phone B: fresh install, different theme, no data
        ctx,pg = await page(b, {"theme":theme})
        E=pg.evaluate
        await E("C5X.openSettings('data')"); await pg.wait_for_timeout(300)
        await E("window.__pickText = %s; document.getElementById('bkPick').click()" % json.dumps(text)); await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"b_recap_{theme}.png", full_page=True)
        print("recap:", (await E("document.getElementById('c5xBk').children[1].innerText")).replace("\n"," | ")[:400])
        await E("document.getElementById('bkDo').click()"); await pg.wait_for_timeout(200)
        await E("document.getElementById('bkDo').click()"); await pg.wait_for_timeout(2500)
        print("after restore theme:", await E("JSON.parse(localStorage.getItem('c5x.prefs')).theme"), "ids same:", await E("JSON.parse(localStorage.getItem('c5x.pilots')).map(p=>p.id)") == ids_a,
              "hist", await E("JSON.parse(localStorage.getItem('c5x.history')).length"), "cfg pilots", await E("JSON.parse(localStorage.getItem('c5mk.timer')).pilots.map(p=>p.name+':'+p.id)"))
        print("toast:", await E("document.getElementById('c5xToast')?.textContent"))
        print("safety copies:", await E("Object.keys(localStorage).filter(k=>k.startsWith('__bk:avant'))"))
        await pg.screenshot(path=f"b_after_{theme}.png")
        # corrupted file
        await E("C5X.openSettings('data')"); await pg.wait_for_timeout(300)
        await E("window.__pickText = %s; document.getElementById('bkPick').click()" % json.dumps(text.replace("Mathieu","Mathieux",1))); await pg.wait_for_timeout(400)
        print("corrupt:", await E("document.querySelector('#c5xBk .c5x-warn')?.innerText"))
        print("errors", pg.errs); await b.close()
asyncio.run(main())
