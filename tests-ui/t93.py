# 1.0 RC, audit lot 4 : GO sans mesure (AN-13), nom de gate par pilote (AN-15), WebView ancienne (AN-18), clé refusée (AN-24),
# (en course au temps, le premier passage lance le chrono : ce n'est pas un tour)
# bouton OK en OLED (AN-30), autorisation Bluetooth (AN-31), Grand chrono et paysage à 3-4 pilotes (AN-28, AN-29), police agrandie (AN-34).
import asyncio, json, os
from base import *
SIM=open(os.path.join(HERE,"simmock.js")).read()
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m,flush=True); ok=ok and bool(c)
P=[{"id":"p0","name":"Marc","mhz":5658},{"id":"p1","name":"Léo","mhz":5843},{"id":"p2","name":"Camille","mhz":5732},{"id":"p3","name":"Alexandre","mhz":5917}]
def C(mode="race",n=1,**k):
    c={"pilots":P[:n],"mode":mode,"laps":3,"timeMin":3,"sens":"medium","voice":False,"minLapS":3}; c.update(k); return c
ST="C5X.hooksRef().osdState()"; RUN="C5X.hooksRef().isRunning()"; NOTE="document.getElementById('notice').textContent"
SET="(l)=>{const n=performance.now()/1000;for(const m in l)__s.passes[m]=l[m].map(x=>n+x)}"
GO="document.getElementById('btnStart').click()"
async def sim(b,s,cfg,prefs,w=400,h=860,extra=""):
    pr={"uiLang":"fr","theme":"competition"}; pr.update(prefs)
    ctx,pg=await page(b,pr,w,h,cfg,"window.__s0=%s;\n%s\n%s"%(json.dumps(s),SIM,extra))
    await pg.wait_for_function("C5X.hooksRef().c5Connected()",timeout=15000)   # machine chargée : la connexion simulée peut être lente
    return ctx,pg
async def go(b):
    for f1 in (False,True):
        for mode in ("race","timed"):
            n=f"{'feux F1' if f1 else '3-2-1'}, {mode}"
            ctx,pg=await sim(b,{"up":900,"mute":True},C(mode),{"f1Start":f1}); E=pg.evaluate
            await E(GO); await pg.wait_for_timeout(3500)
            check(not await E(RUN) and "Départ annulé" in await E(NOTE) and await E("document.getElementById('scrRun').hidden&&!document.getElementById('scrSetup').hidden"), f"{n} : aucune mesure, départ annulé avec explication")
            check(await E("JSON.parse(localStorage.getItem('c5x.history')||'[]').length")==0 and not await E("localStorage.getItem('c5x.live')"), f"{n} : rien dans l'historique, aucune reprise proposée")
            await E("__s.mute=false"); await pg.wait_for_timeout(300); await E(GO); await pg.wait_for_function("(%s).goT!==null"%ST,timeout=15000)
            o=await E(ST); check(900<o["goT"]<1000, f"{n} : relancé avec des mesures, GO normal ({o['goT']:.1f})")
            await E(SET,{"5658":[1.0,5.0]}); await pg.wait_for_timeout(6500); l=(await E(ST))["pilots"][0]["laps"]
            check(abs(l[-1]-4)<.05 and (len(l)==2 and abs(l[0]-1)<.2 if mode=="race" else len(l)==1), f"{n} : tours justes {[round(x,2) for x in l]}"); check(not pg.errs,f"{n} : aucune erreur JS {pg.errs[:1]}"); await ctx.close()
    # mesures coupées pendant les feux puis revenues : les feux attendent, puis GO
    for f1,t in ((False,1000),(True,4000)):   # coupées bien plus de 1,5 s avant le GO (limite de « mesure récente »)
        ctx,pg=await sim(b,{"up":900},C(),{"f1Start":f1}); E=pg.evaluate; await E(GO); await pg.wait_for_timeout(t); await E("__s.mute=true"); await pg.wait_for_timeout(4800 if not f1 else 6000)
        check(await E(RUN) and (await E(ST))["goT"] is None, "mesures coupées pendant le départ : pas de GO, on attend"); await E("__s.mute=false"); await pg.wait_for_timeout(400)
        o=await E(ST); n=await E("performance.now()/1000+900"); check(o["goT"] is not None and 0<=n-o["goT"]<1.2, "mesures revenues : GO aussitôt"); await ctx.close()
    ctx,pg=await sim(b,{"up":900},C(),{"f1Start":False}); E=pg.evaluate; await E(GO); await pg.wait_for_timeout(1000); await E("__s.mute=true"); await pg.wait_for_timeout(8500)
    check(not await E(RUN) and "Départ annulé" in await E(NOTE), f"mesures jamais revenues : départ annulé après 5 s (en cours {await E(RUN)}, message « {(await E(NOTE))[:40]} »)"); await ctx.close()
    ctx,pg=await sim(b,{"up":900,"mute":True},C("practice"),{}); E=pg.evaluate; await E(GO); await pg.wait_for_timeout(3500); check(await E(RUN), "entraînement : démarre comme avant (pas de GO)"); await ctx.close()
async def cal(pg,i,lv,mhz):
    E=pg.evaluate; await E("C5X.hooksRef().calibrate()"); await pg.wait_for_timeout(200)
    await E("(i)=>{const s=document.querySelector('#calPilot [data-i=\"'+i+'\"]');if(s)s.click()}",i); await E("document.getElementById('calGo').click()")
    for k,v in enumerate(lv):
        await E("([m,v])=>{__s.base=__s.base||{};__s.base[m]=v}",[str(mhz),v]); await pg.wait_for_timeout(250); await E("document.getElementById('calMeasure').click()"); await pg.wait_for_timeout(4500 if k==0 else 3500)
    r=await E("[document.getElementById('calGateName')?.value,document.getElementById('calOthers')?.innerText||'']"); await E("document.getElementById('calApply')?.click()"); await pg.wait_for_timeout(300); return r
async def gate(b):
    ctx,pg=await sim(b,{"up":900},C("practice",2,sens="auto",customThresholds=False),{}); E=pg.evaluate; G="JSON.parse(localStorage.getItem('c5x.gates')).map(g=>[g.name,g.enter,g.exit])"
    a=await cal(pg,0,[-60,-40,-41,-39,-40,-36,-54],5658); g0=await E(G); check(a[0]=="Gate 1" and "Léo" in a[1] and "Moyenne" in a[1], f"calibration de Marc : prévient pour Léo « {a[1]} »")
    c=await cal(pg,1,[-60,-48,-49,-47,-48,-45,-56],5843); g1=await E(G)
    check(c[0]=="Gate 2" and g1[0]==g0[0] and len(g1)==2, f"calibration de Léo : nouveau nom, gate de Marc gardée {g1}")
    d=await cal(pg,0,[-60,-42,-43,-41,-42,-38,-55],5658); g2=await E(G); check(d[0]=="Gate 1" and len(g2)==2 and g2[1]==g1[1], f"Marc recalibré : sa propre gate est reproposée {d[0]}"); check(not pg.errs,f"aucune erreur JS {pg.errs[:1]}"); await ctx.close()
    ctx,pg=await sim(b,{"up":900},C("practice",1),{}); a=await cal(pg,0,[-60,-40,-41,-39,-40,-36,-54],5658); c=await cal(pg,0,[-60,-42,-43,-41,-42,-38,-55],5658); check(a[0]==c[0]=="Gate 1" and not a[1], "un seul pilote : comme avant (même modèle mis à jour)"); await ctx.close()
OLD="delete Array.prototype.at;"
async def webview(b):
    for ver,lang,dead in ((74,"fr",True),(83,"fr",False),(83,"en",False)):
        ctx=await b.new_context(locale="fr-FR", user_agent=f"Mozilla/5.0 (Linux; Android 10; wv) Chrome/{ver}.0 Mobile",viewport={"width":360,"height":720}); await ctx.add_init_script(MOCK); await ctx.add_init_script(OLD+"localStorage.setItem('c5x.tuto','{\"state\":\"skipped\"}');localStorage.setItem('c5x.prefs','{\"uiLang\":\"%s\"}')"%lang)
        pg=await ctx.new_page(); await pg.goto(URL,wait_until="commit"); await pg.wait_for_timeout(1500); E=pg.evaluate
        t=await E("(document.getElementById('c5oldwv')||{}).innerText||''"); check(str(ver) in t and "WebView" in t and (("ne peut pas démarrer" in t) if dead else (("Continuer quand même" if lang=="fr" else "Continue anyway") in t)), f"WebView {ver} ({lang}) : message affiché")
        check(await E("!!document.getElementById('c5oldwv')&&document.documentElement.scrollWidth<=innerWidth"), "   sans débordement"); 
        if ver==83 and lang=="fr": await pg.screenshot(path="/tmp/oldwv.png")
        if not dead:
            await E("document.getElementById('c5oldwvGo')?.click()"); check(not await E("document.getElementById('c5oldwv')"),"   Continuer : fenêtre fermée"); await pg.reload(wait_until="commit"); await pg.wait_for_timeout(1000); check(not await E("document.getElementById('c5oldwv')") and "WebView" in t,"   pas redemandé au lancement suivant")
        await ctx.close()
    ctx,pg=await page(b,{"uiLang":"fr"}); check(not await pg.evaluate("document.getElementById('c5oldwv')"),"WebView récente : aucun message"); await ctx.close()
async def cle(b):
    ix=json.load(open(os.path.join(HERE,"c5idx.json"))); f="Object.assign(C5Native,{flashDevices(){return '[]'},flashBundled(){return '[]'},flashBusy(){return false},flashSetApiKey(k){window.__k=k},flashBuiltinKey(){return true},flashApiIndex(){setTimeout(()=>C5Flash._ev(JSON.stringify({t:'api',ok:true,offline:false,index:%s})),30)},flashApiLoad(v,b){window.__dl=(window.__dl||0)+1}});"%json.dumps(ix)
    ctx,pg=await page(b,{"uiLang":"fr"},init=f); E=pg.evaluate; await E("C5Flash.open({board:'c5zero'})"); await pg.wait_for_timeout(500); T="document.getElementById('c5xFlash').innerText"
    check(not await E("!!document.getElementById('c5fKey')"),"clé de l'appli acceptée : aucun champ de clé")
    await E("C5Flash._ev(JSON.stringify({t:'file',api:true,error:'clé API refusée par le serveur (403)'}))"); await pg.wait_for_timeout(200)
    check(await E("!!document.getElementById('c5fKey')") and "a refusé la clé" in await E(T) and "Fichier illisible" not in await E(T),"clé refusée (403) : champ de saisie et explication")
    check(await E("[...document.querySelectorAll('button.fwapi')].some(x=>!x.disabled)"),"   le téléchargement peut être relancé")
    await E("document.getElementById('c5fKey')&&(document.getElementById('c5fKey').value='CLE-DE-TEST');document.getElementById('c5fKeySave')?.click()"); await pg.wait_for_timeout(200); check(await E("window.__k")=="CLE-DE-TEST" and not await E("!!document.getElementById('c5fKey')"),"   nouvelle clé utilisée, champ masqué")
    await E("C5Flash._ev(JSON.stringify({t:'file',api:true,error:'clé API manquante (401)'}))"); await pg.wait_for_timeout(200); await E("document.getElementById('c5fKeyApp')?.click()"); await pg.wait_for_timeout(200); check(await E("window.__k")=="" and not await E("localStorage.getItem('c5x.fwApiKey')"),"   retour possible à la clé de l'appli")
    await E("C5Flash._ev(JSON.stringify({t:'file',api:true,error:'fichier introuvable sur le serveur (404)'}))"); await pg.wait_for_timeout(200); check(not await E("!!document.getElementById('c5fKey')"),"   autre erreur : pas de champ de clé"); check(not pg.errs,f"aucune erreur JS {pg.errs[:1]}"); await ctx.close()
async def perm(b):
    for kind,lang,mot in (("nearby","fr","Appareils à proximité"),("location","fr","Position"),("nearby","en","Nearby devices")):
        ctx,pg=await page(b,{"uiLang":lang,"theme":"neon"},init="(()=>{let t='usb';window.__perm=false;Object.assign(C5Native,{getTransport:()=>t,setTransport:v=>{t=v},bleBox:()=>JSON.stringify({addr:'',name:'',perms:window.__perm}),bleState:()=>'{}',openAppSettings:()=>{window.__aset=(window.__aset||0)+1},bleProbe:()=>setTimeout(()=>window.__c5bleProbe&&__c5bleProbe(JSON.stringify({ok:false,why:'error',msg:'Autorisation Bluetooth refusée',perm:'%s'})),50)})})();"%kind); E=pg.evaluate
        await E("C5X.openSettings('hw')"); await pg.wait_for_timeout(300); await E("(document.querySelector('#c5xLink [data-v=ble]')||document.querySelector('#c5xLinkC [data-v=ble]')).click()"); await pg.wait_for_timeout(500)
        t=await E("(document.querySelector('.c5x-linkmsg')||{}).innerText||''"); check(mot in t,f"autorisation refusée ({kind}, {lang}) : dit où la redonner")
        await E("document.querySelector('[data-appset]')?.click()"); check(await E("window.__aset")==1,"   bouton vers les réglages de l'appli")
        await E("window.__perm=true"); await pg.wait_for_timeout(1800); check(mot in t and not await E("!!document.querySelector('.c5x-linkmsg')"),"   autorisation donnée : message retiré"); await ctx.close()
    ctx,pg=await page(b,{"uiLang":"fr"},init="Object.assign(C5Native,{getTransport:()=>'ble',bleBox:()=>JSON.stringify({perms:false}),bleState:()=>'{}',openAppSettings:()=>{}});"); await pg.evaluate("window.__c5blePerm&&__c5blePerm('nearby')"); await pg.wait_for_timeout(200)
    check("proximité" in await pg.evaluate("(document.querySelector('#c5xLinkPick .c5x-linkmsg')||{}).textContent||''"),"bouton Connecter refusé : message aussi sur l'accueil"); await ctx.close()
HORS="[...document.querySelectorAll('#scrRun .lane *')].filter(e=>e.getClientRects().length&&!e.children.length&&(e.getBoundingClientRect().right>e.closest('.lane').getBoundingClientRect().right+1||e.getBoundingClientRect().bottom>e.closest('.lane').getBoundingClientRect().bottom+1)).length+Math.max(0,document.documentElement.scrollWidth-innerWidth)"
COUV="""[...document.querySelectorAll('#scrRun .lane')].reduce((n,l)=>{const r=e=>{const x=document.createRange();x.selectNodeContents(e);return x.getBoundingClientRect()},a=['.name','.lapno','.clock','.stats span','.c5x-prog'].flatMap(q=>[...l.querySelectorAll(q)]).filter(e=>e.getClientRects().length).map(e=>e.matches('.c5x-prog')?e.getBoundingClientRect():r(e));for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)if(Math.min(a[i].right,a[j].right)-Math.max(a[i].left,a[j].left)>3&&Math.min(a[i].bottom,a[j].bottom)-Math.max(a[i].top,a[j].top)>5)n++;return n},0)"""
async def vue(b):
    for th in ("soleil","classique","oled"):
        ctx,pg=await sim(b,{},C("practice"),{"theme":th,"bigClock":True},360,780); E=pg.evaluate; await E(SET,{"5658":[1.5,14.1,25.6]}); await E(GO); await pg.wait_for_timeout(27000)
        r=[]
        for w in (360,412): await pg.set_viewport_size({"width":w,"height":800}); await pg.wait_for_timeout(200); r.append(await E(HORS))
        check(r==[0,0],f"Grand chrono {th}, tours de 11 s : rien hors de l'écran {r}"); await ctx.close()
        ctx,pg=await sim(b,{},C("practice",4),{"theme":th,"immersive":True},800,360); E=pg.evaluate; await E(SET,{str(q["mhz"]):[1.5+i*.2,12.1+i*.2] for i,q in enumerate(P)}); await E(GO); await pg.wait_for_timeout(13500); r=[]
        for (w,h) in ((800,360),(740,330),(915,412)): await pg.set_viewport_size({"width":w,"height":h}); await pg.wait_for_timeout(200); r.append(await E(COUV))
        check(r==[0,0,0],f"paysage {th}, 4 pilotes : rien ne se recouvre {r}"); await ctx.close()
    ctx,pg=await page(b,{"uiLang":"fr","theme":"oled"},cfg=C("practice",2)); E=pg.evaluate; await E("document.querySelector('.c5x-hped')?.click()"); await pg.wait_for_timeout(300)
    r=await E("(()=>{const e=document.querySelector('.c5x-ok');if(!e)return null;const c=getComputedStyle(e),l=s=>{const m=s.match(/[\\d.]+/g).map(Number);const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(m[0])+.7152*f(m[1])+.0722*f(m[2])},a=l(c.color),b=l(c.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)})()")
    check(r and r>=4.5,f"OLED, bouton OK du renommage : contraste {r and round(r,1)}"); await ctx.close()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); sel=sys.argv[1] if len(sys.argv)>1 else ""
        for f in (go,gate,webview,cle,perm,vue):
            if not sel or f.__name__ in sel.split(","):
                try: await f(b)
                except Exception as e: check(False,f"{f.__name__} : exception {str(e)[:200]}")
        await b.close()
    print("RESULT","OK" if ok else "FAIL")
asyncio.run(main())
