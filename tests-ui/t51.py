import asyncio
from base import *
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for th,lang,w in [("neon","fr",360),("soleil","en",320),("osd","fr",320)]:
            ctx,pg=await page(b,{"theme":th,"uiLang":lang,"voiceLang":lang,"ant":"ext","antSet":True},w=w,h=760); E=pg.evaluate
            await E("C5X.openSettings('hw')"); await pg.wait_for_timeout(400)
            await E("document.getElementById('c5xAntWarn').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(200)
            vis=await E("!document.getElementById('c5xAntWarn').hidden"); ov=await E("document.documentElement.scrollWidth>innerWidth")
            await pg.screenshot(path=f"shots/ant_{th}_{lang}.png")
            await E("document.querySelector('#c5xAnt [data-v=int]').click()"); await pg.wait_for_timeout(300)
            hid=await E("!document.getElementById('c5xAntWarn') || document.getElementById('c5xAntWarn').hidden")
            print(th,lang,w,"visible ext:",vis,"hidden int:",hid,"overflow:",ov,pg.errs); await ctx.close()
        await b.close()
asyncio.run(main())
