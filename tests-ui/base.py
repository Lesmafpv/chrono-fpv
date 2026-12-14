import asyncio, sys, json
from playwright.async_api import async_playwright
MOCK=open("/home/claude/test/hudmock.js").read()
async def page(b, prefs=None, w=400, h=860, cfg=None, init=None):
    ctx = await b.new_context(user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile", viewport={"width":w,"height":h}, device_scale_factor=2)
    await ctx.add_init_script(MOCK)
    if init: await ctx.add_init_script(init)
    # 1.1.1 : tutoriel déjà vu (sinon la proposition s'afficherait par-dessus les écrans testés)
    await ctx.add_init_script("if(!sessionStorage.getItem('__tutoSet')){sessionStorage.setItem('__tutoSet','1');if(!localStorage.getItem('c5x.tuto'))localStorage.setItem('c5x.tuto',JSON.stringify({state:'skipped'}))}")
    # une seule fois par contexte (un rechargement de la page ne remet pas ces valeurs)
    if prefs: await ctx.add_init_script("if(!sessionStorage.getItem('__p')){sessionStorage.setItem('__p','1');localStorage.setItem('c5x.prefs', %s)}" % json.dumps(json.dumps(prefs)))
    if cfg: await ctx.add_init_script("if(!sessionStorage.getItem('__c')){sessionStorage.setItem('__c','1');localStorage.setItem('c5mk.timer', %s)}" % json.dumps(json.dumps(cfg)))
    pg = await ctx.new_page(); pg.errs=[]
    pg.on("pageerror", lambda e: pg.errs.append(str(e)+" @ "+(e.stack or "")[:400])); pg.on("console", lambda m: m.type=="error" and pg.errs.append(m.text))
    await pg.goto("http://127.0.0.1:8766/timer.html", wait_until="commit"); await pg.wait_for_timeout(1500)
    await pg.evaluate("document.getElementById('btnConnect').click()"); await pg.wait_for_timeout(1500)
    return ctx, pg
