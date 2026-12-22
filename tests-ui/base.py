import asyncio, sys, json, os
from playwright.async_api import async_playwright
# Chemins relatifs (1.0 RC) : marche depuis tests-ui/ du projet extrait du ZIP comme depuis le banc de test.
HERE=os.path.dirname(os.path.abspath(__file__))
MOCK=open(os.path.join(HERE,"hudmock.js")).read()
def project_file(rel):
    for root in [os.environ.get("CHRONO_ROOT",""), os.path.join(HERE,".."), "/home/claude/chrono-fpv"]:
        p=os.path.join(root,rel)
        if root and os.path.exists(p): return p
    raise FileNotFoundError(rel+" (indiquer le dossier du projet avec CHRONO_ROOT)")
PORT=os.environ.get("C5_PORT","8766")
URL="http://127.0.0.1:%s/timer.html" % PORT
async def page(b, prefs=None, w=400, h=860, cfg=None, init=None, nocolormix=False):
    ctx = await b.new_context(locale="fr-FR", user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":w,"height":h}, device_scale_factor=2)
    await ctx.add_init_script(MOCK)
    if nocolormix:   # simule un WebView ancien sans color-mix() : les déclarations qui l'utilisent sont ignorées
        async def _strip(route):
            r = await route.fetch(); body = await r.text()
            await route.fulfill(response=r, body=body.replace("color-mix(", "color-mix-unsupported("))
        await ctx.route("**/*.css", _strip); await ctx.route("**/c5-*.js", _strip)
    if init: await ctx.add_init_script(init)
    # 1.1.1 : tutoriel déjà vu (sinon la proposition s'afficherait par-dessus les écrans testés)
    await ctx.add_init_script("if(!sessionStorage.getItem('__tutoSet')){sessionStorage.setItem('__tutoSet','1');if(!localStorage.getItem('c5x.tuto'))localStorage.setItem('c5x.tuto',JSON.stringify({state:'skipped'}))}")
    # une seule fois par contexte (un rechargement de la page ne remet pas ces valeurs)
    if prefs: await ctx.add_init_script("if(!sessionStorage.getItem('__p')){sessionStorage.setItem('__p','1');localStorage.setItem('c5x.prefs', %s)}" % json.dumps(json.dumps(prefs)))
    if cfg: await ctx.add_init_script("if(!sessionStorage.getItem('__c')){sessionStorage.setItem('__c','1');localStorage.setItem('c5mk.timer', %s)}" % json.dumps(json.dumps(cfg)))
    pg = await ctx.new_page(); pg.errs=[]
    pg.on("pageerror", lambda e: pg.errs.append(str(e)+" @ "+(e.stack or "")[:400])); pg.on("console", lambda m: m.type=="error" and pg.errs.append(m.text))
    await pg.goto(URL, wait_until="commit"); await pg.wait_for_timeout(1500)
    await pg.evaluate("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(1500)
    return ctx, pg
