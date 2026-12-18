# 1.0 RC : niveau C5 affiché en USB (calculé comme le boîtier Bluetooth) dans Matériel.
import asyncio
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx,pg=await page(b); E=pg.evaluate
        await pg.wait_for_timeout(1500)
        await E("C5X.openSettings('hw')"); await pg.wait_for_timeout(6500)
        t=await E("document.getElementById('c5xLinkInfo').innerText")
        check("C5 connectée en USB" in t, "USB connecté")
        lv=await E("(()=>{const k=[...document.querySelectorAll('#c5xLinkInfo .c5x-kv')].find(x=>x.innerText.includes('Niveau C5'));return k?k.querySelector('b').innerText:''})()")
        check(lv.endswith(" dB"), "niveau C5 affiché en USB ("+lv+")")
        check(not pg.errs, "aucune erreur "+str(pg.errs)); await ctx.close(); await b.close()
    print("RESULT", "OK" if ok else "FAIL")
asyncio.run(main())
