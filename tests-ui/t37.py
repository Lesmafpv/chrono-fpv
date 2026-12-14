import asyncio
from base import *
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx,pg = await page(b, {"theme":"neon"})
        E=pg.evaluate
        await E("C5X.openSettings('timing')"); await pg.wait_for_timeout(300)
        await E("document.getElementById('btnCalib').click()"); await pg.wait_for_timeout(500)
        print("calib open:", await E("!document.getElementById('calib').hidden"))
        await pg.screenshot(path="q_cal.png")
        print("back:", await E("C5X.back()")); await pg.wait_for_timeout(300)
        print("calib closed:", await E("document.getElementById('calib').hidden"), "still in timing:", await E("document.querySelector('#c5xPrefs .c5x-top h1').textContent"), await E("!document.getElementById('c5xPrefs').hidden"))
        await E("document.querySelector('#c5xTabs [data-tab=hist]').click()"); await pg.wait_for_timeout(300)
        print("hist; signal parent:", await E("document.getElementById('signalCard').parentNode.id"), "park has:", await E("[...document.getElementById('c5xPark').children].map(e=>e.id||e.tagName)"))
        await E("document.querySelector('#c5xTabs [data-tab=prefs]').click()"); await pg.wait_for_timeout(300)
        print("prefs tab -> hub:", await E("!!document.querySelector('.c5x-hub')"))
        await E("document.querySelector('#c5xTabs [data-tab=chrono]').click()"); await pg.wait_for_timeout(300)
        print("chrono: setup visible", await E("!document.getElementById('scrSetup').hidden"), "signal parent", await E("document.getElementById('signalCard').parentNode.id"), "hidden", await E("document.getElementById('signalCard').hidden"))
        await E("C5X.openSettings('pilots')"); await E("document.querySelector('#segSens')"); 
        await E("window.__peak=30"); await pg.wait_for_timeout(5000)
        print("seen in pilots page:", await E("[...document.querySelectorAll('#pilotList .seen')].map(x=>x.textContent)"))
        print(pg.errs); await b.close()
asyncio.run(main())
