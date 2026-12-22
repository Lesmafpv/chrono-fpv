# 1.1.2 (10e série) : version du firmware introuvable en Bluetooth -> relances, puis « scan off / status / scan on » hors séance.
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
async def go(b, link, running):
    ctx = await b.new_context(locale="fr-FR", user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":400,"height":860})
    await ctx.add_init_script(MOCK)
    await ctx.add_init_script("window.__transport='%s'; window.__bleAddr='AA:BB'; window.__noFw=true; localStorage.setItem('c5x.tuto',JSON.stringify({state:'skipped',v:2})); localStorage.setItem('c5x.prefs',JSON.stringify({theme:'neon',link:'%s'}))" % (link, link))
    pg=await ctx.new_page(); pg.errs=[]; pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    await pg.goto(URL); await pg.wait_for_timeout(1800)
    await pg.evaluate("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(1500)
    if running: await pg.evaluate("window.C5X.hooks(Object.assign({}, C5X.hooksRef(), {isRunning:()=>true}))")
    await pg.wait_for_timeout(15000)
    log=await pg.evaluate("__mocklog")
    return ctx, pg, log
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx,pg,log=await go(b,"ble",False)
        n=log.count("write:status")
        check(n>=4, f"status redemandé plusieurs fois ({n})")
        i=[k for k,x in enumerate(log) if x=="write:scan off"]
        check(bool(i) and log[i[0]+1]=="write:status" and "write:scan on" in log[i[0]+2:i[0]+4], f"hors séance : scan off -> status -> scan on {log[i[0]-1:i[0]+4] if i else ''}")
        check(len(i)<=3, f"pas plus de 3 interruptions ({len(i)})")
        check(not pg.errs, f"aucune erreur JS {pg.errs[:2]}")
        await ctx.close()
        ctx,pg,log=await go(b,"ble",True)
        check("write:scan off" not in log and log.count("write:status")>=3, f"en séance : jamais de scan off ({log.count('write:status')} status)")
        await ctx.close()
        ctx,pg,log=await go(b,"usb",False)
        check("write:scan off" not in log, "câble USB : pas de scan off")
        await ctx.close(); await b.close()
    print("RESULT", "OK" if ok else "FAIL")
asyncio.run(main())
