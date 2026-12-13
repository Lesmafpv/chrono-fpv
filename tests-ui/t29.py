import asyncio, sys, base64
from base import *
theme = sys.argv[1]; lang = sys.argv[2]; npil = int(sys.argv[3])
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        cfg = None
        ctx,pg = await page(b, {"theme":theme, "uiLang":lang, "voiceLang":lang})
        E=pg.evaluate
        # race mode, n pilots
        await E("document.querySelector('#segMode [data-v=race]').click()")
        for k in range(3): await E("document.getElementById('lapsPlus').click()")
        for k in range(npil-1): await E("document.getElementById('btnAddPilot').click()")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"r_setup_{theme}_{lang}.png")
        await E("window.__peak=15; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(4300)
        await pg.screenshot(path=f"r_f1_{theme}_{lang}.png")
        print("osd countdown:", await E("document.getElementById('countdown').dataset.osd"))
        await pg.wait_for_timeout(16000)
        await pg.screenshot(path=f"r_run_{theme}_{lang}.png")
        await pg.set_viewport_size({"width":860,"height":400}); await pg.wait_for_timeout(800)
        await pg.screenshot(path=f"r_pit_{theme}_{lang}.png")
        await pg.set_viewport_size({"width":400,"height":860}); await pg.wait_for_timeout(300)
        await E("document.getElementById('btnStop').click()"); await pg.wait_for_timeout(600)
        await pg.screenshot(path=f"r_res_{theme}_{lang}.png", full_page=True)
        await E("document.getElementById('c5xShare').click()"); await pg.wait_for_timeout(2500)
        img = await E("window.__img")
        if img: open(f"r_img_{theme}_{lang}.png","wb").write(base64.b64decode(img))
        print([x for x in await E("__mocklog") if x.startswith(("speak","imm"))][:10])
        print("errors:", pg.errs)
        await b.close()
asyncio.run(main())
