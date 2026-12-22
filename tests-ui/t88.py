# 1.1.2 (10e série) : voyant de qualité de la liaison Bluetooth dans l'en-tête (couleur selon signal et pertes).
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
INFO="bridge ble 9 rate auto mtu 247 in 100 out 100 drops %d budget %d wifi 0 itvl 15 nerr %d sent 1 lps 71000 crc 0 merge 1/8 txp 3 auto rssi %d ota 1 c5ota 1"
async def run(b, link):
    ctx = await b.new_context(locale="fr-FR", user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":400,"height":860})
    await ctx.add_init_script(MOCK)
    await ctx.add_init_script("window.__transport='%s'; window.__bleAddr='AA:BB'; window.__info=%s; localStorage.setItem('c5x.tuto',JSON.stringify({state:'skipped',v:2})); localStorage.setItem('c5x.prefs',JSON.stringify({theme:'neon',link:'%s'}))" % (link, json.dumps(INFO % (0,40000,0,-50)), link))
    pg=await ctx.new_page(); pg.errs=[]; pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    await pg.goto(URL); await pg.wait_for_timeout(1800)
    await pg.evaluate("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(2500)
    return ctx, pg
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx,pg=await run(b,"ble"); E=pg.evaluate
        cls=lambda: E("(document.querySelector('#c5xPill .bq')||{}).className||''")
        vis=lambda: E("(()=>{const e=document.querySelector('#c5xPill .bq');return !!e&&!e.hidden&&e.getBoundingClientRect().width>0})()")
        await pg.wait_for_timeout(7000)
        check(await vis(), "voyant visible en Bluetooth, à côté des barres")
        check("q4" in await cls(), f"−50 dBm sans perte : excellente (verte) [{await cls()}]")
        check("excellente" in await E("document.querySelector('#c5xPill .bq').title"), "info-bulle : excellente")
        check((await E("document.querySelector('#c5xPill .bq').textContent")).strip()=="BT", "encart libellé BT")
        check(await E("(()=>{const g=document.querySelector('#c5xPill .grp');return !!g&&!!g.querySelector('.sig')&&!!g.querySelector('.ant')&&g.nextElementSibling.classList.contains('sep2')&&g.nextElementSibling.nextElementSibling.classList.contains('bq')})()"), "barres collées à l'antenne, encart BT séparé après")
        await pg.screenshot(path="/tmp/t88-pill.png", clip={"x":0,"y":0,"width":400,"height":120})
        for rssi,q,name in ((-65,"q3","bonne"),(-75,"q2","moyenne"),(-85,"q1","faible"),(-95,"q0","mauvaise")):
            await E("window.__info=%s" % json.dumps(INFO % (0,40000,0,rssi))); await pg.wait_for_timeout(6800)
            check(q in await cls() and name in await E("document.querySelector('#c5xPill .bq').title"), f"{rssi} dBm : {name} ({q}) [{await cls()}]")
        # pertes : bon signal mais notifications en erreur + mesures abandonnées -> descend de 2 niveaux
        await E("window.__info=%s" % json.dumps(INFO % (0,40000,0,-50))); await pg.wait_for_timeout(6800)
        await E("window.__info=%s" % json.dumps(INFO % (5,40000,3,-50))); await pg.wait_for_timeout(6800)
        t=await E("document.querySelector('#c5xPill .bq').title")
        check("q2" in await cls() and "retransmissions" in t and "abandonnées" in t, f"pertes : excellente -> moyenne avec explication [{await cls()}] {t}")
        await E("window.__info=%s" % json.dumps(INFO % (5,40000,3,-50))); await pg.wait_for_timeout(6800)
        check("q4" in await cls(), f"plus de pertes : retour à excellente [{await cls()}]")
        check(not pg.errs, f"aucune erreur JS {pg.errs[:2]}")
        await ctx.close()
        ctx,pg=await run(b,"usb"); E=pg.evaluate
        await pg.wait_for_timeout(4000)
        check(not await E("(()=>{const e=document.querySelector('#c5xPill .bq');return !!e&&!e.hidden})()"), "câble USB : pas de voyant Bluetooth")
        await ctx.close(); await b.close()
    print("RESULT", "OK" if ok else "FAIL")
asyncio.run(main())
