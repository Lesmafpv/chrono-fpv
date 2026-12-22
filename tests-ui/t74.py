# 1.0 RC : la C5 ne scanne pas les canaux des pilotes (commande perdue au démarrage) -> canaux renvoyés.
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
        n=lambda: E("__mocklog.filter(x=>x.startsWith('write:pilots')).length")
        n0=await n(); await pg.wait_for_timeout(2500)
        check(n0>=1 and await n()==n0, "canaux envoyés à la connexion, pas renvoyés tant que la C5 scanne les bons (%d)" % n0)
        await E("window.__mhz=5917"); await pg.wait_for_timeout(2600)
        n1=await n(); last=await E("__mocklog.filter(x=>x.startsWith('write:pilots')).pop()")
        check(n1==n0+1 or n1==n0+2, "C5 sur une autre liste : canaux renvoyés (%d -> %d)" % (n0,n1))
        check(last=="write:pilots 5658,5658,5658,5658,5658,5658,5658,5658", "contenu renvoyé : "+last)
        await pg.wait_for_timeout(2100); n2=await n()
        check(n2-n1<=1, "renvoi limité à une fois toutes les 2 s (%d en 2,1 s)" % (n2-n1))
        await E("window.__mhz=0"); await pg.wait_for_timeout(500); n3=await n(); await pg.wait_for_timeout(3000)
        check(await n()==n3, "plus de renvoi une fois la C5 sur les bons canaux")
        check(not pg.errs, "aucune erreur "+str(pg.errs)); await ctx.close(); await b.close()
    print("RESULT", "OK" if ok else "FAIL")
asyncio.run(main())
