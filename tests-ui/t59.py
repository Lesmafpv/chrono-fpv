# 1.1.1 : tutoriel guidé vocal et aides contextuelles — les 15 points de la demande.
# La voix est simulée (moteur présent / absent / sans voix française / en échec / en ligne seulement) :
# la vraie voix Android et le hors-ligne réel se vérifient sur le téléphone.
import asyncio, json, time
from base import *
ok=True
def check(c,msg):
    global ok
    print(("OK  " if c else "FAIL")+" "+msg); ok=ok and c
async def page0(b, prefs=None, w=400, h=860, init=None, store=None, connect=False):
    ctx = await b.new_context(user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":w,"height":h}, device_scale_factor=1)
    await ctx.add_init_script(MOCK)
    if init: await ctx.add_init_script(init)
    st=dict(store or {})
    if prefs is not None: st["c5x.prefs"]=prefs
    if st: await ctx.add_init_script("if(!sessionStorage.getItem('__s')){sessionStorage.setItem('__s','1');" + "".join("localStorage.setItem(%s,%s);" % (json.dumps(k), json.dumps(json.dumps(v))) for k,v in st.items()) + "}")
    pg = await ctx.new_page(); pg.errs=[]
    pg.on("pageerror", lambda e: pg.errs.append(str(e))); pg.on("console", lambda m: m.type=="error" and pg.errs.append(m.text))
    await pg.goto("http://127.0.0.1:8766/timer.html", wait_until="commit"); await pg.wait_for_timeout(1500)
    if connect: await pg.evaluate("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(1300)
    return ctx, pg
TUTO="JSON.parse(localStorage.getItem('c5x.tuto')||'null')"
SNAP="JSON.stringify(['c5mk.timer','c5x.history','c5x.gates','c5x.pilots','c5x.drones','c5x.tracks'].map(k=>localStorage.getItem(k)))"
async def step(E): return await E("document.getElementById('c5xTStep').textContent")
async def nxt(E,pg,ms=500): await E("document.getElementById('c5xTNext').click()"); await pg.wait_for_timeout(ms)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # 1. premier lancement : proposition ; « Plus tard » ; « Ne plus proposer »
        ctx,pg=await page0(b); E=pg.evaluate
        await pg.wait_for_timeout(800)
        check(await E("!!document.getElementById('c5xTPropose')"),"1. premier lancement : tutoriel proposé")
        await E("document.getElementById('c5xTPropLater').click()")
        s=await E(TUTO); check(s["state"]=="later","Plus tard : mémorisé")
        await pg.reload(); await pg.wait_for_timeout(2600)
        check(not await E("!!document.getElementById('c5xTPropose')"),"Plus tard : pas reproposé au redémarrage suivant (moins de 20 h)")
        await E("const s=JSON.parse(localStorage.getItem('c5x.tuto')); s.laterAt=Date.now()-21*3600e3; localStorage.setItem('c5x.tuto',JSON.stringify(s))")
        await pg.reload(); await pg.wait_for_timeout(2600)
        check(await E("!!document.getElementById('c5xTPropose')"),"Plus tard : reproposé après 20 h")
        await E("document.getElementById('c5xTPropNo').click()")
        await pg.reload(); await pg.wait_for_timeout(2600)
        check(await E(TUTO)["state"] if False else (await E(TUTO))["state"]=="skipped" and not await E("!!document.getElementById('c5xTPropose')"),"Ne plus proposer : mémorisé, plus jamais proposé")
        await ctx.close()
        # utilisateur actuel (préférences + historique déjà là) : proposé une fois aussi
        ctx,pg=await page0(b,{"theme":"neon"},store={"c5x.history":[]}); E=pg.evaluate
        await pg.wait_for_timeout(800)
        check(await E("!!document.getElementById('c5xTPropose')"),"utilisateur actuel (après mise à jour) : proposé une fois")
        await ctx.close()

        # 2-5, 15 : parcours complet, récepteur déconnecté
        ctx,pg=await page0(b,{"theme":"competition"}); E=pg.evaluate
        await pg.wait_for_timeout(800)
        before=await E(SNAP)
        await E("document.getElementById('c5xTPropGo').click()"); await pg.wait_for_timeout(700)
        check(await step(E)=="Étape 1 / 9" and await E("document.getElementById('c5xTPrev').disabled"),"3. étape 1 : Précédent désactivé")
        check(await E("window.__tutoLang")=="fr-FR" and await E("__mocklog.some(x=>x.startsWith('tuto:Bienvenue dans Chrono FPV'))"),"4. lecture vocale française (fr-FR), phrase par phrase")
        titles=[]; texts=[]
        for i in range(9):
            titles.append(await E("document.getElementById('c5xTTitle').textContent")); texts.append(await E("document.getElementById('c5xTText').innerText"))
            spot=await E("(()=>{const s=document.querySelector('.c5x-tspot');return s.hidden?null:s.getBoundingClientRect().height})()")
            if i in (1,2,3,4,5,6,7): check(spot and spot>30,f"   étape {i+1} « {titles[-1]} » : zone mise en évidence ({round(spot or 0)} px)")
            if i<8: await nxt(E,pg,450)
        check(len(titles)==9 and await step(E)=="Étape 9 / 9" and await E("document.getElementById('c5xTNext').textContent")=="Terminer","2. les 9 étapes accessibles, « Terminer » à la fin : "+" | ".join(titles))
        check("n'est pas connecté" in texts[1],"récepteur déconnecté : l'étape 2 le dit (aucun état inventé)")
        check(all("Pilote 1" not in t for t in texts),"jamais « Pilote 1 » dans le tutoriel")
        check("pilote par défaut" in texts[2],"un seul pilote par défaut : explique comment le nommer / en ajouter")
        check("préréglage de sensibilité Moyenne" in texts[3],"calibration non faite : le dit (préréglage réel)")
        check(await E("document.querySelector('#c5xTabs [data-tab=chrono]').classList.contains('on')"),"retour à l'accueil après l'Historique")
        await E("document.getElementById('c5xTPrev').click()"); await pg.wait_for_timeout(500)
        check(await step(E)=="Étape 8 / 9" and await E("!document.getElementById('c5xHistory').hidden"),"3. Précédent : étape 8, l'Historique est rouvert (navigation seulement)")
        # 5. arrêt immédiat de la voix
        n0=await E("__mocklog.filter(x=>x==='tutostop').length")
        await E("document.getElementById('c5xTPause').click()"); await pg.wait_for_timeout(100)
        check(await E("__mocklog.filter(x=>x==='tutostop').length")>n0 and await E("!window.__tutoActive"),"5. Pause : voix arrêtée immédiatement")
        cur=await E("document.querySelector('#c5xTText span.on') ? 1 : 0")
        k=await E("__mocklog.filter(x=>x.startsWith('tuto:')).length")
        await pg.wait_for_timeout(600)
        check(await E("__mocklog.filter(x=>x.startsWith('tuto:')).length")==k,"   en pause : plus rien n'est lu")
        last=await E("__mocklog.filter(x=>x.startsWith('tuto:')).slice(-1)[0]")
        await E("document.getElementById('c5xTPause').click()"); await pg.wait_for_timeout(80)
        check(await E("__mocklog.filter(x=>x.startsWith('tuto:')).slice(-1)[0]")==last,"   Reprendre : repart de la phrase en cours")
        await nxt(E,pg,300); await nxt(E,pg,400)
        check(await E("document.getElementById('c5xTuto').hidden") and (await E(TUTO))["state"]=="done","Terminer : fermé, état « terminé »")
        check(await E("!window.__tutoActive") and await E("__mocklog.slice(-3).includes('tutostop')"),"fermeture : lecture arrêtée")
        after=await E(SNAP)
        check(before==after,"15. aucune donnée modifiée (configuration, historique, gates, pilotes, drones, pistes)")
        check(await E("document.getElementById('scrRun').hidden && document.getElementById('calib').hidden"),"15. aucune session ni calibration lancée")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()

        # connecté + gate calibrée + pilote nommé : adaptation
        gates=[{"id":"gRG","name":"Gate RG","enter":14.5,"exit":7}]
        cfg={"pilots":[{"id":"pA","name":"Lesma","mhz":5658,"enterDb":14.5,"exitDb":7}],"customThresholds":True,"sens":"low","gateProfile":"gRG","mode":"timed"}
        ctx,pg=await page0(b,{"theme":"neon"},store={"c5x.gates":gates,"c5mk.timer":cfg,"c5x.tuto":{"state":"skipped"}},connect=True); E=pg.evaluate
        before=await E(SNAP)
        await E("C5Tuto.start(0)"); await pg.wait_for_timeout(500)
        tx=[]
        for i in range(9):
            tx.append(await E("document.getElementById('c5xTText').innerText"))
            if i<8: await nxt(E,pg,350)
        check("votre récepteur est connecté, en câble USB" in tx[1],"C5 déjà connecté : détecté et dit")
        check("Lesma" in tx[2] and "pas de pilote à sélectionner" in tx[2],"pilote existant : expliqué (nommé, pas de sélection inventée)")
        check("déjà calibrée, « Gate RG »" in tx[3] and "Pas besoin de recommencer" in tx[3],"calibration déjà faite : signalée, sans demander de recommencer")
        check("Course, max de tours" in tx[4],"mode réel annoncé (Max de tours)")
        check("seuils" in tx[6] and "gate calibrée" in tx[6],"réglages : explique les seuils de la gate au lieu de la sensibilité")
        # appuis bloqués : un tap sur Démarrer pendant le tutoriel ne lance rien
        await E("C5Tuto.start(6)"); await pg.wait_for_timeout(500)
        bx=await E("(()=>{const r=document.getElementById('c5xStartBar').hidden?document.getElementById('btnStart').getBoundingClientRect():document.querySelector('#c5xStartBar button').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
        await pg.mouse.click(bx[0],bx[1]); await pg.wait_for_timeout(400)
        check(await E("document.getElementById('scrRun').hidden"),"appuis sur l'appli bloqués pendant le tutoriel (Démarrer ne part pas)")
        # une session qui démarre ferme le tutoriel
        await E("document.getElementById('btnStart').click()"); await pg.wait_for_timeout(800)
        check(await E("!document.getElementById('scrRun').hidden && document.getElementById('c5xTuto').hidden") and (await E(TUTO))["state"]=="paused","session démarrée : tutoriel fermé (progression gardée)")
        await E("document.getElementById('btnStop').click()"); await pg.wait_for_timeout(300)
        check(await E(SNAP.replace("'c5x.history',",""))==(await E(SNAP.replace("'c5x.history',",""))),"(contrôle)")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()

        # 6. sans voix ; voix française absente ; échec du moteur ; 7. voix en ligne seulement
        for info,exp,lab in [({"ready":False},"Moteur de synthèse vocale indisponible","moteur absent"),({"ready":True,"lang":"missing"},"Voix française non installée","voix française absente"),
                             ({"ready":True,"lang":"ok","offline":False},"a besoin d'Internet","voix en ligne seulement")]:
            ctx,pg=await page0(b,None,init="window.__ttsInfo=%s;" % json.dumps(info),store={"c5x.tuto":{"state":"skipped"}}); E=pg.evaluate
            await E("C5Tuto.start(0)"); await pg.wait_for_timeout(500)
            note=await E("document.getElementById('c5xTNote').innerText")
            spoken=await E("window.__tutoSpoken||0")
            for i in range(8): await nxt(E,pg,120)
            fin=await step(E)
            if info.get("offline") is False:
                check(exp in note and spoken>0 and fin=="Étape 9 / 9",f"7. {lab} : la voix est tentée, prévenu, le texte reste ({note[:60]})")
            else:
                check(exp in note and spoken==0 and fin=="Étape 9 / 9" and await E("document.getElementById('c5xTReplay').disabled"),f"6. {lab} : texte seul, parcours complet ({note[:50]})")
            check(not pg.errs,"   aucune erreur "+str(pg.errs)); await ctx.close()
        ctx,pg=await page0(b,None,init="window.__tutoFail=true;",store={"c5x.tuto":{"state":"skipped"}}); E=pg.evaluate
        await E("C5Tuto.start(0)"); await pg.wait_for_timeout(500)
        check("n'a pas pu être lue" in await E("document.getElementById('c5xTNote').innerText"),"6. échec du moteur en cours de lecture : texte seul, sans blocage")
        await nxt(E,pg,200); check(await step(E)=="Étape 2 / 9","   navigation toujours possible"); await ctx.close()

        # 8. désactivation de la voix ; 9-11 reprise, redémarrage, relance depuis les réglages
        ctx,pg=await page0(b,None,store={"c5x.tuto":{"state":"skipped"}}); E=pg.evaluate
        await E("C5Tuto.start(0)"); await pg.wait_for_timeout(300)
        await E("document.getElementById('c5xTVoice').click()"); await pg.wait_for_timeout(100)
        k=await E("window.__tutoSpoken")
        await nxt(E,pg,400); await nxt(E,pg,400)
        check(await E("window.__tutoSpoken")==k and "Voix coupée" in await E("document.getElementById('c5xTNote').innerText") and (await E(TUTO))["voice"]==False,"8. voix désactivée : le tutoriel continue par écrit, réglage gardé")
        await E("document.getElementById('c5xTVoice').click()"); await pg.wait_for_timeout(200)
        check(await E("window.__tutoSpoken")>k,"   voix réactivée : la lecture reprend")
        await nxt(E,pg,300)
        await E("document.getElementById('c5xTQuit').click()"); await pg.wait_for_timeout(300)
        s=await E(TUTO); check(s["state"]=="paused" and s["step"]==3,"9. interruption : progression gardée (étape 4)")
        await E("C5Tuto.start(5)"); await pg.wait_for_timeout(300)   # appli fermée pendant le tutoriel
        await pg.reload(); await pg.wait_for_timeout(2600)
        s=await E(TUTO)
        check(s["state"]=="paused" and s["step"]==5 and not await E("!!document.getElementById('c5xTPropose')") and await E("document.getElementById('c5xTuto')===null || document.getElementById('c5xTuto').hidden"),"10. redémarrage : pas relancé tout seul, progression gardée (étape 6)")
        await E("C5X.openSettings('about')"); await pg.wait_for_timeout(400)
        t=await E("document.getElementById('c5xTutSec').textContent")
        check("Reprendre à l'étape 6" in t and "Recommencer depuis le début" in t and "Interrompu à l'étape 6 / 9" in t,"11. Réglages › À propos : Reprendre / Recommencer, état affiché")
        await E("document.getElementById('c5xTutGo').click()"); await pg.wait_for_timeout(500)
        check(await step(E)=="Étape 6 / 9","   Reprendre : étape 6")
        await E("C5X.back()"); await pg.wait_for_timeout(300)
        check(await E("document.getElementById('c5xTuto').hidden"),"   bouton Retour d'Android : ferme le tutoriel")
        await E("C5X.openSettings('about')"); await pg.wait_for_timeout(300)
        await E("document.getElementById('c5xTutRestart').click()"); await pg.wait_for_timeout(500)
        check(await step(E)=="Étape 1 / 9","   Recommencer : étape 1")
        await E("document.getElementById('c5xTQuit').click()"); await pg.wait_for_timeout(200)
        await E("C5X.openSettings('about')"); await pg.wait_for_timeout(300)
        await E("const r=document.getElementById('c5xTutRate'); r.value=1.3; r.dispatchEvent(new Event('input'))")
        await E("document.getElementById('c5xTutGo').click()"); await pg.wait_for_timeout(300)
        check(abs(await E("window.__tutoRate")-1.3)<0.01,"   vitesse de la voix réglée dans les paramètres (1,3)")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()

        # 13. aides contextuelles
        ctx,pg=await page0(b,None,store={"c5x.tuto":{"state":"done"}},connect=True); E=pg.evaluate
        before=await E(SNAP)
        for key,title in [("rx","Récepteur C5"),("pilots","Pilotes"),("calib","Calibration de la gate"),("mode","Mode de session"),("sens","Sensibilité"),("minlap","Tour minimum")]:
            await E(f"document.querySelector('.c5x-thelp[data-help={key}]').click()"); await pg.wait_for_timeout(250)
            h=await E("document.getElementById('c5xTHelp') ? document.getElementById('c5xTHelpT').textContent : ''")
            check(h==title and await E("__mocklog.slice(-1)[0].startsWith('tuto:')") and await E("document.getElementById('calib').hidden && document.getElementById('c5xPrefs').hidden"),f"13. ⓘ {title} : explication écrite + voix, sans ouvrir la fonction")
            await E("document.getElementById('c5xTHelpC').click()"); await pg.wait_for_timeout(100)
            check(await E("!document.getElementById('c5xTHelp') && !window.__tutoActive"),"   fermer : voix arrêtée")
        await E("document.querySelector('#c5xHmSess [data-v=race]').click()"); await pg.wait_for_timeout(200)
        await E("document.querySelector('.c5x-thelp[data-help=format]').click()"); await pg.wait_for_timeout(200)
        check("Premier à N tours" in await E("document.getElementById('c5xTHelp').innerText"),"13. ⓘ Formats de course")
        await E("C5X.back()"); await pg.wait_for_timeout(100)
        await E("C5X.openSettings('timing')"); await pg.wait_for_timeout(400)
        check(await E("document.querySelectorAll('#c5xPrefsBody .c5x-thelp').length")>=3,"13. ⓘ dans Réglages › Chronométrage (sensibilité, tour min, calibration)")
        await E("document.querySelector('#c5xPrefsBody .c5x-thelp[data-help=calib]').click()"); await pg.wait_for_timeout(200)
        check(await E("!!document.getElementById('c5xTHelp')"),"   aide de la calibration depuis le menu Calibration")
        await E("C5X.back(); C5X.back(); C5X.back()"); await pg.wait_for_timeout(200)
        await E("document.querySelector('#c5xTabs [data-tab=hist]').click()"); await pg.wait_for_timeout(400)
        await E("document.querySelector('.c5x-thelp[data-help=history]').click()"); await pg.wait_for_timeout(200)
        check("Historique" == await E("document.getElementById('c5xTHelpT').textContent"),"13. ⓘ Historique")
        await E("C5X.back()")
        after=await E(SNAP)
        cfgB=json.loads(json.loads(before)[0]); cfgA=json.loads(json.loads(after)[0])
        check(cfgB.get("mode")!=cfgA.get("mode") and all(json.loads(before)[i]==json.loads(after)[i] for i in range(1,6)),"   les aides ne modifient rien (seul le mode, changé exprès par le test, diffère)")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()

        # 12. couleurs personnalisées et thèmes ; 14. tailles d'écran ; anglais
        res={}
        for th,acc in [("competition",None),("competition","#ff2d95"),("soleil",None),("osd","#11ee77"),("oled",None),("classique",None),("neon","#ffd21f")]:
            pr={"theme":th} if not acc else {"theme":th,"accent":"perso","customAccent":acc}
            ctx,pg=await page0(b,pr,store={"c5x.tuto":{"state":"skipped"}}); E=pg.evaluate
            await E("C5Tuto.start(1)"); await pg.wait_for_timeout(500)
            await E("document.querySelector('.c5x-tspot').style.animation='none'")   # couleur lue hors animation
            v=await E("(()=>{const sp=getComputedStyle(document.querySelector('.c5x-tspot')).boxShadow, bb=getComputedStyle(document.querySelector('.c5x-tbub')), ac=getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(); return [sp, bb.borderTopColor, bb.backgroundColor, ac]})()")
            res[(th,acc)]=v; await ctx.close()
        def rgb(h): h=h.lstrip('#'); return "rgb(%d, %d, %d)" % tuple(int(h[i:i+2],16) for i in (0,2,4))
        check(rgb("#ff2d95") in res[("competition","#ff2d95")][0] and res[("competition","#ff2d95")][0]!=res[("competition",None)][0],"12. contour lumineux = couleur perso (#ff2d95)")
        check(rgb("#11ee77") in res[("osd","#11ee77")][0] and rgb("#ffd21f") in res[("neon","#ffd21f")][0],"12. couleur perso suivie dans OSD et Néon")
        check(len(set(r[2] for r in res.values()))>=4,"12. fond de la bulle = panneau du thème actif ("+str(len(set(r[2] for r in res.values())))+" fonds différents)")
        for (w,h),lang in [((320,640),"fr"),((360,780),"en"),((412,915),"fr"),((860,400),"fr"),((800,1280),"en")]:
            ctx,pg=await page0(b,{"uiLang":lang,"voiceLang":lang},w=w,h=h,store={"c5x.tuto":{"state":"skipped"}}); E=pg.evaluate
            bad=[]
            await E("C5Tuto.start(0)"); await pg.wait_for_timeout(400)
            for i in range(9):
                r=await E("(()=>{const b=document.querySelector('.c5x-tbub').getBoundingClientRect(), n=document.getElementById('c5xTNext').getBoundingClientRect(), p=document.getElementById('c5xTPrev').getBoundingClientRect(); return [b.top>=0, b.bottom<=innerHeight+1, n.bottom<=innerHeight+1 && n.height>=40, p.height>=40, document.documentElement.scrollWidth<=innerWidth]})()")
                if not all(r): bad.append((i+1,r))
                if i<8: await nxt(E,pg,250)
            if lang=="en": check(await E("window.__tutoLang")=="en-US" and await E("__mocklog.some(x=>x.startsWith(\"tuto:Congratulations\"))"),f"   anglais : voix en-US")
            check(not bad and not pg.errs,f"14. {w}×{h} {lang} : bulle et boutons visibles aux 9 étapes {bad} {pg.errs}")
            if (w,h)==(320,640): await pg.screenshot(path="shots/t59_320.png")
            await ctx.close()
        await b.close()
    print("TOUT OK" if ok else "ÉCHECS")
asyncio.run(main())
