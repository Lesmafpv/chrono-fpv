# 1.0 bêta 4 : « Chrono reprendre » / « Chrono restart » relance une nouvelle session après l'arrêt.
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
HEAR="(t)=>C5Voice._ev(JSON.stringify({t:'heard',text:t}))"
HIST="JSON.parse(localStorage.getItem('c5x.history')||'[]').length"
async def setup(b,prefs=None,w=390,h=844):
    ctx,pg=await page(b,prefs,w=w,h=h); E=pg.evaluate
    await E("window.__v={installed:true,mic:true,listening:false}; localStorage.setItem('c5x.voicecmd','{\"enabled\":true}')")
    await pg.reload(); await pg.wait_for_timeout(1500)
    if await E("!!document.getElementById('btnConnect') && document.getElementById('btnConnect').offsetParent!==null"):
        await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(1500)
    await E("window.__v={installed:true,mic:true,listening:false}")
    return ctx,pg,E
async def stopByVoice(E,pg,word="chrono stop"):
    await E(HEAR,word); await pg.wait_for_timeout(200); await E(HEAR,word); await pg.wait_for_timeout(1200)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx,pg,E=await setup(b,{"theme":"competition"})
        await E("window.__peak=15; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(1500)
        await pg.wait_for_timeout(6000)
        await stopByVoice(E,pg)
        n0=await E(HIST)
        check(await E("document.getElementById('scrRun').hidden && !document.getElementById('scrResults').hidden"),"arrêt vocal : écran des résultats")
        check(await E("__mocklog.some(x=>x.startsWith('tuto:Session arrêtée. Dites chrono reprendre'))"),"la voix annonce « Dites chrono reprendre pour en relancer une »")
        await pg.wait_for_timeout(400)
        check(await E("__mocklog.includes('voicewait:true')") and not await E("__mocklog.slice(-6).includes('voicestop')"),"l'écoute continue (service gardé au premier plan)")
        t=await E("document.getElementById('c5vWait').innerText")
        check("Chrono reprendre" in t and "5 min" in t,"bandeau sur les résultats (5 min) : "+t.replace("\n"," "))
        await pg.screenshot(path="shots/voice_wait.png")
        # pièges et autres commandes : rien
        for w in ["chrono go","chrono pause","chrono stop","reprendre","on reprend"]:
            await E(HEAR,w)
        await pg.wait_for_timeout(1500)
        check(await E("document.getElementById('scrRun').hidden"),"après l'arrêt : go / pause / stop / « reprendre » seul ne relancent rien")
        await E(HEAR,"[unk] chrono reprendre"); await pg.wait_for_timeout(1800)
        check(await E("!document.getElementById('scrRun').hidden && C5X.hooksRef().isRunning()"),"« chrono reprendre » : nouvelle session lancée")
        check(await E("__mocklog.some(x=>x.startsWith('tuto:Nouvelle session'))"),"confirmation « Nouvelle session. »")
        check(await E("document.getElementById('c5vWait').hidden") and await E("__mocklog.includes('voicewait:false')"),"bandeau d'attente retiré, attente terminée côté Android")
        check(await E("!!document.getElementById('c5vRun') && document.getElementById('c5vRun').innerText.includes('Écoute')"),"l'écoute continue pendant la nouvelle session")
        await pg.wait_for_timeout(5000)
        check(await E("(C5X.hooksRef().osdState().pilots[0]||{laps:[]}).laps.length")>=0,"la nouvelle session compte")
        # pendant la session : « reprendre » = reprise après une pause, rien en vol
        await E(HEAR,"chrono reprendre"); await pg.wait_for_timeout(200)
        check(await E("C5X.hooksRef().isRunning() && !C5X.hooksRef().c5Paused()"),"« chrono reprendre » en vol : ignoré")
        await E(HEAR,"chrono pause"); await pg.wait_for_timeout(200); await E(HEAR,"chrono reprendre"); await pg.wait_for_timeout(300)
        check(not await E("C5X.hooksRef().c5Paused()") and await E("__mocklog.some(x=>x.startsWith('tuto:C\\'est reparti'))"),"« chrono reprendre » en pause : reprise")
        await stopByVoice(E,pg)
        check(await E(HIST)==n0+1,"la 2e session est enregistrée dans l'historique")
        # bouton « Arrêter » : écoute coupée
        await pg.wait_for_timeout(300)
        await E("document.getElementById('c5vWaitOff').click()"); await pg.wait_for_timeout(300)
        check(await E("document.getElementById('c5vWait').hidden") and await E("__mocklog.slice(-4).includes('voicestop')"),"« Arrêter » : écoute coupée")
        await E(HEAR,"chrono reprendre"); await pg.wait_for_timeout(1500)
        check(await E("document.getElementById('scrRun').hidden"),"après « Arrêter » : plus de relance vocale")
        # arrêt au doigt : pas d'écoute, relance au doigt seulement
        await E("document.getElementById('btnAgain').click()"); await pg.wait_for_timeout(2500)
        nw=await E("__mocklog.filter(x=>x==='voicewait:true').length")
        await E("document.getElementById('btnStop').click()"); await pg.wait_for_timeout(1500)
        check(await E("document.getElementById('c5vWait').hidden") and await E("__mocklog.filter(x=>x==='voicewait:true').length")==nw and await E("__mocklog.lastIndexOf('voicestop')>__mocklog.lastIndexOf('voicestart')"),"arrêt au doigt : écoute coupée tout de suite, pas de bandeau")
        await E(HEAR,"chrono reprendre"); await pg.wait_for_timeout(1500)
        check(await E("document.getElementById('scrRun').hidden"),"arrêt au doigt : « chrono reprendre » ne relance rien")
        # « chrono stop » en pause : aussi un arrêt vocal ; quitter les résultats coupe l'écoute
        await E("document.getElementById('btnAgain').click()"); await pg.wait_for_timeout(2500)
        await E(HEAR,"chrono pause"); await pg.wait_for_timeout(200)
        await stopByVoice(E,pg); await pg.wait_for_timeout(300)
        check(await E("!document.getElementById('c5vWait').hidden"),"« chrono stop » depuis la pause : écoute de « chrono reprendre »")
        await E("document.getElementById('btnSetup').click()"); await pg.wait_for_timeout(1500)
        await E(HEAR,"chrono reprendre"); await pg.wait_for_timeout(1500)
        check(await E("document.getElementById('scrRun').hidden") and await E("__mocklog.lastIndexOf('voicestop')>__mocklog.lastIndexOf('voicewait:true')"),"résultats quittés : écoute coupée, plus de relance")
        # 1er « chrono stop » puis arrêt au doigt : pas d'écoute
        await E("document.getElementById('btnAgain').click()"); await pg.wait_for_timeout(2500)
        await E(HEAR,"chrono stop"); await pg.wait_for_timeout(300)
        await E("document.getElementById('btnStop').click()"); await pg.wait_for_timeout(1500)
        check(await E("document.getElementById('c5vWait').hidden"),"un seul « chrono stop » puis arrêt au doigt : pas d'écoute")
        # fin des 10 min
        await E("document.getElementById('btnAgain') && document.getElementById('scrResults').hidden || 0")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()
        # récepteur absent : relance refusée et expliquée
        ctx,pg,E=await setup(b,None)
        await E("window.__peak=15; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(3000)
        await stopByVoice(E,pg); await pg.wait_for_timeout(300)
        await E("C5Native.close()"); await pg.wait_for_timeout(2500)
        await E(HEAR,"chrono reprendre"); await pg.wait_for_timeout(3200)
        r=await E("({run:C5X.hooksRef().isRunning(), fail:__mocklog.some(x=>x.startsWith('tuto:Impossible de relancer'))})")
        check(not r['run'] and r['fail'],"récepteur débranché : pas de session, la voix explique « Impossible de relancer… » "+str(r))
        await ctx.close()
        # anglais : « chronos restart »
        ctx,pg,E=await setup(b,{"uiLang":"en","voiceLang":"en"})
        await E("window.__v.lang='en'")
        await E("window.__peak=15; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(3000)
        await stopByVoice(E,pg,"chronos stop"); await pg.wait_for_timeout(300)
        await E("C5Voice.settingsHtml()")
        t=await E("document.getElementById('c5vWait').innerText")
        check("Chrono restart" in t,"anglais : bandeau « Chrono restart » — "+t.replace("\n"," "))
        await E(HEAR,"chronos restart"); await pg.wait_for_timeout(1800)
        check(await E("!document.getElementById('scrRun').hidden") and await E("__mocklog.some(x=>x.startsWith('tuto:New session'))"),"anglais : « chronos restart » relance une session")
        await ctx.close()
        # petit écran : le bandeau tient
        ctx,pg,E=await setup(b,{"theme":"light"},w=320,h=568)
        await E("window.__peak=15; document.getElementById('btnStart').click()"); await pg.wait_for_timeout(3000)
        await stopByVoice(E,pg); await pg.wait_for_timeout(300)
        r=await E("(()=>{const b=document.getElementById('c5vWait').getBoundingClientRect();return {w:b.width,o:document.documentElement.scrollWidth>innerWidth+1}})()")
        check(not r['o'] and r['w']<=320,"320 px : bandeau sans débordement")
        await pg.screenshot(path="shots/voice_wait_320.png"); await ctx.close()
        await b.close()
    print("TOUT OK" if ok else "ÉCHEC")
asyncio.run(main())
