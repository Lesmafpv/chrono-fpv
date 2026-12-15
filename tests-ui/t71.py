# 1.0 bêta 4 : nouveau firmware FPVGate C5MK signalé au démarrage (une fois par version).
import asyncio, json
from base import *
IDX0=json.load(open("/tmp/c5idx.json"))
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m); ok=ok and c
NOTES="# C5MK v{v}\n\nReceiver firmware for **FPVGate v1.9.1**.\n\n## What's new in {v}\n\n- **Factory serial (`I`).** The C5 replies with an ID.\n- **On-demand health (`H`).** Uptime, heap, temperature.\n- **Safer OTA updates.** A new image is only confirmed once the host queried it."
def idx(latest):
    d=json.loads(json.dumps(IDX0)); base=list(d["versions"].values())[0]
    d["versions"]["v"+latest]=base; d["latest"]="v"+latest; return d
def extra(latest, notesOk=True, bundledMod=True):
    bun=[{"file":"fpvgate-c5mk-1.3.1-bp4-c5zero","version":"1.3.1-bp4","fr":"FPVGate C5MK modifié (Bluetooth) · Waveshare C5-Zero","en":"Modified FPVGate C5MK (Bluetooth) · Waveshare C5-Zero","dfr":"x","den":"x","parts":[]}] if bundledMod else []
    return """(()=>{ const IDX=%s, BUN=%s; const fire=o=>setTimeout(()=>window.C5Flash&&C5Flash._ev(JSON.stringify(o)),30);
Object.assign(window.C5Native,{ flashDevices(){return '[]'}, flashBundled(){return JSON.stringify(BUN)}, flashBusy(){return false}, flashSetApiKey(){}, flashBuiltinKey(){return true},
 flashApiIndex(){ fire({t:'api',ok:true,offline:false,index:IDX,hasKey:true}); }, flashApiLoad(v,b){ window.__load=[v,b]; },
 fwNotes(tag){ window.__fwNotes=(window.__fwNotes||[]).concat(tag); setTimeout(()=>C5X.updateEvent(%s ? {t:'fwnotes',tag,ok:true,name:'C5MK '+tag,body:%s.split('{v}').join(tag.slice(1)),published:'2026-12-15T20:38:51Z'} : {t:'fwnotes',tag,ok:false,msg:'HTTP 403'}),60); } }); })();""" % (json.dumps(idx(latest)), json.dumps(bun), "true" if notesOk else "false", json.dumps(NOTES))
async def run(b, latest, fw, prefs=True, notesOk=True, lang=None, w=400, h=860, connect=True, prior=None):
    ctx = await b.new_context(user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":w,"height":h})
    await ctx.add_init_script(MOCK.replace("C5MK firmware 1.2.3 single pilot", "C5MK firmware %s single pilot\\n" % fw)); await ctx.add_init_script(extra(latest, notesOk))
    p0={"theme":"neon"}
    if lang: p0["uiLang"]=lang
    if prior: p0.update(prior)
    init="localStorage.setItem('c5x.tuto',JSON.stringify({state:'skipped',v:2}));"
    if prefs: init+="if(!localStorage.getItem('c5x.prefs')) localStorage.setItem('c5x.prefs', %s);" % json.dumps(json.dumps(p0))
    await ctx.add_init_script(init)
    pg = await ctx.new_page(); pg.errs=[]; pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    await pg.goto("http://127.0.0.1:8766/timer.html"); await pg.wait_for_timeout(1500)
    if connect: await pg.evaluate("document.getElementById('btnConnect') && document.getElementById('btnConnect').click()")
    await pg.wait_for_timeout(4500 if connect else 9000)   # sans C5 : la fenêtre attend 8 s une connexion
    return ctx, pg
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # 1) utilisateur existant, C5 en firmware modifié 1.3.0-bp3, Louis publie la 1.3.1
        ctx,pg=await run(b,"1.3.1","1.3.0-bp3+c5zero"); E=pg.evaluate
        check(await E("!!document.getElementById('c5xFwNew')"),"utilisateur existant : fenêtre « nouveau firmware » au démarrage")
        t=await E("document.getElementById('c5xFwNew').innerText")
        check("FPVGate C5MK 1.3.1" in t and "Louis Hitchcock" in t and "15 décembre 2026" in t,"version, auteur et date")
        check("Factory serial" in t and "C5MK v1.3.1" not in t and await E("document.querySelectorAll('#c5xFwNew li').length")>=3,"notes de Louis mises en forme (titre retiré, listes)")
        check("firmware modifié 1.3.0-bp3" in t and "1.3.1-bp4" in t and "déjà basé" in t,"conseil : firmware modifié, la 1.3.1-bp4 de l'appli est déjà basée dessus")
        check(not await E("!!document.getElementById('c5xFwNewGo')"),"firmware modifié : pas de bouton « Mettre à jour » (perdrait le Bluetooth)")
        await pg.screenshot(path="shots/fwnew_mod.png")
        await E("document.getElementById('c5xFwNewLater').click()"); await pg.wait_for_timeout(200)
        check(await E("!document.getElementById('c5xFwNew')") and await E("JSON.parse(localStorage.getItem('c5x.prefs')).fwSeen")=="1.3.1","fermée, version notée comme vue")
        await pg.reload(); await pg.wait_for_timeout(1500); await E("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(4500)
        check(await E("!document.getElementById('c5xFwNew')"),"redémarrage : pas réaffichée pour la même version")
        check(not pg.errs,"aucune erreur "+str(pg.errs)); await ctx.close()
        # 2) C5 en officielle 1.3.1, Louis publie la 1.3.2 : bouton Mettre à jour -> installateur
        ctx,pg=await run(b,"1.3.2","1.3.1+c5zero",prior={"fwSeen":"1.3.1"}); E=pg.evaluate
        t=await E("(document.getElementById('c5xFwNew')||{}).innerText||''")
        check("FPVGate C5MK 1.3.2" in t and "Ta C5 a la 1.3.1" in t,"1.3.2 publiée, C5 officielle 1.3.1 : « tu peux la mettre à jour »")
        check("arrivera avec une mise à jour de Chrono FPV" not in t,"C5 officielle : pas de message sur le Bluetooth")
        await pg.screenshot(path="shots/fwnew_official.png")
        await E("document.getElementById('c5xFwNewGo').click()"); await pg.wait_for_timeout(1200)
        check(await E("C5Flash.isOpen()") and await E("!document.getElementById('c5xFwNew')"),"« Mettre à jour la C5 » ouvre l'installateur")
        await ctx.close()
        # 3) firmware modifié plus ancien que la nouvelle version : le Bluetooth suivra
        ctx,pg=await run(b,"1.3.2","1.3.1-bp4+c5zero",prior={"fwSeen":"1.3.1"}); E=pg.evaluate
        t=await E("(document.getElementById('c5xFwNew')||{}).innerText||''")
        check("version modifiée basée sur la 1.3.2 arrivera avec une mise à jour de Chrono FPV" in t,"bp4 et 1.3.2 publiée : la version Bluetooth suivra")
        await ctx.close()
        # 4) première installation : rien
        ctx,pg=await run(b,"1.3.1","1.3.1+c5zero",prefs=False); E=pg.evaluate
        check(await E("!document.getElementById('c5xFwNew')") and await E("(JSON.parse(localStorage.getItem('c5x.prefs')||'{}')).fwSeen")=="1.3.1","première installation : pas de fenêtre, la version du jour devient la référence")
        await ctx.close()
        # 5) notes indisponibles ; sans C5 branchée
        ctx,pg=await run(b,"1.3.1","1.3.0+c5zero",notesOk=False,connect=False); E=pg.evaluate
        t=await E("(document.getElementById('c5xFwNew')||{}).innerText||''")
        check("Notes indisponibles" in t and "Branche ta C5" in t,"sans notes ni C5 : fenêtre quand même, explications")
        await ctx.close()
        # 6) anglais + petit écran
        ctx,pg=await run(b,"1.3.1","1.3.0-bp3+c5zero",lang="en",w=320,h=568); E=pg.evaluate
        t=await E("(document.getElementById('c5xFwNew')||{}).innerText||''")
        r=await E("(()=>{const b=document.querySelector('#c5xFwNew .c5x-tbub').getBoundingClientRect();const n=document.getElementById('c5xFwNewLater').getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight+1&&b.right<=innerWidth+1&&n.bottom<=innerHeight})()")
        check("NEW RECEIVER FIRMWARE" in t.upper() and "Released by Louis Hitchcock" in t and r,"anglais 320 px : fenêtre lisible, boutons visibles")
        await pg.screenshot(path="shots/fwnew_en_320.png"); await ctx.close()
        await b.close()
    print("TOUT OK" if ok else "ÉCHEC")
asyncio.run(main())
