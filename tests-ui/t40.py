import asyncio, sys
from base import *
mode = sys.argv[1]; lang = sys.argv[2] if len(sys.argv)>2 else "fr"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx,pg = await page(b, {"theme":"neon","uiLang":lang,"voiceLang":lang,"f1Start":False})
        E=pg.evaluate
        await E(f"document.querySelector('#segMode [data-v={mode}]').click()")
        await E("document.getElementById('timeMinus').click(); document.getElementById('timeMinus').click()")  # 1 min
        await pg.wait_for_timeout(200)
        await pg.screenshot(path=f"m_setup_{mode}.png")
        print("hint:", await E("document.getElementById('modeHint').textContent"), "| time:", await E("document.getElementById('timeOut').textContent"), "| timeBox hidden:", await E("document.getElementById('timeBox').hidden"))
        await E("window.__peak=15; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(4500)
        print("runWhat:", await E("document.getElementById('runWhat').textContent"), "clock:", await E("document.getElementById('runClock').textContent"))
        await pg.wait_for_timeout(30000)
        print("at ~34s clock:", await E("document.getElementById('runClock').textContent"))
        await pg.screenshot(path=f"m_run_{mode}.png")
        for k in range(40):
            if await E("!document.getElementById('scrResults').hidden"): break
            await pg.wait_for_timeout(1000)
        print("results shown:", await E("!document.getElementById('scrResults').hidden"))
        await pg.screenshot(path=f"m_res_{mode}.png", full_page=True)
        print([x for x in await E("__mocklog") if x.startswith("speak")][-8:])
        h = await E("JSON.parse(localStorage.getItem('c5x.history'))")
        print("hist:", h[-1]["mode"], h[-1].get("timeMin"), [len(p['laps']) for p in h[-1]['pilots']])
        print(pg.errs); await b.close()
asyncio.run(main())
