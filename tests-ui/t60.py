# Vitesse de la voix du tutoriel : 1,3 par défaut ; ancien défaut 1,0 enregistré -> 1,3 ; choix gardé.
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
async def run(b, tuto):
    ctx=await b.new_context(user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":400,"height":860}); await ctx.add_init_script(MOCK)
    if tuto is not None: await ctx.add_init_script("if(!sessionStorage.getItem('__s')){sessionStorage.setItem('__s','1');localStorage.setItem('c5x.tuto',%s)}" % json.dumps(json.dumps(tuto)))
    pg=await ctx.new_page(); await pg.goto("http://127.0.0.1:8766/timer.html"); await pg.wait_for_timeout(1500)
    await pg.evaluate("C5Tuto.start(0)"); await pg.wait_for_timeout(400)
    r=await pg.evaluate("window.__tutoRate"); s=await pg.evaluate("JSON.parse(localStorage.getItem('c5x.tuto'))")
    await pg.evaluate("C5Tuto.quit(); C5X.openSettings('about')"); await pg.wait_for_timeout(300)
    out=await pg.evaluate("document.getElementById('c5xTutRateOut').textContent")
    await ctx.close(); return r,s,out
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        r,s,o=await run(b,None); check(abs(r-1.3)<.01 and o=="1,3 ×","nouvelle installation : ×1,3 ("+o+")")
        r,s,o=await run(b,{"state":"done","step":0,"voice":True,"rate":1}); check(abs(r-1.3)<.01 and s["rate"]==1.3,"ancien défaut 1,0 enregistré : passe à 1,3")
        r,s,o=await run(b,{"state":"done","rate":1.1,"v":2}); check(abs(r-1.1)<.01,"vitesse choisie (1,1) : gardée")
        r,s,o=await run(b,{"state":"done","rate":1,"v":2}); check(abs(r-1.0)<.01,"1,0 choisi exprès après le changement : gardé")
        await b.close()
    print("TOUT OK" if ok else "ÉCHECS")
asyncio.run(main())
