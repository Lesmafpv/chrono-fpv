import asyncio, sys
from base import *
theme = sys.argv[1] if len(sys.argv)>1 else "neon"
lang = sys.argv[2] if len(sys.argv)>2 else "fr"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx,pg = await page(b, {"theme":theme, "uiLang":lang, "voiceLang":lang})
        E=pg.evaluate
        await pg.screenshot(path=f"h_setup_{theme}.png")
        await E("window.__peak=15; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(15500)
        await pg.screenshot(path=f"h_run_{theme}.png")
        # catch a best-lap banner
        for k in range(60):
            if await E("!!document.querySelector('#c5xBanner.on')"): break
            await pg.wait_for_timeout(200)
        await pg.wait_for_timeout(250)
        await pg.screenshot(path=f"h_best_{theme}.png")
        await pg.set_viewport_size({"width":860,"height":400}); await pg.wait_for_timeout(1200)
        await pg.screenshot(path=f"h_pit_{theme}.png")
        await pg.set_viewport_size({"width":400,"height":860}); await pg.wait_for_timeout(300)
        await E("document.getElementById('btnStop').click()"); await pg.wait_for_timeout(600)
        await pg.screenshot(path=f"h_res_{theme}.png", full_page=True)
        await E("document.getElementById('c5xShare').click()"); await pg.wait_for_timeout(1500)
        print("shared:", await E("window.__shared"))
        log = await E("__mocklog")
        print([x for x in log if x.startswith(("vib","imm","share"))][:14])
        print("errors:", pg.errs)
        await b.close()
asyncio.run(main())
