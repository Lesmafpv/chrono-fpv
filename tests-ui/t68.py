# 1.1.1 : calibration — « le bon côté du drone » (animation yaw + courbe + signal réel), flèche vers le centre sur les coins.
import asyncio
from base import *
ok=True
def check(c,msg):
    global ok
    print(("OK  " if c else "FAIL")+" "+msg); ok=ok and c
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx,pg=await page(b,None); E=pg.evaluate
        await pg.wait_for_timeout(1200)
        await E("window.__lvl=-60; document.getElementById('btnCalib').click()"); await pg.wait_for_timeout(600)
        check(await E("!!document.getElementById('c5xYaw')"),"carte « Le bon côté du drone » avant Commencer")
        t=await E("document.getElementById('c5xYaw').textContent")
        check("centre de la gate" in t and "yaw" in t,"explication : côté fort vers le centre de la gate")
        r1=await E("document.getElementById('c5xYawQ').getAttribute('transform')"); await pg.wait_for_timeout(700)
        r2=await E("document.getElementById('c5xYawQ').getAttribute('transform')")
        check(r1!=r2,"le drone pivote (%s → %s)"%(r1,r2))
        check(await E("document.getElementById('c5xYawLine').getAttribute('points').split(' ').length")>20,"la courbe du signal défile")
        # synchronisation : côté fort ↔ haut de courbe
        seen=set()
        for _ in range(40):
            seen.add(await E("document.getElementById('c5xYawSt').textContent")); await pg.wait_for_timeout(200)
        check(any("Côté fort" in x for x in seen) and any("Côté faible" in x for x in seen),"messages côté fort / côté faible "+str(len(seen)))
        await pg.screenshot(path="shots/yaw_intro.png", full_page=False)
        await E("document.getElementById('c5xYaw').scrollIntoView()"); await pg.wait_for_timeout(300)
        await pg.screenshot(path="shots/yaw_card.png")
        # signal réel
        l=await E("document.getElementById('c5xYawLive').textContent")
        check("dB" in l,"signal réel affiché : "+l)
        check("côté fort" not in l and "Tourne le drone" in l,"au départ : pas de « côté fort », invite à tourner le drone")
        await E("window.__lvl=-50"); await pg.wait_for_timeout(1500)
        await E("window.__lvl=-58"); await pg.wait_for_timeout(1500)
        l=await E("document.getElementById('c5xYawLive').textContent")
        import re; m=re.search(r"meilleur (-?[0-9]+,[0-9])",l); pk=float(m.group(1).replace(",",".")) if m else 0
        check(-53<=pk<=-46,"meilleur niveau retenu : "+l)
        check("côté fort" not in l,"pas d'indication « côté fort » quand le signal a baissé")
        await E("window.__lvl=-50"); await pg.wait_for_timeout(1500)
        check("côté fort" in await E("document.getElementById('c5xYawLive').textContent"),"« ← côté fort » quand on revient au maximum")
        await E("document.getElementById('c5xYawReset').click()"); await pg.wait_for_timeout(450)
        l=await E("document.getElementById('c5xYawLive').textContent")
        check("côté fort" not in l and "Tourne le drone" in l,"après remise à zéro : invite à tourner, pas de « côté fort » : "+l)
        # étapes : coin = flèche + consigne, centre = pas de flèche
        await E("document.getElementById('calGo').click()"); await pg.wait_for_timeout(300)
        check(await E("!document.getElementById('c5xYawQ')"),"animation arrêtée en quittant l'intro")
        await E("window.__lvl=-70; document.getElementById('calMeasure').click()"); await pg.wait_for_timeout(4600)
        h=await E("document.getElementById('calibBody').textContent")
        check("Coin haut gauche" in h and "tourné vers le centre" in h,"coin : consigne côté fort vers le centre")
        check(await E("document.querySelectorAll('.calib-gate polygon').length")==1,"coin : flèche vers le centre")
        await pg.screenshot(path="shots/yaw_corner.png")
        for lv in [-55,-56,-54,-55]:
            await E("window.__lvl=%d; document.getElementById('calMeasure').click()"%lv); await pg.wait_for_timeout(4600)
        h=await E("document.getElementById('calibBody').textContent")
        check("Centre de la gate" in h and await E("document.querySelectorAll('.calib-gate polygon').length")==0,"centre : pas de flèche")
        # retour à l'intro : l'animation repart
        for _ in range(6):
            await E("document.getElementById('calBack').click()"); await pg.wait_for_timeout(150)
        check(await E("!!document.getElementById('c5xYawQ')"),"retour à l'intro : animation relancée")
        await E("document.getElementById('calCancel').click()"); await ctx.close()
        # anglais
        ctx,pg=await page(b,{"uiLang":"en"}); E=pg.evaluate
        await pg.wait_for_timeout(1200); await E("document.getElementById('btnCalib').click()"); await pg.wait_for_timeout(1500)
        t=await E("document.getElementById('c5xYaw').textContent")
        check("right side of the quad" in t and "Your quad" in t,"anglais")
        await E("document.getElementById('c5xYaw').scrollIntoView()"); await pg.screenshot(path="shots/yaw_en.png")
        await E("document.getElementById('calGo').click(); window.__lvl=-70"); await pg.wait_for_timeout(200)
        await E("document.getElementById('calMeasure').click()"); await pg.wait_for_timeout(4600)
        h=await E("document.getElementById('calibBody').textContent")
        check("turned towards the centre of the gate" in h,"anglais : consigne du coin traduite")
        await ctx.close()
        for th in ["competition","dark","light","neon","classic"]:
            for (w,hh) in [(320,568),(360,640),(800,360)]:
                ctx,pg=await page(b,{"theme":th},w=w,h=hh); E=pg.evaluate
                await pg.wait_for_timeout(1000); await E("document.getElementById('btnCalib').click()"); await pg.wait_for_timeout(1200)
                r=await E("""(()=>{const c=document.getElementById('c5xYaw');const a=c.getBoundingClientRect();
                  if(a.right>innerWidth+1||a.left<-1)return 'déborde';
                  const bad=[...c.querySelectorAll('*')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.right>a.right+1||r.left<a.left-1)});
                  if(bad.length)return 'élément hors carte '+bad[0].tagName+bad[0].id;
                  const s=c.querySelector('.c5x-yawsc').getBoundingClientRect();if(s.width<90)return 'animation trop petite '+s.width;
                  const bt=document.getElementById('c5xYawReset').getBoundingClientRect();if(bt.height<36)return 'bouton';return 'ok'})()""")
                check(r=="ok","%s %dx%d : %s"%(th,w,hh,r))
                if w==320: await E("document.getElementById('c5xYaw').scrollIntoView()"); await pg.screenshot(path="shots/yaw_%s_320.png"%th)
                await ctx.close()
        await b.close()
    print("TOUT OK" if ok else "ÉCHEC")
asyncio.run(main())
