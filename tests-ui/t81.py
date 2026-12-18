# 1.1.2 (4e série) : thème « Compétition » devenu « Personnalisé » (couleur de fond au choix, dégradé adaptatif, sauvegarde)
# et barre « Démarrer » fixe en bas de l'écran Chrono.
import asyncio, json
from base import *
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
PREFS="JSON.parse(localStorage.getItem('c5x.prefs')||'{}')"
VARS="""(()=>{const s=getComputedStyle(document.documentElement);return {bg:s.getPropertyValue('--bg').trim(),panel:s.getPropertyValue('--panel').trim(),glow:s.getPropertyValue('--bg-glow').trim(),accent:s.getPropertyValue('--accent').trim(),text:s.getPropertyValue('--text').trim(),inline:document.documentElement.getAttribute('style')||''}})()"""
def lum(h):
    n=int(h[1:7],16); c=[((n>>16)&255)/255,((n>>8)&255)/255,(n&255)/255]
    c=[v/12.92 if v<=0.03928 else ((v+0.055)/1.055)**2.4 for v in c]; return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]
def contrast(a,b):
    la,lb=lum(a),lum(b); la,lb=max(la,lb),min(la,lb); return (la+0.05)/(lb+0.05)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # ---- 1. libellé et apparence d'origine
        ctx,pg=await page(b,{"theme":"competition","uiLang":"fr","voiceLang":"fr"},400,900); E=pg.evaluate; await pg.wait_for_timeout(1500)
        v0=await E(VARS)
        check(v0["bg"].lower()=="#060a16" and v0["glow"]=="", "sans couleur choisie : apparence d'origine inchangée (fond #060a16, aucune variable ajoutée)")
        body0=await E("getComputedStyle(document.body).backgroundImage")
        check("radial-gradient" in body0, "le léger dégradé d'origine est conservé")
        await E("C5X.openSettings('display')"); await pg.wait_for_timeout(500)
        labels=await E("[...document.querySelectorAll('#c5xTheme button')].map(b=>b.textContent)")
        check("Personnalisé" in labels and "Compétition" not in labels, "le thème s'appelle « Personnalisé » dans la liste des thèmes "+str(labels))
        check(not await E("document.body.innerText.includes('Compétition')"), "« Compétition » n'apparaît plus dans Réglages › Affichage et voix")
        check(await E("document.documentElement.dataset.theme")=="competition", "identifiant interne inchangé (préférences existantes toujours valides)")
        check(await E("!!document.getElementById('c5xBgPick') && !!document.querySelector('.c5x-bgrow')"), "le réglage « Couleur du fond » est dans les paramètres du thème")
        check("Couleur du fond" in await E("document.querySelector('.c5x-bgrow').innerText"), "intitulé clair")
        check(await E("document.querySelectorAll('input[type=color]').length")==2, "un seul sélecteur de couleur de plus (même composant que l'accent), l'accent garde le sien")
        await pg.screenshot(path="/tmp/t81_default.png")
        # ---- 2. couleurs choisies : appliquées immédiatement, dégradé adapté, lisibilité
        acc0=v0["accent"]
        for name,col in [("rouge","#d02a2a"),("vert","#1fa05a"),("jaune","#ffd21f"),("blanc","#ffffff"),("noir","#000000"),("gris","#808080"),("violet","#7a3cff")]:
            await E("(c=>{const i=document.getElementById('c5xBgPick');i.value=c;i.dispatchEvent(new Event('input',{bubbles:true}))})(%s)"%json.dumps(col)); await pg.wait_for_timeout(150)
            v=await E(VARS)
            check(v["glow"].lower()==col and v["bg"].lower()!="#060a16", "%s %s : fond et halo appliqués tout de suite (fond %s)"%(name,col,v["bg"]))
            check(contrast(v["text"],v["bg"])>=9 and contrast(v["text"],v["panel"])>=8, "%s : texte lisible (contraste %.1f)"%(name,contrast(v["text"],v["bg"])))
            check(v["accent"]==acc0, "%s : la couleur d'accent n'a pas bougé"%name)
            gi=await E("getComputedStyle(document.body).backgroundImage")
            check("radial-gradient" in gi, "%s : le fond reste un dégradé"%name)
            await pg.screenshot(path="/tmp/t81_%s.png"%name)
        await E("(c=>{const i=document.getElementById('c5xBgPick');i.value=c;i.dispatchEvent(new Event('input',{bubbles:true}))})('#7a3cff')"); await pg.wait_for_timeout(200)
        check((await E(PREFS)).get("bgColor")=="#7a3cff", "la couleur est enregistrée dans les préférences (c5x.prefs.bgColor)")
        check(not pg.errs, "aucune erreur JS "+str(pg.errs[:2]))
        # ---- 3. conservation après redémarrage
        await pg.reload(); await pg.wait_for_timeout(2500)
        v=await E(VARS)
        check(v["glow"].lower()=="#7a3cff" and await E("document.documentElement.dataset.theme")=="competition", "après rechargement : même couleur de fond appliquée")
        await E("C5X.openSettings('display')"); await pg.wait_for_timeout(400)
        await E("(c=>{const i=document.getElementById('c5xBgPick');i.value=c;i.dispatchEvent(new Event('input',{bubbles:true}))})('#7a3cff')"); await pg.wait_for_timeout(200)
        check(await E("document.querySelector('meta[name=theme-color]').content")==(await E(VARS))["bg"], "la couleur de la barre système suit le fond choisi")
        # ---- 4. autres thèmes et accent
        for th in ["neon","oled","osd","soleil","classique"]:
            await E("C5X.openSettings('display')"); await pg.wait_for_timeout(300)
            await E("document.querySelector('#c5xTheme [data-v=%s]').click()"%th); await pg.wait_for_timeout(300)
            v=await E(VARS)
            check(v["glow"]=="" and "--bg-glow" not in v["inline"] and "--panel" not in v["inline"], "thème %s : aucune variable du fond personnalisé"%th)
            check(not await E("!!document.getElementById('c5xBgPick')"), "thème %s : pas de réglage de fond"%th)
        await E("document.querySelector('#c5xTheme [data-v=competition]').click()"); await pg.wait_for_timeout(300)
        check((await E(VARS))["glow"].lower()=="#7a3cff", "retour sur Personnalisé : la couleur choisie est retrouvée")
        # accent perso reste indépendant
        await E("(c=>{const i=document.getElementById('c5xPick');i.value=c;i.dispatchEvent(new Event('change',{bubbles:true}))})('#ff2d95')"); await pg.wait_for_timeout(300)
        v=await E(VARS); P=await E(PREFS)
        check(v["accent"].lower()=="#ff2d95" and P.get("accent")=="perso" and P.get("bgColor")=="#7a3cff" and v["glow"].lower()=="#7a3cff", "accent perso et fond perso indépendants")
        await E("document.getElementById('c5xBgReset').click()"); await pg.wait_for_timeout(300)
        v=await E(VARS)
        check(v["bg"].lower()=="#060a16" and v["glow"]=="" and "bgColor" not in await E(PREFS) and v["accent"].lower()=="#ff2d95", "« Par défaut » rétablit le fond d'origine sans toucher l'accent")
        # préférences anciennes (sans bgColor) et valeur invalide
        await ctx.close()
        ctx,pg=await page(b,{"theme":"competition","accent":"auto","bgColor":"pas-une-couleur","uiLang":"fr"},400,900); E=pg.evaluate; await pg.wait_for_timeout(1500)
        check((await E(VARS))["glow"]=="" and "bgColor" not in await E(PREFS) , "une valeur de fond invalide est ignorée (retour au look d'origine)")
        check(not pg.errs, "aucune erreur JS "+str(pg.errs[:2])); await ctx.close()
        # le nom « Personnalisé » tient sur une ligne aux largeurs courantes
        for w in (320,360,412):
            ctx,pg=await page(b,{"theme":"competition","uiLang":"fr"},w,800); E=pg.evaluate; await pg.wait_for_timeout(1200)
            await E("C5X.openSettings('display')"); await pg.wait_for_timeout(400)
            r=await E("(()=>{const b=document.querySelector('#c5xTheme [data-v=competition]');return [b.scrollWidth<=b.clientWidth, b.getBoundingClientRect().height<=50]})()")
            check(r==[True,True], "%d px : « Personnalisé » sur une seule ligne"%w); await ctx.close()
        # anglais
        ctx,pg=await page(b,{"theme":"competition","uiLang":"en","voiceLang":"en"},400,900); E=pg.evaluate; await pg.wait_for_timeout(1500)
        await E("C5X.openSettings('display')"); await pg.wait_for_timeout(500)
        check("Custom" in await E("[...document.querySelectorAll('#c5xTheme button')].map(b=>b.textContent)") and "Background colour" in await E("document.querySelector('.c5x-bgrow').innerText"), "anglais : « Custom » et « Background colour »")
        await ctx.close()

        # ---- 5. barre Démarrer fixe
        for w,h in [(320,568),(360,740),(412,915),(800,1280)]:
            ctx,pg=await page(b,{"theme":"neon","uiLang":"fr"},w,h); E=pg.evaluate; await pg.wait_for_timeout(2000)
            BAR="(()=>{const r=document.getElementById('c5xStartBar').getBoundingClientRect();return [Math.round(r.top),Math.round(r.bottom)]})()"
            check(not await E("document.getElementById('c5xStartBar').hidden"), "%d×%d : la barre Démarrer est affichée"%(w,h))
            p0=await E(BAR)
            await E("window.scrollTo(0,400)"); await pg.wait_for_timeout(200); p1=await E(BAR)
            await E("window.scrollTo(0,document.documentElement.scrollHeight)"); await pg.wait_for_timeout(200); p2=await E(BAR)
            check(p0==p1==p2 and p0[1]<=h, "%d×%d : la barre ne bouge pas pendant le défilement %s"%(w,h,p0))
            tabs=await E("Math.round(document.getElementById('c5xTabs').getBoundingClientRect().top)")
            check(p0[1]<=tabs+1, "%d×%d : elle reste au-dessus des onglets (barre %d ≤ onglets %d)"%(w,h,p0[1],tabs))
            gap=await E("(()=>{const bt=[...document.querySelectorAll('#scrSetup button, #scrSetup select, #scrSetup input, #scrSetup label')].filter(e=>e.offsetHeight&&e.getBoundingClientRect().height>0);const last=bt.map(e=>e.getBoundingClientRect().bottom).reduce((a,b)=>Math.max(a,b),0);return Math.round(document.getElementById('c5xStartBar').getBoundingClientRect().top-last)})()")
            check(gap>=8, "%d×%d : en bas de page, le dernier élément n'est pas masqué (marge %d px)"%(w,h,gap))
            check(not await E("getComputedStyle(document.getElementById('btnStart')).display!=='none'"), "%d×%d : le bouton d'origine est masqué (pas de doublon)"%(w,h))
            if w==360:
                # fonctionnement réel : la barre lance la séance
                await E("document.querySelector('#c5xStartBar button').click()"); await pg.wait_for_timeout(2500)
                check(await E("document.body.classList.contains('c5x-running') || !document.getElementById('scrRun').hidden || !document.getElementById('scrCountdown')?.hidden"), "un toucher sur la barre démarre bien la séance")
                check(await E("document.getElementById('c5xStartBar').hidden"), "la barre disparaît pendant la séance")
            check(not pg.errs, "aucune erreur JS "+str(pg.errs[:2])); await ctx.close()
        # barre masquée hors écran Chrono
        ctx,pg=await page(b,{"theme":"neon","uiLang":"fr"},400,800); E=pg.evaluate; await pg.wait_for_timeout(2000)
        for tab in ["hist","prefs"]:
            await E("document.querySelector('#c5xTabs [data-tab=%s]').click()"%tab); await pg.wait_for_timeout(500)
            check(await E("document.getElementById('c5xStartBar').hidden"), "onglet %s : pas de barre Démarrer"%tab)
        await E("document.querySelector('#c5xTabs [data-tab=chrono]').click()"); await pg.wait_for_timeout(500)
        check(not await E("document.getElementById('c5xStartBar').hidden"), "retour sur Chrono : la barre revient")
        await ctx.close(); await b.close()
    print("RESULT", "OK" if ok else "FAIL")
asyncio.run(main())
