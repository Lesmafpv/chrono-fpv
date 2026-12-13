import asyncio, json
from base import *
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx,pg = await page(b, {"theme":"oled","f1Start":False}, cfg={"pilots":[{"name":"Mathieu","mhz":5658}],"mode":"timed","timeMin":1,"laps":3})
        E=pg.evaluate
        await E("window.__peak=15; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(20000)
        L=json.loads(await E("localStorage.getItem('__nativeLive')")); print("elapsed", L['elapsedS'], "laps", len(L['pilots'][0]['laps']), "clock", await E("document.getElementById('runClock').textContent"))
        await pg.close(); pg=await ctx.new_page(); pg.errs=[]; pg.on("pageerror", lambda e: pg.errs.append(str(e)))
        await pg.goto("http://127.0.0.1:8766/timer.html", wait_until="commit"); await pg.wait_for_timeout(1500); E=pg.evaluate
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(2500)
        await E("document.getElementById('c5xRecRes').click()"); await pg.wait_for_timeout(1500)
        print("resumed clock", await E("document.getElementById('runClock').textContent"), "mode title", await E("document.getElementById('runWhat').textContent"))
        await pg.screenshot(path="r_timed_resume.png")
        await pg.wait_for_timeout(50000)
        h=json.loads(await E("localStorage.getItem('c5x.history')") or "[]")
        print("hist", [(s['id']==L['id'], s.get('status'), s['mode'], len(s['pilots'][0]['laps'])) for s in h], "live", await E("localStorage.getItem('c5x.live')"))
        print("errors", pg.errs); await b.close()
asyncio.run(main())
