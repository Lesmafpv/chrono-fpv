# 1.1.1 : installateur de firmware -> conseil de vérifier s'il existe un firmware modifié (« custom »).
import asyncio
from base import *
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for lang,w in [("fr",400),("en",320)]:
            ctx,pg=await page(b,{"uiLang":lang,"voiceLang":lang},w=w,h=860); E=pg.evaluate
            idx=open("/home/claude/chrono-fpv/app/src/main/assets/firmwares/index.json").read()
            await E("(j)=>{ C5Native.flashBundled=()=>j; }", idx)
            await E("C5Flash.open({board:'c5zero'})"); await pg.wait_for_timeout(800)
            t=await E("document.getElementById('c5fCustomTip').innerText")
            ov=await E("document.documentElement.scrollWidth>innerWidth || document.getElementById('c5xFlash').scrollWidth>innerWidth")
            good=("firmware modifié (« custom »)" in t and "FPVGate C5MK modifié" in t) if lang=="fr" else ("“custom”" in t and "Modified FPVGate C5MK" in t)
            print(("OK  " if good and not ov and not pg.errs else "FAIL")+f" installateur {lang} {w}px : conseil firmware custom affiché ({t[:70]}…) overflow={ov} {pg.errs}")
            if lang=="fr": await pg.screenshot(path="shots/flash_tip.png")
            await ctx.close()
        await b.close()
asyncio.run(main())
