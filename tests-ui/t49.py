import asyncio
from base import *
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for th in ["neon","oled","osd","soleil","classique"]:
            ctx,pg = await page(b, {"theme":th}, w=360, h=700)
            E=pg.evaluate
            await pg.screenshot(path=f"beta_{th}.png", clip={"x":0,"y":0,"width":360,"height":60})
            if th=="neon":
                await E("C5X.openSettings('about')"); await pg.wait_for_timeout(400)
                print((await E("document.getElementById('c5xPrefsBody').innerText"))[:300].replace("\n"," | "))
                await pg.screenshot(path="beta_about.png")
                await E("C5X.openSettings()"); await pg.wait_for_timeout(300)
                print("hub about:", await E("[...document.querySelectorAll('.c5x-hub button, .c5x-hub a')].map(x=>x.innerText).join(' / ').slice(-120)"))
            print(th, pg.errs); await ctx.close()
        await b.close()
asyncio.run(main())
