# 1.1.2 : page Chrono réorganisée (Paramètres de session, Mode de session, Calibrer la gate ou utiliser un preset,
# Record perso retiré de la page, Historique des sessions en fin de page) + Outils de diagnostic.
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
ORDER="""(()=>{const sel=['#c5xRxCard','#c5xQuick','#setupOptions','#c5xHomeDetect','#signalCard','#btnStart'];
 const els=sel.map(s=>document.querySelector(s)); const y=els.map(e=>e?Math.round(e.getBoundingClientRect().top+scrollY):-1); return JSON.stringify(y)})()"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx,pg=await page(b,{"theme":"neon"}); E=pg.evaluate
        await pg.wait_for_timeout(2500)
        # --- ordre et contenu ---
        y=json.loads(await E(ORDER)); check(all(v>=0 for v in y) and y==sorted(y) and len(set(y))==6, "ordre : Récepteur, Paramètres de session, Mode de session, Calibrer/preset, graphique RSSI, Démarrer "+str(y))
        check(await E("document.querySelector('#c5xQuick > h2').innerText")=="Paramètres de session", "titre « Paramètres de session »")
        inq=await E("['c5xQDrone','c5xQGate','c5xQTrack','c5xHomePilots','c5xHpChips','c5xHpAdd'].every(i=>document.getElementById('c5xQuick').contains(document.getElementById(i)))")
        check(inq, "Drone, Gate, Piste et Pilotes sont dans Paramètres de session")
        lab=await E("[...document.querySelectorAll('#c5xQuick label span, #c5xQuick .c5x-htx b')].map(x=>x.innerText).join(',')")
        check(lab.startswith("Drone,Gate,Piste") and lab.endswith("Pilotes"), "ordre Drone, Gate, Piste, Pilotes ("+lab+")")
        check(await E("document.querySelector('#setupOptions').previousElementSibling.id")=="c5xQuick", "Mode de session juste après Paramètres de session")
        check(await E("document.querySelector('#c5xHomeMode .c5x-hlbl').innerText.trim()")=="Mode de session", "Mode de session conservé")
        check(await E("document.getElementById('c5xHomeDetect').previousElementSibling.id")=="setupOptions", "Calibrer/preset sous Mode de session")
        check("Calibrer la gate ou utiliser un preset" in await E("document.querySelector('#c5xHomeDetect > h2').innerText"), "titre « Calibrer la gate ou utiliser un preset »")
        ind=await E("['c5xHomeCalib','c5xHcHead','c5xHomeSens','segSens'].every(i=>document.getElementById('c5xHomeDetect').contains(document.getElementById(i))) && ['c5xHomeMinRow','c5xHomeMinLap','minLapIn'].every(i=>document.getElementById('c5xQuick').contains(document.getElementById(i)))")
        check(ind, "calibration et sensibilité dans leur section ; tour minimum dans Paramètres de session")
        txt=await E("document.body.innerText")
        check("Record perso" not in txt and "RECORD PERSO" not in txt.upper(), "Record perso n'apparaît plus")
        check(await E("(()=>{const r=document.getElementById('c5xRecord');return !!r && r.offsetParent===null && r.innerText.toLowerCase().includes('record perso')})()"), "le calcul des records perso tourne toujours (carte masquée, contenu à jour)")
        check(await E("(()=>{const b=[...document.querySelectorAll('#scrSetup button')].filter(x=>x.innerText.trim()==='Historique des sessions');const s=document.getElementById('btnStart');return b.length===1 && !!(s.compareDocumentPosition(b[0]) & Node.DOCUMENT_POSITION_FOLLOWING)})()"), "bouton Historique des sessions, une seule fois, après Démarrer")
        check(await E("(()=>{const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);return ids.length===new Set(ids).size})()"), "aucun identifiant en double")
        # --- fonctions ---
        await E("document.querySelector('#segSens [data-v=high]').click()"); await pg.wait_for_timeout(300)
        check(json.loads(await E("localStorage.getItem('c5mk.timer')")).get("sens")=="high", "preset Haute applicable")
        await E("document.querySelector('#segSens [data-v=auto]').click()"); await pg.wait_for_timeout(300)
        check(json.loads(await E("localStorage.getItem('c5mk.timer')")).get("sens")=="auto", "sensibilité Auto applicable")
        await E("document.getElementById('c5xHcHead').click()"); await pg.wait_for_timeout(600)
        check(await E("!document.getElementById('calib').hidden"), "le calibrage de la gate s'ouvre")
        await E("document.getElementById('calCancel')?.click(); document.getElementById('calib').hidden=true") if await E("!!document.getElementById('calCancel')") else None
        await E("document.getElementById('c5xHpAdd').click()"); await pg.wait_for_timeout(500)
        n=await E("document.querySelectorAll('#c5xHpChips > *').length"); check(n==2, f"ajouter un pilote depuis Paramètres de session ({n} pilotes)")
        await E("document.getElementById('c5xHpHead').click()"); await pg.wait_for_timeout(500)
        check(await E("!!document.getElementById('c5xDrones') || !!document.getElementById('c5xSlotPilots')"), "le titre Pilotes ouvre toujours la page Pilotes")
        await E("C5X.back && C5X.back()"); await pg.wait_for_timeout(300)
        await E("document.querySelector('#scrSetup').hidden||0")
        check(not pg.errs, "aucune erreur JS "+str(pg.errs[:2])); await ctx.close()

        # --- Outils de diagnostic : hub, accès, retour ---
        ctx,pg=await page(b,{"theme":"neon"}); E=pg.evaluate
        await E("C5X.openSettings(null)"); await pg.wait_for_timeout(500)
        cats=await E("[...document.querySelectorAll('.c5x-cat b')].map(x=>x.innerText).join('|')")
        check("Matériel et firmware|Outils de diagnostic" in cats, "entrée « Outils de diagnostic » dans les réglages ("+cats+")")
        await E("document.querySelector('.c5x-cat[data-cat=diag]').click()"); await pg.wait_for_timeout(500)
        check(await E("!!document.getElementById('c5xDiag') && !!document.getElementById('c5xLinkDiag')"), "la page contient Diagnostic USB et la liaison")
        await E("document.getElementById('c5xPrefsDone').click()"); await pg.wait_for_timeout(300)
        check(await E("!!document.querySelector('.c5x-cat[data-cat=diag]')"), "depuis le hub : retour au hub")
        await E("document.querySelector('.c5x-cat[data-cat=hw]').click()"); await pg.wait_for_timeout(400)
        check(not await E("!!document.getElementById('c5xDiag')") and await E("!!document.getElementById('c5xFlashOpen') && !!document.getElementById('c5xAnt')"), "Matériel et firmware : plus de diagnostic, firmware et antenne toujours là")
        await E("document.getElementById('c5xGoDiag').click()"); await pg.wait_for_timeout(400)
        await E("document.getElementById('c5xPrefsBack').click()"); await pg.wait_for_timeout(400)
        check(await E("!!document.getElementById('c5xFlashOpen')"), "flèche retour : on revient à Matériel et firmware")
        await E("document.getElementById('c5xGoDiag').click()"); await pg.wait_for_timeout(400)
        await E("document.getElementById('c5xPrefsDone').click()"); await pg.wait_for_timeout(400)
        check(await E("!!document.getElementById('c5xFlashOpen')"), "bouton du bas : retour à Matériel et firmware")
        check(not pg.errs, "aucune erreur JS "+str(pg.errs[:2])); await ctx.close()

        # --- tailles d'écran et thèmes ---
        for th in ["neon","oled","osd","soleil","classique"]:
            for w,h,lang in [(320,700,"fr"),(360,780,"en"),(412,900,"fr"),(820,1100,"fr"),(1280,900,"en")]:
                ctx,pg=await page(b,{"theme":th,"uiLang":lang,"voiceLang":lang},w=w,h=h); E=pg.evaluate; await pg.wait_for_timeout(1800)
                ov=await E("document.documentElement.scrollWidth>innerWidth")
                y=json.loads(await E(ORDER)); good=all(v>=0 for v in y) and y==sorted(y)
                if th=="neon" and w in (360,1280): await pg.screenshot(path=f"shots/chrono112_{th}_{w}.png", full_page=True)
                check(not ov and good and not pg.errs, f"{th} {w}px {lang} : débordement={ov} ordre={good} erreurs={pg.errs[:1]}")
                await ctx.close()
        await b.close()
    print("RESULT","OK" if ok else "FAIL")
asyncio.run(main())
