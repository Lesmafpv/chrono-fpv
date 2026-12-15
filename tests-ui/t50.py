# Mises à jour de l'appli (1.0 bêta 2) : vérification au démarrage, carte, Réglages, téléchargement,
# installation, cas d'erreur, options, petits écrans et 5 thèmes.
import asyncio
from base import *
DL="https://github.com/Lesmafpv/chrono-fpv/releases/download/"
def rel(tag, pre=True, body="**Nouveautés**\n- Mise à jour automatique\n- Corrections"):
    return {"tag":tag,"name":"Chrono FPV "+tag,"prerelease":pre,"draft":False,"body":body,"published":"2026-12-20T10:00:00Z",
            "assets":[{"name":"Chrono-FPV-%s.apk"%tag[1:],"size":3600000,"url":DL+tag+"/Chrono-FPV-%s.apk"%tag[1:]}]}
REL=[rel("v1.0-beta"),rel("v1.0-beta2"),rel("v1.0-beta3")]
def init(**kw): return "".join("window.%s=%s;"%(k,json.dumps(v)) for k,v in kw.items())
ok=True
def check(c,msg):
    global ok
    print(("OK  " if c else "FAIL")+" "+msg); ok=ok and c
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # 1. mise à jour trouvée au démarrage
        ctx,pg=await page(b,None,init=init(__updReleases=REL)); E=pg.evaluate
        await pg.wait_for_timeout(1500)
        log=await E("__mocklog.filter(x=>x.startsWith('upd'))")
        check(log==["updcheck"],"une vérification au démarrage "+str(log))
        check(await E("!!document.getElementById('c5xUpdBar') && !document.getElementById('c5xUpdBar').hidden"),"carte affichée sur l'écran Chrono")
        check("1.0 bêta 3" in await E("document.getElementById('c5xUpdBar').innerText"),"carte : version lisible")
        check(await E("document.querySelector('#c5xTabs button[data-tab=prefs]').classList.contains('c5x-dot')"),"point sur l'onglet Réglages")
        await pg.screenshot(path="shots/upd_bar.png")
        await E("document.getElementById('c5xPatch') && document.getElementById('c5xPatch').remove(); C5X.openSettings('about')"); await pg.wait_for_timeout(400)   # 1.1.1 : la fenêtre de patch note (t67) mise de côté
        txt=await E("document.getElementById('c5xUpd').innerText")
        check("Nouvelle version" in txt and "Mise à jour automatique" in txt and "**" not in txt,"Réglages : version et notes en texte simple")
        check("3,4 Mo" in txt,"taille affichée")
        await pg.screenshot(path="shots/upd_about.png")
        await E("document.getElementById('c5xUpdGet').click(); document.getElementById('c5xPatchGo').click(); document.getElementById('c5xPatch').remove()"); await pg.wait_for_timeout(150)
        check("Téléchargement" in await E("document.getElementById('c5xUpd').innerText"),"progression affichée")
        await pg.screenshot(path="shots/upd_dl.png")
        await pg.wait_for_timeout(500)
        check(await E("!!document.getElementById('c5xUpdInstall')"),"bouton Installer après vérification")
        await pg.screenshot(path="shots/upd_ready.png")
        await E("document.body.classList.add('c5x-running'); C5X.updateEvent({t:'installing'})")
        check(await E("document.getElementById('c5xUpdInstall').disabled"),"installation bloquée pendant une course")
        await E("document.body.classList.remove('c5x-running'); C5X.updateEvent({t:'installing'})")
        await E("document.getElementById('c5xUpdInstall').click()"); await pg.wait_for_timeout(100)
        check("updinstall" in await E("__mocklog"),"installation lancée")
        check(await E("__mocklog.some(x=>x.startsWith('upddl:"+DL+"v1.0-beta3/'))"),"téléchargement depuis la release GitHub")
        check("1.0 bêta 2" in await E("document.querySelector('#c5xPrefsBody').innerText"),"version de l'appli lisible (1.0 bêta 2)")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()

        # 2. « Plus tard » : la carte disparaît pour cette version, même après redémarrage
        ctx,pg=await page(b,None,init=init(__updReleases=REL)); E=pg.evaluate
        await pg.wait_for_timeout(1500)
        await E("document.getElementById('c5xUpdLater').click()")
        check(await E("document.getElementById('c5xUpdBar').hidden"),"Plus tard : carte masquée")
        check(await E("JSON.parse(localStorage.getItem('c5x.prefs')).updSnooze")=="1.0-beta3","Plus tard mémorisé pour cette version")
        check(await E("document.querySelector('#c5xTabs button[data-tab=prefs]').classList.contains('c5x-dot')"),"le point reste sur Réglages")
        await pg.reload(); await pg.wait_for_timeout(3500)
        check(await E("__mocklog.filter(x=>x=='updcheck').length")==0,"pas de nouvelle vérification avant 20 h")
        await ctx.close()

        # 3. déjà à jour, vérification manuelle
        ctx,pg=await page(b,None,init=init(__updReleases=REL[:2])); E=pg.evaluate
        await pg.wait_for_timeout(1500)
        check(await E("!document.getElementById('c5xUpdBar') || document.getElementById('c5xUpdBar').hidden"),"à jour : pas de carte")
        await E("C5X.openSettings('about')"); await pg.wait_for_timeout(300)
        check("À jour" in await E("document.getElementById('c5xUpd').innerText"),"à jour : état affiché")
        await E("document.getElementById('c5xUpdCheck').click()"); await pg.wait_for_timeout(300)
        check("à jour" in await E("(document.getElementById('c5xToast')||{}).textContent||''"),"vérification manuelle : message à jour")
        await pg.screenshot(path="shots/upd_uptodate.png")
        await ctx.close()

        # 4. pas de connexion
        ctx,pg=await page(b,None,init=init(__updFail=True)); E=pg.evaluate
        await pg.wait_for_timeout(1500)
        await E("C5X.openSettings('about')"); await pg.wait_for_timeout(300)
        check("Vérification impossible" in await E("document.getElementById('c5xUpd').innerText"),"hors connexion : état clair, sans alerte au démarrage")
        check(not await E("(document.getElementById('c5xToast')||{className:''}).className.includes('on')"),"pas de message intrusif au démarrage")
        check(not pg.errs,"aucune erreur"); await ctx.close()

        # 5. bêtas désactivées : seules les versions finales
        ctx,pg=await page(b,{"updBeta":False},init=init(__updReleases=REL)); E=pg.evaluate
        await pg.wait_for_timeout(1500)
        check(await E("!document.getElementById('c5xUpdBar') || document.getElementById('c5xUpdBar').hidden"),"bêtas désactivées : rien proposé")
        await E("window.__updReleases.push(%s)"%json.dumps(rel("v1.0",pre=False)))
        await E("C5X.openSettings('about')"); await pg.wait_for_timeout(200)
        await E("document.getElementById('c5xUpdCheck').click()"); await pg.wait_for_timeout(300)
        check("Nouvelle version : 1.0" in await E("document.getElementById('c5xUpd').innerText"),"version finale proposée")
        await E("document.getElementById('c5xUpdBeta').click()"); await pg.wait_for_timeout(300)
        check(await E("JSON.parse(localStorage.getItem('c5x.prefs')).updBeta")==True,"option bêtas enregistrée")
        await ctx.close()

        # 6. vérification automatique désactivée
        ctx,pg=await page(b,{"updAuto":False},init=init(__updReleases=REL)); E=pg.evaluate
        await pg.wait_for_timeout(1500)
        check(await E("__mocklog.filter(x=>x=='updcheck').length")==0,"auto désactivé : aucune requête")
        await ctx.close()

        # 7. signature refusée, autorisation Android, annulation
        ctx,pg=await page(b,None,init=init(__updReleases=REL,__updBadSig=True)); E=pg.evaluate
        await pg.wait_for_timeout(1500)
        await E("C5X.openSettings('about')"); await pg.wait_for_timeout(200)
        await E("document.getElementById('c5xUpdGet').click(); document.getElementById('c5xPatchGo').click(); document.getElementById('c5xPatch').remove()"); await pg.wait_for_timeout(700)
        t=await E("document.getElementById('c5xUpd').innerText")
        check("pas signé" in t and not await E("!!document.getElementById('c5xUpdInstall')"),"signature différente : refusé, pas d'installation")
        await pg.screenshot(path="shots/upd_badsig.png")
        await E("window.__updBadSig=false; document.getElementById('c5xUpdGet').click(); document.getElementById('c5xPatchGo').click(); document.getElementById('c5xPatch').remove()"); await pg.wait_for_timeout(100)
        await E("document.getElementById('c5xUpdCancel').click()"); await pg.wait_for_timeout(200)
        check(await E("!!document.getElementById('c5xUpdGet')"),"annulation : retour au bouton Télécharger")
        await E("document.getElementById('c5xUpdGet').click(); document.getElementById('c5xPatchGo').click(); document.getElementById('c5xPatch').remove()"); await pg.wait_for_timeout(700)
        await E("window.__updPerm=true; document.getElementById('c5xUpdInstall').click()"); await pg.wait_for_timeout(150)
        check("autoriser" in await E("document.getElementById('c5xUpd').innerText"),"autorisation Android expliquée")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()

        # 8. téléchargement déjà prêt au démarrage
        ctx,pg=await page(b,None,init=init(__updReleases=[],__updReadyV="1.0-beta3")); E=pg.evaluate
        await pg.wait_for_timeout(1500)
        await E("C5X.openSettings('about')"); await pg.wait_for_timeout(200)
        check(await E("!!document.getElementById('c5xUpdInstall')"),"mise à jour déjà téléchargée : Installer directement")
        await ctx.close()

        # 9. 5 thèmes, petits écrans, anglais : pas de débordement
        for th in ["neon","oled","osd","soleil","classique"]:
            for w in [320,360]:
                for lang in ["fr","en"]:
                    ctx,pg=await page(b,{"theme":th,"uiLang":lang,"voiceLang":lang},w=w,h=700,init=init(__updReleases=REL)); E=pg.evaluate
                    await pg.wait_for_timeout(1500)
                    o1=await E("document.documentElement.scrollWidth>innerWidth")
                    bar=await E("(()=>{const b=document.getElementById('c5xUpdBar');if(!b||b.hidden)return 'none';const r=b.getBoundingClientRect();return r.right<=innerWidth+0.5?'ok':'over'})()")
                    if w==360 and lang=="fr": await pg.screenshot(path=f"shots/upd_bar_{th}.png")
                    await E("C5X.openSettings('about')"); await pg.wait_for_timeout(250)
                    o2=await E("document.documentElement.scrollWidth>innerWidth")
                    small=await E("[...document.querySelectorAll('#c5xUpd button')].filter(x=>x.offsetParent&&x.getBoundingClientRect().height<40).length")
                    if w==360 and th=="soleil" and lang=="en": await pg.screenshot(path="shots/upd_about_soleil_en.png")
                    check(not o1 and not o2 and bar=="ok" and small==0 and not pg.errs, f"{th} {w}px {lang}: bar={bar} overflow={o1 or o2} small={small} errs={pg.errs}")
                    await ctx.close()
        await b.close()
    print("TOUT OK" if ok else "ÉCHECS")
asyncio.run(main())
