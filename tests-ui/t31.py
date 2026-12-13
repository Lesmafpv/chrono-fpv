import asyncio
from base import *
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx,pg = await page(b, {"theme":"oled","uiLang":"en","voiceLang":"en"})
        E=pg.evaluate
        await E("C5X.openSettings('display')"); await pg.wait_for_timeout(500)
        t = await E("document.getElementById('c5xPrefsBody').innerText")
        import re
        for k in ["F1","Full screen","Vibrate","sideways","Pure black","Départ","Plein","Tourne"]: print(k, k in t)
        # F1 off -> classic countdown
        await E("document.getElementById('c5xF1Chk').click()")
        print("f1Start pref:", await E("C5X.pref('f1Start')"))
        await E("document.querySelector('#c5xTabs [data-tab=chrono]').click()")
        await E("document.querySelector('#segMode [data-v=race]').click()"); await E("document.getElementById('btnStart').click()"); await pg.wait_for_timeout(1200)
        print("classic countdown:", await E("document.getElementById('countdown').className + '|' + document.getElementById('countdown').textContent"))
        await pg.wait_for_timeout(3000)
        await E("document.getElementById('btnStop').click()"); await pg.wait_for_timeout(300)
        # stop during F1 lights
        await E("C5X.openSettings('display')"); await E("document.getElementById('c5xF1Chk').click()"); await E("document.querySelector('#c5xTabs [data-tab=chrono]').click()")
        await E("document.getElementById('btnSetup').click()"); await pg.wait_for_timeout(200)
        await E("document.getElementById('btnStart').click()"); await pg.wait_for_timeout(2500)
        await E("document.getElementById('btnStop').click()"); await pg.wait_for_timeout(2500)
        print("after stop during lights: hidden", await E("document.getElementById('countdown').hidden"), "screen results", await E("!document.getElementById('scrResults').hidden"))
        print("errors", pg.errs)
        await b.close()
asyncio.run(main())
