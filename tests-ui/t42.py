import asyncio, json
from base import *
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx,pg = await page(b, {"theme":"neon"})
        E=pg.evaluate
        print("cfg ids:", await E("JSON.parse(localStorage.getItem('c5mk.timer')||'{}').pilots?.map(p=>p.id)"))
        await E("window.__peak=15; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(16000)
        live = await E("localStorage.getItem('__nativeLive')")
        L=json.loads(live); print("live laps:", [len(p['laps']) for p in L['pilots']], "mode", L['mode'], "pid", L['pilots'][0]['pid'])
        # simulate Android killing the app: new page on same context, no stop
        await pg.close()
        pg = await ctx.new_page(); pg.errs=[]
        pg.on("pageerror", lambda e: pg.errs.append(str(e)))
        await pg.goto("http://127.0.0.1:8766/timer.html", wait_until="commit"); await pg.wait_for_timeout(1500)
        E=pg.evaluate
        print("dialog:", await E("document.getElementById('c5xRecov')?.innerText.replace(/\\n+/g,' | ')"))
        await pg.screenshot(path="r_dialog_off.png")
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(2000)
        print("resume btn:", await E("!!document.getElementById('c5xRecRes')"))
        await pg.screenshot(path="r_dialog_on.png")
        await E("document.getElementById('c5xRecRes').click()"); await pg.wait_for_timeout(9000)
        live2=json.loads(await E("localStorage.getItem('__nativeLive')"))
        print("after resume laps:", [len(p['laps']) for p in live2['pilots']], "same id:", live2['id']==L['id'])
        await pg.screenshot(path="r_resumed.png")
        await E("document.getElementById('btnStop').click()"); await pg.wait_for_timeout(800)
        h=json.loads(await E("localStorage.getItem('c5x.history')"))
        print("history:", len(h), [ (s['id']==L['id'], s.get('status'), len(s['pilots'][0]['laps'])) for s in h])
        print("live cleared:", await E("localStorage.getItem('__nativeLive')"), await E("localStorage.getItem('c5x.live')"))
        # second scenario: kill, then save as interrupted
        await E("document.getElementById('c5xRestart')?.click()"); await pg.wait_for_timeout(300)
        await E("document.getElementById('btnStart').click()"); await pg.wait_for_timeout(12000)
        await pg.close(); pg = await ctx.new_page(); pg.errs=[]
        pg.on("pageerror", lambda e: pg.errs.append(str(e)))
        await pg.goto("http://127.0.0.1:8766/timer.html", wait_until="commit"); await pg.wait_for_timeout(1500)
        E=pg.evaluate
        await E("document.getElementById('c5xRecKeep').click()"); await pg.wait_for_timeout(300)
        await E("document.getElementById('c5xRecKeep')?.click()"); await pg.wait_for_timeout(300)
        h=json.loads(await E("localStorage.getItem('c5x.history')"))
        print("history2:", len(h), [s.get('status') for s in h])
        await E("document.querySelector('#c5xTabs [data-tab=hist]').click()"); await pg.wait_for_timeout(400)
        await E("document.querySelector('[data-htab=sessions]').click()"); await pg.wait_for_timeout(300)
        await pg.screenshot(path="r_sessions.png", full_page=True)
        print("errors:", pg.errs); await b.close()
asyncio.run(main())
