# 1.1.1 : commandes vocales « Chrono pause / go / stop » (Vosk simulé : le texte reconnu est injecté).
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
HEAR="(t)=>C5Voice._ev(JSON.stringify({t:'heard',text:t}))"
CFG="JSON.parse(localStorage.getItem('c5mk.timer')||'{}')"
async def laps(E): return await E("(C5X.hooksRef().osdState().pilots[0]||{laps:[]}).laps.length")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx,pg=await page(b,{"theme":"competition"}); E=pg.evaluate
        # réglages : activer -> micro -> modèle
        await E("C5X.openSettings('display')"); await pg.wait_for_timeout(400)
        t=await E("document.getElementById('c5vSec').innerText")
        check("Commandes vocales" in await E("document.getElementById('c5xPrefsBody').textContent") and "à télécharger (42 Mo" in t,"Réglages › Affichage et voix : section Commandes vocales, modèle à télécharger (42 Mo)")
        await E("document.getElementById('c5vOn').click()"); await pg.wait_for_timeout(900)
        check(await E("__mocklog.includes('voicemic') && __mocklog.includes('voicedl')"),"activer : autorisation du micro, puis téléchargement du modèle")
        t=await E("document.getElementById('c5vSec').innerText")
        check("installé" in t and "Modèle installé" in t,"modèle installé ("+t.split("\n")[3][:40]+"…)")
        await pg.screenshot(path="shots/voice_settings.png")
        await E("document.getElementById('c5vTest').click()"); await pg.wait_for_timeout(300)
        await E(HEAR, "chrono pause"); await pg.wait_for_timeout(150)
        t=await E("document.getElementById('c5vSec').innerText")
        check("Entendu : chrono pause" in t and "Commande reconnue" in t and await E("document.getElementById('scrRun').hidden"),"test hors session : commande reconnue, rien ne se déclenche")
        await E("document.getElementById('c5vTest').click()")
        await E("C5X.back(); C5X.back()"); await pg.wait_for_timeout(300)
        # session d'entraînement
        await E("window.__peak=15; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(1500)
        check(await E("__mocklog.filter(x=>x==='voicestart').length")>=1 and "Écoute" in await E("document.getElementById('c5vRun').innerText"),"session : écoute démarrée, témoin affiché")
        await pg.wait_for_timeout(9000)
        n1=await laps(E)
        check(n1>=1,f"des tours sont comptés avant la pause ({n1})")
        await E(HEAR,"stop chrono"); await E(HEAR,"c'est un bon chrono"); await E(HEAR,"go"); await pg.wait_for_timeout(200)
        check(not await E("C5X.hooksRef().c5Paused()") and await E("!document.getElementById('scrRun').hidden"),"phrases pièges : rien ne se passe")
        await E(HEAR,"chrono go"); await pg.wait_for_timeout(100)
        check(not await E("C5X.hooksRef().c5Paused()"),"« chrono go » en vol : ignoré (rien à reprendre)")
        await E(HEAR,"[unk] chrono pause"); await pg.wait_for_timeout(300)
        check(await E("C5X.hooksRef().c5Paused()") and "PAUSE" in await E("document.getElementById('c5vRun').innerText"),"« chrono pause » : pause, bandeau PAUSE")
        check(await E("__mocklog.some(x=>x.startsWith('tuto:Pause. Dites chrono go'))"),"confirmation vocale « Pause. Dites chrono go pour reprendre. »")
        await pg.screenshot(path="shots/voice_pause.png")
        n2=await laps(E); await pg.wait_for_timeout(9000); n3=await laps(E)
        check(n3==n2,f"pendant la pause : aucun tour compté ({n2} -> {n3})")
        await E(HEAR,"chrono pause"); await pg.wait_for_timeout(100)
        check(await E("C5X.hooksRef().c5Paused()"),"« chrono pause » en pause : reste en pause")
        await E(HEAR,"chrono reprise"); await pg.wait_for_timeout(300)
        check(not await E("C5X.hooksRef().c5Paused()") and "PAUSE" not in await E("document.getElementById('c5vRun').innerText") and await E("__mocklog.some(x=>x.startsWith('tuto:C\\'est reparti'))"),"« chrono reprise » : reprise confirmée")
        await pg.wait_for_timeout(9500); n4=await laps(E)
        check(n4>n3,f"après la reprise : les tours reprennent ({n3} -> {n4})")
        # bouton Reprendre au doigt
        await E(HEAR,"chrono pause"); await pg.wait_for_timeout(200)
        await E("document.getElementById('c5vGo').click()"); await pg.wait_for_timeout(200)
        check(not await E("C5X.hooksRef().c5Paused()"),"bouton « Reprendre » au doigt")
        # stop : deux fois
        await E(HEAR,"chrono stop"); await pg.wait_for_timeout(300)
        check(await E("!document.getElementById('scrRun').hidden") and await E("__mocklog.some(x=>x.startsWith('tuto:Arrêter la session ? Redites chrono stop'))"),"1er « chrono stop » : demande de confirmation, la session continue")
        await E(HEAR,"chrono stop"); await pg.wait_for_timeout(1200)
        check(await E("document.getElementById('scrRun').hidden") and await E("__mocklog.includes('voicewait:true')"),"2e « chrono stop » : session arrêtée, écoute gardée pour « chrono reprendre » (1.0 bêta 4)")
        h=await E("JSON.parse(localStorage.getItem('c5x.history')||'[]').slice(-1)[0]||{}")
        check(h.get("pauses")==2,"historique : la session note ses 2 pauses")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()
        # course : pas de pause
        ctx,pg=await page(b,None,cfg={"mode":"race","laps":20}); E=pg.evaluate
        await E("window.__v={installed:true,mic:true,listening:false}; localStorage.setItem('c5x.voicecmd','{\"enabled\":true}')")
        await pg.reload(); await pg.wait_for_timeout(1500); await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(1500)
        await E("window.__v={installed:true,mic:true,listening:false}; window.__peak=15; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(1500)
        await E(HEAR,"chrono pause"); await pg.wait_for_timeout(300)
        check(not await E("C5X.hooksRef().c5Paused()") and await E("__mocklog.some(x=>x.startsWith('tuto:La pause n\\'existe qu\\'en entraînement'))"),"course : « chrono pause » refusé et expliqué")
        await ctx.close()
        # micro refusé ; téléchargement impossible ; anglais 320 px
        ctx,pg=await page(b,{"uiLang":"en","voiceLang":"en"},w=320,h=700); E=pg.evaluate
        await E("window.__micDeny=true; C5X.openSettings('display')"); await pg.wait_for_timeout(400)
        await E("document.getElementById('c5vOn').click()"); await pg.wait_for_timeout(500)
        t=await E("document.getElementById('c5vSec').innerText")
        check("Microphone refused" in t and not await E("document.getElementById('c5vOn').checked"),"micro refusé : option désactivée et expliquée")
        await E("window.__micDeny=false; window.__dlFail=true; document.getElementById('c5vOn').click()"); await pg.wait_for_timeout(900)
        t=await E("document.getElementById('c5vSec').innerText")
        check("Download failed" in t and not await E("document.getElementById('c5vOn').checked"),"téléchargement impossible : expliqué, option désactivée")
        ov=await E("document.documentElement.scrollWidth>innerWidth")
        check(not ov and not pg.errs,f"anglais 320 px : pas de débordement {pg.errs}")
        await ctx.close(); await b.close()
    print("TOUT OK" if ok else "ÉCHECS")
asyncio.run(main())
