# 1.0 RC, audit lot 5 : annonces à 4 pilotes (AN-27), micro occupé (AN-22), anglais (AN-32), langue du premier lancement (AN-36).
import asyncio, json, os, re
from base import *
SIM=open(os.path.join(HERE,"simmock.js")).read()
ok=True
def check(c,m):
    global ok
    print(("OK  " if c else "FAIL")+" "+m,flush=True); ok=ok and bool(c)
P=[{"id":"p0","name":"Marc","mhz":5658},{"id":"p1","name":"Léo","mhz":5843},{"id":"p2","name":"Camille","mhz":5732},{"id":"p3","name":"Alex","mhz":5917}]
# moteur vocal simulé : file, durée selon la longueur du texte
TTS="""(()=>{const N=C5Native,T=window.__tts={q:[],cur:null,log:[]};const next=()=>{if(T.cur||!T.q.length)return;const u=T.cur=T.q.shift();u.st='dite';u.h=setTimeout(()=>{T.cur=null;next()},300+u.t.length*70)};
 N.speak=(t,r,p,l)=>{const u={t,l,st:'perdue',at:performance.now()};T.log.push(u);T.q.push(u);next()};N.ttsPending=()=>T.q.length>0;N.ttsSpeaking=()=>!!T.cur;N.ttsCancel=()=>{if(T.cur){clearTimeout(T.cur.h);T.cur.st='coupée';T.cur=null}T.q=[]};
 N.tutoSpeak=()=>{};N.setUiLang=l=>{window.__uil=l}})();"""
def C(mode,n,**k):
    c={"pilots":P[:n],"mode":mode,"laps":2,"timeMin":3,"sens":"medium","voice":True,"minLapS":3}; c.update(k); return c
async def voix(b):
    for lang,fin in (("fr","terminé"),("en","finished")):
        ctx,pg=await page(b,{"uiLang":lang,"voiceLang":lang,"f1Start":False},400,860,C("race",4),"window.__s0={up:900};\n"+SIM+"\n"+TTS); E=pg.evaluate
        await E("document.getElementById('btnStart').click()"); await pg.wait_for_function("C5X.hooksRef().osdState().goT!==null",timeout=15000)
        await E("(P)=>{const n=performance.now()/1000;P.forEach((m,i)=>{__s.passes[m]=[n+3+i*.6,n+10+i*.6]})}",[p["mhz"] for p in P]); await pg.wait_for_timeout(27000)
        L=await E("__tts.log.map(u=>[u.t,u.st,u.l])"); T=[x for x in L if any(x[0].startswith(p["name"]) for p in P)]
        check(len(T)==8 and all(x[1]=="dite" for x in T), f"{lang} : course à 4 pilotes groupés, 8 annonces de tour ou d'arrivée, toutes dites en entier ({sum(x[1]=='dite' for x in T)}/8)")
        F=[x[0] for x in T if fin in x[0]]; check([f.split(",")[0] for f in F]==["Marc","Léo","Camille","Alex"], f"{lang} : les 4 arrivées annoncées dans l'ordre")
        S=[x[0] for x in T if re.fullmatch(r"\w+, \d+[.,]\d(, (record|best))?",x[0])]; check(S and all(("," in s.split(", ",1)[1])==(lang=="fr") for s in S), f"{lang} : texte court quand ça se bouscule {S[:2]}")
        check(not pg.errs, f"{lang} : aucune erreur JS {pg.errs[:1]}"); await ctx.close()
    ctx,pg=await page(b,{"uiLang":"fr","voiceLang":"fr","f1Start":False},400,860,C("practice",1),"window.__s0={up:900};\n"+SIM+"\n"+TTS); E=pg.evaluate
    await E("document.getElementById('btnStart').click()"); await E("()=>{const n=performance.now()/1000;__s.passes[5658]=[n+2,n+7,n+12.5]}"); await pg.wait_for_timeout(16000)
    L=await E("__tts.log.map(u=>u.t)"); check("Marc" not in " ".join(L) and any("tour 1, 5,0" in x for x in L) and any("tour 2" in x for x in L), f"un seul pilote : comme avant {L}"); await ctx.close()
async def micro(b):
    for lang,mot in (("fr","Micro indisponible"),("en","Microphone unavailable")):
        ctx,pg=await page(b,{"uiLang":lang},cfg=C("practice",1),init="localStorage.setItem('c5x.voicecmd','{\"enabled\":true}');Object.assign(C5Native,{voiceStatus:()=>JSON.stringify({installed:true,mic:true,lang:'fr',phoneLang:'fr',listening:!!window.__li}),voiceStart(){},voiceStop(){}})"); E=pg.evaluate
        await E("document.getElementById('btnStart').click()"); await pg.wait_for_timeout(600); await E("C5Voice._ev(JSON.stringify({t:'listening',ok:false,m:'busy'}))"); await pg.wait_for_timeout(100)
        check(mot in await E("document.getElementById('c5vRun').innerText"), f"{lang} : micro pris par une autre appli, le pilote est prévenu")
        await E("C5Voice._ev(JSON.stringify({t:'listening',ok:true}))"); await pg.wait_for_timeout(100); t=await E("document.getElementById('c5vRun').innerText"); check(mot not in t and "Chrono stop" in t, "   micro revenu : écoute affichée"); await ctx.close()
FR=re.compile(r"[éèêàùçœ«»]|\b(le|la|les|des|une|dans|pas|est|sur)\b")
async def anglais(b):
    ctx,pg=await page(b,{"uiLang":"en","voiceLang":"en"},init=TTS); E=pg.evaluate
    check(await E("window.__uil")=="en","langue transmise à Android")
    # 7 refus et avertissements de calibration
    st=lambda med,p10=None,p90=None,sat=0:{"n":200,"med":med,"p10":med-1 if p10 is None else p10,"p90":med+1 if p90 is None else p90,"sat":sat}
    base={k:st(-40) for k in("tl","tr","br","bl","c")}; base.update(far=st(-60),out=st(-56))
    cas=[{**base,"tl":None},{**{k:st(-59.5) for k in base},"far":st(-60)},{**base,"out":st(-41)},{**base,"far":st(-60,-64,-48)},{**base,"far":st(-60,-62,-55)},{**base,"tl":st(-40,-52,-30)},{**base,"far":st(-60,sat=.9)},{**base,"c":st(-40,sat=.9)},{**base,"tl":st(-55)},{k:(st(-51) if k not in("far","out") else base[k]) for k in base}]
    codes=set(); bad=[]
    for c in cas:
        r=await E("p=>{const l={tl:C5T('Coin haut gauche'),far:C5T('À 2 m de la gate'),c:C5T('Centre de la gate')};const r=C5Calib.compute(p,l);return r.reasons.concat(r.warnings).map(x=>[x.code,x.text])}",c)
        for k,t in r: codes.add(k); (bad.append(t) if FR.search(t) else None)
    check(len(codes)>=9 and not bad, f"calibration : {len(codes)} messages différents, tous en anglais {bad[:2]}")
    r=await E("['x','{}',JSON.stringify({format:'chrono-fpv-backup',formatVersion:99})].map(t=>C5Backup.inspect(t).error)"); check(all(r) and not any(FR.search(x) for x in r), f"sauvegarde refusée : en anglais {r[0]}")
    r=await E("C5Data.checkSessions([{id:1,date:'2026-01-01',pilots:[{laps:[-1]}]},{id:2,date:5,pilots:[{name:'A',laps:'x'}]},{date:'2026-01-02',pilots:[{laps:[5]}]}])"); s=json.dumps([r["repaired"],[x["problems"] for x in r["invalid"]],[x["label"] for x in r["invalid"]]],ensure_ascii=False); check("impossible time" in s and "rebuilt from the date" in s and not re.search(r"[éèàç«]",s), "sessions réparées ou mises de côté : en anglais")
    check(await E("C5Update.plainNotes('**Nouveautés**\\n- Un\\n\\n**English**\\n- One',700,'en')")=="• One","notes de version : partie anglaise seulement dans les réglages"); check(not pg.errs,f"aucune erreur JS {pg.errs[:1]}"); await ctx.close()
async def premier(b):
    for loc,att in (("fr-FR","fr"),("fr-CA","fr"),("en-US","en"),("es-ES","en"),("de-DE","en")):
        ctx=await b.new_context(locale=loc,user_agent="Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile",viewport={"width":400,"height":860}); await ctx.add_init_script(MOCK); await ctx.add_init_script(TTS); pg=await ctx.new_page(); await pg.goto(URL,wait_until="commit"); await pg.wait_for_timeout(1200); E=pg.evaluate
        a=[await E("C5LANG"),await E("window.__uil"),await E("JSON.parse(localStorage.getItem('c5x.prefs')).voiceLang")]; await pg.reload(wait_until="commit"); await pg.wait_for_timeout(900); th=await E("document.documentElement.dataset.theme")
        check(a==[att]*3 and await E("C5LANG")==att and th=="competition", f"premier lancement, téléphone {loc} : {a[0]}, gardé ensuite, thème par défaut inchangé"); await ctx.close()
    ctx=await b.new_context(locale="en-US",viewport={"width":400,"height":860}); await ctx.add_init_script(MOCK); await ctx.add_init_script("if(!sessionStorage.z){sessionStorage.z=1;localStorage.setItem('c5x.prefs','{\"theme\":\"neon\"}')}"); pg=await ctx.new_page(); await pg.goto(URL,wait_until="commit"); await pg.wait_for_timeout(1200)
    check(await pg.evaluate("C5LANG")=="fr","installation existante sans choix de langue : reste en français"); await ctx.close()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); sel=sys.argv[1] if len(sys.argv)>1 else ""
        for f in (voix,micro,anglais,premier):
            if not sel or f.__name__ in sel.split(","):
                try: await f(b)
                except Exception as e: check(False,f"{f.__name__} : exception {str(e)[:200]}")
        await b.close()
    print("RESULT","OK" if ok else "FAIL")
asyncio.run(main())
