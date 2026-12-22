# Conseil « Petit circuit et petites gates (type RaceGOW) » : retiré en 1.1.2 (b30d787), remis à la demande (6e/7e lot) à sa place d'origine :
# Réglages › Matériel et firmware › Antenne de la C5-Zero, affiché quand l'antenne externe (IPEX) est choisie ; texte d'origine (Git ebba0cc).
# Absent de la page Chrono et de Outils de diagnostic.
import asyncio
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
VIS="(()=>{const e=document.getElementById('c5xAntWarn');return !!e&&!e.hidden&&e.offsetHeight>0})()"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for th,lang,w in [("neon","fr",360),("soleil","en",320),("osd","fr",320)]:
            ctx,pg=await page(b,{"theme":th,"uiLang":lang,"voiceLang":lang,"ant":"ext","antSet":True},w=w,h=760); E=pg.evaluate
            home=await E("document.body.innerText")
            check("RaceGOW" not in home and "Petit circuit" not in home and "Small track" not in home, f"{th} {lang} {w}px : page Chrono sans le conseil")
            await E("C5X.openSettings('diag')"); await pg.wait_for_timeout(500)
            check("c5xAntWarn" not in await E("document.body.innerHTML"), f"{th} {lang} {w}px : Outils de diagnostic sans le conseil")
            await E("C5X.openSettings('hw')"); await pg.wait_for_timeout(500)
            for v,want in [("ext",True),("int",False),("ext",True)]:
                await E(f"document.querySelector('#c5xAnt [data-v={v}]').click()"); await pg.wait_for_timeout(300)
                ov=await E("document.documentElement.scrollWidth>innerWidth")
                check(await E(VIS)==want and not ov, f"{th} {lang} {w}px antenne {v} : conseil {'visible' if want else 'masqué'}, débordement={ov}")
            t=await E("document.getElementById('c5xAntWarn').innerText")
            key=("Petit circuit et petites gates (type RaceGOW)","Laisse la prise IPEX sans antenne","Pour un grand circuit") if lang=="fr" else ("Small track and small gates (RaceGOW type)","Leave the IPEX socket without an antenna","For a large track")
            check(all(k in t for k in key), f"{th} {lang} {w}px : texte d'origine (petit circuit ; grand circuit = antenne 5,8 GHz)")
            if th=="neon": await E("document.getElementById('c5xAntWarn').scrollIntoView({block:'center'})"); await pg.screenshot(path="/tmp/t51_ipex.png")
            check(not pg.errs, "aucune erreur "+str(pg.errs)); await ctx.close()
        await b.close()
    print("RESULT","OK" if ok else "FAIL")
asyncio.run(main())
