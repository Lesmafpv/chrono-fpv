# Le conseil « Petit circuit et petites gates (type RaceGOW) » a été retiré (1.1.2) : absent de Matériel et firmware,
# de Outils de diagnostic et de la page Chrono, antenne externe ou intégrée, aux petites largeurs aussi.
import asyncio
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for th,lang,w in [("neon","fr",360),("soleil","en",320),("osd","fr",320)]:
            ctx,pg=await page(b,{"theme":th,"uiLang":lang,"voiceLang":lang,"ant":"ext","antSet":True},w=w,h=760); E=pg.evaluate
            home=await E("document.body.innerText")
            check("RaceGOW" not in home and "Petit circuit" not in home and "Small track" not in home, f"{th} {lang} {w}px : page Chrono sans le conseil")
            for cat in ["hw","diag"]:
                await E(f"C5X.openSettings('{cat}')"); await pg.wait_for_timeout(500)
                for v in ["ext","int"]:
                    if cat=="hw": await E(f"document.querySelector('#c5xAnt [data-v={v}]').click()"); await pg.wait_for_timeout(300)
                    t=await E("document.body.innerHTML")
                    ov=await E("document.documentElement.scrollWidth>innerWidth")
                    check("c5xAntWarn" not in t and "RaceGOW" not in t and "Petit circuit" not in t and "Small track" not in t and not ov, f"{th} {lang} {w}px {cat}/{v} : conseil absent, débordement={ov}")
            check(not pg.errs, "aucune erreur "+str(pg.errs)); await ctx.close()
        await b.close()
    print("RESULT","OK" if ok else "FAIL")
asyncio.run(main())
