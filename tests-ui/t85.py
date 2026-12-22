# 1.1.2 (8e série) : les trois intitulés de la page Chrono (« Paramètres de session », « Mode de session »,
# « Calibrer la gate ou utiliser un preset ») ont la même présentation : police de « Mode de session », flèche, couleur d'accent.
import asyncio
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
SEL={"Paramètres de session":"#c5xQuick > h2","Mode de session":"#c5xHomeMode > .c5x-httl","Calibrer la gate ou utiliser un preset":"#c5xHomeDetect > h2"}
INFO="""(s=>{const e=document.querySelector(s);if(!e)return null;const c=getComputedStyle(e),sv=e.querySelector('svg'),r=sv&&sv.getBoundingClientRect(),eb=e.getBoundingClientRect(),p=e.parentElement.getBoundingClientRect();
 const acc=getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
 return {txt:e.innerText.trim(),font:c.fontFamily,size:c.fontSize,weight:c.fontWeight,tt:c.textTransform,ls:c.letterSpacing,color:c.color,svgColor:sv?getComputedStyle(sv).color:null,svgFirst:!!sv&&e.firstElementChild===sv,w:r&&Math.round(r.width),h:r&&Math.round(r.height),
  svgPath:sv&&sv.innerHTML,gap:r&&Math.round(e.querySelector('svg+*')?0:0),left:Math.round(eb.left-p.left),acc}})"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for th in ["neon","competition","classique","soleil","oled","osd"]:
            for w in (320,400):
                ctx,pg=await page(b,{"theme":th,"uiLang":"fr"},w,860); E=pg.evaluate; await pg.wait_for_timeout(1000)
                inf={k:await E(INFO+"(%r)"%v) for k,v in SEL.items()}
                ref=inf["Mode de session"]
                check(all(inf.values()) and all(i["txt"]==k for k,i in inf.items()), f"{th} {w}px : les 3 intitulés présents, textes inchangés")
                same=all(i["font"]==ref["font"] and i["size"]==ref["size"] and i["weight"]==ref["weight"] and i["tt"]=="none" and i["ls"] in ("normal","0px") for i in inf.values())
                check(same, f"{th} {w}px : même police, taille, graisse (Mode de session : {ref['font'][:30]} {ref['size']} {ref['weight']})")
                check(all(i["svgFirst"] and i["svgPath"]==ref["svgPath"] and (i["w"],i["h"])==(ref["w"],ref["h"]) for i in inf.values()), f"{th} {w}px : même petite flèche devant le texte ({ref['w']}×{ref['h']})")
                check(all(i["color"]==ref["color"] and i["svgColor"]==ref["color"] for i in inf.values()), f"{th} {w}px : même couleur d'accent ({ref['color']})")
                if th=="neon" and w==400:
                    await E("document.getElementById('c5xQuick').scrollIntoView()"); await pg.screenshot(path="/tmp/t85_a.png")
                    await E("document.getElementById('c5xHomeDetect').scrollIntoView({block:'center'})"); await pg.screenshot(path="/tmp/t85_b.png")
                check(not await E("document.documentElement.scrollWidth>innerWidth") and not pg.errs, f"{th} {w}px : pas de débordement ni d'erreur {pg.errs[:2]}"); await ctx.close()
        # accent personnalisé : les intitulés suivent
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr","accent":"perso","accentColor":"#ff2d95"},400,860); E=pg.evaluate; await pg.wait_for_timeout(1000)
        c=[(await E(INFO+"(%r)"%v))["color"] for v in SEL.values()]; check(len(set(c))==1, f"accent personnalisé : les 3 intitulés ont la même couleur {c[0]}"); await ctx.close()
        # interactions inchangées
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr"},400,860); E=pg.evaluate; await pg.wait_for_timeout(1000)
        await E("document.querySelector('#c5xHmSess [data-v=race]').click()"); await pg.wait_for_timeout(500)
        check(await E("document.querySelector('#segMode .on').dataset.v")=="race", "Mode de session : la sélection fonctionne toujours")
        await E("document.getElementById('c5xHcHead').click()"); await pg.wait_for_timeout(600)
        check(await E("!document.getElementById('calib').hidden"), "Calibrer la gate : s'ouvre toujours")
        check(not pg.errs, "aucune erreur JS"); await ctx.close(); await b.close()
    print("RESULT","OK" if ok else "FAIL")
asyncio.run(main())
