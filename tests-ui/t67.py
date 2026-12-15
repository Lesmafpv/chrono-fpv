# 1.1.1 : fenêtre de patch note avant toute mise à jour (démarrage, « Voir », Réglages), FR/EN, thèmes, petits écrans.
import asyncio
from base import *
DL="https://github.com/Lesmafpv/chrono-fpv/releases/download/"
BODY="## Chrono FPV 1.1.1 bêta\n\n### Nouveautés\n- **Accueil compact** : tout sur un écran\n- Commandes vocales *Chrono pause*\n- [Lien](https://x) et <script>alert(1)</script>\n\n### Corrections\n- Calibrage à 2 m\n"+"- ligne de remplissage\n"*25+"\n---\n\n**English** — **New compact home**\n- Voice commands"
def rel(tag): return {"tag":tag,"name":"Chrono FPV "+tag,"prerelease":True,"draft":False,"body":BODY,"published":"2026-12-20T10:00:00Z",
    "assets":[{"name":"Chrono-FPV-%s.apk"%tag[1:],"size":10730000,"url":DL+tag+"/Chrono-FPV-%s.apk"%tag[1:]}]}
REL=[rel("v1.0-beta2"),rel("v1.1.1-beta")]
def init(**kw): return "".join("window.%s=%s;"%(k,json.dumps(v)) for k,v in kw.items())
ok=True
def check(c,msg):
    global ok
    print(("OK  " if c else "FAIL")+" "+msg); ok=ok and c
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx,pg=await page(b,None,init=init(__updReleases=REL)); E=pg.evaluate
        await pg.wait_for_timeout(2500)
        check(await E("!!document.getElementById('c5xPatch')"),"fenêtre ouverte au démarrage")
        t=await E("document.getElementById('c5xPatch').innerText")
        check("1.1.1 bêta" in t and "Accueil compact" in t and "Calibrage à 2 m" in t,"version + notes FR")
        check("New compact home" not in t and "**" not in t and "<script>" not in t.lower().replace("&lt;","<") or "alert(1)" in t,"pas de partie anglaise ni de Markdown brut")
        check(await E("!document.querySelector('#c5xPatch script') && !!document.querySelector('#c5xPatch h4') && document.querySelectorAll('#c5xPatch li').length>5"),"titres + listes rendus, script neutralisé")
        check("10,2 Mo" in t or "10,3 Mo" in t,"taille affichée "+t[-200:].replace("\n"," | "))
        check(await E("__mocklog.filter(x=>x.startsWith('upddl')).length")==0,"rien téléchargé sans accord")
        sc=await E("(()=>{const x=document.querySelector('#c5xPatch .c5x-ttext');return x.scrollHeight>x.clientHeight})()")
        bb=await E("(()=>{const r=document.getElementById('c5xPatchGo').getBoundingClientRect();return r.bottom<=innerHeight && r.height>=40})()")
        check(sc and bb,"notes longues défilent, bouton Mettre à jour visible")
        await pg.screenshot(path="shots/patch_fr.png")
        # Plus tard : fermée, carte masquée (report), plus d'ouverture auto
        await E("document.getElementById('c5xPatchLater').click()"); await pg.wait_for_timeout(300)
        check(await E("!document.getElementById('c5xPatch')"),"Plus tard ferme la fenêtre")
        await pg.reload(); await pg.wait_for_timeout(2500)
        check(await E("!document.getElementById('c5xPatch')"),"pas réaffichée au redémarrage pour la même version")
        # Réglages > Mettre à jour -> fenêtre d'abord
        await E("C5X.openSettings('about')"); await pg.wait_for_timeout(300)
        await E("document.getElementById('c5xUpdCheck').click()"); await pg.wait_for_timeout(400)
        check(await E("!document.getElementById('c5xPatch')"),"recherche manuelle : version déjà vue, pas de rouverture auto")
        await E("document.getElementById('c5xUpdGet').click()"); await pg.wait_for_timeout(200)
        check(await E("!!document.getElementById('c5xPatch')") and await E("__mocklog.filter(x=>x.startsWith('upddl')).length")==0,"Réglages : la fenêtre s'ouvre avant le téléchargement")
        await E("document.getElementById('c5xPatchGo').click()"); await pg.wait_for_timeout(150)
        check(await E("__mocklog.filter(x=>x.startsWith('upddl')).length")==1 and "Téléchargement" in await E("document.getElementById('c5xPatch').innerText"),"Mettre à jour : téléchargement suivi dans la fenêtre")
        await pg.screenshot(path="shots/patch_dl.png")
        await pg.wait_for_timeout(700)
        check(await E("!!document.getElementById('c5xPatchInstall')"),"Installer proposé dans la fenêtre")
        await E("document.getElementById('c5xPatchInstall').click()"); await pg.wait_for_timeout(100)
        check(await E("__mocklog.includes('updinstall')"),"Installer lance l'installation")
        await pg.screenshot(path="shots/patch_ready.png")
        # retour Android ferme la fenêtre
        await E("document.getElementById('c5xPatch')||C5X.openSettings('about')")
        await E("C5X.back()"); check(await E("!document.getElementById('c5xPatch')"),"Retour ferme la fenêtre")
        await ctx.close()
        # « Voir » sur la carte de l'accueil
        ctx,pg=await page(b,{"updShown":"1.1.1-beta"},init=init(__updReleases=REL)); E=pg.evaluate
        await pg.wait_for_timeout(2000)
        check(await E("!document.getElementById('c5xPatch')"),"déjà vue : pas d'ouverture auto")
        await E("document.getElementById('c5xUpdSee').click()"); await pg.wait_for_timeout(200)
        check(await E("!!document.getElementById('c5xPatch')"),"« Voir » ouvre la fenêtre")
        await ctx.close()
        # pendant une session : pas d'ouverture auto
        ctx,pg=await page(b,None,init=init(__updReleases=REL)); E=pg.evaluate
        await E("document.body.classList.add('c5x-running')"); await pg.wait_for_timeout(2500)
        check(await E("!document.getElementById('c5xPatch')"),"pas d'ouverture pendant une course")
        await E("document.body.classList.remove('c5x-running')"); await pg.wait_for_timeout(3500)
        check(await E("!!document.getElementById('c5xPatch')"),"ouverte après la course")
        await ctx.close()
        # anglais
        ctx,pg=await page(b,{"uiLang":"en"},init=init(__updReleases=REL)); E=pg.evaluate
        await pg.wait_for_timeout(2500)
        t=await E("document.getElementById('c5xPatch').innerText")
        check("NEW VERSION" in t.upper() and "NEW COMPACT HOME" in t.upper() and "ACCUEIL COMPACT" not in t.upper() and "UPDATE" in t.upper(),"anglais : partie English seule")
        await pg.screenshot(path="shots/patch_en.png"); await ctx.close()
        # petits écrans / paysage / thèmes
        for th in ["competition","dark","light","neon","classic"]:
            for (w,h) in [(320,568),(360,640),(800,360)]:
                ctx,pg=await page(b,{"theme":th},w=w,h=h,init=init(__updReleases=REL)); E=pg.evaluate
                await pg.wait_for_timeout(2200)
                r=await E("""(()=>{const bub=document.querySelector('#c5xPatch .c5x-tbub');if(!bub)return 'absent';const a=bub.getBoundingClientRect();
                  const bs=[...bub.querySelectorAll('button')].map(x=>x.getBoundingClientRect());
                  if(a.top<0||a.bottom>innerHeight+1||a.left<0||a.right>innerWidth+1)return 'déborde';
                  if(bs.some(x=>x.bottom>innerHeight||x.height<32))return 'bouton';return 'ok'})()""")
                check(r=="ok","%s %dx%d : %s"%(th,w,h,r))
                if w==320: await pg.screenshot(path="shots/patch_%s_320.png"%th)
                await ctx.close()
        await b.close()
    print("TOUT OK" if ok else "ÉCHEC")
asyncio.run(main())
